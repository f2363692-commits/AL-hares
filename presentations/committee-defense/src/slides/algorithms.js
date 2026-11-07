// الشرائح 19–33: سير عمل كل خوارزمية خطوة بخطوة بقيم محسوبة فعلًا في المتصفح.
// المصدر الأكاديمي: الفصل الثاني من التوثيق والمعايير المرجعية فيه؛ التحقق من التنفيذ: haris_core/src.
import { DOC, STEPS, fig, figRef, stepList, src, table, list, say, short, group4, identities, figureAction } from './common.js';
import { flowScene } from '../scenes/flow.js';
import { figureOverlay } from '../scenes/diagram.js';
import { aesScene } from '../scenes/aesstate.js';
import { bitPlaneScene } from '../scenes/bitplanes.js';
import { zwScene } from '../scenes/extra.js';
import { layoutScene } from '../scenes/layout3d.js';
import { chunkScene } from '../scenes/chunks.js';
import { stepper, kv } from '../lib/steps.js';
import { THREE, COLORS, mat } from '../lib/stage.js';
import { gcmEncrypt, gcmDecrypt } from '../lib/gcm.js';
import { encryptBlock } from '../lib/aes.js';
import { sha256 as sha, word } from '../lib/sha256.js';
import { oaepTrace, oaepUnwrapTrace, pssTrace } from '../lib/rsapad.js';
import { utf8, fromUtf8, hex, bitsOf, concat, u16be, u32be, randomBytes, equal, xor, fingerprintDisplay } from '../lib/bytes.js';
import { ssim, psnr } from '../lib/metrics.js';
import * as A from '../lib/alharis.js';

const S = {};
const subtle = globalThis.crypto.subtle;

/** مشهد سير عمل: العُقد + الشكل الأصلي (اختياري) + الخطوات. plan[stepId] = {on, flows, packets, bad, ok, sub, detail, say} */
function flowSlide(el, spec, steps, plan, figure) {
  const nodes = spec.nodes.map((n) => ({ ...n, at: typeof n.at === 'string' ? steps.findIndex((s) => s.id === n.at) : n.at }));
  const f = flowScene(el, { ...spec, nodes });
  if (!f) return null;
  const fg = figure && DOC.figures[figure];
  const overlay = fg ? figureOverlay(el, fg.file, `Original Fig. ${figure} — ${fg.caption} (§${fg.sectionNo}, p. ${fg.page})`) : null;
  const st = stepper(el, {
    steps,
    onStep: (i, s) => {
      const p = plan[s.id] || {};
      f.apply({ i, ...p });
      f.readout(p.say ?? `<b>${s.title}</b><br>${s.body}`);
      return p.detail;
    },
  });
  return { flow: f, overlay, stepper: st, dispose() { st.dispose(); overlay?.dispose(); f.dispose(); } };
}
const N = (id, t, pos, c, at, w = 3.4) => ({ id, t, pos, c, at, w, h: 0.9 });

// قيم مشتركة تُحسب مرة: ظرف حقيقي من Alice إلى Bob
let envCache = null;
async function demoEnvelope() {
  envCache ??= (async () => {
    const { alice, bob } = await identities();
    const text = 'Meet at the north gate at 9';
    const env = await A.envelopeSeal(text, alice, [A.publicOnly(bob)]);
    const parsed = A.envelopeParse(env.binary);
    const contacts = [A.publicOnly(alice)];
    const open = await A.envelopeOpen(env.armored, contacts, bob);
    const tampered = env.binary.slice();
    tampered[tampered.length - 300] ^= 1; // بايت داخل النص المشفّر
    const badCt = await A.envelopeOpen(A.PREFIX + btoa(String.fromCharCode(...tampered)), contacts, bob);
    const unknown = await A.envelopeOpen(env.armored, [], bob);
    const notMine = await A.envelopeOpen(env.armored, contacts, alice);
    const badFormat = await A.envelopeOpen('ALHARIS1.@@@', contacts, bob);
    return { alice, bob, text, env, parsed, open, badCt, unknown, notMine, badFormat };
  })();
  return envCache;
}

// 19 ---------------------------------------------------------------- Key roles (Fig. 2-1)
S.keyroles = {
  html: () => `${fig('2-1')}${stepList()}
    <p class="note">Values in the scene are generated now in the browser: a PBKDF2 derivation with 100,000 iterations, a random session key and a real RSA-2048 key pair with its SHA-256 fingerprint.</p>
    ${src(`Documentation §2.1.1.1–2.1.1.7, ${figRef('2-1')}, Table 2-1 · keys.rs, crypto.rs, sealed.rs`)}`,
  scene: async (el) => {
    const steps = STEPS.keyroles;
    const { alice } = await identities();
    const salt = randomBytes(16);
    const t0 = performance.now();
    const derived = await A.deriveKey('committee-password', salt, 100_000);
    const ms = performance.now() - t0;
    const session = randomBytes(32);
    const spec = {
      camera: [0, 1, 21],
      nodes: [
        N('password', 'User password', [-7, 4.2], COLORS.plain, 'password'),
        N('pbkdf2', 'PBKDF2-HMAC-SHA-256', [-7, 1.6], COLORS.salt, 'pbkdf2'),
        N('derived', 'What the derived key protects', [-7, -1.6], COLORS.aad, 'derived'),
        N('session', 'Random session key (256-bit)', [0, 4.2], COLORS.key, 'session'),
        N('aes', 'AES-256-GCM', [0, 1.6], COLORS.cipher, 'aes'),
        N('aesuse', 'What AES-256-GCM encrypts', [0, -1.6], COLORS.aad, 'aes'),
        N('rsa', 'RSA key pair', [7, 4.6], COLORS.steel, 'rsa'),
        N('oaep', 'RSA-OAEP (SHA-256)', [7, 2.6], COLORS.nonce, 'oaep'),
        N('pss', 'RSA-PSS (SHA-256)', [7, 0.7], COLORS.sig, 'pss'),
        N('sha', 'SHA-256 fingerprint', [7, -1.2], COLORS.white, 'sha'),
        N('rsause', 'Where RSA keys are used', [7, -3.4], COLORS.aad, 'sha'),
      ],
      edges: [
        { a: 'password', b: 'pbkdf2', c: COLORS.salt }, { a: 'pbkdf2', b: 'derived', c: COLORS.salt }, { a: 'pbkdf2', b: 'aes', c: COLORS.key },
        { a: 'session', b: 'aes', c: COLORS.key }, { a: 'aes', b: 'aesuse' }, { a: 'aes', b: 'oaep', c: COLORS.nonce },
        { a: 'rsa', b: 'oaep', c: COLORS.nonce, lift: 0.4 }, { a: 'rsa', b: 'pss', c: COLORS.sig, lift: 0.6 }, { a: 'rsa', b: 'sha', lift: 0.8 }, { a: 'sha', b: 'rsause' },
      ],
    };
    const plan = {
      password: { on: ['password'], sub: { password: '"committee-password" (demo)' }, detail: kv([['Stored?', 'never'], ['Sent?', 'never']]) },
      pbkdf2: { on: ['password', 'pbkdf2'], flows: [['password', 'pbkdf2']], sub: { pbkdf2: 'salt 16 B · c = 100,000' }, detail: kv([['salt', hex(salt)], ['iterations', '100,000'], ['derived key', hex(derived)], ['time in this browser', `${ms.toFixed(0)} ms`]]) },
      derived: { on: ['pbkdf2', 'derived'], flows: [['pbkdf2', 'derived'], ['pbkdf2', 'aes']], sub: { derived: 'PKCS#8 · containers · stego' }, detail: kv([['protects', 'RSA private key (PBES2 in PKCS#8)'], ['is the AES key', 'containers and stego in password mode']]) },
      session: { on: ['session'], packets: [], sub: { session: short(session, 8) }, detail: kv([['session key', hex(session)], ['source', 'OsRng (CSPRNG), new for every operation']]) },
      aes: { on: ['session', 'aes', 'aesuse'], flows: [['session', 'aes'], ['aes', 'aesuse']], sub: { aes: '12-B nonce · 128-bit tag', aesuse: 'messages · chat · payloads · containers' } },
      rsa: { on: ['rsa'], sub: { rsa: `${alice.bits}-bit · e = 65537` }, detail: kv([['modulus', `${alice.bits} bits`], ['public key (SPKI DER)', `${alice.spki.length} bytes`]]) },
      oaep: { on: ['rsa', 'oaep', 'aes'], flows: [['rsa', 'oaep'], ['aes', 'oaep']], packets: [{ a: 'aes', b: 'oaep', t: 'session key', c: COLORS.key }], sub: { oaep: 'recipient public key' } },
      pss: { on: ['rsa', 'pss'], flows: [['rsa', 'pss']], sub: { pss: 'sender private key' } },
      sha: { on: ['rsa', 'sha', 'rsause'], flows: [['rsa', 'sha'], ['sha', 'rsause']], sub: { sha: fingerprintDisplay(alice.fp).slice(0, 19) + '…', rsause: 'OAEP · PSS · fingerprint' }, detail: kv([['fingerprint (64 hex, groups of 4)', fingerprintDisplay(alice.fp)]]) },
    };
    return flowSlide(el, spec, steps, plan, '2-1');
  },
  actions: [figureAction],
};

