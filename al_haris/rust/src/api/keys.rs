//! الجسر: مفاتيحي (UC-01).

use haris_core::error::HarisError;
use haris_core::keys;
use haris_core::store::{self, KeyRow};

use super::system::audited;

pub struct KeyInfo {
    pub key_id: i64,
    pub owner_name: String,
    pub bits: u32,
    pub fingerprint: String,
    pub is_primary: bool,
    pub created_at: String,
}

impl From<KeyRow> for KeyInfo {
    fn from(r: KeyRow) -> Self {
        KeyInfo {
            key_id: r.key_id,
            owner_name: r.owner_name,
            bits: r.key_bits,
            fingerprint: keys::group_fingerprint(&r.fingerprint),
            is_primary: r.is_primary,
            created_at: r.created_at,
        }
    }
}

fn require_key(key_id: i64) -> haris_core::error::Result<KeyRow> {
    store::key_get(key_id)?
        .ok_or_else(|| HarisError::InvalidInput("المفتاح غير موجود".to_string()))
}

/// إنشاء زوج مفاتيح؛ أول مفتاح يصبح الأساسي (FR-01, FR-02).
pub fn create_identity(owner_name: String, bits: u32, password: String) -> anyhow::Result<KeyInfo> {
    let result = (|| {
        let private = keys::generate(bits)?;
        let public = private.to_public_key();
        let enc = keys::private_to_encrypted_pem(&private, &password)?;
        let fp = keys::fingerprint_hex(keys::fingerprint(&public)?);
        store::key_insert(&owner_name, bits, &keys::public_pem(&public)?, &enc, &fp)
    })();
    audited("KEY_GENERATE", None, result).map(KeyInfo::from)
}

pub fn list_my_keys() -> anyhow::Result<Vec<KeyInfo>> {
    Ok(store::key_list()?.into_iter().map(KeyInfo::from).collect())
}

pub fn set_primary(key_id: i64) -> anyhow::Result<()> {
    Ok(store::key_set_primary(key_id)?)
}

pub fn delete_key(key_id: i64) -> anyhow::Result<()> {
    audited("KEY_DELETE", None, store::key_delete(key_id))
}

/// تغيير كلمة مرور المفتاح الخاص (FR-05).
pub fn change_key_password(key_id: i64, old: String, new: String) -> anyhow::Result<()> {
    let result = require_key(key_id).and_then(|row| {
        let enc = keys::change_password(&row.private_key_pem_enc, &old, &new)?;
        store::key_update_private(key_id, &enc)
    });
    audited("KEY_PASSWORD_CHANGE", None, result)
}

pub fn export_public_pem(key_id: i64) -> anyhow::Result<String> {
    Ok(require_key(key_id)?.public_key_pem)
}
