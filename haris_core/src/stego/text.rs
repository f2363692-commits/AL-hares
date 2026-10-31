//! الإخفاء بمحارف Zero-Width داخل نص غطاء (FR-16).

use super::{Frame, no_data, read_frame};
use crate::error::{HarisError, Result};

const ZERO: char = '\u{200B}';
const ONE: char = '\u{200C}';
const MARK: char = '\u{2063}';

pub(crate) fn has_marker(text: &str) -> bool {
    text.contains(MARK)
}

/// إدراج البتات بعد أول حرف من الغطاء، محاطة بالمحرف الفاصل.
pub(crate) fn embed(cover: &str, frame: &Frame) -> Result<String> {
    let mut chars = cover.chars();
    let first = chars
        .next()
        .ok_or_else(|| HarisError::InvalidInput("نص الغطاء فارغ".to_string()))?;
    let mut out = String::with_capacity(cover.len() + frame.bytes().len() * 24 + 8);
    out.push(first);
    out.push(MARK);
    for bit in frame.bits() {
        out.push(if bit == 0 { ZERO } else { ONE });
    }
    out.push(MARK);
    out.push_str(chars.as_str());
    Ok(out)
}

/// الإطار: ما بين أول فاصل وثانيه.
pub(crate) fn extract(text: &str) -> Result<Vec<u8>> {
    let start = text.find(MARK).ok_or_else(no_data)? + MARK.len_utf8();
    let rest = &text[start..];
    let end = rest.find(MARK).ok_or_else(no_data)?;
    let mut bits = Vec::with_capacity(end / 3);
    for c in rest[..end].chars() {
        match c {
            ZERO => bits.push(0u8),
            ONE => bits.push(1u8),
            _ => return Err(HarisError::InvalidFormat),
        }
    }
    let capacity = bits.len();
    read_frame(bits.into_iter(), capacity)
}

#[cfg(test)]
mod tests {
    use super::super::test_support::frame;
    use super::*;

    const COVER: &str = "نص غطاء عادي تمامًا";

    #[test]
    fn frame_roundtrip_keeps_visible_text() {
        let f = frame("سر");
        let out = embed(COVER, &f).unwrap();
        assert_eq!(extract(&out).unwrap(), f.bytes());
        let visible: String = out
            .chars()
            .filter(|c| ![ZERO, ONE, MARK].contains(c))
            .collect();
        assert_eq!(visible, COVER);
    }

    #[test]
    fn empty_cover_is_rejected() {
        assert!(embed("", &frame("سر")).is_err());
    }

    #[test]
    fn clean_text_has_no_data() {
        assert!(extract(COVER).is_err());
    }

    #[test]
    fn stripped_characters_are_detected() {
        let out = embed(COVER, &frame("سر")).unwrap();
        let stripped: String = out.chars().filter(|c| *c != ZERO).collect();
        assert!(extract(&stripped).is_err());
    }
}