// 20 ---------------------------------------------------------------- Hybrid workflow (Fig. 2-2)
S.hybrid = {
  html: () => `${fig('2-2')}${stepList()}
    <p class="note"><b>Order in the code:</b> Fig. 2-2 shows encryption (2) before key wrapping (3). <code>envelope.rs::seal</code> wraps first, because the wrapped keys belong to the header that GCM authenticates as AAD. The resulting envelope has the same parts.</p>
    ${src(`Documentation §2.1.2.2–2.1.2.3, ${figRef('2-2')} · envelope.rs (seal, open) · FR-07…FR-12 · real envelope built now with two RSA-2048 keys`)}`,
  scene: async (el) => {
    const d = await demoEnvelope();
    const p = d.parsed;
    const wrapped = p.recipients[0].wrapped;
    const tag = p.ct.subarray(p.ct.length - 16);
    const steps = STEPS.hybrid;
    const spec = {
      camera: [0, 0.5, 23],
      nodes: [
        N('pre', 'Precondition: fingerprints verified', [0, 6.2], COLORS.steel, 'pre', 5),
        N('session', '1 Session key', [-6.5, 4.4], COLORS.key, 'session'),
        N('wrap', '2 RSA-OAEP wrap', [-6.5, 2.4], COLORS.nonce, 'wrap'),
        N('encrypt', '3 AES-256-GCM', [-6.5, 0.4], COLORS.cipher, 'encrypt'),
        N('sign', '4 RSA-PSS sign', [-6.5, -1.6], COLORS.sig, 'sign'),
        N('build', '5 ALHARIS1. envelope', [-6.5, -3.6], COLORS.aad, 'build'),
        N('transport', 'Any external channel', [0, -3.6], COLORS.steel, 'transport'),
        N('format', 'R1 Format', [6.5, 4.4], COLORS.steel, 'format'),
        N('verify', 'R2 Signature', [6.5, 2.4], COLORS.sig, 'verify'),
        N('unwrap', 'R3 Key recovery', [6.5, 0.4], COLORS.nonce, 'unwrap'),
        N('gcm', 'R4 GCM check', [6.5, -1.6], COLORS.cipher, 'gcm'),
        N('show', 'R5 Display', [6.5, -3.6], COLORS.tag, 'show'),
        N('reject', 'Rejected: no content shown', [0, -5.6], COLORS.fail, 'reject', 4.4),
      ],
      edges: [
        { a: 'session', b: 'wrap', c: COLORS.key }, { a: 'session', b: 'encrypt', c: COLORS.key, lift: -0.8 }, { a: 'wrap', b: 'encrypt', c: COLORS.aad },
        { a: 'encrypt', b: 'sign' }, { a: 'sign', b: 'build' }, { a: 'build', b: 'transport', c: COLORS.aad }, { a: 'transport', b: 'format', c: COLORS.aad, lift: 3 },
        { a: 'format', b: 'verify' }, { a: 'verify', b: 'unwrap' }, { a: 'unwrap', b: 'gcm' }, { a: 'gcm', b: 'show', c: COLORS.tag },
        { a: 'format', b: 'reject', c: COLORS.fail, lift: 0.4 }, { a: 'verify', b: 'reject', c: COLORS.fail, lift: 0.4 }, { a: 'gcm', b: 'reject', c: COLORS.fail, lift: 0.4 },
      ],
    };
    const step = (k) => d.open.steps[k]?.note ?? '';
    const plan = {
      pre: { on: ['pre'] },
      session: { on: ['session'], sub: { session: short(d.env.sessionKey, 6) }, detail: kv([['session key K', hex(d.env.sessionKey)]]) },
      wrap: { on: ['session', 'wrap'], flows: [['session', 'wrap']], packets: [{ a: 'session', b: 'wrap', t: 'K', c: COLORS.key }], sub: { wrap: `${wrapped.length} B for Bob` }, detail: kv([['recipient fingerprint', short(p.recipients[0].fp, 8)], ['wrapped key', short(wrapped, 16)], ['length', `${wrapped.length} bytes (RSA-2048)`]]) },
      encrypt: { on: ['wrap', 'encrypt'], flows: [['wrap', 'encrypt'], ['session', 'encrypt']], sub: { encrypt: `ct ${p.ct.length - 16} B + tag 16 B` }, detail: kv([['plaintext', `"${d.text}" (${utf8(d.text).length} B)`], ['nonce', hex(p.nonce)], ['AAD = header', `${p.header.length} bytes`], ['ciphertext', short(p.ct.subarray(0, p.ct.length - 16), 12)], ['tag', hex(tag)]]) },
      sign: { on: ['encrypt', 'sign'], flows: [['encrypt', 'sign']], sub: { sign: `${p.sig.length} B` }, detail: kv([['signed range', `${p.signed.length} bytes (version … tag)`], ['signature', short(p.sig, 16)]]) },
      build: { on: ['sign', 'build'], flows: [['sign', 'build']], sub: { build: d.env.armored.slice(0, 18) + '…' }, detail: kv([['binary', `${d.env.binary.length} bytes`], ['text', `${d.env.armored.length} characters`], ['begins', d.env.armored.slice(0, 40) + '…']]) },
      transport: { on: ['build', 'transport', 'format'], flows: [['build', 'transport'], ['transport', 'format']], packets: [{ a: 'transport', b: 'format', t: 'ALHARIS1.…', c: COLORS.aad }] },
      format: { on: ['format'], ok: ['format'], sub: { format: 'valid' }, detail: kv([['result', step(0)]]) },
      verify: { on: ['verify'], ok: ['format', 'verify'], flows: [['format', 'verify']], sub: { verify: 'valid' }, detail: kv([['sender', step(1)], ['RSA-PSS', step(2)]]) },
      unwrap: { on: ['unwrap'], ok: ['format', 'verify', 'unwrap'], flows: [['verify', 'unwrap']], detail: kv([['my fingerprint', step(3)], ['RSA-OAEP', step(4)]]) },
      gcm: { on: ['gcm'], ok: ['format', 'verify', 'unwrap', 'gcm'], flows: [['unwrap', 'gcm']], detail: kv([['AES-256-GCM', step(5)]]) },
      show: { on: ['show'], ok: ['format', 'verify', 'unwrap', 'gcm', 'show'], flows: [['gcm', 'show']], sub: { show: `"${d.open.text}"` }, detail: kv([['displayed text', d.open.text]]) },
      reject: { on: ['reject'], bad: ['reject', 'format', 'verify', 'gcm'], flows: [['format', 'reject'], ['verify', 'reject'], ['gcm', 'reject']], detail: kv([['invalid Base64 / format', d.badFormat.error], ['unknown sender', d.unknown.error], ['opened by a non-recipient', d.notMine.error], ['one ciphertext bit flipped', d.badCt.error]]), say: `<b>Real rejections (no content shown)</b><br>Unknown sender: ${d.unknown.error}<br>Flipped bit: ${d.badCt.error}` },
    };
    return flowSlide(el, spec, steps, plan, '2-2');
  },
  actions: [figureAction],
};

// 21 ---------------------------------------------------------------- AES rounds
const AES_AT = { input: 0, schedule: 0, round0: 1, sub: 2, shift: 3, mix: 4, ark: 5, final: 54, output: 56, use: 56 };
S.aes = {
  html: () => `<p class="lead">AES is a 128-bit substitution–permutation block cipher (FIPS 197 [2]); with a 256-bit key it runs <b>14 rounds</b>.</p>
    ${stepList()}
    <p class="note"><b>Educational scope:</b> the state values are the FIPS 197 Appendix C.3 test vector, computed live and checked against the standard's expected output. Al-Haris never calls AES on its own; it uses <code>aes_gcm::Aes256Gcm</code> (RustCrypto).</p>
    ${src('FIPS 197 [2] · Documentation §2.1.1.3 · crypto.rs · src/lib/aes.js (vector check in tests)')}`,
  scene: (el) => {
    const key = Uint8Array.from({ length: 32 }, (_, i) => i);
    const pt = Uint8Array.from({ length: 16 }, (_, i) => i * 0x11);
    const r = encryptBlock(key, pt, true);
    const sc = aesScene(el);
    if (!sc) return null;
    sc.load(r.trace);
    let timer = 0;
    const play = (from, to) => {
      clearInterval(timer);
      let i = from;
      sc.go(i);
      timer = setInterval(() => {
        if (globalThis.__alharisPaused) return;
        if (++i > to) return clearInterval(timer);
        sc.go(i);
      }, 260);
    };
    const t = (i) => r.trace[i];
    const st = stepper(el, {
      steps: STEPS.aes,
      interval: 4200,
      onStep: (i, s) => {
        clearInterval(timer);
        if (s.id === 'middle') play(6, 53);
        else if (s.id === 'final') play(54, 56);
        else sc.go(AES_AT[s.id]);
        const at = s.id === 'middle' ? 53 : AES_AT[s.id];
        const rows = [['state', hex(t(at).state)], ['round · operation', `${t(at).round} · ${t(at).step}`]];
        if (s.id === 'schedule') rows.push(['round key 0', hex(r.roundKeys[0])], ['round key 14', hex(r.roundKeys[14])], ['round keys', `${r.roundKeys.length} × 16 bytes`]);
        if (s.id === 'output') rows.push(['expected (FIPS 197 C.3)', '8ea2b7ca516745bfeafc49904b496089'], ['match', hex(r.out) === '8ea2b7ca516745bfeafc49904b496089' ? 'yes' : 'NO']);
        return kv(rows);
      },
    });
    return { dispose() { clearInterval(timer); st.dispose(); sc.dispose(); } };
  },
};

