// الشريحتان 34–35: معمارية الاتصال الحقيقية (iroh ومُرحّل n0) من الكود ومن توثيق مكتبة iroh 1.4.1،
// مع فصل صريح بين التصميم الموثق والتنفيذ والسلوك المرصود فعلًا.
import { STEPS, stepList, src, table, say } from './common.js';
import { irohScene } from '../scenes/irohnet.js';
import { stepper, kv } from '../lib/steps.js';
import { hex, randomBytes } from '../lib/bytes.js';

const S = {};
const SRC_IROH = 'net.rs (Node::start with presets::N0, ALPN alharis/chat/1, CONNECT_TIMEOUT 20 s, PATH_POLL 2 s, selected_is_direct) · api/chat.rs (chat_start, chat_connect: wait_online 10 s, handle_incoming, reject) · chat.rs (transport_key) · chat_thread_page.dart (labels, reconnect banner) · iroh 1.4.1 README and src/lib.rs, endpoint/presets.rs, address_lookup/pkarr.rs';

// 34 ---------------------------------------------------------------- Concepts
S.iroh = {
  html: () => `<p class="lead"><b>iroh</b> (Rust library, version 1.4.1 in <code>Cargo.lock</code>) opens encrypted <b>QUIC</b> connections between two devices identified by public keys. In Al-Haris it is used <b>only</b> under the secure chat (<code>net.rs</code>); the network runtime starts when the chat starts (NFR-04, NFR-12).</p>
    ${table(['Concept', 'What it means here'], [
      ['Peer / endpoint', 'Each running Al-Haris chat is an iroh endpoint. Its <b>Endpoint ID</b> is the public half of a 32-byte transport key, shown to the user as the 64-character connection address.'],
      ['Establishing a connection', 'A looks up B\'s Endpoint ID, reaches B first through B\'s home relay, then both try to open a direct path (hole punching).'],
      ['Direct peer-to-peer', 'UDP packets travel between the two devices\' IP addresses; no server is in the path. The app shows "مباشر".'],
      ['n0 relay', 'Relay servers run by number 0 (the iroh developers), selected by the default relay mode. They forward encrypted packets addressed to Endpoint IDs.'],
      ['Why a relay', 'Routers (NAT) and firewalls can block incoming connections. When no direct path is found, traffic keeps flowing over the relay. The app shows "عبر مُرحّل".'],
      ['Address lookup', 'The N0 preset also publishes each endpoint\'s home-relay address to n0\'s DNS service (pkarr) and resolves the peer from it; by default only relay addresses are published.'],
    ])}
    <h3>Can the relay read the messages?</h3>
    ${table(['Layer', 'Protection', 'Who holds the key'], [
      ['QUIC / TLS (iroh)', 'Connection encrypted end to end between the two Endpoint IDs; the relay "cannot read any traffic" (iroh README)', 'The two devices\' transport keys'],
      ['Al-Haris frame (inside)', 'AES-256-GCM per message + RSA-PSS signature; session key wrapped with RSA-OAEP', 'The two users\' RSA keys'],
    ])}
    <p class="note"><b>Still visible (analysis from the forwarding model):</b> the IP addresses of both devices, their Endpoint IDs, the time and size of packets and when sessions take place; n0's DNS service sees the published record and lookups. Al-Haris does not rely on iroh's encryption alone.</p>
    <h3>Documented design, implementation, observation</h3>
    ${table(['', 'Statement', 'Source'], [
      ['Documented', '"direct connection between the two devices … with no intermediary server" — the documentation never mentions iroh or relays', 'FR-26, Fig. 1-1, Fig. 2-6, Fig. 3-3, Fig. 3-5'],
      ['Implemented', 'Direct path first; n0 relay as fallback; n0 DNS/pkarr for address lookup; no automatic reconnection', 'net.rs, api/chat.rs, iroh presets.rs'],
      ['Observed in this review', 'Two local endpoints (no relay) exchanged 100 frames and closed cleanly; the "unreachable" banner was captured on Windows. A real relay-assisted or hole-punched session between two devices was <b>not</b> observed (two-device test blocked)', 'T-CORE_cargo_test.log (net::tests), windows/tour/60, TEST_SCENARIOS.xlsx TS-CM-04'],
    ])}
    ${src(SRC_IROH)}`,
  scene: (el) => {
    const sc = irohScene(el);
    if (!sc) return null;
    sc.apply({
      on: ['A-NA', 'direct', 'NB-B'], show: ['NA-R', 'R-NB', 'A-D', 'B-D'],
      packets: [{ route: ['A-NA', 'direct', 'NB-B'], t: 'AES-GCM frame inside QUIC' }],
      status: { t: 'Overview: direct path (green) · relay path (gold) · address lookup (violet)', c: '' },
    });
    sc.readout('<b>Two-layer packet</b><br>Gold core = Al-Haris frame (AES-256-GCM + RSA-PSS). Cyan shell = QUIC/TLS from iroh. Next slide: step through the three connection modes.');
    return sc;
  },
};

