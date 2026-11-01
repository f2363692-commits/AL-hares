//! الكتلة المختومة المشتركة بين الحاويات والإخفاء: كلمة مرور أو مفتاح مستلم.

use std::io::{self, Read, Write};

use rsa::{RsaPrivateKey, RsaPublicKey};
use zeroize::Zeroizing;

use crate::crypto::{
    MAX_ITER, MIN_ITER, PBKDF2_ITERATIONS, derive_key, gcm_decrypt, gcm_seal, random_bytes,
};
use crate::envelope::Reader;
use crate::error::{HarisError, Result};
use crate::keys::{fingerprint, oaep_unwrap, oaep_wrap};

pub const MAGIC_CONTAINER: &[u8; 4] = b"ALHC";
pub const MAGIC_STEGO: &[u8; 4] = b"ALH1";

const VERSION: u8 = 1;
/// صيغة المقاطع للملفات الكبيرة (طريقة STREAM).
pub(crate) const VERSION_STREAM: u8 = 2;
const MODE_PASSWORD: u8 = 1;
const MODE_RECIPIENT: u8 = 2;

/// حجم المقطع قبل التشفير: يحدد سقف ما يبقى في الذاكرة.
const CHUNK_SIZE: usize = 1024 * 1024;
const MIN_CHUNK: usize = 64;
const MAX_CHUNK: usize = 16 * 1024 * 1024;
const TAG_SIZE: usize = 16;
const PREFIX_SIZE: usize = 7;
/// الترويسة أصغر من هذا دائمًا، حتى مع غلاف أكبر مفتاح RSA.
const HEADER_LIMIT: usize = 4096;

/// كيف تُحمى البيانات عند الختم.
pub enum Protection {
    Password(String),
    Recipient(RsaPublicKey),
}

/// كيف تُفتح البيانات.
pub enum Unlock<'a> {
    Password(String),
    Key(&'a RsaPrivateKey),
}

/// بداية الترويسة (magic · version · الحماية) ومفتاح التشفير.
fn begin(
    magic: &[u8; 4],
    version: u8,
    protection: &Protection,
) -> Result<(Vec<u8>, Zeroizing<[u8; 32]>)> {
    let mut out = Vec::with_capacity(512);
    out.extend_from_slice(magic);
    out.push(version);
    let key: Zeroizing<[u8; 32]> = match protection {
        Protection::Password(password) => {
            let salt = random_bytes::<16>();
            out.push(MODE_PASSWORD);
            out.extend_from_slice(&PBKDF2_ITERATIONS.to_be_bytes());
            out.extend_from_slice(&salt);
            derive_key(password, &salt, PBKDF2_ITERATIONS)
        }
        Protection::Recipient(public) => {
            let key = Zeroizing::new(random_bytes::<32>());
            let wrapped = oaep_wrap(public, &key)?;
            out.push(MODE_RECIPIENT);
            out.extend_from_slice(&fingerprint(public)?);
            out.extend_from_slice(&(wrapped.len() as u16).to_be_bytes());
            out.extend_from_slice(&wrapped);
            key
        }
    };
    Ok((out, key))
}

/// قراءة حقول الحماية من الترويسة واستعادة المفتاح.
fn read_key(r: &mut Reader, unlock: &Unlock) -> Result<Zeroizing<[u8; 32]>> {
    match r.u8()? {
        MODE_PASSWORD => {
            let iterations = r.u32()?;
            if !(MIN_ITER..=MAX_ITER).contains(&iterations) {
                return Err(HarisError::InvalidFormat);
            }
            let salt = r.array::<16>()?;
            match unlock {
                Unlock::Password(password) => Ok(derive_key(password, &salt, iterations)),
                Unlock::Key(_) => Err(HarisError::InvalidInput(
                    "هذه البيانات محمية بكلمة مرور".to_string(),
                )),
            }
        }
        MODE_RECIPIENT => {
            let fp = r.array::<32>()?;
            let len = r.u16()? as usize;
            let wrapped = r.take(len)?;
            match unlock {
                Unlock::Key(private) => {
                    if fp != fingerprint(&private.to_public_key())? {
                        return Err(HarisError::NotForYou);
                    }
                    oaep_unwrap(private, wrapped)
                }
                Unlock::Password(_) => Err(HarisError::InvalidInput(
                    "هذه البيانات محمية بمفتاح مستلم".to_string(),
                )),
            }
        }
        _ => Err(HarisError::InvalidFormat),
    }
}

