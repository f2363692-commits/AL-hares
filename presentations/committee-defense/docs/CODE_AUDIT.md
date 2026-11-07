# Source-Code and Architecture Audit — Al-Haris

Audited revision: `e9000c3` (main) plus later documentation-only commits. All file references are relative to the repository root.

## 1. Actual architecture
Al-Haris is **one codebase**, not separate Windows and Android projects.

| Layer | Location | Shared? | Role |
|---|---|---|---|
| 1. Security core | `haris_core/src` (Rust, edition 2024) | Shared by both platforms | All cryptography, formats, steganography, containers, chat protocol, transport, SQLite |
| 2. Bridge | `al_haris/rust/src/api/*.rs` (Rust, flutter_rust_bridge 2.12.0) | Shared | Short functions: call the core, write the audit log, return `anyhow::Result`. The unlocked private key is an opaque `UnlockedKey` and never crosses into Dart as bytes |
| 3. UI | `al_haris/lib` (Flutter/Dart) | Shared code, platform branches | Arabic RTL UI; pages reach Rust only through `features/<f>/data/<f>_service.dart` |
| Platform shells | `al_haris/windows/runner` (C++), `al_haris/android` (Gradle/Kotlin) | Per platform | Generated host projects; Android declares INTERNET, ACCESS_NETWORK_STATE, CAMERA |

The same core is compiled for `x86_64-pc-windows-msvc` and `aarch64/x86_64-linux-android`, so binary formats are identical by construction (NFR-09).

### Platform-specific behaviour (all in `al_haris/lib`)
| Behaviour | Windows | Android | Source |
|---|---|---|---|
| Container sources | file or whole folder | multiple files | `features/containers/ui/containers_page.dart` |
| Restore folder | user-chosen (default `Documents/AlHaris/restored`) | app folder + share button | PLAN 10.4 |
| Export | Save-as dialog; >200 MB copied to a chosen folder | share sheet | `core/utils/files.dart:166` |
| Delete originals (FR-25) | yes, password mode only | not offered | `containers_page.dart:201` |
| QR scan (FR-06) | display only | display + camera scan | `features/keys/ui/keys_page.dart:553` |
| Folder steganography | folder picker | multiple files grouped | `features/stego/ui/stego_page.dart:310` |
| Lock on exit/background (FR-32) | on window close request | on resume after timeout | PLAN 10.1, `app.dart` |

## 2. Cryptography (`crypto.rs`, `keys.rs`)
| Item | Implementation | Verdict |
|---|---|---|
| AES-256-GCM | `aes_gcm::Aes256Gcm`; random 12-byte nonce from `OsRng`; output `ct‖tag`; any failure → `HarisError::Integrity` | Correct |
| Random numbers | `aes_gcm::aead::OsRng` only (`random_bytes<N>`) | Correct (NFR-02) |
| PBKDF2 | `pbkdf2_hmac::<Sha256>`, 100,000 iterations, 16-byte salt, `Zeroizing<[u8;32]>`; accepted range on read [10,000, 10,000,000] | Correct |
| SHA-256 | `sha2::Sha256` | Correct |
| RSA keys | `RsaPrivateKey::new(OsRng, 2048/3072/4096)`, e = 65537; public keys < 2048 rejected | Correct |
| Private-key protection | PKCS#8 PBES2 (PBKDF2-HMAC-SHA256 100k + AES-256-CBC) PEM | Correct (FR-02) |
| RSA-OAEP | `Oaep::new::<Sha256>()` (MGF1-SHA256, empty label); unwrap rejects length ≠ 32 | Correct |
| RSA-PSS | `Pss::new::<Sha256>()` signs `sha256(msg)`; salt length 32 bytes | Correct |
| Fingerprint | SHA-256 over SPKI DER; 64 upper-case hex in groups of 4 | Correct |
| Key memory | `Zeroizing` for symmetric keys; `RsaPrivateKey` zeroizes on drop (rsa 0.9 `impl Drop`) | Correct; Dart password strings cannot be zeroized |
| Known advisory | `rsa` RUSTSEC-2023-0071 (Marvin timing) | Documented limitation |

## 3. Envelope `ALHARIS1.` (`envelope.rs`)
Layout: `version u8=1 · sender_fp 32 · n u8 (1..10) · [fp 32 · len u16 · wrapped]×n · nonce 12 · ct_len u32 · ct‖tag · sig_len u16 · sig`; text = `"ALHARIS1." + Base64`.
AAD = version…end of recipients; signature covers version…end of `ct‖tag`. Open order: parse (bounds-checked `Reader`) → sender fingerprint equals given key → PSS verify → find own fingerprint → OAEP unwrap → GCM. Each failure maps to a specific Arabic error (FR-11).

