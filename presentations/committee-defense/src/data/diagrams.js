// المخططات الأصلية من التوثيق، منقولة عنصرًا عنصرًا من الأشكال (إحداثيات بكسل الشكل بعرض 2000).
// النصوص حرفية من الأشكال. لا عنصر ولا علاقة غير موجودة في الشكل الأصلي.
const L = (t, y, o = {}) => ({ t, y, ...o });
const C = {
  ent: { fill: '#dde4f0', stroke: '#1f3864' },
  proc: { fill: '#edf2f9', stroke: '#2f5597' },
  store: { fill: '#fff3e5', stroke: '#c55a11' },
  inc: { fill: '#fdf3e6', stroke: '#c0661e', dash: [12, 9] },
  grey: { fill: '#f2f2f2', stroke: '#595959' },
  core: { fill: '#e6e0f2', stroke: '#5b3e96' },
  green: { fill: '#e2efda', stroke: '#38761d' },
};
const BLUE = '#1f3864';
const GREEN = '#38761d';
const GREY = '#404040';

// ---------------------------------------------------------------- Fig. 3-1 Use Case Diagram
const UCY = { 'UC-01': 225, 'UC-02': 340, 'UC-09': 456, 'UC-03': 572, 'UC-04': 688, 'UC-05': 804, 'UC-07': 920, 'UC-06': 1036, 'UC-08': 1152, 'UC-10': 1268 };
const UCN = {
  'UC-01': 'UC-01 Generate / Manage RSA Key Pair', 'UC-02': 'UC-02 Import / Export Public Key', 'UC-09': 'UC-09 Secure In-App Chat',
  'UC-03': 'UC-03 Encrypt & Sign Message', 'UC-04': 'UC-04 Decrypt & Verify Message', 'UC-05': 'UC-05 Hide Data in Cover Media',
  'UC-07': 'UC-07 Create Encrypted Container', 'UC-06': 'UC-06 Extract Hidden Data', 'UC-08': 'UC-08 Open / Restore Container', 'UC-10': 'UC-10 View Audit Log',
};
const INC = { unlock: [630, 'Unlock Private Key'], encrypt: [862, 'Encrypt Payload (AES-256-GCM)'], decrypt: [1094, 'Decrypt Payload (AES-256-GCM)'] };
// نقاط اتصال خطوط المستخدم كما في الشكل (الخطوط العليا تنتهي عند تسمية المستخدم)
const USER_END = { 'UC-01': [1750, 552], 'UC-02': [1733, 552], 'UC-09': [1706, 552], 'UC-03': [1686, 603] };

export const usecaseDiagram = {
  W: 2000, H: 1444,
  elements: [
    { id: 'boundary', kind: 'frame', x: 370, y: 80, w: 1300, h: 1325, stroke: BLUE, lw: 4, lines: [L('The Al-Haris System (Windows and Android)', 44, { s: 34, b: true, c: BLUE })] },
    { id: 'peer', kind: 'actor', x: 150, y: 240, w: 80, h: 160, stroke: BLUE },
    { id: 'peer-label', kind: 'text', x: 60, y: 405, w: 260, h: 46, lines: [L('Remote Peer', 23, { s: 30, b: true })] },
    { id: 'user', kind: 'actor', x: 1800, y: 650, w: 80, h: 160, stroke: BLUE },
    { id: 'user-label', kind: 'text', x: 1700, y: 556, w: 290, h: 90, lines: [L('User', 22, { s: 30, b: true }), L('(sender / recipient)', 66, { s: 28 })] },
    ...Object.entries(UCY).map(([id, y]) => ({ id, kind: 'ellipse', x: 1013, y: y - 48, w: 640, h: 96, ...C.proc, lines: [L(UCN[id], 48, { s: 30 })] })),
    ...Object.entries(INC).map(([id, [y, t]]) => ({ id, kind: 'ellipse', x: 380, y: y - 48, w: 452, h: 96, ...C.inc, lines: [L(t, 48, { s: 26 })] })),
  ],
  links: [
    { id: 'a-peer-UC-02', pts: [[225, 310], [1013, 340]], color: '#555' },
    { id: 'a-peer-UC-09', pts: [[225, 310], [1013, 456]], color: '#555' },
    ...Object.entries(UCY).map(([id, y]) => ({ id: 'a-user-' + id, pts: [[1653, y], USER_END[id] || [1803, 737]], color: '#555' })),
    ...[['UC-03', 'unlock'], ['UC-04', 'unlock'], ['UC-05', 'encrypt'], ['UC-07', 'encrypt'], ['UC-06', 'decrypt'], ['UC-08', 'decrypt']].map(([uc, inc], k) => ({
      id: `i-${uc}`, pts: [[1013, UCY[uc]], [833, INC[inc][0]]], dash: true, color: GREY, head: 'open',
      labels: k % 2 === 0 ? [{ lines: ['«include»'], x: 945, y: INC[inc][0] + 2, s: 22, w: 160 }] : [],
    })),
  ],
};
// معرّفات مجموعات الإبراز لكل خطوة (بالترتيب نفسه في steps.json)
const allUC = Object.keys(UCY);
export const usecaseHighlights = {
  boundary: ['boundary', ...allUC],
  actors: ['peer', 'peer-label', 'user', 'user-label'],
  user: ['user', 'user-label', ...allUC, ...allUC.map((u) => 'a-user-' + u)],
  peer: ['peer', 'peer-label', 'UC-02', 'UC-09', 'a-peer-UC-02', 'a-peer-UC-09'],
  unlock: ['unlock', 'UC-03', 'UC-04', 'i-UC-03', 'i-UC-04'],
  encrypt: ['encrypt', 'UC-05', 'UC-07', 'i-UC-05', 'i-UC-07'],
  decrypt: ['decrypt', 'UC-06', 'UC-08', 'i-UC-06', 'i-UC-08'],
  rest: ['UC-01', 'UC-02', 'UC-09', 'UC-10'],
};

