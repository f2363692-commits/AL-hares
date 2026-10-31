//! KeyIdentity: توليد RSA وحماية المفتاح الخاص والبصمات والتغليف والتوقيع.

use aes_gcm::aead::OsRng;
use pkcs8::{LineEnding, PrivateKeyInfo};
use rsa::pkcs8::{DecodePrivateKey, DecodePublicKey, EncodePrivateKey, EncodePublicKey};
use rsa::traits::PublicKeyParts;
use rsa::{Oaep, Pss, RsaPrivateKey, RsaPublicKey};
use sha2::Sha256;
use zeroize::Zeroizing;

use crate::crypto::{PBKDF2_ITERATIONS, random_bytes, sha256};
use crate::error::{HarisError, Result};

pub const MIN_BITS: usize = 2048;

fn invalid_key(reason: &str) -> HarisError {
    HarisError::InvalidKey(reason.to_string())
}

/// توليد زوج مفاتيح؛ الأطوال المقبولة 2048/3072/4096 فقط (FR-01).
pub fn generate(bits: u32) -> Result<RsaPrivateKey> {
    if !matches!(bits, 2048 | 3072 | 4096) {
        return Err(HarisError::InvalidInput(
            "طول المفتاح يجب أن يكون 2048 أو 3072 أو 4096".to_string(),
        ));
    }
    RsaPrivateKey::new(&mut OsRng, bits as usize).map_err(|_| invalid_key("تعذّر توليد المفتاح"))
}

/// PKCS#8 PEM مشفّر: PBES2 (PBKDF2-HMAC-SHA256 100k + AES-256-CBC) — FR-02.
pub fn private_to_encrypted_pem(key: &RsaPrivateKey, password: &str) -> Result<String> {
    let salt = random_bytes::<16>();
    let iv = random_bytes::<16>();
    let params =
        pkcs8::pkcs5::pbes2::Parameters::pbkdf2_sha256_aes256cbc(PBKDF2_ITERATIONS, &salt, &iv)
            .map_err(|_| invalid_key("معاملات التشفير غير صالحة"))?;
    let der = key
        .to_pkcs8_der()
        .map_err(|_| invalid_key("تعذّر ترميز المفتاح"))?;
    let info =
        PrivateKeyInfo::try_from(der.as_bytes()).map_err(|_| invalid_key("تعذّر ترميز المفتاح"))?;
    let encrypted = info
        .encrypt_with_params(params, password)
        .map_err(|_| invalid_key("تعذّر تشفير المفتاح"))?;
    let pem = encrypted
        .to_pem("ENCRYPTED PRIVATE KEY", LineEnding::LF)
        .map_err(|_| invalid_key("تعذّر ترميز المفتاح"))?;
    Ok(pem.to_string())
}

/// فتح المفتاح الخاص بكلمة المرور.
pub fn unlock(enc_pem: &str, password: &str) -> Result<RsaPrivateKey> {
    RsaPrivateKey::from_pkcs8_encrypted_pem(enc_pem, password)
        .map_err(|_| HarisError::WrongPassword)
}

/// المفتاح العام بصيغة SPKI PEM.
pub fn public_pem(key: &RsaPublicKey) -> Result<String> {
    key.to_public_key_pem(LineEnding::LF)
        .map_err(|_| invalid_key("تعذّر ترميز المفتاح العام"))
}

/// قراءة مفتاح عام؛ يُرفض أي نص آخر وأي طول أقل من 2048.
pub fn parse_public_pem(pem: &str) -> Result<RsaPublicKey> {
    let key = RsaPublicKey::from_public_key_pem(pem.trim())
        .map_err(|_| invalid_key("النص ليس مفتاحًا عامًا بصيغة PEM"))?;
    if key.size() * 8 < MIN_BITS {
        return Err(invalid_key("طول المفتاح أقل من 2048 بت"));
    }
    Ok(key)
}

pub fn key_bits(key: &RsaPublicKey) -> u32 {
    (key.size() * 8) as u32
}

/// البصمة: SHA-256 على DER للمفتاح العام (SPKI).
pub fn fingerprint(key: &RsaPublicKey) -> Result<[u8; 32]> {
    let der = key
        .to_public_key_der()
        .map_err(|_| invalid_key("تعذّر ترميز المفتاح العام"))?;
    Ok(sha256(der.as_bytes()))
}

/// البصمة كما تُخزَّن في القاعدة: 64 hex كبيرة متصلة.
pub fn fingerprint_hex(fp: [u8; 32]) -> String {
    hex::encode_upper(fp)
}

/// عرض البصمة: 64 hex كبيرة مجمّعة كل 4.
pub fn fingerprint_display(fp: [u8; 32]) -> String {
    group_fingerprint(&fingerprint_hex(fp))
}

/// تجميع بصمة hex متصلة كل 4 للعرض.
pub fn group_fingerprint(hex: &str) -> String {
    hex.as_bytes()
        .chunks(4)
        .map(|c| String::from_utf8_lossy(c).into_owned())
        .collect::<Vec<_>>()
        .join(" ")
}

