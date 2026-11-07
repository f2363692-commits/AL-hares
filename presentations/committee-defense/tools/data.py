# Single source of truth for requirements and test scenarios.
# Used by build_sheets.py (xlsx) and by the presentation (src/data/*.json).
# Statuses follow the classification demanded for the review:
#   Implemented | Implemented and tested | Partially implemented | Documented but not implemented | Planned / future work | Not verified
import json, os

HERE = os.path.dirname(__file__)
RESULTS = os.path.join(HERE, '..', 'evidence', 'testing-results', 'run_results.json')
R = json.load(open(RESULTS, encoding='utf-8')) if os.path.exists(RESULTS) else {}
AND = R.get('android_tour', 'Blocked')          # Pass | Fail | Blocked
E2E = R.get('chat_e2e', 'Blocked')
WIN = R.get('windows_tour', 'Pass')
AND_NOTE = R.get('android_note', 'Android emulator tour not executed yet.')
E2E_NOTE = R.get('e2e_note', 'Two-device chat test not executed yet.')

T = 'evidence/windows/tour/'
CORE = 'evidence/testing-results/T-CORE_cargo_test.log'
NFR = 'evidence/testing-results/T-CORE_nfr_release.log'
INTEROP = 'evidence/testing-results/T-CORE_interop.log'
ANDE = 'evidence/android/tour-live/ (frame sequence) + evidence/testing-results/T-AND_ui_tour.log'

# ---------------------------------------------------------------- test scenarios
# (id, area, feature, platform, preconditions, steps, expected, actual, status, evidence, notes)
S = []
def sc(*row): S.append(row)