// ---------------------------------------------------------------- Fig. 1-1 General Architecture
export const architectureDiagram = {
  W: 2000, H: 1280,
  elements: [
    { id: 'device-a', kind: 'frame', x: 40, y: 40, w: 920, h: 1200, stroke: BLUE, lw: 4, radius: 22, lines: [L('User Device (A) — Al-Haris Application', 52, { s: 36, b: true, c: BLUE }), L('(Windows or Android)', 106, { s: 28, c: '#444' })] },
    { id: 'ui', kind: 'box', x: 80, y: 196, w: 840, h: 100, ...C.grey, lines: [L('User Interface', 30, { s: 30, b: true }), L('Desktop / Mobile', 72, { s: 28 })] },
    { id: 'engines-title', kind: 'text', x: 200, y: 336, w: 600, h: 44, lines: [L('The Four Engines (Pillars)', 22, { s: 30, b: true, c: '#2f5597' })] },
    { id: 'e-msg', kind: 'box', x: 80, y: 392, w: 195, h: 132, ...C.proc, lines: [L('Messaging', 48, { s: 27, b: true }), L('ALHARIS1.', 86, { s: 25 })] },
    { id: 'e-stego', kind: 'box', x: 293, y: 392, w: 195, h: 132, ...C.proc, lines: [L('Steganography', 48, { s: 22, b: true }), L('after encryption', 86, { s: 21 })] },
    { id: 'e-cont', kind: 'box', x: 508, y: 392, w: 195, h: 132, ...C.proc, lines: [L('Containers', 48, { s: 27, b: true }), L('*.alh', 86, { s: 25 })] },
    { id: 'e-chat', kind: 'box', x: 722, y: 392, w: 195, h: 132, ...C.proc, lines: [L('Secure', 48, { s: 27, b: true }), L('Chat', 86, { s: 25 })] },
    { id: 'core', kind: 'box', x: 80, y: 620, w: 840, h: 156, ...C.core, lines: [L('Cryptographic Core (standard libraries)', 36, { s: 29, b: true }), L('AES-256-GCM · RSA-OAEP · RSA-PSS', 78, { s: 28 }), L('PBKDF2-HMAC-SHA-256 · SHA-256', 120, { s: 28 })] },
    { id: 'storage', kind: 'box', x: 80, y: 868, w: 840, h: 200, ...C.store, lines: [L('Local Storage on the Device', 40, { s: 28, b: true }), L('Encrypted private key (PKCS#8) · Contact book', 80, { s: 26 }), L('Containers *.alh · Audit log (SQLite)', 120, { s: 26 }), L('No plaintext or unencrypted private key is stored', 160, { s: 26 })] },
    { id: 'local-note', kind: 'text', x: 120, y: 1100, w: 760, h: 96, lines: [L('All cryptographic operations run locally,', 26, { s: 27, c: '#444' }), L('and passwords or private keys never leave the device', 72, { s: 27, c: '#444' })] },
    { id: 'channel', kind: 'box', x: 1010, y: 300, w: 480, h: 380, ...C.grey, lines: [L('External channel chosen by', 72, { s: 27, b: true }), L('the user (e-mail, messaging', 112, { s: 26 }), L('apps, USB)', 151, { s: 26 }), L('Carries: envelopes, carrier', 190, { s: 26 }), L('media and containers', 230, { s: 26 }), L('Untrusted: sees only', 270, { s: 26 }), L('encrypted data', 310, { s: 26 })] },
    { id: 'direct', kind: 'box', x: 1010, y: 760, w: 480, h: 220, ...C.green, lines: [L('Direct connection between the two devices', 73, { s: 21, b: true }), L('for the secure chat only', 110, { s: 26 }), L('with no intermediary server (FR-26)', 150, { s: 26 })] },
    { id: 'device-b', kind: 'frame', x: 1540, y: 240, w: 420, h: 760, stroke: BLUE, lw: 4, radius: 22, lines: [L('Remote Peer Device (B)', 52, { s: 32, b: true, c: BLUE }), L('(Windows or Android)', 102, { s: 26, c: '#444' })] },
    { id: 'b-app', kind: 'box', x: 1570, y: 400, w: 360, h: 240, ...C.proc, lines: [L('An independent copy of', 78, { s: 27, b: true }), L('the Al-Haris application', 121, { s: 27 }), L('with the same engines', 163, { s: 27 })] },
    { id: 'b-store', kind: 'box', x: 1570, y: 680, w: 360, h: 260, ...C.store, lines: [L('Independent local storage', 89, { s: 26, b: true }), L('its own keys, contact book', 131, { s: 26 }), L('and audit log', 173, { s: 26 })] },
    { id: 'noserver', kind: 'text', x: 1100, y: 1100, w: 760, h: 56, lines: [L('There is no central server in the architecture', 28, { s: 30, b: true, c: '#c00000' })] },
  ],
  links: [
    { id: 'l-ui', pts: [[500, 300], [500, 332]], color: GREY },
    { id: 'l-eng-core', pts: [[500, 526], [500, 618]], color: GREY, head: 'filled', start: 'filled' },
    { id: 'l-core-store', pts: [[500, 778], [500, 866]], color: GREY, head: 'filled', start: 'filled' },
    { id: 'l-a-ch', pts: [[962, 490], [1008, 490]], color: BLUE, head: 'filled' },
    { id: 'l-ch-b', pts: [[1492, 490], [1538, 490]], color: BLUE, head: 'filled' },
    { id: 'l-a-dir', pts: [[962, 870], [1008, 870]], color: BLUE, head: 'filled', start: 'filled' },
    { id: 'l-dir-b', pts: [[1492, 870], [1538, 870]], color: BLUE, head: 'filled', start: 'filled' },
  ],
};
export const architectureHighlights = {
  'device-a': ['device-a'],
  ui: ['ui', 'l-ui'],
  engines: ['engines-title', 'e-msg', 'e-stego', 'e-cont', 'e-chat'],
  core: ['core', 'l-eng-core'],
  storage: ['storage', 'l-core-store', 'local-note'],
  channel: ['channel', 'l-a-ch', 'l-ch-b'],
  direct: ['direct', 'l-a-dir', 'l-dir-b'],
  'device-b': ['device-b', 'b-app', 'b-store'],
  noserver: ['noserver', 'channel', 'direct'],
};

