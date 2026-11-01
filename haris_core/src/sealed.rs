//! الكتلة المختومة المشتركة بين الحاويات والإخفاء: كلمة مرور أو مفتاح مستلم.

use rsa::{RsaPrivateKey, RsaPublicKey};
use zeroize::Zeroizing;

use crate::crypto::{
    MAX_ITER, MIN_ITER, PBKDF2_ITERATIONS, derive_key, gcm_decrypt, gcm_seal, random_bytes,
};
use crate::envelope::Reader;
use crate::error::{HarisError, Result};
use crate::keys::{fingerprint, oaep_unwrap, oaep_wrap};

pub const MAGIC_CONTAINER: &[u8; 4] = b"ALHC";
pub const MAGIC_STEGO: &[u8; 4] = b"ALH1";

const VERSION: u8 = 1;
const MODE_PASSWORD: u8 = 1;
const MODE_RECIPIENT: u8 = 2;

/// كيف تُحمى البيانات عند الختم.
pub enum Protection {
    Password(String),
    Recipient(RsaPublicKey),
}

/// كيف تُفتح البيانات.
pub enum Unlock<'a> {
    Password(String),
    Key(&'a RsaPrivateKey),
}

/// ختم البيانات؛ AAD = كل البايتات قبل ciphertext.
pub fn seal(magic: &[u8; 4], plaintext: &[u8], protection: &Protection) -> Result<Vec<u8>> {
    let mut out = Vec::with_capacity(plaintext.len() + 512);
    out.extend_from_slice(magic);
    out.push(VERSION);
    let key: Zeroizing<[u8; 32]> = match protection {
        Protection::Password(password) => {
            let salt = random_bytes::<16>();
            out.push(MODE_PASSWORD);
            out.extend_from_slice(&PBKDF2_ITERATIONS.to_be_bytes());
            out.extend_from_slice(&salt);
            derive_key(password, &salt, PBKDF2_ITERATIONS)
        }
        Protection::Recipient(public) => {
            let key = Zeroizing::new(random_bytes::<32>());
            let wrapped = oaep_wrap(public, &key)?;
            out.push(MODE_RECIPIENT);
            out.extend_from_slice(&fingerprint(public)?);
            out.extend_from_slice(&(wrapped.len() as u16).to_be_bytes());
            out.extend_from_slice(&wrapped);
            key
        }
    };
    let nonce = random_bytes::<12>();
    out.extend_from_slice(&nonce);
    let ct = gcm_seal(&key, &nonce, &out, plaintext)?;
    out.extend_from_slice(&ct);
    Ok(out)
}

/// بصمة المستلم في وضع المفتاح؛ لا شيء لوضع كلمة المرور أو لبيانات غير صالحة.
pub fn peek_recipient(blob: &[u8]) -> Option<[u8; 32]> {
    let mut r = Reader::new(blob);
    r.take(4).ok()?;
    if r.u8().ok()? != VERSION || r.u8().ok()? != MODE_RECIPIENT {
        return None;
    }
    r.array::<32>().ok()
}

