//! ChatSession: بروتوكول المحادثة المشفّر فوق أي نقل (FR-26..29).
//! الأمان لا يعتمد على iroh: كل رسالة مشفّرة بـ AES-GCM وموقّعة بـ RSA-PSS.

use std::collections::HashSet;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use chrono::Utc;
use rsa::{RsaPrivateKey, RsaPublicKey};
use serde::{Deserialize, Serialize};
use zeroize::Zeroizing;

use crate::crypto::{gcm_decrypt, gcm_encrypt, random_bytes, sha256};
use crate::envelope::Reader;
use crate::error::{HarisError, Result};
use crate::keys::{fingerprint, fingerprint_hex, oaep_unwrap, oaep_wrap, pss_sign, pss_verify};
use crate::store;

/// فرق الوقت المقبول بين المرسل والمستقبل (FR-27).
const MAX_SKEW_MS: i64 = 5 * 60 * 1000;

/// الجسم الصريح لكل رسالة.
#[derive(Serialize, Deserialize)]
struct Plain {
    id: String,
    ts: i64,
    body: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChatMsg {
    pub id: String,
    pub ts: i64,
    pub body: String,
}

pub struct ChatSession {
    key: Zeroizing<[u8; 32]>,
    me: RsaPrivateKey,
    peer: RsaPublicKey,
    seen: HashSet<String>,
    /// SHA-256(wrapped) الذي يوقّعه المستجيب في ack.
    transcript: [u8; 32],
}

fn replay_error() -> HarisError {
    HarisError::InvalidInput("إعادة إرسال مرفوضة".to_string())
}

fn now_ms() -> i64 {
    Utc::now().timestamp_millis()
}

/// المبادر: توليد مفتاح الجلسة وبناء hello.
pub fn initiate(me: &RsaPrivateKey, peer: &RsaPublicKey) -> Result<(ChatSession, Vec<u8>)> {
    let key = Zeroizing::new(random_bytes::<32>());
    let wrapped = oaep_wrap(peer, &key)?;
    let sender_fp = fingerprint(&me.to_public_key())?;

    let mut signed = Vec::with_capacity(32 + wrapped.len());
    signed.extend_from_slice(&sender_fp);
    signed.extend_from_slice(&wrapped);
    let sig = pss_sign(me, &signed)?;

    let mut hello = Vec::with_capacity(signed.len() + sig.len() + 4);
    hello.extend_from_slice(&sender_fp);
    hello.extend_from_slice(&(wrapped.len() as u16).to_be_bytes());
    hello.extend_from_slice(&wrapped);
    hello.extend_from_slice(&(sig.len() as u16).to_be_bytes());
    hello.extend_from_slice(&sig);

    Ok((
        ChatSession {
            key,
            me: me.clone(),
            peer: peer.clone(),
            seen: HashSet::new(),
            transcript: sha256(&wrapped),
        },
        hello,
    ))
}

/// بصمة المرسل المعلنة، لتحديد جهة الاتصال قبل التحقق.
pub fn hello_sender(hello: &[u8]) -> Result<[u8; 32]> {
    Reader::new(hello).array::<32>()
}

/// المستجيب: التحقق من hello وفك مفتاح الجلسة وبناء ack.
pub fn accept(
    me: &RsaPrivateKey,
    peer: &RsaPublicKey,
    hello: &[u8],
) -> Result<(ChatSession, Vec<u8>)> {
    let mut r = Reader::new(hello);
    let sender_fp = r.array::<32>()?;
    let wrapped_len = r.u16()? as usize;
    let wrapped = r.take(wrapped_len)?;
    let signed_len = r.pos();
    let sig_len = r.u16()? as usize;
    let sig = r.take(sig_len)?;
    if !r.is_empty() || sender_fp != fingerprint(peer)? {
        return Err(HarisError::BadSignature);
    }
    let mut signed = Vec::with_capacity(signed_len);
    signed.extend_from_slice(&sender_fp);
    signed.extend_from_slice(wrapped);
    pss_verify(peer, &signed, sig)?;

    let key = oaep_unwrap(me, wrapped)?;
    let transcript = sha256(wrapped);
    let ack = pss_sign(me, &transcript)?;
    Ok((
        ChatSession {
            key,
            me: me.clone(),
            peer: peer.clone(),
            seen: HashSet::new(),
            transcript,
        },
        ack,
    ))
}

/// المبادر: التحقق من هوية المستجيب.
pub fn confirm(session: &ChatSession, ack: &[u8]) -> Result<()> {
    pss_verify(&session.peer, &session.transcript, ack)
}

impl ChatSession {
    /// تشفير رسالة وتوقيعها؛ يعيد الإطار والمعرّف والوقت.
    pub fn encrypt(&mut self, body: &str) -> Result<(Vec<u8>, String, i64)> {
        self.encrypt_at(body, now_ms())
    }