// ---------------------------------------------------------------- Fig. 3-3 Context Diagram
const ctxLabel = (lines, x, y) => ({ lines, x, y, s: 27, w: 460, c: '#111' });
export const contextDiagram = {
  W: 2000, H: 760,
  elements: [
    { id: 'user', kind: 'box', x: 40, y: 220, w: 340, h: 140, ...C.ent, lines: [L('User', 50, { s: 32, b: true }), L('(sender / recipient)', 94, { s: 28 })] },
    { id: 'system', kind: 'box', x: 780, y: 130, w: 440, h: 320, ...C.proc, radius: 26, band: 52, lines: [L('0', 27, { s: 32, b: true, c: '#2f5597' }), L('Al-Haris System', 163, { s: 34, b: true }), L('(Windows and Android)', 211, { s: 32 })] },
    { id: 'peer', kind: 'box', x: 1620, y: 220, w: 340, h: 140, ...C.ent, lines: [L('Remote Peer', 70, { s: 32, b: true })] },
    { id: 'stores-note', kind: 'text', x: 360, y: 630, w: 1280, h: 100, lines: [L('The local data stores (keys, files and containers, logs and settings) lie inside the system boundary', 30, { s: 27, c: '#444' }), L('and appear in the level-1 diagrams', 78, { s: 27, c: '#444' })] },
  ],
  links: [
    { id: 'user-in', pts: [[385, 260], [778, 260]], color: BLUE, head: 'filled', labels: [ctxLabel(['Passwords and operation', 'commands, messages, files', 'and media, public keys', 'and chat messages'], 580, 72)] },
    { id: 'user-out', pts: [[775, 323], [383, 323]], color: BLUE, head: 'filled', labels: [ctxLabel(['Fingerprint and public-key file,', 'protected outputs, recovered', 'data with verification status,', 'quality metrics and the audit log'], 580, 372)] },
    { id: 'peer-direct', pts: [[1222, 260], [1618, 260]], color: GREEN, head: 'filled', start: 'filled', labels: [ctxLabel(['Public key and its fingerprint (UC-02),', 'and encrypted, signed chat', 'messages (direct connection)'], 1420, 114)] },
    { id: 'peer-channel', pts: [[1222, 323], [1618, 323]], color: GREY, head: 'filled', start: 'filled', labels: [ctxLabel(['ALHARIS1. envelopes, carrier', 'media and *.alh containers', '(through any external channel', 'chosen by the user)'], 1420, 372)] },
  ],
};
export const contextHighlights = {
  system: ['system'],
  'user-in': ['user', 'system', 'user-in'],
  'user-out': ['user', 'system', 'user-out'],
  'peer-direct': ['peer', 'system', 'peer-direct'],
  'peer-channel': ['peer', 'system', 'peer-channel'],
  stores: ['system', 'stores-note'],
};