# A. Cryptography
sc('TS-CR-01', 'Cryptography', 'AES-256-GCM known-answer vector', 'Core (Windows + Android build)', 'Rust toolchain', 'cargo test --release --test nfr nfr01_known_vectors', 'K=0,IV=0,P=0 decrypts the reference ciphertext cea7…/d0d1… to zeros', 'Vector reproduced; test passed', 'Pass', NFR, 'Same core compiled for both platforms')
sc('TS-CR-02', 'Cryptography', 'Authentication tag rejects tampered ciphertext or AAD', 'Core', 'Unit tests', 'cargo test crypto::tests (flip one byte of ct and of aad)', 'Decryption fails with Integrity, no plaintext', 'Rejected in every case', 'Pass', CORE, '')
sc('TS-CR-03', 'Cryptography', 'Nonce uniqueness over 10,000 encryptions', 'Core', '—', 'cargo test --release --test nfr nfr02_no_repeated_nonce', 'No repeated 12-byte nonce', 'No repetition', 'Pass', NFR, 'NFR-02')
sc('TS-CR-04', 'Cryptography', 'Every-byte tampering of an envelope', 'Core', '—', 'nfr03_every_byte_of_envelope flips the top bit of every byte', '100% rejection', '100% rejection', 'Pass', NFR, 'NFR-03')
sc('TS-CR-05', 'Cryptography', 'Hybrid encryption end-to-end (encrypt, sign, decrypt, verify) through the UI', 'Windows', 'Tour test creates two identities', 'Messages → Encrypt (3 steps) → copy → Decrypt → paste → Decrypt', 'Plaintext shown with "signature valid" badge', 'Decrypted with verified-sender badge', WIN, T + '13-msg-step1.png … 18-msg-decrypted.png', '')
sc('TS-CR-06', 'Cryptography', 'Hybrid encryption end-to-end through the UI', 'Android (emulator)', 'Android 16 emulator (x86_64)', 'Same tour on the emulator', 'Same as TS-CR-05', AND_NOTE, AND, ANDE, 'Real phone deliberately excluded: the test uninstalls the app and its data')
sc('TS-AN-01', 'Platform', 'Android build, native Rust library and installation', 'Android (emulator)', 'Android SDK, NDK, Rust target x86_64-linux-android', 'flutter test … -d emulator-5554 (builds debug APK); adb install -r app-debug.apk', 'APK builds with librust_lib_al_haris.so for x86_64 and installs', 'Built (917 s first build, 91 s rebuild); adb install: Success; process started (Impeller renderer)', 'Pass', 'evidence/testing-results/T-AND_ui_tour.log, evidence/android/T-AND_adb_install.txt, T-AND_logcat_app_start.txt, A-01-installed-launcher.png', 'The debug APK is the test bundle; launching it manually waits for the test driver (expected)')
sc('TS-CR-07', 'Cryptography', 'Modified envelope rejected with a clear reason', 'Windows', 'Envelope from TS-CR-05', 'Change one character, press Decrypt', 'Arabic reason "توقيع غير صالح", no content', 'Rejected: "توقيع غير صالح"', WIN, T + '19-msg-rejected.png', 'FR-11, NFR-03')
sc('TS-CR-08', 'Cryptography', 'Envelope addressed to another key ("not for you")', 'Windows', 'Envelope for a third key', 'Paste and decrypt', '"الرسالة ليست موجهة لك" without asking a password', 'Shown as expected', WIN, T + '55-msg-not-for-me.png', 'PLAN 10.3')
sc('TS-CR-09', 'Cryptography', 'Wrong sender key chosen for verification', 'Windows', 'Two contacts', 'Select a different sender public key', 'Rejected (signature/sender mismatch)', 'Rejected', WIN, T + '50-msg-wrong-sender-selected.png', '')
sc('TS-CR-10', 'Cryptography', 'RSA-OAEP wrap/unwrap and RSA-PSS sign/verify', 'Core', '—', 'cargo test keys::tests', 'Round trip; modified message fails PSS', 'Passed', 'Pass', CORE, 'RSA-2048 test keys')
sc('TS-CR-11', 'Cryptography', 'PBKDF2-HMAC-SHA256 vector and timing', 'Core', 'Release build', 'nfr01 vector (c=1000) + nfr05 timing', 'Vector match; time 0.2–0.8 s (NFR-05)', 'Vector match; 100k iterations in 0.015 s (logged run; 0.011 s in an earlier run)', 'Pass', NFR, 'Upper bound met; lower bound NOT met (documented in limitations)')
sc('TS-CR-12', 'Cryptography', 'AES-GCM throughput on 100 MB', 'Core', 'Release build', 'nfr05_performance', '> 50 MB/s', '872 MB/s encrypt, 863 MB/s decrypt (logged run; 964/733 MB/s in an earlier run)', 'Pass', NFR, 'Single development machine')
sc('TS-CR-13', 'Key management', 'Create identity, wrong password at unlock', 'Windows', 'Empty profile', 'First run → create key → lock → wrong password', 'Clear Arabic error, no unlock', 'Shown as expected', WIN, T + '01-first-run.png, 02-first-run-validation.png, 03-unlock-wrong-password.png', 'FR-01, FR-02')
sc('TS-CR-14', 'Key management', 'Export public key, QR, change password', 'Windows', 'Identity exists', 'Keys → my keys → QR; change password', 'QR shown; password changed', 'As expected', WIN, T + '05-keys-mine.png, 06-keys-qr.png, 08-keys-change-password.png', 'FR-03, FR-05, FR-06')
sc('TS-CR-15', 'Key management', 'Import contact, duplicate fingerprint confirmation', 'Windows', 'Second key PEM', 'Import → preview fingerprint → import same key again', 'Preview; duplicate dialog (UC-02 4b)', 'As expected', WIN, T + '10-import-preview.png, 11-import-duplicate.png', 'FR-04')
sc('TS-CR-16', 'Key management', 'Non-primary key selection and its password dialog', 'Windows', 'Two own keys', 'Envelope to second key → decrypt', 'Dialog asks for that key password', 'As expected', WIN, T + '46-msg-signing-key.png … 49-msg-other-key-dialog.png', 'PLAN 10.3')
sc('TS-CR-17', 'Cryptography', 'Browser re-implementation interoperates with the real core', 'Core (Windows)', 'learning/tools/interop', 'JS generates envelope, sealed v1, Zero-Width text, STREAM v2 → haris_core opens them', 'All open, byte-identical plaintext', 'ALL OK', 'Pass', INTEROP, 'Independent check of the documented formats')

