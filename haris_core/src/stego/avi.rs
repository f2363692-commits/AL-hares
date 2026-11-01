//! الإخفاء في LSB لبايتات إطارات AVI غير المضغوطة `00db` فقط (FR-17).

use std::ops::Range;

use image::{DynamicImage, Rgb, RgbImage};

use super::{Frame, MIN_OVERHEAD, metrics, read_frame};
use crate::error::{HarisError, Result};

pub(crate) fn is_avi(bytes: &[u8]) -> bool {
    bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"AVI "
}

fn invalid() -> HarisError {
    HarisError::InvalidInput("ملف AVI غير صالح".to_string())
}

fn compressed() -> HarisError {
    HarisError::InvalidInput(
        "AVI مضغوط غير مدعوم: الإخفاء يعمل على الإطارات غير المضغوطة فقط".to_string(),
    )
}

/// تحليل قطع RIFF يدويًا وجمع مواقع بيانات الإطارات.
fn walk(
    bytes: &[u8],
    range: Range<usize>,
    in_movi: bool,
    frames: &mut Vec<Range<usize>>,
) -> Result<()> {
    let mut pos = range.start;
    while pos + 8 <= range.end {
        let id = &bytes[pos..pos + 4];
        let size = u32::from_le_bytes([
            bytes[pos + 4],
            bytes[pos + 5],
            bytes[pos + 6],
            bytes[pos + 7],
        ]) as usize;
        let start = pos + 8;
        let end = start.checked_add(size).ok_or_else(invalid)?;
        if end > range.end {
            return Err(invalid());
        }
        if id == b"LIST" {
            if size < 4 {
                return Err(invalid());
            }
            let kind = &bytes[start..start + 4];
            if kind == b"movi" || (in_movi && kind == b"rec ") {
                walk(bytes, start + 4..end, true, frames)?;
            }
        } else if in_movi && id.len() == 4 {
            match &id[2..4] {
                b"db" => frames.push(start..end),
                b"dc" => return Err(compressed()),
                _ => {}
            }
        }
        // القطع مبطّنة إلى طول زوجي.
        pos = end + (size & 1);
    }
    Ok(())
}

/// مواقع الإطارات غير المضغوطة؛ AVI بلا إطارات `00db` يُرفض بشرح.
pub(crate) fn frames(bytes: &[u8]) -> Result<Vec<Range<usize>>> {
    if !is_avi(bytes) {
        return Err(invalid());
    }
    let riff = u32::from_le_bytes([bytes[4], bytes[5], bytes[6], bytes[7]]) as usize;
    let end = riff.saturating_add(8).min(bytes.len());
    let mut out = Vec::new();
    walk(bytes, 12..end, false, &mut out)?;
    if out.is_empty() {
        return Err(compressed());
    }
    Ok(out)
}

fn capacity_bits(frames: &[Range<usize>]) -> usize {
    frames.iter().map(|f| f.len()).sum()
}

/// السعة بالبايت المتاحة للحمولة.
pub fn capacity_avi(bytes: &[u8]) -> Result<usize> {
    Ok((capacity_bits(&frames(bytes)?) / 8).saturating_sub(MIN_OVERHEAD))
}

pub(crate) fn embed(bytes: &[u8], frame: &Frame) -> Result<Vec<u8>> {
    let ranges = frames(bytes)?;
    let available = capacity_bits(&ranges) / 8;
    let needed = frame.bytes().len();
    if needed > available {
        return Err(HarisError::CapacityExceeded { needed, available });
    }
    let mut out = bytes.to_vec();
    let positions = ranges.into_iter().flatten();
    for (bit, index) in frame.bits().zip(positions) {
        out[index] = (out[index] & 0xFE) | bit;
    }
    Ok(out)
}

pub(crate) fn extract(bytes: &[u8]) -> Result<Vec<u8>> {
    let ranges = frames(bytes)?;
    let capacity = capacity_bits(&ranges);
    let bits = ranges.into_iter().flatten().map(|i| bytes[i] & 1);
    read_frame(bits, capacity)
}

