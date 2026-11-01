//! Container: الحاويات *.alh للملفات والمجلدات (FR-21..24).

use std::cell::Cell;
use std::fs::{self, File};
use std::io::{self, BufWriter, Cursor, Read};
use std::path::{Component, Path, PathBuf};

use flate2::Compression;
use flate2::read::GzDecoder;
use flate2::write::GzEncoder;
use sha2::{Digest, Sha256};
use tar::{Archive, Builder, EntryType, Header};

use crate::crypto::random_bytes;
use crate::error::{HarisError, Result};
use crate::sealed::{self, MAGIC_CONTAINER, Protection, StreamOpener, StreamSealer, Unlock};

/// مستوى ضغط الحاويات؛ الأسرع، لأن معظم الملفات الكبيرة مضغوطة أصلًا (فيديو، صور).
const STREAM_COMPRESSION: Compression = Compression::fast();

/// الحد الأقصى لمحتوى الحاوية (طلب المستخدم؛ يسري أيضًا على ما يُفك منها).
pub const MAX_CONTAINER_BYTES: u64 = 5 * 1024 * 1024 * 1024;

/// مؤشر التقدم: (ما أُنجز، الإجمالي) بالبايت.
pub type Progress<'a> = &'a dyn Fn(u64, u64);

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

/// إنشاء حاوية بالصيغة 1 في الذاكرة. لم تعد تُنشأ؛ تبقى لاختبار توافق القراءة.
pub fn create(sources: &[PathBuf], protection: &Protection) -> Result<Vec<u8>> {
    sealed::seal(MAGIC_CONTAINER, &pack(sources)?, protection)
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

/// مرور تحقق كامل قبل كتابة أي ملف: المسارات وأنواع المدخلات والحجم.
fn validate<R: Read>(tar_gz: R) -> Result<()> {
    let mut reader = Archive::new(GzDecoder::new(tar_gz));
    let entries = reader.entries().map_err(|_| HarisError::InvalidFormat)?;
    let mut total = 0u64;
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
        // ملف صغير قد يتمدد عند فكه حتى يملأ القرص.
        total = total.saturating_add(entry.size());
        if total > MAX_CONTAINER_BYTES {
            return Err(too_large());
        }
        // قراءة المحتوى تتحقق من سلامة الأرشيف كله قبل الفك.
        std::io::copy(&mut entry.by_ref(), &mut std::io::sink())
            .map_err(|_| HarisError::InvalidFormat)?;
    }
    Ok(())
}

fn too_large() -> HarisError {
    HarisError::InvalidInput("الحجم يتجاوز الحد المسموح (5 جيجابايت)".to_string())
}

/// فك المدخلات في المجلد المؤقت (NFR-10).
fn unpack_to_temp<R: Read>(tar_gz: R, temp: &Path) -> Result<Vec<String>> {
    fs::create_dir_all(temp).map_err(io_err)?;
    let mut files = Vec::new();
    let mut reader = Archive::new(GzDecoder::new(tar_gz));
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
    Ok(files)
}

/// نقل العناصر العليا من المجلد المؤقت إلى الهدف.
fn move_to_target(temp: &Path, target: &Path) -> Result<()> {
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
    Ok(())
}

/// التحقق من أن الحاوية تُفتح سليمة دون كتابة أي ملف (FR-25).
pub fn verify(blob: &[u8], unlock: &Unlock) -> Result<()> {
    validate(Cursor::new(sealed::open(MAGIC_CONTAINER, blob, unlock)?))
}

/// فتح الحاوية: GCM كامل ← مرور تحقق ← فك آمن (FR-23, FR-24).
pub fn open_and_extract(blob: &[u8], unlock: &Unlock, target_dir: &Path) -> Result<Vec<String>> {
    extract_tar_gz(&sealed::open(MAGIC_CONTAINER, blob, unlock)?, target_dir)
}