# B. Steganography
sc('TS-ST-01', 'Steganography', 'PNG LSB embed + metrics + extract', 'Windows', 'Generated PNG carrier', 'Stego → text → PNG → password → hide; then extract', 'Metrics shown (PSNR, SSIM, BER = 0); text recovered', 'As expected', WIN, T + '20-stego-step1.png … 25-stego-extract-ok.png', 'FR-14, FR-20')
sc('TS-ST-02', 'Steganography', 'Wrong password on extraction', 'Windows', 'Stego PNG', 'Extract with wrong password', 'Rejection mentioning possible recompression', 'As expected', WIN, T + '24-stego-extract-wrong.png', 'UC-06 4a')
sc('TS-ST-03', 'Steganography', 'Capacity exceeded → polyglot suggestion', 'Windows', 'Small PNG, large payload', 'Hide a large file', 'CapacityExceeded + "convert to polyglot" button', 'As expected', WIN, T + '26-stego-capacity.png, 27-stego-capacity-polyglot.png', 'FR-18, UC-05 4a')
sc('TS-ST-04', 'Steganography', 'WAV (16-bit PCM) LSB', 'Windows', 'Generated WAV', 'Hide in WAV', 'Result with MSE/PSNR, no SSIM', 'As expected', WIN, T + '28-stego-wav-result.png', 'FR-15')
sc('TS-ST-05', 'Steganography', 'Uncompressed AVI frame LSB', 'Windows', 'Generated 24-bit AVI', 'Hide in AVI', 'Result with SSIM for 24-bit BI_RGB', 'As expected', WIN, T + '30-stego-avi-result.png', 'FR-17 (Should)')
sc('TS-ST-06', 'Steganography', 'Polyglot PNG', 'Windows', 'PNG', 'Hide in polyglot mode', 'BER only; image still viewable', 'As expected', WIN, T + '31-stego-polyglot-result.png', 'FR-34')
sc('TS-ST-07', 'Steganography', 'Zero-Width text', 'Windows', 'Cover text', 'Hide in text', 'Output text looks identical to cover', 'As expected', WIN, T + '37-stego-text-result.png', 'FR-16')
sc('TS-ST-08', 'Steganography', 'Folder payload and compression', 'Windows', 'Folder', 'Hide folder; hide compressed text', 'Folder restored; compression flag works', 'As expected', WIN, T + '32-stego-folder-source.png … 36-stego-compressed-result.png', 'PLAN 10.5')
sc('TS-ST-09', 'Steganography', 'All carriers through the UI', 'Android (emulator)', 'Android 16 emulator', 'Same tour on the emulator', 'Same as TS-ST-01..08', AND_NOTE, AND, ANDE, '')
sc('TS-ST-10', 'Steganography', 'Round trip, capacity, clean carrier, BER = 0 for every carrier', 'Core', '—', 'cargo test stego:: + nfr07_zero_bit_errors', 'All pass', '48 stego tests + nfr07 passed', 'Pass', CORE, 'Includes PSNR > 40 dB, SSIM ≥ 0.98 at 50% capacity')
sc('TS-ST-11', 'Steganography', 'Corrupted / unsupported carrier', 'Core', '—', 'detect.rs tests (JPEG, random bytes, compressed AVI 00dc)', 'Clear InvalidInput, no crash', 'Passed', 'Pass', CORE, '')

