//! الجسر: الحاويات المشفّرة (UC-07, UC-08).

use std::path::{Path, PathBuf};

use haris_core::container;
use haris_core::crypto::sha256_hex;
use haris_core::error::Result as CoreResult;
use haris_core::sealed::{self, Protection, Unlock};

use super::contacts::contact_public_key;
use super::session::{my_key_with_fingerprint, UnlockedKey};
use super::system::{audited, read_file, write_atomic};

fn create(paths: Vec<String>, protection: &Protection, out_path: &str) -> CoreResult<String> {
    let sources: Vec<PathBuf> = paths.iter().map(PathBuf::from).collect();
    let blob = container::create(&sources, protection)?;
    write_atomic(out_path, &blob)?;
    Ok(sha256_hex(&blob))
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
    let blob = read_file(&container_path)?;
    container::verify(&blob, &Unlock::Password(password))?;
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
    let blob = read_file(&path)?;
    Ok(match sealed::peek_recipient(&blob) {
        Some(fp) => my_key_with_fingerprint(fp)?,
        None => None,
    })
}

fn open(path: &str, unlock: &Unlock, target_dir: &str) -> anyhow::Result<Vec<String>> {
    let blob = read_file(path);
    let sha = blob.as_ref().ok().map(|b| sha256_hex(b));
    let result = blob.and_then(|b| container::open_and_extract(&b, unlock, Path::new(target_dir)));
    audited("CONTAINER_OPEN", sha.as_deref(), result)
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