/// فك tar.gz بأمان: مرور تحقق كامل ← فك في مجلد مؤقت ← نقل (FR-24, NFR-10).
/// مشتركة بين الحاويات والمجلدات المخفية.
pub fn extract_tar_gz(tar_gz: &[u8], target_dir: &Path) -> Result<Vec<String>> {
    validate(Cursor::new(tar_gz))?;
    fs::create_dir_all(target_dir).map_err(io_err)?;
    let temp = target_dir.join(format!(".alharis_tmp_{}", hex::encode(random_bytes::<8>())));
    let result = unpack_to_temp(tar_gz, &temp).and_then(|files| {
        move_to_target(&temp, target_dir)?;
        Ok(files)
    });
    // المجلد المؤقت يُحذف في كل الحالات.
    let _ = fs::remove_dir_all(&temp);
    result
}

/// قارئ يبلّغ عن كل ما يمر به، لمؤشر التقدم.
struct CountingReader<'a, R> {
    inner: R,
    tick: &'a dyn Fn(u64),
}

impl<R: Read> Read for CountingReader<'_, R> {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        let n = self.inner.read(buffer)?;
        (self.tick)(n as u64);
        Ok(n)
    }
}

/// مجموع أحجام الملفات تحت المصادر.
fn total_size(sources: &[PathBuf]) -> Result<u64> {
    fn walk(path: &Path, total: &mut u64) -> Result<()> {
        let meta = fs::metadata(path).map_err(io_err)?;
        if meta.is_dir() {
            if is_symlink(path)? {
                return Ok(());
            }
            for entry in fs::read_dir(path).map_err(io_err)? {
                walk(&entry.map_err(io_err)?.path(), total)?;
            }
        } else if meta.is_file() {
            *total = total.saturating_add(meta.len());
        }
        Ok(())
    }
    let mut total = 0;
    for source in sources {
        walk(source, &mut total)?;
    }
    Ok(total)
}

fn is_symlink(path: &Path) -> Result<bool> {
    Ok(fs::symlink_metadata(path)
        .map_err(io_err)?
        .file_type()
        .is_symlink())
}

/// إضافة ملف أو مجلد إلى الأرشيف بالتدفق. المجلدات عبر رابط رمزي تُتخطى منعًا للدوران.
fn add_path<W: io::Write>(
    builder: &mut Builder<W>,
    source: &Path,
    name: &Path,
    tick: &dyn Fn(u64),
) -> Result<()> {
    let meta = fs::metadata(source).map_err(io_err)?;
    if meta.is_dir() {
        if is_symlink(source)? {
            return Ok(());
        }
        builder.append_dir(name, source).map_err(io_err)?;
        let mut children = Vec::new();
        for entry in fs::read_dir(source).map_err(io_err)? {
            children.push(entry.map_err(io_err)?);
        }
        children.sort_by_key(|c| c.file_name());
        for child in children {
            add_path(builder, &child.path(), &name.join(child.file_name()), tick)?;
        }
    } else if meta.is_file() {
        let mut header = Header::new_gnu();
        header.set_metadata(&meta);
        let file = File::open(source).map_err(io_err)?;
        let reader = CountingReader {
            inner: file.take(meta.len()),
            tick,
        };
        builder
            .append_data(&mut header, name, reader)
            .map_err(io_err)?;
    }
    Ok(())
}

/// إنشاء حاوية بالتدفق: القراءة والضغط والتشفير والكتابة مقطعًا بعد مقطع.
/// الكتابة إلى `<name>.tmp` ثم rename بعد النجاح، والأصل لا يُلمس (NFR-10).
pub fn create_file(
    sources: &[PathBuf],
    protection: &Protection,
    out_path: &Path,
    progress: Progress,
) -> Result<()> {
    if sources.is_empty() {
        return Err(HarisError::InvalidInput("لم تُحدَّد ملفات".to_string()));
    }
    let total = total_size(sources)?;
    if total > MAX_CONTAINER_BYTES {
        return Err(too_large());
    }
    let mut temp = out_path.as_os_str().to_owned();
    temp.push(".tmp");
    let temp = PathBuf::from(temp);
    let result = write_stream(sources, protection, &temp, total, progress)
        .and_then(|_| fs::rename(&temp, out_path).map_err(io_err));
    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result
}