// 22 ---------------------------------------------------------------- GCM
S.gcm = {
  html: () => `<div class="eq">Cᵢ = Pᵢ ⊕ AES<sub>K</sub>(CBᵢ) &nbsp;(Eq. 2.1)<br>T = GHASH<sub>H</sub>(A, C) ⊕ AES<sub>K</sub>(J0) &nbsp;(Eq. 2.1.1)</div>
    ${stepList()}
    <p class="note"><b>Educational scope:</b> a 27-byte message (two blocks) with fixed demo inputs, computed by an educational GCM (<code>src/lib/gcm.js</code>) and checked byte for byte against the browser's WebCrypto AES-GCM. Real envelopes use a random nonce and the full header as AAD.</p>
    ${src('NIST SP 800-38D [3] · Documentation §2.1.1.3 · crypto.rs (gcm_encrypt/gcm_decrypt), envelope.rs, sealed.rs, chat.rs')}`,
  scene: async (el) => {
    const K = sha(utf8('Al-Haris committee demo key'));
    const Nn = sha(utf8('demo nonce')).subarray(0, 12);
    const P = utf8('Meet at the north gate at 9');
    const AAD = utf8('ALHARIS header');
    const r = gcmEncrypt(K, Nn, AAD, P);
    const web = await A.gcmSeal(K, Nn, AAD, P);
    const same = equal(web, concat(r.ct, r.tag));
    const bad = r.ct.slice();
    bad[0] ^= 1;
    const dec = gcmDecrypt(K, Nn, AAD, bad, r.tag);
    const T = r.trace;
    const spec = {
      camera: [0, 0.5, 23],
      nodes: [
        N('K', 'Key K (256-bit)', [-7, 5], COLORS.key, 'inputs', 3), N('N', 'Nonce N (96-bit)', [-2.4, 5], COLORS.nonce, 'inputs', 3),
        N('P', 'Plaintext P', [2.4, 5], COLORS.plain, 'inputs', 3), N('A', 'AAD A (header)', [7, 5], COLORS.aad, 'inputs', 3),
        N('H', 'H = AES_K(0¹²⁸)', [-7, 2.5], COLORS.steel, 'h', 3), N('J0', 'J0 = N ‖ 0³¹ ‖ 1', [-2.4, 2.5], COLORS.nonce, 'j0', 3),
        N('CB', 'CB1, CB2 = inc32', [1.2, 2.5], COLORS.nonce, 'ctr', 3), N('KS', 'AES_K(CBᵢ) keystream', [1.2, 0.3], COLORS.key, 'xor', 3.4),
        N('X', 'Cᵢ = Pᵢ ⊕ keystream', [5.2, 0.3], COLORS.cipher, 'xor', 3.4), N('C', 'Ciphertext C', [5.2, -2], COLORS.cipher, 'xor', 3),
        N('G', 'GHASH_H(A, C, lengths)', [-2.4, -2], COLORS.aad, 'ghash', 3.8), N('E0', 'AES_K(J0)', [-7, -2], COLORS.key, 'tag', 3),
        N('T', 'Tag T (128-bit)', [-4.6, -4.4], COLORS.tag, 'tag', 3), N('O', 'Output (N, C ‖ T)', [1.2, -4.4], COLORS.aad, 'output', 3.4),
        N('U', 'Used by Al-Haris', [6.6, -4.4], COLORS.steel, 'use', 3),
      ],
      edges: [
        { a: 'K', b: 'H', c: COLORS.key }, { a: 'N', b: 'J0', c: COLORS.nonce }, { a: 'J0', b: 'CB', c: COLORS.nonce }, { a: 'CB', b: 'KS', c: COLORS.nonce },
        { a: 'K', b: 'KS', c: COLORS.key, lift: 1.5 }, { a: 'KS', b: 'X', c: COLORS.key }, { a: 'P', b: 'X', c: COLORS.plain, lift: 0.5 }, { a: 'X', b: 'C' },
        { a: 'H', b: 'G', c: COLORS.aad, lift: -0.5 }, { a: 'A', b: 'G', c: COLORS.aad, lift: 3 }, { a: 'C', b: 'G' }, { a: 'J0', b: 'E0', c: COLORS.nonce, lift: -0.8 },
        { a: 'K', b: 'E0', c: COLORS.key, lift: -0.6 }, { a: 'G', b: 'T', c: COLORS.tag }, { a: 'E0', b: 'T', c: COLORS.tag }, { a: 'T', b: 'O', c: COLORS.tag }, { a: 'C', b: 'O' }, { a: 'O', b: 'U' },
      ],
    };
    const ghashLast = T.ghash[T.ghash.length - 1];
    const plan = {
      inputs: { on: ['K', 'N', 'P', 'A'], sub: { K: short(K, 4), N: short(Nn, 4), P: `${P.length} B`, A: `${AAD.length} B` }, detail: kv([['K', hex(K)], ['N', hex(Nn)], ['P', `"${fromUtf8(P)}"`], ['A', `"${fromUtf8(AAD)}"`]]) },
      h: { on: ['K', 'H'], flows: [['K', 'H']], sub: { H: short(T.H, 4) }, detail: kv([['H', hex(T.H)]]) },
      j0: { on: ['N', 'J0'], flows: [['N', 'J0']], sub: { J0: short(T.J0, 4) }, detail: kv([['J0', hex(T.J0)]]) },
      ctr: { on: ['J0', 'CB'], flows: [['J0', 'CB']], detail: kv(T.counters.map((c, i) => [`CB${i + 1}`, hex(c)])) },
      xor: { on: ['CB', 'KS', 'X', 'C', 'P'], flows: [['CB', 'KS'], ['K', 'KS'], ['KS', 'X'], ['P', 'X'], ['X', 'C']], sub: { C: short(r.ct, 4) }, detail: kv([...T.keystream.map((k, i) => [`keystream ${i + 1}`, hex(k)]), ['C', hex(r.ct)]]) },
      ghash: { on: ['H', 'A', 'C', 'G'], flows: [['H', 'G'], ['A', 'G'], ['C', 'G']], detail: kv(T.ghash.map((g, k) => [`Y${k + 1} after ${g.kind} block`, hex(g.Y)])), sub: { G: short(ghashLast.Y, 4) } },
      tag: { on: ['G', 'E0', 'T'], flows: [['G', 'T'], ['E0', 'T'], ['J0', 'E0'], ['K', 'E0']], sub: { T: short(r.tag, 4) }, detail: kv([['AES_K(J0)', hex(T.EJ0)], ['T', hex(r.tag)]]) },
      output: { on: ['O', 'T', 'C'], flows: [['T', 'O'], ['C', 'O']], ok: ['O'], detail: kv([['ciphertext ‖ tag', hex(concat(r.ct, r.tag))], ['WebCrypto AES-GCM gives the same bytes', same ? 'yes' : 'NO']]) },
      tamper: { on: ['C', 'G', 'T'], bad: ['C', 'T'], flows: [['C', 'G'], ['G', 'T']], sub: { C: 'bit 0 flipped' }, detail: kv([['tag received', hex(r.tag)], ['tag recomputed', hex(dec.expected)], ['result', dec.ok ? 'accepted (unexpected)' : 'rejected, no plaintext released']]) },
      use: { on: ['O', 'U'], flows: [['O', 'U']], sub: { U: 'envelopes · stego · containers · chat' } },
    };
    return flowSlide(el, spec, STEPS.gcm, plan);
  },
};

// 23 ---------------------------------------------------------------- PBKDF2
async function hmac(keyBytes, msg) {
  const k = await subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await subtle.sign('HMAC', k, msg));
}
S.pbkdf2 = {
  html: () => `<div class="eq">K = PBKDF2(HMAC-SHA-256, P, S, c = 100000, dkLen = 256 bit) &nbsp;(Eq. 2.1.4)<br>T₁ = U₁ ⊕ U₂ ⊕ … ⊕ U<sub>c</sub>, &nbsp; U₁ = HMAC(P, S ‖ INT(1)), &nbsp; Uⱼ = HMAC(P, Uⱼ₋₁)</div>
    ${stepList()}
    <p class="note">The first three iterations are computed one by one with WebCrypto HMAC; for c = 3 their XOR equals WebCrypto's own PBKDF2 — the check is shown in the scene. The full 100,000-iteration key is then derived and timed in this browser.</p>
    ${src('NIST SP 800-132 [5] · Documentation §2.1.1.6 · crypto.rs (PBKDF2_ITERATIONS, MIN_ITER, MAX_ITER), keys.rs (PBES2) · evidence T-CORE_nfr_release.log')}`,
  scene: async (el) => {
    const P = utf8('committee-password');
    const salt = randomBytes(16);
    const u1 = await hmac(P, concat(salt, Uint8Array.of(0, 0, 0, 1)));
    const u2 = await hmac(P, u1);
    const u3 = await hmac(P, u2);
    const manual3 = xor(xor(u1, u2), u3);
    const web3 = await A.deriveKey(P, salt, 3);
    const t0 = performance.now();
    const key = await A.deriveKey(P, salt, 100_000);
    const ms = performance.now() - t0;
    const spec = {
      camera: [0, 0.5, 22],
      nodes: [
        N('P', 'Password P', [-6.6, 4.4], COLORS.plain, 'inputs', 3), N('S', 'Salt S (16 B)', [-2.2, 4.4], COLORS.salt, 'inputs', 3),
        N('c', 'c = 100,000', [2.2, 4.4], COLORS.steel, 'inputs', 3), N('dk', 'dkLen = 256 bits', [6.6, 4.4], COLORS.steel, 'inputs', 3),
        N('B', 'One block: T₁', [6.6, 1.9], COLORS.aad, 'block', 3), N('M', 'HMAC-SHA-256 keyed by P', [-4.4, 1.9], COLORS.salt, 'hmac', 4),
        N('U1', 'U₁', [-6.6, -0.8], COLORS.nonce, 'u1', 2.6), N('U2', 'U₂', [-2.2, -0.8], COLORS.nonce, 'u2', 2.6),
        N('U3', 'U₃ …', [2.2, -0.8], COLORS.nonce, 'u2', 2.6), N('Uc', 'U₁₀₀₀₀₀', [6.6, -0.8], COLORS.nonce, 'xor', 2.6),
        N('X', 'T₁ = U₁ ⊕ … ⊕ U₁₀₀₀₀₀', [-3, -3.6], COLORS.key, 'xor', 4.2), N('K', 'Derived 256-bit key', [2.6, -3.6], COLORS.key, 'key', 3.4),
        N('use', 'PKCS#8 · containers · stego', [7.2, -3.6], COLORS.aad, 'use', 3.4),
      ],
      edges: [
        { a: 'P', b: 'M', c: COLORS.plain }, { a: 'S', b: 'M', c: COLORS.salt }, { a: 'M', b: 'U1', c: COLORS.salt }, { a: 'U1', b: 'U2', c: COLORS.nonce },
        { a: 'U2', b: 'U3', c: COLORS.nonce }, { a: 'U3', b: 'Uc', c: COLORS.nonce }, { a: 'c', b: 'Uc', lift: 0.3 }, { a: 'dk', b: 'B' },
        { a: 'U1', b: 'X', c: COLORS.key, lift: 0.2 }, { a: 'U2', b: 'X', c: COLORS.key, lift: 0.2 }, { a: 'U3', b: 'X', c: COLORS.key, lift: 0.2 }, { a: 'Uc', b: 'X', c: COLORS.key, lift: 0.2 },
        { a: 'X', b: 'K', c: COLORS.key }, { a: 'K', b: 'use' },
      ],
    };
    const plan = {
      inputs: { on: ['P', 'S', 'c', 'dk'], sub: { S: short(salt, 4) }, detail: kv([['P', '"committee-password" (demo)'], ['S', hex(salt)], ['c', '100,000'], ['dkLen', '256 bits = 32 bytes']]) },
      block: { on: ['dk', 'B'], flows: [['dk', 'B']], detail: kv([['SHA-256 output', '32 bytes'], ['blocks needed', '⌈32 / 32⌉ = 1']]) },
      hmac: { on: ['P', 'S', 'M'], flows: [['P', 'M'], ['S', 'M']], detail: kv([['inner', 'SHA-256((P ⊕ ipad) ‖ m)'], ['outer', 'SHA-256((P ⊕ opad) ‖ inner)'], ['ipad / opad', '0x36 / 0x5c repeated (block of 64 bytes)']]) },
      u1: { on: ['M', 'U1'], flows: [['M', 'U1']], sub: { U1: short(u1, 4) }, detail: kv([['message', `S ‖ 00000001 = ${hex(salt)}00000001`], ['U₁', hex(u1)]]) },
      u2: { on: ['U1', 'U2', 'U3'], flows: [['U1', 'U2'], ['U2', 'U3']], sub: { U2: short(u2, 4), U3: short(u3, 4) }, detail: kv([['U₂', hex(u2)], ['U₃', hex(u3)]]) },
      xor: { on: ['U1', 'U2', 'U3', 'Uc', 'X'], flows: [['U1', 'X'], ['U2', 'X'], ['U3', 'X'], ['Uc', 'X'], ['U3', 'Uc'], ['c', 'Uc']], detail: kv([['U₁ ⊕ U₂ ⊕ U₃ (manual)', hex(manual3)], ['WebCrypto PBKDF2, c = 3', hex(web3)], ['equal', equal(manual3, web3) ? 'yes — the chain is the real algorithm' : 'NO']]) },
      key: { on: ['X', 'K'], ok: ['K'], flows: [['X', 'K']], sub: { K: short(key, 4) }, detail: kv([['key (c = 100,000)', hex(key)], ['time in this browser', `${ms.toFixed(0)} ms`]]) },
      use: { on: ['K', 'use'], flows: [['K', 'use']], detail: kv([['stored with the data', 'iterations (u32) + salt (16 B)'], ['accepted when reading', '10,000 … 10,000,000']]) },
      cost: { on: ['c', 'Uc', 'K'], detail: kv([['NFR-05 target', '0.2–0.8 s'], ['measured (release, laptop)', '0.015 s (T-CORE_nfr_release.log)'], ['measured here (browser)', `${(ms / 1000).toFixed(3)} s`]]) },
    };
    return flowSlide(el, spec, STEPS.pbkdf2, plan);
  },
};

