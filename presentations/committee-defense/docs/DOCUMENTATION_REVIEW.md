# Documentation Review — Al-Haris (v11 EN, Chapters 1–3)

Source: `docs/references/Al_Haris_Documentation_v11_EN1.docx` (converted to text with pandoc and read in full: Chapters 1–3, references).
Companion update: `docs/v12_container_update.md` (container limit raised to 5 GiB).
Chapters 4–7 (design, implementation, results, conclusions) are announced in §1.6 but **not written** in this version.

## 1. Introduction and background (§1.1, §2.1)
- Al-Haris is "an integrated, multi-environment security and messaging platform that is independent of central servers", running on Windows and Android.
- All cryptographic operations run locally, following NIST and IETF standards (FIPS 197, SP 800-38D, RFC 8017, SP 800-132, FIPS 180-4).
- The contribution is explicitly **engineering integration**, not new algorithms (§2.1, §2.2.5.2).
- The background separates three levels: theory, design/implementation mechanism, and targets to be verified experimentally (§2.1).

## 2. Problem statement (§1.2)
1. Identity-bound messaging (e.g. Signal requires a phone number).
2. Visibility of encrypted communications (encryption hides content, not existence).
3. Vulnerability of standalone steganography (sequential LSB is recoverable).
4. Tool fragmentation and data-at-rest exposure (GnuPG, OpenStego, Cryptomator each cover one function).

## 3. Motivation / value proposition (§1.2.1)
Full data sovereignty; defense-in-depth (steganography + authenticated encryption); channel flexibility across Windows and Android; authenticity and integrity (GCM + RSA-PSS); a unified toolset with data-at-rest protection.

## 4. Objectives (§1.3)
- **Main:** an integrated cross-platform (Windows/Android) platform for encrypted messaging, steganography and local file protection, with local cryptography per NIST/IETF.
- **O1:** hybrid encryption + signatures → portable `ALHARIS1.` envelopes (AES-256-GCM, RSA-OAEP, RSA-PSS).
- **O2:** steganography with mandatory prior encryption in PNG, WAV, AVI frames, Zero-Width text, and polyglot files.
- **O3:** encrypted `*.alh` containers (PBKDF2 or recipient public key) with Anti Zip-Slip.
- **O4:** secure in-app chat "without relying on third-party servers".

## 5. Scope (§1.4)
In: RSA 2048/3072/4096; envelopes; five carriers with MSE/PSNR/SSIM/BER; containers; in-app chat; SQLite audit log; Windows + Android.
Out: kernel-level/anti-malware protection; IP obfuscation (Tor/VPN); enterprise PKI.

## 6. Methodology (§1.5, §1.5.1)
Iterative and incremental: (1) analysis and standards selection, (2) architectural design, (3) implementation, (4) testing and standard evaluation, with a feedback loop. Feasibility: technical (Table 1-2 names the **Python** `cryptography` library and Pillow), economic, operational, security/legal.

## 7. Related work (§2.2.1–2.2.4)
Studies: Tiwari & Gangurde 2020 [10] (AES + pixel-locator LSB; PSNR 44.57–48.35 dB), AlSabhany et al. 2020 [9] (audio review, 134 papers), Kunhoth et al. 2023 [8] (video review), Bayesh et al. 2026 [11] (chaotic AES + QR + ElGamal), Joshi & Bhand 2026 [21] (fuzzy-adaptive LSB + Argon2id + AES-GCM), Alsop et al. 2024 [22] (ARSecure), Kabetta et al. 2011 [23] (RSA + CSS whitespace).
Systems: Signal [6][7][24][25], Cryptomator [14][26][27], OpenStego [13][28], GnuPG [12]. Tables 2-3 and 2-4 compare them.

