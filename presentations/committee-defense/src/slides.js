// The 31 committee slides. Each slide: html (left panel), scene (3D right panel), optional actions.
// Every factual claim is traceable in SLIDE_SOURCES.md (documentation §, source file, or evidence log).
import META from './slides.meta.json';
import REQ from './data/requirements.json';
import SCN from './data/scenarios.json';
import EVID from './data/evidence.json';
import { COLORS } from './lib/stage.js';
import { heroScene } from './scenes/hero.js';
import { layersScene } from './scenes/layers.js';
import { keyGraphScene } from './scenes/keygraph.js';
import { gcmScene } from './scenes/gcmflow.js';
import { aesScene } from './scenes/aesstate.js';
import { pbkdf2Scene } from './scenes/pbkdf2helix.js';
import { pipelineScene } from './scenes/pipeline.js';
import { bitPlaneScene } from './scenes/bitplanes.js';
import { wordTowerScene } from './scenes/wordtower.js';
import { chatScene } from './scenes/chatnet.js';
import { chunkScene } from './scenes/chunks.js';
import { layoutScene } from './scenes/layout3d.js';
import { ambientScene, gapMatrixScene, barsScene, threatScene, zwScene } from './scenes/extra.js';
import { gcmEncrypt } from './lib/gcm.js';
import { encryptBlock } from './lib/aes.js';
import { utf8, bitsOf, hex } from './lib/bytes.js';
import * as A from './lib/alharis.js';

