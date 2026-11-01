//! Envelope: ظرف الرسائل المشفّرة والموقّعة ALHARIS1. (FR-07..12).

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use rsa::{RsaPrivateKey, RsaPublicKey};
use zeroize::Zeroizing;

use crate::crypto::{gcm_decrypt, gcm_encrypt, random_bytes};
use crate::error::{HarisError, Result};
use crate::keys::{fingerprint, oaep_unwrap, oaep_wrap, pss_sign, pss_verify};

pub const PREFIX: &str = "ALHARIS1.";
const VERSION: u8 = 1;
pub const MAX_RECIPIENTS: usize = 10;

/// قارئ بايتات آمن: أي تجاوز للحدود ← صيغة غير صالحة.
pub(crate) struct Reader<'a> {
    data: &'a [u8],
    pos: usize,
}

impl<'a> Reader<'a> {
    pub(crate) fn new(data: &'a [u8]) -> Self {
        Reader { data, pos: 0 }
    }

    pub(crate) fn pos(&self) -> usize {
        self.pos
    }

    pub(crate) fn take(&mut self, n: usize) -> Result<&'a [u8]> {
        let end = self.pos.checked_add(n).ok_or(HarisError::InvalidFormat)?;
        let out = self
            .data
            .get(self.pos..end)
            .ok_or(HarisError::InvalidFormat)?;
        self.pos = end;
        Ok(out)
    }

    pub(crate) fn u8(&mut self) -> Result<u8> {
        Ok(self.take(1)?[0])
    }

    pub(crate) fn u16(&mut self) -> Result<u16> {
        let b = self.take(2)?;
        Ok(u16::from_be_bytes([b[0], b[1]]))
    }

    pub(crate) fn u32(&mut self) -> Result<u32> {
        let b = self.take(4)?;
        Ok(u32::from_be_bytes([b[0], b[1], b[2], b[3]]))
    }

    pub(crate) fn array<const N: usize>(&mut self) -> Result<[u8; N]> {
        let mut out = [0u8; N];
        out.copy_from_slice(self.take(N)?);
        Ok(out)
    }

    pub(crate) fn rest(&mut self) -> &'a [u8] {
        let out = &self.data[self.pos..];
        self.pos = self.data.len();
        out
    }

    pub(crate) fn is_empty(&self) -> bool {
        self.pos == self.data.len()
    }
}

/// مكوّنات الظرف بعد التحليل، بلا أي تحقق تشفيري بعد.
struct Parsed<'a> {
    sender_fp: [u8; 32],
    recipients: Vec<([u8; 32], &'a [u8])>,
    header: &'a [u8],
    nonce: [u8; 12],
    ciphertext: &'a [u8],
    signed: &'a [u8],
    signature: &'a [u8],
}

fn parse(binary: &[u8]) -> Result<Parsed<'_>> {
    let mut r = Reader::new(binary);
    if r.u8()? != VERSION {
        return Err(HarisError::InvalidFormat);
    }
    let sender_fp = r.array::<32>()?;
    let count = r.u8()? as usize;
    if !(1..=MAX_RECIPIENTS).contains(&count) {
        return Err(HarisError::InvalidFormat);
    }
    let mut recipients = Vec::with_capacity(count);
    for _ in 0..count {
        let fp = r.array::<32>()?;
        let len = r.u16()? as usize;
        recipients.push((fp, r.take(len)?));
    }
    let header = &binary[..r.pos()];
    let nonce = r.array::<12>()?;
    let ct_len = r.u32()? as usize;
    let ciphertext = r.take(ct_len)?;
    let signed = &binary[..r.pos()];
    let sig_len = r.u16()? as usize;
    let signature = r.take(sig_len)?;
    if !r.is_empty() {
        return Err(HarisError::InvalidFormat);
    }
    Ok(Parsed {
        sender_fp,
        recipients,
        header,
        nonce,
        ciphertext,
        signed,
        signature,
    })
}

