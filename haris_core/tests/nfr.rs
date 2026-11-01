//! اختبار النواة مقابل المتطلبات غير الوظيفية (NFR-01..03, 05, 07).
//! القياسات تُطبع دائمًا، وحدودها تُفرض في `--release` فقط:
//!     cargo test --release --test nfr -- --nocapture

use std::collections::HashSet;
use std::fs;
use std::time::Instant;

use haris_core::crypto::{
    PBKDF2_ITERATIONS, derive_key, gcm_decrypt, gcm_encrypt, random_bytes, sha256_hex,
};
use haris_core::keys::generate;
use haris_core::sealed::{Protection, Unlock};
use haris_core::stego::Payload;
use haris_core::stego::detect::{Carrier, embed, extract};
use haris_core::{container, envelope};

/// NFR-01: متجهات معروفة للخوارزميات المعتمدة.
#[test]
fn nfr01_known_vectors() {
    let ct =
        hex::decode("cea7403d4d606b6e074ec5d3baf39d18d0d1c8a799996bf0265b98b5d48ab919").unwrap();
    assert_eq!(
        gcm_decrypt(&[0u8; 32], &[0u8; 12], b"", &ct).unwrap(),
        vec![0u8; 16]
    );
    // محسوب بمكتبة مستقلة (Python hashlib).
    let key = derive_key("password", b"0123456789abcdef", 1000);
    assert_eq!(
        hex::encode(key.as_ref()),
        "8514638175a45bc45eb1f22f04ff7d27f4f8be480498c455ff4b494ce8d1e7d2"
    );
    assert_eq!(
        sha256_hex(b"abc"),
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
}

/// NFR-02: لا تكرار في nonce عبر العمليات.
#[test]
fn nfr02_no_repeated_nonce() {
    let key = random_bytes::<32>();
    let mut seen = HashSet::new();
    for _ in 0..10_000 {
        let (nonce, _) = gcm_encrypt(&key, b"", b"x").unwrap();
        assert!(seen.insert(nonce), "تكرر nonce");
    }
}

/// NFR-03: تعديل كل بايت في ظرف صغير ← رفض 100%.
#[test]
fn nfr03_every_byte_of_envelope() {
    use base64::Engine;
    use base64::engine::general_purpose::STANDARD;

    let sender = generate(2048).unwrap();
    let recipient = generate(2048).unwrap();
    let armored = envelope::seal("سر", &sender, &[recipient.to_public_key()]).unwrap();
    let binary = STANDARD
        .decode(armored.strip_prefix(envelope::PREFIX).unwrap())
        .unwrap();
    for i in 0..binary.len() {
        let mut bad = binary.clone();
        bad[i] ^= 0x80;
        let text = format!("{}{}", envelope::PREFIX, STANDARD.encode(&bad));
        assert!(
            envelope::open(&text, &sender.to_public_key(), &recipient).is_err(),
            "لم يُرفض تعديل البايت {i}"
        );
    }
}

/// NFR-03: تعديل كل بايت في حاوية صغيرة ← رفض 100% ولا يُكتب شيء.
#[test]
fn nfr03_every_byte_of_container() {
    let root = std::env::temp_dir().join(format!("alh_nfr_{}", hex::encode(random_bytes::<8>())));
    fs::create_dir_all(&root).unwrap();
    let file = root.join("a.txt");
    fs::write(&file, "x").unwrap();
    let blob = container::create(&[file], &Protection::Password("pw".to_string())).unwrap();
    let target = root.join("out");
    let unlock = Unlock::Password("pw".to_string());
    for i in 0..blob.len() {
        let mut bad = blob.clone();
        bad[i] ^= 0x01;
        assert!(
            container::open_and_extract(&bad, &unlock, &target).is_err(),
            "لم يُرفض تعديل البايت {i}"
        );
        assert!(!target.exists());
    }
    assert_eq!(
        container::open_and_extract(&blob, &unlock, &target).unwrap(),
        vec!["a.txt".to_string()]
    );
    fs::remove_dir_all(&root).unwrap();
}

/// NFR-03: الأمر نفسه لصيغة الحاوية بالمقاطع، عبر الملفات.
#[test]
fn nfr03_every_byte_of_stream_container() {
    let root = std::env::temp_dir().join(format!("alh_nfr_{}", hex::encode(random_bytes::<8>())));
    fs::create_dir_all(&root).unwrap();
    let file = root.join("a.txt");
    fs::write(&file, "x").unwrap();
    let path = root.join("c.alh");
    let protection = Protection::Password("pw".to_string());
    container::create_file(&[file], &protection, &path, &|_, _| {}).unwrap();
    let blob = fs::read(&path).unwrap();
    let target = root.join("out");
    let unlock = Unlock::Password("pw".to_string());
    for i in 0..blob.len() {
        let mut bad = blob.clone();
        bad[i] ^= 0x01;
        fs::write(&path, &bad).unwrap();
        assert!(
            container::open_file(&path, &unlock, &target, &|_, _| {}).is_err(),
            "لم يُرفض تعديل البايت {i}"
        );
        assert!(!target.exists());
    }
    fs::write(&path, &blob).unwrap();
    assert_eq!(
        container::open_file(&path, &unlock, &target, &|_, _| {}).unwrap(),
        vec!["a.txt".to_string()]
    );
    fs::remove_dir_all(&root).unwrap();
}

/// NFR-05: زمن اشتقاق المفتاح وسرعة AES-GCM.
#[test]
fn nfr05_performance() {
    let start = Instant::now();
    let key = derive_key("كلمة مرور للقياس", &random_bytes::<16>(), PBKDF2_ITERATIONS);
    let pbkdf2 = start.elapsed().as_secs_f64();
    println!("PBKDF2 ({PBKDF2_ITERATIONS}): {pbkdf2:.3} s");

    let data = vec![0x5Au8; 100 * 1024 * 1024];
    let start = Instant::now();
    let (nonce, ct) = gcm_encrypt(&key, b"", &data).unwrap();
    let encrypt = 100.0 / start.elapsed().as_secs_f64();
    let start = Instant::now();
    let plain = gcm_decrypt(&key, &nonce, b"", &ct).unwrap();
    let decrypt = 100.0 / start.elapsed().as_secs_f64();
    assert_eq!(plain.len(), data.len());
    println!("AES-256-GCM: تشفير {encrypt:.0} MB/s، فك {decrypt:.0} MB/s");

    #[cfg(not(debug_assertions))]
    {
        assert!(
            encrypt > 50.0 && decrypt > 50.0,
            "سرعة AES-GCM أقل من 50 MB/s"
        );
        // الحد الأعلى يحمي تجربة المستخدم. الأدنى معياره جهاز مرجعي، فالمعالجات
        // الأسرع تنهي 100,000 تكرار بأقل منه دون أن يقل عدد التكرارات المطلوب.
        assert!(pbkdf2 < 0.8, "PBKDF2 أبطأ من 0.8 ثانية: {pbkdf2:.3}");
    }
}

fn wav(samples: u32) -> Vec<u8> {
    let data = samples * 2;
    let mut out = Vec::new();
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&(36 + data).to_le_bytes());
    out.extend_from_slice(b"WAVEfmt ");
    out.extend_from_slice(&16u32.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&8000u32.to_le_bytes());
    out.extend_from_slice(&16000u32.to_le_bytes());
    out.extend_from_slice(&2u16.to_le_bytes());
    out.extend_from_slice(&16u16.to_le_bytes());
    out.extend_from_slice(b"data");
    out.extend_from_slice(&data.to_le_bytes());
    out.resize(out.len() + data as usize, 0);
    out
}

/// NFR-07: BER = 0 ومطابقة SHA-256 بعد الاستخراج.
#[test]
fn nfr07_zero_bit_errors() {
    let data: Vec<u8> = (0..4096u32).map(|i| (i % 251) as u8).collect();
    let payload = Payload::file("ملف.bin", data.clone());
    let protection = Protection::Password("pw".to_string());
    let unlock = Unlock::Password("pw".to_string());
    let carrier = wav(100_000);
    let out = embed(&carrier, Carrier::Wav, &payload, &protection).unwrap();
    assert_eq!(out.metrics.ber, 0.0);
    let got = extract(&out.bytes, &unlock).unwrap();
    assert_eq!(sha256_hex(&got.data), sha256_hex(&data));

    let text = Payload::text("نص سري");
    let out = embed("غطاء".as_bytes(), Carrier::Text, &text, &protection).unwrap();
    assert_eq!(out.metrics.ber, 0.0);
    assert_eq!(extract(&out.bytes, &unlock).unwrap(), text);
}