// ---------------------------------------------------------------- Fig. 3-4 DFD level 1, part one
const proc = (id, num, x, y, w, name, frs, nameSize = 28) => ({ id, kind: 'box', x, y, w, h: 192, ...C.proc, radius: 24, band: 52, lines: [L(num, 27, { s: 28, b: true, c: '#2f5597' }), L(name, 104, { s: nameSize, b: true }), L(frs, 144, { s: 27 })] });
const store = (id, label, x, y, w, h = 80, name) => ({ id, kind: 'box', x, y, w, h, ...C.store, radius: 2, compartment: name ? 92 : 0, lines: name ? [L(label, h / 2, { s: 28, b: true, x: 46 }), L(name, h / 2, { s: 28, x: 92 + (w - 92) / 2 })] : [L(label, h / 2, { s: 30, b: true })] });
const dup = (id, x, y, w, h, lines) => ({ id, kind: 'box', x, y, w, h, ...C.ent, radius: 4, dup: true, lines });
const arrow = (id, pts, both, color = GREY, labels) => ({ id, pts, color, head: 'filled', start: both ? 'filled' : undefined, labels });

export const dfd1Diagram = {
  W: 2000, H: 1200,
  elements: [
    { id: 'user', kind: 'box', x: 430, y: 36, w: 1530, h: 116, ...C.ent, radius: 4, lines: [L('User', 36, { s: 32, b: true }), L('(operation commands and input data ↕ results and verification status)', 82, { s: 28 })] },
    proc('p1', '1.0', 430, 300, 360, 'Key and Identity Management', 'FR-01–FR-06', 23),
    proc('p2', '2.0', 820, 300, 360, 'Encrypted Messaging', 'FR-07–FR-12'),
    proc('p3', '3.0', 1210, 300, 360, 'Embedding and Extraction', 'FR-13–FR-20, FR-34', 26),
    proc('p4', '4.0', 1600, 300, 360, 'Local Containers', 'FR-21–FR-25'),
    dup('peer-left', 20, 316, 220, 160, [L('Remote Peer', 80, { s: 30, b: true })]),
    store('d1-p1', 'D1', 545, 636, 125), store('d1-p2', 'D1', 875, 636, 125), store('d1-p3', 'D1', 1255, 636, 125), store('d2-p3', 'D2', 1405, 636, 125),
    store('d1-p4', 'D1', 1645, 636, 125), store('d2-p4', 'D2', 1795, 636, 125),
    dup('peer-bottom', 820, 955, 1140, 128, [L('Remote Peer', 44, { s: 30, b: true }), L('(through any external channel chosen by the user)', 88, { s: 27 })]),
    { id: 'legend', kind: 'box', x: 20, y: 784, w: 755, h: 320, fill: '#ffffff', stroke: '#aaaaaa', lw: 2, lines: [L('Data stores in this part:', 46, { s: 27, b: true, align: 'left', x: 24 }), L('D1 Keys and contact book', 102, { s: 27, align: 'left', x: 24 }), L('D2 User files and containers (*.alh)', 158, { s: 27, align: 'left', x: 24 }), L('Processes 1.0 to 4.0 write their events to', 214, { s: 27, align: 'left', x: 24 }), L('D4 Audit log (part two)', 270, { s: 27, align: 'left', x: 24 })] },
  ],
  links: [
    ...[610, 1000, 1390, 1780].map((x, i) => arrow('u-p' + (i + 1), [[x, 154], [x, 298]], true, BLUE)),
    arrow('peer-p1', [[242, 396], [428, 396]], true, GREEN, [{ lines: ['Public key'], x: 335, y: 365, s: 22, w: 200 }]),
    arrow('p1-d1', [[608, 494], [608, 634]], false),
    arrow('d1-p2', [[938, 634], [938, 494]], false),
    arrow('d1-p3', [[1318, 634], [1318, 494]], false),
    arrow('p3-d2', [[1468, 494], [1468, 634]], true),
    arrow('d1-p4', [[1708, 634], [1708, 494]], false),
    arrow('p4-d2', [[1858, 494], [1858, 634]], true),
    arrow('p2-peer', [[1130, 494], [1130, 953]], true, GREY, [{ lines: ['envelope', 'ALHARIS1.'], x: 1110, y: 792, s: 24, w: 200, align: 'right', c: '#555' }]),
    arrow('p3-peer', [[1220, 494], [1220, 953]], true, GREY, [{ lines: ['carrier medium'], x: 1240, y: 872, s: 24, w: 220, align: 'left', c: '#555' }]),
    arrow('p4-peer', [[1616, 494], [1616, 953]], true, GREY, [{ lines: ['container', '*.alh'], x: 1596, y: 792, s: 24, w: 200, align: 'right', c: '#555' }]),
  ],
};
export const dfd1Highlights = {
  user: ['user', 'p1', 'p2', 'p3', 'p4', 'u-p1', 'u-p2', 'u-p3', 'u-p4'],
  p1: ['p1', 'peer-left', 'peer-p1', 'p1-d1', 'd1-p1'],
  p2: ['p2', 'd1-p2', 'd1-p2', 'p2-peer', 'peer-bottom'],
  p3: ['p3', 'd1-p3', 'd2-p3', 'p3-d2', 'p3-peer', 'peer-bottom'],
  p4: ['p4', 'd1-p4', 'd2-p4', 'p4-d2', 'p4-peer', 'peer-bottom'],
  legend: ['legend', 'd1-p1', 'd1-p2', 'd1-p3', 'd1-p4', 'd2-p3', 'd2-p4'],
};