## 8. Research gap (§2.2.5)
No single reviewed tool combines (1) public-key encryption with a digital signature, (2) pre-encrypted steganography in more than one medium, and (3) local encrypted containers. Contribution axes: unified workflows; mandatory encrypt-then-embed; unified `*.alh` format with Anti Zip-Slip; a five-part verification framework (functional, security, stego quality, performance, cross-platform).

## 9. Functional requirements (§3.4) — 34 items
FR-01..06 keys (FR-06 Could), FR-07..12 messaging (FR-12 Should), FR-13..20 + FR-34 steganography (FR-17, FR-20, FR-34 Should), FR-21..25 containers (FR-25 Could), FR-26..29 chat (FR-28, FR-29 Should), FR-30..33 audit and settings (FR-31, FR-32 Should; FR-33 Could).

## 10. Non-functional requirements (§3.5, Table 3-8) — 13 items
NFR-01 encryption strength, 02 secure randomness, 03 determinism of integrity, 04 privacy/no telemetry, 05 performance (PBKDF2 0.2–0.8 s; >50 MB/s), 06 stego quality (PSNR >40 dB, SSIM ≥0.98), 07 recovery accuracy (BER = 0), 08 ease of use (≤3 steps), 09 cross-platform compatibility (100%), 10 reliability (temp file + rename), 11 maintainability (modular, versioned formats), 12 offline operation, 13 portability (Win 10/11 x64, Android 10+).

## 11. Use cases (§3.6–3.7, Tables 3-9..3-19)
UC-01 keys, UC-02 import/export public key (alt 4b: duplicate fingerprint → confirm), UC-03 encrypt and sign, UC-04 decrypt and verify, UC-05 hide (alt 4a: capacity), UC-06 extract (alt 4a: recompressed channel), UC-07 create container, UC-08 open/restore, UC-09 chat (alt 2a: peer offline → envelope), UC-10 audit log. Actors: User (primary), Remote Peer (secondary).

## 12. Diagrams and models
Fig. 1-1 architecture; Fig. 1-2 methodology; Fig. 2-1 key roles; Fig. 2-2..2-6 pillar flows; Fig. 3-1 use cases; Table 3-20 RTM (§3.8); Fig. 3-2 conceptual classes (KeyIdentity, CryptoCore, Envelope, StegoEngine, Container, ChatSession, AuditLog); Table 3-21 threat model (§3.10); Fig. 3-3..3-5 DFD (Gane–Sarson); Fig. 3-6 + Table 3-24 SQLite (6 tables); Fig. 3-7..3-15 UI prototypes (static designs, §3.13).

## 13. Security mechanisms (§2.1.1, Table 2-1)
AES-256-GCM (random 12-byte nonce, 128-bit tag, header in AAD); RSA-OAEP-SHA256 key wrapping; RSA-PSS-SHA256 signatures; PBKDF2-HMAC-SHA256 100,000 iterations, 16-byte salt; SHA-256 fingerprints over SPKI DER; private key as encrypted PKCS#8 (FR-02); fingerprint verification; replay protection by id + timestamp; Anti Zip-Slip.

## 14. Testing methodology and results
The documentation defines measurement criteria (Table 3-8) and the five-part framework (§2.2.5.3). It states explicitly that **values are targets, not measurements** (§2.1.3.4) and that results belong to Chapter 6, which is not written. Actual results therefore come only from the repository tests and from this review (see `TEST_SCENARIOS.xlsx`).

## 15. Limitations, assumptions and constraints (§3.15, Table 3-21)
Assumptions: trusted fingerprint exchange; uncompromised device; user keeps password (no recovery). Constraints: platforms recompress media; Zero-Width characters may be stripped; chat needs both parties online; no lossy carriers (JPEG/MP3). Threat-model residual limits per threat.

## 16. Future work
Not stated as a dedicated section (Chapter 7 unwritten). Implicit: Chapters 4–7, comparison of stego results (Table 3-25), chat storage key (settled later in code). The reference folder also contains post-quantum papers (arXiv 2602.16922, 2604.06942) usable as future-work references.