// 24 ---------------------------------------------------------------- SHA-256
S.sha256 = {
  html: () => `${stepList()}
    <p class="note"><b>Educational scope:</b> an 8-byte message, so one 512-bit block. The register bars are the real 32-bit values of a … h after each round (educational implementation of FIPS 180-4 in <code>src/lib/sha256.js</code>, digest checked against WebCrypto). Al-Haris uses the <code>sha2</code> crate.</p>
    ${src('NIST FIPS 180-4 [19] · Documentation §2.1.1.7 · crypto.rs (sha256), keys.rs (fingerprint) · store.rs (file_sha256)')}`,
  scene: async (el) => {
    const M = utf8('Al-Haris');
    const tr = sha(M, true);
    const blk = tr.blocks[0];
    const web = new Uint8Array(await subtle.digest('SHA-256', M));
    const H0 = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const spec = {
      camera: [0, -0.5, 23], target: [0, -0.8, 0],
      nodes: [
        N('M', 'Message M', [-6.6, 4.6], COLORS.plain, 'input', 3), N('pad', 'Padding → 512 bits', [-2.2, 4.6], COLORS.steel, 'pad', 3),
        N('W', 'W0 … W15', [2.2, 4.6], COLORS.nonce, 'words', 3), N('sch', 'W16 … W63', [6.6, 4.6], COLORS.nonce, 'schedule', 3),
        N('init', 'H0 … H7 → a … h', [-6.6, 2], COLORS.key, 'init', 3), N('round', 'Round t (×64)', [-2.2, 2], COLORS.cipher, 'round1', 3),
        N('add', 'Hᵢ = Hᵢ₋₁ + (a … h)', [2.2, 2], COLORS.aad, 'add', 3.4), N('dig', '256-bit digest', [6.6, 2], COLORS.tag, 'digest', 3),
        N('use', 'Fingerprints · PSS · OAEP · HMAC · audit', [6.6, -0.5], COLORS.steel, 'use', 4.2),
      ],
      edges: [
        { a: 'M', b: 'pad' }, { a: 'pad', b: 'W' }, { a: 'W', b: 'sch', c: COLORS.nonce }, { a: 'init', b: 'round', c: COLORS.key },
        { a: 'sch', b: 'round', c: COLORS.nonce, lift: 1.2 }, { a: 'round', b: 'add' }, { a: 'add', b: 'dig', c: COLORS.tag }, { a: 'dig', b: 'use' },
      ],
    };
    const fs = flowSlide(el, spec, STEPS.sha256, {}, null);
    if (!fs) return null;
    // ثمانية أعمدة للسجلات a … h بقيمها الحقيقية
    const s = fs.flow.stage;
    const bars = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1, 0.8), mat(COLORS.cipher, { emissive: COLORS.cipher, emissiveIntensity: 0.2 }));
      m.position.set(-5.95 + i * 1.7, -4.2, 0);
      s.scene.add(m);
      const l = s.label('abcdefgh'[i], 'big');
      m.add(l);
      const v = s.label('', 'mono');
      m.add(v);
      bars.push({ m, l, v });
    }
    const setRegs = (regs, label) => regs.forEach((x, i) => {
      const h = 0.15 + (x / 2 ** 32) * 3;
      bars[i].m.scale.y = h;
      bars[i].m.position.y = -5.6 + h / 2;
      bars[i].l.position.set(0, 0.5 / h + 0.1, 0);
      bars[i].v.position.set(0, -0.5 / h - 0.25, 0);
      bars[i].v.el.textContent = word(x);
      bars[i].label = label;
    });
    let timer = 0;
    const PLAN = {
      input: { on: ['M'], sub: { M: '"Al-Haris"' }, detail: kv([['M (UTF-8)', hex(M)], ['length', `${M.length} bytes = ${M.length * 8} bits`]]) },
      pad: { on: ['M', 'pad'], flows: [['M', 'pad']], detail: kv([['padded block', hex(tr.padded)]]) },
      words: { on: ['pad', 'W'], flows: [['pad', 'W']], detail: kv(blk.W.slice(0, 16).map((w, i) => [`W${i}`, word(w)])) },
      schedule: { on: ['W', 'sch'], flows: [['W', 'sch']], detail: kv([16, 17, 18, 62, 63].map((i) => [`W${i}`, word(blk.W[i])])) },
      init: { on: ['init'], regs: H0, detail: kv(H0.map((h, i) => [`H${i}`, word(h)])) },
      round1: { on: ['init', 'round', 'sch'], flows: [['init', 'round'], ['sch', 'round']], regs: blk.rounds[0], detail: kv(blk.rounds[0].map((x, i) => ['abcdefgh'[i], word(x)])) },
      rounds: { on: ['round'], flows: [['sch', 'round']], play: true, detail: kv(blk.rounds[63].map((x, i) => [`${'abcdefgh'[i]} after round 64`, word(x)])) },
      add: { on: ['round', 'add'], flows: [['round', 'add']], regs: blk.H, detail: kv(blk.H.map((h, i) => [`H${i}`, word(h)])) },
      digest: { on: ['add', 'dig'], ok: ['dig'], flows: [['add', 'dig']], regs: blk.H, detail: kv([['digest', hex(tr.digest)], ['WebCrypto SHA-256', hex(web)], ['equal', equal(tr.digest, web) ? 'yes' : 'NO']]) },
      use: { on: ['dig', 'use'], flows: [['dig', 'use']], regs: blk.H },
    };
    fs.stepper.dispose();
    const st = stepper(el, {
      steps: STEPS.sha256,
      onStep: (i, stp) => {
        clearInterval(timer);
        const p = PLAN[stp.id];
        fs.flow.apply({ i, ...p });
        fs.flow.readout(`<b>${stp.title}</b><br>${stp.body}`);
        if (p.play) {
          let t = 1;
          setRegs(blk.rounds[0]);
          timer = setInterval(() => {
            if (globalThis.__alharisPaused) return;
            if (t > 63) return clearInterval(timer);
            setRegs(blk.rounds[t]);
            fs.flow.readout(`<b>Round ${t + 1} of 64</b><br>a = ${word(blk.rounds[t][0])} · e = ${word(blk.rounds[t][4])}`);
            t++;
          }, 70);
        } else if (p.regs) setRegs(p.regs);
        return p.detail;
      },
    });
    setRegs(H0);
    return { dispose() { clearInterval(timer); st.dispose(); fs.flow.dispose(); } };
  },
};

// 25 ---------------------------------------------------------------- RSA-OAEP
S.oaep = {
  html: () => `${stepList()}
    <p class="note">Computed now on a real RSA-2048 key: the EME-OAEP encoding is built step by step (RFC 8017 §7.1), raised to e mod n with JavaScript BigInt, and the resulting 256-byte ciphertext is <b>decrypted by WebCrypto</b> back to the same session key — proof that the intermediate values are the real algorithm.</p>
    ${src('RFC 8017 [4] §7.1 · Documentation §2.1.1.4, Eq. 2.1.2 · keys.rs (oaep_wrap / oaep_unwrap: Oaep::new::&lt;Sha256&gt;, empty label)')}`,
  scene: async (el) => {
    const { bob } = await identities();
    const K = randomBytes(32);
    const t = await oaepTrace(bob, K);
    const u = await oaepUnwrapTrace(bob, t.c);
    const spec = {
      camera: [0, 0.5, 22],
      nodes: [
        N('K', 'Session key K (32 B)', [-6.6, 4.4], COLORS.key, 'inputs', 3.2), N('PK', 'Recipient public key (n, e)', [-1.8, 4.4], COLORS.steel, 'inputs', 3.6),
        N('L', 'Label (empty)', [2.6, 4.4], COLORS.steel, 'inputs', 2.6), N('lh', 'lHash = SHA-256(L)', [6.6, 4.4], COLORS.white, 'lhash', 3),
        N('DB', 'DB = lHash ‖ PS ‖ 01 ‖ K', [-3.6, 1.8], COLORS.aad, 'db', 4), N('seed', 'Random seed (32 B)', [3.6, 1.8], COLORS.salt, 'seed', 3.2),
        N('mdb', 'maskedDB = DB ⊕ MGF1(seed)', [-3.6, -0.8], COLORS.nonce, 'mask1', 4.2), N('ms', 'maskedSeed = seed ⊕ MGF1(maskedDB)', [3.6, -0.8], COLORS.nonce, 'mask2', 4.6),
        N('EM', 'EM = 00 ‖ maskedSeed ‖ maskedDB', [-3.6, -3.4], COLORS.cipher, 'em', 4.4), N('c', 'c = EMᵉ mod n', [2.2, -3.4], COLORS.cipher, 'rsa', 2.8),
        N('back', 'Unwrap → K', [6.8, -3.4], COLORS.tag, 'unwrap', 2.6),
      ],
      edges: [
        { a: 'L', b: 'lh' }, { a: 'lh', b: 'DB', c: COLORS.white }, { a: 'K', b: 'DB', c: COLORS.key }, { a: 'DB', b: 'mdb', c: COLORS.aad }, { a: 'seed', b: 'mdb', c: COLORS.salt },
        { a: 'mdb', b: 'ms', c: COLORS.nonce }, { a: 'seed', b: 'ms', c: COLORS.salt }, { a: 'mdb', b: 'EM' }, { a: 'ms', b: 'EM' }, { a: 'EM', b: 'c' }, { a: 'PK', b: 'c', lift: 2 }, { a: 'c', b: 'back', c: COLORS.tag },
      ],
    };
    const plan = {
      inputs: { on: ['K', 'PK', 'L'], sub: { K: short(K, 4), PK: `${t.k * 8}-bit · e = 65537` }, detail: kv([['K', hex(K)], ['k (modulus bytes)', String(t.k)]]) },
      lhash: { on: ['L', 'lh'], flows: [['L', 'lh']], detail: kv([['lHash', hex(t.lHash)]]) },
      db: { on: ['lh', 'K', 'DB'], flows: [['lh', 'DB'], ['K', 'DB']], sub: { DB: `${t.DB.length} B` }, detail: kv([['PS (zeros)', `${t.ps.length} bytes`], ['DB', short(t.DB, 20)], ['DB tail', hex(t.DB.subarray(t.DB.length - 33))]]) },
      seed: { on: ['seed'], sub: { seed: short(t.seed, 4) }, detail: kv([['seed', hex(t.seed)]]) },
      mask1: { on: ['DB', 'seed', 'mdb'], flows: [['DB', 'mdb'], ['seed', 'mdb']], detail: kv([['MGF1(seed, 223)', short(t.dbMask, 20)], ['maskedDB', short(t.maskedDB, 20)]]) },
      mask2: { on: ['mdb', 'seed', 'ms'], flows: [['mdb', 'ms'], ['seed', 'ms']], detail: kv([['MGF1(maskedDB, 32)', hex(t.seedMask)], ['maskedSeed', hex(t.maskedSeed)]]) },
      em: { on: ['mdb', 'ms', 'EM'], flows: [['mdb', 'EM'], ['ms', 'EM']], sub: { EM: `${t.EM.length} B` }, detail: kv([['EM', short(t.EM, 24)]]) },
      rsa: { on: ['EM', 'PK', 'c'], flows: [['EM', 'c'], ['PK', 'c']], sub: { c: `${t.c.length} B` }, detail: kv([['c (wrapped key)', short(t.c, 24)], ['WebCrypto RSA-OAEP decrypts c to K', t.ok ? 'yes' : 'NO']]) },
      unwrap: { on: ['c', 'back'], ok: ['back'], flows: [['c', 'back']], detail: kv([['cᵈ mod n = EM', equal(u.EM, t.EM) ? 'yes' : 'NO'], ['lHash check', u.lHashOk ? 'passed' : 'failed'], ['recovered K', hex(u.K)], ['equal to K', equal(u.K, K) ? 'yes' : 'NO']]) },
      why: { on: ['K', 'c'], detail: kv([['maximum message, RSA-2048 + OAEP-SHA-256', `${t.k} − 2·32 − 2 = ${t.k - 66} bytes`], ['what Al-Haris wraps', '32-byte session key only']]) },
    };
    return flowSlide(el, spec, STEPS.oaep, plan);
  },
};