// ---------------------------------------------------------------- Fig. 3-5 DFD level 1, part two
export const dfd2Diagram = {
  W: 2000, H: 1000,
  elements: [
    { id: 'user', kind: 'box', x: 430, y: 36, w: 1530, h: 116, ...C.ent, radius: 4, lines: [L('User', 36, { s: 32, b: true }), L('(chat messages, log and settings commands ↕ incoming messages, verification status and the log)', 82, { s: 27 })] },
    proc('p5', '5.0', 560, 300, 400, 'Secure Chat', 'FR-26–FR-29'),
    proc('p6', '6.0', 1360, 300, 400, 'Audit and Settings', 'FR-30–FR-33'),
    { id: 'peer', kind: 'box', x: 20, y: 316, w: 260, h: 160, ...C.ent, radius: 4, lines: [L('Remote Peer', 80, { s: 30, b: true })] },
    store('d1', 'D1', 100, 660, 520, 88, 'Keys and contacts'),
    store('d3', 'D3', 660, 660, 460, 88, 'Encrypted chat log'),
    store('d4', 'D4', 1180, 660, 440, 88, 'Audit log (SQLite)'),
    store('d5', 'D5', 1660, 660, 300, 88, 'Settings'),
    { id: 'events', kind: 'box', x: 1180, y: 840, w: 440, h: 110, fill: '#ffffff', stroke: '#9e9e9e', dash: [10, 8], lw: 2, lines: [L('Audit events from processes', 38, { s: 26 }), L('1.0 to 4.0 (part one)', 76, { s: 26 })] },
    { id: 'notes', kind: 'text', x: 20, y: 845, w: 900, h: 100, lines: [L('A copy of the log is exported to the user with no confidential data (FR-31)', 26, { s: 26, c: '#444', align: 'left', x: 0 }), L('and the lock timeout is read from D5 to lock the session (FR-32)', 74, { s: 26, c: '#444', align: 'left', x: 0 })] },
  ],
  links: [
    arrow('u-p5', [[760, 154], [760, 298]], true, BLUE),
    arrow('u-p6', [[1560, 154], [1560, 298]], true, BLUE),
    arrow('peer-p5', [[282, 396], [558, 396]], true, GREEN, [{ lines: ['Encrypted, signed messages'], x: 420, y: 360, s: 23, w: 300 }, { lines: ['(direct connection)'], x: 420, y: 436, s: 23, w: 260 }]),
    arrow('d1-p5', [[600, 658], [600, 494]], false),
    arrow('p5-d3', [[880, 494], [880, 658]], true),
    arrow('p5-d4', [[940, 497], [1175, 672]], false),
    arrow('p6-d4', [[1460, 494], [1460, 658]], true),
    arrow('p6-d5', [[1700, 494], [1810, 658]], true),
    { id: 'ev-d4', pts: [[1400, 838], [1400, 750]], color: '#555', dash: true, head: 'filled' },
  ],
};
export const dfd2Highlights = {
  user: ['user', 'p5', 'p6', 'u-p5', 'u-p6'],
  p5: ['p5', 'peer', 'peer-p5'],
  'p5-stores': ['p5', 'd1', 'd3', 'd4', 'd1-p5', 'p5-d3', 'p5-d4'],
  p6: ['p6', 'd4', 'd5', 'p6-d4', 'p6-d5'],
  events: ['events', 'ev-d4', 'd4'],
  notes: ['notes', 'p6', 'd5', 'd4'],
};