// 35 ---------------------------------------------------------------- Modes
const idA = hex(randomBytes(32));
const idB = hex(randomBytes(32));
const sh = (id) => id.slice(0, 6) + '…' + id.slice(-4);
const RELAY_PATH = ['A-NA', 'NA-R', 'R-NB', 'NB-B'];
const DIRECT_PATH = ['A-NA', 'direct', 'NB-B'];
const BACK = (route) => ({ route: [...route].reverse(), rev: route.map(() => true) });
const ST = {
  off: { t: 'غير متصل · not connected', c: '' },
  online: { t: 'Online · home relay connected', c: '' },
  relaying: { t: 'Connecting through the relay…', c: 'key' },
  direct: { t: 'مباشر · direct', c: 'ok' },
  relay: { t: 'عبر مُرحّل · via relay', c: 'key' },
};
const PLANS = {
  direct: {
    start: { status: ST.off, sub: { A: `Endpoint ID ${sh(idA)}`, B: `Endpoint ID ${sh(idB)}` }, detail: kv([['Endpoint ID A (example)', idA], ['transport key', '32 B random, stored wrapped with A\'s own RSA key (setting transport_key.<fp>)'], ['preset', 'presets::N0'], ['ALPN', 'alharis/chat/1']]) },
    home: { on: ['A-NA', 'NA-R', 'R-NB', 'NB-B', 'A-D', 'B-D'], packets: [{ route: ['A-NA', 'A-D'], t: 'publish home relay' }, { route: ['NB-B', 'B-D'], rev: [true, false], t: 'publish home relay' }], status: ST.online, detail: kv([['published', 'signed record: home relay address (relay-only by default)'], ['service', 'n0 DNS / pkarr']]) },
    exchange: { show: [], status: ST.off, sub: { A: `contact B = ${sh(idB)}` }, detail: kv([['stored in', 'contact.endpoint_id'], ['validated as', '64 hexadecimal characters']]) },
    dial: { on: ['A-NA', 'A-D', ...RELAY_PATH], packets: [{ route: ['A-NA', 'A-D'], t: `lookup ${sh(idB)}` }, { route: RELAY_PATH, t: 'QUIC handshake' }], status: ST.relaying, detail: kv([['timeout', '20 s (CONNECT_TIMEOUT)'], ['authenticated', 'B\'s Endpoint ID (TLS)']]) },
    punch: { on: DIRECT_PATH, show: ['NA-R', 'R-NB'], packets: [{ route: DIRECT_PATH, t: 'UDP hole punch' }, { ...BACK(DIRECT_PATH), t: 'UDP hole punch' }], status: ST.direct, detail: kv([['path check', 'every 2 s (PATH_POLL)'], ['direct when', 'selected path is an IP path'], ['relay', 'no longer involved']]) },
    handshake: { on: DIRECT_PATH, packets: [{ route: DIRECT_PATH, t: 'hello' }, { ...BACK(DIRECT_PATH), t: 'ack', hold: 0.5 }], status: ST.direct, sub: { B: 'known contact ✓ · PSS ✓' }, detail: kv([['B accepts', 'only a fingerprint present in its contacts'], ['logged', 'CHAT_SESSION success']]) },
    messages: { on: DIRECT_PATH, packets: [{ route: DIRECT_PATH, t: 'msg' }, { ...BACK(DIRECT_PATH), t: 'msg' }], status: ST.direct },
  },
  relay: {
    start: { on: ['A-NA', 'NA-R', 'R-NB', 'NB-B'], status: ST.online, sub: { A: `contact B = ${sh(idB)}` } },
    dial: { on: RELAY_PATH, packets: [{ route: RELAY_PATH, t: 'QUIC handshake' }], status: ST.relaying },
    fail: { on: RELAY_PATH, fail: ['direct'], packets: [{ route: DIRECT_PATH, t: 'UDP probe (blocked)' }], status: { t: 'Hole punching failed', c: 'bad' }, sub: { NA: 'restrictive NAT / firewall', NB: 'restrictive NAT / firewall' } },
    forward: { on: RELAY_PATH, fail: ['direct'], packets: [{ route: RELAY_PATH, t: 'msg' }, { ...BACK(RELAY_PATH), t: 'msg' }], status: ST.relay, sub: { R: 'forwards by Endpoint ID · cannot decrypt' }, detail: kv([['relay forwards', 'encrypted QUIC packets'], ['inside', 'AES-256-GCM + RSA-PSS Al-Haris frame']]) },
    metadata: { on: RELAY_PATH, show: ['A-D', 'B-D'], packets: [{ route: RELAY_PATH, t: 'msg' }], status: ST.relay, sub: { R: 'sees: IPs · Endpoint IDs · sizes · timing', D: 'sees: published records · lookups' }, detail: kv([['content', 'not readable'], ['metadata', 'IP addresses, Endpoint IDs, packet sizes and times, session times']]) },
    label: { on: RELAY_PATH, show: ['direct'], packets: [{ route: RELAY_PATH, t: 'msg' }], status: ST.relay, detail: kv([['UI label', 'عبر مُرحّل'], ['switch', 'to "مباشر" if a direct path appears (PathChanged event)']]) },
  },
  failure: {
    address: { status: { t: 'لم يُحفظ عنوان اتصال لهذه الجهة · no address', c: 'bad' }, dim: ['R', 'D'], detail: kv([['no address', 'لم يُحفظ عنوان اتصال لهذه الجهة'], ['invalid address', 'عنوان الاتصال غير صالح']]) },
    'relay-down': { fail: ['NA-R', 'R-NB'], show: ['direct', 'A-NA', 'NB-B'], dim: ['R'], status: { t: 'Relay unreachable: wait ≤ 10 s, then try anyway', c: 'key' }, detail: kv([['wait_online', '10 s, result not fatal'], ['still possible', 'direct path when B is directly reachable']]) },
    timeout: { fail: ['direct', 'R-NB'], on: ['A-NA', 'NA-R'], dim: ['B', 'NB'], packets: [{ route: ['A-NA', 'NA-R'], t: 'no answer' }], status: { t: 'تعذّر الوصول للطرف · unreachable after 20 s', c: 'bad' }, detail: kv([['logged', 'CHAT_SESSION failure'], ['suggestion shown', 'the other party must open the chat too, or send an envelope through any app (UC-09 2a)'], ['evidence', 'windows/tour/60-chat-unreachable.png']]) },
    identity: { on: DIRECT_PATH, packets: [{ route: DIRECT_PATH, t: 'hello (unknown key)' }], status: { t: 'Rejected · CHAT_REJECT', c: 'bad' }, sub: { B: 'unknown fingerprint → close' }, detail: kv([['message', 'رُفض اتصال من طرف غير موجود في جهات الاتصال'], ['shown to the user', 'nothing from the rejected peer']]) },
    drop: { fail: ['direct'], show: ['A-NA', 'NB-B'], status: { t: 'غير متصل · connection lost', c: 'bad' }, detail: kv([['on close', 'connection removed, Closed event'], ['sending now', 'الاتصال مغلق'], ['history', 'stays encrypted in chat_message']]) },
    reconnect: { on: DIRECT_PATH, packets: [{ route: DIRECT_PATH, t: 'new hello · new K' }, { ...BACK(DIRECT_PATH), t: 'ack', hold: 0.5 }], status: { t: 'إعادة الاتصال pressed → new session', c: 'ok' }, detail: kv([['automatic reconnection', 'none'], ['message queue', 'none'], ['new session key', 'yes, random 32 B']]) },
  },
};
const MODES = { direct: 'iroh-direct', relay: 'iroh-relay', failure: 'iroh-failure' };
S['iroh-modes'] = {
  html: () => `<p class="lead">Choose a mode with the buttons in the scene, then step through it. Every step follows the code paths in <code>net.rs</code> and <code>api/chat.rs</code>.</p>
    <p data-mode class="mode-name"></p>${stepList()}
    ${table(['Implemented limit', 'Value'], [['Connect timeout', '20 s → "تعذّر الوصول للطرف"'], ['Wait for relay before dialling', '≤ 10 s, not fatal'], ['Path re-check', 'every 2 s'], ['Frame size', '≤ 1 MiB, u32 length prefix'], ['Accepted peers', 'contacts only (by fingerprint in hello)'], ['Reconnection', 'manual: "إعادة الاتصال" button']])}
    <div class="gallery single"><figure data-full="../evidence/windows/tour/60-chat-unreachable.png"><img src="../evidence/windows/tour/60-chat-unreachable.png" alt="Unreachable peer banner" loading="lazy"><figcaption><b>Observed failure handling (Windows)</b><span>windows/tour/60-chat-unreachable.png · UI tour</span></figcaption></figure></div>
    ${src(SRC_IROH)}`,
  scene: (el) => {
    const sc = irohScene(el);
    if (!sc) return null;
    let mode = 'direct';
    const setName = () => {
      const m = document.querySelector('#panel [data-mode]');
      if (m) m.innerHTML = `Mode: <b>${{ direct: '1 · Direct peer-to-peer', relay: '2 · Relay-assisted', failure: '3 · Failure and reconnection' }[mode]}</b>`;
    };
    const st = stepper(el, {
      steps: STEPS[MODES[mode]],
      interval: 4600,
      onStep: (i, s) => {
        const p = PLANS[mode][s.id] || {};
        sc.apply({ show: [], ...p });
        say(`<b>${s.title}</b><br>${s.body}`);
        return p.detail;
      },
    });
    setName();
    return {
      mode(m) { mode = m; setName(); st.setSteps(STEPS[MODES[m]]); },
      dispose() { st.dispose(); sc.dispose(); },
    };
  },
  actions: [
    { label: '1 · Direct P2P', run: (h) => h?.mode('direct') },
    { label: '2 · Relay-assisted', run: (h) => h?.mode('relay') },
    { label: '3 · Failure / reconnection', run: (h) => h?.mode('failure') },
  ],
};

export default S;
