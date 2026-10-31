//! الجسر: فتح الجلسة. المفتاح الخاص لا يعبر إلى Dart كبايتات أبدًا.

use flutter_rust_bridge::frb;
use haris_core::error::HarisError;
use haris_core::rsa::{RsaPrivateKey, RsaPublicKey};
use haris_core::{keys, store};

use super::system::audited;

/// المفتاح الخاص المفتوح: نوع معتم لا يرى Dart محتواه.
#[frb(opaque)]
#[allow(dead_code)] // public جزء من تعريف النوع المعتمد في الخطة.
pub struct UnlockedKey {
    pub(crate) key_id: i64,
    pub(crate) private: RsaPrivateKey,
    pub(crate) public: RsaPublicKey,
}

/// رقم المفتاح المفتوح في الجلسة.
#[frb(sync)]
pub fn unlocked_key_id(key: &UnlockedKey) -> i64 {
    key.key_id
}

/// هل توجد هوية محفوظة؟
#[frb(sync)]
pub fn has_identity() -> anyhow::Result<bool> {
    Ok(store::key_primary()?.is_some())
}

/// فتح المفتاح الأساسي بكلمة المرور (FR-02).
pub fn unlock_primary(password: String) -> anyhow::Result<UnlockedKey> {
    let result = store::key_primary().and_then(|row| {
        let row = row.ok_or_else(|| HarisError::InvalidInput("لا توجد هوية".to_string()))?;
        let private = keys::unlock(&row.private_key_pem_enc, &password)?;
        let public = private.to_public_key();
        Ok(UnlockedKey {
            key_id: row.key_id,
            private,
            public,
        })
    });
    audited("UNLOCK", None, result)
}
