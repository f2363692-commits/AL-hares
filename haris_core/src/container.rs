//! Container: الحاويات *.alh للملفات والمجلدات (FR-21..24).

use std::fs;
use std::io::{Cursor, Read};
use std::path::{Component, Path, PathBuf};

use flate2::Compression;
use flate2::read::GzDecoder;
use flate2::write::GzEncoder;
use tar::{Archive, Builder, EntryType};

use crate::crypto::random_bytes;
use crate::error::{HarisError, Result};
use crate::sealed::{self, MAGIC_CONTAINER, Protection, Unlock};

fn io_err(e: std::io::Error) -> HarisError {
    HarisError::Io(e.to_string())
}

/// tar.gz في الذاكرة: المجلد بشجرته كاملة باسمه، والملف باسمه (FR-21).
pub fn pack(sources: &[PathBuf]) -> Result<Vec<u8>> {
    if sources.is_empty() {
        return Err(HarisError::InvalidInput("لم تُحدَّد ملفات".to_string()));
    }
    let gz = GzEncoder::new(Vec::new(), Compression::default());
    let mut builder = Builder::new(gz);
    for source in sources {
        let name = source
            .file_name()
            .ok_or_else(|| HarisError::InvalidInput("مسار غير صالح".to_string()))?;
        if source.is_dir() {
            builder.append_dir_all(name, source).map_err(io_err)?;
        } else {
            builder
                .append_path_with_name(source, name)
                .map_err(io_err)?;
        }
    }
    let gz = builder.into_inner().map_err(io_err)?;
    gz.finish().map_err(io_err)
}

/// إنشاء حاوية: الضغط ثم الختم.
pub fn create(sources: &[PathBuf], protection: &Protection) -> Result<Vec<u8>> {
    sealed::seal(MAGIC_CONTAINER, &pack(sources)?, protection)
}

fn archive(tar_gz: &[u8]) -> Archive<GzDecoder<Cursor<&[u8]>>> {
    Archive::new(GzDecoder::new(Cursor::new(tar_gz)))
}

fn bad_path(name: &str) -> HarisError {
    HarisError::UnsafePath(name.to_string())
}

/// مسار المدخل يجب أن يبقى داخل مجلد الهدف على أي منصة (Anti Zip-Slip — FR-24).
fn check_entry_path(path: &Path) -> Result<()> {
    let name = path.to_string_lossy();
    // الشرطة المائلة العكسية واسم القرص خطران على Windows ولو صدرا من منصة أخرى.
    let bytes = name.as_bytes();
    if name.contains('\\') || (bytes.len() >= 2 && bytes[1] == b':') {
        return Err(bad_path(&name));
    }
    for part in path.components() {
        match part {
            Component::Normal(_) | Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(bad_path(&name));
            }
        }
    }
    Ok(())
}

/// مرور تحقق كامل قبل كتابة أي ملف: المسارات وأنواع المدخلات.
fn validate(tar_gz: &[u8]) -> Result<()> {
    let mut reader = archive(tar_gz);
    let entries = reader.entries().map_err(|_| HarisError::InvalidFormat)?;
    for entry in entries {
        let mut entry = entry.map_err(|_| HarisError::InvalidFormat)?;
        let path = entry
            .path()
            .map_err(|_| HarisError::InvalidFormat)?
            .into_owned();
        check_entry_path(&path)?;
        match entry.header().entry_type() {
            EntryType::Regular | EntryType::Directory => {}
            // الروابط الرمزية والصلبة وغيرها مرفوضة.
            _ => return Err(bad_path(&path.to_string_lossy())),
        }
        // قراءة المحتوى تتحقق من سلامة الأرشيف كله قبل الفك.
        std::io::copy(&mut entry.by_ref(), &mut std::io::sink())
            .map_err(|_| HarisError::InvalidFormat)?;
    }
    Ok(())
}