/// ختم البيانات؛ AAD = كل البايتات قبل ciphertext.
pub fn seal(magic: &[u8; 4], plaintext: &[u8], protection: &Protection) -> Result<Vec<u8>> {
    let (mut out, key) = begin(magic, VERSION, protection)?;
    out.reserve(plaintext.len() + 32);
    let nonce = random_bytes::<12>();
    out.extend_from_slice(&nonce);
    let ct = gcm_seal(&key, &nonce, &out, plaintext)?;
    out.extend_from_slice(&ct);
    Ok(out)
}

/// بصمة المستلم في وضع المفتاح؛ لا شيء لوضع كلمة المرور أو لبيانات غير صالحة.
pub fn peek_recipient(blob: &[u8]) -> Option<[u8; 32]> {
    let mut r = Reader::new(blob);
    r.take(4).ok()?;
    let version = r.u8().ok()?;
    if (version != VERSION && version != VERSION_STREAM) || r.u8().ok()? != MODE_RECIPIENT {
        return None;
    }
    r.array::<32>().ok()
}

/// فتح كتلة مختومة؛ أي تعديل أو كلمة خاطئة ← رفض بلا محتوى.
pub fn open(magic: &[u8; 4], blob: &[u8], unlock: &Unlock) -> Result<Vec<u8>> {
    let mut r = Reader::new(blob);
    if r.take(4)? != magic || r.u8()? != VERSION {
        return Err(HarisError::InvalidFormat);
    }
    let key = read_key(&mut r, unlock)?;
    let nonce = r.array::<12>()?;
    let header_len = r.pos();
    let ciphertext = r.rest();
    gcm_decrypt(&key, &nonce, &blob[..header_len], ciphertext)
}

/// nonce المقطع (STREAM): البادئة · رقم المقطع · علامة آخر مقطع.
fn chunk_nonce(prefix: &[u8; PREFIX_SIZE], counter: u32, last: bool) -> [u8; 12] {
    let mut nonce = [0u8; 12];
    nonce[..PREFIX_SIZE].copy_from_slice(prefix);
    nonce[PREFIX_SIZE..PREFIX_SIZE + 4].copy_from_slice(&counter.to_be_bytes());
    nonce[11] = u8::from(last);
    nonce
}

/// ختم بالتدفق: يُكتب المقطع فور امتلائه، فلا تتجاوز الذاكرة مقطعًا واحدًا.
pub struct StreamSealer<W: Write> {
    out: W,
    key: Zeroizing<[u8; 32]>,
    header: Vec<u8>,
    prefix: [u8; PREFIX_SIZE],
    chunk_size: usize,
    buffer: Vec<u8>,
    counter: u32,
}

impl<W: Write> StreamSealer<W> {
    pub fn new(magic: &[u8; 4], protection: &Protection, out: W) -> Result<Self> {
        Self::with_chunk_size(magic, protection, out, CHUNK_SIZE)
    }

    pub(crate) fn with_chunk_size(
        magic: &[u8; 4],
        protection: &Protection,
        mut out: W,
        chunk_size: usize,
    ) -> Result<Self> {
        let (mut header, key) = begin(magic, VERSION_STREAM, protection)?;
        let prefix = random_bytes::<PREFIX_SIZE>();
        header.extend_from_slice(&prefix);
        header.extend_from_slice(&(chunk_size as u32).to_be_bytes());
        out.write_all(&header)
            .map_err(|e| HarisError::Io(e.to_string()))?;
        Ok(StreamSealer {
            out,
            key,
            header,
            prefix,
            chunk_size,
            buffer: Vec::with_capacity(chunk_size),
            counter: 0,
        })
    }

    fn seal_chunk(&mut self, last: bool) -> io::Result<()> {
        let nonce = chunk_nonce(&self.prefix, self.counter, last);
        let ct = gcm_seal(&self.key, &nonce, &self.header, &self.buffer)
            .map_err(|e| io::Error::other(e.to_string()))?;
        self.out.write_all(&ct)?;
        self.buffer.clear();
        self.counter = self
            .counter
            .checked_add(1)
            .ok_or_else(|| io::Error::other("الملف أكبر من حد الصيغة"))?;
        Ok(())
    }