// 26 ---------------------------------------------------------------- RSA-PSS
S.pss = {
  html: () => `${stepList()}
    <p class="note">The data signed here is the real signed range of the envelope from slide 20 (version … tag). The EMSA-PSS encoding is built step by step (RFC 8017 §9.1), signed with BigInt, and the signature is then <b>verified by WebCrypto</b>.</p>
    ${src('RFC 8017 [4] §9.1 · Documentation §2.1.1.5, Eq. 2.1.3 · keys.rs (pss_sign: Pss::new::&lt;Sha256&gt;, salt = 32 B; signs sha256(msg)) · envelope.rs, chat.rs')}`,
  scene: async (el) => {
    const d = await demoEnvelope();
    const M = d.parsed.signed;
    const t = await pssTrace(d.alice, M);
    const M2 = M.slice();
    M2[40] ^= 1;
    const tampered = await subtle.verify({ name: 'RSA-PSS', saltLength: 32 }, d.alice.pssPub, t.s, M2);
    const spec = {
      camera: [0, 0.5, 22],
      nodes: [
        N('M', 'Data M (version … tag)', [-6.6, 4.4], COLORS.plain, 'inputs', 3.6), N('mh', 'mHash = SHA-256(M)', [-2, 4.4], COLORS.white, 'mhash', 3.2),
        N('salt', 'Salt (32 B random)', [2.4, 4.4], COLORS.salt, 'salt', 3), N('SK', 'Sender private key', [6.6, 4.4], COLORS.key, 'inputs', 3),
        N('H', 'H = SHA-256(0⁸ ‖ mHash ‖ salt)', [-1.8, 1.8], COLORS.white, 'h', 4.4), N('DB', 'DB = PS ‖ 01 ‖ salt', [-6.6, -0.8], COLORS.aad, 'db', 3.2),
        N('mdb', 'maskedDB = DB ⊕ MGF1(H)', [-1.8, -0.8], COLORS.nonce, 'db', 3.8), N('EM', 'EM = maskedDB ‖ H ‖ bc', [3.4, -0.8], COLORS.cipher, 'em', 3.6),
        N('s', 'Signature s = EMᵈ mod n', [6.6, 1.8], COLORS.sig, 'sign', 3.6), N('V', 'Verify: sᵉ mod n → compare H', [-1, -3.6], COLORS.tag, 'verify', 4.4),
        N('U', 'Envelopes · hello · ack · chat frames', [5.6, -3.6], COLORS.steel, 'use', 4.2),
      ],
      edges: [
        { a: 'M', b: 'mh' }, { a: 'mh', b: 'H', c: COLORS.white }, { a: 'salt', b: 'H', c: COLORS.salt }, { a: 'salt', b: 'DB', c: COLORS.salt, lift: 3 },
        { a: 'DB', b: 'mdb' }, { a: 'H', b: 'mdb', c: COLORS.white }, { a: 'mdb', b: 'EM' }, { a: 'H', b: 'EM', c: COLORS.white }, { a: 'EM', b: 's', c: COLORS.sig },
        { a: 'SK', b: 's', c: COLORS.key }, { a: 's', b: 'V', c: COLORS.sig, lift: 1.5 }, { a: 'V', b: 'U' },
      ],
    };
    const plan = {
      inputs: { on: ['M', 'SK'], sub: { M: `${M.length} B` }, detail: kv([['M', short(M, 20)], ['key', `RSA-${d.alice.bits} (Alice)`]]) },
      mhash: { on: ['M', 'mh'], flows: [['M', 'mh']], detail: kv([['mHash', hex(t.mHash)]]) },
      salt: { on: ['salt'], sub: { salt: short(t.salt, 4) }, detail: kv([['salt', hex(t.salt)]]) },
      h: { on: ['mh', 'salt', 'H'], flows: [['mh', 'H'], ['salt', 'H']], detail: kv([["M′", hex(t.Mp)], ['H', hex(t.H)]]) },
      db: { on: ['DB', 'mdb', 'H'], flows: [['salt', 'DB'], ['DB', 'mdb'], ['H', 'mdb']], detail: kv([['DB tail', hex(t.DB.subarray(t.DB.length - 33))], ['maskedDB', short(t.maskedDB, 20)]]) },
      em: { on: ['mdb', 'H', 'EM'], flows: [['mdb', 'EM'], ['H', 'EM']], detail: kv([['EM', short(t.EM, 24)], ['last byte', '0x' + hex(t.EM.subarray(t.EM.length - 1))]]) },
      sign: { on: ['EM', 'SK', 's'], flows: [['EM', 's'], ['SK', 's']], sub: { s: `${t.s.length} B` }, detail: kv([['s', short(t.s, 24)]]) },
      verify: { on: ['s', 'V'], ok: ['V'], flows: [['s', 'V']], detail: kv([['sᵉ mod n = EM', t.recovered ? 'yes' : 'NO'], ['WebCrypto RSA-PSS verify', t.webcrypto ? 'valid' : 'INVALID']]) },
      tamper: { on: ['M', 'V'], bad: ['M', 'V'], sub: { M: 'byte 40 changed' }, detail: kv([['verify on changed M', tampered ? 'valid (unexpected)' : 'invalid → "توقيع غير صالح"']]) },
      use: { on: ['V', 'U'], flows: [['V', 'U']] },
    };
    return flowSlide(el, spec, STEPS.pss, plan);
  },
};

// 27 ---------------------------------------------------------------- Stego workflow (Fig. 2-3, 2-4)
async function stegoFrame(text, password = 'committee') {
  return A.frameSeal(A.payloadEncode(1, '', utf8(text)), { password, iterations: 100_000 });
}
S['stego-flow'] = {
  html: () => `${fig('2-3')}${fig('2-4', 'second')}${stepList()}
    ${src(`Documentation §2.1.3.1–2.1.3.3, ${figRef('2-3')}, ${figRef('2-4')}, Table 2-2 · stego/mod.rs (Payload, Frame::seal), sealed.rs, detect.rs, api/system.rs (safe write)`)}`,
  scene: async (el) => {
    const secret = 'Change the meeting to Thursday';
    const frame = await stegoFrame(secret);
    const blob = frame.subarray(4);
    const opened = await A.sealedOpen(A.MAGIC_STEGO, blob, { password: 'committee' });
    let wrong = '';
    try { await A.sealedOpen(A.MAGIC_STEGO, blob, { password: 'wrong' }); } catch (e) { wrong = e.message; }
    const cap = (256 * 256 * 3) / 8;
    const spec = {
      camera: [0, 0.4, 23],
      nodes: [
        N('prepare', '1 Data preparation', [-7, 4.4], COLORS.plain, 'prepare', 3), N('mode', 'Key protection by mode', [-2.4, 2], COLORS.salt, 'mode', 3.4),
        N('encrypt', '2 Mandatory AES-256-GCM', [-2.4, 4.4], COLORS.cipher, 'encrypt', 3.6), N('frame', 'Frame: len ‖ ALH1 block', [2.4, 2], COLORS.aad, 'frame', 3.6),
        N('capacity', '3 Carrier + capacity', [2.4, 4.4], COLORS.steel, 'capacity', 3.2), N('embed', '4 Embedding', [7, 4.4], COLORS.nonce, 'embed', 3),
        N('output', 'Carrier: PNG · WAV · AVI · text · polyglot', [0, -0.6], COLORS.steel, 'output', 5.6),
        N('identify', 'E1 Identify + extract', [-7, -3.4], COLORS.steel, 'identify', 3.2), N('key', 'E2 Key recovery', [-2.4, -3.4], COLORS.salt, 'key', 3),
        N('gcm', 'E3 GCM verification', [2.4, -3.4], COLORS.cipher, 'gcm', 3.2), N('release', 'E4 Release data', [7, -3.4], COLORS.tag, 'release', 3),
      ],
      edges: [
        { a: 'prepare', b: 'encrypt' }, { a: 'mode', b: 'encrypt', c: COLORS.salt }, { a: 'encrypt', b: 'frame', c: COLORS.cipher }, { a: 'frame', b: 'capacity' },
        { a: 'capacity', b: 'embed' }, { a: 'embed', b: 'output', c: COLORS.nonce }, { a: 'output', b: 'identify', c: COLORS.nonce }, { a: 'identify', b: 'key' },
        { a: 'key', b: 'gcm' }, { a: 'gcm', b: 'release', c: COLORS.tag },
      ],
    };
    const plan = {
      prepare: { on: ['prepare'], sub: { prepare: `kind 1 (text) · ${utf8(secret).length} B` }, detail: kv([['payload', `01 0000 ‖ "${secret}"`]]) },
      mode: { on: ['mode'], sub: { mode: 'password · PBKDF2 100k' }, detail: kv([['mode byte', '01 = password (02 = recipient)'], ['iterations', hex(blob.subarray(6, 10)) + ' = 100,000'], ['salt', hex(blob.subarray(10, 26))]]) },
      encrypt: { on: ['prepare', 'mode', 'encrypt'], flows: [['prepare', 'encrypt'], ['mode', 'encrypt']], detail: kv([['magic', `${hex(blob.subarray(0, 4))} = "ALH1"`], ['version', hex(blob.subarray(4, 5))], ['nonce', hex(blob.subarray(26, 38))], ['ciphertext ‖ tag', `${blob.length - 38} bytes`]]) },
      frame: { on: ['encrypt', 'frame'], flows: [['encrypt', 'frame']], sub: { frame: `${frame.length} B` }, detail: kv([['len (u32)', `${hex(frame.subarray(0, 4))} = ${blob.length}`], ['frame', short(frame, 20)]]) },
      capacity: { on: ['frame', 'capacity'], flows: [['frame', 'capacity']], ok: ['capacity'], detail: kv([['PNG 256 × 256 capacity', `${cap} bytes`], ['needed', `${frame.length} bytes`], ['fits', frame.length <= cap ? 'yes' : 'no → refused (FR-18)']]) },
      embed: { on: ['capacity', 'embed'], flows: [['capacity', 'embed']], sub: { embed: 'LSB / zero-width / append' } },
      output: { on: ['embed', 'output'], flows: [['embed', 'output']], detail: kv([['write', '<name>.tmp then rename (NFR-10)'], ['metrics', 'MSE, PSNR, SSIM, BER where applicable']]) },
      identify: { on: ['output', 'identify'], flows: [['output', 'identify']], detail: kv([['identified by', 'PNG signature, RIFF/WAVE, RIFF/AVI, U+2063, "ALHP" trailer'], ['frame found', `${frame.length} bytes, starts with ALH1`]]) },
      key: { on: ['identify', 'key'], flows: [['identify', 'key']] },
      gcm: { on: ['key', 'gcm'], flows: [['key', 'gcm']], ok: ['gcm'], detail: kv([['correct password', 'tag valid'], ['wrong password', wrong]]) },
      release: { on: ['gcm', 'release'], ok: ['release'], flows: [['gcm', 'release']], sub: { release: `"${fromUtf8(opened.subarray(3))}"` }, detail: kv([['recovered text', fromUtf8(opened.subarray(3))]]) },
    };
    const h = flowSlide(el, spec, STEPS['stego-flow'], plan, '2-3');
    const f4 = DOC.figures['2-4'];
    h.overlay2 = figureOverlay(el, f4.file, `Original Fig. 2-4 — ${f4.caption} (§${f4.sectionNo}, p. ${f4.page})`);
    const base = h.dispose;
    h.dispose = () => { h.overlay2.dispose(); base(); };
    return h;
  },
  actions: [{ label: 'Original Fig. 2-3', toggle: true, run: (h, on) => h?.overlay?.toggle(on) }, { label: 'Original Fig. 2-4', toggle: true, run: (h, on) => h?.overlay2?.toggle(on) }],
};