fn decode(armored: &str) -> Result<Vec<u8>> {
    let body = armored
        .trim()
        .strip_prefix(PREFIX)
        .ok_or(HarisError::InvalidFormat)?;
    STANDARD.decode(body).map_err(|_| HarisError::InvalidFormat)
}

/// تشفير نص لمستلم أو أكثر وتوقيعه (FR-07..10, FR-12).
pub fn seal(
    plaintext: &str,
    sender: &RsaPrivateKey,
    recipients: &[RsaPublicKey],
) -> Result<String> {
    if recipients.is_empty() || recipients.len() > MAX_RECIPIENTS {
        return Err(HarisError::InvalidInput(format!(
            "عدد المستلمين يجب أن يكون بين 1 و{MAX_RECIPIENTS}"
        )));
    }
    let session_key = Zeroizing::new(random_bytes::<32>());
    let mut out = vec![VERSION];
    out.extend_from_slice(&fingerprint(&sender.to_public_key())?);
    out.push(recipients.len() as u8);
    for recipient in recipients {
        let wrapped = oaep_wrap(recipient, &session_key)?;
        out.extend_from_slice(&fingerprint(recipient)?);
        out.extend_from_slice(&(wrapped.len() as u16).to_be_bytes());
        out.extend_from_slice(&wrapped);
    }
    // ترويسة الصيغة كاملة داخل AAD.
    let (nonce, ct) = gcm_encrypt(&session_key, &out, plaintext.as_bytes())?;
    out.extend_from_slice(&nonce);
    out.extend_from_slice(&(ct.len() as u32).to_be_bytes());
    out.extend_from_slice(&ct);
    let signature = pss_sign(sender, &out)?;
    out.extend_from_slice(&(signature.len() as u16).to_be_bytes());
    out.extend_from_slice(&signature);
    Ok(format!("{PREFIX}{}", STANDARD.encode(out)))
}

/// بصمة المرسل المعلنة، للبحث عنه في جهات الاتصال قبل التحقق.
pub fn peek_sender(armored: &str) -> Result<[u8; 32]> {
    let binary = decode(armored)?;
    Ok(parse(&binary)?.sender_fp)
}

/// بصمات مستلمي الظرف من تحليل الصيغة فقط، بلا أي فك أو تحقق تشفيري.
pub fn peek_recipients(armored: &str) -> Result<Vec<[u8; 32]>> {
    let binary = decode(armored)?;
    Ok(parse(&binary)?
        .recipients
        .iter()
        .map(|(fp, _)| *fp)
        .collect())
}

