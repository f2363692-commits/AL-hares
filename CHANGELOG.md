# Changelog

All notable milestones of the **Al-Haris** research artifact are documented in this file.

## [1.0.0-research] — 2026-12-13

### Added
- Academic research repository packaging accompanying the *Journal of Cybersecurity and Privacy* (JCP, MDPI) manuscript.
- English research documentation (`README.md`) while preserving complete Arabic technical specifications in `README.ar.md`.
- Reproducibility protocol (`REPRODUCIBILITY.md`), security boundary & advisory disclosures (`SECURITY.md`), software citation metadata (`CITATION.cff`, `.zenodo.json`), and `Apache-2.0` license (`LICENSE`).
- Archived verification evidence and verbatim execution logs (`research/File_S8_Al_Haris_Verification.pdf` and `research/test_logs/`) matching Supplementary File S8.
- Cross-platform relative path resolution in `generate_test_media.py` and `haris_core/tests/test_media_folder.rs` enabling automated GitHub Actions CI execution (`.github/workflows/ci.yml`) and Dependabot security monitoring (`.github/dependabot.yml`).

## [0.1.0-baseline] — 2026-11-09 (Commit `5de849d2accfe7a628203856b0a75c10255eefca`)

### Verified Core Architecture (Audited Baseline in Supplementary File S8)
- **Tier 1 (`haris_core` Rust Engine):**
  - `AES-256-GCM`, `PBKDF2-HMAC-SHA-256` (100,000 iterations), `SHA-256`, and OS CSPRNG (`OsRng`).
  - `RSA-OAEP-SHA256` key wrapping, `RSA-PSS-SHA256` digital signatures, encrypted `PKCS#8` private key storage, and `zeroize` memory clearing.
  - Multi-recipient signed & encrypted `ALHARIS1.` message envelopes.
  - Streaming `*.alh` v2 encrypted containers up to 5 GiB with STREAM chunked AEAD and two-pass anti-Zip-Slip extraction.
  - Mandatory-AEAD steganography across PNG LSB, 16-bit PCM WAV LSB, uncompressed 24-bit DIB AVI LSB, Unicode Zero-Width text, and PNG-tail Polyglot carriers with MSE/PSNR/SSIM/BER metrics.
  - Peer-to-peer signed & encrypted chat session protocol over isolated `iroh` QUIC transport and local SQLite metadata-only audit logging.
- **Tier 2 & Tier 3 (`al_haris` Flutter + Rust FFI Client):**
  - `flutter_rust_bridge` (`v2.12.0`) FFI boundary keeping unlocked private keys opaque (`UnlockedKey`) inside Rust memory.
  - Cross-platform RTL Flutter UI for Windows 10/11 (x86-64) and Android 10+ (ARM64).
  - Verified across 154 active Rust tests, 5 Flutter unit/widget tests, and 6 live physical Android ARM64 FFI integration tests.