/// بايتات الإطارات فقط، لحساب المقاييس.
pub(crate) fn frame_bytes(bytes: &[u8]) -> Result<Vec<u8>> {
    Ok(frames(bytes)?
        .into_iter()
        .flat_map(|r| bytes[r].to_vec())
        .collect())
}

/// صيغة إطارات الفيديو من `strf` (BITMAPINFOHEADER) داخل `LIST hdrl/strl`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct VideoFormat {
    width: u32,
    height: u32,
    /// صفوف BMP من الأسفل للأعلى، ما لم يكن biHeight سالبًا.
    bottom_up: bool,
}

/// قطع RIFF داخل نطاق: (المعرّف، نطاق البيانات).
fn chunks(bytes: &[u8], range: Range<usize>) -> Vec<(&[u8], Range<usize>)> {
    let mut out = Vec::new();
    let mut pos = range.start;
    while pos + 8 <= range.end {
        let size = u32::from_le_bytes([
            bytes[pos + 4],
            bytes[pos + 5],
            bytes[pos + 6],
            bytes[pos + 7],
        ]) as usize;
        let start = pos + 8;
        let Some(end) = start.checked_add(size) else {
            break;
        };
        if end > range.end {
            break;
        }
        out.push((&bytes[pos..pos + 4], start..end));
        pos = end + (size & 1);
    }
    out
}