    fn encrypt_at(&mut self, body: &str, ts: i64) -> Result<(Vec<u8>, String, i64)> {
        let id = hex::encode(random_bytes::<16>());
        let plain = Zeroizing::new(
            serde_json::to_vec(&Plain {
                id: id.clone(),
                ts,
                body: body.to_string(),
            })
            .map_err(|_| HarisError::InvalidFormat)?,
        );
        let (nonce, ct) = gcm_encrypt(&self.key, b"", &plain)?;
        let mut signed = Vec::with_capacity(12 + ct.len());
        signed.extend_from_slice(&nonce);
        signed.extend_from_slice(&ct);
        let sig = pss_sign(&self.me, &signed)?;

        let mut frame = Vec::with_capacity(signed.len() + sig.len() + 6);
        frame.extend_from_slice(&nonce);
        frame.extend_from_slice(&(ct.len() as u32).to_be_bytes());
        frame.extend_from_slice(&ct);
        frame.extend_from_slice(&(sig.len() as u16).to_be_bytes());
        frame.extend_from_slice(&sig);
        self.seen.insert(id.clone());
        Ok((frame, id, ts))
    }

    /// فك إطار: توقيع ← GCM ← معرّف مكرر ← فارق الوقت (FR-27).
    pub fn decrypt(&mut self, frame: &[u8]) -> Result<ChatMsg> {
        let mut r = Reader::new(frame);
        let nonce = r.array::<12>()?;
        let ct_len = r.u32()? as usize;
        let ct = r.take(ct_len)?;
        let sig_len = r.u16()? as usize;
        let sig = r.take(sig_len)?;
        if !r.is_empty() {
            return Err(HarisError::InvalidFormat);
        }
        let mut signed = Vec::with_capacity(12 + ct.len());
        signed.extend_from_slice(&nonce);
        signed.extend_from_slice(ct);
        pss_verify(&self.peer, &signed, sig)?;

        let plain = Zeroizing::new(gcm_decrypt(&self.key, &nonce, b"", ct)?);
        let msg: Plain = serde_json::from_slice(&plain).map_err(|_| HarisError::InvalidFormat)?;
        if (now_ms() - msg.ts).abs() > MAX_SKEW_MS || !self.seen.insert(msg.id.clone()) {
            return Err(replay_error());
        }
        Ok(ChatMsg {
            id: msg.id,
            ts: msg.ts,
            body: msg.body,
        })
    }
}

// ---------- السجل المشفّر (FR-29) ----------

/// اسم إعداد مفتاح التخزين؛ لكل مفتاح خاص إعداده لأن التغليف بمفتاحه العام.
fn storage_setting(me: &RsaPrivateKey) -> Result<String> {
    let fp = fingerprint_hex(fingerprint(&me.to_public_key())?);
    Ok(format!("chat_storage_key.{fp}"))
}

/// مفتاح التخزين: عشوائي 32 بايت يُغلَّف بـ OAEP بمفتاحي العام ويُحفظ base64.
pub fn storage_key(me: &RsaPrivateKey) -> Result<Zeroizing<[u8; 32]>> {
    let name = storage_setting(me)?;
    if let Some(saved) = store::setting_get(&name)? {
        let wrapped = STANDARD
            .decode(saved)
            .map_err(|_| HarisError::InvalidFormat)?;
        return oaep_unwrap(me, &wrapped);
    }
    let key = Zeroizing::new(random_bytes::<32>());
    let wrapped = oaep_wrap(&me.to_public_key(), &key)?;
    store::setting_set(&name, &STANDARD.encode(wrapped))?;
    Ok(key)
}

/// رسالة محفوظة بعد فكها للعرض.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StoredMessage {
    pub id: String,
    pub direction: String,
    pub sent_at: String,
    pub body: String,
    pub verified: bool,
}

