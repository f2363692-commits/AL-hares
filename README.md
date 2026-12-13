# Al-Haris: Research-Oriented Hybrid Security System (`haris_core` + `al_haris`)

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25161861.svg)](https://doi.org/10.5281/zenodo.25161861)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

> **Arabic Documentation:** Full Arabic architectural and binary format documentation is preserved in [README.ar.md](README.ar.md).

**Al-Haris** is a serverless, local-first hybrid security software artifact implementing authenticated encryption, multi-recipient signed messaging, encrypted streaming containers, mandatory-encryption multi-carrier steganography, and peer-to-peer encrypted sessions across **Windows 10/11 (x86-64)** and **Android 10+ (ARM64)**.

This repository serves as the **Academic Research Artifact** accompanying the systematic review and architectural case study submitted to the *Journal of Cybersecurity and Privacy* (JCP, MDPI):

> **Accompanying Manuscript:**  
> *Classical, Lightweight, and Code-Based Post-Quantum Cryptography for Hybrid Security Systems: A Systematic Review of Security, Performance, and Migration Trade-Offs*

---

## 1. Research Scope & Bounded Architectural Claims

Al-Haris serves as an empirical grounding case study for evaluating role-separated cryptographic primitives, implementation boundaries, and staged post-quantum migration planning:

| Cryptographic Role | Active Implementation in `haris_core` (`v0.1.0`) | Evaluated Migration Candidates (Not Implemented in Code) |
|---|---|---|
| **Symmetric Authenticated Encryption (AEAD)** | **AES-256-GCM** (96-bit CSPRNG nonces, 128-bit tags, header AAD binding; STREAM chunked framing for `*.alh` v2 containers) | Ascon-AEAD128 (NIST SP 800-232) — *0 lines implemented; evaluated analytically for constrained migration* |
| **Public-Key Session-Key Wrapping** | **RSA-OAEP** (`SHA-256`, 2048/3072/4096-bit keys; `< 2048-bit` rejected) | HQC / ML-KEM (NIST FIPS 203) hybrid KEM — *0 lines implemented; evaluated analytically for PQC migration* |
| **Digital Signatures & Authenticity** | **RSA-PSS** (`SHA-256`, `MGF1-SHA256`) | Post-quantum signature schemes — *outside active codebase* |
| **Password-Based Key Derivation** | **PBKDF2-HMAC-SHA-256** (100,000 iterations, 16-byte CSPRNG salt, 256-bit output) | Memory-hard KDF hardening roadmap |
| **Private Key At-Rest Protection** | **Encrypted PKCS#8 PEM** (PBES2: `PBKDF2-HMAC-SHA256` 100k + `AES-256-CBC`) + `zeroize` memory clearing | Hardware-backed keystore integration |
| **Entropy Source (CSPRNG)** | OS CSPRNG exclusively (`aes_gcm::aead::OsRng`) | — |

> **Important Research Disclaimer:** This research artifact does **not** constitute formal NIST CAVP/ACVP cryptographic module certification, independent side-channel certification, production-readiness validation, or demonstrated end-to-end post-quantum security. All standards references (FIPS 197-upd1, NIST SP 800-38D, RFC 8017, FIPS 186-5) reflect static parameter alignment and unit Known-Answer Tests (KATs).

---

## 2. Three-Tier Software Architecture

Al-Haris enforces strict three-layer separation with zero cryptographic logic in the UI layer:

```text
AL-hares/
├── haris_core/                 # Tier 1: Pure Rust Cryptographic & Steganography Engine
│   ├── src/
│   │   ├── crypto.rs           # AES-256-GCM, PBKDF2-HMAC-SHA256, SHA-256, OsRng CSPRNG
│   │   ├── keys.rs             # RSA-OAEP, RSA-PSS, encrypted PKCS#8, SHA-256 SPKI fingerprints
│   │   ├── envelope.rs         # ALHARIS1. multi-recipient signed & encrypted message envelopes
│   │   ├── sealed.rs           # Shared authenticated sealed block & STREAM chunked AEAD
│   │   ├── container.rs        # *.alh encrypted file/folder containers (up to 5 GiB, anti-Zip-Slip)
│   │   ├── stego/              # Mandatory-AEAD steganography (PNG, WAV, raw AVI, Zero-Width Text, Polyglot)
│   │   ├── chat.rs             # End-to-end signed & encrypted P2P session protocol
│   │   ├── net.rs              # Isolated QUIC/iroh transport (only module permitted network I/O)
│   │   └── store.rs            # Local SQLite persistence & content-free metadata audit log
│   └── tests/                  # NFR KATs, byte-level tamper rejection, network isolation, 5 GiB container
├── al_haris/                   # Tier 2 & Tier 3: Rust FFI Bridge + Cross-Platform Flutter Client
│   ├── rust/src/api/           # flutter_rust_bridge (v2.12.0) FFI boundary; opaque UnlockedKey handle
│   ├── lib/                    # Flutter RTL client (Windows x86-64 & Android ARM64)
│   ├── test/                   # Flutter unit & widget verification suite (5 tests)
│   └── integration_test/       # Full Rust-FFI end-to-end device integration suite (app_flow_test, chat_e2e_test)
├── research/                   # Supplementary File S8 verification records & verbatim execution logs
├── docs/                       # Architectural specifications, container v2 benchmarks, test matrix
├── generate_test_media.py      # Deterministic media generator for multi-carrier steganography verification
├── REPRODUCIBILITY.md          # Step-by-step test reproduction protocol & hardware/toolchain baselines
├── SECURITY.md                 # Security disclosures, dependency advisories, and reporting policy
├── CITATION.cff                # Academic software citation metadata (CFF 1.2.0)
└── LICENSE                     # Apache License 2.0
```

Key architectural invariants:
- **Opaque Private Key Isolation:** Unlocked private keys remain inside Rust memory behind an `#[frb(opaque)] pub struct UnlockedKey` handle and never cross the FFI boundary into Dart heap memory as raw bytes.
- **Strict Network Isolation:** Static verification tests (`tests/no_network.rs`) assert that `net.rs` is the sole Rust module referencing network transport, that Dart UI/service layers contain zero network socket/HTTP calls, and that local cryptographic operations never initialize a network runtime.

---

## 3. Empirical Verification Summary (Supplementary File S8)

- **Audited Source Baseline Commit:** [`5de849d2accfe7a628203856b0a75c10255eefca`](https://github.com/f2363692-commits/AL-hares/commit/5de849d2accfe7a628203856b0a75c10255eefca) (`haris_core v0.1.0`)
- **Verification Records & Raw Logs:** [`research/`](research/)

| Test Suite | Target Platform / Execution Context | Observed Result | Scope Covered |
|---|---|---|---|
| **Rust Core Unit Tests** | Windows x86-64 (`cargo test --lib`) | **141 / 141 Passed** (0 failed) | AES-256-GCM, PBKDF2, SHA-256 KATs; RSA-OAEP/PSS; byte-level tamper rejection; PNG/WAV/AVI/Text/Polyglot steganography; SQLite store |
| **Rust Core Integration Tests** | Windows x86-64 (`cargo test --tests`) | **13 / 13 Active Passed** (1 `#[ignore]`, 0 failed) | `nfr.rs` (7), `no_network.rs` (4), `large_container.rs` (1 active + 1 ignored 5 GiB test), `test_media_folder.rs` (1) |
| **Total Active Rust Tests** | **`haris_core` Combined** | **154 / 154 Passed** | 86 cryptographic/boundary tests + 68 steganography/storage/helper tests |
| **Flutter Unit & Widget Suite** | Windows Host (`flutter test`) | **5 / 5 Passed** (0 failed) | `files_test.dart` (3), `session_lock_test.dart` (1), `widget_test.dart` (1) |
| **Live Android ARM64 FFI Suite** | Physical Samsung SM-S928B (`aarch64-linux-android`) | **6 / 6 Passed** (0 failed) | `integration_test/app_flow_test.dart`: key lifecycle, FR-32 auto-lock, FFI envelope tamper rejection, container roundtrip, stego extraction, QR/audit |
| **Two-Device Peer Chat E2E** | Requires two concurrent physical peers | **1 Skipped** (deferred) | `integration_test/chat_e2e_test.dart` (not claimed as passed in single-device run) |

Full reproduction instructions, exact test identifiers, and SHA-256 log digests are documented in [REPRODUCIBILITY.md](REPRODUCIBILITY.md).

---

## 4. Quick Start: Build & Run Tests

### Prerequisites
- **Rust:** Stable toolchain (`rustc` / `cargo`, 2024 edition support)
- **Python 3.10+ with Pillow:** Required only to generate deterministic carrier fixtures for `test_media_folder.rs`
- **Flutter 3.41+:** Required for building/testing the `al_haris` client (plus Visual Studio C++ workload on Windows or Android SDK/NDK for Android ARM64)

### Run All 154 Rust Core Verification Tests
```bash
pip install Pillow
python generate_test_media.py

cd haris_core
cargo clippy --all-targets -- -D warnings
cargo test
```

### Run Flutter Unit & Widget Tests (5 Tests)
```bash
cd al_haris
flutter pub get
flutter analyze
flutter test
```

### Build Desktop / Mobile Releases
```bash
cd al_haris
flutter build windows --release
flutter build apk --release
```

---

## 5. Standards & Security Boundary Disclosures

1. **NIST SP 800-38D AES-GCM Bounds:** Under NIST SP 800-38D, the $2^{39}-256$ bit ($\approx 64\text{ GiB} - 32\text{ B}$) bound is a per-invocation plaintext limit, whereas multi-invocation key usage under 96-bit random nonces is governed by the $2^{-32}$ collision probability bound. `haris_core` generates fresh 256-bit ephemeral session keys and 96-bit CSPRNG nonces per envelope/sealed invocation (`src/crypto.rs`), and uses STREAM chunked nonce derivation (`7-byte prefix || u32 counter || u8 last_flag`) for `*.alh` v2 containers.
2. **Dependency Advisory (`RUSTSEC-2023-0071`):** `Cargo.lock` pins `rsa = "0.9.10"`, which carries an upstream advisory for the Marvin timing side-channel on PKCS#1 v1.5 decryption. Static inspection confirms **zero** `Pkcs1v15` invocations anywhere in `haris_core` (only `Oaep` and `Pss` are used), and private-key unwrapping executes locally without an exposed network oracle. See [SECURITY.md](SECURITY.md) for full details.

---

## 6. Citation

If you reference this software artifact or architectural case study in academic work, please cite both the accompanying manuscript and this repository (see [CITATION.cff](CITATION.cff)):

```bibtex
@software{abdulghani2026alharis,
  author       = {Abdulghani, Faisal Mabkhot Saeed Abdulrahman and Almatari, Fadl Abdo Hussien},
  title        = {{Al-Haris: Research-Oriented Hybrid Security System}},
  year         = {2026},
  publisher    = {Zenodo},
  version      = {1.0.0-research},
  doi          = {10.5281/zenodo.25161861},
  url          = {https://doi.org/10.5281/zenodo.25161861}
}
```

---

## 7. License

Licensed under the **Apache License, Version 2.0**. See [LICENSE](LICENSE) for the full license text.