fn sub_list<'a>(
    bytes: &'a [u8],
    list: &[(&'a [u8], Range<usize>)],
    kind: &[u8; 4],
) -> Vec<Range<usize>> {
    list.iter()
        .filter(|(id, r)| *id == b"LIST" && r.len() >= 4 && &bytes[r.start..r.start + 4] == kind)
        .map(|(_, r)| r.start + 4..r.end)
        .collect()
}

/// صيغة أول مسار فيديو، إن كان 24-bit BI_RGB؛ غيرها لا يحسب له SSIM (Table 2-2).
fn video_format(bytes: &[u8]) -> Option<VideoFormat> {
    if !is_avi(bytes) {
        return None;
    }
    let riff = u32::from_le_bytes([bytes[4], bytes[5], bytes[6], bytes[7]]) as usize;
    let end = riff.saturating_add(8).min(bytes.len());
    let top = chunks(bytes, 12..end);
    for hdrl in sub_list(bytes, &top, b"hdrl") {
        let inner = chunks(bytes, hdrl);
        for strl in sub_list(bytes, &inner, b"strl") {
            let stream = chunks(bytes, strl);
            let is_video = stream
                .iter()
                .any(|(id, r)| *id == b"strh" && bytes[r.clone()].starts_with(b"vids"));
            if !is_video {
                continue;
            }
            let (_, strf) = stream.iter().find(|(id, _)| *id == b"strf")?;
            let info = &bytes[strf.clone()];
            if info.len() < 20 {
                return None;
            }
            let width = i32::from_le_bytes([info[4], info[5], info[6], info[7]]);
            let height = i32::from_le_bytes([info[8], info[9], info[10], info[11]]);
            let bit_count = u16::from_le_bytes([info[14], info[15]]);
            let compression = u32::from_le_bytes([info[16], info[17], info[18], info[19]]);
            if bit_count != 24 || compression != 0 || width <= 0 || height == 0 {
                return None;
            }
            return Some(VideoFormat {
                width: width as u32,
                height: height.unsigned_abs(),
                bottom_up: height > 0,
            });
        }
    }
    None
}

/// طول الصف بعد التبطين إلى مضاعف 4.
fn stride(width: u32) -> usize {
    (width as usize * 3).div_ceil(4) * 4
}

/// إطار BGR مبطّن إلى صورة RGB.
fn frame_image(frame: &[u8], format: VideoFormat) -> Option<DynamicImage> {
    let row_len = stride(format.width);
    if frame.len() != row_len * format.height as usize {
        return None;
    }
    let mut image = RgbImage::new(format.width, format.height);
    for (index, row) in frame.chunks_exact(row_len).enumerate() {
        let y = if format.bottom_up {
            format.height as usize - 1 - index
        } else {
            index
        };
        let (pixels, _) = row.as_chunks::<3>();
        for (x, bgr) in pixels.iter().take(format.width as usize).enumerate() {
            image.put_pixel(x as u32, y as u32, Rgb([bgr[2], bgr[1], bgr[0]]));
        }
    }
    Some(DynamicImage::ImageRgb8(image))
}

/// متوسط SSIM لكل الإطارات؛ None إن لم تكن الصيغة 24-bit BI_RGB.
pub(crate) fn mean_ssim(before: &[u8], after: &[u8]) -> Result<Option<f64>> {
    let Some(format) = video_format(before) else {
        return Ok(None);
    };
    let (a, b) = (frames(before)?, frames(after)?);
    if a.len() != b.len() {
        return Ok(None);
    }
    let mut total = 0.0;
    for (ra, rb) in a.iter().zip(&b) {
        let (Some(x), Some(y)) = (
            frame_image(&before[ra.clone()], format),
            frame_image(&after[rb.clone()], format),
        ) else {
            return Ok(None);
        };
        total += metrics::ssim(&x, &y)?;
    }
    Ok(Some(total / a.len() as f64))
}

#[cfg(test)]
pub(crate) mod test_video {
    use super::stride;

    fn le(v: u32) -> [u8; 4] {
        v.to_le_bytes()
    }

    fn chunk(id: &[u8; 4], data: &[u8]) -> Vec<u8> {
        let mut out = id.to_vec();
        out.extend_from_slice(&le(data.len() as u32));
        out.extend_from_slice(data);
        if data.len() % 2 == 1 {
            out.push(0);
        }
        out
    }

    fn list(kind: &[u8; 4], body: &[u8]) -> Vec<u8> {
        let mut inner = kind.to_vec();
        inner.extend_from_slice(body);
        chunk(b"LIST", &inner)
    }

    /// AVI صغير: hdrl/strl بـ strf صحيح، ثم إطارات بالمعرّف المحدد داخل movi.
    pub fn sample(frame_id: &[u8; 4], count: usize, width: u32, height: u32, bits: u16) -> Vec<u8> {
        let mut strh = b"vids".to_vec();
        strh.resize(56, 0);
        let mut strf = Vec::new();
        strf.extend_from_slice(&le(40));
        strf.extend_from_slice(&le(width));
        strf.extend_from_slice(&le(height));
        strf.extend_from_slice(&1u16.to_le_bytes());
        strf.extend_from_slice(&bits.to_le_bytes());
        strf.extend_from_slice(&le(0));
        strf.resize(40, 0);
        let strl = [chunk(b"strh", &strh), chunk(b"strf", &strf)].concat();
        let hdrl = list(b"hdrl", &list(b"strl", &strl));

        let frame_len = if bits == 24 {
            stride(width) * height as usize
        } else {
            (width as usize).div_ceil(4) * 4 * height as usize
        };
        let mut movi = Vec::new();
        for n in 0..count {
            let frame: Vec<u8> = (0..frame_len)
                .map(|i| ((i / 3 + i % 7 + n) % 256) as u8)
                .collect();
            movi.extend_from_slice(&chunk(frame_id, &frame));
        }
        let mut body = b"AVI ".to_vec();
        body.extend_from_slice(&hdrl);
        body.extend_from_slice(&list(b"movi", &movi));
        let mut out = b"RIFF".to_vec();
        out.extend_from_slice(&le(body.len() as u32));
        out.extend_from_slice(&body);
        out
    }
}

#[cfg(test)]
mod tests {
    use super::super::test_support::frame;
    use super::test_video::sample;
    use super::*;

    #[test]
    fn frame_roundtrip_touches_only_frame_lsbs() {
        let carrier = sample(b"00db", 4, 64, 64, 24);
        let f = frame("سر");
        let out = embed(&carrier, &f).unwrap();
        assert_eq!(out.len(), carrier.len());
        assert_eq!(extract(&out).unwrap(), f.bytes());
        // كل فرق في LSB فقط، والترويسات كما هي.
        assert!(carrier.iter().zip(&out).all(|(a, b)| (a ^ b) & 0xFE == 0));
        assert_eq!(&out[..150], &carrier[..150]);
    }

    #[test]
    fn compressed_video_is_rejected_with_explanation() {
        let err = capacity_avi(&sample(b"00dc", 2, 8, 8, 24)).unwrap_err();
        assert!(err.to_string().contains("مضغوط"));
    }

    #[test]
    fn avi_without_video_frames_is_rejected() {
        assert!(capacity_avi(&sample(b"01wb", 2, 8, 8, 24)).is_err());
    }

    #[test]
    fn capacity_exceeded() {
        assert!(matches!(
            embed(&sample(b"00db", 1, 4, 4, 24), &frame("سر")),
            Err(HarisError::CapacityExceeded { .. })
        ));
    }

    #[test]
    fn clean_video_has_no_data() {
        assert!(extract(&sample(b"00db", 4, 64, 64, 24)).is_err());
    }

    #[test]
    fn truncated_chunk_is_rejected() {
        let mut carrier = sample(b"00db", 1, 8, 8, 24);
        carrier.truncate(carrier.len() - 10);
        let riff = (carrier.len() - 8) as u32;
        carrier[4..8].copy_from_slice(&riff.to_le_bytes());
        assert!(capacity_avi(&carrier).is_err());
    }

    #[test]
    fn strf_is_parsed_for_24_bit_rgb() {
        let format = video_format(&sample(b"00db", 1, 10, 6, 24)).unwrap();
        assert_eq!(
            format,
            VideoFormat {
                width: 10,
                height: 6,
                bottom_up: true,
            }
        );
        assert_eq!(video_format(&sample(b"00db", 1, 10, 6, 8)), None);
    }

    /// الصفوف من الأسفل للأعلى، والألوان BGR، مع التبطين إلى مضاعف 4.
    #[test]
    fn frame_image_handles_padding_and_order() {
        let format = VideoFormat {
            width: 1,
            height: 2,
            bottom_up: true,
        };
        // صفان بعرض بكسل واحد: 3 بايت + بايت تبطين.
        let bytes = [10, 20, 30, 0, 40, 50, 60, 0];
        let image = frame_image(&bytes, format).unwrap();
        let rgb = image.to_rgb8();
        assert_eq!(rgb.get_pixel(0, 1).0, [30, 20, 10], "أول صف هو الأسفل");
        assert_eq!(rgb.get_pixel(0, 0).0, [60, 50, 40]);
        assert!(frame_image(&bytes[..7], format).is_none(), "طول غير مطابق");
    }

    /// حمولة 50% من السعة ← SSIM ≥ 0.98 (Table 2-2, NFR-06).
    #[test]
    fn half_capacity_keeps_video_ssim_high() {
        use super::super::Payload;
        use super::super::detect::{Carrier, embed as embed_any};
        use super::super::test_support::pw;

        let carrier = sample(b"00db", 4, 64, 64, 24);
        let half = capacity_avi(&carrier).unwrap() / 2;
        let data: Vec<u8> = (0..half).map(|i| (i * 31 % 251) as u8).collect();
        let m = embed_any(&carrier, Carrier::Avi, &Payload::file("x", data), &pw())
            .unwrap()
            .metrics;
        assert!(m.ssim.unwrap() >= 0.98, "SSIM = {:?}", m.ssim);
        assert!(m.mse.is_some() && m.psnr.is_some());
    }

    #[test]
    fn eight_bit_video_has_no_ssim_but_keeps_mse_and_psnr() {
        use super::super::Payload;
        use super::super::detect::{Carrier, embed as embed_any};
        use super::super::test_support::pw;

        let carrier = sample(b"00db", 4, 64, 64, 8);
        let m = embed_any(&carrier, Carrier::Avi, &Payload::text("سر"), &pw())
            .unwrap()
            .metrics;
        assert_eq!(m.ssim, None);
        assert!(m.mse.is_some() && m.psnr.is_some());
    }
}
