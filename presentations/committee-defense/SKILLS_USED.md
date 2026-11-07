# Skills and Tools Used

Only skills that were actually available in this Claude Code session are listed as used. "Read" means the skill's `SKILL.md` instructions were loaded before use.

| Skill / tool | Available | Instructions read | How it was used | Deliverable that benefited |
|---|---|---|---|---|
| `interactive-slides` | Yes | Yes | Navigation pattern (keyboard, click, touch), reduced-motion handling, slide structure. Its "ask and wait" discovery phase was **not** followed because the brief required autonomous execution. | Interactive 3D presentation |
| `anthropic-skills:frontend-design` | Yes | Yes | Design tokens (dark petrol stage, brass accent, semantic colour per cryptographic component), restrained motion, visual hierarchy for large screens. | Presentation styling |
| `anthropic-skills:docx` | Yes | Yes | Followed its guidance on headings, TOC and verification by rendering. Its preferred `docx` npm package was not installed and LibreOffice was unavailable, so the document was generated with `python-docx` (with explicit RTL `w:bidi`/`w:rtl`) and rendered for checking through Microsoft Word. | `Speaker_Notes_AR.docx` |
| `anthropic-skills:xlsx` | Yes | No | Not loaded; spreadsheets were generated directly with `openpyxl` (tables, frozen headers, status colouring). | Traceability and test-scenario workbooks |
| `parallax-threejs` plugin — Playwright MCP | Yes (MCP) | n/a (tool, not a skill) | Automated browser runs at 1920×1080: navigated all 43 slides, collected console/page errors, took screenshots for visual review. | Presentation QA |
| `parallax-threejs` — spector / threejs-devtools MCP | spector failed to connect | n/a | Not used. | — |
| `anthropic-skills:deep-research`, `academic-writing`, `citation-verification`, `paper-self-review` | Yes | No | Not used: all academic content came from the project documentation and its own reference list; no new external citations were introduced beyond well-known standards listed in `SLIDE_SOURCES.md`. | — |
| `anthropic-skills:verification-loop` | Yes | No | Not loaded; equivalent checks were run directly (`cargo fmt`, `clippy -D warnings`, `cargo test`, `flutter analyze`, `flutter test`, integration tests). | Test evidence |
| `data:create-viz`, `data:data-visualization`, `dataviz` | Yes | No | Not used; charts are Three.js scenes built for this deck. | — |
| `threejs-skills`, `science-visualiser`, `web-artifacts-builder`, `explain-diff`, `github-security-audit` | Not available in this session | — | — | — |

## Other tooling (not skills)
- Rust toolchain (`cargo`), Flutter 3.41.7, Android SDK emulator (Pixel 6 Pro, Android 16 x86_64), `adb screencap`.
- Node 22 + esbuild 0.24 + three 0.169 for the presentation build.
- Python 3.13 + `openpyxl` 3.1.5 + `python-docx` 1.2.0; pandoc (documentation text extraction); Pillow (contact sheets for review only).
- Microsoft Word 16 (COM) to render the Word document to PDF for visual verification.

## Second pass (original-source rebuild)
| Skill / tool | Used | How |
|---|---|---|
| `anthropic-skills:docx` (python-docx) | Yes | Rebuilt `Speaker_Notes_AR.docx` (RTL, glossary, per-step walkthrough, data dictionary); rendered through Word to PDF to check right-to-left layout |
| `parallax-threejs` Playwright MCP | Yes | Walked all 43 slides and every scene step; checked console errors and that every computed check (FIPS 197 vector, WebCrypto comparisons) reports a match; screenshots of the redrawn diagrams against the originals |
| lxml + zipfile (`tools/extract_doc.py`) | Yes | Extracted use cases, data dictionary, figure captions, sections and page numbers, and the original figure images directly from the DOCX |

