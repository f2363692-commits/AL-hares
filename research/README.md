# Research Verification Evidence (`research/`)

This directory archives the non-confidential technical verification evidence corresponding to **Supplementary File S8** of the *Journal of Cybersecurity and Privacy* (JCP, MDPI) manuscript:

- [`File_S8_Al_Haris_Verification.pdf`](File_S8_Al_Haris_Verification.pdf) — Complete verification record for `haris_core v0.1.0` (audited commit baseline `5de849d2accfe7a628203856b0a75c10255eefca`), covering 154 active Rust unit/integration tests, KAT & negative tamper test identifiers, NIST SP 800-38D and `RUSTSEC-2023-0071` boundary disclosures, and physical Android ARM64 FFI verification.
- [`test_logs/flutter_unit_test_raw.log`](test_logs/flutter_unit_test_raw.log) — Verbatim execution log for the Flutter unit & widget suite (`5/5 PASSED`, SHA-256: `13e8c5c6384caf714048e4131c9a091dce29483171b425558cad2776124c0589`).
- [`test_logs/android_app_flow_test_raw.log`](test_logs/android_app_flow_test_raw.log) — Verbatim execution log for the physical Android ARM64 Rust-FFI integration suite on Samsung SM-S928B (`6/6 PASSED`, SHA-256: `d2c07518043f79a235ab4d12a8355d161e6b511a9f0c4cdd1f4d33951f106b6f`).
- [`test_logs/android_chat_e2e_test_raw.log`](test_logs/android_chat_e2e_test_raw.log) — Verbatim log recording the single-device skip of the two-peer chat E2E test (`1 skipped`, SHA-256: `e6a37db0c9094075216584cab4e2e48d394cc1f6b4f0a6ca0e792a1533565bc8`).

See [`../REPRODUCIBILITY.md`](../REPRODUCIBILITY.md) for step-by-step instructions to reproduce all automated verification suites locally or in CI.
