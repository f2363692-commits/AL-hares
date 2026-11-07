# Al-Haris — Committee Defense Package

Interactive 3D (Three.js / WebGL) presentation for the graduation committee, **in Arabic, right-to-left**, with verified evidence and an Arabic study guide. Algorithm, format and file names stay in their original form (AES-256-GCM, `envelope.rs`…), and the redrawn documentation diagrams keep the labels of the original English figures.

## Open the presentation

**Option A — double-click (no installation, works offline):**
open `dist/index.html` in Chrome, Edge or Firefox. Everything (Three.js, fonts, data) is bundled; evidence screenshots load from `../evidence/`.

**Option B — local server:**
```powershell
cd presentations\committee-defense
node serve.mjs        # then open http://localhost:5180/dist/index.html
```

### Controls
| Key / button | Action |
|---|---|
| → / ← (or «التالي» / «السابق») | Next / previous slide |
| F («ملء الشاشة») | Toggle fullscreen |
| R («إعادة العرض») | Reset the 3D camera |
| H («إخفاء الواجهة») | Toggle the presentation interface |
| Space («إيقاف مؤقت») | Pause / resume animations |
| Esc | Close an enlarged screenshot, or exit fullscreen |
| ↓ / ↑ | Next / previous step of the current scene |
| Home / End | First / last slide |
| Mouse | Drag = orbit · wheel = zoom · right-drag = pan · click = select (info panel) |
| «التسميات» / «التدفقات» / «الشبكة» | Layer visibility |
| Step bar (top of the scene) | «من البداية» · «الخطوة السابقة» · «تشغيل» / «إيقاف» · «الخطوة التالية» · «فحص» (real values of the current stage) |
| «الشكل الأصلي» | Shows the original documentation figure over the 3D redraw |
| Buttons inside the scene | Scene-specific actions (tamper, connection mode, chunk attacks…) |

### Requirements
Desktop or laptop with a WebGL 2 capable browser (Chrome/Edge 110+, Firefox 115+). Designed for 1920×1080 projectors; works from 1280×720 up. No network needed.

## Deliverables
| File | Content |
|---|---|
| `dist/` | Built presentation (43 slides), with the original documentation figures in `dist/figures/` |
| `Speaker_Notes_AR.docx` | Arabic study and rehearsal guide — glossary, then per slide: purpose, on screen, simple idea, why, how, role, step-by-step walkthrough of the 3D scene (same order as on screen), example, limits, script, committee Q&A, transition |
| `Cue_Cards_AR.docx` | Three-page Arabic cue cards for a quick glance: formal opening to memorise, the first ten minutes as timed points, one key line and reminders per remaining slide, rescue phrases and the closing |
| `REQUIREMENT_TRACEABILITY.xlsx` | 47 requirements → source → test → evidence, with status |
| `TEST_SCENARIOS.xlsx` | Test scenarios with steps, expected/actual result, Pass/Fail/Blocked, evidence |
| `REPAIR_LOG.md` | Defects found and repairs (with before/after) |
| `SLIDE_SOURCES.md` | Source of every slide claim, original figures with section and page |
| `SKILLS_USED.md` | Skills actually used |
| `docs/DOCUMENTATION_REVIEW.md` | Chapters 1–3 extracted; documentation ↔ code inconsistencies |
| `docs/CODE_AUDIT.md` | Architecture and per-module audit |
| `evidence/` | Real logs and screenshots (Windows tour, Android emulator captures, test logs) |

## Rebuild
```powershell
cd presentations\committee-defense
python -X utf8 tools\extract_doc.py       # use cases, data dictionary, figures from the original DOCX → src/data/doc.json, public/figures/
python -X utf8 tools\doc_ar.py            # Arabic translation of the extracted content → src/data/doc_ar.json (fails if any item is missing)
python -X utf8 tools\build_sheets.py      # spreadsheets + src/data/*.json
python -X utf8 tools\build_evidence.py    # prototype screenshot manifest
node build.mjs                            # dist/
python -X utf8 tools\build_notes.py       # Speaker_Notes_AR.docx
python -X utf8 tools\build_cue_cards.py   # Cue_Cards_AR.docx
npm test                                  # deck consistency checks
```
`node_modules` is not committed: run `npm install` once (three 0.169.0, esbuild 0.24.0, fontsource 5.1.0).

## Reproduce the evidence
```powershell
cd haris_core ; cargo fmt --check ; cargo clippy --all-targets -- -D warnings ; cargo test
cargo test --release --test nfr -- --nocapture
cd ..\al_haris ; flutter analyze ; flutter test
flutter test integration_test/ui_tour_test.dart -d windows --dart-define=SHOT_DIR=<folder>
pwsh presentations\committee-defense\tools\run_android_tour.ps1 -Device emulator-5554
```
**Warning:** `flutter test integration_test/...` on an Android device uninstalls the app **and its data** when it finishes. Use an emulator, never the phone that holds real keys. The scripts refuse any device that is not `emulator-*`.
