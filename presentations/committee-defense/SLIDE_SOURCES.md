# Slide Sources and References

Every claim in the presentation and in `Speaker_Notes_AR.docx` belongs to one of these source classes. Nothing is taken from a summary: the documented models are extracted from the DOCX by `tools/extract_doc.py`, the implementation claims cite the source files, and every measured value cites its log.

| Code | Class | Location |
|---|---|---|
| **DOC** | Academic documentation (original) | `docs/references/Al_Haris_Documentation_v11_EN1.docx` — sections, tables and figures with the page numbers of the document's own list of figures and tables |
| **DOC-v12** | Project update note | `docs/v12_container_update.md` (streaming containers, 5 GiB measurement) |
| **CODE** | Actual implementation | `haris_core/src/*`, `al_haris/rust/src/api/*`, `al_haris/lib/*` |
| **LIB** | Library source and documentation | iroh 1.4.1 (`README.md`, `src/lib.rs`, `src/endpoint/presets.rs`, `src/address_lookup/pkarr.rs`); rsa 0.9.10 (`src/pss.rs`) |
| **TEST** | Test evidence | `evidence/**` (logs, screenshots, `run_results.json`), `TEST_SCENARIOS.xlsx` |
| **STD** | Standards cited by the documentation | [2] FIPS 197 · [3] NIST SP 800-38D · [4] RFC 8017 · [5] NIST SP 800-132 · [19] FIPS 180-4 · [29] Gane–Sarson |
| **AR** | Arabic translation of DOC | `tools/doc_ar.py` → `src/data/doc_ar.json`: every use case, step, alternative, data-dictionary row, DFD symbol and store, figure caption and quoted paragraph is keyed to its original item; the build fails if one is missing. Slides show the translation with the source table and page |
| **LIVE** | Values computed in the browser while presenting | `src/lib/*` (educational AES, GCM, SHA-256, OAEP/PSS encodings; Al-Haris format re-implementation), each checked against WebCrypto or the standard's test vector |

## Original figures shown and redrawn (no undocumented element added)

| Figure | Caption | Section | Page | Slide | 3D redraw |
|---|---|---|---|---|---|
| Fig. 1-1 | The General Architecture of the Al-Haris System on Windows and Android | §1.5 | 8 | 11 | `src/data/diagrams.js` `architectureDiagram` |
| Fig. 2-1 | The Roles of the Keys and Algorithms in the Hybrid Encryption | §2.1.1.2 | 19 | 19 | step scene, same three columns |
| Fig. 2-2 | The Workflow of Sending and Receiving a Message with Hybrid Encryption | §2.1.2.3 | 24 | 20 | step scene (order note: D16) |
| Fig. 2-3 | The Flow of Encryption, then Embedding and Extraction | §2.1.3.2 | 25 | 27 | step scene |
| Fig. 2-4 | The Carrier Media and the Corresponding Embedding Method for Each | §2.1.3.3 | 27 | 27, 29 | step scenes |
| Fig. 2-5 | Creating the Encrypted Container and Opening It | §2.1.4.2 | 30 | 32 | step scene |
| Fig. 2-6 | The Secure Chat Workflow within a Direct Session between Two Devices | §2.1.5.1 | 31 | 33 | step scene (differences: D6, D19) |
| Fig. 3-1 | The Use Case Diagram of the Al-Haris System | §3.6 | 52 | 9, 10 | `usecaseDiagram` |
| Fig. 3-2 | The Conceptual Class Diagram | §3.9 | 64 | 16 | `classDiagram` |
| Fig. 3-3 | The Context Diagram (Level Zero) | §3.11 | 66 | 13 | `contextDiagram` |
| Fig. 3-4 | Level One DFD, Part One (Processes 1.0 to 4.0) | §3.11 | 67 | 14 | `dfd1Diagram` |
| Fig. 3-5 | Level One DFD, Part Two (Processes 5.0 and 6.0) | §3.11 | 67 | 15 | `dfd2Diagram` |
| Fig. 3-6 | The Logical Model of the Local Database (SQLite) | §3.12 | 69 | 17 | `erdDiagram` |

The original image files are copied byte for byte from the DOCX into `public/figures/` and shipped in `dist/figures/`; every diagram slide has an "Original figure" button that shows the original over the 3D view.

## Per-slide sources