// 28 ---------------------------------------------------------------- Image LSB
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
S.lsb = {
  html: () => `<div class="eq">v′ = (v ∧ 0xFE) ∨ b, &nbsp; C<sub>max</sub> = W × H × 3 bits &nbsp;(Eq. 2.1.5)</div>${stepList()}
    <p class="note">The cover is a generated 256 × 256 image; the frame is a real sealed ALH1 block (password mode, 100,000 iterations). Embedding, metrics, extraction and decryption all run on these real bytes. The tower shows the 8 bit planes of the first 24 × 24 pixels of the red channel.</p>
    ${src('stego/png.rs (rgb_indices, embed, extract), stego/mod.rs (bits_of: MSB first), metrics.rs · Documentation §2.1.3.3, Eq. 2.1.5, Table 2-2 · FR-14, FR-18 · NFR-06, NFR-07')}`,
  scene: async (el) => {
    const W = 256;
    const sc = bitPlaneScene(el);
    if (!sc) return null;
    const cover = coverRGBA(W, W);
    const secret = 'Meet at the north gate';
    const frame = await stegoFrame(secret);
    const bits = bitsOf(frame);
    const out = Uint8ClampedArray.from(cover);
    let k = 0;
    let changed = 0;
    for (let i = 0; i < out.length && k < bits.length; i++) if (i % 4 < 3) { out[i] = (out[i] & 0xfe) | bits[k++]; if (out[i] !== cover[i]) changed++; }
    let se = 0;
    let n = 0;
    for (let i = 0; i < out.length; i++) if (i % 4 < 3) { se += (out[i] - cover[i]) ** 2; n++; }
    const m = se / n;
    const ss = ssim(cover, out, W, W);
    const read = [];
    for (let i = 0; i < out.length; i++) if (i % 4 < 3) read.push(out[i] & 1);
    const got = A.frameRead(read, read.length);
    const plain = await A.sealedOpen(A.MAGIC_STEGO, got.subarray(4), { password: 'committee' });
    const alphaSame = cover.every((v, i) => i % 4 !== 3 || out[i] === v);
    const px = (a) => `(${a[0]}, ${a[1]}, ${a[2]}, ${a[3]})`;
    const PLAN = {
      cover: () => { sc.spread(1); sc.load(cover, null, W, 0); return kv([['size', `${W} × ${W}, RGBA 8-bit`], ['pixel (0,0) R,G,B,A', px(cover.subarray(0, 4))]]); },
      channels: () => kv([['bytes used per pixel', '3 (R, G, B)'], ['alpha bytes changed', alphaSame ? '0' : 'some (unexpected)']]),
      planes: () => { sc.spread(2.2); return kv([['planes', 'bit 7 (128) … bit 0 (1)'], ['red value of pixel (0,0)', `${cover[0]} = ${cover[0].toString(2).padStart(8, '0')}b`]]); },
      bits: () => kv([['frame', `${frame.length} bytes = ${bits.length} bits`], ['first 32 bits (length)', bits.slice(0, 32).join('')], ['next 32 bits ("ALH1")', bits.slice(32, 64).join('')]]),
      embed: () => { sc.spread(1.6); sc.load(cover, out, W, 0); return kv([['pixel (0,0) before', px(cover.subarray(0, 4))], ['pixel (0,0) after', px(out.subarray(0, 4))], ['bytes changed', `${changed} of ${bits.length} written`]]); },
      capacity: () => kv([['Cmax', `${W} × ${W} × 3 = ${W * W * 3} bits = ${(W * W * 3) / 8} bytes`], ['used', `${bits.length} bits (${((bits.length / (W * W * 3)) * 100).toFixed(2)} %)`]]),
      quality: () => kv([['MSE (R,G,B)', m.toFixed(6)], ['PSNR', `${psnr(m, 255).toFixed(1)} dB (target > 40)`], ['SSIM (luma)', ss.toFixed(5) + ' (target ≥ 0.98)']]),
      extract: () => kv([['length field', `${got.length - 4} bytes`], ['magic', fromUtf8(got.subarray(4, 8))], ['bits differing from embedded (BER)', String(bits.filter((b, i) => b !== read[i]).length)]]),
      decrypt: () => kv([['GCM', 'tag valid'], ['payload text', fromUtf8(plain.subarray(3))]]),
    };
    const st = stepper(el, { steps: STEPS.lsb, onStep: (i, s) => { const d = PLAN[s.id](); say(`<b>${s.title}</b><br>${s.body}`); return d; } });
    return { dispose() { st.dispose(); sc.dispose(); } };
  },
};

// 29 ---------------------------------------------------------------- Audio / video / polyglot
async function tinyPng() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#0f4c5c';
  g.fillRect(0, 0, 32, 32);
  g.fillStyle = '#e6bb5c';
  g.beginPath();
  g.arc(16, 14, 7, 0, Math.PI * 2);
  g.fill();
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}
S.media = {
  html: () => `${table(['Carrier', 'Where the bits go', 'Rejected', 'Metrics (Table 2-2)'], [
      ['WAV 16-bit PCM', 'LSB of each interleaved sample', 'Other bit depths / float', 'MSE, PSNR (peak 65,535), BER'],
      ['AVI uncompressed', 'LSB of the bytes of <code>00db</code> frames inside <code>movi</code>', 'AVI without <code>00db</code> frames', 'MSE, PSNR, mean SSIM if 24-bit BI_RGB, BER'],
      ['Polyglot PNG', 'Appended: PNG ‖ sealed block ‖ len u32 ‖ "ALHP"', 'Non-PNG files', 'BER only (pixels unchanged)'],
    ])}${stepList()}
    <p class="note">WAV values are real 16-bit numbers modified by a real frame; the polyglot file is built now from a real 32 × 32 PNG and the browser still decodes it as an image. No AVI is generated in the browser: that step describes <code>stego/avi.rs</code>.</p>
    ${src('stego/wav.rs, stego/avi.rs, stego/polyglot.rs · FR-15, FR-17, FR-34 · Documentation §2.1.3.3, Fig. 2-4, §3.15.2')}`,
  scene: async (el) => {
    const frame = await stegoFrame('x');
    const bits = bitsOf(frame);
    const cover = Array.from({ length: 8 }, (_, i) => Math.round(Math.sin(i / 2) * 9000 + Math.cos(i / 1.7) * 1500));
    const after = cover.map((v, i) => (v & ~1) | bits[i]);
    const b16 = (v) => ((v + 65536) % 65536).toString(2).padStart(16, '0');
    const png = await tinyPng();
    const blob = frame.subarray(4);
    const poly = A.polyglotBuild(png, blob);
    const back = A.polyglotExtract(poly);
    let viewable = false;
    try { await createImageBitmap(new Blob([poly], { type: 'image/png' })); viewable = true; } catch { viewable = false; }
    const spec = {
      camera: [0, 0.5, 21],
      nodes: [
        N('frame', 'Sealed frame (ALH1)', [-7, 1], COLORS.cipher, 'wav', 3.2), N('wav', 'WAV: LSB of 16-bit samples', [0, 3.6], COLORS.nonce, 'wav', 4),
        N('weff', '±1 of 65,536 levels', [6.6, 3.6], COLORS.steel, 'wav-effect', 3.2), N('avi', 'AVI: LSB of 00db frame bytes', [0, 1], COLORS.nonce, 'avi', 4.2),
        N('poly', 'PNG ‖ block ‖ len ‖ "ALHP"', [0, -1.6], COLORS.aad, 'polyglot', 4.2), N('cond', 'Send as a file, no re-compression', [0, -4.2], COLORS.fail, 'recovery', 5),
      ],
      edges: [{ a: 'frame', b: 'wav' }, { a: 'wav', b: 'weff' }, { a: 'frame', b: 'avi' }, { a: 'frame', b: 'poly', lift: 0.4 }, { a: 'poly', b: 'cond', c: COLORS.fail }, { a: 'avi', b: 'cond', c: COLORS.fail, lift: 0.5 }],
    };
    const plan = {
      wav: { on: ['frame', 'wav'], flows: [['frame', 'wav']], detail: kv(cover.map((v, i) => [`sample ${i}: ${v} → ${after[i]}`, `${b16(v)} → ${b16(after[i])}`])) },
      'wav-effect': { on: ['wav', 'weff'], flows: [['wav', 'weff']], detail: kv([['largest change', '1 level'], ['full scale', '65,536 levels (−32,768 … 32,767)'], ['PSNR peak', '65,535']]) },
      avi: { on: ['frame', 'avi'], flows: [['frame', 'avi']], detail: kv([['parsed', 'RIFF → LIST movi → chunks'], ['used', '00db (uncompressed DIB) frame bytes'], ['rejected', 'no 00db frames (e.g. only 00dc compressed)']]) },
      polyglot: { on: ['frame', 'poly'], flows: [['frame', 'poly']], ok: viewable ? ['poly'] : [], detail: kv([['PNG', `${png.length} bytes`], ['polyglot', `${poly.length} bytes`], ['last 8 bytes', hex(poly.subarray(poly.length - 8)) + ' (len ‖ "ALHP")'], ['extracted block = embedded block', equal(back, blob) ? 'yes' : 'NO'], ['browser still decodes it as a PNG', viewable ? 'yes' : 'no']]) },
      recovery: { on: ['cond'], bad: ['cond'], flows: [['poly', 'cond'], ['avi', 'cond']], detail: kv([['destroyed by', 'JPEG, MP3 or video re-encoding, messenger "optimisation"'], ['documented constraint', '§3.15.2']]) },
    };
    return flowSlide(el, spec, STEPS.media, plan);
  },
};

