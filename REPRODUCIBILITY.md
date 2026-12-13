# Reproducibility & Verification Protocol (`REPRODUCIBILITY.md`)

This document details the exact software environment, test procedures, test identifiers, and verification scope corresponding to **Supplementary File S8** of the accompanying *Journal of Cybersecurity and Privacy* (JCP, MDPI) manuscript.

---

## 1. Audited Baseline Identification

| Attribute | Value |
|---|---|
| **Audited Core Commit Hash** | `5de849d2accfe7a628203856b0a75c10255eefca` (`5de849d2`) |
| **Rust Core Crate** | `haris_core v0.1.0` |
| **FFI Bridge Version** | `flutter_rust_bridge = "=2.12.0"` |
| **Rust Core Audit Date** | `2026-12-08` (Windows x86-64) |
| **Flutter & Live Android ARM64 Audit Date** | `2026-12-09` (Windows Host + Physical Samsung SM-S928B, `aarch64-linux-android`, API 37) |

---

## 2. Step-by-Step Test Reproduction

### Step 2.1 — Generate Deterministic Multi-Carrier Test Fixtures
`haris_core/tests/test_media_folder.rs` verifies PNG, 16-bit PCM WAV, raw 24-bit DIB AVI (`00db`), and UTF-8 Zero-Width text steganography carriers generated deterministically by `generate_test_media.py`:

```bash
pip install Pillow
python generate_test_media.py
```

### Step 2.2 — Execute Rust Core Verification Suite (154 Active Tests)
```bash
cd haris_core
cargo clippy --all-targets -- -D warnings
cargo test
```

**Expected Breakdown (`154 passed, 0 failed, 1 ignored`):**
- **Unit tests (`src/**`):** `141 passed, 0 failed, 0 ignored`
- **Integration tests (`tests/**`):** `13 passed, 0 failed, 1 ignored`
  - `tests/nfr.rs`: `7 passed`
  - `tests/no_network.rs`: `4 passed`
  - `tests/large_container.rs`: `1 passed`, `1 ignored` (`five_gib_roundtrip_and_tampering`, writes 5 GiB to disk; run manually via `cargo test --release --test large_container -- --ignored --nocapture`)
  - `tests/test_media_folder.rs`: `1 passed`

### Step 2.3 — Key Cryptographic & Negative Tamper Test Identifiers
| Verification Domain | Rust Test Identifiers |
|---|---|
| **Unit KATs & Nonce/Tamper** | `crypto::tests::gcm_known_vector`, `crypto::tests::pbkdf2_known_vector`, `crypto::tests::sha256_known_vector`, `crypto::tests::nonce_never_repeats`, `crypto::tests::tamper_is_rejected` |
| **RSA-OAEP / RSA-PSS Keys** | `keys::tests::wrap_unwrap`, `keys::tests::sign_verify`, `keys::tests::fingerprint_is_stable`, `keys::tests::encrypted_pem_roundtrip`, `keys::tests::rejects_bad_lengths` |
| **Envelope & Sealed Negative Tests** | `envelope::tests::forged_signature_is_rejected`, `envelope::tests::every_byte_tamper_is_rejected`, `envelope::tests::truncation_is_rejected`, `sealed::tests::any_tamper_is_rejected`, `sealed::tests::stream_every_byte_tamper_is_rejected` |
| **NFR & Network Isolation** | `nfr01_known_vectors`, `nfr02_no_repeated_nonce`, `nfr03_every_byte_of_envelope`, `nfr03_every_byte_of_container`, `nfr03_every_byte_of_stream_container`, `nfr04_rust_network_only_in_net_rs`, `nfr04_dart_has_no_network_calls`, `nfr12_crypto_modules_do_not_reference_network`, `nfr12_local_operations_never_start_network_runtime` |

### Step 2.4 — Execute Flutter Unit & Widget Suite (5 Tests)
```bash
cd al_haris
flutter pub get
flutter analyze
flutter test
```
**Expected Breakdown (`5 passed, 0 failed`):**
- `test/files_test.dart`: `3 passed`
- `test/session_lock_test.dart`: `1 passed`
- `test/widget_test.dart`: `1 passed`

### Step 2.5 — Execute Live Android ARM64 FFI Integration Suite (6 Tests, Requires Physical/Connected Android ARM64 Device)
```bash
cd al_haris
flutter test integration_test/app_flow_test.dart -d <ANDROID_DEVICE_ID>
```
**Observed Physical Device Result (`Samsung SM-S928B`, `aarch64-linux-android`, `6 passed, 0 failed`):**
1. Identity creation + lock/unlock lifecycle across FFI
2. FR-32 background/close automatic key zeroization & session lock
3. Signed & encrypted `ALHARIS1.` envelope roundtrip across Rust FFI with tamper rejection
4. Password-protected `*.alh` container creation and exact extraction
5. Multi-carrier text & file steganography embedding and exact extraction across Rust FFI
6. QR public-key formatting, content-free metadata audit log, settings, and home UI verification

---

## 3. Archived Verbatim Log Integrity (`research/test_logs/`)

| Log File | Size (Bytes) | SHA-256 Digest |
|---|---|---|
| `research/test_logs/flutter_unit_test_raw.log` | `672` | `13e8c5c6384caf714048e4131c9a091dce29483171b425558cad2776124c0589` |
| `research/test_logs/android_app_flow_test_raw.log` | `2,010` | `d2c07518043f79a235ab4d12a8355d161e6b511a9f0c4cdd1f4d33951f106b6f` |
| `research/test_logs/android_chat_e2e_test_raw.log` | `666` | `e6a37db0c9094075216584cab4e2e48d394cc1f6b4f0a6ca0e792a1533565bc8` |

---

## 4. Explicit Verification Limitations & Deferred Scope

1. **No Formal Cryptographic Module Certification:** Alignment with FIPS 197-upd1, NIST SP 800-38D, RFC 8017, and FIPS 186-5 is established via static parameter inspection and unit KATs, not NIST CAVP/ACVP certification.
2. **Zero Implemented Post-Quantum / Lightweight Candidates:** Ascon-AEAD128 and HQC/ML-KEM are evaluated analytically in the manuscript's migration roadmap and are **not** implemented in `haris_core`.
3. **Deferred Multi-Device & Statistical Benchmarks:** Two-device peer chat E2E (`integration_test/chat_e2e_test.dart`, 1 skipped in single-device run) and multi-trial ($N \ge 30$) statistical runtime microbenchmarking on Android ARM64 remain deferred for future work.
