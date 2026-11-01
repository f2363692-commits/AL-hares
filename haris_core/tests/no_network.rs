//! لا اتصال شبكي إلا في المحادثة (NFR-04)، والتشفير والإخفاء والحاويات لا تلمس الشبكة (NFR-12).
//! فحص ساكن لمصادر الطبقات الثلاث، وفحص تشغيلي يثبت أن runtime الشبكة لا يبدأ أصلًا.

use std::fs;
use std::path::{Path, PathBuf};

use haris_core::net;
use haris_core::sealed::{Protection, Unlock};
use haris_core::stego::Payload;
use haris_core::stego::detect::{Carrier, embed, extract};
use haris_core::{container, envelope, keys};

/// كل الملفات بامتداد معين تحت مجلد، عدا المسارات المولَّدة.
fn sources(dir: &Path, extension: &str, out: &mut Vec<PathBuf>) {
    for entry in fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        let text = path.to_string_lossy().replace('\\', "/");
        if text.contains("src/rust") || text.contains("frb_generated") {
            continue;
        }
        if path.is_dir() {
            sources(&path, extension, out);
        } else if path.extension().is_some_and(|e| e == extension) {
            out.push(path);
        }
    }
}

/// الأسطر البرمجية فقط: التعليقات تذكر iroh والشبكة شرحًا لا استخدامًا.
fn code_lines(path: &Path) -> Vec<(usize, String)> {
    fs::read_to_string(path)
        .unwrap()
        .lines()
        .enumerate()
        .filter(|(_, line)| !line.trim_start().starts_with("//"))
        .map(|(i, line)| (i + 1, line.to_string()))
        .collect()
}

fn offenders(files: &[PathBuf], tokens: &[&str], allowed: &[&str]) -> Vec<String> {
    let mut found = Vec::new();
    for file in files {
        let shown = file.to_string_lossy().replace('\\', "/");
        if allowed.iter().any(|a| shown.ends_with(a)) {
            continue;
        }
        for (number, line) in code_lines(file) {
            for token in tokens {
                if line.contains(token) {
                    found.push(format!("{shown}:{number}: {token}"));
                }
            }
        }
    }
    found
}

fn project_dir(relative: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join(relative)
}

/// NFR-04: واجهات الشبكة في Rust موجودة في net.rs وحده.
#[test]
fn nfr04_rust_network_only_in_net_rs() {
    let mut files = Vec::new();
    sources(&project_dir("src"), "rs", &mut files);
    sources(&project_dir("../al_haris/rust/src/api"), "rs", &mut files);
    assert!(files.len() >= 20, "لم تُفحص الملفات: {}", files.len());
    let tokens = [
        "std::net",
        "TcpStream",
        "TcpListener",
        "UdpSocket",
        "reqwest",
        "hyper",
        "ureq",
        "http::",
        "http://",
        "https://",
        "iroh::",
    ];
    let found = offenders(&files, &tokens, &["src/net.rs"]);
    assert!(found.is_empty(), "{found:#?}");
}

/// NFR-04: الواجهة لا تفتح أي اتصال؛ الشبكة في Rust فقط.
#[test]
fn nfr04_dart_has_no_network_calls() {
    let mut files = Vec::new();
    sources(&project_dir("../al_haris/lib"), "dart", &mut files);
    assert!(files.len() >= 20, "لم تُفحص الملفات: {}", files.len());
    let tokens = [
        "HttpClient",
        "Socket",
        "RawDatagram",
        "InternetAddress",
        "package:http",
        "package:dio",
        "url_launcher",
        "launchUrl",
        "NetworkImage",
        "Image.network",
    ];
    let found = offenders(&files, &tokens, &[]);
    assert!(found.is_empty(), "{found:#?}");
}

/// NFR-12: وحدات التشفير والإخفاء والحاويات لا تعرف وحدة الشبكة ولا runtime.
#[test]
fn nfr12_crypto_modules_do_not_reference_network() {
    let core = project_dir("src");
    let mut files: Vec<PathBuf> = ["crypto", "keys", "envelope", "sealed", "container"]
        .iter()
        .map(|m| core.join(format!("{m}.rs")))
        .collect();
    sources(&core.join("stego"), "rs", &mut files);
    let bridge = project_dir("../al_haris/rust/src/api");
    for name in [
        "messaging",
        "containers",
        "stego",
        "keys",
        "contacts",
        "session",
        "audit",
        "system",
    ] {
        files.push(bridge.join(format!("{name}.rs")));
    }
    let found = offenders(
        &files,
        &["net::", "crate::net", "tokio", "iroh", "chat_start"],
        &[],
    );
    assert!(found.is_empty(), "{found:#?}");
}

/// NFR-12 تشغيليًا: دورة كاملة لكل عملية محلية، ولا يبدأ runtime الشبكة.
/// هذا الاختبار في عملية مستقلة، فلا تؤثر فيه اختبارات net.rs.
#[test]
fn nfr12_local_operations_never_start_network_runtime() {
    assert!(!net::runtime_started());

    let sender = keys::generate(2048).unwrap();
    let recipient = keys::generate(2048).unwrap();
    let armored = envelope::seal("سر", &sender, &[recipient.to_public_key()]).unwrap();
    assert_eq!(
        envelope::open(&armored, &sender.to_public_key(), &recipient).unwrap(),
        "سر"
    );

    let protection = Protection::Password("pw".to_string());
    let unlock = Unlock::Password("pw".to_string());
    let hidden = embed(
        "غطاء".as_bytes(),
        Carrier::Text,
        &Payload::text("سر").compress(),
        &protection,
    )
    .unwrap();
    assert_eq!(
        extract(&hidden.bytes, &unlock).unwrap().data,
        "سر".as_bytes()
    );

    let root = std::env::temp_dir().join(format!("alh_net_{}", std::process::id()));
    fs::create_dir_all(&root).unwrap();
    let file = root.join("a.txt");
    fs::write(&file, "x").unwrap();
    let path = root.join("c.alh");
    container::create_file(&[file], &protection, &path, &|_, _| {}).unwrap();
    let files = container::open_file(&path, &unlock, &root.join("out"), &|_, _| {}).unwrap();
    assert_eq!(files, vec!["a.txt".to_string()]);
    fs::remove_dir_all(&root).unwrap();

    assert!(!net::runtime_started(), "بدأ runtime الشبكة في عملية محلية");
}
