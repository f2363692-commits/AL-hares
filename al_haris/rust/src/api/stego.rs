//! الجسر: الإخفاء بعد التشفير (UC-05, UC-06).

use std::path::{Path, PathBuf};

use haris_core::container;
use haris_core::crypto::sha256_hex;
use haris_core::error::{HarisError, Result as CoreResult};
use haris_core::sealed::{Protection, Unlock};
use haris_core::stego::detect::{self, Carrier};
use haris_core::stego::metrics::Metrics;
use haris_core::stego::{Payload, KIND_FOLDER, KIND_TEXT};

use super::contacts::contact_public_key;
use super::session::{my_key_with_fingerprint, UnlockedKey};
use super::system::{audited, read_file, write_atomic};

pub enum CarrierKind {
    Png,
    Wav,
    Polyglot,
    Avi,
}

impl From<CarrierKind> for Carrier {
    fn from(kind: CarrierKind) -> Self {
        match kind {
            CarrierKind::Png => Carrier::PngLsb,
            CarrierKind::Wav => Carrier::Wav,
            CarrierKind::Polyglot => Carrier::Polyglot,
            CarrierKind::Avi => Carrier::Avi,
        }
    }
}

/// الحماية: كلمة مرور أو جهة اتصال.
pub struct ProtectionInput {
    pub password: Option<String>,
    pub contact_id: Option<i64>,
}

impl ProtectionInput {
    fn resolve(self) -> CoreResult<Protection> {
        match (self.password, self.contact_id) {
            (Some(password), _) => Ok(Protection::Password(password)),
            (None, Some(id)) => Ok(Protection::Recipient(contact_public_key(id)?)),
            (None, None) => Err(HarisError::InvalidInput(
                "الحماية إلزامية: اختر كلمة مرور أو مستلمًا".to_string(),
            )),
        }
    }
}

pub struct StegoMetrics {
    pub mse: Option<f64>,
    pub psnr: Option<f64>,
    pub ssim: Option<f64>,
    pub ber: f64,
}

impl From<Metrics> for StegoMetrics {
    fn from(m: Metrics) -> Self {
        StegoMetrics {
            mse: m.mse,
            psnr: m.psnr,
            ssim: m.ssim,
            ber: m.ber,
        }
    }
}

pub struct ExtractedPayload {
    pub kind: u8,
    pub name: String,
    pub text: Option<String>,
    pub saved_path: Option<String>,
    /// ملفات المجلد المستعاد، نسبة إلى saved_path.
    pub files: Vec<String>,
}

/// السعة بالبايت؛ null إن لم يكن للوسيط حد (Polyglot).
pub fn capacity(carrier_path: String, kind: CarrierKind) -> anyhow::Result<Option<u64>> {
    let bytes = read_file(&carrier_path)?;
    Ok(detect::capacity(&bytes, kind.into())?.map(|c| c as u64))
}

fn base_name(path: &str) -> String {
    Path::new(path)
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default()
}

/// ما يُراد إخفاؤه: نص أو ملف أو مجلد، مع خيار الضغط.
pub struct PayloadInput {
    pub text: Option<String>,
    pub file_path: Option<String>,
    pub folder_path: Option<String>,
    pub compress: bool,
}

impl PayloadInput {
    fn resolve(self) -> CoreResult<Payload> {
        let payload = match (self.text, self.file_path, self.folder_path) {
            (Some(text), _, _) => Payload::text(&text),
            (None, Some(path), _) => Payload::file(&base_name(&path), read_file(&path)?),
            (None, None, Some(path)) => {
                let tar_gz = container::pack(&[PathBuf::from(&path)])?;
                Payload::folder(&base_name(&path), tar_gz)
            }
            (None, None, None) => {
                return Err(HarisError::InvalidInput("حدد ما تريد إخفاءه".to_string()));
            }
        };
        Ok(if self.compress {
            payload.compress()
        } else {
            payload
        })
    }
}

/// الحجم الذي ستشغله البيانات في الوسيط بعد الضغط والختم (2.1.3.2).
pub fn payload_size(payload: PayloadInput) -> anyhow::Result<u64> {
    Ok(payload.resolve()?.sealed_size()? as u64)
}

/// إخفاء نص أو ملف أو مجلد في وسيط وحفظ الناتج مع المقاييس (FR-13..15, FR-20, FR-34).
pub fn hide_payload(
    carrier_path: String,
    kind: CarrierKind,
    payload: PayloadInput,
    protection: ProtectionInput,
    out_path: String,
) -> anyhow::Result<StegoMetrics> {
    let result = (|| {
        let carrier = read_file(&carrier_path)?;
        let payload = payload.resolve()?;
        let embedded = detect::embed(&carrier, kind.into(), &payload, &protection.resolve()?)?;
        write_atomic(&out_path, &embedded.bytes)?;
        Ok((sha256_hex(&embedded.bytes), embedded.metrics))
    })();
    let sha = result.as_ref().ok().map(|(s, _)| s.clone());
    let (_, metrics) = audited("STEGO_EMBED", sha.as_deref(), result)?;
    Ok(metrics.into())
}

