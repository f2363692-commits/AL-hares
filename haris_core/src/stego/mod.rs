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

use std::io::{Read, Write};

use flate2::Compression;
use flate2::read::GzDecoder;
use flate2::write::GzEncoder;

use crate::envelope::Reader;
use crate::error::{HarisError, Result};
use crate::sealed::{self, MAGIC_STEGO, Protection, Unlock};

pub const KIND_TEXT: u8 = 1;
pub const KIND_FILE: u8 = 2;
/// مجلد: البيانات tar.gz من `container::pack`، ويُفك بـ `container::extract_tar_gz`.
pub const KIND_FOLDER: u8 = 3;

/// البت الأعلى في kind: البيانات مضغوطة gzip، للنص والملف فقط.
/// الحمولات القديمة بلا هذا البت تُقرأ كما هي.
const FLAG_GZIP: u8 = 0x80;
/// حد فك الضغط: البيانات المفكوكة لا تتجاوزه مهما صغر حجمها المضغوط.
const MAX_UNPACKED: u64 = 256 * 1024 * 1024;

/// أقل زيادة تضيفها الصيغة فوق الحمولة: الإطار والختم بكلمة مرور وترويسة الحمولة.
pub const MIN_OVERHEAD: usize = 4 + 54 + 3;

/// الحمولة قبل الختم: `kind u8 · name_len u16 · name · data`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Payload {
    pub kind: u8,
    pub name: String,
    pub data: Vec<u8>,
    /// تُضغط البيانات عند الختم (2.1.3.2)؛ لا معنى له للمجلد لأنه مضغوط أصلًا.
    pub compressed: bool,
}

impl Payload {
    pub fn text(secret: &str) -> Self {
        Payload {
            kind: KIND_TEXT,
            name: String::new(),
            data: secret.as_bytes().to_vec(),
            compressed: false,
        }
    }

    pub fn file(name: &str, data: Vec<u8>) -> Self {
        Payload {
            kind: KIND_FILE,
            name: name.to_string(),
            data,
            compressed: false,
        }
    }

    /// مجلد مجمّع مسبقًا بـ `container::pack`.
    pub fn folder(name: &str, tar_gz: Vec<u8>) -> Self {
        Payload {
            kind: KIND_FOLDER,
            name: name.to_string(),
            data: tar_gz,
            compressed: false,
        }
    }

    /// يطلب ضغط البيانات قبل الختم.
    pub fn compress(mut self) -> Self {
        self.compressed = self.kind != KIND_FOLDER;
        self
    }

    /// الحجم الذي ستشغله في الوسيط بعد الضغط والختم بكلمة مرور؛ وضع المستلم أكبر قليلًا.
    pub fn sealed_size(&self) -> Result<usize> {
        Ok(self.encode()?.len() + MIN_OVERHEAD - 3)
    }

    fn encode(&self) -> Result<Vec<u8>> {
        let name = self.name.as_bytes();
        let name_len = u16::try_from(name.len())
            .map_err(|_| HarisError::InvalidInput("اسم الملف طويل جدًا".to_string()))?;
        let mut out = Vec::with_capacity(3 + name.len() + self.data.len());
        out.push(if self.compressed {
            self.kind | FLAG_GZIP
        } else {
            self.kind
        });
        out.extend_from_slice(&name_len.to_be_bytes());
        out.extend_from_slice(name);
        if self.compressed {
            let io = |e: std::io::Error| HarisError::Io(e.to_string());
            let mut gz = GzEncoder::new(out, Compression::default());
            gz.write_all(&self.data).map_err(io)?;
            return gz.finish().map_err(io);
        }
        out.extend_from_slice(&self.data);
        Ok(out)
    }

    fn decode(bytes: &[u8]) -> Result<Self> {
        let mut r = Reader::new(bytes);
        let raw_kind = r.u8()?;
        let compressed = raw_kind & FLAG_GZIP != 0;
        let kind = raw_kind & !FLAG_GZIP;
        let valid = match kind {
            KIND_TEXT | KIND_FILE => true,
            KIND_FOLDER => !compressed,
            _ => false,
        };
        if !valid {
            return Err(HarisError::InvalidFormat);
        }
        let name_len = r.u16()? as usize;
        let name =
            String::from_utf8(r.take(name_len)?.to_vec()).map_err(|_| HarisError::InvalidFormat)?;
        let rest = r.rest();
        let data = if compressed {
            gunzip(rest)?
        } else {
            rest.to_vec()
        };
        Ok(Payload {
            kind,
            name,
            data,
            compressed,
        })
    }
}

/// فك الضغط بحد أقصى، فلا تستنزف بيانات مصنوعة ذاكرة الجهاز.
fn gunzip(bytes: &[u8]) -> Result<Vec<u8>> {
    let mut out = Vec::new();
    GzDecoder::new(bytes)
        .take(MAX_UNPACKED + 1)
        .read_to_end(&mut out)
        .map_err(|_| HarisError::InvalidFormat)?;
    if out.len() as u64 > MAX_UNPACKED {
        return Err(HarisError::InvalidFormat);
    }
    Ok(out)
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
    fn compressed_text_roundtrip_is_smaller() {
        let text = "سر مكرر ".repeat(500);
        let plain = Payload::text(&text);
        let packed = Payload::text(&text).compress();
        assert!(packed.sealed_size().unwrap() < plain.sealed_size().unwrap() / 4);
        let encoded = packed.encode().unwrap();
        assert_ne!(encoded[0] & FLAG_GZIP, 0);
        let decoded = Payload::decode(&encoded).unwrap();
        assert_eq!(decoded.kind, KIND_TEXT);
        assert_eq!(decoded.data, text.as_bytes());
    }

    /// حمولة بالصيغة القديمة: kind بلا بت الضغط والبيانات كما هي (NFR-11).
    #[test]
    fn legacy_payloads_are_read_as_is() {
        let mut bytes = vec![KIND_FILE, 0, 1, b'a'];
        bytes.extend_from_slice(b"raw");
        let decoded = Payload::decode(&bytes).unwrap();
        assert_eq!(decoded.kind, KIND_FILE);
        assert_eq!(decoded.name, "a");
        assert_eq!(decoded.data, b"raw");
        assert!(!decoded.compressed);

        let text = [KIND_TEXT, 0, 0, b'x'];
        assert_eq!(Payload::decode(&text).unwrap().data, b"x");
    }

    #[test]
    fn invalid_kind_and_compressed_folder_are_rejected() {
        assert!(Payload::decode(&[9, 0, 0]).is_err());
        assert!(Payload::decode(&[KIND_FOLDER | FLAG_GZIP, 0, 0]).is_err());
        assert!(Payload::decode(&[KIND_TEXT | FLAG_GZIP, 0, 0, 1, 2, 3]).is_err());
    }

    #[test]
    fn compress_is_ignored_for_folders() {
        assert!(!Payload::folder("d", vec![1]).compress().compressed);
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