/// فتح كتلة مختومة؛ أي تعديل أو كلمة خاطئة ← رفض بلا محتوى.
pub fn open(magic: &[u8; 4], blob: &[u8], unlock: &Unlock) -> Result<Vec<u8>> {
    let mut r = Reader::new(blob);
    if r.take(4)? != magic || r.u8()? != VERSION {
        return Err(HarisError::InvalidFormat);
    }
    let key: Zeroizing<[u8; 32]> = match r.u8()? {
        MODE_PASSWORD => {
            let iterations = r.u32()?;
            if !(MIN_ITER..=MAX_ITER).contains(&iterations) {
                return Err(HarisError::InvalidFormat);
            }
            let salt = r.array::<16>()?;
            match unlock {
                Unlock::Password(password) => derive_key(password, &salt, iterations),
                Unlock::Key(_) => {
                    return Err(HarisError::InvalidInput(
                        "هذه البيانات محمية بكلمة مرور".to_string(),
                    ));
                }
            }
        }
        MODE_RECIPIENT => {
            let fp = r.array::<32>()?;
            let len = r.u16()? as usize;
            let wrapped = r.take(len)?;
            match unlock {
                Unlock::Key(private) => {
                    if fp != fingerprint(&private.to_public_key())? {
                        return Err(HarisError::NotForYou);
                    }
                    oaep_unwrap(private, wrapped)?
                }
                Unlock::Password(_) => {
                    return Err(HarisError::InvalidInput(
                        "هذه البيانات محمية بمفتاح مستلم".to_string(),
                    ));
                }
            }
        }
        _ => return Err(HarisError::InvalidFormat),
    };
    let nonce = r.array::<12>()?;
    let header_len = r.pos();
    let ciphertext = r.rest();
    gcm_decrypt(&key, &nonce, &blob[..header_len], ciphertext)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::keys::test_key;

    fn password(p: &str) -> Protection {
        Protection::Password(p.to_string())
    }

    #[test]
    fn password_mode_roundtrip() {
        let blob = seal(MAGIC_CONTAINER, b"data", &password("pw")).unwrap();
        let unlock = Unlock::Password("pw".to_string());
        assert_eq!(open(MAGIC_CONTAINER, &blob, &unlock).unwrap(), b"data");
    }

    #[test]
    fn wrong_password() {
        let blob = seal(MAGIC_CONTAINER, b"data", &password("pw")).unwrap();
        let unlock = Unlock::Password("no".to_string());
        assert_eq!(
            open(MAGIC_CONTAINER, &blob, &unlock),
            Err(HarisError::Integrity)
        );
    }

    #[test]
    fn recipient_mode_roundtrip_and_not_for_you() {
        let protection = Protection::Recipient(test_key(0).to_public_key());
        let blob = seal(MAGIC_STEGO, b"data", &protection).unwrap();
        let mine = Unlock::Key(test_key(0));
        assert_eq!(open(MAGIC_STEGO, &blob, &mine).unwrap(), b"data");
        let other = Unlock::Key(test_key(1));
        assert_eq!(open(MAGIC_STEGO, &blob, &other), Err(HarisError::NotForYou));
    }

    #[test]
    fn peek_recipient_reads_fingerprint_only_in_recipient_mode() {
        let public = test_key(0).to_public_key();
        let blob = seal(
            MAGIC_CONTAINER,
            b"data",
            &Protection::Recipient(public.clone()),
        )
        .unwrap();
        assert_eq!(peek_recipient(&blob), Some(fingerprint(&public).unwrap()));
        let locked = seal(MAGIC_CONTAINER, b"data", &password("pw")).unwrap();
        assert_eq!(peek_recipient(&locked), None);
        assert_eq!(peek_recipient(b"short"), None);
    }

    #[test]
    fn wrong_unlock_kind_is_explained() {
        let blob = seal(MAGIC_STEGO, b"data", &password("pw")).unwrap();
        assert!(matches!(
            open(MAGIC_STEGO, &blob, &Unlock::Key(test_key(0))),
            Err(HarisError::InvalidInput(_))
        ));
    }

    #[test]
    fn magic_mismatch() {
        let blob = seal(MAGIC_STEGO, b"data", &password("pw")).unwrap();
        let unlock = Unlock::Password("pw".to_string());
        assert_eq!(
            open(MAGIC_CONTAINER, &blob, &unlock),
            Err(HarisError::InvalidFormat)
        );
    }

    #[test]
    fn iterations_out_of_range() {
        let mut blob = seal(MAGIC_STEGO, b"data", &password("pw")).unwrap();
        blob[6..10].copy_from_slice(&1u32.to_be_bytes());
        let unlock = Unlock::Password("pw".to_string());
        assert_eq!(
            open(MAGIC_STEGO, &blob, &unlock),
            Err(HarisError::InvalidFormat)
        );
    }

    /// تعديل أي بايت في وضع المستلم ← رفض (NFR-03). وضع كلمة المرور مغطى في nfr.rs.
    #[test]
    fn any_tamper_is_rejected() {
        let protection = Protection::Recipient(test_key(0).to_public_key());
        let blob = seal(MAGIC_STEGO, b"data", &protection).unwrap();
        for i in (0..blob.len()).step_by(7).chain([blob.len() - 1]) {
            let mut bad = blob.clone();
            bad[i] ^= 1;
            assert!(open(MAGIC_STEGO, &bad, &Unlock::Key(test_key(0))).is_err());
        }
    }
}