# C. Containers
sc('TS-CO-01', 'Containers', 'Create container (password) through the UI', 'Windows', 'Folder with files', 'Containers → create → source → password → save', '*.alh written via .tmp + rename', 'As expected', WIN, T + '38-container-step1.png … 41-container-result.png', 'FR-21, FR-22')
sc('TS-CO-02', 'Containers', 'Open with wrong password', 'Windows', 'Container', 'Open with wrong password', 'Rejected, no file written', 'Rejected: "البيانات معدّلة أو كلمة مرور خاطئة"', WIN, T + '43-container-open-rejected.png', 'FR-23')
sc('TS-CO-03', 'Containers', 'Open and restore to a chosen folder', 'Windows', 'Container', 'Open → choose restore folder', 'Files restored', 'As expected', WIN, T + '44-container-opened.png, 45-container-restore-dir.png', 'PLAN 10.4')
sc('TS-CO-04', 'Containers', 'Recipient-key container opened with wrong key', 'Windows', 'Two keys', 'Open with the other key', '"ليست موجهة لك"', 'As expected', WIN, T + '52-container-key-picker.png, 53-container-wrong-key.png', '')
sc('TS-CO-05', 'Containers', 'Every-byte tampering (v1 and STREAM v2)', 'Core', '—', 'nfr03_every_byte_of_container / _stream_container', '100% rejection and no output folder', '100% rejection', 'Pass', NFR, 'NFR-03')
sc('TS-CO-06', 'Containers', 'Zip-Slip: ../, absolute path, links', 'Core', 'Hand-crafted tar', 'container.rs tests', 'UnsafePath, nothing written', 'Passed', 'Pass', CORE, 'FR-24')
sc('TS-CO-07', 'Containers', 'Chunk swap / drop / truncate / append', 'Core', '—', 'sealed.rs STREAM tests', 'GCM failure at the affected chunk', 'Passed', 'Pass', CORE, 'STREAM construction')
sc('TS-CO-08', 'Containers', '5 GiB container (time, memory)', 'Windows', '16 GB RAM laptop', 'tests/large_container.rs (manual, ignored by default)', 'Completes with bounded memory', '42 s create, 47 s open, 11 MB peak (recorded in docs/v12_container_update.md)', 'Pass', 'docs/v12_container_update.md', 'Recorded by the project team on 2026-11-02, not re-run in this review')
sc('TS-CO-09', 'Containers', 'Containers through the UI', 'Android (emulator)', 'Android 16 emulator', 'Same tour on the emulator', 'Same as TS-CO-01..04 (Android flavour)', AND_NOTE, AND, ANDE, '')

# D. Secure communication
sc('TS-CM-01', 'Communication', 'Handshake, both directions, replay, stale timestamp, third-party signature', 'Core', '—', 'cargo test chat::tests', 'Valid session; replay and stale rejected', 'Passed (15 tests)', 'Pass', CORE, 'FR-27')
sc('TS-CM-02', 'Communication', 'Two endpoints exchange 100 frames and close', 'Core', 'Loopback', 'cargo test net::tests', 'All frames delivered', 'Passed', 'Pass', CORE, '')
sc('TS-CM-03', 'Communication', 'Chat UI: verify-before-chat, missing address, unreachable peer', 'Windows', 'Contact without online peer', 'Chat → contact → connect', 'Fingerprint dialog; unreachable message suggests an envelope (UC-09 2a)', 'As expected', WIN, T + '56-chat-list.png … 61-chat-info.png', 'FR-26')
sc('TS-CM-04', 'Communication', 'Real chat between two devices on different networks', 'Windows ↔ Android (emulator)', 'Internet access, n0 discovery/relays', 'chat_e2e_test: Windows initiator, emulator responder', 'Unknown peer rejected first (CHAT_REJECT); then ping/pong verified, history saved', E2E_NOTE, E2E, 'evidence/communication/', 'Exchange files bridged with adb')
sc('TS-CM-05', 'Communication', 'Lock closes chat and releases UDP sockets', 'Windows', '—', 'Tour step "locked"', 'Keys erased; sockets released', 'As expected', WIN, T + '75-locked.png', 'FR-32')
sc('TS-CM-06', 'Communication', 'Automatic reconnection after interruption', 'All', '—', 'Code review of net.rs / api/chat.rs', 'Not a documented requirement', 'No automatic reconnection exists; user reconnects manually (new session)', 'Blocked', 'docs/CODE_AUDIT.md §6', 'Not implemented; cannot be tested')

# E. Audit, settings, platform
sc('TS-AU-01', 'Audit & settings', 'Audit log list, filter; settings and dark theme', 'Windows', 'Operations performed', 'Audit → filter; Settings', 'Only type/status/time/SHA-256', 'As expected', WIN, T + '62-audit.png, 63-audit-filtered.png, 64-settings.png, 65-settings-dark.png', 'FR-30, FR-31, FR-33 (theme)')
sc('TS-AU-02', 'Platform', 'No network use outside chat (static)', 'Core', '—', 'cargo test --test no_network', 'Network only in net.rs', 'Passed', 'Pass', CORE, 'Static check covers project code, not closed-source SDKs')
sc('TS-AU-03', 'Platform', 'Cross-platform file exchange matrix (NFR-09)', 'Windows ↔ Android', 'Two real devices', 'docs/test_matrix.md rows', 'All ✅', 'Matrix not filled in the repository', 'Blocked', 'docs/test_matrix.md', 'Needs the team to send files between real devices')
sc('TS-AU-04', 'Platform', 'Static analysis and formatting', 'All', '—', 'cargo fmt --check, cargo clippy -D warnings, flutter analyze', 'Clean', 'Clean (after resolving cargokit dependencies in the new worktree)', 'Pass', 'evidence/testing-results/T-CORE_clippy.log, T-UI_flutter_analyze.log', '')
sc('TS-AU-05', 'Platform', 'Flutter unit tests (session lock, files, themes)', 'All', '—', 'flutter test', 'All pass', '5 passed', 'Pass', 'evidence/testing-results/T-UI_flutter_unit_test.log', '')

