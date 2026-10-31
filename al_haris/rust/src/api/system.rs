//! الجسر: دوال النظام العامة.

#[flutter_rust_bridge::frb(init)]
pub fn init_app() {
    flutter_rust_bridge::setup_default_user_utils();
}

/// إصدار النواة.
#[flutter_rust_bridge::frb(sync)]
pub fn core_version() -> String {
    haris_core::version().to_string()
}
