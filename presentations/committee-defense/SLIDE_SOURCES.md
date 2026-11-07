# Slide Sources and References

Every claim in the presentation belongs to one of these source classes:

| Code | Class | Location |
|---|---|---|
| **DOC** | Project documentation | `docs/references/Al_Haris_Documentation_v11_EN1.docx` (Chapters 1–3), `docs/v12_container_update.md` |
| **CODE** | Actual implementation | `haris_core/src/*`, `al_haris/rust/src/api/*`, `al_haris/lib/*`, `PLAN.md`, `README.md` |
| **TEST** | Test evidence produced in this review | `presentations/committee-defense/evidence/**` |
| **EXT** | External standard / paper | listed below |
| **EDU** | Educational explanation | general cryptography knowledge; labelled "educational" on the slide where relevant |
| **FUT** | Future proposal | not implemented; appears only on slide 29 and in "future" notes |

## Per-slide sources

| # | Slide | Sources |
|---|---|---|
| 1 | Title | DOC §1.1; TEST `T-CORE_cargo_test.log` (153 passed), `evidence/windows/tour/` (75 PNG) |
| 2 | Introduction | DOC §1.1, §1.3, §2.1, Table 1-1; CODE `container.rs` (5 GiB) |
| 3 | Problem Statement | DOC §1.2 (refs [6]–[14]) |
| 4 | Project Motivation | DOC §1.2.1 |
| 5 | Objectives | DOC §1.3; TEST `REQUIREMENT_TRACEABILITY.xlsx` |
| 6 | Related Work | DOC §2.2.1–2.2.3, Table 2-3 (refs [8]–[14], [21]–[24]) |
| 7 | Research Gap | DOC §2.2.4–2.2.5, Table 2-4; Al-Haris row from TEST traceability |
| 8 | System Requirements | DOC Tables 3-2…3-8; TEST traceability (47 rows) |
| 9 | System Diagrams | DOC §3.6–3.7, §3.11, Fig. 3-1, 3-3…3-5; CODE `api/messaging.rs`, `envelope.rs` |
| 10 | System Architecture | CODE layer layout (CLAUDE.md §3), platform branches in `al_haris/lib` (see `docs/CODE_AUDIT.md` §1); DOC NFR-11 |
| 11 | Methodology | DOC §1.5.1, Fig. 1-2; CODE `PLAN.md`, git history |
| 12 | Proposed Solution: Key Roles | CODE `keys.rs`, `sealed.rs`, `envelope.rs`, `core/session/app_session.dart`; DOC Fig. 2-1, §3.15.1 |
| 13 | Hybrid Cryptography Workflow | CODE `envelope.rs::seal/open`; DOC §2.1.1.4, §2.1.2; EXT RFC 8017 (OAEP capacity) |
| 14 | AES-256 Block Cipher: Rounds | EXT FIPS 197 (App. C.3 vector); EDU visualization (verified by `learning/tests/crypto.test.mjs`) |
| 15 | AES-256-GCM | EXT NIST SP 800-38D; CODE `crypto.rs::gcm_decrypt`; TEST `T-CORE_nfr_release.log` (nfr01, nfr02, nfr03); DOC Eq. 2.1, 2.1.1 |
| 16 | PBKDF2 | CODE `crypto.rs` (PBKDF2_ITERATIONS, MIN_ITER, MAX_ITER); EXT NIST SP 800-132, OWASP Password Storage Cheat Sheet; TEST `T-CORE_nfr_release.log` (0.015 s) |
| 17 | RSA-OAEP vs RSA-PSS | CODE `keys.rs` (oaep_wrap, pss_sign, generate); EXT RFC 8017, NIST SP 800-57 (security strengths), RUSTSEC-2023-0071 |
| 18 | Image LSB | CODE `stego/png.rs`, `stego/metrics.rs`; DOC Eq. 2.1.5, Table 2-2; TEST TS-ST-01, TS-ST-10 |
| 19 | Audio and Video LSB | CODE `stego/wav.rs`, `stego/avi.rs`; TEST TS-ST-04, TS-ST-05 |
| 20 | Zero-Width Unicode | CODE `stego/text.rs`; EXT Unicode code charts (U+200B, U+200C, U+2063); TEST TS-ST-07, TS-CR-17 |
| 21 | ALHARIS1. Envelope Format | CODE `envelope.rs`; PLAN §3.1; TEST `T-CORE_interop.log` |
| 22 | Containers and STREAM | CODE `sealed.rs`, `container.rs`; DOC `v12_container_update.md` (5 GiB measurement); EXT Hoang, Reyhanitabar, Rogaway, Vizár, "Online Authenticated-Encryption and its Nonce-Reuse Misuse-Resistance", CRYPTO 2015 (STREAM) |
| 23 | Secure Communication | CODE `chat.rs`, `net.rs`, `api/chat.rs`; TEST TS-CM-01…04; EXT iroh documentation (n0) |
| 24 | Threat Scenarios | DOC Table 3-21; CODE/TEST as listed per shield |
| 25 | Prototype: Windows | TEST `evidence/windows/tour/*.png`, `T-WIN_ui_tour.log` |
| 26 | Prototype: Android | TEST `evidence/android/`, `T-AND_ui_tour.log` |
| 27 | Testing and Results | TEST all logs in `evidence/testing-results/`, `TEST_SCENARIOS.xlsx` |
| 28 | Limitations | CODE `README.md` known limitations; `docs/DOCUMENTATION_REVIEW.md` §17; this review |
| 29 | Future Work | FUT; EXT FIPS 203/204, RFC 9106 (Argon2), reference papers arXiv 2602.16922, 2604.06942 |
| 30 | Conclusion | Summary of slides 2–29 |
| 31 | Questions and Answers | — |

