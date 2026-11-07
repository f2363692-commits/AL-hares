// The 43 committee slides. Each slide: html (left panel), scene (3D right panel), optional actions.
// Slides 9–17 (models), 19–33 (algorithms) and 34–35 (network) live in ./slides/.
// Every factual claim is traceable in SLIDE_SOURCES.md (documentation §, source file, or evidence log).
import META from './slides.meta.json';
import REQ from './data/requirements.json';
import SCN from './data/scenarios.json';
import EVID from './data/evidence.json';
import { COLORS } from './lib/stage.js';
import { heroScene } from './scenes/hero.js';
import { ambientScene, gapMatrixScene, barsScene, threatScene } from './scenes/extra.js';
import { pill, list, src, table } from './slides/common.js';
import MODELS from './slides/models.js';
import ALGORITHMS from './slides/algorithms.js';
import NETWORK from './slides/network.js';

const scen = (id) => SCN.scenarios.find((s) => s.id === id);

const S = {};

// ---------------------------------------------------------------- Title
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

// ---------------------------------------------------------------- Introduction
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

// ---------------------------------------------------------------- Problem
S.problem = {
  html: () => `<ol class="cards">
      <li><b>Identity-bound messaging.</b> Encrypted messengers protect content but may bind use to a registered identity; Signal requires a phone number able to receive SMS or a call.</li>
      <li><b>Visible encrypted communication.</b> Ciphertext hides <i>what</i> is said, not <i>that</i> something secret is being exchanged.</li>
      <li><b>Fragile standalone steganography.</b> Sequential LSB data can be recovered by collecting the least significant bits when it is not encrypted.</li>
      <li><b>Fragmented tools, exposed files at rest.</b> GnuPG, OpenStego and Cryptomator each cover one function; received files stay exposed on the device.</li>
    </ol>${src('Documentation §1.2 (refs [6]–[14])')}`,
  scene: (el) => ambientScene(el),
};

// ---------------------------------------------------------------- Motivation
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

// ---------------------------------------------------------------- Objectives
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

// ---------------------------------------------------------------- Related work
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

// ---------------------------------------------------------------- Research gap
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

// ---------------------------------------------------------------- Requirements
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

// ---------------------------------------------------------------- Methodology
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

// ---------------------------------------------------------------- Threats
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

// ---------------------------------------------------------------- Prototype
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

// ---------------------------------------------------------------- Testing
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

// ---------------------------------------------------------------- Limitations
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

// ---------------------------------------------------------------- Future work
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

// ---------------------------------------------------------------- Conclusion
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

// ---------------------------------------------------------------- Q&A
S.qa = {
  html: () => `<div class="title-block"><h1>Questions?</h1><p class="subtitle">Thank you.</p>
    <p class="meta-line">Deliverables: REQUIREMENT_TRACEABILITY.xlsx · TEST_SCENARIOS.xlsx · REPAIR_LOG.md · evidence/ · Speaker_Notes_AR.docx</p></div>`,
  scene: (el) => ambientScene(el, { title: 'Al-Haris' }),
};

Object.assign(S, MODELS, ALGORITHMS, NETWORK);

export const SLIDES = META.map((m) => {
  const def = S[m.id];
  if (!def) throw new Error('Missing slide definition: ' + m.id);
  return { ...m, ...def };
});