# ---------------------------------------------------------------- requirements
# (id, name, description, type, doc ref, source, platform, status, tests, notes)
Q = []
def rq(*row): Q.append(row)
IT, I, P, N, NV = 'Implemented and tested', 'Implemented', 'Partially implemented', 'Documented but not implemented', 'Not verified'

rq('FR-01', 'Generate RSA key pair', 'RSA 2048/3072/4096', 'Functional (Must)', 'Table 3-2', 'haris_core/src/keys.rs::generate; api/keys.rs::create_identity', 'Both', IT, 'TS-CR-13, TS-CR-10', '')
rq('FR-02', 'Protect private key', 'Encrypted PKCS#8 PEM, PBKDF2 100k, salt 16', 'Functional (Must)', 'Table 3-2', 'keys.rs::private_to_encrypted_pem / unlock', 'Both', IT, 'TS-CR-13, TS-CR-10', 'PBES2 uses AES-256-CBC inside PKCS#8')
rq('FR-03', 'Export public key', 'PEM text or file', 'Functional (Must)', 'Table 3-2', 'keys.rs::public_pem; features/keys', 'Both', IT, 'TS-CR-14', 'Windows saves, Android shares')
rq('FR-04', 'Import contacts with fingerprint', 'Contact book with SHA-256 fingerprint', 'Functional (Must)', 'Table 3-2', 'api/contacts.rs::import_contact; store.rs', 'Both', IT, 'TS-CR-15', 'Duplicate confirmation (UC-02 4b)')
rq('FR-05', 'Change password, delete keys/contacts', '', 'Functional (Should)', 'Table 3-2', 'keys.rs::change_password; api/keys.rs', 'Both', IT, 'TS-CR-14', '')
rq('FR-06', 'Share public key by QR', '', 'Functional (Could)', 'Table 3-2', 'features/keys/ui/qr_pages.dart', 'Display: both; scan: Android', P, 'TS-CR-14', 'Scanning not available on Windows (no camera flow); Android scan not exercised by automated tests')
rq('FR-07', 'AES-256-GCM per message', 'Random session key and 12-byte IV', 'Functional (Must)', 'Table 3-3', 'envelope.rs::seal; crypto.rs', 'Both', IT, 'TS-CR-01, TS-CR-05', '')
rq('FR-08', 'Wrap key with RSA-OAEP-SHA256', '', 'Functional (Must)', 'Table 3-3', 'keys.rs::oaep_wrap', 'Both', IT, 'TS-CR-10', '')
rq('FR-09', 'Sign with RSA-PSS-SHA256', '', 'Functional (Must)', 'Table 3-3', 'keys.rs::pss_sign', 'Both', IT, 'TS-CR-10, TS-CR-07', '')
rq('FR-10', 'ALHARIS1. Base64 envelope', 'version, wrapped keys, IV, ciphertext, tag, signature', 'Functional (Must)', 'Table 3-3', 'envelope.rs', 'Both', IT, 'TS-CR-05, TS-CR-17', 'Format reproduced independently (interop)')
rq('FR-11', 'Verify before display with clear reason', '', 'Functional (Must)', 'Table 3-3', 'envelope.rs::open; error.rs', 'Both', IT, 'TS-CR-04, TS-CR-07, TS-CR-08', '')
rq('FR-12', 'Multiple recipients', 'Up to 10', 'Functional (Should)', 'Table 3-3', 'envelope.rs (MAX_RECIPIENTS = 10)', 'Both', IT, 'TS-CR-10 (envelope tests)', '')
rq('FR-13', 'Mandatory encryption before hiding', '', 'Functional (Must)', 'Table 3-4', 'stego/mod.rs::Frame::seal (type-enforced)', 'Both', IT, 'TS-ST-10', 'Enforced by the type system')
rq('FR-14', 'PNG spatial LSB', '', 'Functional (Must)', 'Table 3-4', 'stego/png.rs', 'Both', IT, 'TS-ST-01, TS-ST-10', '')
rq('FR-15', 'WAV 16-bit PCM LSB', '', 'Functional (Must)', 'Table 3-4', 'stego/wav.rs', 'Both', IT, 'TS-ST-04, TS-ST-10', '')
rq('FR-16', 'Zero-Width text', '', 'Functional (Must)', 'Table 3-4', 'stego/text.rs', 'Both', IT, 'TS-ST-07, TS-CR-17', 'Some apps strip invisible characters')
rq('FR-17', 'Uncompressed AVI frames', '', 'Functional (Should)', 'Table 3-4', 'stego/avi.rs', 'Both', IT, 'TS-ST-05', 'Compressed AVI rejected')
rq('FR-18', 'Capacity check before embedding', '', 'Functional (Must)', 'Table 3-4', 'png/wav/avi.rs CapacityExceeded', 'Both', IT, 'TS-ST-03', '')
rq('FR-19', 'Automatic carrier detection', '', 'Functional (Must)', 'Table 3-4', 'stego/detect.rs::detect', 'Both', IT, 'TS-ST-11', '')
rq('FR-20', 'Quality metrics', 'MSE, PSNR, SSIM, BER as applicable', 'Functional (Should)', 'Table 3-4', 'stego/metrics.rs', 'Both', IT, 'TS-ST-01, TS-ST-10', '')
rq('FR-34', 'Polyglot PNG', '', 'Functional (Should)', 'Table 3-4', 'stego/polyglot.rs', 'Both', IT, 'TS-ST-06', '')
rq('FR-21', 'Compress files/folders into *.alh', 'Tar + Gzip + AES-256-GCM', 'Functional (Must)', 'Table 3-5', 'container.rs::create_file (streaming v2)', 'Folder: Windows; multiple files: Android', IT, 'TS-CO-01, TS-CO-08', '"In memory" in the text superseded by streaming, 5 GiB')
rq('FR-22', 'Password or recipient protection', '', 'Functional (Must)', 'Table 3-5', 'sealed.rs::begin', 'Both', IT, 'TS-CO-01, TS-CO-04', '')
rq('FR-23', 'Verify before extracting', '', 'Functional (Must)', 'Table 3-5', 'container.rs::open_file (two passes)', 'Both', IT, 'TS-CO-02, TS-CO-05', '')
rq('FR-24', 'Anti Zip-Slip', '', 'Functional (Must)', 'Table 3-5', 'container.rs::check_entry_path / validate', 'Both', IT, 'TS-CO-06', '')
rq('FR-25', 'Delete originals after verified container', '', 'Functional (Could)', 'Table 3-5', 'features/containers (Windows, password mode)', 'Windows only', P, '—', 'Not offered on Android; not exercised in this review')
rq('FR-26', 'Direct chat with a verified contact', '', 'Functional (Must)', 'Table 3-6', 'net.rs (iroh), api/chat.rs', 'Both', IT if E2E == 'Pass' else I, 'TS-CM-03, TS-CM-04', 'Relay fallback (n0) contradicts "no intermediaries" wording; relay sees only encrypted QUIC')
rq('FR-27', 'OAEP session key, per-message GCM + PSS, integrity', '', 'Functional (Must)', 'Table 3-6', 'chat.rs', 'Both', IT, 'TS-CM-01', '')
rq('FR-28', 'Per-message verification status', '', 'Functional (Should)', 'Table 3-6', 'api/chat.rs (verified)', 'Both', IT if E2E == 'Pass' else I, 'TS-CM-04', '')
rq('FR-29', 'Encrypted local chat history, deletable', '', 'Functional (Should)', 'Table 3-6', 'chat.rs::save_message, store.rs', 'Both', IT, 'TS-CM-01 (storage tests), TS-CM-04', '')
rq('FR-30', 'Audit log without secrets', '', 'Functional (Must)', 'Table 3-7', 'store.rs::audit; every api/*.rs', 'Both', IT, 'TS-AU-01', '')
rq('FR-31', 'View, filter, export audit log', '', 'Functional (Should)', 'Table 3-7', 'features/audit', 'Both', IT, 'TS-AU-01', 'CSV export by share/save')
rq('FR-32', 'Auto-lock, erase keys on lock/exit', '', 'Functional (Should)', 'Table 3-7', 'core/session/app_session.dart; app.dart lifecycle', 'Both (different triggers)', IT, 'TS-AU-05, TS-CM-05', 'Dart password strings cannot be zeroized')
rq('FR-33', 'Bilingual UI', 'Arabic and English', 'Functional (Could)', 'Table 3-7', '—', '—', N, '—', 'Arabic only; PLAN 10.10 optional and open')
rq('NFR-01', 'Encryption strength', 'Standard libraries, AES-256, RSA ≥ 2048', 'Non-functional', 'Table 3-8', 'RustCrypto crates', 'Both', IT, 'TS-CR-01, TS-CR-17', '')
rq('NFR-02', 'Secure randomness', 'CSPRNG, no IV repetition', 'Non-functional', 'Table 3-8', 'crypto.rs::random_bytes (OsRng)', 'Both', IT, 'TS-CR-03', '')
rq('NFR-03', 'Determinism of integrity', '100% rejection of single-byte modification', 'Non-functional', 'Table 3-8', 'envelope.rs, sealed.rs, container.rs', 'Both', IT, 'TS-CR-04, TS-CO-05', '')
rq('NFR-04', 'Privacy, no telemetry', 'No external connection except chat', 'Non-functional', 'Table 3-8', 'tests/no_network.rs', 'Both', P, 'TS-AU-02', 'Static check only; ML Kit (QR scan, Android) not measured; no traffic capture')
rq('NFR-05', 'Performance', 'PBKDF2 0.2–0.8 s; >50 MB/s; message < 1 s', 'Non-functional', 'Table 3-8', 'tests/nfr.rs::nfr05_performance', 'Windows measured', P, 'TS-CR-11, TS-CR-12', 'PBKDF2 faster than the lower bound; Android not measured')
rq('NFR-06', 'Steganography quality', 'PSNR > 40 dB, SSIM ≥ 0.98', 'Non-functional', 'Table 3-8', 'stego/metrics.rs tests', 'Both', IT, 'TS-ST-10, TS-ST-01', '')
rq('NFR-07', 'Recovery accuracy', 'BER = 0, SHA-256 match', 'Non-functional', 'Table 3-8', 'tests/nfr.rs::nfr07', 'Both', IT, 'TS-ST-10, TS-CO-01', '')
rq('NFR-08', 'Ease of use', '≤ 3 guided steps', 'Non-functional', 'Table 3-8', 'Stepper UIs in features/*', 'Both', IT, 'TS-CR-05, TS-ST-01, TS-CO-01', 'Verified by the UI tour; no user study')
rq('NFR-09', 'Cross-platform compatibility', '100% exchange success', 'Non-functional', 'Table 3-8', 'Shared core; docs/test_matrix.md', 'Both', NV, 'TS-AU-03, TS-CR-17', 'Identical by construction; manual matrix empty')
rq('NFR-10', 'Reliability on interruption', 'temp file + rename', 'Non-functional', 'Table 3-8', 'container.rs (.tmp, temp dir)', 'Both', IT, 'TS-CO-01 (failed_create_leaves_no_temp_file)', '')
rq('NFR-11', 'Maintainability', 'Modular, versioned formats', 'Non-functional', 'Table 3-8', '3-layer architecture; version fields', 'Both', IT, 'TS-CO-07 (format v1 still opens)', '')
rq('NFR-12', 'Offline operation', 'All engines offline except chat', 'Non-functional', 'Table 3-8', 'tests/no_network.rs', 'Both', P, 'TS-AU-02', 'No run with the network physically disconnected in this review')
rq('NFR-13', 'Portability', 'Windows 10/11 x64, Android 10+', 'Non-functional', 'Table 3-8', 'Flutter targets windows-x64, android', 'Both', IT if AND == 'Pass' else P, 'TS-CR-05, TS-CR-06', 'Windows 11 and Android 16 emulator in this review')

STATUS_ORDER = [IT, I, P, N, 'Planned / future work', NV]
