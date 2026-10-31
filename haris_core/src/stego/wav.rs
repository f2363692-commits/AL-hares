//! الإخفاء في LSB لعيّنات WAV بصيغة PCM 16-bit (FR-15).

use std::io::Cursor;

use hound::{SampleFormat, WavReader, WavSpec, WavWriter};

use super::{Frame, MIN_OVERHEAD, read_frame};
use crate::error::{HarisError, Result};

pub(crate) fn is_wav(bytes: &[u8]) -> bool {
    bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WAVE"
}

/// قراءة العيّنات بالترتيب المتشابك؛ PCM 16-bit فقط.
pub(crate) fn decode(bytes: &[u8]) -> Result<(WavSpec, Vec<i16>)> {
    let invalid = || HarisError::InvalidInput("تعذّرت قراءة ملف WAV".to_string());
    let reader = WavReader::new(Cursor::new(bytes)).map_err(|_| invalid())?;
    let spec = reader.spec();
    if spec.bits_per_sample != 16 || spec.sample_format != SampleFormat::Int {
        return Err(HarisError::InvalidInput(
            "يُقبل WAV بصيغة PCM 16-bit فقط".to_string(),
        ));
    }
    let samples = reader
        .into_samples::<i16>()
        .collect::<std::result::Result<Vec<_>, _>>()
        .map_err(|_| invalid())?;
    Ok((spec, samples))
}

fn encode(spec: WavSpec, samples: &[i16]) -> Result<Vec<u8>> {
    let io = |e: hound::Error| HarisError::Io(e.to_string());
    let mut out = Cursor::new(Vec::new());
    let mut writer = WavWriter::new(&mut out, spec).map_err(io)?;
    for sample in samples {
        writer.write_sample(*sample).map_err(io)?;
    }
    writer.finalize().map_err(io)?;
    Ok(out.into_inner())
}

/// السعة بالبايت المتاحة للحمولة.
pub fn capacity_wav(bytes: &[u8]) -> Result<usize> {
    let (_, samples) = decode(bytes)?;
    Ok((samples.len() / 8).saturating_sub(MIN_OVERHEAD))
}

pub(crate) fn embed(bytes: &[u8], frame: &Frame) -> Result<Vec<u8>> {
    let (spec, mut samples) = decode(bytes)?;
    let available = samples.len() / 8;
    let needed = frame.bytes().len();
    if needed > available {
        return Err(HarisError::CapacityExceeded { needed, available });
    }
    for (bit, sample) in frame.bits().zip(samples.iter_mut()) {
        *sample = (*sample & !1) | i16::from(bit);
    }
    encode(spec, &samples)
}

pub(crate) fn extract(bytes: &[u8]) -> Result<Vec<u8>> {
    let (_, samples) = decode(bytes)?;
    let bits = samples.iter().map(|s| (*s & 1) as u8);
    read_frame(bits, samples.len())
}

#[cfg(test)]
pub(crate) mod test_audio {
    use super::*;

    /// موجة بسيطة متعددة القنوات.
    pub fn sample(count: usize) -> Vec<u8> {
        let spec = WavSpec {
            channels: 2,
            sample_rate: 44_100,
            bits_per_sample: 16,
            sample_format: SampleFormat::Int,
        };
        let samples: Vec<i16> = (0..count)
            .map(|i| ((i as f64 * 0.05).sin() * 12_000.0) as i16)
            .collect();
        encode(spec, &samples).unwrap()
    }
}

#[cfg(test)]
mod tests {
    use super::super::test_support::frame;
    use super::test_audio::sample;
    use super::*;

    #[test]
    fn frame_roundtrip_keeps_spec() {
        let carrier = sample(20_000);
        let f = frame("سر");
        let out = embed(&carrier, &f).unwrap();
        assert_eq!(extract(&out).unwrap(), f.bytes());
        let (before, a) = decode(&carrier).unwrap();
        let (after, b) = decode(&out).unwrap();
        assert_eq!(before, after);
        assert_eq!(a.len(), b.len());
        // التغيير في LSB فقط.
        assert!(a.iter().zip(&b).all(|(x, y)| (x ^ y) & !1 == 0));
    }

    #[test]
    fn capacity_exceeded() {
        assert!(matches!(
            embed(&sample(100), &frame("سر")),
            Err(HarisError::CapacityExceeded { .. })
        ));
    }

    #[test]
    fn clean_audio_has_no_data() {
        assert!(extract(&sample(20_000)).is_err());
    }

    #[test]
    fn non_16_bit_is_rejected() {
        let spec = WavSpec {
            channels: 1,
            sample_rate: 8000,
            bits_per_sample: 8,
            sample_format: SampleFormat::Int,
        };
        let mut out = Cursor::new(Vec::new());
        let mut w = WavWriter::new(&mut out, spec).unwrap();
        w.write_sample(1i8).unwrap();
        w.finalize().unwrap();
        assert!(capacity_wav(&out.into_inner()).is_err());
    }
}