/// تغيير كلمة مرور المفتاح الخاص (FR-05).
pub fn change_password(enc_pem: &str, old: &str, new: &str) -> Result<String> {
    let key = unlock(enc_pem, old)?;
    private_to_encrypted_pem(&key, new)
}

/// تغليف مفتاح الجلسة بـ RSA-OAEP مع SHA-256.
pub fn oaep_wrap(key: &RsaPublicKey, session_key: &[u8; 32]) -> Result<Vec<u8>> {
    key.encrypt(&mut OsRng, Oaep::new::<Sha256>(), session_key)
        .map_err(|_| invalid_key("تعذّر تغليف مفتاح الجلسة"))
}

pub fn oaep_unwrap(key: &RsaPrivateKey, wrapped: &[u8]) -> Result<Zeroizing<[u8; 32]>> {
    let plain = Zeroizing::new(
        key.decrypt(Oaep::new::<Sha256>(), wrapped)
            .map_err(|_| HarisError::Integrity)?,
    );
    if plain.len() != 32 {
        return Err(HarisError::Integrity);
    }
    let mut out = Zeroizing::new([0u8; 32]);
    out.copy_from_slice(&plain);
    Ok(out)
}

/// توقيع RSA-PSS مع SHA-256 (MGF1-SHA256).
pub fn pss_sign(key: &RsaPrivateKey, msg: &[u8]) -> Result<Vec<u8>> {
    key.sign_with_rng(&mut OsRng, Pss::new::<Sha256>(), &sha256(msg))
        .map_err(|_| invalid_key("تعذّر التوقيع"))
}

pub fn pss_verify(key: &RsaPublicKey, msg: &[u8], sig: &[u8]) -> Result<()> {
    key.verify(Pss::new::<Sha256>(), &sha256(msg), sig)
        .map_err(|_| HarisError::BadSignature)
}

/// مفتاح 2048 مشترك للاختبارات (توليد RSA بطيء).
#[cfg(test)]
pub(crate) fn test_key(index: usize) -> &'static RsaPrivateKey {
    use std::sync::OnceLock;
    static KEYS: [OnceLock<RsaPrivateKey>; 3] = [OnceLock::new(), OnceLock::new(), OnceLock::new()];
    KEYS[index].get_or_init(|| generate(2048).unwrap())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn shared() -> &'static RsaPrivateKey {
        test_key(0)
    }

    #[test]
    fn rejects_bad_lengths() {
        assert!(generate(1024).is_err());
        assert!(generate(2047).is_err());
    }

    #[test]
    fn encrypted_pem_roundtrip() {
        let pem = private_to_encrypted_pem(shared(), "كلمة-سر").unwrap();
        assert!(pem.contains("BEGIN ENCRYPTED PRIVATE KEY"));
        assert!(!pem.contains("BEGIN PRIVATE KEY"));
        assert_eq!(&unlock(&pem, "كلمة-سر").unwrap(), shared());
        assert_eq!(unlock(&pem, "خطأ"), Err(HarisError::WrongPassword));
    }

    #[test]
    fn password_change() {
        let pem = private_to_encrypted_pem(shared(), "old").unwrap();
        assert_eq!(
            change_password(&pem, "bad", "new"),
            Err(HarisError::WrongPassword)
        );
        let pem2 = change_password(&pem, "old", "new").unwrap();
        assert!(unlock(&pem2, "new").is_ok());
        assert!(unlock(&pem2, "old").is_err());
    }

    #[test]
    fn wrap_unwrap() {
        let k = [5u8; 32];
        let wrapped = oaep_wrap(&shared().to_public_key(), &k).unwrap();
        assert_eq!(*oaep_unwrap(shared(), &wrapped).unwrap(), k);
        let mut bad = wrapped.clone();
        bad[0] ^= 1;
        assert!(oaep_unwrap(shared(), &bad).is_err());
    }

    #[test]
    fn sign_verify() {
        let sig = pss_sign(shared(), b"msg").unwrap();
        let public = shared().to_public_key();
        assert!(pss_verify(&public, b"msg", &sig).is_ok());
        assert_eq!(
            pss_verify(&public, b"msG", &sig),
            Err(HarisError::BadSignature)
        );
    }

    #[test]
    fn fingerprint_is_stable() {
        let public = shared().to_public_key();
        let parsed = parse_public_pem(&public_pem(&public).unwrap()).unwrap();
        let fp = fingerprint(&public).unwrap();
        assert_eq!(fp, fingerprint(&parsed).unwrap());
        let shown = fingerprint_display(fp);
        assert_eq!(shown.split(' ').count(), 16);
        assert_eq!(shown.len(), 64 + 15);
        assert_eq!(shown, shown.to_uppercase());
    }

    #[test]
    fn rejects_random_text() {
        assert!(matches!(
            parse_public_pem("hello"),
            Err(HarisError::InvalidKey(_))
        ));
    }

    #[test]
    fn rejects_short_public_key() {
        let small = RsaPrivateKey::new(&mut OsRng, 1024).unwrap();
        let pem = public_pem(&small.to_public_key()).unwrap();
        assert!(matches!(
            parse_public_pem(&pem),
            Err(HarisError::InvalidKey(_))
        ));
    }
}