/// إخفاء نص سري في نص غطاء بمحارف خفية (FR-16).
pub fn hide_in_text(
    cover: String,
    secret: String,
    compress: bool,
    protection: ProtectionInput,
) -> anyhow::Result<String> {
    let result = protection.resolve().and_then(|p| {
        let payload = if compress {
            Payload::text(&secret).compress()
        } else {
            Payload::text(&secret)
        };
        let embedded = detect::embed(cover.as_bytes(), Carrier::Text, &payload, &p)?;
        String::from_utf8(embedded.bytes).map_err(|_| HarisError::InvalidFormat)
    });
    audited("STEGO_EMBED", None, result)
}

/// رقم مفتاحي الموجهة إليه البيانات المخفية؛ المُدخل مسار ملف أو نص ملصوق.
/// الوسيط النظيف أو غير المدعوم لا يُعد خطأ هنا: الاستخراج نفسه يشرح السبب.
pub fn my_key_for_stego(path_or_text: String) -> anyhow::Result<Option<i64>> {
    let bytes = if Path::new(&path_or_text).is_file() {
        read_file(&path_or_text)?
    } else {
        path_or_text.into_bytes()
    };
    Ok(match detect::peek_recipient(&bytes).ok().flatten() {
        Some(fp) => my_key_with_fingerprint(fp)?,
        None => None,
    })
}

/// اسم آمن للملف المستخرج: آخر مقطع فقط، فالاسم قادم من خارج الجهاز.
fn safe_name(name: &str) -> String {
    let last = name.rsplit(['/', '\\', ':']).next().unwrap_or("").trim();
    if last.is_empty() || last == "." || last == ".." {
        "extracted.bin".to_string()
    } else {
        last.to_string()
    }
}

/// مسار غير مستخدم: الأصل لا يُلمس (NFR-10).
fn free_path(out_dir: &str, name: &str) -> String {
    let dir = Path::new(out_dir);
    let mut candidate = dir.join(name);
    let mut n = 2;
    while candidate.exists() {
        candidate = dir.join(format!("({n}) {name}"));
        n += 1;
    }
    candidate.to_string_lossy().into_owned()
}

fn finish(payload: Payload, out_dir: &str) -> CoreResult<ExtractedPayload> {
    if payload.kind == KIND_TEXT {
        let text = String::from_utf8(payload.data).map_err(|_| HarisError::InvalidFormat)?;
        return Ok(ExtractedPayload {
            kind: payload.kind,
            name: payload.name,
            text: Some(text),
            saved_path: None,
            files: Vec::new(),
        });
    }
    if payload.kind == KIND_FOLDER {
        // نفس فك الحاويات: تحقق كامل قبل الكتابة (FR-24).
        let files = container::extract_tar_gz(&payload.data, Path::new(out_dir))?;
        return Ok(ExtractedPayload {
            kind: payload.kind,
            name: safe_name(&payload.name),
            text: None,
            saved_path: Some(out_dir.to_string()),
            files,
        });
    }
    let name = safe_name(&payload.name);
    let path = free_path(out_dir, &name);
    write_atomic(&path, &payload.data)?;
    Ok(ExtractedPayload {
        kind: payload.kind,
        name,
        text: None,
        saved_path: Some(path),
        files: Vec::new(),
    })
}

fn extract_bytes(
    bytes: CoreResult<Vec<u8>>,
    unlock: &Unlock,
    out_dir: &str,
) -> anyhow::Result<ExtractedPayload> {
    let sha = bytes.as_ref().ok().map(|b| sha256_hex(b));
    let result = bytes
        .and_then(|b| detect::extract(&b, unlock))
        .and_then(|p| finish(p, out_dir));
    audited("STEGO_EXTRACT", sha.as_deref(), result)
}

/// استخراج من ملف بكلمة مرور (FR-19).
pub fn extract_file_password(
    path: String,
    password: String,
    out_dir: String,
) -> anyhow::Result<ExtractedPayload> {
    extract_bytes(read_file(&path), &Unlock::Password(password), &out_dir)
}

pub fn extract_file_key(
    key: &UnlockedKey,
    path: String,
    out_dir: String,
) -> anyhow::Result<ExtractedPayload> {
    extract_bytes(read_file(&path), &Unlock::Key(&key.private), &out_dir)
}

/// استخراج من نص ملصوق.
pub fn extract_text_password(
    text: String,
    password: String,
    out_dir: String,
) -> anyhow::Result<ExtractedPayload> {
    extract_bytes(Ok(text.into_bytes()), &Unlock::Password(password), &out_dir)
}

pub fn extract_text_key(
    key: &UnlockedKey,
    text: String,
    out_dir: String,
) -> anyhow::Result<ExtractedPayload> {
    extract_bytes(Ok(text.into_bytes()), &Unlock::Key(&key.private), &out_dir)
}