## 4. Sealed blob and containers (`sealed.rs`, `container.rs`)
- v1: `magic 4 (ALHC/ALH1) · 01 · mode · (iter u32 · salt 16 | fp 32 · len u16 · wrapped) · nonce 12 · ct‖tag`, AAD = everything before `ct`.
- v2 (containers only): same header with version 2 + `nonce_prefix 7 · chunk_size u32`; 1 MiB chunks, nonce = `prefix · counter u32 · last u8`, AAD = full header for every chunk (STREAM). Swap, drop, truncate and append are all detected.
- Archive: tar + gzip (fast level) streamed; `validate` pass before any write: rejects `..`, root, drive prefix, backslash, non-regular/non-directory entries, total > 5 GiB; then unpack to `.alharis_tmp_<hex>` and move; temp removed in all cases; name collisions rejected. Output written to `.tmp` then renamed (NFR-10).
- Note: the "ALHARIS1" name belongs to the **message envelope**; containers use magic `ALHC` and extension `*.alh`.

## 5. Steganography (`stego/`)
- FR-13 is enforced by types: embedding accepts only `Frame`, constructible only by `Frame::seal` (AES-GCM).
- Payload `kind u8 (1 text, 2 file, 3 folder; 0x80 = gzip) · name_len u16 · name · data` → sealed `ALH1` → frame `len u32 · blob`, bits MSB-first.
- PNG: RGB8/RGBA8, LSB of R,G,B in row order, alpha untouched, capacity w·h·3 bits. WAV: 16-bit PCM, LSB per interleaved sample. AVI: manual RIFF walk, LSB of `00db` frame bytes only, `00dc` rejected; SSIM from 24-bit BI_RGB `strf`. Text: U+200B = 0, U+200C = 1, wrapped in U+2063 after the first cover character. Polyglot: original PNG · blob · len u32 · `ALHP`.
- Detection order: polyglot → PNG → WAV → AVI → text. Metrics: MSE, PSNR (255 / 65535), SSIM (8×8 luma windows), BER.
- Decompression bounded to 256 MiB; GCM failure after extraction reported as "may have been recompressed by the channel".

## 6. Secure communication (`chat.rs`, `net.rs`, `api/chat.rs`)
- Protocol: `hello = sender_fp · wrapped(K) · PSS(sender_fp‖wrapped)`; `ack = PSS(SHA-256(wrapped))`; `msg = nonce · ct‖tag · PSS(nonce‖ct‖tag)` with JSON `{id, ts, body}`. Receiver order: signature → GCM → duplicate id / |now−ts| > 5 min → reject.
- Transport: iroh 1.x QUIC, ALPN `alharis/chat/1`, `Endpoint::builder(presets::N0)` (n0 discovery and relays), frames `len u32 · bytes` ≤ 1 MiB, connect timeout 20 s, path polling reports direct vs relayed.
- **Security properties:** end-to-end encryption and signatures at the application layer on top of QUIC/TLS; the relay (when used) forwards encrypted packets and stores nothing; no server stores messages; metadata (IP addresses, timing, sizes) is visible to the relay.
- Failure handling: unknown sender → `CHAT_REJECT` and close; unreachable peer → error after 20 s and the UI suggests an envelope; connection close emits `Closed`. **No automatic reconnection**: the user reconnects, which starts a new session with a new key.
- Storage (FR-29): messages encrypted with a storage key wrapped by the user's own public key; message id in AAD.

## 7. Storage and audit (`store.rs`)
Six tables per Table 3-24 plus `contact.endpoint_id`; foreign keys with cascade; audit rows contain only time, type, status and optional SHA-256.

## 8. Tests present in the repository
154 `#[test]` functions in `haris_core` (unit + `tests/nfr.rs`, `tests/no_network.rs`, `tests/large_container.rs`); Flutter unit tests (`test/`, 3 files); integration tests (`integration_test/app_flow_test.dart`, `ui_tour_test.dart` with screenshots, `chat_e2e_test.dart` for two devices).

## 9. Findings
No confirmed functional defect was found by reading the code. Observations (design limitations, not defects): no forward secrecy; one RSA key pair for encryption and signing; containers and steganography carry no origin signature; no automatic chat reconnection; Dart-side password strings are not zeroizable. Results of executed tests are recorded in `TEST_SCENARIOS.xlsx` and any defects found by execution in `REPAIR_LOG.md`.