/// فك المدخلات في المجلد المؤقت ثم نقل العناصر العليا إلى الهدف (NFR-10).
fn extract_via_temp(tar_gz: &[u8], target: &Path, temp: &Path) -> Result<Vec<String>> {
    fs::create_dir_all(temp).map_err(io_err)?;
    let mut files = Vec::new();
    let mut reader = archive(tar_gz);
    for entry in reader.entries().map_err(|_| HarisError::InvalidFormat)? {
        let mut entry = entry.map_err(|_| HarisError::InvalidFormat)?;
        let path = entry
            .path()
            .map_err(|_| HarisError::InvalidFormat)?
            .into_owned();
        let written = entry.unpack_in(temp).map_err(io_err)?;
        if !written {
            return Err(bad_path(&path.to_string_lossy()));
        }
        if entry.header().entry_type() == EntryType::Regular {
            files.push(path.to_string_lossy().replace('\\', "/"));
        }
    }
    let mut top: Vec<PathBuf> = Vec::new();
    for item in fs::read_dir(temp).map_err(io_err)? {
        top.push(item.map_err(io_err)?.path());
    }
    // التحقق أولًا حتى لا يبقى نقل جزئي عند تعارض الأسماء.
    for item in &top {
        if let Some(name) = item.file_name()
            && target.join(name).exists()
        {
            return Err(HarisError::Io(format!(
                "الاسم موجود مسبقًا في مجلد الهدف: {}",
                name.to_string_lossy()
            )));
        }
    }
    for item in &top {
        if let Some(name) = item.file_name() {
            fs::rename(item, target.join(name)).map_err(io_err)?;
        }
    }
    Ok(files)
}

/// التحقق من أن الحاوية تُفتح سليمة دون كتابة أي ملف (FR-25).
pub fn verify(blob: &[u8], unlock: &Unlock) -> Result<()> {
    validate(&sealed::open(MAGIC_CONTAINER, blob, unlock)?)
}

/// فتح الحاوية: GCM كامل ← مرور تحقق ← فك آمن (FR-23, FR-24).
pub fn open_and_extract(blob: &[u8], unlock: &Unlock, target_dir: &Path) -> Result<Vec<String>> {
    extract_tar_gz(&sealed::open(MAGIC_CONTAINER, blob, unlock)?, target_dir)
}