/// حفظ رسالة مشفّرة بمفتاح التخزين؛ معرّف الرسالة داخل AAD.
pub fn save_message(
    key: &[u8; 32],
    conversation_id: i64,
    id: &str,
    direction: &str,
    sent_at: &str,
    body: &str,
    verified: bool,
) -> Result<()> {
    let (nonce, ct) = gcm_encrypt(key, id.as_bytes(), body.as_bytes())?;
    store::message_insert(&store::MessageRow {
        message_id: id.to_string(),
        conversation_id,
        direction: direction.to_string(),
        sent_at: sent_at.to_string(),
        body_ciphertext: ct,
        body_nonce: nonce.to_vec(),
        verification_status: if verified { "verified" } else { "unverified" }.to_string(),
    })
}

/// وقت الرسالة (unix ms) بصيغة ISO 8601 المعتمدة في القاعدة.
pub fn ts_to_rfc3339(ts_ms: i64) -> String {
    chrono::DateTime::<Utc>::from_timestamp_millis(ts_ms)
        .unwrap_or_else(Utc::now)
        .to_rfc3339()
}

/// تحميل محادثة وفكها. رسالة شُفّرت بمفتاح آخر تظهر بنص توضيحي بدل محتواها.
pub fn load_conversation(key: &[u8; 32], conversation_id: i64) -> Result<Vec<StoredMessage>> {
    let rows = store::message_list(conversation_id)?;
    Ok(rows
        .into_iter()
        .map(|row| {
            let body = <[u8; 12]>::try_from(row.body_nonce.as_slice())
                .ok()
                .and_then(|nonce| {
                    gcm_decrypt(key, &nonce, row.message_id.as_bytes(), &row.body_ciphertext).ok()
                })
                .and_then(|plain| String::from_utf8(plain).ok())
                .unwrap_or_else(|| "[رسالة مشفّرة بمفتاح آخر]".to_string());
            StoredMessage {
                id: row.message_id,
                direction: row.direction,
                sent_at: row.sent_at,
                body,
                verified: row.verification_status == "verified",
            }
        })
        .collect())
}

/// حذف محادثة ورسائلها.
pub fn delete_conversation(conversation_id: i64) -> Result<()> {
    store::conversation_delete(conversation_id)
}

/// حفظ عنوان اتصال جهة الاتصال.
pub fn set_contact_endpoint(contact_id: i64, endpoint_id: Option<&str>) -> Result<()> {
    store::contact_set_endpoint(contact_id, endpoint_id)
}

