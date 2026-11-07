// يفتح عينات JavaScript بنواة الحارس الحقيقية.
use haris_core::sealed::{self, StreamOpener, Unlock, MAGIC_CONTAINER, MAGIC_STEGO};
use haris_core::stego::detect;
use haris_core::{envelope, keys};
use rsa::RsaPrivateKey;
use rsa::pkcs8::DecodePrivateKey;
use std::io::Read;

fn main() {
    let dir = std::env::args().nth(1).unwrap();
    let rd = |n: &str| std::fs::read(format!("{dir}/{n}")).unwrap();
    let rs = |n: &str| std::fs::read_to_string(format!("{dir}/{n}")).unwrap();
    let alice = keys::parse_public_pem(&rs("alice_pub.pem")).unwrap();
    let bob = RsaPrivateKey::from_pkcs8_pem(&rs("bob_priv.pem")).unwrap();

    let text = envelope::open(&rs("envelope.txt"), &alice, &bob).unwrap();
    println!("envelope: {text}");

    let plain = sealed::open(MAGIC_STEGO, &rd("stego_v1.bin"), &Unlock::Password("pw-123".into())).unwrap();
    println!("stego v1 payload bytes: {}", plain.len());

    let p = detect::extract(rs("zw.txt").as_bytes(), &Unlock::Key(&bob)).unwrap();
    println!("zero-width: kind={} text={}", p.kind, String::from_utf8(p.data).unwrap());

    let stream = rd("stream_v2.bin");
    let mut opener = StreamOpener::new(MAGIC_CONTAINER, &stream[..], &Unlock::Password("pw-123".into())).unwrap();
    let mut out = Vec::new();
    opener.read_to_end(&mut out).unwrap();
    assert_eq!(out, rd("stream_plain.txt"));
    println!("stream v2: {} bytes match", out.len());
    println!("ALL OK");
}
