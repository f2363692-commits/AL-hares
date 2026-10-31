//! الإخفاء في LSB لبايتات إطارات AVI غير المضغوطة `00db` فقط (FR-17).

use std::ops::Range;

use super::{Frame, MIN_OVERHEAD, read_frame};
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

#[cfg(test)]
pub(crate) mod test_video {
    /// AVI صغير: قائمة hdrl فارغة ثم إطارات بالمعرّف المحدد داخل movi.
    pub fn sample(frame_id: &[u8; 4], count: usize, frame_len: usize) -> Vec<u8> {
        let mut movi = b"movi".to_vec();
        for n in 0..count {
            movi.extend_from_slice(frame_id);
            movi.extend_from_slice(&(frame_len as u32).to_le_bytes());
            movi.extend((0..frame_len).map(|i| ((i + n) % 256) as u8));
            if frame_len % 2 == 1 {
                movi.push(0);
            }
        }
        let mut body = b"AVI ".to_vec();
        body.extend_from_slice(b"LIST");
        body.extend_from_slice(&4u32.to_le_bytes());
        body.extend_from_slice(b"hdrl");
        body.extend_from_slice(b"LIST");
        body.extend_from_slice(&(movi.len() as u32).to_le_bytes());
        body.extend_from_slice(&movi);
        let mut out = b"RIFF".to_vec();
        out.extend_from_slice(&(body.len() as u32).to_le_bytes());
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
        let carrier = sample(b"00db", 8, 1001);
        let f = frame("سر");
        let out = embed(&carrier, &f).unwrap();
        assert_eq!(out.len(), carrier.len());
        assert_eq!(extract(&out).unwrap(), f.bytes());
        // كل فرق في LSB فقط، والترويسات كما هي.
        assert!(carrier.iter().zip(&out).all(|(a, b)| (a ^ b) & 0xFE == 0));
        assert_eq!(&out[..20], &carrier[..20]);
    }

    #[test]
    fn compressed_video_is_rejected_with_explanation() {
        let err = capacity_avi(&sample(b"00dc", 2, 100)).unwrap_err();
        assert!(err.to_string().contains("مضغوط"));
    }

    #[test]
    fn avi_without_video_frames_is_rejected() {
        assert!(capacity_avi(&sample(b"01wb", 2, 100)).is_err());
    }

    #[test]
    fn capacity_exceeded() {
        assert!(matches!(
            embed(&sample(b"00db", 1, 64), &frame("سر")),
            Err(HarisError::CapacityExceeded { .. })
        ));
    }

    #[test]
    fn clean_video_has_no_data() {
        assert!(extract(&sample(b"00db", 8, 1001)).is_err());
    }

    #[test]
    fn truncated_chunk_is_rejected() {
        let mut carrier = sample(b"00db", 1, 100);
        carrier.truncate(carrier.len() - 10);
        let riff = (carrier.len() - 8) as u32;
        carrier[4..8].copy_from_slice(&riff.to_le_bytes());
        assert!(capacity_avi(&carrier).is_err());
    }
}