/// فك tar.gz بأمان: مرور تحقق كامل ← فك في مجلد مؤقت ← نقل (FR-24, NFR-10).
/// مشتركة بين الحاويات والمجلدات المخفية.
pub fn extract_tar_gz(tar_gz: &[u8], target_dir: &Path) -> Result<Vec<String>> {
    validate(tar_gz)?;
    fs::create_dir_all(target_dir).map_err(io_err)?;
    let temp = target_dir.join(format!(".alharis_tmp_{}", hex::encode(random_bytes::<8>())));
    let result = extract_via_temp(tar_gz, target_dir, &temp);
    // المجلد المؤقت يُحذف في كل الحالات.
    let _ = fs::remove_dir_all(&temp);
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::crypto::sha256_hex;
    use crate::keys::test_key;
    use tar::Header;

    /// مجلد مؤقت يُحذف عند انتهاء الاختبار.
    struct TempDir(PathBuf);

    impl TempDir {
        fn new() -> Self {
            let path =
                std::env::temp_dir().join(format!("alh_test_{}", hex::encode(random_bytes::<8>())));
            fs::create_dir_all(&path).unwrap();
            TempDir(path)
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn password() -> Protection {
        Protection::Password("pw".to_string())
    }

    fn unlock() -> Unlock<'static> {
        Unlock::Password("pw".to_string())
    }

    fn sample_tree(root: &Path) -> PathBuf {
        let dir = root.join("مجلدي");
        fs::create_dir_all(dir.join("sub/deep")).unwrap();
        fs::write(dir.join("a.txt"), "نص عربي").unwrap();
        fs::write(dir.join("sub/b.bin"), [0u8, 1, 2, 255]).unwrap();
        fs::write(dir.join("sub/deep/c.bin"), vec![7u8; 100_000]).unwrap();
        dir
    }

    #[test]
    fn nested_folder_roundtrip_matches_sha256() {
        let source = TempDir::new();
        let dir = sample_tree(&source.0);
        let single = source.0.join("single.txt");
        fs::write(&single, "file").unwrap();

        let blob = create(&[dir.clone(), single.clone()], &password()).unwrap();
        let target = TempDir::new();
        let files = open_and_extract(&blob, &unlock(), &target.0).unwrap();
        assert_eq!(files.len(), 4);

        let out = target.0.join("مجلدي");
        for rel in ["a.txt", "sub/b.bin", "sub/deep/c.bin"] {
            assert_eq!(
                sha256_hex(&fs::read(out.join(rel)).unwrap()),
                sha256_hex(&fs::read(dir.join(rel)).unwrap()),
            );
        }
        assert_eq!(fs::read(target.0.join("single.txt")).unwrap(), b"file");
        // لا مجلد مؤقت متبقٍ.
        assert_eq!(fs::read_dir(&target.0).unwrap().count(), 2);
    }

    #[test]
    fn recipient_container_roundtrip() {
        let source = TempDir::new();
        let file = source.0.join("x.txt");
        fs::write(&file, "x").unwrap();
        let protection = Protection::Recipient(test_key(0).to_public_key());
        let blob = create(&[file], &protection).unwrap();
        let target = TempDir::new();
        let files = open_and_extract(&blob, &Unlock::Key(test_key(0)), &target.0).unwrap();
        assert_eq!(files, vec!["x.txt".to_string()]);
    }

    /// أرشيف يدوي باسم خام، لأن مكتبة tar ترفض كتابة هذه الأسماء عبر واجهتها.
    fn crafted(name: &str, kind: EntryType, link: Option<&str>) -> Vec<u8> {
        let gz = GzEncoder::new(Vec::new(), Compression::default());
        let mut builder = Builder::new(gz);
        let data = b"evil";
        let mut header = Header::new_gnu();
        header.as_old_mut().name[..name.len()].copy_from_slice(name.as_bytes());
        header.set_size(data.len() as u64);
        header.set_mode(0o644);
        header.set_entry_type(kind);
        if let Some(link) = link {
            header.as_old_mut().linkname[..link.len()].copy_from_slice(link.as_bytes());
        }
        header.set_cksum();
        builder.append(&header, &data[..]).unwrap();
        builder.into_inner().unwrap().finish().unwrap()
    }

    fn assert_unsafe(tar_gz: Vec<u8>) {
        let blob = sealed::seal(MAGIC_CONTAINER, &tar_gz, &password()).unwrap();
        let root = TempDir::new();
        let target = root.0.join("target");
        let result = open_and_extract(&blob, &unlock(), &target);
        assert!(matches!(result, Err(HarisError::UnsafePath(_))));
        // لم يُكتب أي ملف، لا في الهدف ولا خارجه.
        assert!(!target.exists());
        assert_eq!(fs::read_dir(&root.0).unwrap().count(), 0);
    }

    #[test]
    fn parent_traversal_is_rejected() {
        assert_unsafe(crafted("../evil.txt", EntryType::Regular, None));
        assert_unsafe(crafted("a/../../evil.txt", EntryType::Regular, None));
    }

    #[test]
    fn absolute_paths_are_rejected() {
        assert_unsafe(crafted("/tmp/evil.txt", EntryType::Regular, None));
        assert_unsafe(crafted("C:\\evil.txt", EntryType::Regular, None));
        assert_unsafe(crafted("..\\evil.txt", EntryType::Regular, None));
    }

    /// مجلد متداخل يمر عبر الإخفاء بكامله ثم يُستعاد بمطابقة SHA-256 (NFR-07).
    #[test]
    fn hidden_folder_roundtrip_matches_sha256() {
        use crate::stego::detect::{Carrier, embed, extract};
        use crate::stego::{KIND_FOLDER, Payload};

        let source = TempDir::new();
        let dir = sample_tree(&source.0);
        let payload = Payload::folder("مجلدي", pack(std::slice::from_ref(&dir)).unwrap());
        let out = embed("غطاء".as_bytes(), Carrier::Text, &payload, &password()).unwrap();
        let got = extract(&out.bytes, &unlock()).unwrap();
        assert_eq!(got.kind, KIND_FOLDER);
        assert_eq!(got.name, "مجلدي");

        let target = TempDir::new();
        let files = extract_tar_gz(&got.data, &target.0).unwrap();
        assert_eq!(files.len(), 3);
        for rel in ["a.txt", "sub/b.bin", "sub/deep/c.bin"] {
            assert_eq!(
                sha256_hex(&fs::read(target.0.join("مجلدي").join(rel)).unwrap()),
                sha256_hex(&fs::read(dir.join(rel)).unwrap()),
            );
        }
    }

    /// مجلد مخفي يحوي `../` يُرفض بنفس حماية الحاويات ولا يُكتب شيء (FR-24).
    #[test]
    fn hidden_folder_with_traversal_is_rejected() {
        use crate::stego::Payload;
        use crate::stego::detect::{Carrier, embed, extract};

        let evil = crafted("../evil.txt", EntryType::Regular, None);
        let payload = Payload::folder("x", evil);
        let out = embed("غطاء".as_bytes(), Carrier::Text, &payload, &password()).unwrap();
        let got = extract(&out.bytes, &unlock()).unwrap();
        let root = TempDir::new();
        let target = root.0.join("target");
        assert!(matches!(
            extract_tar_gz(&got.data, &target),
            Err(HarisError::UnsafePath(_))
        ));
        assert!(!target.exists());
        assert_eq!(fs::read_dir(&root.0).unwrap().count(), 0);
    }

    #[test]
    fn links_are_rejected() {
        assert_unsafe(crafted("link", EntryType::Symlink, Some("/etc/passwd")));
        assert_unsafe(crafted("hard", EntryType::Link, Some("other")));
    }

    #[test]
    fn verify_checks_without_writing() {
        let source = TempDir::new();
        let file = source.0.join("x.txt");
        fs::write(&file, "x").unwrap();
        let mut blob = create(&[file], &password()).unwrap();
        assert!(verify(&blob, &unlock()).is_ok());
        let wrong = Unlock::Password("no".to_string());
        assert_eq!(verify(&blob, &wrong), Err(HarisError::Integrity));
        let last = blob.len() - 1;
        blob[last] ^= 1;
        assert_eq!(verify(&blob, &unlock()), Err(HarisError::Integrity));
    }

    #[test]
    fn tampered_container_is_rejected_without_writing() {
        let source = TempDir::new();
        let file = source.0.join("x.txt");
        fs::write(&file, "x").unwrap();
        let mut blob = create(&[file], &password()).unwrap();
        let last = blob.len() - 1;
        blob[last] ^= 1;
        let root = TempDir::new();
        let target = root.0.join("target");
        assert_eq!(
            open_and_extract(&blob, &unlock(), &target),
            Err(HarisError::Integrity)
        );
        assert!(!target.exists());
    }

    #[test]
    fn existing_name_is_an_error_and_keeps_original() {
        let source = TempDir::new();
        let file = source.0.join("x.txt");
        fs::write(&file, "new").unwrap();
        let blob = create(&[file], &password()).unwrap();
        let target = TempDir::new();
        fs::write(target.0.join("x.txt"), "old").unwrap();
        assert!(matches!(
            open_and_extract(&blob, &unlock(), &target.0),
            Err(HarisError::Io(_))
        ));
        assert_eq!(fs::read(target.0.join("x.txt")).unwrap(), b"old");
        assert_eq!(fs::read_dir(&target.0).unwrap().count(), 1);
    }
}
