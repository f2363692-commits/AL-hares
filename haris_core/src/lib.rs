//! نواة الحارس: كل المنطق التشفيري هنا، ولا تعرف شيئًا عن Flutter (NFR-11).

pub mod chat;
pub mod container;
pub mod crypto;
pub mod envelope;
pub mod error;
pub mod keys;
pub mod net;
pub mod sealed;
pub mod stego;
pub mod store;

// الجسر يحتاج هذه الأنواع دون إضافتها تبعيات مباشرة له.
pub use {rsa, tokio, zeroize};

/// إصدار النواة كما في Cargo.toml.
pub fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn version_matches_manifest() {
        assert_eq!(version(), "0.1.0");
    }
}
