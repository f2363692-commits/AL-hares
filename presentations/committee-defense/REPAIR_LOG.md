# Repair Log

## Summary
- **Confirmed defects in the Al-Haris application code: 0.** No file in `haris_core/`, `al_haris/lib/`, `al_haris/rust/` or the platform projects was modified by this review.
- **Recovery point:** commit `e9000c3` (last application commit) and `bb01ae6` (start of the committee-defense work). All work happened on the isolated branch `claude/elated-mclaren-43f3fa`; no separate repair branch was created because there was nothing to repair in the product.
- Issues found were in the **test environment** or in **this review's own tooling**; they are logged below so the results can be reproduced. Documentation inconsistencies and design limitations are listed separately: they are not defects and were **not** changed in code.

## Baseline (before any change)
| Check | Result | Evidence |
|---|---|---|
| `cargo fmt --check` | clean | `evidence/testing-results/T-CORE_fmt.log` |
| `cargo clippy --all-targets -- -D warnings` | 0 warnings | `T-CORE_clippy.log` |
| `cargo test` | 153 passed, 0 failed, 1 ignored (manual 5 GiB) | `T-CORE_cargo_test.log` |
| `cargo test --release --test nfr` | 7/7 passed | `T-CORE_nfr_release.log` |
| `flutter test` | 5 passed | `T-UI_flutter_unit_test.log` |
| Windows UI tour | passed, 75 screenshots | `T-WIN_ui_tour.log` |

## Issues

### ENV-01 — `flutter analyze` reported 72 errors in a fresh worktree
- **Description:** all 72 issues were in `al_haris/rust_builder/cargokit/build_tool` (generated, must not be edited).
- **Root cause:** the sub-package's dependencies had not been fetched in the new git worktree (`.dart_tool` missing). Not a code defect.
- **Affected files:** none.
- **Correction:** `dart pub get --offline` in `rust_builder/cargokit/build_tool` (environment only).
- **Security impact:** none.
- **Before / after:** 72 issues → `No issues found!` (`T-UI_flutter_analyze.log`).
- **Remaining concerns:** none; document that each new checkout needs `flutter pub get` for that sub-package.

### TOOL-01 — Android tour script silently failed to start
- **Description:** `tools/run_android_tour.ps1` exited immediately.
- **Root cause:** Windows PowerShell 5.1 read the UTF-8 (no BOM) script with Arabic text as ANSI.
- **Correction:** launch with PowerShell 7 (`pwsh`). Review tooling only.

### TOOL-02 — Flutter could not see the freshly booted emulator
- **Description:** `No supported devices found with name or id matching 'emulator-5554'`.
- **Root cause:** device discovery ran before the emulator was registered; `flutter test` does not accept `--device-timeout`.
- **Correction:** run `flutter devices --device-timeout 30` before `flutter test`. Review tooling only.

### TOOL-03 — Screen-capture loop blocked on a stuck `adb` call
- **Correction:** each `adb screencap` now runs with a 10 s timeout (`tools/capture_android.ps1`).

### ENV-02 — Android emulator stops responding during the integration test
- **Description:** on the Android 16 x86_64 emulator, the debug test APK builds and installs (`adb install: Success`, app process starts with Impeller), then the emulator becomes unresponsive (all `adb` commands hang). Reproduced twice, including after a cold boot with 4 GB RAM.
- **Root cause (assessment):** resource exhaustion in the emulator/host while running the debug build (the debug Rust library for x86_64 is ~438 MB). Not reproducible as an application defect; the same tour passes on Windows and the same Rust code passes all core tests.
- **Correction:** none applied to the product. Scenarios depending on the emulator tour are marked **Blocked** in `TEST_SCENARIOS.xlsx`; partial evidence (build, install, process start) is recorded as TS-AN-01.
- **Remaining concerns:** Android UI behaviour must still be verified on a real device or a stronger emulator host. Never run the integration test on a phone that holds real keys (it uninstalls the app with its data).

## Documentation inconsistencies (not defects — recommended edits to the documentation)
| ID | Location | Recommended change |
|---|---|---|
| DOC-1 | §1.5.2 Table 1-2 | Replace Python/Pillow with Rust (RustCrypto) + Flutter, same algorithms |
| DOC-2 | FR-26, O4, §2.1.5.2 | "no server stores or reads messages; iroh may forward encrypted QUIC packets through an n0 relay" |
| DOC-3 | FR-21 and every 200 MB mention | Insert `docs/v12_container_update.md` (streaming, 5 GiB) |
| DOC-4 | NFR-05 | Record the measured 0.011–0.015 s and either raise iterations or restate the criterion |
| DOC-5 | Table 3-24 / 3-25 | Add `contact.endpoint_id`; settle the chat storage key decision |

## Design limitations (documented, intentionally not changed)
No forward secrecy; one RSA key pair for OAEP and PSS; no origin signature on containers/stego; no automatic chat reconnection; Dart password strings not zeroizable; `rsa` advisory RUSTSEC-2023-0071. Changing any of these alters the protocol or formats and needs a documented design decision first.
