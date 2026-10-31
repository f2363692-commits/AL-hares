//! الجسر: دوال النظام العامة والإعدادات.

use haris_core::error::HarisError;
use haris_core::store;

#[flutter_rust_bridge::frb(init)]
pub fn init_app() {
    flutter_rust_bridge::setup_default_user_utils();
}

/// إصدار النواة.
#[flutter_rust_bridge::frb(sync)]
pub fn core_version() -> String {
    haris_core::version().to_string()
}

/// فتح قاعدة البيانات المحلية.
pub fn init_store(db_path: String) -> anyhow::Result<()> {
    Ok(store::open(&db_path)?)
}

#[flutter_rust_bridge::frb(sync)]
pub fn get_setting(name: String) -> anyhow::Result<Option<String>> {
    Ok(store::setting_get(&name)?)
}

#[flutter_rust_bridge::frb(sync)]
pub fn set_setting(name: String, value: String) -> anyhow::Result<()> {
    Ok(store::setting_set(&name, &value)?)
}

pub(crate) fn read_file(path: &str) -> haris_core::error::Result<Vec<u8>> {
    std::fs::read(path).map_err(|e| HarisError::Io(e.to_string()))
}

/// الكتابة الآمنة (NFR-10): إلى <name>.tmp ثم rename بعد النجاح.
pub(crate) fn write_atomic(path: &str, data: &[u8]) -> haris_core::error::Result<()> {
    let io = |e: std::io::Error| HarisError::Io(e.to_string());
    let tmp = format!("{path}.tmp");
    let result = std::fs::write(&tmp, data).and_then(|_| std::fs::rename(&tmp, path));
    if result.is_err() {
        let _ = std::fs::remove_file(&tmp);
    }
    result.map_err(io)
}

/// يسجل نتيجة العملية في السجل (FR-30) ثم يعيدها كما هي.
pub(crate) fn audited<T>(
    op: &str,
    sha: Option<&str>,
    result: haris_core::error::Result<T>,
) -> anyhow::Result<T> {
    let status = if result.is_ok() { "success" } else { "failure" };
    store::audit(op, status, sha)?;
    Ok(result?)
}
