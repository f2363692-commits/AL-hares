//! StegoEngine: الإخفاء بعد التشفير الإلزامي (FR-13).
//!
//! لا يوجد مسار للإخفاء بلا ختم: دوال التضمين تستقبل `Frame` فقط،
//! ولا يُبنى `Frame` إلا من حمولة مختومة عبر `Frame::seal`.

pub mod avi;
pub mod detect;
pub mod metrics;
pub mod png;
pub mod polyglot;
pub mod text;
pub mod wav;

use crate::envelope::Reader;
use crate::error::{HarisError, Result};
use crate::sealed::{self, MAGIC_STEGO, Protection, Unlock};

pub const KIND_TEXT: u8 = 1;
pub const KIND_FILE: u8 = 2;

/// أقل زيادة تضيفها الصيغة فوق الحمولة: الإطار والختم بكلمة مرور وترويسة الحمولة.
pub const MIN_OVERHEAD: usize = 4 + 54 + 3;

/// الحمولة قبل الختم: `kind u8 · name_len u16 · name · data`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Payload {
    pub kind: u8,
    pub name: String,
    pub data: Vec<u8>,
}

impl Payload {
    pub fn text(secret: &str) -> Self {
        Payload {
            kind: KIND_TEXT,
            name: String::new(),
            data: secret.as_bytes().to_vec(),
        }
    }

    pub fn file(name: &str, data: Vec<u8>) -> Self {
        Payload {
            kind: KIND_FILE,
            name: name.to_string(),
            data,
        }
    }

    fn encode(&self) -> Result<Vec<u8>> {
        let name = self.name.as_bytes();
        let name_len = u16::try_from(name.len())
            .map_err(|_| HarisError::InvalidInput("اسم الملف طويل جدًا".to_string()))?;
        let mut out = Vec::with_capacity(3 + name.len() + self.data.len());
        out.push(self.kind);
        out.extend_from_slice(&name_len.to_be_bytes());
        out.extend_from_slice(name);
        out.extend_from_slice(&self.data);
        Ok(out)
    }

    fn decode(bytes: &[u8]) -> Result<Self> {
        let mut r = Reader::new(bytes);
        let kind = r.u8()?;
        if kind != KIND_TEXT && kind != KIND_FILE {
            return Err(HarisError::InvalidFormat);
        }
        let name_len = r.u16()? as usize;
        let name =
            String::from_utf8(r.take(name_len)?.to_vec()).map_err(|_| HarisError::InvalidFormat)?;
        Ok(Payload {
            kind,
            name,
            data: r.rest().to_vec(),
        })
    }
}

/// حمولة مختومة جاهزة للتضمين: `len u32 · sealed_blob`.
pub struct Frame(Vec<u8>);

impl Frame {
    /// الطريق الوحيد لبناء إطار: الختم إلزامي (FR-13).
    pub fn seal(payload: &Payload, protection: &Protection) -> Result<Self> {
        let blob = sealed::seal(MAGIC_STEGO, &payload.encode()?, protection)?;
        let mut bytes = Vec::with_capacity(blob.len() + 4);
        bytes.extend_from_slice(&(blob.len() as u32).to_be_bytes());
        bytes.extend_from_slice(&blob);
        Ok(Frame(bytes))
    }

    pub fn bytes(&self) -> &[u8] {
        &self.0
    }

    /// الكتلة المختومة بلا عدّاد الطول.
    pub(crate) fn blob(&self) -> &[u8] {
        &self.0[4..]
    }

    pub(crate) fn bits(&self) -> impl Iterator<Item = u8> + '_ {
        bits_of(&self.0)
    }
}

/// بتات البايتات بترتيب MSB-first.
pub(crate) fn bits_of(bytes: &[u8]) -> impl Iterator<Item = u8> + '_ {
    bytes
        .iter()
        .flat_map(|b| (0..8).rev().map(move |i| (b >> i) & 1))
}

/// قراءة الإطار من سيل بتات: الطول أولًا ثم الكتلة بحدود السعة.
pub(crate) fn read_frame(bits: impl Iterator<Item = u8>, capacity_bits: usize) -> Result<Vec<u8>> {
    let mut bits = bits;
    let mut next_byte = move || -> Option<u8> {
        let mut value = 0u8;
        for _ in 0..8 {
            value = (value << 1) | bits.next()?;
        }
        Some(value)
    };
    let mut len_bytes = [0u8; 4];
    for b in &mut len_bytes {
        *b = next_byte().ok_or_else(no_data)?;
    }
    let len = u32::from_be_bytes(len_bytes) as usize;
    if len < MAGIC_STEGO.len() || len > (capacity_bits / 8).saturating_sub(4) {
        return Err(no_data());
    }
    let mut frame = Vec::with_capacity(len + 4);
    frame.extend_from_slice(&len_bytes);
    for _ in 0..len {
        frame.push(next_byte().ok_or_else(no_data)?);
    }
    if &frame[4..8] != MAGIC_STEGO {
        return Err(no_data());
    }
    Ok(frame)
}

pub(crate) fn no_data() -> HarisError {
    HarisError::InvalidInput("لا توجد بيانات مخفية في هذا الوسيط".to_string())
}

/// فتح الكتلة المستخرجة وتحويل فشل GCM إلى سبب واضح (UC-06 4a).
pub(crate) fn open_blob(blob: &[u8], unlock: &Unlock) -> Result<Payload> {
    let plain = sealed::open(MAGIC_STEGO, blob, unlock).map_err(|e| match e {
        HarisError::Integrity => HarisError::InvalidInput(
            "كلمة مرور خاطئة أو بيانات معدّلة، وقد تكون القناة أعادت ضغط الملف".to_string(),
        ),
        other => other,
    })?;
    Payload::decode(&plain)
}

#[cfg(test)]
pub(crate) mod test_support {
    use super::*;

    pub fn pw() -> Protection {
        Protection::Password("كلمة-سر".to_string())
    }

    pub fn unlock() -> Unlock<'static> {
        Unlock::Password("كلمة-سر".to_string())
    }

    pub fn wrong() -> Unlock<'static> {
        Unlock::Password("wrong".to_string())
    }

    pub fn frame(text: &str) -> Frame {
        Frame::seal(&Payload::text(text), &pw()).unwrap()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn payload_roundtrip() {
        let p = Payload::file("ملف.txt", vec![1, 2, 3]);
        assert_eq!(Payload::decode(&p.encode().unwrap()).unwrap(), p);
    }

    #[test]
    fn overhead_matches_real_frame() {
        let frame = test_support::frame("");
        assert_eq!(frame.bytes().len(), MIN_OVERHEAD);
    }

    #[test]
    fn bits_are_msb_first() {
        let bits: Vec<u8> = bits_of(&[0b1000_0001]).collect();
        assert_eq!(bits, vec![1, 0, 0, 0, 0, 0, 0, 1]);
    }
}