fn write_stream(
    sources: &[PathBuf],
    protection: &Protection,
    temp: &Path,
    total: u64,
    progress: Progress,
) -> Result<()> {
    let done = Cell::new(0u64);
    let tick = |n: u64| {
        done.set(done.get() + n);
        progress(done.get(), total);
    };
    let file = File::create(temp).map_err(io_err)?;
    let sealer = StreamSealer::new(MAGIC_CONTAINER, protection, BufWriter::new(file))?;
    let mut builder = Builder::new(GzEncoder::new(sealer, STREAM_COMPRESSION));
    for source in sources {
        let name = source
            .file_name()
            .ok_or_else(|| HarisError::InvalidInput("مسار غير صالح".to_string()))?;
        add_path(&mut builder, source, Path::new(name), &tick)?;
    }
    let gz = builder.into_inner().map_err(io_err)?;
    let sealer = gz.finish().map_err(io_err)?;
    let writer = sealer.finish()?;
    let file = writer.into_inner().map_err(|e| io_err(e.into_error()))?;
    file.sync_all().map_err(io_err)
}

/// إصدار الحاوية من ترويستها.
fn file_version(path: &Path) -> Result<u8> {
    let mut head = [0u8; 5];
    let mut file = File::open(path).map_err(io_err)?;
    file.read_exact(&mut head)
        .map_err(|_| HarisError::InvalidFormat)?;
    if &head[..4] != MAGIC_CONTAINER {
        return Err(HarisError::InvalidFormat);
    }
    Ok(head[4])
}

/// يحوّل فشل المقطع إلى سبب واضح: رسائل tar وgzip لا تصف ما حدث فعلًا.
fn stream_result<R: Read, T>(opener: &StreamOpener<R>, result: Result<T>) -> Result<T> {
    if opener.failed() {
        Err(HarisError::Integrity)
    } else {
        result
    }
}

/// المرور الأول: فك كل المقاطع حتى آخرها والتحقق من كل المدخلات، بلا أي كتابة.
fn verify_stream(path: &Path, unlock: &Unlock, tick: &dyn Fn(u64)) -> Result<()> {
    let file = File::open(path).map_err(io_err)?;
    let reader = CountingReader { inner: file, tick };
    let mut opener = StreamOpener::new(MAGIC_CONTAINER, reader, unlock)?;
    let checked = validate(&mut opener);
    let result = checked.and_then(|_| drain(&mut opener));
    stream_result(&opener, result)
}

/// يقرأ ما بقي بعد نهاية الأرشيف، فلا يُقبل ملف مقطوع بعد آخر مدخل.
fn drain<R: Read>(opener: &mut StreamOpener<R>) -> Result<()> {
    io::copy(opener, &mut io::sink())
        .map(|_| ())
        .map_err(|_| HarisError::Integrity)
}

/// التحقق من أن الحاوية تُفتح سليمة دون كتابة أي ملف، بأي من الصيغتين (FR-25).
pub fn verify_file(path: &Path, unlock: &Unlock) -> Result<()> {
    match file_version(path)? {
        sealed::VERSION_STREAM => verify_stream(path, unlock, &|_| {}),
        _ => verify(&fs::read(path).map_err(io_err)?, unlock),
    }
}

/// فتح حاوية بأي من الصيغتين (FR-23, FR-24):
/// تحقق كامل بلا كتابة ← فك في مجلد مؤقت ← تحقق من آخر مقطع ← نقل.
pub fn open_file(
    path: &Path,
    unlock: &Unlock,
    target_dir: &Path,
    progress: Progress,
) -> Result<Vec<String>> {
    if file_version(path)? != sealed::VERSION_STREAM {
        let blob = fs::read(path).map_err(io_err)?;
        return open_and_extract(&blob, unlock, target_dir);
    }
    let size = fs::metadata(path).map_err(io_err)?.len();
    let total = size.saturating_mul(2);
    let done = Cell::new(0u64);
    let tick = |n: u64| {
        done.set(done.get() + n);
        progress(done.get(), total);
    };
    verify_stream(path, unlock, &tick)?;

    fs::create_dir_all(target_dir).map_err(io_err)?;
    let temp = target_dir.join(format!(".alharis_tmp_{}", hex::encode(random_bytes::<8>())));
    let result = (|| {
        let file = File::open(path).map_err(io_err)?;
        let reader = CountingReader {
            inner: file,
            tick: &tick,
        };
        let mut opener = StreamOpener::new(MAGIC_CONTAINER, reader, unlock)?;
        let unpacked = unpack_to_temp(&mut opener, &temp);
        // قد يتغير الملف بين المرورين، فالمرور الثاني يتحقق بدوره قبل النقل.
        let files = stream_result(&opener, unpacked)?;
        let drained = drain(&mut opener);
        stream_result(&opener, drained)?;
        move_to_target(&temp, target_dir)?;
        Ok(files)
    })();
    // المجلد المؤقت يُحذف في كل الحالات.
    let _ = fs::remove_dir_all(&temp);
    result
}

