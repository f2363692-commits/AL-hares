# Al-Haris — Committee Defense Package

Interactive 3D (Three.js / WebGL) presentation for the graduation committee, with verified evidence and Arabic speaker notes.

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
| → / ← (or Next / Prev) | Next / previous slide |
| F (Fullscreen) | Toggle fullscreen |
| R (Reset view) | Reset the 3D camera |
| H (Hide UI) | Toggle the presentation interface |
| Space (Pause) | Pause / resume animations |
| Esc | Close an enlarged screenshot, or exit fullscreen |
| Home / End | First / last slide |
| Mouse | Drag = orbit · wheel = zoom · right-drag = pan · click = select (info panel) |
| Labels / Flows / Grid | Layer visibility |
| Buttons inside the scene | Scene-specific actions (tamper, step, attack, relay…) |

### Requirements
Desktop or laptop with a WebGL 2 capable browser (Chrome/Edge 110+, Firefox 115+). Designed for 1920×1080 projectors; works from 1280×720 up. No network needed.

## Deliverables
| File | Content |
|---|---|
| `dist/` | Built presentation (31 slides) |
| `Speaker_Notes_AR.docx` | Arabic speaking script — one section per slide, 9 parts each |
| `REQUIREMENT_TRACEABILITY.xlsx` | 47 requirements → source → test → evidence, with status |
| `TEST_SCENARIOS.xlsx` | Test scenarios with steps, expected/actual result, Pass/Fail/Blocked, evidence |
| `REPAIR_LOG.md` | Defects found and repairs (with before/after) |
| `SLIDE_SOURCES.md` | Source of every slide claim |
| `SKILLS_USED.md` | Skills actually used |
| `docs/DOCUMENTATION_REVIEW.md` | Chapters 1–3 extracted; documentation ↔ code inconsistencies |
| `docs/CODE_AUDIT.md` | Architecture and per-module audit |
| `evidence/` | Real logs and screenshots (Windows tour, Android emulator captures, test logs) |

## Rebuild
```powershell
cd presentations\committee-defense
python -X utf8 tools\build_sheets.py      # spreadsheets + src/data/*.json
python -X utf8 tools\build_evidence.py    # prototype screenshot manifest
node build.mjs                            # dist/
python -X utf8 tools\build_notes.py       # Speaker_Notes_AR.docx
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
