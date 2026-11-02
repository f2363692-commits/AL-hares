//! الجسر: الرسائل المشفّرة الموقّعة (UC-03, UC-04).

use haris_core::error::HarisError;
use haris_core::{envelope, keys, store};

use super::contacts::contact_public_key;
use super::session::{my_key_with_fingerprint, UnlockedKey};
use super::system::audited;

pub struct DecryptedMessage {
    pub text: String,
    pub sender_name: String,
    pub sender_fingerprint: String,
    pub sender_verified: bool,
}

/// المرسل المذكور في الظرف. لم يُتحقق من توقيعه بعد؛ التحقق عند الفك (FR-11).
pub struct MessageSender {
    /// رقم جهة الاتصال؛ لا شيء إن كان المرسل غير معروف.
    pub contact_id: Option<i64>,
    pub fingerprint: String,
    pub verified: bool,
}

/// قراءة بصمة المرسل من الظرف ومطابقتها مع جهات الاتصال، بلا فك.
#[flutter_rust_bridge::frb(sync)]
pub fn message_sender(armored: String) -> anyhow::Result<MessageSender> {
    let fp = envelope::peek_sender(&armored)?;
    let contact = store::contact_by_fingerprint(&keys::fingerprint_hex(fp))?;
    Ok(MessageSender {
        contact_id: contact.as_ref().map(|c| c.contact_id),
        fingerprint: keys::fingerprint_display(fp),
        verified: contact.is_some_and(|c| c.verified),
    })
}

/// أرقام مفاتيحي الموجودة في قائمة مستلمي الظرف، من تحليل الصيغة فقط.
#[flutter_rust_bridge::frb(sync)]
pub fn my_recipient_keys(armored: String) -> anyhow::Result<Vec<i64>> {
    let recipients = envelope::peek_recipients(&armored)?;
    let mut mine = Vec::new();
    for fp in recipients {
        if let Some(id) = my_key_with_fingerprint(fp)? {
            mine.push(id);
        }
    }
    Ok(mine)
}

/// الظرف ليس موجهًا لأي من مفاتيحي: رفض مسجَّل دون طلب كلمة مرور (FR-11).
pub fn reject_not_for_me() -> anyhow::Result<()> {
    audited("MSG_DECRYPT", None, Err(HarisError::NotForYou))
}

/// المفتاح العام المختار ليس مفتاح مرسل الظرف: رفض مسجَّل دون طلب كلمة مرور (FR-11).
pub fn reject_wrong_sender() -> anyhow::Result<()> {
    audited(
        "MSG_DECRYPT",
        None,
        Err(HarisError::InvalidInput(
            "المفتاح العام المختار ليس مفتاح مرسل هذه الرسالة".to_string(),
        )),
    )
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
            recipients.push(contact_public_key(*id)?);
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
