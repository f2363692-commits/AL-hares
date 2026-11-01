//! أخطاء النواة برسائل عربية واضحة تُعرض للمستخدم مباشرة (FR-11).

use thiserror::Error;

#[derive(Debug, Error, PartialEq, Eq)]
pub enum HarisError {
    #[error("{0}")]
    InvalidInput(String),
    #[error("صيغة غير صالحة")]
    InvalidFormat,
    #[error("مرسل غير معروف")]
    UnknownSender,
    #[error("توقيع غير صالح")]
    BadSignature,
    #[error("الرسالة ليست موجهة لك")]
    NotForYou,
    #[error("البيانات معدّلة أو كلمة مرور خاطئة")]
    Integrity,
    #[error("كلمة المرور خاطئة")]
    WrongPassword,
    #[error("مفتاح غير صالح: {0}")]
    InvalidKey(String),
    #[error(
        "السعة غير كافية: المطلوب {needed} بايت والمتاح {available} بايت. اختر وسيطًا أكبر أو استخدم وضع Polyglot."
    )]
    CapacityExceeded { needed: usize, available: usize },
    #[error("مسار غير آمن: {0}")]
    UnsafePath(String),
    #[error("خطأ في التخزين: {0}")]
    Storage(String),
    #[error("خطأ في الملفات: {0}")]
    Io(String),
    #[error("{0}")]
    Network(String),
}

pub type Result<T> = std::result::Result<T, HarisError>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn messages_are_arabic() {
        assert_eq!(HarisError::NotForYou.to_string(), "الرسالة ليست موجهة لك");
        let e = HarisError::CapacityExceeded {
            needed: 10,
            available: 5,
        };
        assert_eq!(
            e.to_string(),
            "السعة غير كافية: المطلوب 10 بايت والمتاح 5 بايت. اختر وسيطًا أكبر أو استخدم وضع Polyglot."
        );
    }
}