    /// يختم المقطع الأخير ويعيد الكاتب.
    pub fn finish(mut self) -> Result<W> {
        let io_err = |e: io::Error| HarisError::Io(e.to_string());
        self.seal_chunk(true).map_err(io_err)?;
        self.out.flush().map_err(io_err)?;
        Ok(self.out)
    }
}

impl<W: Write> Write for StreamSealer<W> {
    fn write(&mut self, data: &[u8]) -> io::Result<usize> {
        if data.is_empty() {
            return Ok(0);
        }
        // المقطع الممتلئ لا يُختم إلا بعد التأكد من وجود بيانات بعده،
        // فالمقطع الأخير وحده يحمل علامة النهاية.
        if self.buffer.len() == self.chunk_size {
            self.seal_chunk(false)?;
        }
        let room = self.chunk_size - self.buffer.len();
        let n = room.min(data.len());
        self.buffer.extend_from_slice(&data[..n]);
        Ok(n)
    }

    fn flush(&mut self) -> io::Result<()> {
        self.out.flush()
    }
}

/// فتح بالتدفق: لا يُسلَّم مقطع إلا بعد نجاح GCM عليه وعلى موقعه في التسلسل.
pub struct StreamOpener<R: Read> {
    input: R,
    key: Zeroizing<[u8; 32]>,
    header: Vec<u8>,
    prefix: [u8; PREFIX_SIZE],
    cipher_size: usize,
    /// ما قُرئ بعد الترويسة أثناء تحليلها.
    pending: Vec<u8>,
    /// المقطع التالي؛ قراءته مسبقًا هي ما يكشف أن الحالي هو الأخير.
    ahead: Option<Vec<u8>>,
    plain: Vec<u8>,
    position: usize,
    counter: u32,
    finished: bool,
    failed: bool,
}

impl<R: Read> StreamOpener<R> {
    pub fn new(magic: &[u8; 4], mut input: R, unlock: &Unlock) -> Result<Self> {
        let mut head = vec![0u8; HEADER_LIMIT];
        let got = read_up_to(&mut input, &mut head).map_err(|e| HarisError::Io(e.to_string()))?;
        head.truncate(got);

        let mut r = Reader::new(&head);
        if r.take(4)? != magic || r.u8()? != VERSION_STREAM {
            return Err(HarisError::InvalidFormat);
        }
        let key = read_key(&mut r, unlock)?;
        let prefix = r.array::<PREFIX_SIZE>()?;
        let chunk_size = r.u32()? as usize;
        if !(MIN_CHUNK..=MAX_CHUNK).contains(&chunk_size) {
            return Err(HarisError::InvalidFormat);
        }
        let header_len = r.pos();
        Ok(StreamOpener {
            input,
            key,
            header: head[..header_len].to_vec(),
            prefix,
            cipher_size: chunk_size + TAG_SIZE,
            pending: head[header_len..].to_vec(),
            ahead: None,
            plain: Vec::new(),
            position: 0,
            counter: 0,
            finished: false,
            failed: false,
        })
    }

    /// هل فشل التحقق من أي مقطع؟
    pub fn failed(&self) -> bool {
        self.failed
    }

    fn read_cipher_chunk(&mut self) -> io::Result<Vec<u8>> {
        let mut chunk = vec![0u8; self.cipher_size];
        let from_pending = self.pending.len().min(chunk.len());
        chunk[..from_pending].copy_from_slice(&self.pending[..from_pending]);
        self.pending.drain(..from_pending);
        let got = read_up_to(&mut self.input, &mut chunk[from_pending..])?;
        chunk.truncate(from_pending + got);
        Ok(chunk)
    }

    fn next_chunk(&mut self) -> io::Result<()> {
        let current = match self.ahead.take() {
            Some(chunk) => chunk,
            None => self.read_cipher_chunk()?,
        };
        let following = self.read_cipher_chunk()?;
        let last = following.is_empty();
        let nonce = chunk_nonce(&self.prefix, self.counter, last);
        match gcm_decrypt(&self.key, &nonce, &self.header, &current) {
            Ok(plain) => {
                self.plain = plain;
                self.position = 0;
                self.counter = self
                    .counter
                    .checked_add(1)
                    .ok_or_else(|| io::Error::other("عدد المقاطع يتجاوز حد الصيغة"))?;
                self.finished = last;
                self.ahead = Some(following);
                Ok(())
            }
            Err(e) => {
                self.failed = true;
                Err(io::Error::other(e.to_string()))
            }
        }
    }
}