## 17. Documentation ↔ implementation inconsistencies
| # | Documentation | Implementation | Classification |
|---|---|---|---|
| D1 | §1.5.2 Table 1-2: Python `cryptography` + Pillow | Rust core (RustCrypto) + Flutter UI, same algorithms | Documentation outdated (CLAUDE.md §4 records the decision) |
| D2 | FR-26, O4, §2.1.5, §2.1.5.2: direct, "no intermediary server" | iroh 1.x: direct path (LAN / NAT hole punching) with fallback through the public n0 relay; n0 discovery services | Wording inaccurate: the relay forwards encrypted QUIC packets, stores and reads nothing |
| D3 | FR-21: compress "in memory"; 200 MB limit | Streaming container format v2, 1 MiB chunks, 5 GiB | Implementation extended; update text ready in `docs/v12_container_update.md` |
| D4 | NFR-05: PBKDF2 100k in 0.2–0.8 s | Measured 0.011 s (release, dev machine) | Lower bound not met; iteration count fixed by the documentation |
| D5 | §2.1.2.3 recipient order: format → signature → unwrap → GCM | format → known sender → signature → my fingerprint present → unwrap → GCM | Consistent extension |
| D6 | §2.1.5 step 2: protect session key with OAEP per message | One OAEP wrap per session (hello); each message GCM + PSS (matches FR-27) | Wording ambiguity |
| D7 | Table 3-25: chat storage key deferred | Random 32-byte key wrapped with own public key in `setting.chat_storage_key.<fp>` | Settled in implementation |
| D8 | Table 3-24 | Extra column `contact.endpoint_id` | Implementation extension |
| D9 | §2.1.3.3: "24-bit RGB PNG" | RGB8 and RGBA8 accepted, alpha untouched | Implementation extension |
| D10 | Steganography of text or file | Text, file, or folder; gzip flag 0x80 | Implementation extension |
| D11 | FR-33 bilingual UI (Could) | Arabic only (PLAN 10.10 optional) | Documented but not implemented |
| D12 | NFR-09: 100% cross-platform exchange | `docs/test_matrix.md` exists but is empty | Not verified (evidence missing) |
| D13 | FR-25 delete originals (Could) | Windows only, password mode only | Partially implemented |
| D14 | FR-02 key derived by PBKDF2 | PBES2 = PBKDF2-HMAC-SHA256 100k + AES-256-CBC inside PKCS#8 | Consistent; CBC is part of the PKCS#5 scheme |
| D15 | Fig. 3-6: "index (operation_type, occurred_at) for filtering by type and date (FR-31)" | `store.rs` creates no index; filtering works without it | Documented but not implemented (performance only) |
| D16 | Fig. 2-2 sender order: 2 content encryption → 3 key wrapping | `envelope.rs::seal` wraps first, because the wrapped keys are in the header that GCM authenticates as AAD | Order differs; same envelope parts |
| D17 | Figure labels: Fig. 2-2 "Section 2.3.2 / 2.3.3", Fig. 2-3 "2.4.1 / 2.4.2", Fig. 2-5 "2.5.1 / 2.5.2" | The text sections are 2.1.2.2 / 2.1.2.3, 2.1.3.1 / 2.1.3.2, 2.1.4.1 / 2.1.4.2 | Documentation-internal: stale section numbers inside the figures |
| D18 | The documentation never names the transport (iroh), relays, NAT traversal or address lookup | `net.rs` uses `presets::N0`: n0 DNS/pkarr publisher and resolver (relay address only by default) + default n0 relays; 20 s connect timeout; no automatic reconnection | Undocumented implementation detail (extends D2) |
| D19 | FR-28 / Fig. 2-6 step 9: verification status "for each message (verified / unverified)" | Status = the contact's manual fingerprint check (`contact.verified`); a message whose signature fails is rejected, not shown as unverified | Interpretation; stricter than the wording |
