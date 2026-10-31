//! الإخفاء في LSB لقنوات R,G,B لصور PNG بعمق 8-bit (FR-14, FR-18).

use std::io::Cursor;

use image::{DynamicImage, ImageFormat};

use super::{Frame, MIN_OVERHEAD, read_frame};
use crate::error::{HarisError, Result};

const PNG_SIGNATURE: &[u8; 8] = b"\x89PNG\r\n\x1a\n";

pub(crate) fn is_png(bytes: &[u8]) -> bool {
    bytes.starts_with(PNG_SIGNATURE)
}

fn unsupported(reason: &str) -> HarisError {
    HarisError::InvalidInput(reason.to_string())
}

/// فك الصورة وقبول RGB8 وRGBA8 فقط.
pub(crate) fn decode(bytes: &[u8]) -> Result<DynamicImage> {
    if !is_png(bytes) {
        return Err(unsupported(
            "الملف ليس PNG. الوسائط المضغوطة مثل JPEG غير مدعومة",
        ));
    }
    let img = image::load_from_memory_with_format(bytes, ImageFormat::Png)
        .map_err(|_| unsupported("تعذّرت قراءة صورة PNG"))?;
    match img {
        DynamicImage::ImageRgb8(_) | DynamicImage::ImageRgba8(_) => Ok(img),
        _ => Err(unsupported("يُقبل PNG ملوّن بعمق 8-bit فقط (RGB أو RGBA)")),
    }
}

fn encode(img: &DynamicImage) -> Result<Vec<u8>> {
    let mut out = Cursor::new(Vec::new());
    img.write_to(&mut out, ImageFormat::Png)
        .map_err(|e| HarisError::Io(e.to_string()))?;
    Ok(out.into_inner())
}

fn capacity_bits(img: &DynamicImage) -> usize {
    img.width() as usize * img.height() as usize * 3
}

/// فهارس بايتات R,G,B في مصفوفة البكسلات؛ قناة alpha لا تُلمس.
fn rgb_indices(img: &DynamicImage) -> impl Iterator<Item = usize> {
    let stride = img.color().bytes_per_pixel() as usize;
    let total = img.as_bytes().len();
    (0..total).filter(move |i| i % stride < 3)
}

/// السعة بالبايت المتاحة للحمولة.
pub fn capacity_png(bytes: &[u8]) -> Result<usize> {
    let img = decode(bytes)?;
    Ok((capacity_bits(&img) / 8).saturating_sub(MIN_OVERHEAD))
}

pub(crate) fn embed(bytes: &[u8], frame: &Frame) -> Result<Vec<u8>> {
    let mut img = decode(bytes)?;
    let available = capacity_bits(&img) / 8;
    let needed = frame.bytes().len();
    if needed > available {
        return Err(HarisError::CapacityExceeded { needed, available });
    }
    let indices: Vec<usize> = rgb_indices(&img).collect();
    let pixels: &mut [u8] = match &mut img {
        DynamicImage::ImageRgb8(b) => b,
        DynamicImage::ImageRgba8(b) => b,
        _ => return Err(unsupported("يُقبل PNG ملوّن بعمق 8-bit فقط (RGB أو RGBA)")),
    };
    for (bit, index) in frame.bits().zip(indices) {
        pixels[index] = (pixels[index] & 0xFE) | bit;
    }
    encode(&img)
}

/// قراءة الإطار من الصورة.
pub(crate) fn extract(bytes: &[u8]) -> Result<Vec<u8>> {
    let img = decode(bytes)?;
    let pixels = img.as_bytes();
    let bits = rgb_indices(&img).map(|i| pixels[i] & 1);
    read_frame(bits, capacity_bits(&img))
}

#[cfg(test)]
pub(crate) mod test_images {
    use image::{ImageBuffer, Rgb, Rgba};
    use std::io::Cursor;

    use super::*;

    /// صورة طبيعية الشكل: تدرج مع تفاوت بسيط.
    fn value(x: u32, y: u32, c: u32) -> u8 {
        ((x * 3 + y * 5 + c * 40 + (x * y) % 17) % 256) as u8
    }

    pub fn rgb(w: u32, h: u32) -> Vec<u8> {
        let img = ImageBuffer::from_fn(w, h, |x, y| {
            Rgb([value(x, y, 0), value(x, y, 1), value(x, y, 2)])
        });
        let mut out = Cursor::new(Vec::new());
        DynamicImage::ImageRgb8(img)
            .write_to(&mut out, ImageFormat::Png)
            .unwrap();
        out.into_inner()
    }

    pub fn rgba(w: u32, h: u32) -> Vec<u8> {
        let img = ImageBuffer::from_fn(w, h, |x, y| {
            Rgba([
                value(x, y, 0),
                value(x, y, 1),
                value(x, y, 2),
                (x % 256) as u8,
            ])
        });
        let mut out = Cursor::new(Vec::new());
        DynamicImage::ImageRgba8(img)
            .write_to(&mut out, ImageFormat::Png)
            .unwrap();
        out.into_inner()
    }
}

#[cfg(test)]
mod tests {
    use super::super::test_support::frame;
    use super::test_images::{rgb, rgba};
    use super::*;

    #[test]
    fn frame_roundtrip_rgb() {
        let carrier = rgb(64, 64);
        let f = frame("سر");
        let out = embed(&carrier, &f).unwrap();
        assert_eq!(extract(&out).unwrap(), f.bytes());
        assert_eq!(decode(&out).unwrap().color(), image::ColorType::Rgb8);
    }

    #[test]
    fn alpha_is_untouched() {
        let carrier = rgba(64, 64);
        let f = frame("سر");
        let out = embed(&carrier, &f).unwrap();
        assert_eq!(extract(&out).unwrap(), f.bytes());
        let before = decode(&carrier).unwrap();
        let after = decode(&out).unwrap();
        assert_eq!(after.color(), image::ColorType::Rgba8);
        let alpha = |img: &DynamicImage| -> Vec<u8> {
            img.as_bytes().iter().skip(3).step_by(4).copied().collect()
        };
        assert_eq!(alpha(&before), alpha(&after));
    }

    #[test]
    fn capacity_exceeded() {
        let carrier = rgb(8, 8);
        assert!(matches!(
            embed(&carrier, &frame("سر طويل بما يكفي لتجاوز السعة")),
            Err(HarisError::CapacityExceeded { .. })
        ));
    }

    #[test]
    fn exact_capacity_formula() {
        let carrier = rgb(64, 64);
        assert_eq!(
            capacity_png(&carrier).unwrap(),
            64 * 64 * 3 / 8 - MIN_OVERHEAD
        );
    }

    #[test]
    fn clean_image_has_no_data() {
        assert!(extract(&rgb(64, 64)).is_err());
    }

    #[test]
    fn jpeg_is_rejected_with_explanation() {
        let err = capacity_png(b"\xFF\xD8\xFFnot-a-png").unwrap_err();
        assert!(err.to_string().contains("JPEG"));
    }
}
