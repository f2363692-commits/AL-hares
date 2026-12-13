//! التحقق من ملفات مجلد "البينات للتجربه" وتوافقها الكامل مع خوارزميات الحارس.

use std::fs;
use std::path::Path;

use haris_core::sealed::{Protection, Unlock};
use haris_core::stego::detect::{Carrier, detect, embed, extract};
use haris_core::stego::{Payload, avi, png, wav};

#[test]
fn test_all_generated_media_files_are_valid_and_functional() {
    let base = Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .expect("مجلد المشروع الأب")
        .join("البينات للتجربه");
    assert!(base.exists(), "مجلد البينات للتجربه غير موجود");

    // 1. اختبار الصور PNG
    let img_dir = base.join("01_الصور_PNG");
    let img_entries = fs::read_dir(&img_dir).expect("قراءة مجلد الصور");
    let mut img_count = 0;
    for entry in img_entries {
        let path = entry.unwrap().path();
        if path.extension().and_then(|s| s.to_str()) == Some("png") {
            img_count += 1;
            let bytes = fs::read(&path).expect("قراءة صورة PNG");
            let carrier = detect(&bytes).expect("كشف نوع PNG");
            assert_eq!(carrier, Carrier::PngLsb, "يجب أن تكون صورة PNG LSB");

            let cap = png::capacity_png(&bytes).expect("حساب سعة PNG");
            assert!(cap > 500, "السعة يجب أن تكفي لإخفاء بيانات");

            // تجربة إخفاء واستخراج سريعة
            let payload = Payload::text("اختبار أمني للحارس - Al-Haris Verification");
            let prot = Protection::Password("SecretPassword123!".to_string());
            let embedded = embed(&bytes, carrier, &payload, &prot).expect("تضمين داخل PNG");

            let unlock = Unlock::Password("SecretPassword123!".to_string());
            let extracted = extract(&embedded.bytes, &unlock).expect("استخراج من PNG");
            assert_eq!(
                extracted.data,
                "اختبار أمني للحارس - Al-Haris Verification".as_bytes()
            );

            // التحقق من المقاييس
            assert!(embedded.metrics.mse.is_some());
            assert!(embedded.metrics.psnr.is_some());
            assert!(embedded.metrics.ssim.is_some());
            assert_eq!(embedded.metrics.ber, 0.0);
            println!(
                "✓ تم التحقق بنجاح من الصورة: {:?} (سعة: {} بايت، PSNR: {:.2} dB، SSIM: {:.4})",
                path.file_name().unwrap(),
                cap,
                embedded.metrics.psnr.unwrap(),
                embedded.metrics.ssim.unwrap()
            );
        }
    }
    assert_eq!(img_count, 5, "يجب أن يكون هناك 5 صور PNG");

    // 2. اختبار الصوت WAV
    let audio_dir = base.join("02_الصوت_WAV");
    let audio_entries = fs::read_dir(&audio_dir).expect("قراءة مجلد الصوت");
    let mut audio_count = 0;
    for entry in audio_entries {
        let path = entry.unwrap().path();
        if path.extension().and_then(|s| s.to_str()) == Some("wav") {
            audio_count += 1;
            let bytes = fs::read(&path).expect("قراءة ملف WAV");
            let carrier = detect(&bytes).expect("كشف نوع WAV");
            assert_eq!(carrier, Carrier::Wav, "يجب أن يكون ملف WAV");

            let cap = wav::capacity_wav(&bytes).expect("حساب سعة WAV");
            assert!(cap > 500, "السعة يجب أن تكفي لإخفاء بيانات");

            // تجربة إخفاء واستخراج سريعة
            let payload = Payload::text("اختبار صوتي للحارس - Audio Verification");
            let prot = Protection::Password("AudioPass456!".to_string());
            let embedded = embed(&bytes, carrier, &payload, &prot).expect("تضمين داخل WAV");

            let unlock = Unlock::Password("AudioPass456!".to_string());
            let extracted = extract(&embedded.bytes, &unlock).expect("استخراج من WAV");
            assert_eq!(
                extracted.data,
                "اختبار صوتي للحارس - Audio Verification".as_bytes()
            );
            assert_eq!(embedded.metrics.ber, 0.0);
            println!(
                "✓ تم التحقق بنجاح من ملف الصوت: {:?} (سعة: {} بايت، PSNR: {:.2} dB)",
                path.file_name().unwrap(),
                cap,
                embedded.metrics.psnr.unwrap()
            );
        }
    }
    assert_eq!(audio_count, 5, "يجب أن يكون هناك 5 ملفات WAV");

    // 3. اختبار الفيديو AVI
    let video_dir = base.join("03_الفيديو_AVI");
    let video_entries = fs::read_dir(&video_dir).expect("قراءة مجلد الفيديو");
    let mut video_count = 0;
    for entry in video_entries {
        let path = entry.unwrap().path();
        if path.extension().and_then(|s| s.to_str()) == Some("avi") {
            video_count += 1;
            let bytes = fs::read(&path).expect("قراءة ملف AVI");
            let carrier = detect(&bytes).expect("كشف نوع AVI");
            assert_eq!(carrier, Carrier::Avi, "يجب أن يكون ملف AVI");

            let cap = avi::capacity_avi(&bytes).expect("حساب سعة AVI");
            assert!(cap > 1000, "السعة يجب أن تكفي لإخفاء بيانات");

            // تجربة إخفاء واستخراج على أول ملفين لتسريع وقت الاختبار
            if video_count <= 2 {
                let payload = Payload::text("فيديو أمني مشفر - Video Verification");
                let prot = Protection::Password("VideoPass789!".to_string());
                let embedded = embed(&bytes, carrier, &payload, &prot).expect("تضمين داخل AVI");

                let unlock = Unlock::Password("VideoPass789!".to_string());
                let extracted = extract(&embedded.bytes, &unlock).expect("استخراج من AVI");
                assert_eq!(
                    extracted.data,
                    "فيديو أمني مشفر - Video Verification".as_bytes()
                );
                assert_eq!(embedded.metrics.ber, 0.0);
                assert!(embedded.metrics.ssim.is_some());
                println!(
                    "✓ تم التحقق بنجاح من الفيديو: {:?} (سعة: {} بايت، SSIM: {:.4})",
                    path.file_name().unwrap(),
                    cap,
                    embedded.metrics.ssim.unwrap()
                );
            } else {
                println!(
                    "✓ تم التحقق بنجاح من هيكل وسعة الفيديو: {:?} (سعة: {} بايت)",
                    path.file_name().unwrap(),
                    cap
                );
            }
        }
    }
    assert_eq!(video_count, 5, "يجب أن يكون هناك 5 ملفات AVI");

    // 4. اختبار النصوص TXT
    let text_dir = base.join("04_النصوص_TXT");
    let text_entries = fs::read_dir(&text_dir).expect("قراءة مجلد النصوص");
    let mut text_count = 0;
    for entry in text_entries {
        let path = entry.unwrap().path();
        if path.extension().and_then(|s| s.to_str()) == Some("txt") {
            text_count += 1;
            let text_content = fs::read_to_string(&path).expect("قراءة ملف TXT");
            assert!(!text_content.is_empty(), "النص لا يجب أن يكون فارغاً");

            let payload = Payload::text("سر تجريبي مخفي في النص");
            let prot = Protection::Password("TextPassword!".to_string());
            let embedded = embed(text_content.as_bytes(), Carrier::Text, &payload, &prot)
                .expect("تضمين في النص");

            let carrier = detect(&embedded.bytes).expect("كشف نوع النص المخفي");
            assert_eq!(carrier, Carrier::Text);

            let extracted = extract(
                &embedded.bytes,
                &Unlock::Password("TextPassword!".to_string()),
            )
            .expect("استخراج من النص");
            assert_eq!(extracted.data, "سر تجريبي مخفي في النص".as_bytes());
            println!(
                "✓ تم التحقق بنجاح من النص: {:?} (حجم: {} بايت)",
                path.file_name().unwrap(),
                text_content.len()
            );
        }
    }
    assert_eq!(text_count, 5, "يجب أن يكون هناك 5 ملفات TXT");
}
