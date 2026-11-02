//! الجسر: الحاويات المشفّرة (UC-07, UC-08).

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use haris_core::container;
use haris_core::error::Result as CoreResult;
use haris_core::sealed::{Protection, Unlock};

use super::contacts::contact_public_key;
use super::session::{my_key_with_fingerprint, UnlockedKey};
use super::system::audited;

// تقدم العملية الجارية؛ الواجهة تنفذ عملية حاوية واحدة في كل مرة.
static DONE: AtomicU64 = AtomicU64::new(0);
static TOTAL: AtomicU64 = AtomicU64::new(0);

fn report(done: u64, total: u64) {
    DONE.store(done, Ordering::Relaxed);
    TOTAL.store(total, Ordering::Relaxed);
}

/// نسبة إنجاز عملية الحاوية الجارية من 0 إلى 1.
#[flutter_rust_bridge::frb(sync)]
pub fn container_progress() -> f64 {
    let total = TOTAL.load(Ordering::Relaxed);
    if total == 0 {
        return 0.0;
    }
    (DONE.load(Ordering::Relaxed) as f64 / total as f64).min(1.0)
}

fn create(paths: Vec<String>, protection: &Protection, out_path: &str) -> CoreResult<String> {
    let sources: Vec<PathBuf> = paths.iter().map(PathBuf::from).collect();
    report(0, 0);
    container::create_file(&sources, protection, Path::new(out_path), &report)?;
    container::file_sha256(Path::new(out_path))
}

fn finish_create(result: CoreResult<String>) -> anyhow::Result<()> {
    let sha = result.as_ref().ok().cloned();
    audited("CONTAINER_CREATE", sha.as_deref(), result)?;
    Ok(())
}

/// حاوية محمية بكلمة مرور (FR-21, FR-22).
pub fn create_container_password(
    paths: Vec<String>,
    password: String,
    out_path: String,
) -> anyhow::Result<()> {
    finish_create(create(paths, &Protection::Password(password), &out_path))
}

/// حاوية لمستلم محدد (FR-22).
pub fn create_container_recipient(
    paths: Vec<String>,
    contact_id: i64,
    out_path: String,
) -> anyhow::Result<()> {
    let result = contact_public_key(contact_id)
        .and_then(|public| create(paths, &Protection::Recipient(public), &out_path));
    finish_create(result)
}

/// حذف الأصل بعد التحقق من أن الحاوية تُفتح بكلمة مرورها (FR-25).
pub fn verify_and_delete_sources(
    container_path: String,
    password: String,
    sources: Vec<String>,
) -> anyhow::Result<()> {
    container::verify_file(Path::new(&container_path), &Unlock::Password(password))?;
    for source in sources {
        let path = Path::new(&source);
        if path.is_dir() {
            std::fs::remove_dir_all(path)?;
        } else {
            std::fs::remove_file(path)?;
        }
    }
    Ok(())
}

/// رقم مفتاحي الموجهة إليه الحاوية، إن كانت بوضع المستلم.
pub fn my_key_for_container(path: String) -> anyhow::Result<Option<i64>> {
    Ok(match container::peek_recipient_file(Path::new(&path))? {
        Some(fp) => my_key_with_fingerprint(fp)?,
        None => None,
    })
}

fn open(path: &str, unlock: &Unlock, target_dir: &str) -> anyhow::Result<Vec<String>> {
    report(0, 0);
    let sha = container::file_sha256(Path::new(path));
    let sha_text = sha.as_ref().ok().cloned();
    let result = sha.and_then(|_| {
        container::open_file(Path::new(path), unlock, Path::new(target_dir), &report)
    });
    audited("CONTAINER_OPEN", sha_text.as_deref(), result)
}

pub fn open_container_password(
    path: String,
    password: String,
    target_dir: String,
) -> anyhow::Result<Vec<String>> {
    open(&path, &Unlock::Password(password), &target_dir)
}

pub fn open_container_key(
    key: &UnlockedKey,
    path: String,
    target_dir: String,
) -> anyhow::Result<Vec<String>> {
    open(&path, &Unlock::Key(&key.private), &target_dir)
}
