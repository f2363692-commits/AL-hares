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

## Original figures shown and redrawn (no undocumented element added)

| Figure | Caption | Section | Page | Slide | 3D redraw |
|---|---|---|---|---|---|
| Fig. 1-1 | The General Architecture of the Al-Haris System on Windows and Android | §1.5 | 8 | 11 | `src/data/diagrams.js` `architectureDiagram` |
| Fig. 2-1 | The Roles of the Keys and Algorithms in the Hybrid Encryption | §2.1.1.2 | 19 | — | not shown since the four-pillar redesign (shipped in `dist/figures/`) |
| Fig. 2-2 | The Workflow of Sending and Receiving a Message with Hybrid Encryption | §2.1.2.3 | 24 | 19 | pillar flow `src/slides/pillars.js` (order note: D16) |
| Fig. 2-3 | The Flow of Encryption, then Embedding and Extraction | §2.1.3.2 | 25 | 20 | pillar flow |
| Fig. 2-4 | The Carrier Media and the Corresponding Embedding Method for Each | §2.1.3.3 | 27 | — | not shown since the four-pillar redesign; its methods are named in the slide 20 panel |
| Fig. 2-5 | Creating the Encrypted Container and Opening It | §2.1.4.2 | 30 | 21 | pillar flow |
| Fig. 2-6 | The Secure Chat Workflow within a Direct Session between Two Devices | §2.1.5.1 | 31 | 22 | pillar flow (differences: D6, D19) |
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
| 1 | Title | DOC cover page (university, faculty, department, title in Arabic and English, supervisor, the five students' names as written there, 2026/2027); Arabic spellings of the names are transliterations |
| 2 | Introduction | DOC §1.1, §1.3, §2.1, Table 1-1 (p. 6); CODE `container.rs` (`MAX_CONTAINER_BYTES` 5 GiB); DOC-v12 |
| 3 | Problem Statement | DOC §1.2 (refs [6]–[14]) |
| 4 | Project Motivation | DOC §1.2.1 |
| 5 | Objectives | DOC §1.3; status from `REQUIREMENT_TRACEABILITY.xlsx`, `TEST_SCENARIOS.xlsx` (TS-CM-04) |
| 6 | Related Work | Team member's revised slide (adopted); DOC §2.2.1–2.2.3, Table 2-3 (p. 36) |
| 7 | Research Gap | Team member's revised slide (adopted); DOC §2.2.4–2.2.5, §2.2.5.1, §2.2.5.3, Table 2-4 (p. 38) |
| 8 | System Requirements | Team member's revised slide (adopted); DOC §3.2, §3.4, §3.5, Tables 3-2 … 3-8 (pp. 45–51); MoSCoW counts per module counted from Tables 3-2 … 3-7 (22 Must · 9 Should · 3 Could) |
| 9 | Use Case Diagram | DOC §3.3, §3.6, Fig. 3-1 (p. 52), Table 3-1 (p. 44), Table 3-9 (p. 53) |
| 10 | The Ten Use Cases | DOC §3.7, Tables 3-10 … 3-19 (pp. 54–62), verbatim via `src/data/doc.json` |
| 11 | General Architecture | DOC §1.5, Fig. 1-1 (p. 8); implementation note → slide 22 |
| 12 | Implementation Architecture | CODE `haris_core/src`, `al_haris/rust/src/api`, `al_haris/lib`; `docs/CODE_AUDIT.md` |
| 13 | Context Diagram | DOC §3.11, Fig. 3-3 (p. 66) |
| 14 | DFD Part One | DOC §3.11, Fig. 3-4 (p. 67), Tables 3-22, 3-23 (p. 68) |
| 15 | DFD Part Two | DOC §3.11, Fig. 3-5 (p. 67), Table 3-23 |
| 16 | Conceptual Class Diagram | DOC §3.9, Fig. 3-2 (p. 64); CODE module mapping |
| 17 | Local Database | DOC §3.12, Fig. 3-6 (p. 69), Table 3-24 (p. 69), Table 3-25 (p. 80); CODE `store.rs` (CREATE TABLE, `migrate`, `PRAGMA foreign_keys`), `chat.rs` (`storage_key`, `transport_key`); findings D7, D8, D15 |
| 18 | Methodology | DOC §1.5.1, Fig. 1-2; `PLAN.md`; git history |
| 19 | Pillar 1: Signed Encrypted Messages | DOC §2.1.2, Fig. 2-2 (p. 24), UC-03, UC-04, FR-07…FR-12; CODE `envelope.rs` (`seal`, `open`, `MAX_RECIPIENTS` = 10), `crypto.rs`, `keys.rs` (OAEP, PSS); TEST `T-CORE_interop.log`, `T-CORE_nfr_release.log` (nfr03); D16 |
| 20 | Pillar 2: Hiding after Encryption | DOC §2.1.3, Fig. 2-3 (p. 25), Fig. 2-4 (p. 27), UC-05, UC-06, FR-13…FR-20, FR-34; CODE `stego/mod.rs` (`Frame::seal`), `sealed.rs`, `stego/png.rs`, `stego/wav.rs`, `stego/text.rs`, `stego/polyglot.rs`, `stego/avi.rs`, `metrics.rs`; capacity card `src/slides/capacity.js` = `capacity_png` (w×h×3), `capacity_wav` (samples), `capacity_avi` (frame bytes), `/8 − MIN_OVERHEAD` (61), checked by `exact_capacity_formula`; walkthroughs `src/slides/stegowalk.js` (image, audio, video) = `Payload::encode`, `sealed::seal` (password mode), `Frame::seal`, then `png::embed` (R,G,B LSBs), `wav::embed` (LSB of each 16-bit sample, file order), `avi::embed` (LSB of each byte of `00db` frames, B,G,R byte order; `00dc` rejected); salt/nonce/ciphertext/tag shown as example values; TEST TS-ST-04, TS-ST-05, TS-ST-07 |
| 21 | Pillar 3: Encrypted Containers | DOC §2.1.4, Fig. 2-5 (p. 30), UC-07, UC-08, FR-21…FR-25; CODE `sealed.rs` (`StreamSealer`, `chunk_nonce`), `container.rs` (`MAX_CONTAINER_BYTES`, `check_entry_path`, `validate`, `create_file`, `open_file`); TEST TS-CO-06; DOC-v12 |
| 22 | Pillar 4: Direct Secure Chat | DOC §2.1.5, Fig. 2-6 (p. 31), UC-09, FR-26…FR-29; CODE `chat.rs` (hello/ack, replay check), `net.rs` (`CONNECT_TIMEOUT` 20 s), `api/chat.rs`, `chat_thread_page.dart` («إعادة الاتصال»); LIB iroh README ("Relay servers only forward encrypted packets"); TEST chat tests in `T-CORE_cargo_test.log`; D6, D19 — no full two-device session tested |
| 23 | Threats | DOC Table 3-21 (p. 65); TEST per shield (`nfr03_*`, TS-CO-06, TS-CM-01, TS-CR-09) |
| 24 | Prototype: Windows | TEST `evidence/windows/tour/`, `T-WIN_ui_tour.log` |
| 25 | Prototype: Android | TEST `evidence/android/`, `T-AND_ui_tour.log`, `run_results.json`; `REPAIR_LOG.md` ENV-02 |
| 26 | Limitations | `REPAIR_LOG.md`; `docs/DOCUMENTATION_REVIEW.md` §17 |
| 27 | Future Work | Proposals (not implemented) |
| 28 | Conclusion | Summary of slides 5, 8, 24, 25 |
| 29 | Questions | — |

## Simplifications (labelled on the slides)
- Slides 19–22 show each pillar as a short process flow (one node per step). The byte formats, chunk sizes and parameters are in the step text and in the original figure button, not drawn bit by bit.
