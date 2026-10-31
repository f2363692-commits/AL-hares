//! Polyglot: إلحاق الكتلة المختومة بعد PNG، فتبقى الصورة قابلة للعرض (FR-34).

use super::png::is_png;
use super::{Frame, no_data};
use crate::error::{HarisError, Result};

const TRAILER: &[u8; 4] = b"ALHP";

pub(crate) fn has_trailer(bytes: &[u8]) -> bool {
    is_png(bytes) && bytes.ends_with(TRAILER)
}

/// المخرج: PNG الأصلية كما هي · sealed_blob · len u32 · ALHP.
pub(crate) fn embed(png_bytes: &[u8], frame: &Frame) -> Result<Vec<u8>> {
    if !is_png(png_bytes) {
        return Err(HarisError::InvalidInput(
            "ملف Polyglot يحتاج صورة PNG".to_string(),
        ));
    }
    let blob = frame.blob();
    let mut out = Vec::with_capacity(png_bytes.len() + blob.len() + 8);
    out.extend_from_slice(png_bytes);
    out.extend_from_slice(blob);
    out.extend_from_slice(&(blob.len() as u32).to_be_bytes());
    out.extend_from_slice(TRAILER);
    Ok(out)
}

/// استخراج الكتلة المختومة من ذيل الملف.
pub(crate) fn extract(bytes: &[u8]) -> Result<&[u8]> {
    if !has_trailer(bytes) || bytes.len() < 8 {
        return Err(no_data());
    }
    let tail = bytes.len() - 8;
    let len = u32::from_be_bytes([
        bytes[tail],
        bytes[tail + 1],
        bytes[tail + 2],
        bytes[tail + 3],
    ]) as usize;
    let start = tail.checked_sub(len).ok_or_else(no_data)?;
    Ok(&bytes[start..tail])
}

#[cfg(test)]
mod tests {
    use super::super::png::{decode, test_images::rgb};
    use super::super::test_support::frame;
    use super::*;

    #[test]
    fn image_stays_viewable_and_blob_is_recovered() {
        let carrier = rgb(32, 32);
        let f = frame("سر");
        let out = embed(&carrier, &f).unwrap();
        assert_eq!(&out[..carrier.len()], &carrier[..]);
        assert_eq!(extract(&out).unwrap(), f.blob());
        // الصورة تُقرأ بكامل بكسلاتها رغم الذيل.
        assert_eq!(
            decode(&out).unwrap().as_bytes(),
            decode(&carrier).unwrap().as_bytes()
        );
    }

    #[test]
    fn requires_png() {
        assert!(embed(b"not png", &frame("سر")).is_err());
    }

    #[test]
    fn clean_png_has_no_data() {
        assert!(extract(&rgb(8, 8)).is_err());
    }

    #[test]
    fn bad_length_is_rejected() {
        let mut out = embed(&rgb(8, 8), &frame("سر")).unwrap();
        let n = out.len();
        out[n - 8..n - 4].copy_from_slice(&u32::MAX.to_be_bytes());
        assert!(extract(&out).is_err());
    }
}