/// مفتاح نقل iroh الثابت: 32 بايت مغلَّفة بمفتاحي العام، فيثبت العنوان بين التشغيلات.
pub fn transport_key(me: &RsaPrivateKey) -> Result<Zeroizing<[u8; 32]>> {
    let fp = fingerprint_hex(fingerprint(&me.to_public_key())?);
    let name = format!("transport_key.{fp}");
    if let Some(saved) = store::setting_get(&name)? {
        let wrapped = STANDARD
            .decode(saved)
            .map_err(|_| HarisError::InvalidFormat)?;
        return oaep_unwrap(me, &wrapped);
    }
    let bytes = Zeroizing::new(random_bytes::<32>());
    let wrapped = oaep_wrap(&me.to_public_key(), &bytes)?;
    store::setting_set(&name, &STANDARD.encode(wrapped))?;
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::keys::test_key;

    fn pair() -> (ChatSession, ChatSession) {
        let (a, b) = (test_key(0), test_key(1));
        let (mut alice, hello) = initiate(a, &b.to_public_key()).unwrap();
        assert_eq!(
            hello_sender(&hello).unwrap(),
            fingerprint(&a.to_public_key()).unwrap()
        );
        let (bob, ack) = accept(b, &a.to_public_key(), &hello).unwrap();
        confirm(&alice, &ack).unwrap();
        alice.seen.clear();
        (alice, bob)
    }

    #[test]
    fn full_handshake_and_both_directions() {
        let (mut alice, mut bob) = pair();
        let (frame, id, ts) = alice.encrypt("مرحبا 🌙").unwrap();
        let got = bob.decrypt(&frame).unwrap();
        assert_eq!((got.id, got.ts, got.body.as_str()), (id, ts, "مرحبا 🌙"));
        let (frame, _, _) = bob.encrypt("أهلًا").unwrap();
        assert_eq!(alice.decrypt(&frame).unwrap().body, "أهلًا");
    }

    #[test]
    fn replayed_frame_is_rejected() {
        let (mut alice, mut bob) = pair();
        let (frame, _, _) = alice.encrypt("x").unwrap();
        bob.decrypt(&frame).unwrap();
        assert_eq!(bob.decrypt(&frame), Err(replay_error()));
    }

    #[test]
    fn old_timestamp_is_rejected() {
        let (mut alice, mut bob) = pair();
        let (frame, _, _) = alice
            .encrypt_at("x", now_ms() - MAX_SKEW_MS - 1000)
            .unwrap();
        assert_eq!(bob.decrypt(&frame), Err(replay_error()));
    }

    #[test]
    fn third_party_signature_is_rejected() {
        let (a, b, c) = (test_key(0), test_key(1), test_key(2));
        let (mut alice, hello) = initiate(a, &b.to_public_key()).unwrap();
        let (mut bob, ack) = accept(b, &a.to_public_key(), &hello).unwrap();
        confirm(&alice, &ack).unwrap();
        // طرف ثالث يعرف مفتاح الجلسة نظريًا لكنه لا يملك مفتاح Alice.
        let mut mallory = ChatSession {
            key: Zeroizing::new(*alice.key),
            me: c.clone(),
            peer: b.to_public_key(),
            seen: HashSet::new(),
            transcript: [0; 32],
        };
        let (frame, _, _) = mallory.encrypt("زائفة").unwrap();
        assert_eq!(bob.decrypt(&frame), Err(HarisError::BadSignature));
        let (frame, _, _) = alice.encrypt("حقيقية").unwrap();
        assert!(bob.decrypt(&frame).is_ok());
    }

    #[test]
    fn tampered_frame_is_rejected() {
        let (mut alice, mut bob) = pair();
        let (mut frame, _, _) = alice.encrypt("x").unwrap();
        frame[20] ^= 1;
        assert!(bob.decrypt(&frame).is_err());
    }

    #[test]
    fn handshake_rejects_impostors() {
        let (a, b, c) = (test_key(0), test_key(1), test_key(2));
        let (alice, hello) = initiate(a, &b.to_public_key()).unwrap();
        // المرسل المعلن a لكن المتوقع c.
        assert!(accept(b, &c.to_public_key(), &hello).is_err());
        // ack من طرف غير المستجيب.
        let forged = pss_sign(c, &alice.transcript).unwrap();
        assert_eq!(confirm(&alice, &forged), Err(HarisError::BadSignature));
        // hello معدّل.
        let mut bad = hello.clone();
        bad[40] ^= 1;
        assert!(accept(b, &a.to_public_key(), &bad).is_err());
    }

    #[test]
    fn storage_key_is_stable_and_history_is_encrypted() {
        let _g = store::test_db();
        let me = test_key(0);
        let key = storage_key(me).unwrap();
        assert_eq!(*storage_key(me).unwrap(), *key);

        let contact = store::contact_insert("أ", "pub", 2048, "FP").unwrap();
        let conv = store::conversation_get_or_create(contact.contact_id).unwrap();
        save_message(&key, conv, "m1", "sent", "2026-01-01T00:00:00Z", "سر", true).unwrap();

        let rows = store::message_list(conv).unwrap();
        assert_ne!(rows[0].body_ciphertext, "سر".as_bytes());
        let loaded = load_conversation(&key, conv).unwrap();
        assert_eq!(loaded[0].body, "سر");
        assert!(loaded[0].verified);

        let other = [1u8; 32];
        assert!(
            load_conversation(&other, conv).unwrap()[0]
                .body
                .contains('[')
        );

        delete_conversation(conv).unwrap();
        assert!(store::message_list(conv).unwrap().is_empty());
    }

    #[test]
    fn contact_endpoint_is_saved() {
        let _g = store::test_db();
        let contact = store::contact_insert("أ", "pub", 2048, "FP").unwrap();
        assert_eq!(contact.endpoint_id, None);
        set_contact_endpoint(contact.contact_id, Some("abc")).unwrap();
        let row = store::contact_get(contact.contact_id).unwrap().unwrap();
        assert_eq!(row.endpoint_id.as_deref(), Some("abc"));
    }

    #[test]
    fn transport_key_is_stable() {
        let _g = store::test_db();
        let me = test_key(0);
        assert_eq!(*transport_key(me).unwrap(), *transport_key(me).unwrap());
    }
}