| # | Slide | Sources |
|---|---|---|
| 1 | Title | DOC §1.1; TEST `T-CORE_cargo_test.log` (153 passed), `evidence/windows/tour/` (75 PNG); `REQUIREMENT_TRACEABILITY.xlsx` (47 rows) |
| 2 | Introduction | DOC §1.1, §1.3, §2.1, Table 1-1 (p. 6); CODE `container.rs` (`MAX_CONTAINER_BYTES` 5 GiB); DOC-v12 |
| 3 | Problem Statement | DOC §1.2 (refs [6]–[14]) |
| 4 | Project Motivation | DOC §1.2.1 |
| 5 | Objectives | DOC §1.3; status from `REQUIREMENT_TRACEABILITY.xlsx`, `TEST_SCENARIOS.xlsx` (TS-CM-04) |
| 6 | Related Work | DOC §2.2.1–2.2.3, Table 2-3 (p. 36) |
| 7 | Research Gap | DOC §2.2.4–2.2.5, Table 2-4 (p. 38) |
| 8 | System Requirements | DOC Tables 3-2 … 3-8 (pp. 45–50); `REQUIREMENT_TRACEABILITY.xlsx` |
| 9 | Use Case Diagram | DOC §3.3, §3.6, Fig. 3-1 (p. 52), Table 3-1 (p. 44), Table 3-9 (p. 53) |
| 10 | The Ten Use Cases | DOC §3.7, Tables 3-10 … 3-19 (pp. 54–62), verbatim via `src/data/doc.json` |
| 11 | General Architecture | DOC §1.5, Fig. 1-1 (p. 8); implementation note → slides 34–35 |
| 12 | Implementation Architecture | CODE `haris_core/src`, `al_haris/rust/src/api`, `al_haris/lib`; `docs/CODE_AUDIT.md` |
| 13 | Context Diagram | DOC §3.11, Fig. 3-3 (p. 66) |
| 14 | DFD Part One | DOC §3.11, Fig. 3-4 (p. 67), Tables 3-22, 3-23 (p. 68) |
| 15 | DFD Part Two | DOC §3.11, Fig. 3-5 (p. 67), Table 3-23 |
| 16 | Conceptual Class Diagram | DOC §3.9, Fig. 3-2 (p. 64); CODE module mapping |
| 17 | Local Database | DOC §3.12, Fig. 3-6 (p. 69), Table 3-24 (p. 69), Table 3-25 (p. 80); CODE `store.rs` (CREATE TABLE, `migrate`, `PRAGMA foreign_keys`), `chat.rs` (`storage_key`, `transport_key`); findings D7, D8, D15 |
| 18 | Methodology | DOC §1.5.1, Fig. 1-2; `PLAN.md`; git history |
| 19 | Roles of the Keys | DOC §2.1.1, Fig. 2-1 (p. 19), Table 2-1 (p. 17); CODE `keys.rs`, `crypto.rs`, `sealed.rs`; LIVE PBKDF2, RSA-2048 fingerprint |
| 20 | Hybrid Encryption | DOC §2.1.2.2–2.1.2.3, Fig. 2-2 (p. 24); CODE `envelope.rs` (`seal`, `open`, `MAX_RECIPIENTS`); LIVE envelope (re-implementation checked by `T-CORE_interop.log`); D16 |
| 21 | AES-256 Rounds | STD [2] Appendix C.3; DOC §2.1.1.3; LIVE `src/lib/aes.js` |
| 22 | AES-256-GCM | STD [3]; DOC §2.1.1.3, Eq. 2.1, 2.1.1; CODE `crypto.rs`; LIVE `src/lib/gcm.js` = WebCrypto; TEST `T-CORE_nfr_release.log` (nfr03) |
| 23 | PBKDF2 | STD [5]; DOC §2.1.1.6, Eq. 2.1.4; CODE `crypto.rs` (`PBKDF2_ITERATIONS`, `MIN_ITER`, `MAX_ITER`), `keys.rs` (PBES2); TEST `T-CORE_nfr_release.log` (0.015 s); LIVE HMAC chain = WebCrypto PBKDF2 (c = 3) |
| 24 | SHA-256 | STD [19]; DOC §2.1.1.7; CODE `crypto.rs`, `keys.rs`, `store.rs`; LIVE `src/lib/sha256.js` = WebCrypto |
| 25 | RSA-OAEP | STD [4] §7.1; DOC §2.1.1.4, Eq. 2.1.2; CODE `keys.rs` (`Oaep::new::<Sha256>`); LIVE `src/lib/rsapad.js`, decrypted by WebCrypto |
| 26 | RSA-PSS | STD [4] §9.1; DOC §2.1.1.5, Eq. 2.1.3; CODE `keys.rs` (`pss_sign` signs `sha256(msg)`); LIB rsa `pss.rs` (salt = digest size); LIVE signature verified by WebCrypto |
| 27 | Steganography Workflow | DOC §2.1.3.1–2.1.3.3, Fig. 2-3 (p. 25), Fig. 2-4 (p. 27), Table 2-2; CODE `stego/mod.rs` (`Payload`, `Frame::seal`), `sealed.rs`, `detect.rs`, `api/system.rs` (safe write) |
| 28 | Image LSB | DOC Eq. 2.1.5, Table 2-2; CODE `stego/png.rs`, `stego/mod.rs` (`bits_of`), `metrics.rs`; LIVE embed/extract/decrypt |
| 29 | Audio, Video, Polyglot | DOC §2.1.3.3, Fig. 2-4, §3.15.2; CODE `stego/wav.rs`, `stego/avi.rs`, `stego/polyglot.rs`; TEST TS-ST-04, TS-ST-05 |
| 30 | Zero-Width | DOC §2.1.3.3, §3.15.2; CODE `stego/text.rs`; TEST TS-ST-07; LIVE embed/extract/strip test |
| 31 | ALHARIS1. Envelope | CODE `envelope.rs` (`parse`, `seal`, `open`); DOC FR-10, FR-11; TEST `T-CORE_interop.log` |
| 32 | Containers | DOC §2.1.4, Fig. 2-5 (p. 30); CODE `sealed.rs` (`StreamSealer`, `chunk_nonce`), `container.rs` (`check_entry_path`, `validate`, `open_file`, `create_file`); DOC-v12 |
| 33 | Secure Chat | DOC §2.1.5, Fig. 2-6 (p. 31); CODE `chat.rs`, `api/chat.rs`; TEST chat tests in `T-CORE_cargo_test.log`; D6, D19; LIVE re-implementation (not cross-checked by the core) |
| 34 | iroh and the n0 Relay | CODE `net.rs`, `api/chat.rs`, `chat.rs` (`transport_key`), `Cargo.lock` (iroh 1.4.1); LIB iroh README ("Relay servers only forward encrypted packets … cannot read any traffic"), `lib.rs` (connection establishment), `presets.rs` (N0), `pkarr.rs` (relay-only publishing); DOC FR-26, Fig. 1-1, 2-6, 3-3, 3-5; TEST `net::tests` in `T-CORE_cargo_test.log`, `windows/tour/60-chat-unreachable.png`, TS-CM-04 (Blocked); D2, D18. Metadata visibility is an analysis of the forwarding model, not a measurement |
| 35 | Connection Modes | as slide 34; CODE constants `CONNECT_TIMEOUT` (20 s), `PATH_POLL` (2 s), `MAX_FRAME` (1 MiB), `wait_online(10 s)`, `chat_thread_page.dart` (labels "مباشر", "عبر مُرحّل", "غير متصل", reconnect banner) |
| 36 | Threats | DOC Table 3-21 (p. 65); TEST per shield (`nfr03_*`, TS-CO-06, TS-CM-01, TS-CR-09) |
| 37 | Prototype: Windows | TEST `evidence/windows/tour/`, `T-WIN_ui_tour.log` |
| 38 | Prototype: Android | TEST `evidence/android/`, `T-AND_ui_tour.log`, `run_results.json`; `REPAIR_LOG.md` ENV-02 |
| 39 | Testing | TEST `evidence/testing-results/*.log`, `TEST_SCENARIOS.xlsx`; DOC-v12 (5 GiB, recorded, not re-run) |
| 40 | Limitations | `REPAIR_LOG.md`; `docs/DOCUMENTATION_REVIEW.md` §17 |
| 41 | Future Work | Proposals (not implemented) |
| 42 | Conclusion | Summary of slides 5, 8, 39 |
| 43 | Questions | — |

## Educational simplifications (labelled on the slides)
- AES: one block, FIPS 197 test vector. Al-Haris never uses AES alone.
- GCM: 27-byte message with fixed demo inputs; real operations use a random nonce.
- PBKDF2: first three iterations shown individually; the full 100,000-iteration key is derived by WebCrypto.
- SHA-256: an 8-byte message (one block).
- OAEP / PSS: BigInt modular exponentiation in the browser on a real RSA-2048 key.
- Containers: 32-byte demo chunks and a text payload instead of tar.gz in 1 MiB chunks.
- iroh scene: one relay and one router per device.