// ---------------------------------------------------------------- Fig. 3-2 Conceptual Class Diagram
const cls = (id, x, y, w, h, name, sub, attrs, methods, attrH) => {
  const lines = [L(name, 32, { s: 32, b: true, c: BLUE }), L(sub, 76, { s: 28, c: '#2f5597' })];
  attrs.forEach((a, i) => lines.push(L(a, 138 + i * 50, { s: 28, align: 'left', x: 20 })));
  const mTop = 100 + attrH;
  methods.forEach((m, i) => lines.push(L(m, mTop + 38 + i * 50, { s: 28, align: 'left', x: 20 })));
  return { id, kind: 'box', x, y, w, h, ...C.proc, stroke: BLUE, radius: 8, header: 100, rules: [mTop], lines };
};
export const classDiagram = {
  W: 2000, H: 1400,
  elements: [
    cls('KeyIdentity', 40, 40, 610, 540, 'KeyIdentity', 'Identity and Keys', ['publicKey : PEM', 'encPrivateKey : PKCS#8', 'fingerprint : SHA-256', 'contacts : Contact[*]'], ['generate(bits)', 'exportPublic() / importContact()', 'unlock(password)', 'changePassword()'], 220),
    cls('CryptoCore', 690, 40, 610, 390, 'CryptoCore', 'Cryptographic Core', ['library : a standard cryptographic library'], ['aesGcmEncrypt() / aesGcmDecrypt()', 'rsaOaepWrap() / rsaOaepUnwrap()', 'rsaPssSign() / rsaPssVerify()', 'pbkdf2Derive() / sha256()'], 70),
    cls('AuditLog', 1340, 40, 620, 440, 'AuditLog', 'Audit Log', ['entries : (type, time,', 'status, sha256)', 'store : SQLite'], ['append(event)', 'list(filter)', 'export()'], 170),
    cls('Envelope', 40, 800, 455, 440, 'Envelope (ALHARIS1.)', 'Envelope', ['version', 'wrappedKeys[*]', 'iv · ciphertext · tag', 'signature'], ['build() / parse()', 'verify()'], 220),
    cls('StegoEngine', 520, 800, 455, 440, 'StegoEngine', 'Steganography Engine', ['carrier : PNG|WAV|AVI|', 'Text|Polyglot', 'marker : ALH1'], ['checkCapacity()', 'embed() / extract()', 'metrics()'], 170),
    cls('Container', 1000, 800, 455, 440, 'Container (*.alh)', 'Container', ['version · mode', 'salt | wrappedKey', 'iv · tag'], ['create()', 'open()', 'validatePaths()'], 170),
    cls('ChatSession', 1480, 800, 480, 340, 'ChatSession', 'Secure Chat', ['peer : Contact', 'sessionKey (RSA-OAEP)'], ['connect()', 'send() / receive()'], 120),
    { id: 'note', kind: 'text', x: 300, y: 1340, w: 1400, h: 56, lines: [L('Dashed arrows denote a dependency; the four lower classes depend on the three upper classes.', 28, { s: 27, c: '#444' })] },
  ],
  links: [
    { id: 'bus', pts: [[268, 704], [1720, 704]], dash: true, color: GREY },
    ...[[268, 'Envelope'], [748, 'StegoEngine'], [1228, 'Container'], [1720, 'ChatSession']].map(([x, c]) => ({ id: 'v-' + c, pts: [[x, 798], [x, 704]], dash: true, color: GREY })),
    { id: 'uses-key', pts: [[345, 704], [345, 582]], dash: true, color: GREY, head: 'open', labels: [{ lines: ['uses'], x: 362, y: 675, s: 26, w: 120, align: 'left' }] },
    { id: 'uses-core', pts: [[995, 704], [995, 432]], dash: true, color: GREY, head: 'open', labels: [{ lines: ['uses'], x: 1012, y: 675, s: 26, w: 120, align: 'left' }] },
    { id: 'logs', pts: [[1650, 704], [1650, 482]], dash: true, color: GREY, head: 'open', labels: [{ lines: ['logs to'], x: 1668, y: 675, s: 26, w: 140, align: 'left' }] },
  ],
};
const lowerC = ['Envelope', 'StegoEngine', 'Container', 'ChatSession'];
const depLinks = ['bus', ...lowerC.map((c) => 'v-' + c), 'uses-key', 'uses-core', 'logs'];
export const classHighlights = {
  upper: ['KeyIdentity', 'CryptoCore', 'AuditLog'],
  keyidentity: ['KeyIdentity'],
  cryptocore: ['CryptoCore'],
  auditlog: ['AuditLog'],
  lower: lowerC,
  deps: [...lowerC, 'KeyIdentity', 'CryptoCore', 'AuditLog', 'note', ...depLinks],
  code: null,
};