// 30 ---------------------------------------------------------------- Zero-Width
S.zw = {
  html: () => `${table(['Code point', 'Name', 'Role'], [['U+200B', 'ZERO WIDTH SPACE', 'bit 0'], ['U+200C', 'ZERO WIDTH NON-JOINER', 'bit 1'], ['U+2063', 'INVISIBLE SEPARATOR', 'start / end marker']])}
    ${stepList()}
    ${src('stego/text.rs (embed, extract) · FR-16 · Documentation §2.1.3.3, §3.15.2 · real sealed frame, browser re-implementation checked against the core (T-CORE_interop.log)')}`,
  scene: async (el) => {
    const cover = 'See you tomorrow, God willing';
    const secret = 'Change the meeting to Thursday';
    const frame = await stegoFrame(secret);
    const text = A.zwEmbed(cover, frame);
    const visible = text.replace(/[\u200b\u200c\u2063]/g, '');
    const back = A.zwExtract(text);
    const plain = await A.sealedOpen(A.MAGIC_STEGO, back.subarray(4), { password: 'committee' });
    const stripped = text.replace(/\u200c/g, '');
    let strippedErr = '';
    try { const f = A.zwExtract(stripped); await A.sealedOpen(A.MAGIC_STEGO, f.subarray(4), { password: 'committee' }); strippedErr = 'still opened (unexpected)'; } catch (e) { strippedErr = e.message; }
    const sc = zwScene(el, text);
    if (!sc) return null;
    const bitsStr = bitsOf(frame.subarray(0, 2)).join('');
    const PLAN = {
      inputs: [false, [['cover', cover], ['frame', `${frame.length} bytes (sealed ALH1, password mode)`]]],
      bits: [false, [['first 16 bits', bitsStr]]],
      map: [true, [['first 16 characters', bitsStr.replace(/0/g, '200B ').replace(/1/g, '200C ')]]],
      marks: [true, [['start', 'U+2063'], ['end', 'U+2063']]],
      insert: [false, [['visible text after embedding', visible], ['identical to the cover', visible === cover ? 'yes' : 'NO']]],
      size: [true, [['hidden characters', `${frame.length * 8 + 2}`], ['bytes added (UTF-8)', `${utf8(text).length - utf8(cover).length} = 3 × ${frame.length * 8 + 2}`]]],
      extract: [true, [['frame read back', `${back.length} bytes`], ['equal to the embedded frame', equal(back, frame) ? 'yes' : 'NO']]],
      decrypt: [false, [['recovered secret', fromUtf8(plain.subarray(3))]]],
      fragile: [false, [['all U+200C removed by a platform', strippedErr]]],
    };
    const st = stepper(el, { steps: STEPS.zw, onStep: (i, s) => { const [rev, rows] = PLAN[s.id]; sc.reveal(rev); say(`<b>${s.title}</b><br>${s.body}`); return kv(rows); } });
    return { dispose() { st.dispose(); sc.dispose(); } };
  },
};

// 31 ---------------------------------------------------------------- Envelope
S.envelope = {
  html: () => `${table(['Field', 'Size', 'AAD', 'Signed'], [
      ['version', 'u8 = 1', '✓', '✓'], ['sender_fp', '32', '✓', '✓'], ['n_recipients', 'u8 (1–10)', '✓', '✓'],
      ['recipient_fp · wrapped_len · wrapped', '32 + 2 + 256 each', '✓', '✓'], ['nonce', '12', '—', '✓'], ['ct_len', 'u32', '—', '✓'],
      ['ciphertext‖tag', 'ct_len', '—', '✓'], ['sig_len · signature', '2 + 256', '—', '—'],
    ])}${stepList()}
    <p class="note">"ALHARIS1." is the <b>message envelope</b> (Pillar One). Containers use a different format with the magic <code>ALHC</code> (slide 32). The scene is the real envelope of slide 20.</p>
    ${src('envelope.rs (seal, parse, open) · FR-10, FR-11 · Documentation §2.1.2 · interop check T-CORE_interop.log')}`,
  scene: async (el) => {
    const d = await demoEnvelope();
    const fields = d.parsed.fields;
    const sc = layoutScene(el);
    if (!sc) return null;
    const idx = (name) => fields.findIndex((f) => f.name === name);
    const hdrEnd = idx('nonce') - 1;
    const sigEnd = idx('sig_len') - 1;
    const AAD = { name: 'AAD (header)', from: 0, to: hdrEnd, color: 0x80b4ff };
    const SIG = { name: 'Signature coverage', from: 0, to: sigEnd, color: 0xf0c46a };
    const upto = (k) => fields.slice(0, k + 1);
    const fv = (name) => fields[idx(name)];
    const PLAN = {
      version: [upto(0), [], -1, [['version', hex(fv('version').bytes)]]],
      sender: [upto(1), [], -1, [['sender_fp', short(fv('sender_fp').bytes, 16)]]],
      recipients: [upto(hdrEnd), [], -1, [['n_recipients', hex(fv('n_recipients').bytes)], ['recipient_fp[0]', short(fv('recipient_fp[0]').bytes, 12)], ['wrapped[0]', `${fv('wrapped[0]').bytes.length} bytes`]]],
      aad: [upto(hdrEnd), [AAD], -1, [['header length', `${d.parsed.header.length} bytes`]]],
      cipher: [upto(sigEnd), [AAD], -1, [['nonce', hex(fv('nonce').bytes)], ['ct_len', hex(fv('ct_len').bytes)], ['ciphertext‖tag', `${fv('ciphertext‖tag').bytes.length} bytes`]]],
      sign: [fields, [AAD, SIG], -1, [['signed range', `${d.parsed.signed.length} bytes`], ['signature', `${fv('signature').bytes.length} bytes`]]],
      text: [fields, [AAD, SIG], -1, [['text form', d.env.armored.slice(0, 44) + '…'], ['characters', String(d.env.armored.length)]]],
      parse: [fields, [], -1, [['fields parsed', String(fields.length)], ['result', d.open.steps[0].note]]],
      verify: [fields, [SIG], -1, [['sender', d.open.steps[1].note], ['RSA-PSS', d.open.steps[2].note]]],
      unwrap: [fields, [], idx('wrapped[0]'), [['my entry', d.open.steps[3].note], ['RSA-OAEP', d.open.steps[4].note]]],
      decrypt: [fields, [AAD], -1, [['AES-256-GCM', d.open.steps[5].note], ['text', d.open.text]]],
    };
    const st = stepper(el, {
      steps: STEPS.envelope,
      onStep: (i, s) => {
        const [fs, ranges, mark, rows] = PLAN[s.id];
        sc.build(fs, ranges, mark);
        sc.readout(`<b>${s.title}</b><br>${s.body}`);
        return kv(rows);
      },
    });
    return {
      tamper: (name) => { const k = idx(name); sc.build(fields, [AAD, SIG], k); sc.readout(`<b>${name} modified</b><br>Inside the signature coverage: ${d.badCt.error}`); },
      dispose() { st.dispose(); sc.dispose(); },
    };
  },
  actions: [{ label: 'Tamper ciphertext', run: (h) => h?.tamper('ciphertext‖tag') }, { label: 'Tamper wrapped key', run: (h) => h?.tamper('wrapped[0]') }],
};

