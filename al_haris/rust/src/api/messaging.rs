//! الجسر: الرسائل المشفّرة الموقّعة (UC-03, UC-04).

use haris_core::error::HarisError;
use haris_core::{envelope, keys, store};

use super::session::UnlockedKey;
use super::system::audited;

pub struct DecryptedMessage {
    pub text: String,
    pub sender_name: String,
    pub sender_fingerprint: String,
    pub sender_verified: bool,
}

/// تشفير رسالة لجهات اتصال محددة (FR-07..10).
pub fn encrypt_message(
    key: &UnlockedKey,
    text: String,
    recipient_contact_ids: Vec<i64>,
) -> anyhow::Result<String> {
    let result = (|| {
        let mut recipients = Vec::with_capacity(recipient_contact_ids.len());
        for id in &recipient_contact_ids {
            let contact = store::contact_get(*id)?
                .ok_or_else(|| HarisError::InvalidInput("جهة الاتصال غير موجودة".to_string()))?;
            recipients.push(keys::parse_public_pem(&contact.public_key_pem)?);
        }
        envelope::seal(&text, &key.private, &recipients)
    })();
    audited("MSG_ENCRYPT", None, result)
}

/// فك رسالة؛ المرسل يجب أن يكون جهة اتصال معروفة (FR-11).
pub fn decrypt_message(key: &UnlockedKey, armored: String) -> anyhow::Result<DecryptedMessage> {
    let result = (|| {
        let fp = envelope::peek_sender(&armored)?;
        let sender = store::contact_by_fingerprint(&keys::fingerprint_hex(fp))?
            .ok_or(HarisError::UnknownSender)?;
        let sender_pub = keys::parse_public_pem(&sender.public_key_pem)?;
        let text = envelope::open(&armored, &sender_pub, &key.private)?;
        Ok(DecryptedMessage {
            text,
            sender_name: sender.display_name,
            sender_fingerprint: keys::fingerprint_display(fp),
            sender_verified: sender.verified,
        })
    })();
    audited("MSG_DECRYPT", None, result)
}
