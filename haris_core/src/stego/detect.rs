//! كشف نوع الوسيط وواجهة embed/extract الموحّدة (FR-19).

use super::metrics::{self, Metrics};
use super::{Frame, Payload, avi, open_blob, png, polyglot, text, wav};
use crate::error::{HarisError, Result};
use crate::sealed::{self, Protection, Unlock};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Carrier {
    PngLsb,
    Wav,
    Text,
    Polyglot,
    Avi,
}

/// كشف الوسيط بالترتيب: Polyglot ← PNG ← WAV ← نص بمحارف خفية.
pub fn detect(bytes: &[u8]) -> Result<Carrier> {
    if polyglot::has_trailer(bytes) {
        return Ok(Carrier::Polyglot);
    }
    if png::is_png(bytes) {
        return Ok(Carrier::PngLsb);
    }
    if wav::is_wav(bytes) {
        return Ok(Carrier::Wav);
    }
    if avi::is_avi(bytes) {
        return Ok(Carrier::Avi);
    }
    if let Ok(s) = std::str::from_utf8(bytes)
        && text::has_marker(s)
    {
        return Ok(Carrier::Text);
    }
    Err(HarisError::InvalidInput(
        "نوع الملف غير مدعوم أو لا يحوي بيانات مخفية".to_string(),
    ))
}

/// ناتج التضمين مع مقاييس الجودة.
pub struct Embedded {
    pub bytes: Vec<u8>,
    pub metrics: Metrics,
}

/// الختم ثم التضمين ثم القياس؛ لا مسار للإخفاء بلا ختم (FR-13).
pub fn embed(
    carrier_bytes: &[u8],
    kind: Carrier,
    payload: &Payload,
    protection: &Protection,
) -> Result<Embedded> {
    let frame = Frame::seal(payload, protection)?;
    let original = frame.bytes();
    match kind {
        Carrier::PngLsb => {
            let bytes = png::embed(carrier_bytes, &frame)?;
            let ber = metrics::ber(original, &png::extract(&bytes)?);
            let metrics =
                metrics::image_metrics(&png::decode(carrier_bytes)?, &png::decode(&bytes)?, ber)?;
            Ok(Embedded { bytes, metrics })
        }
        Carrier::Wav => {
            let bytes = wav::embed(carrier_bytes, &frame)?;
            let ber = metrics::ber(original, &wav::extract(&bytes)?);
            let (_, before) = wav::decode(carrier_bytes)?;
            let (_, after) = wav::decode(&bytes)?;
            let metrics = metrics::audio_metrics(&before, &after, ber)?;
            Ok(Embedded { bytes, metrics })
        }
        Carrier::Avi => {
            let bytes = avi::embed(carrier_bytes, &frame)?;
            let ber = metrics::ber(original, &avi::extract(&bytes)?);
            let metrics = metrics::video_metrics(
                &avi::frame_bytes(carrier_bytes)?,
                &avi::frame_bytes(&bytes)?,
                avi::mean_ssim(carrier_bytes, &bytes)?,
                ber,
            )?;
            Ok(Embedded { bytes, metrics })
        }
        Carrier::Text => {
            let cover = std::str::from_utf8(carrier_bytes)
                .map_err(|_| HarisError::InvalidInput("نص الغطاء غير صالح".to_string()))?;
            let out = text::embed(cover, &frame)?;
            let ber = metrics::ber(original, &text::extract(&out)?);
            Ok(Embedded {
                bytes: out.into_bytes(),
                metrics: non_media_metrics(ber),
            })
        }
        Carrier::Polyglot => {
            let bytes = polyglot::embed(carrier_bytes, &frame)?;
            let ber = metrics::ber(frame.blob(), polyglot::extract(&bytes)?);
            Ok(Embedded {
                bytes,
                metrics: non_media_metrics(ber),
            })
        }
    }
}

fn non_media_metrics(ber: f64) -> Metrics {
    Metrics {
        mse: None,
        psnr: None,
        ssim: None,
        ber,
    }
}

/// السعة بالبايت لحمولة الوسيط؛ Polyglot بلا حد من الوسيط نفسه.
pub fn capacity(bytes: &[u8], kind: Carrier) -> Result<Option<usize>> {
    match kind {
        Carrier::PngLsb => png::capacity_png(bytes).map(Some),
        Carrier::Wav => wav::capacity_wav(bytes).map(Some),
        Carrier::Avi => avi::capacity_avi(bytes).map(Some),
        Carrier::Text | Carrier::Polyglot => Ok(None),
    }
}

/// كشف الوسيط واستخراج الحمولة وفتحها.
pub fn extract(bytes: &[u8], unlock: &Unlock) -> Result<Payload> {
    open_blob(&extract_blob(bytes)?, unlock)
}

/// الكتلة المختومة من أي وسيط، بلا فتحها.
fn extract_blob(bytes: &[u8]) -> Result<Vec<u8>> {
    let frame = match detect(bytes)? {
        Carrier::Polyglot => return Ok(polyglot::extract(bytes)?.to_vec()),
        Carrier::PngLsb => png::extract(bytes)?,
        Carrier::Wav => wav::extract(bytes)?,
        Carrier::Avi => avi::extract(bytes)?,
        Carrier::Text => {
            let s = std::str::from_utf8(bytes).map_err(|_| HarisError::InvalidFormat)?;
            text::extract(s)?
        }
    };
    Ok(frame[4..].to_vec())
}

/// بصمة مستلم البيانات المخفية إن كانت بوضع المفتاح، دون أي فك.
pub fn peek_recipient(bytes: &[u8]) -> Result<Option<[u8; 32]>> {
    Ok(sealed::peek_recipient(&extract_blob(bytes)?))
}