// 32 ---------------------------------------------------------------- Container
/** نسخة عرض من check_entry_path في container.rs. */
function entryOk(p) {
  if (p.includes('\\') || (p.length >= 2 && p[1] === ':')) return false;
  if (p.startsWith('/')) return false;
  return !p.split('/').some((c) => c === '..');
}
S.container = {
  html: () => `${fig('2-5')}${stepList()}
    <p class="note"><b>Educational scope:</b> the demo encrypts a short text in 32-byte chunks so several chunks are visible; the application packs a tar.gz stream and uses 1 MiB chunks. Header, nonces, AAD and the open-time checks are the real format.</p>
    ${src(`Documentation §2.1.4.1–2.1.4.2, ${figRef('2-5')} · sealed.rs (StreamSealer, StreamOpener, chunk_nonce) · container.rs (check_entry_path, validate, open_file, create_file) · FR-21…FR-25, NFR-10 · docs/v12_container_update.md`)}`,
  scene: async (el) => {
    const sc = chunkScene(el);
    if (!sc) return null;
    const data = utf8('Confidential report: the proposed budget for next year is three million; signing on Sunday.');
    const c = await A.streamSeal(A.MAGIC_CONTAINER, data, { password: 'committee', iterations: 100_000 }, 32);
    const hdr = `ALHC · ${hex(c.header.subarray(4, 5))} · mode ${c.header[5]} · ${hex(c.header.subarray(6, 10))} · salt · prefix ${hex(c.prefix)} · chunk 32`;
    const items = (chunks, res) => chunks.map((ch, i) => ({ label: `chunk ${i}`, sub: `ctr=${i} last=${i === chunks.length - 1 ? 1 : 0}`, state: res ? (res.results[i] ? (res.results[i].ok ? 'ok' : 'bad') : 'skip') : undefined, info: `nonce = ${hex(A.chunkNonce(c.prefix, i, i === chunks.length - 1))}` }));
    const intact = await A.streamOpen(A.MAGIC_CONTAINER, c.header, c.chunks, { password: 'committee' });
    const swapped = c.chunks.slice();
    [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
    const sw = await A.streamOpen(A.MAGIC_CONTAINER, c.header, swapped, { password: 'committee' });
    const paths = ['report/budget.pdf', '../../Windows/System32/x.dll', '/etc/passwd', 'C:\\Users\\x', 'a\\b.txt', 'photos/2026/trip.png'];
    const PLAN = {
      select: () => { sc.build('(no header yet)', [], null); return kv([['limit', '5 GiB'], ['symbolic links', 'skipped when packing']]); },
      pack: () => { sc.build('(no header yet)', [], null); return kv([['format', 'tar + gzip, streamed into the sealer'], ['demo input', `${data.length} bytes of text`]]); },
      key: () => { sc.build(hdr, [], null); return kv([['mode', `${c.header[5]} = password`], ['iterations', hex(c.header.subarray(6, 10)) + ' = 100,000'], ['salt', hex(c.header.subarray(10, 26))]]); },
      header: () => { sc.build(hdr, [], null); return kv([['header', short(c.header, 24)], ['nonce prefix', hex(c.prefix)], ['chunk size field', hex(c.header.subarray(c.header.length - 4)) + ' (demo: 32; app: 00100000 = 1 MiB)']]); },
      chunks: () => { sc.build(hdr, items(c.chunks), null); return kv(c.chunks.map((ch, i) => [`chunk ${i} nonce`, hex(A.chunkNonce(c.prefix, i, i === c.chunks.length - 1))])); },
      save: () => { sc.build(hdr, items(c.chunks), { t: 'written to <name>.alh.tmp → renamed', ok: true }); return kv([['originals', 'not modified'], ['interrupted write', 'only the .tmp file is affected']]); },
      'open-key': () => { sc.build(hdr, items(c.chunks), null); return kv([['magic + version', 'ALHC · 02'], ['key', 'PBKDF2 with the stored salt and iterations']]); },
      verify: () => { sc.build(hdr, items(c.chunks, intact), { t: 'pass 1: all tags valid, nothing written', ok: true }); return kv([['chunks verified', `${intact.results.length} / ${c.chunks.length}`]]); },
      paths: () => kv(paths.map((p) => [p, entryOk(p) ? 'accepted' : 'rejected (UnsafePath)'])),
      extract: () => { sc.build(hdr, items(c.chunks, intact), { t: 'pass 2 → temp folder → moved to target', ok: true }); return kv([['recovered', fromUtf8(intact.plain)]]); },
      attacks: () => { sc.build(hdr, items(swapped, sw).map((x, i) => ({ ...x, moved: i < 2 })), { t: `GCM fails at chunk ${sw.failedAt}: nothing written`, ok: false }); return kv([['chunks 0 and 1 swapped', `rejected at chunk ${sw.failedAt}`]]); },
    };
    const st = stepper(el, { steps: STEPS.container, onStep: (i, s) => { const d = PLAN[s.id](); sc.readout(`<b>${s.title}</b><br>${s.body}`); return d; } });
    const run = async (chunks, label, marks = {}) => {
      const r = await A.streamOpen(A.MAGIC_CONTAINER, c.header, chunks, { password: 'committee' });
      sc.build(hdr, items(chunks, r).map((x, i) => ({ ...x, moved: marks[i] })), r.ok ? { t: 'All tags valid', ok: true } : { t: `${label}: GCM fails at chunk ${r.failedAt}`, ok: false });
    };
    return {
      truncate: () => run(c.chunks.slice(0, -1), 'Truncated'),
      append: () => run([...c.chunks, c.chunks[0]], 'Appended', { [c.chunks.length]: true }),
      dispose() { st.dispose(); sc.dispose(); },
    };
  },
  actions: [{ label: 'Truncate last chunk', run: (h) => h?.truncate() }, { label: 'Append a copy', run: (h) => h?.append() }],
};

// 33 ---------------------------------------------------------------- Chat workflow (Fig. 2-6)
S.chat = {
  html: () => `${fig('2-6')}${stepList()}
    <p class="note"><b>Documentation vs code:</b> Fig. 2-6 places RSA-OAEP key protection inside step 3 for each message; <code>chat.rs</code> wraps the session key <b>once per session</b> in the hello and then encrypts every message with it. FR-28's verified / unverified badge reflects the manual fingerprint check of the contact; a message whose signature fails is rejected, not shown as unverified.</p>
    <p class="note">The values in the scene come from a browser re-implementation of <code>chat.rs</code> (hello, ack, message frame, replay check) on the two RSA-2048 keys; unlike the envelope, this re-implementation was not cross-checked by the core.</p>
    ${src(`Documentation §2.1.5, ${figRef('2-6')} · chat.rs (initiate, accept, confirm, encrypt, decrypt, save_message), api/chat.rs (handle_incoming, handle_frame) · FR-26…FR-29 · chat.rs tests (T-CORE_cargo_test.log)`)}`,
  scene: async (el) => {
    const { alice, bob } = await identities();
    const K = randomBytes(32);
    const wrapped = await A.oaepWrap(A.publicOnly(bob), K);
    const signedHello = concat(alice.fp, wrapped);
    const sigH = await A.pssSign(alice, signedHello);
    const hello = concat(alice.fp, u16be(wrapped.length), wrapped, u16be(sigH.length), sigH);
    const helloOk = await A.pssVerify(A.publicOnly(alice), signedHello, sigH);
    const K2 = await A.oaepUnwrap(bob, wrapped);
    const transcript = sha(wrapped);
    const ack = await A.pssSign(bob, transcript);
    const ackOk = await A.pssVerify(A.publicOnly(bob), transcript, ack);
    const id = hex(randomBytes(16));
    const ts = Date.now();
    const json = JSON.stringify({ id, ts, body: 'Are we still meeting at 9?' });
    const nonce = randomBytes(12);
    const ct = await A.gcmSeal(K, nonce, new Uint8Array(0), utf8(json));
    const sig = await A.pssSign(alice, concat(nonce, ct));
    const frameBytes = concat(nonce, u32be(ct.length), ct, u16be(sig.length), sig);
    const sigOk = await A.pssVerify(A.publicOnly(alice), concat(nonce, ct), sig);
    const plain = JSON.parse(fromUtf8(await A.gcmOpen(K2, nonce, new Uint8Array(0), ct)));
    const seen = new Set();
    const firstOk = Math.abs(Date.now() - plain.ts) <= 300_000 && !seen.has(plain.id) && seen.add(plain.id);
    const replayRejected = seen.has(plain.id);
    const storeKey = randomBytes(32);
    const storeNonce = randomBytes(12);
    const stored = await A.gcmSeal(storeKey, storeNonce, utf8(plain.id), utf8(plain.body));
    const spec = {
      camera: [0, 0, 24],
      nodes: [
        N('pre', 'Precondition: UC-02 + address saved', [0, 6.6], COLORS.steel, 'pre', 5),
        N('hello', '1 hello (initiator A)', [-6.5, 4.6], COLORS.nonce, 'hello'), N('prep', '2 Message: {id, ts, body}', [-6.5, 2.4], COLORS.plain, 'prepare'),
        N('enc', '3 AES-256-GCM with K', [-6.5, 0.2], COLORS.cipher, 'encrypt'), N('sign', '4 RSA-PSS (nonce ‖ ct)', [-6.5, -2], COLORS.sig, 'sign'),
        N('send', '5 Frame on QUIC stream', [-6.5, -4.2], COLORS.aad, 'send'),
        N('ack', '1 ack (responder B)', [6.5, 4.6], COLORS.tag, 'ack'), N('ver', '6 Signature check', [6.5, 2.4], COLORS.sig, 'verify'),
        N('gcm', '7 GCM check', [6.5, 0.2], COLORS.cipher, 'gcm'), N('rep', '8 id + time check', [6.5, -2], COLORS.key, 'replay'),
        N('store', 'Encrypted at rest (D3)', [6.5, -4.2], COLORS.aad, 'store'), N('show', '9 Display + badge', [0, -6], COLORS.tag, 'show', 3.6),
        N('rej', 'Rejected · CHAT_REJECT', [0, -1], COLORS.fail, 'replay', 3.6),
      ],
      edges: [
        { a: 'hello', b: 'ack', c: COLORS.nonce, lift: 1 }, { a: 'prep', b: 'enc' }, { a: 'enc', b: 'sign' }, { a: 'sign', b: 'send' }, { a: 'send', b: 'ver', c: COLORS.aad, lift: 2.4 },
        { a: 'ver', b: 'gcm' }, { a: 'gcm', b: 'rep' }, { a: 'rep', b: 'store' }, { a: 'store', b: 'show', c: COLORS.tag }, { a: 'rep', b: 'rej', c: COLORS.fail },
      ],
    };
    const plan = {
      pre: { on: ['pre'] },
      hello: { on: ['hello'], packets: [{ a: 'hello', b: 'ack', t: 'hello', c: COLORS.nonce }], sub: { hello: `${hello.length} B` }, detail: kv([['K', hex(K)], ['sender_fp', short(alice.fp, 8)], ['OAEP(K)', `${wrapped.length} B`], ['PSS(fp ‖ wrapped)', `${sigH.length} B`], ['hello', `${hello.length} bytes`]]) },
      ack: { on: ['hello', 'ack'], ok: ['ack'], packets: [{ a: 'ack', b: 'hello', t: 'ack', c: COLORS.tag }], detail: kv([['B: hello signature', helloOk ? 'valid' : 'INVALID'], ['B: unwrapped K = K', equal(K2, K) ? 'yes' : 'NO'], ['ack = PSS(SHA-256(wrapped))', `${ack.length} B`], ['A: ack valid', ackOk ? 'yes' : 'NO']]) },
      prepare: { on: ['prep'], sub: { prep: `id ${id.slice(0, 8)}…` }, detail: kv([['JSON', json]]) },
      encrypt: { on: ['prep', 'enc'], flows: [['prep', 'enc']], detail: kv([['nonce', hex(nonce)], ['AAD', 'empty'], ['ciphertext ‖ tag', `${ct.length} B`]]) },
      sign: { on: ['enc', 'sign'], flows: [['enc', 'sign']], detail: kv([['signed', `nonce ‖ ct = ${12 + ct.length} B`], ['signature', `${sig.length} B`]]) },
      send: { on: ['sign', 'send'], flows: [['sign', 'send']], packets: [{ a: 'send', b: 'ver', t: 'frame', c: COLORS.cipher }], detail: kv([['frame', `${frameBytes.length} bytes`], ['on the wire', `u32 length ${hex(u32be(frameBytes.length))} ‖ frame (≤ 1 MiB)`]]) },
      verify: { on: ['ver'], ok: ['ver'], flows: [['send', 'ver']], detail: kv([['RSA-PSS with A\'s key', sigOk ? 'valid' : 'INVALID']]) },
      gcm: { on: ['gcm'], ok: ['ver', 'gcm'], flows: [['ver', 'gcm']], detail: kv([['decrypted', JSON.stringify(plain)]]) },
      replay: { on: ['rep', 'rej'], ok: ['rep'], bad: ['rej'], flows: [['gcm', 'rep'], ['rep', 'rej']], detail: kv([['first delivery', firstOk ? 'accepted' : 'rejected'], ['same frame again', replayRejected ? 'rejected: "إعادة إرسال مرفوضة"' : 'accepted (unexpected)'], ['time window', '±5 minutes']]) },
      store: { on: ['rep', 'store'], flows: [['rep', 'store']], detail: kv([['storage key', 'separate 32-B key, wrapped with own RSA key in setting'], ['AAD', `message id ${plain.id}`], ['body_ciphertext', short(stored, 12)]]) },
      show: { on: ['store', 'show'], ok: ['show'], flows: [['store', 'show']], sub: { show: `"${plain.body}"` } },
    };
    return flowSlide(el, spec, STEPS.chat, plan, '2-6');
  },
  actions: [figureAction],
};

export default S;
