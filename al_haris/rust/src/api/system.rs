//! الجسر: دوال النظام العامة والإعدادات.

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