impl<R: Read> Read for StreamOpener<R> {
    fn read(&mut self, out: &mut [u8]) -> io::Result<usize> {
        if self.failed {
            return Err(io::Error::other("فشل التحقق"));
        }
        while self.position == self.plain.len() {
            if self.finished {
                return Ok(0);
            }
            self.next_chunk()?;
        }
        let n = out.len().min(self.plain.len() - self.position);
        out[..n].copy_from_slice(&self.plain[self.position..self.position + n]);
        self.position += n;
        Ok(n)
    }
}

/// قراءة حتى امتلاء المخزن أو نهاية المصدر.
fn read_up_to<R: Read>(input: &mut R, buffer: &mut [u8]) -> io::Result<usize> {
    let mut total = 0;
    while total < buffer.len() {
        match input.read(&mut buffer[total..]) {
            Ok(0) => break,
            Ok(n) => total += n,
            Err(e) if e.kind() == io::ErrorKind::Interrupted => {}
            Err(e) => return Err(e),
        }
    }
    Ok(total)
}

#[cfg(test)]
mod tests {
    use std::io::Write;

    use super::*;
    use crate::keys::test_key;

    fn password(p: &str) -> Protection {
        Protection::Password(p.to_string())
    }

    #[test]
    fn password_mode_roundtrip() {
        let blob = seal(MAGIC_CONTAINER, b"data", &password("pw")).unwrap();
        let unlock = Unlock::Password("pw".to_string());
        assert_eq!(open(MAGIC_CONTAINER, &blob, &unlock).unwrap(), b"data");
    }

    #[test]
    fn wrong_password() {
        let blob = seal(MAGIC_CONTAINER, b"data", &password("pw")).unwrap();
        let unlock = Unlock::Password("no".to_string());
        assert_eq!(
            open(MAGIC_CONTAINER, &blob, &unlock),
            Err(HarisError::Integrity)
        );
    }

    #[test]
    fn recipient_mode_roundtrip_and_not_for_you() {
        let protection = Protection::Recipient(test_key(0).to_public_key());
        let blob = seal(MAGIC_STEGO, b"data", &protection).unwrap();
        let mine = Unlock::Key(test_key(0));
        assert_eq!(open(MAGIC_STEGO, &blob, &mine).unwrap(), b"data");
        let other = Unlock::Key(test_key(1));
        assert_eq!(open(MAGIC_STEGO, &blob, &other), Err(HarisError::NotForYou));
    }

    #[test]
    fn peek_recipient_reads_fingerprint_only_in_recipient_mode() {
        let public = test_key(0).to_public_key();
        let blob = seal(
            MAGIC_CONTAINER,
            b"data",
            &Protection::Recipient(public.clone()),
        )
        .unwrap();
        assert_eq!(peek_recipient(&blob), Some(fingerprint(&public).unwrap()));
        let locked = seal(MAGIC_CONTAINER, b"data", &password("pw")).unwrap();
        assert_eq!(peek_recipient(&locked), None);
        assert_eq!(peek_recipient(b"short"), None);
    }

    #[test]
    fn wrong_unlock_kind_is_explained() {
        let blob = seal(MAGIC_STEGO, b"data", &password("pw")).unwrap();
        assert!(matches!(
            open(MAGIC_STEGO, &blob, &Unlock::Key(test_key(0))),
            Err(HarisError::InvalidInput(_))
        ));
    }

    #[test]
    fn magic_mismatch() {
        let blob = seal(MAGIC_STEGO, b"data", &password("pw")).unwrap();
        let unlock = Unlock::Password("pw".to_string());
        assert_eq!(
            open(MAGIC_CONTAINER, &blob, &unlock),
            Err(HarisError::InvalidFormat)
        );
    }