/// فتح الظرف بالترتيب الإلزامي: صيغة ← توقيع ← بصمتي ← unwrap ← GCM (FR-11).
pub fn open(armored: &str, sender_pub: &RsaPublicKey, me: &RsaPrivateKey) -> Result<String> {
    let binary = decode(armored)?;
    let parsed = parse(&binary)?;
    if parsed.sender_fp != fingerprint(sender_pub)? {
        return Err(HarisError::BadSignature);
    }
    pss_verify(sender_pub, parsed.signed, parsed.signature)?;
    let my_fp = fingerprint(&me.to_public_key())?;
    let wrapped = parsed
        .recipients
        .iter()
        .find(|(fp, _)| *fp == my_fp)
        .map(|(_, w)| *w)
        .ok_or(HarisError::NotForYou)?;
    let session_key = oaep_unwrap(me, wrapped)?;
    let plain = gcm_decrypt(
        &session_key,
        &parsed.nonce,
        parsed.header,
        parsed.ciphertext,
    )?;
    String::from_utf8(plain).map_err(|_| HarisError::InvalidFormat)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::keys::test_key;

    const TEXT: &str = "مرحبًا بالعالم 🌍 hello";

    fn pubkey(i: usize) -> RsaPublicKey {
        test_key(i).to_public_key()
    }

    #[test]
    fn single_recipient_with_arabic_and_emoji() {
        let armored = seal(TEXT, test_key(0), &[pubkey(1)]).unwrap();
        assert!(armored.starts_with(PREFIX));
        assert_eq!(open(&armored, &pubkey(0), test_key(1)).unwrap(), TEXT);
        assert_eq!(
            peek_sender(&armored).unwrap(),
            fingerprint(&pubkey(0)).unwrap()
        );
    }

    #[test]
    fn every_recipient_can_open() {
        let armored = seal(TEXT, test_key(0), &[pubkey(1), pubkey(2)]).unwrap();
        assert_eq!(open(&armored, &pubkey(0), test_key(1)).unwrap(), TEXT);
        assert_eq!(open(&armored, &pubkey(0), test_key(2)).unwrap(), TEXT);
    }

    #[test]
    fn peek_recipients_lists_all_without_decrypting() {
        let armored = seal(TEXT, test_key(0), &[pubkey(1), pubkey(2)]).unwrap();
        assert_eq!(
            peek_recipients(&armored).unwrap(),
            vec![
                fingerprint(&pubkey(1)).unwrap(),
                fingerprint(&pubkey(2)).unwrap()
            ]
        );
        assert_eq!(peek_recipients("hello"), Err(HarisError::InvalidFormat));
    }

    #[test]
    fn recipient_count_limits() {
        assert!(seal(TEXT, test_key(0), &[]).is_err());
        let many = vec![pubkey(1); MAX_RECIPIENTS + 1];
        assert!(seal(TEXT, test_key(0), &many).is_err());
    }

    #[test]
    fn not_for_me() {
        let armored = seal(TEXT, test_key(0), &[pubkey(1)]).unwrap();
        assert_eq!(
            open(&armored, &pubkey(0), test_key(2)),
            Err(HarisError::NotForYou)
        );
    }

    #[test]
    fn forged_signature_is_rejected() {
        // طرف ثالث يدّعي أن المرسل هو المفتاح 0.
        let armored = seal(TEXT, test_key(2), &[pubkey(1)]).unwrap();
        assert_eq!(
            open(&armored, &pubkey(0), test_key(1)),
            Err(HarisError::BadSignature)
        );
    }

    #[test]
    fn missing_prefix_and_garbage() {
        let armored = seal(TEXT, test_key(0), &[pubkey(1)]).unwrap();
        let bare = armored.strip_prefix(PREFIX).unwrap();
        assert_eq!(
            open(bare, &pubkey(0), test_key(1)),
            Err(HarisError::InvalidFormat)
        );
        assert_eq!(
            open("ALHARIS1.@@@", &pubkey(0), test_key(1)),
            Err(HarisError::InvalidFormat)
        );
        assert_eq!(peek_sender("hello"), Err(HarisError::InvalidFormat));
    }

    /// تعديل أي بايت في أي جزء ← رفض بلا محتوى (NFR-03).
    #[test]
    fn every_byte_tamper_is_rejected() {
        let armored = seal("سر", test_key(0), &[pubkey(1)]).unwrap();
        let binary = decode(&armored).unwrap();
        for i in 0..binary.len() {
            let mut bad = binary.clone();
            bad[i] ^= 0x01;
            let text = format!("{PREFIX}{}", STANDARD.encode(&bad));
            assert!(open(&text, &pubkey(0), test_key(1)).is_err(), "byte {i}");
        }
    }

    #[test]
    fn truncation_is_rejected() {
        let armored = seal("سر", test_key(0), &[pubkey(1)]).unwrap();
        let binary = decode(&armored).unwrap();
        for len in [0, 1, 33, 40, binary.len() - 1] {
            let text = format!("{PREFIX}{}", STANDARD.encode(&binary[..len]));
            assert_eq!(
                open(&text, &pubkey(0), test_key(1)),
                Err(HarisError::InvalidFormat)
            );
        }
    }
}