## External references (as cited in the project documentation)

- [2] NIST, *Advanced Encryption Standard (AES)*, FIPS 197 (upd. 2023). https://doi.org/10.6028/NIST.FIPS.197-upd1
- [3] NIST, *Recommendation for Block Cipher Modes of Operation: GCM and GMAC*, SP 800-38D.
- [4] IETF, *PKCS #1: RSA Cryptography Specifications Version 2.2*, RFC 8017.
- [5] NIST, *Recommendation for Password-Based Key Derivation*, SP 800-132.
- [19] NIST, *Secure Hash Standard*, FIPS 180-4.
- [6], [7], [24], [25] Signal official website, registration page, specifications, download page.
- [8] Kunhoth et al., "Video Steganography: Recent Advances and Challenges," *Multimedia Tools and Applications*, 2023.
- [9] AlSabhany et al., "Digital Audio Steganography: Systematic Review, Classification, and Analysis of the Current State of the Art," *Computer Science Review*, 2020.
- [10] Tiwari & Gangurde, "LSB Steganography Using Pixel Locator Sequence with AES," 2020 (arXiv 2012.02494).
- [11] Bayesh et al., "A Dual-Layer Image Encryption Framework Using Chaotic AES with Dynamic S-Boxes and Steganographic QR Codes," *JISA*, 2026 (arXiv 2506.13895).
- [12] GnuPG Manual, version 2.5.23.
- [13], [28] OpenStego features page and GitHub repository.
- [14], [26], [27] Cryptomator Security Target, Vault Cryptography documentation, platforms page.
- [21] Joshi & Bhand, "Adaptive Fuzzy Logic-Based Steganographic Encryption Framework," arXiv 2603.18105, 2026.
- [22] Alsop et al., "ARSecure: A Novel End-to-End Encryption Messaging System Using Augmented Reality," arXiv 2409.04457, 2024.
- [23] Kabetta et al., "Information Hiding in CSS: A Secure Scheme — Text Steganography Using Public Key Cryptosystem," arXiv 1201.1968, 2011.

All PDFs above are stored in `docs/references/` (see `docs/references/INDEX.md`).

## Additional external sources used for educational context (not project claims)

- NIST SP 800-57 Part 1 Rev. 5 — equivalent security strengths (RSA-2048 ≈ 112 bits, RSA-3072 ≈ 128 bits).
- OWASP Password Storage Cheat Sheet — current PBKDF2-HMAC-SHA256 recommendation (600,000 iterations).
- RustSec advisory RUSTSEC-2023-0071 (rsa crate, Marvin timing attack) — cited by the project README.
- NIST FIPS 203 (ML-KEM) and FIPS 204 (ML-DSA), 2024 — future work only.
- RFC 9106 (Argon2) — future work only.

## What is *not* claimed

- No benchmark beyond the logged runs and the team's recorded 5 GiB measurement.
- No Android performance numbers (not measured).
- No cross-device exchange matrix results (template empty in `docs/test_matrix.md`).
- No resistance to steganalysis.
- No legal compliance claim (documentation §1.5.5).
