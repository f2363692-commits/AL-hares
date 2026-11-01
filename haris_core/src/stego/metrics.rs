//! مقاييس جودة الإخفاء: MSE, PSNR, SSIM, BER (FR-20, Table 2-2).

use image::{DynamicImage, GenericImageView};

use crate::error::{HarisError, Result};

/// لا MSE/PSNR/SSIM للنص وPolyglot، وSSIM للصور فقط.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Metrics {
    pub mse: Option<f64>,
    pub psnr: Option<f64>,
    pub ssim: Option<f64>,
    pub ber: f64,
}

fn same_len<T>(a: &[T], b: &[T]) -> Result<()> {
    if a.len() != b.len() || a.is_empty() {
        return Err(HarisError::InvalidInput(
            "لا يمكن مقارنة وسيطين مختلفي الحجم".to_string(),
        ));
    }
    Ok(())
}

pub fn mse(a: &[f64], b: &[f64]) -> Result<f64> {
    same_len(a, b)?;
    let sum: f64 = a.iter().zip(b).map(|(x, y)| (x - y).powi(2)).sum();
    Ok(sum / a.len() as f64)
}

/// PSNR بالديسيبل؛ المتطابقان ← ما لا نهاية.
pub fn psnr(mse_value: f64, peak: f64) -> f64 {
    if mse_value == 0.0 {
        f64::INFINITY
    } else {
        10.0 * (peak * peak / mse_value).log10()
    }
}

/// نسبة البتات الخاطئة بين الإطار الأصلي والمستخرج.
pub fn ber(original: &[u8], extracted: &[u8]) -> f64 {
    if original.is_empty() {
        return 0.0;
    }
    let total_bits = original.len().max(extracted.len()) * 8;
    let common: u32 = original
        .iter()
        .zip(extracted)
        .map(|(a, b)| (a ^ b).count_ones())
        .sum();
    let missing = (original.len().abs_diff(extracted.len()) * 8) as u32;
    f64::from(common + missing) / total_bits as f64
}

/// الإضاءة Y (BT.601) لكل بكسل.
fn luma(img: &DynamicImage) -> Vec<f64> {
    img.pixels()
        .map(|(_, _, p)| {
            0.299 * f64::from(p[0]) + 0.587 * f64::from(p[1]) + 0.114 * f64::from(p[2])
        })
        .collect()
}

/// SSIM على الإضاءة بنوافذ 8×8 وثوابت C1/C2 القياسية.
pub fn ssim(a: &DynamicImage, b: &DynamicImage) -> Result<f64> {
    if a.dimensions() != b.dimensions() {
        return Err(HarisError::InvalidInput(
            "لا يمكن مقارنة صورتين مختلفتي الأبعاد".to_string(),
        ));
    }
    const C1: f64 = (0.01 * 255.0) * (0.01 * 255.0);
    const C2: f64 = (0.03 * 255.0) * (0.03 * 255.0);
    const WINDOW: usize = 8;

    let (w, h) = (a.width() as usize, a.height() as usize);
    let (ya, yb) = (luma(a), luma(b));
    let mut total = 0.0;
    let mut windows = 0u32;
    for wy in (0..h).step_by(WINDOW) {
        for wx in (0..w).step_by(WINDOW) {
            let (x_end, y_end) = ((wx + WINDOW).min(w), (wy + WINDOW).min(h));
            let count = ((x_end - wx) * (y_end - wy)) as f64;
            let (mut sa, mut sb, mut saa, mut sbb, mut sab) = (0.0, 0.0, 0.0, 0.0, 0.0);
            for y in wy..y_end {
                for x in wx..x_end {
                    let (p, q) = (ya[y * w + x], yb[y * w + x]);
                    sa += p;
                    sb += q;
                    saa += p * p;
                    sbb += q * q;
                    sab += p * q;
                }
            }
            let (ma, mb) = (sa / count, sb / count);
            let (va, vb) = (saa / count - ma * ma, sbb / count - mb * mb);
            let cov = sab / count - ma * mb;
            total += ((2.0 * ma * mb + C1) * (2.0 * cov + C2))
                / ((ma * ma + mb * mb + C1) * (va + vb + C2));
            windows += 1;
        }
    }
    Ok(total / f64::from(windows))
}