    #[test]
    fn iterations_out_of_range() {
        let mut blob = seal(MAGIC_STEGO, b"data", &password("pw")).unwrap();
        blob[6..10].copy_from_slice(&1u32.to_be_bytes());
        let unlock = Unlock::Password("pw".to_string());
        assert_eq!(
            open(MAGIC_STEGO, &blob, &unlock),
            Err(HarisError::InvalidFormat)
        );
    }

    /// ختم بمقاطع صغيرة؛ يعيد الملف والترويسة.
    fn stream_blob(data: &[u8], chunk: usize) -> Vec<u8> {
        let mut sealer =
            StreamSealer::with_chunk_size(MAGIC_CONTAINER, &password("pw"), Vec::new(), chunk)
                .unwrap();
        sealer.write_all(data).unwrap();
        sealer.finish().unwrap()
    }

    /// فتح كامل؛ يعيد البيانات أو الخطأ كما يراه المستدعي.
    fn stream_open(blob: &[u8]) -> Result<Vec<u8>> {
        let unlock = Unlock::Password("pw".to_string());
        let mut opener = StreamOpener::new(MAGIC_CONTAINER, blob, &unlock)?;
        let mut out = Vec::new();
        match opener.read_to_end(&mut out) {
            Ok(_) => Ok(out),
            Err(_) if opener.failed() => Err(HarisError::Integrity),
            Err(e) => Err(HarisError::Io(e.to_string())),
        }
    }

    /// طول الترويسة: كلمة مرور = 4+1+1+4+16+7+4.
    const STREAM_HEADER: usize = 37;

    #[test]
    fn stream_roundtrip_at_chunk_boundaries() {
        let chunk = 64;
        for len in [0usize, 1, 63, 64, 65, 128, 129, 1000] {
            let data: Vec<u8> = (0..len).map(|i| (i % 251) as u8).collect();
            let blob = stream_blob(&data, chunk);
            let chunks = len.div_ceil(chunk).max(1);
            assert_eq!(
                blob.len(),
                STREAM_HEADER + len + chunks * TAG_SIZE,
                "len {len}"
            );
            assert_eq!(stream_open(&blob).unwrap(), data, "len {len}");
        }
    }

    #[test]
    fn stream_recipient_mode_and_kinds() {
        let public = test_key(0).to_public_key();
        let mut sealer = StreamSealer::with_chunk_size(
            MAGIC_CONTAINER,
            &Protection::Recipient(public.clone()),
            Vec::new(),
            64,
        )
        .unwrap();
        sealer.write_all(&[9u8; 300]).unwrap();
        let blob = sealer.finish().unwrap();
        assert_eq!(peek_recipient(&blob), Some(fingerprint(&public).unwrap()));

        let mine = Unlock::Key(test_key(0));
        let mut out = Vec::new();
        StreamOpener::new(MAGIC_CONTAINER, &blob[..], &mine)
            .unwrap()
            .read_to_end(&mut out)
            .unwrap();
        assert_eq!(out, [9u8; 300]);

        let other = Unlock::Key(test_key(1));
        assert_eq!(
            StreamOpener::new(MAGIC_CONTAINER, &blob[..], &other).err(),
            Some(HarisError::NotForYou)
        );
        let pw = Unlock::Password("pw".to_string());
        assert!(matches!(
            StreamOpener::new(MAGIC_CONTAINER, &blob[..], &pw).err(),
            Some(HarisError::InvalidInput(_))
        ));
    }

    #[test]
    fn stream_wrong_password_is_integrity_error() {
        let blob = stream_blob(&[1u8; 200], 64);
        let unlock = Unlock::Password("no".to_string());
        let mut opener = StreamOpener::new(MAGIC_CONTAINER, &blob[..], &unlock).unwrap();
        assert!(opener.read_to_end(&mut Vec::new()).is_err());
        assert!(opener.failed());
    }

    #[test]
    fn stream_reordered_chunks_are_rejected() {
        let blob = stream_blob(&[7u8; 64 * 3 + 10], 64);
        let size = 64 + TAG_SIZE;
        let mut bad = blob.clone();
        let (first, second) = (STREAM_HEADER, STREAM_HEADER + size);
        for i in 0..size {
            bad.swap(first + i, second + i);
        }
        assert_eq!(stream_open(&bad), Err(HarisError::Integrity));
    }

