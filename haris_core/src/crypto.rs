//! CryptoCore: AES-256-GCM و PBKDF2 و SHA-256 والعشوائية (NFR-01, NFR-02).

use aes_gcm::aead::{Aead, KeyInit, OsRng, Payload, rand_core::RngCore};
use aes_gcm::{Aes256Gcm, Key, Nonce};
use pbkdf2::pbkdf2_hmac;
use sha2::{Digest, Sha256};
use zeroize::Zeroizing;

use crate::error::{HarisError, Result};

/// عدد تكرارات PBKDF2 المعتمد (Table 2-1).
pub const PBKDF2_ITERATIONS: u32 = 100_000;
/// أقل وأعلى عدد تكرارات يُقبل عند قراءة الصيغ.
pub const MIN_ITER: u32 = 10_000;
pub const MAX_ITER: u32 = 10_000_000;

/// بايتات عشوائية من مصدر النظام الآمن (NFR-02).
pub fn random_bytes<const N: usize>() -> [u8; N] {
    let mut out = [0u8; N];
    OsRng.fill_bytes(&mut out);
    out
}

pub fn sha256(data: &[u8]) -> [u8; 32] {
    Sha256::digest(data).into()
}

pub fn sha256_hex(data: &[u8]) -> String {
    hex::encode(sha256(data))
}

/// اشتقاق مفتاح 256-bit من كلمة مرور (PBKDF2-HMAC-SHA-256).
pub fn derive_key(password: &str, salt: &[u8; 16], iterations: u32) -> Zeroizing<[u8; 32]> {
    derive_raw(password.as_bytes(), salt, iterations)
}

fn derive_raw(password: &[u8], salt: &[u8], iterations: u32) -> Zeroizing<[u8; 32]> {
    let mut key = Zeroizing::new([0u8; 32]);
    pbkdf2_hmac::<Sha256>(password, salt, iterations, key.as_mut());
    key
}

/// تشفير AES-256-GCM بـ nonce عشوائي 12 بايت لكل عملية؛ الناتج ct‖tag.
pub fn gcm_encrypt(key: &[u8; 32], aad: &[u8], plaintext: &[u8]) -> Result<([u8; 12], Vec<u8>)> {
    let nonce = random_bytes::<12>();
    let ct = gcm_seal(key, &nonce, aad, plaintext)?;
    Ok((nonce, ct))
}

/// تشفير بـ nonce مُحدَّد مسبقًا، للصيغ التي تُدخل الـ nonce نفسه ضمن AAD.
pub(crate) fn gcm_seal(key: &[u8; 32], nonce: &[u8; 12], aad: &[u8], pt: &[u8]) -> Result<Vec<u8>> {
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(key));
    cipher
        .encrypt(Nonce::from_slice(nonce), Payload { msg: pt, aad })
        .map_err(|_| HarisError::Integrity)
}

/// فك AES-256-GCM؛ أي فشل تحقق ← رفض فوري بلا محتوى (NFR-03).
pub fn gcm_decrypt(
    key: &[u8; 32],
    nonce: &[u8; 12],
    aad: &[u8],
    ct_and_tag: &[u8],
) -> Result<Vec<u8>> {
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(key));
    cipher
        .decrypt(
            Nonce::from_slice(nonce),
            Payload {
                msg: ct_and_tag,
                aad,
            },
        )
        .map_err(|_| HarisError::Integrity)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn gcm_known_vector() {
        let ct = gcm_seal(&[0u8; 32], &[0u8; 12], b"", &[0u8; 16]).unwrap();
        assert_eq!(
            hex::encode(ct),
            "cea7403d4d606b6e074ec5d3baf39d18d0d1c8a799996bf0265b98b5d48ab919"
        );
    }

    #[test]
    fn pbkdf2_known_vector() {
        let key = derive_raw(b"password", b"salt", 1);
        assert_eq!(
            hex::encode(key.as_ref()),
            "120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b"
        );
    }

    #[test]
    fn nonce_never_repeats() {
        let key = [7u8; 32];
        let mut seen = HashSet::new();
        for _ in 0..10_000 {
            let (nonce, _) = gcm_encrypt(&key, b"", b"x").unwrap();
            assert!(seen.insert(nonce));
        }
    }

    #[test]
    fn tamper_is_rejected() {
        let key = [9u8; 32];
        let (nonce, mut ct) = gcm_encrypt(&key, b"aad", b"secret").unwrap();
        assert_eq!(gcm_decrypt(&key, &nonce, b"aad", &ct).unwrap(), b"secret");
        assert_eq!(
            gcm_decrypt(&key, &nonce, b"bad", &ct),
            Err(HarisError::Integrity)
        );
        ct[0] ^= 1;
        assert_eq!(
            gcm_decrypt(&key, &nonce, b"aad", &ct),
            Err(HarisError::Integrity)
        );
    }

    #[test]
    fn sha256_known_vector() {
        assert_eq!(
            sha256_hex(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }
}