/// مقاييس الصورة قبل التضمين وبعده (قنوات R,G,B).
pub fn image_metrics(
    before: &DynamicImage,
    after: &DynamicImage,
    ber_value: f64,
) -> Result<Metrics> {
    let channels = |img: &DynamicImage| -> Vec<f64> {
        img.pixels()
            .flat_map(|(_, _, p)| [f64::from(p[0]), f64::from(p[1]), f64::from(p[2])])
            .collect()
    };
    let m = mse(&channels(before), &channels(after))?;
    Ok(Metrics {
        mse: Some(m),
        psnr: Some(psnr(m, 255.0)),
        ssim: Some(ssim(before, after)?),
        ber: ber_value,
    })
}

/// مقاييس بايتات إطارات الفيديو؛ SSIM يُحسب من الإطارات إن سمحت صيغتها (Table 2-2).
pub fn video_metrics(
    before: &[u8],
    after: &[u8],
    ssim_value: Option<f64>,
    ber_value: f64,
) -> Result<Metrics> {
    let to_f64 = |s: &[u8]| -> Vec<f64> { s.iter().map(|v| f64::from(*v)).collect() };
    let m = mse(&to_f64(before), &to_f64(after))?;
    Ok(Metrics {
        mse: Some(m),
        psnr: Some(psnr(m, 255.0)),
        ssim: ssim_value,
        ber: ber_value,
    })
}

/// مقاييس الصوت 16-bit.
pub fn audio_metrics(before: &[i16], after: &[i16], ber_value: f64) -> Result<Metrics> {
    let to_f64 = |s: &[i16]| -> Vec<f64> { s.iter().map(|v| f64::from(*v)).collect() };
    let m = mse(&to_f64(before), &to_f64(after))?;
    Ok(Metrics {
        mse: Some(m),
        psnr: Some(psnr(m, 65535.0)),
        ssim: None,
        ber: ber_value,
    })
}

#[cfg(test)]
mod tests {
    use super::super::test_support::pw;
    use super::super::{Frame, Payload, png};
    use super::*;

    #[test]
    fn known_values() {
        assert_eq!(mse(&[0.0, 0.0], &[1.0, 1.0]).unwrap(), 1.0);
        assert_eq!(psnr(0.0, 255.0), f64::INFINITY);
        assert!((psnr(1.0, 255.0) - 48.13).abs() < 0.01);
        assert_eq!(ber(&[0xFF], &[0xFF]), 0.0);
        assert_eq!(ber(&[0xFF], &[0xFE]), 1.0 / 8.0);
        assert_eq!(ber(&[0xFF, 0xFF], &[0xFF]), 0.5);
    }

    #[test]
    fn identical_images_have_full_ssim() {
        let img = png::decode(&png::test_images::rgb(64, 64)).unwrap();
        assert!((ssim(&img, &img).unwrap() - 1.0).abs() < 1e-9);
    }

    #[test]
    fn different_sizes_are_rejected() {
        let a = png::decode(&png::test_images::rgb(16, 16)).unwrap();
        let b = png::decode(&png::test_images::rgb(32, 32)).unwrap();
        assert!(ssim(&a, &b).is_err());
    }

    /// صورة 256×256 بحمولة 50% من السعة ← PSNR > 40 وSSIM ≥ 0.98 (NFR-06).
    #[test]
    fn half_capacity_meets_nfr06() {
        let carrier = png::test_images::rgb(256, 256);
        let half = png::capacity_png(&carrier).unwrap() / 2;
        // بيانات شبه عشوائية حتى تتغيّر نصف البتات المضمَّنة.
        let data: Vec<u8> = (0..half).map(|i| (i * 31 % 251) as u8).collect();
        let frame = Frame::seal(&Payload::file("x", data), &pw()).unwrap();
        let out = png::embed(&carrier, &frame).unwrap();
        let (a, b) = (png::decode(&carrier).unwrap(), png::decode(&out).unwrap());
        let m = image_metrics(&a, &b, 0.0).unwrap();
        assert!(m.psnr.unwrap() > 40.0, "PSNR = {:?}", m.psnr);
        assert!(m.ssim.unwrap() >= 0.98, "SSIM = {:?}", m.ssim);
    }
}
