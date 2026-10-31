//! الجسر: جهات الاتصال (UC-02).

use flutter_rust_bridge::frb;
use haris_core::error::HarisError;
use haris_core::keys;
use haris_core::rsa::RsaPublicKey;
use haris_core::store::{self, ContactRow};

use super::system::audited;

pub struct KeyPreview {
    pub bits: u32,
    pub fingerprint_display: String,
}

pub struct ContactInfo {
    pub contact_id: i64,
    pub display_name: String,
    pub bits: u32,
    pub fingerprint: String,
    pub verified: bool,
    pub imported_at: String,
    pub endpoint_id: Option<String>,
}

impl From<ContactRow> for ContactInfo {
    fn from(r: ContactRow) -> Self {
        ContactInfo {
            contact_id: r.contact_id,
            display_name: r.display_name,
            bits: r.key_bits,
            fingerprint: keys::group_fingerprint(&r.fingerprint),
            verified: r.verified,
            imported_at: r.imported_at,
            endpoint_id: r.endpoint_id,
        }
    }
}

/// المفتاح العام لجهة اتصال محفوظة.
pub(crate) fn contact_public_key(contact_id: i64) -> haris_core::error::Result<RsaPublicKey> {
    let contact = store::contact_get(contact_id)?
        .ok_or_else(|| HarisError::InvalidInput("جهة الاتصال غير موجودة".to_string()))?;
    keys::parse_public_pem(&contact.public_key_pem)
}

/// معاينة البصمة قبل الاستيراد.
#[frb(sync)]
pub fn inspect_public_key(pem: String) -> anyhow::Result<KeyPreview> {
    let key = keys::parse_public_pem(&pem)?;
    Ok(KeyPreview {
        bits: keys::key_bits(&key),
        fingerprint_display: keys::fingerprint_display(keys::fingerprint(&key)?),
    })
}

/// استيراد مفتاح عام؛ البصمة المكررة ترفض باسم صاحبها (UC-02 4b).
pub fn import_contact(name: String, pem: String) -> anyhow::Result<ContactInfo> {
    let result = (|| {
        let key = keys::parse_public_pem(&pem)?;
        let fp = keys::fingerprint_hex(keys::fingerprint(&key)?);
        if let Some(existing) = store::contact_by_fingerprint(&fp)? {
            return Err(HarisError::InvalidInput(format!(
                "المفتاح موجود باسم {}",
                existing.display_name
            )));
        }
        let normalized = keys::public_pem(&key)?;
        store::contact_insert(&name, &normalized, keys::key_bits(&key), &fp)
    })();
    audited("KEY_IMPORT", None, result).map(ContactInfo::from)
}

pub fn list_contacts() -> anyhow::Result<Vec<ContactInfo>> {
    Ok(store::contact_list()?
        .into_iter()
        .map(ContactInfo::from)
        .collect())
}

/// المستخدم طابق البصمة عبر قناة أخرى (FR-04).
pub fn mark_verified(contact_id: i64) -> anyhow::Result<()> {
    Ok(store::contact_mark_verified(contact_id)?)
}

pub fn delete_contact(contact_id: i64) -> anyhow::Result<()> {
    audited("KEY_DELETE", None, store::contact_delete(contact_id))
}