/// بصمة المستلم من ترويسة الملف، دون قراءة بقيته.
pub fn peek_recipient_file(path: &Path) -> Result<Option<[u8; 32]>> {
    let mut head = Vec::with_capacity(4096);
    File::open(path)
        .map_err(io_err)?
        .take(4096)
        .read_to_end(&mut head)
        .map_err(io_err)?;
    Ok(sealed::peek_recipient(&head))
}

/// SHA-256 لملف بالتدفق، للسجل (FR-30).
pub fn file_sha256(path: &Path) -> Result<String> {
    let mut file = File::open(path).map_err(io_err)?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0u8; 1024 * 1024];
    loop {
        let n = file.read(&mut buffer).map_err(io_err)?;
        if n == 0 {
            return Ok(hex::encode(hasher.finalize()));
        }
        hasher.update(&buffer[..n]);
    }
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

    /// حاوية بالصيغة 2 على القرص لمصادر معطاة.
    fn stream_file(root: &Path, sources: &[PathBuf]) -> PathBuf {
        let out = root.join("c.alh");
        create_file(sources, &password(), &out, &|_, _| {}).unwrap();
        out
    }

    #[test]
    fn stream_container_nested_folder_roundtrip_matches_sha256() {
        let source = TempDir::new();
        let dir = sample_tree(&source.0);
        let single = source.0.join("single.txt");
        fs::write(&single, "file").unwrap();
        let store = TempDir::new();
        let out = stream_file(&store.0, &[dir.clone(), single]);
        assert_eq!(file_version(&out).unwrap(), sealed::VERSION_STREAM);
        assert!(!store.0.join("c.alh.tmp").exists());

        let target = TempDir::new();
        let files = open_file(&out, &unlock(), &target.0, &|_, _| {}).unwrap();
        assert_eq!(files.len(), 4);
        for rel in ["a.txt", "sub/b.bin", "sub/deep/c.bin"] {
            assert_eq!(
                sha256_hex(&fs::read(target.0.join("مجلدي").join(rel)).unwrap()),
                sha256_hex(&fs::read(dir.join(rel)).unwrap()),
            );
        }
        assert_eq!(fs::read(target.0.join("single.txt")).unwrap(), b"file");
        // لا مجلد مؤقت متبقٍ.
        assert_eq!(fs::read_dir(&target.0).unwrap().count(), 2);
    }

    /// ملف أكبر من مقطع واحد، حتى تُختبر المقاطع فعلًا عبر الأرشيف.
    #[test]
    fn stream_container_spans_many_chunks() {
        let source = TempDir::new();
        let big = source.0.join("big.bin");
        let data: Vec<u8> = (0..3_500_000u32)
            .map(|i| (i.wrapping_mul(2654435761) >> 24) as u8)
            .collect();
        fs::write(&big, &data).unwrap();
        let store = TempDir::new();
        let out = stream_file(&store.0, &[big]);
        let target = TempDir::new();
        open_file(&out, &unlock(), &target.0, &|_, _| {}).unwrap();
        assert_eq!(fs::read(target.0.join("big.bin")).unwrap(), data);
    }

    #[test]
    fn stream_container_recipient_and_peek() {
        let source = TempDir::new();
        let file = source.0.join("x.txt");
        fs::write(&file, "x").unwrap();
        let public = test_key(0).to_public_key();
        let store = TempDir::new();
        let out = store.0.join("r.alh");
        create_file(
            &[file],
            &Protection::Recipient(public.clone()),
            &out,
            &|_, _| {},
        )
        .unwrap();
        assert_eq!(
            peek_recipient_file(&out).unwrap(),
            Some(crate::keys::fingerprint(&public).unwrap())
        );
        let target = TempDir::new();
        assert_eq!(
            open_file(&out, &Unlock::Key(test_key(1)), &target.0, &|_, _| {}),
            Err(HarisError::NotForYou)
        );
        assert_eq!(fs::read_dir(&target.0).unwrap().count(), 0);
        let files = open_file(&out, &Unlock::Key(test_key(0)), &target.0, &|_, _| {}).unwrap();
        assert_eq!(files, vec!["x.txt".to_string()]);
    }

    /// تعديل، وكلمة خاطئة، وقطع: رفض بسبب واضح ولا يُكتب أي شيء (FR-23).
    #[test]
    fn stream_container_rejects_without_writing() {
        let source = TempDir::new();
        let file = source.0.join("x.bin");
        fs::write(&file, vec![5u8; 50_000]).unwrap();
        let store = TempDir::new();
        let out = stream_file(&store.0, &[file]);
        let good = fs::read(&out).unwrap();

        let root = TempDir::new();
        let target = root.0.join("target");
        let wrong = Unlock::Password("no".to_string());
        assert_eq!(
            open_file(&out, &wrong, &target, &|_, _| {}),
            Err(HarisError::Integrity)
        );
        assert!(!target.exists());

        let mut bad = good.clone();
        let last = bad.len() - 1;
        bad[last] ^= 1;
        fs::write(&out, &bad).unwrap();
        assert_eq!(
            open_file(&out, &unlock(), &target, &|_, _| {}),
            Err(HarisError::Integrity)
        );
        assert!(!target.exists());

        fs::write(&out, &good[..good.len() - 5]).unwrap();
        assert_eq!(
            open_file(&out, &unlock(), &target, &|_, _| {}),
            Err(HarisError::Integrity)
        );
        assert!(!target.exists());
    }

    /// الأرشيف ينتهي قبل نهاية البيانات المشفّرة: حذف المقطع الأخير يجب أن يُكشف
    /// حتى لو لم يحتجه فك tar (البيانات الزائدة بعد نهاية الأرشيف).
    #[test]
    fn stream_container_detects_removed_trailing_chunk() {
        let tar_gz = crafted("ok.txt", EntryType::Regular, None);
        let store = TempDir::new();
        let out = store.0.join("t.alh");
        let chunk = 64;
        let mut sealer =
            StreamSealer::with_chunk_size(MAGIC_CONTAINER, &password(), Vec::new(), chunk).unwrap();
        io::Write::write_all(&mut sealer, &tar_gz).unwrap();
        // حشو بعد نهاية gzip يملأ مقاطع لا يحتاجها الفك.
        io::Write::write_all(&mut sealer, &vec![0u8; chunk * 3]).unwrap();
        let blob = sealer.finish().unwrap();
        fs::write(&out, &blob).unwrap();
        assert!(verify_file(&out, &unlock()).is_ok());

        fs::write(&out, &blob[..blob.len() - (chunk + 16)]).unwrap();
        let root = TempDir::new();
        let target = root.0.join("target");
        assert_eq!(
            open_file(&out, &unlock(), &target, &|_, _| {}),
            Err(HarisError::Integrity)
        );
        assert_eq!(verify_file(&out, &unlock()), Err(HarisError::Integrity));
        assert!(!target.exists());
    }

    fn stream_of(tar_gz: &[u8], out: &Path) {
        let mut sealer = StreamSealer::new(MAGIC_CONTAINER, &password(), Vec::new()).unwrap();
        io::Write::write_all(&mut sealer, tar_gz).unwrap();
        fs::write(out, sealer.finish().unwrap()).unwrap();
    }

    /// حماية Zip-Slip نفسها في الصيغة 2 (FR-24).
    #[test]
    fn stream_container_rejects_unsafe_paths_without_writing() {
        let store = TempDir::new();
        let out = store.0.join("evil.alh");
        for tar_gz in [
            crafted("../evil.txt", EntryType::Regular, None),
            crafted("/tmp/evil.txt", EntryType::Regular, None),
            crafted("..\\evil.txt", EntryType::Regular, None),
            crafted("link", EntryType::Symlink, Some("/etc/passwd")),
        ] {
            stream_of(&tar_gz, &out);
            let root = TempDir::new();
            let target = root.0.join("target");
            assert!(matches!(
                open_file(&out, &unlock(), &target, &|_, _| {}),
                Err(HarisError::UnsafePath(_))
            ));
            assert!(!target.exists());
            assert_eq!(fs::read_dir(&root.0).unwrap().count(), 0);
        }
    }

    /// أرشيف صغير يدّعي محتوى أكبر من الحد يُرفض قبل الكتابة.
    #[test]
    fn stream_container_rejects_oversized_declared_content() {
        let mut header = Header::new_gnu();
        header.as_old_mut().name[..3].copy_from_slice(b"big");
        header.set_size(MAX_CONTAINER_BYTES + 1);
        header.set_mode(0o644);
        header.set_entry_type(EntryType::Regular);
        header.set_cksum();
        let tar_gz = {
            let mut raw = header.as_bytes().to_vec();
            raw.extend_from_slice(&[0u8; 1024]);
            let mut gz = GzEncoder::new(Vec::new(), Compression::default());
            io::Write::write_all(&mut gz, &raw).unwrap();
            gz.finish().unwrap()
        };
        let store = TempDir::new();
        let out = store.0.join("big.alh");
        stream_of(&tar_gz, &out);
        let root = TempDir::new();
        let target = root.0.join("target");
        assert!(matches!(
            open_file(&out, &unlock(), &target, &|_, _| {}),
            Err(HarisError::InvalidInput(_))
        ));
        assert!(!target.exists());
    }

    /// الحاويات القديمة تبقى قابلة للفتح (NFR-11).
    #[test]
    fn legacy_container_still_opens_through_file_api() {
        let source = TempDir::new();
        let file = source.0.join("old.txt");
        fs::write(&file, "قديم").unwrap();
        let blob = create(&[file], &password()).unwrap();
        let store = TempDir::new();
        let out = store.0.join("old.alh");
        fs::write(&out, &blob).unwrap();
        assert!(verify_file(&out, &unlock()).is_ok());
        let target = TempDir::new();
        let files = open_file(&out, &unlock(), &target.0, &|_, _| {}).unwrap();
        assert_eq!(files, vec!["old.txt".to_string()]);
        assert_eq!(
            fs::read_to_string(target.0.join("old.txt")).unwrap(),
            "قديم"
        );
    }

    #[test]
    fn failed_create_leaves_no_temp_file() {
        let store = TempDir::new();
        let out = store.0.join("c.alh");
        let missing = store.0.join("no-such-file");
        assert!(create_file(&[missing], &password(), &out, &|_, _| {}).is_err());
        assert_eq!(fs::read_dir(&store.0).unwrap().count(), 0);
    }

    #[test]
    fn progress_reaches_total_on_create_and_open() {
        let source = TempDir::new();
        let file = source.0.join("x.bin");
        fs::write(&file, vec![1u8; 300_000]).unwrap();
        let store = TempDir::new();
        let out = store.0.join("c.alh");
        let last = Cell::new((0u64, 0u64));
        create_file(&[file], &password(), &out, &|d, t| {
            assert!(d >= last.get().0, "لا يتراجع");
            last.set((d, t));
        })
        .unwrap();
        assert_eq!(last.get(), (300_000, 300_000));

        let target = TempDir::new();
        last.set((0, 0));
        open_file(&out, &unlock(), &target.0, &|d, t| last.set((d, t))).unwrap();
        let (done, total) = last.get();
        assert_eq!(done, total);
        assert_eq!(total, fs::metadata(&out).unwrap().len() * 2);
    }

    #[test]
    fn file_sha256_matches_memory_hash() {
        let store = TempDir::new();
        let path = store.0.join("f");
        let data = vec![3u8; 2_500_000];
        fs::write(&path, &data).unwrap();
        assert_eq!(file_sha256(&path).unwrap(), sha256_hex(&data));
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