#[cfg(test)]
mod tests {
    use super::super::png::test_images::{rgb, rgba};
    use super::super::test_support::{pw, unlock, wrong};
    use super::super::wav::test_audio;
    use super::*;
    use crate::crypto::sha256_hex;
    use crate::keys::test_key;

    fn carriers() -> Vec<(Carrier, Vec<u8>)> {
        vec![
            (Carrier::PngLsb, rgb(128, 128)),
            (Carrier::PngLsb, rgba(128, 128)),
            (Carrier::Wav, test_audio::sample(100_000)),
            (
                Carrier::Avi,
                avi::test_video::sample(b"00db", 16, 64, 64, 24),
            ),
            (Carrier::Text, "غطاء بريء".as_bytes().to_vec()),
            (Carrier::Polyglot, rgb(32, 32)),
        ]
    }

    #[test]
    fn roundtrip_every_carrier_matches_sha256_with_zero_ber() {
        let data: Vec<u8> = (0..500).map(|i| (i % 256) as u8).collect();
        let payload = Payload::file("ملف.bin", data.clone());
        for (kind, carrier) in carriers() {
            let out = embed(&carrier, kind, &payload, &pw()).unwrap();
            assert_eq!(out.metrics.ber, 0.0, "{kind:?}");
            assert_eq!(detect(&out.bytes).unwrap(), kind);
            let got = extract(&out.bytes, &unlock()).unwrap();
            assert_eq!(sha256_hex(&got.data), sha256_hex(&data), "{kind:?}");
            assert_eq!(got.name, "ملف.bin");
        }
    }

    #[test]
    fn compressed_payload_roundtrip_on_every_carrier() {
        let data = vec![7u8; 3000];
        let payload = Payload::file("ملف.bin", data.clone()).compress();
        for (kind, carrier) in carriers() {
            let out = embed(&carrier, kind, &payload, &pw()).unwrap();
            let got = extract(&out.bytes, &unlock()).unwrap();
            assert_eq!(got.data, data, "{kind:?}");
            assert_eq!(got.name, "ملف.bin");
        }
    }

    #[test]
    fn metrics_follow_table_2_2() {
        let payload = Payload::text("سر");
        for (kind, carrier) in carriers() {
            let m = embed(&carrier, kind, &payload, &pw()).unwrap().metrics;
            match kind {
                Carrier::PngLsb => {
                    assert!(m.mse.is_some() && m.psnr.is_some() && m.ssim.is_some());
                }
                Carrier::Wav => {
                    assert!(m.mse.is_some() && m.psnr.is_some() && m.ssim.is_none());
                }
                Carrier::Avi => {
                    assert!(m.mse.is_some() && m.psnr.is_some() && m.ssim.is_some());
                }
                Carrier::Text | Carrier::Polyglot => {
                    assert!(m.mse.is_none() && m.psnr.is_none() && m.ssim.is_none());
                }
            }
        }
    }

    #[test]
    fn wrong_password_on_every_carrier_explains_recompression() {
        let payload = Payload::text("سر");
        for (kind, carrier) in carriers() {
            let out = embed(&carrier, kind, &payload, &pw()).unwrap();
            let err = extract(&out.bytes, &wrong()).unwrap_err();
            assert!(err.to_string().contains("ضغط"), "{kind:?}");
        }
    }

    #[test]
    fn recipient_protection_roundtrip() {
        let protection = Protection::Recipient(test_key(0).to_public_key());
        let out = embed(
            &rgb(128, 128),
            Carrier::PngLsb,
            &Payload::text("سر"),
            &protection,
        )
        .unwrap();
        let got = extract(&out.bytes, &Unlock::Key(test_key(0))).unwrap();
        assert_eq!(got.data, "سر".as_bytes());
        assert_eq!(
            extract(&out.bytes, &Unlock::Key(test_key(1))),
            Err(HarisError::NotForYou)
        );
    }

    #[test]
    fn peek_recipient_on_every_carrier() {
        let public = test_key(0).to_public_key();
        let fp = crate::keys::fingerprint(&public).unwrap();
        let protection = Protection::Recipient(public);
        let payload = Payload::text("سر");
        for (kind, carrier) in carriers() {
            let out = embed(&carrier, kind, &payload, &protection).unwrap();
            assert_eq!(peek_recipient(&out.bytes).unwrap(), Some(fp), "{kind:?}");
            let locked = embed(&carrier, kind, &payload, &pw()).unwrap();
            assert_eq!(peek_recipient(&locked.bytes).unwrap(), None, "{kind:?}");
        }
        assert!(peek_recipient(&rgb(32, 32)).is_err(), "وسيط نظيف");
    }

    #[test]
    fn capacity_exceeded_on_small_carriers() {
        let big = Payload::file("x", vec![0u8; 100_000]);
        for (kind, carrier) in [
            (Carrier::PngLsb, rgb(32, 32)),
            (Carrier::Wav, test_audio::sample(1000)),
        ] {
            assert!(matches!(
                embed(&carrier, kind, &big, &pw()),
                Err(HarisError::CapacityExceeded { .. })
            ));
        }
    }

    #[test]
    fn clean_carriers_have_no_data() {
        assert!(extract(&rgb(32, 32), &unlock()).is_err());
        assert!(extract(&test_audio::sample(5000), &unlock()).is_err());
        assert!(extract("نص عادي".as_bytes(), &unlock()).is_err());
        assert!(extract(b"random bytes", &unlock()).is_err());
    }

    #[test]
    fn detect_order() {
        assert_eq!(detect(&rgb(8, 8)).unwrap(), Carrier::PngLsb);
        assert_eq!(detect(&test_audio::sample(10)).unwrap(), Carrier::Wav);
        assert!(detect(b"plain").is_err());
    }
}