    #[test]
    fn stream_removed_middle_chunk_is_rejected() {
        let blob = stream_blob(&[7u8; 64 * 3 + 10], 64);
        let size = 64 + TAG_SIZE;
        let mut bad = blob[..STREAM_HEADER + size].to_vec();
        bad.extend_from_slice(&blob[STREAM_HEADER + 2 * size..]);
        assert_eq!(stream_open(&bad), Err(HarisError::Integrity));
    }

    /// قطع الملف عند حد مقطع: المقطع الذي صار أخيرًا لم يُختم بعلامة النهاية.
    #[test]
    fn stream_truncation_at_chunk_boundary_is_rejected() {
        let blob = stream_blob(&[7u8; 64 * 3 + 10], 64);
        let size = 64 + TAG_SIZE;
        for keep in 1..=3 {
            let bad = &blob[..STREAM_HEADER + keep * size];
            assert_eq!(stream_open(bad), Err(HarisError::Integrity), "keep {keep}");
        }
        assert_eq!(
            stream_open(&blob[..STREAM_HEADER]),
            Err(HarisError::Integrity),
            "ترويسة بلا مقاطع"
        );
    }

    #[test]
    fn stream_appended_data_is_rejected() {
        let blob = stream_blob(&[7u8; 100], 64);
        let mut bad = blob.clone();
        bad.extend_from_slice(&[0u8; 80]);
        assert_eq!(stream_open(&bad), Err(HarisError::Integrity));
        // إلحاق نسخة من الملف نفسه لا يصنع تسلسلًا صالحًا.
        let mut doubled = blob.clone();
        doubled.extend_from_slice(&blob[STREAM_HEADER..]);
        assert_eq!(stream_open(&doubled), Err(HarisError::Integrity));
    }

    /// مقطع من حاوية أخرى بنفس كلمة المرور لا يُقبل: المفتاح والبادئة مختلفان.
    #[test]
    fn stream_chunk_from_another_container_is_rejected() {
        let a = stream_blob(&[1u8; 200], 64);
        let b = stream_blob(&[2u8; 200], 64);
        let mut mixed = a[..STREAM_HEADER].to_vec();
        mixed.extend_from_slice(&b[STREAM_HEADER..]);
        assert_eq!(stream_open(&mixed), Err(HarisError::Integrity));
    }

    #[test]
    fn stream_every_byte_tamper_is_rejected() {
        let blob = stream_blob(b"data-for-every-byte-test", 64);
        for i in 0..blob.len() {
            let mut bad = blob.clone();
            bad[i] ^= 1;
            assert!(stream_open(&bad).is_err(), "byte {i}");
        }
    }

    #[test]
    fn stream_rejects_absurd_chunk_size_and_other_formats() {
        let blob = stream_blob(&[1u8; 100], 64);
        for size in [0u32, 1, u32::MAX] {
            let mut bad = blob.clone();
            bad[STREAM_HEADER - 4..STREAM_HEADER].copy_from_slice(&size.to_be_bytes());
            assert_eq!(stream_open(&bad), Err(HarisError::InvalidFormat), "{size}");
        }
        let unlock = Unlock::Password("pw".to_string());
        // الكتلة العادية لا تُفتح بفاتح المقاطع، والعكس.
        let plain = seal(MAGIC_CONTAINER, b"x", &password("pw")).unwrap();
        assert_eq!(
            StreamOpener::new(MAGIC_CONTAINER, &plain[..], &unlock).err(),
            Some(HarisError::InvalidFormat)
        );
        assert_eq!(
            open(MAGIC_CONTAINER, &blob, &unlock),
            Err(HarisError::InvalidFormat)
        );
    }

    /// تعديل أي بايت في وضع المستلم ← رفض (NFR-03). وضع كلمة المرور مغطى في nfr.rs.
    #[test]
    fn any_tamper_is_rejected() {
        let protection = Protection::Recipient(test_key(0).to_public_key());
        let blob = seal(MAGIC_STEGO, b"data", &protection).unwrap();
        for i in (0..blob.len()).step_by(7).chain([blob.len() - 1]) {
            let mut bad = blob.clone();
            bad[i] ^= 1;
            assert!(open(MAGIC_STEGO, &bad, &Unlock::Key(test_key(0))).is_err());
        }
    }
}