// ---------------------------------------------------------------- Fig. 3-6 Logical Model of the Local Database
const table = (id, x, y, w, name, rows) => {
  const lines = [L(name, 36, { s: 34, b: true, c: BLUE })];
  rows.forEach(([tag, f], i) => {
    const yy = 96 + i * 46;
    if (tag) lines.push(L(tag, yy, { s: 24, b: true, c: '#c55a11', align: 'left', x: 20 }));
    lines.push(L(f, yy, { s: 26, align: 'left', x: 88 }));
  });
  return { id, kind: 'box', x, y, w, h: 96 + rows.length * 46 - 10, ...C.proc, fill: '#ffffff', stroke: BLUE, radius: 6, header: 68, headerFill: '#dde4f0', lines };
};
const group = (id, x, y, w, h, t) => ({ id, kind: 'frame', x, y, w, h, stroke: '#9e9e9e', dash: [12, 9], lw: 2, radius: 16, depth: 0, lines: [L(t, 28, { s: 26, b: true, c: '#555', align: 'left', x: 20 })] });
export const erdDiagram = {
  W: 2000, H: 1120,
  elements: [
    group('g-d1', 30, 30, 980, 600, 'D1 Keys and contact book'), group('g-d3', 1030, 30, 940, 600, 'D3 Encrypted chat log'),
    group('g-d4', 30, 660, 980, 430, 'D4 Audit log'), group('g-d5', 1030, 660, 940, 430, 'D5 Settings'),
    table('key_pair', 60, 90, 440, 'key_pair', [['PK', 'key_id'], ['', 'owner_name'], ['', 'key_bits'], ['', 'public_key_pem'], ['', 'private_key_pem_enc'], ['UQ', 'fingerprint'], ['', 'is_primary'], ['', 'created_at']]),
    table('contact', 540, 90, 440, 'contact', [['PK', 'contact_id'], ['', 'display_name'], ['', 'public_key_pem'], ['', 'key_bits'], ['UQ', 'fingerprint'], ['', 'verified'], ['', 'verified_at'], ['', 'imported_at']]),
    table('conversation', 1060, 90, 400, 'conversation', [['PK', 'conversation_id'], ['FK', 'contact_id'], ['', 'created_at'], ['', 'last_message_at']]),
    table('chat_message', 1500, 90, 440, 'chat_message', [['PK', 'message_id'], ['FK', 'conversation_id'], ['', 'direction'], ['', 'sent_at'], ['', 'body_ciphertext'], ['', 'body_nonce'], ['', 'verification_status']]),
    table('audit_log', 60, 720, 520, 'audit_log', [['PK', 'event_id'], ['', 'occurred_at'], ['', 'operation_type'], ['', 'status'], ['', 'file_sha256']]),
    table('setting', 1060, 720, 440, 'setting', [['PK', 'name'], ['', 'value']]),
    { id: 'n-rel', kind: 'text', x: 1060, y: 400, w: 440, h: 120, lines: [L('1 contact : N conversations', 22, { s: 23, c: '#555', align: 'left', x: 0 }), L('1 conversation : N messages', 60, { s: 23, c: '#555', align: 'left', x: 0 }), L('(ON DELETE CASCADE, FR-05 / FR-29)', 98, { s: 23, c: '#555', align: 'left', x: 0 })] },
    { id: 'n-d2', kind: 'text', x: 1520, y: 530, w: 440, h: 80, lines: [L('Containers (*.alh, store D2) are files', 22, { s: 23, c: '#555', align: 'left', x: 0 }), L('on the device, not database rows.', 60, { s: 23, c: '#555', align: 'left', x: 0 })] },
    { id: 'n-index', kind: 'text', x: 600, y: 780, w: 400, h: 80, lines: [L('index (operation_type, occurred_at)', 22, { s: 23, c: '#555', align: 'left', x: 0 }), L('for filtering by type and date (FR-31)', 62, { s: 23, c: '#555', align: 'left', x: 0 })] },
    { id: 'n-setting', kind: 'text', x: 1060, y: 900, w: 600, h: 44, lines: [L('e.g. lock_timeout (FR-32), ui_language (FR-33)', 22, { s: 23, c: '#555', align: 'left', x: 0 })] },
  ],
  links: [
    { id: 'r-contact-conv', pts: [[980, 185], [1020, 185], [1020, 232], [1060, 232]], color: GREY, start: 'bar', head: 'crow' },
    { id: 'r-conv-msg', pts: [[1460, 185], [1480, 185], [1480, 232], [1500, 232]], color: GREY, start: 'bar', head: 'crow' },
  ],
};
export const erdHighlights = {
  overview: ['g-d1', 'g-d3', 'g-d4', 'g-d5', 'n-d2'],
  key_pair: ['key_pair', 'g-d1'],
  contact: ['contact', 'g-d1'],
  conversation: ['conversation', 'g-d3'],
  chat_message: ['chat_message', 'g-d3'],
  audit_log: ['audit_log', 'g-d4', 'n-index'],
  setting: ['setting', 'g-d5', 'n-setting'],
  relations: ['contact', 'conversation', 'chat_message', 'r-contact-conv', 'r-conv-msg', 'n-rel'],
  impl: ['contact', 'audit_log', 'n-index', 'setting'],
};
