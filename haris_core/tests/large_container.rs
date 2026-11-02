//! الحاويات الكبيرة. الاختبار الحقيقي بحجم 5 جيجا يأخذ دقائق ويحتاج 15 جيجا من القرص:
//!     cargo test --release --test large_container -- --ignored --nocapture

use std::fs::{self, File, OpenOptions};
use std::io::{BufWriter, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::time::Instant;

use haris_core::container::{self, MAX_CONTAINER_BYTES};
use haris_core::crypto::random_bytes;
use haris_core::error::HarisError;
use haris_core::sealed::{Protection, Unlock};
use sha2::{Digest, Sha256};

const CHUNK_ON_DISK: u64 = 1024 * 1024 + 16;
/// ترويسة وضع كلمة المرور: 4+1+1+4+16+7+4.
const PASSWORD_HEADER: u64 = 37;

/// مجلد تجربة على قرص المشروع، يُحذف حتى عند فشل الاختبار.
struct Workspace(PathBuf);

impl Workspace {
    fn new() -> Self {
        let name = format!("alh_large_{}", hex::encode(random_bytes::<8>()));
        let path = Path::new(env!("CARGO_TARGET_TMPDIR")).join(name);
        fs::create_dir_all(&path).unwrap();
        Workspace(path)
    }
}

impl Drop for Workspace {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

/// يتجاوز الحد بملف لا تُقرأ بياناته، فيُرفض قبل أي معالجة.
#[test]
fn over_the_limit_is_rejected_before_reading() {
    let work = Workspace::new();
    let source = work.0.join("big.bin");
    File::create(&source)
        .unwrap()
        .set_len(MAX_CONTAINER_BYTES + 1)
        .unwrap();
    let out = work.0.join("c.alh");
    let protection = Protection::Password("pw".to_string());
    assert!(matches!(
        container::create_file(&[source], &protection, &out, &|_, _| {}),
        Err(HarisError::InvalidInput(_))
    ));
    assert!(!out.exists());
    assert_eq!(fs::read_dir(&work.0).unwrap().count(), 1);
}

/// يكتب ملفًا عشوائيًا غير قابل للضغط ويعيد بصمته.
fn write_source(path: &Path, size: u64) -> String {
    let mut writer = BufWriter::new(File::create(path).unwrap());
    let mut hasher = Sha256::new();
    let mut state = u64::from_be_bytes(random_bytes::<8>()) | 1;
    let mut buffer = vec![0u8; 1024 * 1024];
    let mut left = size;
    while left > 0 {
        for word in buffer.chunks_exact_mut(8) {
            state ^= state << 13;
            state ^= state >> 7;
            state ^= state << 17;
            word.copy_from_slice(&state.to_be_bytes());
        }
        let n = left.min(buffer.len() as u64) as usize;
        writer.write_all(&buffer[..n]).unwrap();
        hasher.update(&buffer[..n]);
        left -= n as u64;
    }
    writer.flush().unwrap();
    hex::encode(hasher.finalize())
}

fn flip_byte(path: &Path, offset: u64) {
    let mut file = OpenOptions::new()
        .read(true)
        .write(true)
        .open(path)
        .unwrap();
    file.seek(SeekFrom::Start(offset)).unwrap();
    let mut byte = [0u8];
    std::io::Read::read_exact(&mut file, &mut byte).unwrap();
    file.seek(SeekFrom::Start(offset)).unwrap();
    file.write_all(&[byte[0] ^ 1]).unwrap();
}

#[test]
#[ignore = "يكتب 5 جيجابايت ويأخذ دقائق"]
fn five_gib_roundtrip_and_tampering() {
    let work = Workspace::new();
    let source = work.0.join("big.bin");
    let source_sha = write_source(&source, MAX_CONTAINER_BYTES);
    let out = work.0.join("c.alh");
    let protection = Protection::Password("كلمة مرور الاختبار".to_string());
    let unlock = Unlock::Password("كلمة مرور الاختبار".to_string());

    let start = Instant::now();
    container::create_file(std::slice::from_ref(&source), &protection, &out, &|_, _| {}).unwrap();
    println!(
        "create: {:.0} s, container {} bytes",
        start.elapsed().as_secs_f64(),
        fs::metadata(&out).unwrap().len()
    );

    let target = work.0.join("restored");
    let start = Instant::now();
    let files = container::open_file(&out, &unlock, &target, &|_, _| {}).unwrap();
    println!("open: {:.0} s", start.elapsed().as_secs_f64());
    assert_eq!(files, vec!["big.bin".to_string()]);
    assert_eq!(
        container::file_sha256(&target.join("big.bin")).unwrap(),
        source_sha
    );
    fs::remove_dir_all(&target).unwrap();
    fs::remove_file(&source).unwrap();

    // تعديل بايت واحد في منتصف الحاوية.
    let size = fs::metadata(&out).unwrap().len();
    flip_byte(&out, size / 2);
    assert_eq!(
        container::open_file(&out, &unlock, &target, &|_, _| {}),
        Err(HarisError::Integrity)
    );
    assert!(!target.exists());
    flip_byte(&out, size / 2);

    // قطع المقطع الأخير كاملًا: ينتهي الملف عند حد مقطع سليم.
    let last = match (size - PASSWORD_HEADER) % CHUNK_ON_DISK {
        0 => CHUNK_ON_DISK,
        partial => partial,
    };
    OpenOptions::new()
        .write(true)
        .open(&out)
        .unwrap()
        .set_len(size - last)
        .unwrap();
    assert_eq!(
        container::open_file(&out, &unlock, &target, &|_, _| {}),
        Err(HarisError::Integrity)
    );
    assert!(!target.exists());
    println!("tampering rejected, nothing written");
}