const pill = (s) => `<span class="pill pill-${s.toLowerCase().replace(/[^a-z]+/g, '-')}">${s}</span>`;
const list = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
const src = (t) => `<p class="src">${t}</p>`;
const table = (h, rows) => `<table><thead><tr>${h.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const scen = (id) => SCN.scenarios.find((s) => s.id === id);

// ---------- deterministic demo inputs (real computations, not mock data)
function coverRGBA(w, h) {
  const d = new Uint8ClampedArray(w * h * 4);
  let seed = 7;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const n = (seed % 9) - 4;
    const sun = (x - 170) ** 2 + (y - 110) ** 2 < 900;
    const hill = y > 175 + Math.sin(x / 23) * 14;
    d[i] = Math.max(0, Math.min(255, (sun ? 255 : hill ? 46 : 22 + y * 0.8) + n));
    d[i + 1] = Math.max(0, Math.min(255, (sun ? 217 : hill ? 74 : 64 + y * 0.55) + n));
    d[i + 2] = Math.max(0, Math.min(255, (sun ? 138 : hill ? 58 : 90 + y * 0.1) + n));
    d[i + 3] = 255;
  }
  return d;
}

async function stegoFrame(text) {
  return A.frameSeal(A.payloadEncode(1, '', utf8(text)), { password: 'committee', iterations: 100_000 });
}

const S = {};

// 1 ---------------------------------------------------------------- Title
S.title = {
  html: () => `<div class="title-block">
    <p class="eyebrow">Graduation Project Defense · Cybersecurity</p>
    <h1>Al-Haris</h1>
    <p class="subtitle">A Serverless Security System for Encrypted Messaging, Steganography and File Protection</p>
    <p class="meta-line">Windows 10/11 (x64) and Android 10+ · one shared Rust security core · Flutter interface</p>
    <div class="kpis">
      <div><b>4</b><span>security pillars</span></div>
      <div><b>47</b><span>requirements traced (34 FR + 13 NFR)</span></div>
      <div><b>153</b><span>core tests passed</span></div>
      <div><b>75</b><span>real Windows UI screenshots</span></div>
    </div></div>`,
  scene: (el) => ambientScene(el, { title: 'الحارس · Al-Haris' }),
};

// 2 ---------------------------------------------------------------- Introduction
S.introduction = {
  html: () => `<p class="lead">Al-Haris protects data <b>in transit</b>, <b>hidden in media</b> and <b>at rest</b>, using standard algorithms executed locally on the user's device.</p>
    ${table(['Pillar', 'What it produces', 'Core algorithms'], [
      ['1 · Messaging', 'Portable signed envelope <code>ALHARIS1.</code> for any channel', 'AES-256-GCM · RSA-OAEP · RSA-PSS'],
      ['2 · Steganography', 'Encrypted payload hidden in PNG, WAV, AVI, text, polyglot', 'AES-256-GCM, then LSB / Zero-Width / append'],
      ['3 · Containers', 'Encrypted <code>*.alh</code> file/folder archive up to 5 GiB', 'PBKDF2 or RSA-OAEP · AES-256-GCM · tar.gz'],
      ['4 · Chat', 'Direct encrypted session between two devices', 'RSA-OAEP handshake · AES-GCM + RSA-PSS per message'],
    ])}
    <p>Contribution: <b>engineering integration</b> of NIST/IETF primitives into one tool — no new cryptographic algorithm is claimed.</p>
    ${src('Documentation §1.1, §1.3, §2.1; Table 1-1')}`,
  scene: (el) => heroScene(el),
  hint: 'Drag to orbit · click a pillar column for its slide',
};

// 3 ---------------------------------------------------------------- Problem
S.problem = {
  html: () => `<ol class="cards">
      <li><b>Identity-bound messaging.</b> Encrypted messengers protect content but may bind use to a registered identity; Signal requires a phone number able to receive SMS or a call.</li>
      <li><b>Visible encrypted communication.</b> Ciphertext hides <i>what</i> is said, not <i>that</i> something secret is being exchanged.</li>
      <li><b>Fragile standalone steganography.</b> Sequential LSB data can be recovered by collecting the least significant bits when it is not encrypted.</li>
      <li><b>Fragmented tools, exposed files at rest.</b> GnuPG, OpenStego and Cryptomator each cover one function; received files stay exposed on the device.</li>
    </ol>${src('Documentation §1.2 (refs [6]–[14])')}`,
  scene: (el) => ambientScene(el),
};

// 4 ---------------------------------------------------------------- Motivation
S.motivation = {
  html: () => `${list([
      '<b>Data sovereignty</b> — keys and plaintext never leave the device; no account, phone number or e-mail registration.',
      '<b>Defense in depth</b> — steganography lowers visibility; authenticated encryption keeps content unreadable and tamper-evident even if the carrier is discovered.',
      '<b>Channel freedom</b> — envelopes, media and containers travel over e-mail, chat apps or USB, between Windows and Android.',
      '<b>Authenticity</b> — GCM detects modification; RSA-PSS ties the message to the sender\'s key (with fingerprint verification).',
      '<b>One toolset</b> — messaging, hiding, containers and chat in a single application.',
    ])}${src('Documentation §1.2.1')}`,
  scene: (el) => ambientScene(el),
};

// 5 ---------------------------------------------------------------- Objectives
S.objectives = {
  html: () => `<p class="lead"><b>Main objective:</b> an integrated cross-platform (Windows/Android) platform for encrypted messaging, steganography and local file protection, with all cryptography executed locally per NIST and IETF standards.</p>
    ${table(['#', 'Specific objective', 'Status in the implementation'], [
      ['O1', 'Hybrid-encrypted, signed <code>ALHARIS1.</code> envelopes', pill('Implemented and tested')],
      ['O2', 'Mandatory pre-encryption before PNG/WAV/AVI/Zero-Width/polyglot hiding', pill('Implemented and tested')],
      ['O3', 'Encrypted <code>*.alh</code> containers with Anti Zip-Slip', pill('Implemented and tested')],
      ['O4', 'Secure in-app chat without third-party storage servers', SCN.scenarios.find((s) => s.id === 'TS-CM-04').status === 'Pass' ? pill('Implemented and tested') : pill('Implemented')],
    ])}${src('Documentation §1.3; status from REQUIREMENT_TRACEABILITY.xlsx')}`,
  scene: (el) => ambientScene(el),
};

// 6 ---------------------------------------------------------------- Related work
S.related = {
  html: () => `${table(['Work', 'Contribution', 'Limitation noted'], [
      ['Tiwari & Gangurde 2020 [10]', 'AES-256 + LSB with Fisher-Yates pixel locator; PSNR 44.57–48.35 dB', 'Images only; no AES mode or integrity stated'],
      ['AlSabhany et al. 2020 [9]', 'Systematic review of 134 audio-stego papers', 'Review, no tool'],
      ['Kunhoth et al. 2023 [8]', 'Survey of raw/compressed video steganography', 'Review, no tool'],
      ['Bayesh et al. 2026 [11]', 'Chaotic AES-128 + ElGamal + LSB in QR codes', 'Modified (non-standard) AES; no signature'],
      ['Joshi & Bhand 2026 [21]', 'Fuzzy adaptive LSB, Argon2id + AES-256-GCM', 'Pre-print; images only'],
      ['Signal [6][24]', 'E2E messaging, X3DH/PQXDH, Double Ratchet', 'Phone number; no stego or containers'],
      ['Cryptomator [14][26]', 'Client-side AES-GCM vaults for cloud storage', 'Not for local protection; not stego'],
      ['OpenStego [13]', 'RandomLSB + password AES', 'No public-key crypto, no signature, no audio'],
      ['GnuPG [12]', 'Public-key encryption and signatures', 'No steganography'],
    ])}${src('Documentation §2.2.1–2.2.3, Table 2-3')}`,
  scene: (el) => ambientScene(el),
};

// 7 ---------------------------------------------------------------- Research gap
const GAP_ROWS = ['Signal', 'Cryptomator', 'OpenStego', 'GnuPG', 'Al-Haris'];
const GAP_COLS = ['Portable envelope', 'Image stego', 'Audio/video stego', 'Text stego', 'Local containers', 'Signature + PKE', 'In-app chat'];
const GAP_CELLS = [
  [0, 0, 0, 0, 0, 2, 2],
  [0, 0, 0, 0, 1, 0, 0],
  [0, 2, 0, 0, 0, 0, 0],
  [2, 0, 0, 0, 1, 2, 0],
  [2, 2, 2, 2, 2, 2, 2],
];
S.gap = {
  html: () => `<p class="lead">No reviewed tool combines <b>(1)</b> public-key encryption with digital signatures, <b>(2)</b> pre-encrypted steganography in more than one medium, and <b>(3)</b> local encrypted containers.</p>
    ${list(['Steganography works rarely state an integrity mechanism or a signature.', 'Several rely on non-standard or unstated AES configurations.', 'Functions are spread across separate tools, which invites usage errors.'])}
    <p class="note">Cells for other tools show only what their official sources establish ("not stated" is not "absent"). The Al-Haris row reflects the <b>implemented and tested</b> state in this review.</p>
    ${src('Documentation §2.2.4–2.2.5, Table 2-4')}`,
  scene: (el) => gapMatrixScene(el, GAP_ROWS, GAP_COLS, GAP_CELLS),
};

// 8 ---------------------------------------------------------------- Requirements
S.requirements = {
  html: () => {
    const c = REQ.counts;
    const mods = [['Keys', 'FR-0[1-6]'], ['Messaging', 'FR-(0[7-9]|1[0-2])'], ['Stego', 'FR-(1[3-9]|20|34)'], ['Containers', 'FR-2[1-5]'], ['Chat', 'FR-2[6-9]'], ['Audit', 'FR-3[0-3]'], ['NFR', 'NFR-']];
    return `<p class="lead">34 functional (FR-01…FR-34) and 13 non-functional requirements (NFR-01…NFR-13), prioritised with MoSCoW.</p>
    ${table(['Classification (this review)', 'Count'], Object.entries(c).map(([k, v]) => [pill(k), v]))}
    <p class="note">"Implemented and tested" requires a linked scenario that was executed and passed; code existence alone counts as "Implemented".</p>
    ${table(['Not fully satisfied', 'Why'], REQ.requirements.filter((r) => r.status !== 'Implemented and tested').map((r) => [`<b>${r.id}</b> ${r.name}`, r.notes || r.status]))}
    ${src('REQUIREMENT_TRACEABILITY.xlsx (47 rows) · Documentation Tables 3-2 … 3-8')}`;
  },
  scene: (el) => {
    const groups = [['Keys', /^FR-0[1-6]$/], ['Messaging', /^FR-(0[7-9]|1[0-2])$/], ['Stego', /^FR-(1[3-9]|20|34)$/], ['Containers', /^FR-2[1-5]$/], ['Chat', /^FR-2[6-9]$/], ['Audit', /^FR-3[0-3]$/], ['NFR', /^NFR-/]];
    const col = { 'Implemented and tested': COLORS.tag, Implemented: COLORS.aad, 'Partially implemented': COLORS.key, 'Documented but not implemented': COLORS.fail, 'Not verified': COLORS.nonce };
    return barsScene(el, groups.map(([g, re]) => {
      const rs = REQ.requirements.filter((r) => re.test(r.id));
      return { group: g, parts: Object.keys(col).map((k) => ({ label: k, value: rs.filter((r) => r.status === k).length, color: col[k] })) };
    }), { scale: 0.55 });
  },
};

// 9 ---------------------------------------------------------------- Diagrams
S.diagrams = {
  html: () => `${table(['Use case', 'Actor', 'Pillar'], [
      ['UC-01 Generate and manage key pair', 'User', 'Keys'], ['UC-02 Import/export public key', 'User, Remote Peer', 'Keys'],
      ['UC-03 Encrypt and sign a message', 'User', '1'], ['UC-04 Decrypt and verify', 'User', '1'],
      ['UC-05 Hide data in a medium', 'User', '2'], ['UC-06 Extract hidden data', 'User', '2'],
      ['UC-07 Create container', 'User', '3'], ['UC-08 Open and restore container', 'User', '3'],
      ['UC-09 Secure in-app chat', 'User, Remote Peer', '4'], ['UC-10 View audit log', 'User', 'Audit'],
    ])}
    <p>Data stores: D1 keys and contacts · D2 files/containers · D3 encrypted chat log · D4 audit log · D5 settings (Gane–Sarson DFD). The scene shows the level-1 flow of UC-03/UC-04 as implemented.</p>
    ${src('Documentation §3.6–3.7, §3.11, Fig. 3-1, 3-3…3-5')}`,
  scene: (el) => {
    const p = pipelineScene(el, { camera: [0, 1, 25] });
    p?.build({
      columns: [
        { x: -8.5, title: 'Sender device (UC-03)', stages: [
          { id: 'a', t: 'User: text + recipients', c: COLORS.plain, info: 'Messaging page, 3 guided steps (NFR-08).' },
          { id: 'b', t: 'Bridge encrypt_message', c: COLORS.key, info: 'api/messaging.rs: reads contacts (D1), calls the core, writes MSG_ENCRYPT to D4.' },
          { id: 'c', t: 'envelope::seal', c: COLORS.cipher },
          { id: 'd', t: 'D4 audit_log', c: COLORS.aad, info: 'Only time, type, status (FR-30).' },
        ] },
        { x: 0, title: 'Any external channel', stages: [{ id: 'e', t: '"ALHARIS1." + Base64', c: COLORS.nonce, w: 5 }] },
        { x: 8.5, title: 'Recipient device (UC-04)', stages: [
          { id: 'f', t: 'Paste envelope', c: COLORS.plain },
          { id: 'g', t: 'Find sender in D1', c: COLORS.steel },
          { id: 'h', t: 'Verify PSS → unwrap → GCM', c: COLORS.sig },
          { id: 'i', t: 'Plaintext + verified badge', c: COLORS.tag },
        ] },
      ],
      links: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['c', 'e', COLORS.nonce], ['e', 'f', COLORS.nonce], ['f', 'g'], ['g', 'h'], ['h', 'i']],
    });
    p?.readout('<b>Click a stage</b> for the implementing module.');
    return p;
  },
};

// 10 ---------------------------------------------------------------- Architecture
S.architecture = {
  html: () => `<p class="lead">One repository, one shared security core, two platform builds — <b>not</b> two separate applications.</p>
    ${table(['Layer', 'Technology', 'Shared?'], [
      ['1 · Security core <code>haris_core</code>', 'Rust · RustCrypto (aes-gcm, rsa, pbkdf2, sha2) · rusqlite · iroh', 'Identical on both'],
      ['2 · Bridge <code>al_haris/rust/src/api</code>', 'flutter_rust_bridge 2.12 · opaque <code>UnlockedKey</code>', 'Identical on both'],
      ['3 · UI <code>al_haris/lib</code>', 'Flutter, Arabic RTL, light/dark', 'Shared code, platform branches'],
    ])}
    <h3>Platform-specific behaviour (UI layer only)</h3>
    ${list(['Windows: folder selection, chosen restore folder, save-as, delete originals (FR-25, password mode), lock on window close.', 'Android: multiple-file selection, app-folder restore + share, QR scanning with camera, lock on resume after timeout, INTERNET/CAMERA permissions.'])}
    ${src('docs/CODE_AUDIT.md §1 · CLAUDE.md §3 · NFR-11')}`,
  scene: (el) => layersScene(el),
};

// 11 ---------------------------------------------------------------- Methodology
S.methodology = {
  html: () => `<p class="lead">Iterative and incremental development (§1.5.1): analysis → architectural design → implementation → testing, with feedback from tests to requirements.</p>
    ${table(['Executed phase (PLAN.md)', 'Outcome'], [
      ['0–1', 'Toolchain, three-layer skeleton, crypto core, SQLite, session lock'],
      ['2–3', 'Keys and contacts; ALHARIS1. envelopes'],
      ['4–5', 'Sealed blobs, containers with Anti Zip-Slip; steganography engine + metrics'],
      ['6–7', 'Chat protocol over iroh; audit, settings, QR'],
      ['8–9', 'AVI, delete originals; NFR test suite, compatibility matrix template, release builds'],
      ['10', 'Gap closure against documentation v12 (9 tasks)'],
      ['11', 'Streaming containers up to 5 GiB with STREAM chunks'],
    ])}
    <p class="note">Each task: implement → <code>cargo test</code> / <code>clippy</code> / <code>flutter analyze</code> → commit. One open optional task: bilingual UI (10.10).</p>
    ${src('PLAN.md · git history (phase-0.1 … phase-11.4)')}`,
  scene: (el) => ambientScene(el),
};

// 12 ---------------------------------------------------------------- Solution / key roles
S.solution = {
  html: () => `${table(['Key', 'Created', 'Stored', 'Erased'], [
      ['RSA key pair', 'Once, OsRng, 2048/3072/4096', 'Public: SPKI PEM · private: encrypted PKCS#8 (PBES2)', 'On key deletion'],
      ['Key-encryption key', 'PBKDF2 at each unlock', 'Never', 'Right after unlock'],
      ['Unlocked private key', 'From PKCS#8', 'Rust memory only (opaque handle)', 'Lock, idle timeout, exit, long background'],
      ['Session key (32 B)', 'OsRng per envelope / container / chat', 'Only OAEP-wrapped inside the file', 'After the operation (Zeroizing)'],
      ['Password key (container/stego)', 'PBKDF2 with fresh 16-B salt', 'Never (salt + iterations in header)', 'After the operation'],
    ])}
    <p>Trust model: no PKI. Contacts are trusted after manual comparison of the SHA-256 fingerprint (64 hex digits) over a trusted channel.</p>
    ${src('keys.rs, sealed.rs, envelope.rs, app_session.dart · Documentation Fig. 2-1, §3.15.1')}`,
  scene: (el) => keyGraphScene(el),
  actions: [{ label: 'Lock session', toggle: true, run: (h, on) => h?.lock(on) }],
};

// 13 ---------------------------------------------------------------- Hybrid
S.hybrid = {
  html: () => `<ol class="steps">
      <li>Generate session key <code>K ← OsRng(32 B)</code>.</li>
      <li>Encrypt content: <code>(N, C‖T) = AES-256-GCM<sub>K</sub>(AAD = header, P)</code>.</li>
      <li>Wrap the key for each recipient: <code>W<sub>i</sub> = RSA-OAEP-SHA256(PK<sub>i</sub>, K)</code> (up to 10).</li>
      <li>Sign everything from version to tag: <code>S = RSA-PSS-SHA256(SK<sub>sender</sub>, …)</code>.</li>
      <li>Erase <code>K</code>; emit <code>"ALHARIS1." + Base64</code>.</li>
    </ol>
    <p>Decryption reverses the order and rejects at the first failure: format → known sender → <b>signature</b> → own fingerprint present → OAEP unwrap → GCM.</p>
    <p class="note">Why hybrid: RSA-2048 with OAEP-SHA256 can encrypt at most 190 bytes and is far slower than AES; it protects only the 32-byte key.</p>
    ${src('envelope.rs::seal / open · Documentation §2.1.1.4, §2.1.2 · FR-07…FR-12')}`,
  scene: (el) => {
    const p = pipelineScene(el, { camera: [0, 1, 23] });
    p?.build({
      columns: [
        { x: -6, title: 'Sender', stages: [
          { id: 'k', t: 'Session key K (32 B, OsRng)', c: COLORS.key },
          { id: 'g', t: 'AES-256-GCM(K, header AAD)', c: COLORS.cipher },
          { id: 'w', t: 'RSA-OAEP(PK_recipient, K)', c: COLORS.nonce },
          { id: 's', t: 'RSA-PSS(SK_sender)', c: COLORS.sig },
          { id: 'e', t: 'ALHARIS1. envelope', c: COLORS.aad },
        ] },
        { x: 6, title: 'Recipient', stages: [
          { id: 'v', t: 'Verify PSS (PK_sender)', c: COLORS.sig },
          { id: 'u', t: 'Unwrap OAEP (SK_recipient)', c: COLORS.nonce },
          { id: 'd', t: 'GCM decrypt + tag check', c: COLORS.cipher },
          { id: 'p', t: 'Plaintext', c: COLORS.plain, ok: true },
        ] },
      ],
      links: [['k', 'g'], ['k', 'w'], ['g', 's'], ['w', 's'], ['s', 'e'], ['e', 'v', COLORS.aad], ['v', 'u'], ['u', 'd'], ['d', 'p']],
    });
    return p;
  },
};

// 14 ---------------------------------------------------------------- AES rounds
let aesTimer = 0;
S.aes = {
  html: () => `<p class="lead">AES is a 128-bit substitution–permutation block cipher (FIPS 197). With a 256-bit key it runs <b>14 rounds</b>.</p>
    ${list(['<b>SubBytes</b> — non-linear S-box: inverse in GF(2⁸) mod x⁸+x⁴+x³+x+1, then an affine map.', '<b>ShiftRows</b> — row r rotates left by r positions (diffusion across columns).', '<b>MixColumns</b> — each column multiplied by a fixed MDS matrix over GF(2⁸) (omitted in the last round).', '<b>AddRoundKey</b> — XOR with one of 15 round keys from the key schedule.'])}
    <p>The scene replays the <b>FIPS 197 Appendix C.3</b> vector (key 00…1f, block 00112233…ff → <code>8ea2b7ca516745bfeafc49904b496089</code>), computed live and checked against the standard.</p>
    <p class="note">Educational visualization: Al-Haris itself never calls AES directly; it uses <code>aes_gcm::Aes256Gcm</code> (RustCrypto, hardware instructions when available).</p>
    ${src('FIPS 197 · learning/tests (vector check) · crypto.rs')}`,
  scene: (el) => {
    const key = Uint8Array.from({ length: 32 }, (_, i) => i);
    const pt = Uint8Array.from({ length: 16 }, (_, i) => i * 0x11);
    const r = encryptBlock(key, pt, true);
    const sc = aesScene(el);
    sc?.load(r.trace);
    return { ...sc, dispose: () => { clearInterval(aesTimer); sc?.dispose(); } };
  },
  actions: [
    { label: 'Step', run: (h) => h?.next() },
    { label: 'Back', run: (h) => h?.prev() },
    { label: 'Play rounds', run: (h) => { clearInterval(aesTimer); aesTimer = setInterval(() => { if (!globalThis.__alharisPaused) h?.next(); }, 900); } },
    { label: 'Final state', run: (h) => { clearInterval(aesTimer); h?.go(1e9); } },
  ],
};

// 15 ---------------------------------------------------------------- GCM
S.gcm = {
  html: () => `<div class="eq">C<sub>i</sub> = P<sub>i</sub> ⊕ E<sub>K</sub>(CB<sub>i</sub>), &nbsp; CB<sub>0</sub> = J<sub>0</sub> = N‖0³¹‖1<br>Y<sub>i</sub> = (Y<sub>i−1</sub> ⊕ X<sub>i</sub>)·H, &nbsp; H = E<sub>K</sub>(0¹²⁸)<br>T = E<sub>K</sub>(J<sub>0</sub>) ⊕ GHASH<sub>H</sub>(A‖C‖len)</div>
    ${table(['Parameter', 'Al-Haris value'], [['Key', '256-bit, fresh per envelope/container or PBKDF2-derived'], ['Nonce', '96-bit random (OsRng); STREAM: prefix‖counter‖last'], ['Tag', '128-bit, appended as ct‖tag'], ['AAD', 'Format header (version, mode, salt/iterations, fingerprints, wrapped keys)']])}
    <p>Any modified bit of C, AAD, nonce or tag changes the GHASH polynomial, so verification fails and <b>no plaintext is released</b> (NFR-03: 100% rejection measured over every byte).</p>
    <p class="note">Values in the scene are real (educational GCM checked byte-for-byte against WebCrypto). Click C1 to tamper.</p>
    ${src('NIST SP 800-38D · crypto.rs::gcm_decrypt · tests/nfr.rs (nfr01, nfr03) · Documentation Eq. 2.1, 2.1.1')}`,
  scene: (el) => {
    const sc = gcmScene(el);
    const K = crypto.getRandomValues(new Uint8Array(32));
    const N = crypto.getRandomValues(new Uint8Array(12));
    const P = utf8('Committee demo: ALHARIS');
    const AAD = utf8('ALHARIS v1');
    const r = gcmEncrypt(K, N, AAD, P);
    sc?.load({ trace: r.trace, ct: r.ct, aad: AAD, pt: P, tag: r.tag });
    return sc;
  },
  actions: [{ label: 'Tamper C1', run: (h) => h?.tamper(0) }, { label: 'Restore', run: (h) => h?.tamper(-1) }],
};

// 16 ---------------------------------------------------------------- PBKDF2
S.pbkdf2 = {
  html: () => `<div class="eq">U<sub>1</sub> = HMAC(P, S‖INT(1)), &nbsp; U<sub>j</sub> = HMAC(P, U<sub>j−1</sub>)<br>K = U<sub>1</sub> ⊕ U<sub>2</sub> ⊕ … ⊕ U<sub>c</sub></div>
    ${table(['Parameter', 'Documentation', 'Implementation'], [['PRF', 'HMAC-SHA-256', 'HMAC-SHA-256 (pbkdf2 crate)'], ['Iterations c', '100,000', '<b>100,000</b> (written as u32 in each header)'], ['Salt', '16 bytes random', '16 bytes OsRng per operation'], ['Accepted on read', '—', '10,000 … 10,000,000 (anti-downgrade / anti-DoS)'], ['Time (NFR-05)', '0.2–0.8 s', '<b>0.015 s</b> measured (release, development laptop)']])}
    <p>Used three times: private-key protection (PBES2 inside PKCS#8), password-mode containers, password-mode steganography.</p>
    <p class="note">Measured time is below the documented lower bound; the iteration count is fixed by the documentation and can be raised later without breaking old files.</p>
    ${src('crypto.rs (PBKDF2_ITERATIONS, MIN_ITER, MAX_ITER) · NIST SP 800-132 · evidence T-CORE_nfr_release.log')}`,
  scene: (el) => {
    const sc = pbkdf2Scene(el);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    sc?.build(100_000, salt);
    A.deriveKey('committee', salt, 100_000).then((k) => sc?.setKey(hex(k)));
    return sc;
  },
  actions: [
    { label: '10,000', run: (h) => h?.build(10_000, crypto.getRandomValues(new Uint8Array(16))) },
    { label: '100,000 (Al-Haris)', run: (h) => h?.build(100_000, crypto.getRandomValues(new Uint8Array(16))) },
    { label: '1,000,000', run: (h) => h?.build(1_000_000, crypto.getRandomValues(new Uint8Array(16))) },
  ],
};

// 17 ---------------------------------------------------------------- RSA
S.rsa = {
  html: () => `${table(['', 'RSA-OAEP', 'RSA-PSS'], [
      ['Purpose', 'Confidentiality of the 32-byte session key (key wrapping)', 'Origin authentication and integrity (signature)'],
      ['Key used', 'Recipient public key to wrap; private key to unwrap', 'Sender private key to sign; public key to verify'],
      ['Padding', 'EME-OAEP, SHA-256, MGF1-SHA256, empty label', 'EMSA-PSS, SHA-256, MGF1-SHA256, salt 32 B'],
      ['Randomised', 'Yes (seed): every wrap differs', 'Yes (salt): every signature differs'],
      ['In Al-Haris', 'Envelope recipients, recipient-mode containers/stego, chat hello, storage keys', 'Envelopes, chat hello/ack, every chat message'],
    ])}
    <p>Key sizes 2048 (default) / 3072 / 4096; imported keys below 2048 bits are rejected. One key pair serves both roles (a noted design limitation).</p>
    <p class="note">Known advisory: the <code>rsa</code> crate has RUSTSEC-2023-0071 (Marvin timing); mitigated because decryption is local, not a network oracle.</p>
    ${src('keys.rs (oaep_wrap, pss_sign) · RFC 8017 · README known limitations')}`,
  scene: (el) => {
    const p = pipelineScene(el, { camera: [0, 1, 22] });
    p?.build({
      columns: [
        { x: -6, title: 'RSA-OAEP (encrypt key)', stages: [
          { id: 'a', t: 'K (32 B)', c: COLORS.key },
          { id: 'b', t: 'DB = lHash‖PS‖01‖K', c: COLORS.steel },
          { id: 'c', t: 'Mask with MGF1(seed)', c: COLORS.nonce },
          { id: 'd', t: 'c = EMᵉ mod n (recipient PK)', c: COLORS.cipher },
          { id: 'e', t: 'Unwrap with recipient SK', c: COLORS.tag, ok: true },
        ] },
        { x: 6, title: 'RSA-PSS (sign data)', stages: [
          { id: 'f', t: 'mHash = SHA-256(M)', c: COLORS.aad },
          { id: 'g', t: "M' = 0⁸‖mHash‖salt", c: COLORS.salt },
          { id: 'h', t: 'EM = maskedDB‖H‖BC', c: COLORS.nonce },
          { id: 'i', t: 's = EMᵈ mod n (sender SK)', c: COLORS.sig },
          { id: 'j', t: 'Verify with sender PK', c: COLORS.tag, ok: true },
        ] },
      ],
      links: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e'], ['f', 'g'], ['g', 'h'], ['h', 'i'], ['i', 'j']],
    });
    p?.readout('<b>Same key pair, opposite directions</b><br>OAEP: public key encrypts. PSS: private key signs.');
    return p;
  },
};

// 18 ---------------------------------------------------------------- Image LSB
S.lsb = {
  html: () => `<div class="eq">v′ = (v ∧ 0xFE) ∨ b, &nbsp; C<sub>max</sub> = W × H × 3 bits</div>
    ${list(['Accepts 8-bit RGB/RGBA PNG only; alpha is never modified; JPEG is rejected with an explanation.', 'Frame = <code>len u32 ‖ sealed ALH1 blob</code>; bits MSB-first into R, G, B bytes in row order.', 'Capacity is checked before embedding (FR-18); overflow suggests polyglot mode.', 'Expected at full capacity: MSE ≈ 0.5, PSNR ≈ 51.1 dB; core test asserts PSNR > 40 dB and SSIM ≥ 0.98 at 50% capacity.'])}
    <p class="note">The tower shows the 8 bit planes of a 24×24 window where the first frame bits land: only the LSB plane changes.</p>
    ${src('stego/png.rs, stego/metrics.rs · Documentation Eq. 2.1.5, Table 2-2 · TS-ST-01, TS-ST-10')}`,
  scene: async (el) => {
    const W = 256;
    const sc = bitPlaneScene(el);
    const cover = coverRGBA(W, 256);
    const frame = await stegoFrame('Meet at the north gate');
    const bits = bitsOf(frame);
    const out = Uint8ClampedArray.from(cover);
    let k = 0;
    for (let i = 0; i < out.length && k < bits.length; i++) if (i % 4 < 3) out[i] = (out[i] & 0xfe) | bits[k++];
    sc?.spread(1.3);
    sc?.load(cover, out, W, 0);
    return sc;
  },
  actions: [{ label: 'Spread planes', run: (h) => h?.spread(2.2) }, { label: 'Compact', run: (h) => h?.spread(1.0) }],
};

// 19 ---------------------------------------------------------------- Audio/video
S.media = {
  html: () => `${table(['Carrier', 'Where bits go', 'Capacity', 'Metrics', 'Status'], [
      ['WAV 16-bit PCM', 'LSB of each interleaved sample', '1 bit per sample', 'MSE, PSNR (peak 65535), BER', pill('Implemented and tested')],
      ['AVI uncompressed', 'LSB of <code>00db</code> frame bytes; RIFF parsed manually; <code>00dc</code> rejected', '1 bit per frame byte', 'MSE, PSNR, mean SSIM (24-bit BI_RGB), BER', pill('Implemented and tested')],
    ])}
    <p>A ±1 change in a 16-bit sample is about −96 dB below full scale; with half the samples changed, PSNR ≈ 99.3 dB.</p>
    <p class="note">Both are verified through the Windows UI tour (TS-ST-04, TS-ST-05) and core tests. Lossy re-encoding (MP3, H.264) destroys the data: send carriers as documents.</p>
    ${src('stego/wav.rs, stego/avi.rs, metrics.rs · FR-15, FR-17 · Documentation §3.15.2')}`,
  scene: async (el) => {
    const sc = wordTowerScene(el, { count: 48, bits: 16, title: 'WAV PCM 16-bit samples' });
    const n = 48;
    const cover = Array.from({ length: n }, (_, i) => Math.round(Math.sin(i / 4) * 9000 + Math.cos(i / 1.7) * 1500));
    const bits = bitsOf(await stegoFrame('x'));
    const after = cover.map((v, i) => (v & ~1) | bits[i]);
    sc?.load(cover, after);
    return sc;
  },
};

// 20 ---------------------------------------------------------------- Zero-Width
let zwText = '';
S.zw = {
  html: () => `${table(['Code point', 'Name', 'Role'], [['U+200B', 'ZERO WIDTH SPACE', 'bit 0'], ['U+200C', 'ZERO WIDTH NON-JOINER', 'bit 1'], ['U+2063', 'INVISIBLE SEPARATOR', 'start / end marker']])}
    ${list(['Inserted right after the first character of the cover text; extraction reads between the first two U+2063.', 'Each hidden bit costs 3 UTF-8 bytes: the text grows by 24 bytes per secret byte.', 'No MSE/PSNR/SSIM apply (nothing is distorted); only BER (Table 2-2).', 'Fragility: some platforms strip invisible characters; ZWNJ can break joining in Arabic words.'])}
    ${src('stego/text.rs · FR-16 · TS-ST-07, TS-CR-17')}`,
  scene: async (el) => {
    const frame = await stegoFrame('Change the meeting to Thursday');
    zwText = A.zwEmbed('See you tomorrow, God willing', frame);
    return zwScene(el, zwText);
  },
  actions: [{ label: 'Hide invisible', toggle: true, run: (h, on) => h?.reveal(!on) }],
};

// 21 ---------------------------------------------------------------- Envelope
S.envelope = {
  html: () => `${table(['Field', 'Size', 'AAD', 'Signed'], [
      ['version', 'u8 = 1', '✓', '✓'], ['sender_fp', '32', '✓', '✓'], ['n_recipients', 'u8 (1–10)', '✓', '✓'],
      ['recipient_fp · wrapped_len · wrapped', '32 + 2 + 256 each', '✓', '✓'], ['nonce', '12', '—', '✓'], ['ct_len', 'u32', '—', '✓'],
      ['ciphertext‖tag', 'ct_len', '—', '✓'], ['sig_len · signature', '2 + 256', '—', '—'],
    ])}
    <p>Text form: <code>"ALHARIS1." + Base64</code>. All integers Big-Endian. The scene is built from a <b>real envelope</b> generated now with two RSA-2048 keys.</p>
    <p class="note">"ALHARIS1." is the message envelope. Containers use the different magic <code>ALHC</code> (next slide).</p>
    ${src('envelope.rs · PLAN.md 3.1 · interop check T-CORE_interop.log')}`,
  scene: async (el) => {
    const sc = layoutScene(el);
    const alice = await A.generateIdentity(2048, 'Alice');
    const bob = await A.generateIdentity(2048, 'Bob');
    const env = await A.envelopeSeal('Committee demo', alice, [A.publicOnly(bob)]);
    const p = A.envelopeParse(env.binary);
    const hdr = p.fields.findIndex((f) => f.name === 'nonce') - 1;
    const sig = p.fields.findIndex((f) => f.name === 'sig_len') - 1;
    const draw = (bad = -1) => sc?.build(p.fields, [{ name: 'AAD', from: 0, to: hdr, color: 0x80b4ff }, { name: 'Signature coverage', from: 0, to: sig, color: 0xf0c46a }], bad);
    draw();
    return { ...sc, draw, n: p.fields.length };
  },
  actions: [
    { label: 'Tamper wrapped key', run: (h) => h?.draw(4) },
    { label: 'Tamper ciphertext', run: (h) => h?.draw(h.n - 3) },
    { label: 'Clear', run: (h) => h?.draw(-1) },
  ],
};

// 22 ---------------------------------------------------------------- Container
let chunkState = null;
S.container = {
  html: () => `${table(['Header field', 'Size'], [['magic "ALHC" · version 2 · mode', '4 + 1 + 1'], ['mode 1: iterations u32 · salt', '4 + 16'], ['mode 2: recipient_fp · len · wrapped', '32 + 2 + N'], ['nonce_prefix', '7'], ['chunk_size', 'u32 (1 MiB)']])}
    ${list(['Nonce per chunk = prefix ‖ counter (u32) ‖ last (u8); the whole header is AAD for every chunk (STREAM).', 'Swap, drop, truncate or append a chunk → GCM fails at that chunk.', 'Opening runs two passes: verify all chunks and every path/type/size with no writes, then extract to a temp folder and move (FR-23, FR-24, NFR-10).', 'Anti Zip-Slip rejects <code>..</code>, absolute paths, drive letters, backslashes, symlinks/hardlinks, and totals over 5 GiB.', 'Recorded 5 GiB run on Windows: 42 s create, 47 s open, 11 MB peak memory.'])}
    ${src('sealed.rs (StreamSealer/Opener) · container.rs · docs/v12_container_update.md · TS-CO-05…08')}`,
  scene: async (el) => {
    const sc = chunkScene(el);
    const data = utf8('Confidential report: the proposed budget for next year is three million; signing on Sunday.');
    const c = await A.streamSeal(A.MAGIC_CONTAINER, data, { password: 'committee', iterations: 100_000 }, 32);
    chunkState = { c, sc };
    const show = async (chunks, mark = {}, display = chunks) => {
      const res = await A.streamOpen(A.MAGIC_CONTAINER, c.header, chunks, { password: 'committee' });
      const items = display.map((ch, i) => (ch === null ? { gap: true } : { label: `chunk ${i}`, sub: `ctr=${i} last=${i === display.length - 1 ? 1 : 0}`, state: res.results[i] ? (res.results[i].ok ? 'ok' : 'bad') : 'skip', moved: mark[i] }));
      sc?.build(`ALHC · 02 · mode 1 · 100000 · salt · prefix · 32`, items, res.ok ? { t: 'All tags valid → extraction pass', ok: true } : { t: `GCM fails at chunk ${res.failedAt}: nothing written`, ok: false });
    };
    chunkState.show = show;
    await show(c.chunks);
    return sc;
  },
  actions: [
    { label: 'Open intact', run: () => chunkState?.show(chunkState.c.chunks) },
    { label: 'Swap 0 ↔ 1', run: () => { const k = chunkState.c.chunks.slice(); [k[0], k[1]] = [k[1], k[0]]; chunkState.show(k, { 0: true, 1: true }); } },
    { label: 'Truncate last', run: () => chunkState?.show(chunkState.c.chunks.slice(0, -1)) },
    { label: 'Append copy', run: () => { const k = [...chunkState.c.chunks, chunkState.c.chunks[0]]; chunkState.show(k, { [k.length - 1]: true }); } },
  ],
};

// 23 ---------------------------------------------------------------- Communication
S.communication = {
  html: () => `${table(['Frame', 'Content', 'Proves'], [
      ['hello', 'sender_fp · OAEP(K) · PSS(sender_fp‖wrapped)', 'Initiator identity; K only for responder'],
      ['ack', 'PSS(SHA-256(wrapped))', 'Responder opened the key (mutual authentication)'],
      ['msg', 'nonce · GCM(JSON{id, ts, body}) · PSS(nonce‖ct)', 'Confidentiality, integrity, origin per message'],
    ])}
    ${list(['Receiver order: signature → GCM → duplicate id or |now − ts| > 5 min → reject (replay protection).', 'Transport: iroh 1.x over QUIC (ALPN <code>alharis/chat/1</code>), frames ≤ 1 MiB, 20 s connect timeout. Direct path first (LAN / UDP hole punching), otherwise the public <b>n0 relay</b> forwards encrypted QUIC packets — it stores nothing and cannot read messages, but sees IP/timing metadata.', 'Unknown peers are rejected and logged (CHAT_REJECT). No automatic reconnection: the user reconnects, which starts a new session key.'])}
    ${src('chat.rs, net.rs, api/chat.rs · FR-26…FR-29 · TS-CM-01…TS-CM-04')}`,
  scene: (el) => {
    const sc = chatScene(el);
    sc?.relay(false);
    return sc;
  },
  actions: [
    { label: 'Handshake', run: (h) => { h?.send(1, 'hello', COLORS.nonce); setTimeout(() => h?.send(-1, 'ack', COLORS.tag), 1200); } },
    { label: 'Message', run: (h) => h?.send(1, 'msg', COLORS.cipher) },
    { label: 'Replay attack', run: (h) => h?.send(1, 'msg (replayed)', COLORS.fail, { rejected: true, fromMallory: true }) },
    { label: 'Via relay', toggle: true, run: (h, on) => h?.relay(on) },
  ],
};

// 24 ---------------------------------------------------------------- Threats
const THREATS = [
  { name: 'Envelope tampering', attack: 'Flip any byte of an ALHARIS1. envelope', control: 'RSA-PSS over all bytes, then GCM tag', result: 'Rejected in 100% of byte positions; no content shown', evidence: 'nfr03_every_byte_of_envelope · TS-CR-04, TS-CR-07' },
  { name: 'Replay', attack: 'Re-send a captured chat frame', control: 'Unique id + timestamp (±5 min) inside the signed ciphertext', result: '"إعادة إرسال مرفوضة"', evidence: 'chat.rs tests · TS-CM-01' },
  { name: 'Zip-Slip', attack: 'Archive entry ../../Windows/x or a symlink', control: 'Validation pass before any write; temp folder + move', result: 'UnsafePath, nothing written', evidence: 'container.rs tests · TS-CO-06' },
  { name: 'Chunk reordering', attack: 'Swap, drop, truncate or append container chunks', control: 'STREAM nonce (counter + last flag) + header AAD', result: 'GCM failure at the affected chunk', evidence: 'sealed.rs tests · TS-CO-07' },
  { name: 'Password guessing', attack: 'Offline brute force of a stolen container', control: 'PBKDF2 100k + random salt per file', result: 'Cost multiplied per guess; strength still depends on the password', evidence: 'TS-CR-11 (limitation: 0.015 s per derivation)' },
  { name: 'Impersonation', attack: 'Send an envelope or hello with a forged identity', control: 'Contact fingerprints + PSS; unknown sender rejected', result: '"مرسل غير معروف" / CHAT_REJECT', evidence: 'TS-CR-09, TS-CM-04' },
  { name: 'Downgrade', attack: 'Lower iterations in a container header', control: 'Header in AAD; iterations limited to [10k, 10M]', result: 'Integrity / InvalidFormat', evidence: 'sealed.rs' },
  { name: 'Steganalysis', attack: 'Statistical detection of LSB', control: 'Encryption before embedding (content stays unreadable)', result: 'Existence may be detected — not claimed otherwise', evidence: 'Documentation Table 3-21 residual limit' },
];
S.threats = {
  html: () => `${table(['Threat', 'Control', 'Residual limit'], [
      ['Contact spoofing', 'Fingerprint verification (UC-02)', 'Depends on the channel used to compare fingerprints'],
      ['Tampering in transit', 'GCM tag + RSA-PSS, reject on failure', 'Detected, not prevented'],
      ['Replay', 'Message id + timestamp', 'Receiver clock accuracy'],
      ['Lost device', 'AES-256-GCM, PBKDF2 for passwords', 'Password strength; no recovery'],
      ['Steganalysis', 'Encrypt before embed; PSNR/SSIM measured', 'Some LSB methods are detectable'],
      ['On-device scanning', 'Encryption inside the app', 'Out of scope (§1.4.2)'],
      ['Audit-log disclosure', 'Only type/time/status/SHA-256', 'Event types visible'],
    ])}
    <p class="note">Click a shield in the scene to run each attack against its implemented control.</p>
    ${src('Documentation Table 3-21 · implementation and tests listed per shield')}`,
  scene: (el) => threatScene(el, THREATS),
};

// 25/26 ---------------------------------------------------------------- Prototype
function gallery(items, platform) {
  if (!items.length) return `<p class="note">No authentic ${platform} screenshots are available. ${platform === 'Android' ? 'See TEST_SCENARIOS.xlsx for the blocked reason.' : ''}</p>`;
  return `<div class="gallery">${items.map((e) => `<figure data-full="${e.file}"><img src="${e.file}" alt="${e.feature}" loading="lazy"><figcaption><b>${e.feature}</b><span>${e.scenario} · ${e.status}</span><span>${e.result}</span></figcaption></figure>`).join('')}</div>`;
}
S['prototype-windows'] = {
  html: () => `<p class="lead">Real screenshots captured by the automated UI tour (<code>integration_test/ui_tour_test.dart</code>) running the actual Windows build with the real Rust core on a temporary database: <b>${scen('TS-CR-05').status}</b>, 75 screenshots.</p>
    ${gallery(EVID.windows, 'Windows')}
    ${src('evidence/windows/tour/ · evidence/testing-results/T-WIN_ui_tour.log')}`,
  scene: (el) => ambientScene(el),
  wide: true,
};
S['prototype-android'] = {
  html: () => `<p class="lead">Android 16 emulator (x86_64), same UI tour, captured with <code>adb screencap</code> while the test ran: <b>${scen('TS-CR-06').status}</b>. ${EVID.androidNote || ''}</p>
    ${gallery(EVID.android, 'Android')}
    <p class="note">The connected physical phone was deliberately not used: the test uninstalls the app together with its keys and data.</p>
    ${src('evidence/android/ · evidence/testing-results/T-AND_ui_tour.log')}`,
  scene: (el) => ambientScene(el),
  wide: true,
};

// 27 ---------------------------------------------------------------- Testing
S.testing = {
  html: () => {
    const c = SCN.counts;
    return `${table(['Evidence', 'Result'], [
      ['Rust core tests (cargo test)', '<b>153 passed</b>, 0 failed, 1 ignored (manual 5 GiB)'],
      ['cargo fmt · clippy -D warnings · flutter analyze', 'Clean'],
      ['Flutter unit tests', '5 passed'],
      ['Windows UI tour (all operations)', `<b>${scen('TS-CR-05').status}</b> · 75 screenshots`],
      ['Android emulator UI tour', `<b>${scen('TS-CR-06').status}</b>`],
      ['Two-device chat Windows ↔ Android emulator', `<b>${scen('TS-CM-04').status}</b>`],
      ['Browser re-implementation opened by the real core', '<b>ALL OK</b> (envelope, sealed v1, Zero-Width, STREAM v2)'],
      ['NFR-03 every-byte tampering', '100% rejection (envelope, container v1, v2)'],
      ['PBKDF2 100k / AES-GCM 100 MB', '0.015 s · 872 MB/s enc, 863 MB/s dec'],
      ['5 GiB container (recorded)', '42 s / 47 s / 11 MB'],
    ])}
    <p>Scenarios: <b>${c.Pass || 0} pass</b>, ${c.Fail || 0} fail, ${c.Blocked || 0} blocked (reasons in TEST_SCENARIOS.xlsx).</p>
    ${src('evidence/testing-results/*.log · TEST_SCENARIOS.xlsx')}`;
  },
  scene: (el) => {
    const byArea = {};
    for (const s of SCN.scenarios) {
      byArea[s.area] ??= { Pass: 0, Fail: 0, Blocked: 0 };
      byArea[s.area][s.status] = (byArea[s.area][s.status] || 0) + 1;
    }
    return barsScene(el, Object.entries(byArea).map(([g, v]) => ({ group: g, parts: [{ label: 'Pass', value: v.Pass, color: COLORS.tag }, { label: 'Fail', value: v.Fail, color: COLORS.fail }, { label: 'Blocked', value: v.Blocked, color: COLORS.key }] })), { scale: 0.5 });
  },
};

// 28 ---------------------------------------------------------------- Limitations
S.limitations = {
  html: () => `${table(['Limitation', 'Type'], [
      ['No forward secrecy; no key revocation', 'Design'],
      ['One RSA key pair for both OAEP and PSS', 'Design'],
      ['Containers and steganography carry no origin signature', 'Design (by documentation scope)'],
      ['Sequential LSB is statistically detectable; lossy channels destroy hidden data', 'Inherent to technique'],
      ['PBKDF2 is not memory-hard; 0.015 s per derivation is below the NFR-05 lower bound', 'Requirement deviation'],
      ['Chat may use the public n0 relay (metadata visible); no automatic reconnection; both peers online', 'Design / wording mismatch with FR-26'],
      ['Dart password strings cannot be zeroized; rsa crate advisory RUSTSEC-2023-0071', 'Platform / dependency'],
      ['Cross-platform matrix (NFR-09) not filled; Android performance not measured; no traffic capture for NFR-04', 'Verification gap'],
      ['Bilingual UI (FR-33) not implemented', 'Scope'],
    ])}
    <p class="note">Challenges met during development: streaming 5 GiB with bounded memory, Android storage restrictions, reliable lock on Android background, releasing QUIC sockets on lock.</p>
    ${src('README known limitations · DOCUMENTATION_REVIEW.md §17 · this review')}`,
  scene: (el) => ambientScene(el),
};

// 29 ---------------------------------------------------------------- Future work
S.future = {
  html: () => `${list([
      '<b>Complete verification:</b> fill the Windows ↔ Android exchange matrix on real devices; measure Android performance; capture network traffic for NFR-04/NFR-12.',
      '<b>Forward secrecy for chat:</b> ephemeral key agreement (e.g. X25519) in the handshake.',
      '<b>Key separation:</b> distinct encryption and signing keys under one identity; optional signed containers.',
      '<b>Stronger password hardening:</b> raise iterations (format already stores them) or adopt Argon2id.',
      '<b>Stego robustness:</b> keyed pseudo-random pixel order, LSB matching, adaptive embedding.',
      '<b>Post-quantum readiness:</b> hybrid ML-KEM / ML-DSA (FIPS 203/204).',
      '<b>Infrastructure:</b> optional self-hosted iroh relay; automatic reconnection; bilingual UI (FR-33).',
      '<b>Documentation:</b> write Chapters 4–7 and update the container limit and relay wording.',
    ])}${src('This review · reference folder (arXiv 2602.16922, 2604.06942) · PLAN.md 10.10')}`,
  scene: (el) => ambientScene(el),
};

// 30 ---------------------------------------------------------------- Conclusion
S.conclusion = {
  html: () => `${list([
      'Al-Haris integrates hybrid encryption, mandatory pre-encrypted steganography in five carriers, streaming encrypted containers and an authenticated direct chat in <b>one shared core</b> for Windows and Android.',
      `${REQ.counts['Implemented and tested'] || 0} of 47 requirements are implemented and tested in this review; the rest are partial, unverified or optional, and are stated openly.`,
      'Security rests on standard primitives (NIST/IETF via RustCrypto), strict verification order, and fail-closed handling: any failed check releases no content.',
      'Evidence is real: logged test runs, 75 Windows UI screenshots, Android emulator captures and an independent format re-implementation opened by the core.',
    ])}
    <p class="lead">The contribution is the <b>engineering integration</b> — and a clear statement of what remains.</p>`,
  scene: (el) => heroScene(el),
};

// 31 ---------------------------------------------------------------- Q&A
S.qa = {
  html: () => `<div class="title-block"><h1>Questions?</h1><p class="subtitle">Thank you.</p>
    <p class="meta-line">Deliverables: REQUIREMENT_TRACEABILITY.xlsx · TEST_SCENARIOS.xlsx · REPAIR_LOG.md · evidence/ · Speaker_Notes_AR.docx</p></div>`,
  scene: (el) => ambientScene(el, { title: 'Al-Haris' }),
};

export const SLIDES = META.map((m) => {
  const def = S[m.id];
  if (!def) throw new Error('Missing slide definition: ' + m.id);
  return { ...m, ...def };
});
