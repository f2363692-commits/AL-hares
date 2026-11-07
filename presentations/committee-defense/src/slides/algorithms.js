// الشرائح 19–33: سير عمل كل خوارزمية خطوة بخطوة بقيم محسوبة فعلًا في المتصفح.
// المصدر الأكاديمي: الفصل الثاني من التوثيق والمعايير المرجعية فيه؛ التحقق من التنفيذ: haris_core/src.
import { DOC, AR, STEPS, fig, figRef, stepList, src, table, say, short, identities, figureAction } from './common.js';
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
const YES = 'نعم';
const NO = 'لا (غير متوقع)';
const yn = (v) => (v ? YES : NO);

/** مشهد سير عمل: العُقد + الشكل الأصلي (اختياري) + الخطوات. plan[stepId] = {on, flows, packets, bad, ok, sub, detail, say} */
function flowSlide(el, spec, steps, plan, figure) {
  const nodes = spec.nodes.map((n) => ({ ...n, at: typeof n.at === 'string' ? steps.findIndex((s) => s.id === n.at) : n.at }));
  const f = flowScene(el, { ...spec, nodes });
  if (!f) return null;
  const fg = figure && DOC.figures[figure];
  const overlay = fg ? figureOverlay(el, fg.file, `الشكل الأصلي ${figure} — ${AR.figures[figure]} (القسم ${fg.sectionNo}، صفحة ${fg.page})`) : null;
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
    const text = 'نلتقي عند البوابة الشمالية الساعة التاسعة';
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

// ---------------------------------------------------------------- أدوار المفاتيح (الشكل 2-1)
S.keyroles = {
  html: () => `${fig('2-1')}${stepList()}
    <p class="note">القيم في المشهد مولدة الآن في المتصفح: اشتقاق PBKDF2 بمئة ألف تكرار، ومفتاح جلسة عشوائي، وزوج مفاتيح RSA-2048 حقيقي مع بصمة SHA-256.</p>
    ${src(`التوثيق: الأقسام 2.1.1.1–2.1.1.7، ${figRef('2-1')}، الجدول 2-1 · keys.rs وcrypto.rs وsealed.rs`)}`,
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
        N('password', 'كلمة مرور المستخدم', [-7, 4.2], COLORS.plain, 'password'),
        N('pbkdf2', 'PBKDF2-HMAC-SHA-256', [-7, 1.6], COLORS.salt, 'pbkdf2'),
        N('derived', 'ما يحميه المفتاح المشتق', [-7, -1.6], COLORS.aad, 'derived'),
        N('session', 'مفتاح جلسة عشوائي (256 بت)', [0, 4.2], COLORS.key, 'session'),
        N('aes', 'AES-256-GCM', [0, 1.6], COLORS.cipher, 'aes'),
        N('aesuse', 'ما يشفّره AES-256-GCM', [0, -1.6], COLORS.aad, 'aes'),
        N('rsa', 'زوج مفاتيح RSA', [7, 4.6], COLORS.steel, 'rsa'),
        N('oaep', 'RSA-OAEP (SHA-256)', [7, 2.6], COLORS.nonce, 'oaep'),
        N('pss', 'RSA-PSS (SHA-256)', [7, 0.7], COLORS.sig, 'pss'),
        N('sha', 'بصمة SHA-256', [7, -1.2], COLORS.white, 'sha'),
        N('rsause', 'أين تُستخدم مفاتيح RSA', [7, -3.4], COLORS.aad, 'sha'),
      ],
      edges: [
        { a: 'password', b: 'pbkdf2', c: COLORS.salt }, { a: 'pbkdf2', b: 'derived', c: COLORS.salt }, { a: 'pbkdf2', b: 'aes', c: COLORS.key },
        { a: 'session', b: 'aes', c: COLORS.key }, { a: 'aes', b: 'aesuse' }, { a: 'aes', b: 'oaep', c: COLORS.nonce },
        { a: 'rsa', b: 'oaep', c: COLORS.nonce, lift: 0.4 }, { a: 'rsa', b: 'pss', c: COLORS.sig, lift: 0.6 }, { a: 'rsa', b: 'sha', lift: 0.8 }, { a: 'sha', b: 'rsause' },
      ],
    };
    const plan = {
      password: { on: ['password'], sub: { password: '"committee-password" (تجريبية)' }, detail: kv([['تُخزن؟', 'أبدًا'], ['تُرسل؟', 'أبدًا']]) },
      pbkdf2: { on: ['password', 'pbkdf2'], flows: [['password', 'pbkdf2']], sub: { pbkdf2: 'ملح 16 بايت · c = 100,000' }, detail: kv([['الملح', hex(salt)], ['التكرارات', '100,000'], ['المفتاح المشتق', hex(derived)], ['الوقت في هذا المتصفح', `${ms.toFixed(0)} ms`]]) },
      derived: { on: ['pbkdf2', 'derived'], flows: [['pbkdf2', 'derived'], ['pbkdf2', 'aes']], sub: { derived: 'PKCS#8 · الحاويات · الإخفاء' }, detail: kv([['يحمي', 'المفتاح الخاص RSA (PBES2 داخل PKCS#8)'], ['هو نفسه مفتاح AES', 'في الحاويات والإخفاء بوضع كلمة المرور']]) },
      session: { on: ['session'], sub: { session: short(session, 8) }, detail: kv([['مفتاح الجلسة', hex(session)], ['المصدر', 'OsRng (مولد آمن)، جديد لكل عملية']]) },
      aes: { on: ['session', 'aes', 'aesuse'], flows: [['session', 'aes'], ['aes', 'aesuse']], sub: { aes: 'متجه 12 بايت · وسم 128 بت', aesuse: 'الرسائل · المحادثة · الحمولات · الحاويات' } },
      rsa: { on: ['rsa'], sub: { rsa: `${alice.bits} بت · e = 65537` }, detail: kv([['المقياس', `${alice.bits} بت`], ['المفتاح العام (SPKI DER)', `${alice.spki.length} بايت`]]) },
      oaep: { on: ['rsa', 'oaep', 'aes'], flows: [['rsa', 'oaep'], ['aes', 'oaep']], packets: [{ a: 'aes', b: 'oaep', t: 'مفتاح الجلسة', c: COLORS.key }], sub: { oaep: 'المفتاح العام للمستلم' } },
      pss: { on: ['rsa', 'pss'], flows: [['rsa', 'pss']], sub: { pss: 'المفتاح الخاص للمرسل' } },
      sha: { on: ['rsa', 'sha', 'rsause'], flows: [['rsa', 'sha'], ['sha', 'rsause']], sub: { sha: fingerprintDisplay(alice.fp).slice(0, 19) + '…', rsause: 'OAEP · PSS · البصمة' }, detail: kv([['البصمة (64 رمزًا في مجموعات من 4)', fingerprintDisplay(alice.fp)]]) },
    };
    return flowSlide(el, spec, steps, plan, '2-1');
  },
  actions: [figureAction],
};

// ---------------------------------------------------------------- التشفير الهجين (الشكل 2-2)
S.hybrid = {
  html: () => `${fig('2-2')}${stepList()}
    <p class="note"><b>الترتيب في الكود:</b> يضع الشكل 2-2 التشفير (2) قبل تغليف المفتاح (3). أما <code>envelope.rs::seal</code> فيغلّف أولًا، لأن المفاتيح المغلفة جزء من الترويسة التي يوثقها GCM بيانات مرافقة. والظرف الناتج له المكونات نفسها.</p>
    ${src(`التوثيق: القسمان 2.1.2.2–2.1.2.3، ${figRef('2-2')} · envelope.rs (seal وopen) · FR-07…FR-12 · ظرف حقيقي يُبنى الآن بمفتاحي RSA-2048`)}`,
  scene: async (el) => {
    const d = await demoEnvelope();
    const p = d.parsed;
    const wrapped = p.recipients[0].wrapped;
    const tag = p.ct.subarray(p.ct.length - 16);
    const steps = STEPS.hybrid;
    const spec = {
      camera: [0, 0.5, 23],
      nodes: [
        N('pre', 'شرط مسبق: البصمات موثقة', [0, 6.2], COLORS.steel, 'pre', 5),
        N('session', '1 مفتاح الجلسة', [-6.5, 4.4], COLORS.key, 'session'),
        N('wrap', '2 تغليف RSA-OAEP', [-6.5, 2.4], COLORS.nonce, 'wrap'),
        N('encrypt', '3 AES-256-GCM', [-6.5, 0.4], COLORS.cipher, 'encrypt'),
        N('sign', '4 توقيع RSA-PSS', [-6.5, -1.6], COLORS.sig, 'sign'),
        N('build', '5 ظرف ALHARIS1.', [-6.5, -3.6], COLORS.aad, 'build'),
        N('transport', 'أي قناة خارجية', [0, -3.6], COLORS.steel, 'transport'),
        N('format', 'م1 الصيغة', [6.5, 4.4], COLORS.steel, 'format'),
        N('verify', 'م2 التوقيع', [6.5, 2.4], COLORS.sig, 'verify'),
        N('unwrap', 'م3 استعادة المفتاح', [6.5, 0.4], COLORS.nonce, 'unwrap'),
        N('gcm', 'م4 فحص GCM', [6.5, -1.6], COLORS.cipher, 'gcm'),
        N('show', 'م5 العرض', [6.5, -3.6], COLORS.tag, 'show'),
        N('reject', 'رفض: لا يُعرض أي محتوى', [0, -5.6], COLORS.fail, 'reject', 4.4),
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
      session: { on: ['session'], sub: { session: short(d.env.sessionKey, 6) }, detail: kv([['مفتاح الجلسة K', hex(d.env.sessionKey)]]) },
      wrap: { on: ['session', 'wrap'], flows: [['session', 'wrap']], packets: [{ a: 'session', b: 'wrap', t: 'K', c: COLORS.key }], sub: { wrap: `${wrapped.length} بايت لـ Bob` }, detail: kv([['بصمة المستلم', short(p.recipients[0].fp, 8)], ['المفتاح المغلف', short(wrapped, 16)], ['الطول', `${wrapped.length} بايت (RSA-2048)`]]) },
      encrypt: { on: ['wrap', 'encrypt'], flows: [['wrap', 'encrypt'], ['session', 'encrypt']], sub: { encrypt: `نص مشفر ${p.ct.length - 16} بايت + وسم 16` }, detail: kv([['النص الصريح', `"${d.text}" (${utf8(d.text).length} بايت)`], ['المتجه', hex(p.nonce)], ['AAD = الترويسة', `${p.header.length} بايت`], ['النص المشفر', short(p.ct.subarray(0, p.ct.length - 16), 12)], ['الوسم', hex(tag)]]) },
      sign: { on: ['encrypt', 'sign'], flows: [['encrypt', 'sign']], sub: { sign: `${p.sig.length} بايت` }, detail: kv([['النطاق الموقّع', `${p.signed.length} بايت (من الإصدار حتى الوسم)`], ['التوقيع', short(p.sig, 16)]]) },
      build: { on: ['sign', 'build'], flows: [['sign', 'build']], sub: { build: d.env.armored.slice(0, 18) + '…' }, detail: kv([['الظرف الثنائي', `${d.env.binary.length} بايت`], ['النص', `${d.env.armored.length} حرفًا`], ['البداية', d.env.armored.slice(0, 40) + '…']]) },
      transport: { on: ['build', 'transport', 'format'], flows: [['build', 'transport'], ['transport', 'format']], packets: [{ a: 'transport', b: 'format', t: 'ALHARIS1.…', c: COLORS.aad }] },
      format: { on: ['format'], ok: ['format'], sub: { format: 'صحيحة' }, detail: kv([['النتيجة', step(0)]]) },
      verify: { on: ['verify'], ok: ['format', 'verify'], flows: [['format', 'verify']], sub: { verify: 'صحيح' }, detail: kv([['المرسل', step(1)], ['RSA-PSS', step(2)]]) },
      unwrap: { on: ['unwrap'], ok: ['format', 'verify', 'unwrap'], flows: [['verify', 'unwrap']], detail: kv([['بصمتي', step(3)], ['RSA-OAEP', step(4)]]) },
      gcm: { on: ['gcm'], ok: ['format', 'verify', 'unwrap', 'gcm'], flows: [['unwrap', 'gcm']], detail: kv([['AES-256-GCM', step(5)]]) },
      show: { on: ['show'], ok: ['format', 'verify', 'unwrap', 'gcm', 'show'], flows: [['gcm', 'show']], sub: { show: `"${d.open.text}"` }, detail: kv([['النص المعروض', d.open.text]]) },
      reject: { on: ['reject'], bad: ['reject', 'format', 'verify', 'gcm'], flows: [['format', 'reject'], ['verify', 'reject'], ['gcm', 'reject']], detail: kv([['Base64 أو صيغة تالفة', d.badFormat.error], ['مرسل غير معروف', d.unknown.error], ['فتحه غير المستلم', d.notMine.error], ['بت واحد مقلوب في النص المشفر', d.badCt.error]]), say: `<b>حالات رفض حقيقية (لا يُعرض أي محتوى)</b><br>مرسل غير معروف: ${d.unknown.error}<br>بت مقلوب: ${d.badCt.error}` },
    };
    return flowSlide(el, spec, steps, plan, '2-2');
  },
  actions: [figureAction],
};

// ---------------------------------------------------------------- جولات AES
const AES_AT = { input: 0, schedule: 0, round0: 1, sub: 2, shift: 3, mix: 4, ark: 5, final: 54, output: 56, use: 56 };
S.aes = {
  html: () => `<p class="lead">AES شيفرة كتلة من نوع الاستبدال والتبديل بحجم 128 بت (FIPS 197 [2])؛ وبمفتاح 256 بت تنفذ <b>14 جولة</b>.</p>
    ${stepList()}
    <p class="note"><b>نطاق تعليمي:</b> قيم الحالة هي متجه الاختبار C.3 من الملحق في FIPS 197، محسوبة الآن ومطابقة للمخرج المتوقع في المعيار. الحارس لا يستدعي AES وحده أبدًا؛ يستخدم <code>aes_gcm::Aes256Gcm</code> (RustCrypto).</p>
    ${src('FIPS 197 [2] · التوثيق: القسم 2.1.1.3 · crypto.rs · src/lib/aes.js (فحص المتجه في الاختبارات)')}`,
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
        const rows = [['الحالة', hex(t(at).state)], ['الجولة · العملية', `${t(at).round} · ${t(at).step}`]];
        if (s.id === 'schedule') rows.push(['مفتاح الجولة 0', hex(r.roundKeys[0])], ['مفتاح الجولة 14', hex(r.roundKeys[14])], ['مفاتيح الجولات', `${r.roundKeys.length} × 16 بايت`]);
        if (s.id === 'output') rows.push(['المتوقع (FIPS 197 C.3)', '8ea2b7ca516745bfeafc49904b496089'], ['التطابق', yn(hex(r.out) === '8ea2b7ca516745bfeafc49904b496089')]);
        return kv(rows);
      },
    });
    return { dispose() { clearInterval(timer); st.dispose(); sc.dispose(); } };
  },
};

// ---------------------------------------------------------------- GCM
S.gcm = {
  html: () => `<div class="eq">Cᵢ = Pᵢ ⊕ AES<sub>K</sub>(CBᵢ) &nbsp;(Eq. 2.1)<br>T = GHASH<sub>H</sub>(A, C) ⊕ AES<sub>K</sub>(J0) &nbsp;(Eq. 2.1.1)</div>
    ${stepList()}
    <p class="note"><b>نطاق تعليمي:</b> رسالة قصيرة (بضع كتل من 16 بايت) بمدخلات تجريبية ثابتة، يحسبها تنفيذ تعليمي لـ GCM (<code>src/lib/gcm.js</code>) ويُقارن بايتًا بايتًا مع AES-GCM في WebCrypto. الظروف الحقيقية تستخدم متجهًا عشوائيًا والترويسة كاملة بيانات مرافقة.</p>
    ${src('NIST SP 800-38D [3] · التوثيق: القسم 2.1.1.3 · crypto.rs (gcm_encrypt وgcm_decrypt)، envelope.rs، sealed.rs، chat.rs')}`,
  scene: async (el) => {
    const K = sha(utf8('Al-Haris committee demo key'));
    const Nn = sha(utf8('demo nonce')).subarray(0, 12);
    const P = utf8('نلتقي عند البوابة الشمالية');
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
        N('K', 'المفتاح K (256 بت)', [-7, 5], COLORS.key, 'inputs', 3), N('N', 'المتجه N (96 بت)', [-2.4, 5], COLORS.nonce, 'inputs', 3),
        N('P', 'النص الصريح P', [2.4, 5], COLORS.plain, 'inputs', 3), N('A', 'AAD A (الترويسة)', [7, 5], COLORS.aad, 'inputs', 3),
        N('H', 'H = AES_K(0¹²⁸)', [-7, 2.5], COLORS.steel, 'h', 3), N('J0', 'J0 = N ‖ 0³¹ ‖ 1', [-2.4, 2.5], COLORS.nonce, 'j0', 3),
        N('CB', 'CB1، CB2، … = inc32', [1.2, 2.5], COLORS.nonce, 'ctr', 3), N('KS', 'مجرى المفتاح AES_K(CBᵢ)', [1.2, 0.3], COLORS.key, 'xor', 3.4),
        N('X', 'Cᵢ = Pᵢ ⊕ مجرى المفتاح', [5.2, 0.3], COLORS.cipher, 'xor', 3.4), N('C', 'النص المشفر C', [5.2, -2], COLORS.cipher, 'xor', 3),
        N('G', 'GHASH_H(A, C, الأطوال)', [-2.4, -2], COLORS.aad, 'ghash', 3.8), N('E0', 'AES_K(J0)', [-7, -2], COLORS.key, 'tag', 3),
        N('T', 'الوسم T (128 بت)', [-4.6, -4.4], COLORS.tag, 'tag', 3), N('O', 'المخرج (N، C ‖ T)', [1.2, -4.4], COLORS.aad, 'output', 3.4),
        N('U', 'استخدامه في الحارس', [6.6, -4.4], COLORS.steel, 'use', 3),
      ],
      edges: [
        { a: 'K', b: 'H', c: COLORS.key }, { a: 'N', b: 'J0', c: COLORS.nonce }, { a: 'J0', b: 'CB', c: COLORS.nonce }, { a: 'CB', b: 'KS', c: COLORS.nonce },
        { a: 'K', b: 'KS', c: COLORS.key, lift: 1.5 }, { a: 'KS', b: 'X', c: COLORS.key }, { a: 'P', b: 'X', c: COLORS.plain, lift: 0.5 }, { a: 'X', b: 'C' },
        { a: 'H', b: 'G', c: COLORS.aad, lift: -0.5 }, { a: 'A', b: 'G', c: COLORS.aad, lift: 3 }, { a: 'C', b: 'G' }, { a: 'J0', b: 'E0', c: COLORS.nonce, lift: -0.8 },
        { a: 'K', b: 'E0', c: COLORS.key, lift: -0.6 }, { a: 'G', b: 'T', c: COLORS.tag }, { a: 'E0', b: 'T', c: COLORS.tag }, { a: 'T', b: 'O', c: COLORS.tag }, { a: 'C', b: 'O' }, { a: 'O', b: 'U' },
      ],
    };
    const ghashLast = T.ghash[T.ghash.length - 1];
    const KIND = { AAD: 'AAD', C: 'النص المشفر', len: 'الأطوال' };
    const plan = {
      inputs: { on: ['K', 'N', 'P', 'A'], sub: { K: short(K, 4), N: short(Nn, 4), P: `${P.length} بايت`, A: `${AAD.length} بايت` }, detail: kv([['K', hex(K)], ['N', hex(Nn)], ['P', `"${fromUtf8(P)}"`], ['A', `"${fromUtf8(AAD)}"`]]) },
      h: { on: ['K', 'H'], flows: [['K', 'H']], sub: { H: short(T.H, 4) }, detail: kv([['H', hex(T.H)]]) },
      j0: { on: ['N', 'J0'], flows: [['N', 'J0']], sub: { J0: short(T.J0, 4) }, detail: kv([['J0', hex(T.J0)]]) },
      ctr: { on: ['J0', 'CB'], flows: [['J0', 'CB']], detail: kv(T.counters.map((c, i) => [`CB${i + 1}`, hex(c)])) },
      xor: { on: ['CB', 'KS', 'X', 'C', 'P'], flows: [['CB', 'KS'], ['K', 'KS'], ['KS', 'X'], ['P', 'X'], ['X', 'C']], sub: { C: short(r.ct, 4) }, detail: kv([...T.keystream.map((k, i) => [`مجرى المفتاح ${i + 1}`, hex(k)]), ['C', hex(r.ct)]]) },
      ghash: { on: ['H', 'A', 'C', 'G'], flows: [['H', 'G'], ['A', 'G'], ['C', 'G']], detail: kv(T.ghash.map((g, k) => [`Y${k + 1} بعد كتلة ${KIND[g.kind] ?? g.kind}`, hex(g.Y)])), sub: { G: short(ghashLast.Y, 4) } },
      tag: { on: ['G', 'E0', 'T'], flows: [['G', 'T'], ['E0', 'T'], ['J0', 'E0'], ['K', 'E0']], sub: { T: short(r.tag, 4) }, detail: kv([['AES_K(J0)', hex(T.EJ0)], ['T', hex(r.tag)]]) },
      output: { on: ['O', 'T', 'C'], flows: [['T', 'O'], ['C', 'O']], ok: ['O'], detail: kv([['النص المشفر ‖ الوسم', hex(concat(r.ct, r.tag))], ['WebCrypto AES-GCM يعطي البايتات نفسها', yn(same)]]) },
      tamper: { on: ['C', 'G', 'T'], bad: ['C', 'T'], flows: [['C', 'G'], ['G', 'T']], sub: { C: 'البت 0 مقلوب' }, detail: kv([['الوسم المستلم', hex(r.tag)], ['الوسم المعاد حسابه', hex(dec.expected)], ['النتيجة', dec.ok ? 'قُبل (غير متوقع)' : 'رُفض، ولم يُطلق أي نص صريح']]) },
      use: { on: ['O', 'U'], flows: [['O', 'U']], sub: { U: 'الظروف · الإخفاء · الحاويات · المحادثة' } },
    };
    return flowSlide(el, spec, STEPS.gcm, plan);
  },
};

// ---------------------------------------------------------------- PBKDF2
async function hmac(keyBytes, msg) {
  const k = await subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await subtle.sign('HMAC', k, msg));
}
S.pbkdf2 = {
  html: () => `<div class="eq">K = PBKDF2(HMAC-SHA-256, P, S, c = 100000, dkLen = 256 bit) &nbsp;(Eq. 2.1.4)<br>T₁ = U₁ ⊕ U₂ ⊕ … ⊕ U<sub>c</sub>, &nbsp; U₁ = HMAC(P, S ‖ INT(1)), &nbsp; Uⱼ = HMAC(P, Uⱼ₋₁)</div>
    ${stepList()}
    <p class="note">تُحسب التكرارات الثلاثة الأولى واحدًا واحدًا بـ HMAC من WebCrypto، وعند c = 3 يساوي ناتج XOR لها ما يعطيه PBKDF2 في WebCrypto نفسه — والمقارنة ظاهرة في المشهد. ثم يُشتق المفتاح الكامل بمئة ألف تكرار ويُقاس وقته في هذا المتصفح.</p>
    ${src('NIST SP 800-132 [5] · التوثيق: القسم 2.1.1.6 · crypto.rs (PBKDF2_ITERATIONS وMIN_ITER وMAX_ITER)، keys.rs (PBES2) · الدليل T-CORE_nfr_release.log')}`,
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
        N('P', 'كلمة المرور P', [-6.6, 4.4], COLORS.plain, 'inputs', 3), N('S', 'الملح S (16 بايت)', [-2.2, 4.4], COLORS.salt, 'inputs', 3),
        N('c', 'c = 100,000', [2.2, 4.4], COLORS.steel, 'inputs', 3), N('dk', 'dkLen = 256 بت', [6.6, 4.4], COLORS.steel, 'inputs', 3),
        N('B', 'كتلة واحدة: T₁', [6.6, 1.9], COLORS.aad, 'block', 3), N('M', 'HMAC-SHA-256 بمفتاح P', [-4.4, 1.9], COLORS.salt, 'hmac', 4),
        N('U1', 'U₁', [-6.6, -0.8], COLORS.nonce, 'u1', 2.6), N('U2', 'U₂', [-2.2, -0.8], COLORS.nonce, 'u2', 2.6),
        N('U3', 'U₃ …', [2.2, -0.8], COLORS.nonce, 'u2', 2.6), N('Uc', 'U₁₀₀₀₀₀', [6.6, -0.8], COLORS.nonce, 'xor', 2.6),
        N('X', 'T₁ = U₁ ⊕ … ⊕ U₁₀₀₀₀₀', [-3, -3.6], COLORS.key, 'xor', 4.2), N('K', 'المفتاح المشتق 256 بت', [2.6, -3.6], COLORS.key, 'key', 3.4),
        N('use', 'PKCS#8 · الحاويات · الإخفاء', [7.2, -3.6], COLORS.aad, 'use', 3.4),
      ],
      edges: [
        { a: 'P', b: 'M', c: COLORS.plain }, { a: 'S', b: 'M', c: COLORS.salt }, { a: 'M', b: 'U1', c: COLORS.salt }, { a: 'U1', b: 'U2', c: COLORS.nonce },
        { a: 'U2', b: 'U3', c: COLORS.nonce }, { a: 'U3', b: 'Uc', c: COLORS.nonce }, { a: 'c', b: 'Uc', lift: 0.3 }, { a: 'dk', b: 'B' },
        { a: 'U1', b: 'X', c: COLORS.key, lift: 0.2 }, { a: 'U2', b: 'X', c: COLORS.key, lift: 0.2 }, { a: 'U3', b: 'X', c: COLORS.key, lift: 0.2 }, { a: 'Uc', b: 'X', c: COLORS.key, lift: 0.2 },
        { a: 'X', b: 'K', c: COLORS.key }, { a: 'K', b: 'use' },
      ],
    };
    const plan = {
      inputs: { on: ['P', 'S', 'c', 'dk'], sub: { S: short(salt, 4) }, detail: kv([['P', '"committee-password" (تجريبية)'], ['S', hex(salt)], ['c', '100,000'], ['dkLen', '256 بت = 32 بايت']]) },
      block: { on: ['dk', 'B'], flows: [['dk', 'B']], detail: kv([['مخرج SHA-256', '32 بايت'], ['عدد الكتل اللازمة', '⌈32 / 32⌉ = 1']]) },
      hmac: { on: ['P', 'S', 'M'], flows: [['P', 'M'], ['S', 'M']], detail: kv([['الداخلي', 'SHA-256((P ⊕ ipad) ‖ m)'], ['الخارجي', 'SHA-256((P ⊕ opad) ‖ inner)'], ['ipad / opad', '0x36 / 0x5c مكررة (كتلة 64 بايت)']]) },
      u1: { on: ['M', 'U1'], flows: [['M', 'U1']], sub: { U1: short(u1, 4) }, detail: kv([['الرسالة', `S ‖ 00000001 = ${hex(salt)}00000001`], ['U₁', hex(u1)]]) },
      u2: { on: ['U1', 'U2', 'U3'], flows: [['U1', 'U2'], ['U2', 'U3']], sub: { U2: short(u2, 4), U3: short(u3, 4) }, detail: kv([['U₂', hex(u2)], ['U₃', hex(u3)]]) },
      xor: { on: ['U1', 'U2', 'U3', 'Uc', 'X'], flows: [['U1', 'X'], ['U2', 'X'], ['U3', 'X'], ['Uc', 'X'], ['U3', 'Uc'], ['c', 'Uc']], detail: kv([['U₁ ⊕ U₂ ⊕ U₃ (يدويًا)', hex(manual3)], ['PBKDF2 في WebCrypto عند c = 3', hex(web3)], ['متطابقان', equal(manual3, web3) ? 'نعم — السلسلة هي الخوارزمية الحقيقية' : NO]]) },
      key: { on: ['X', 'K'], ok: ['K'], flows: [['X', 'K']], sub: { K: short(key, 4) }, detail: kv([['المفتاح (c = 100,000)', hex(key)], ['الوقت في هذا المتصفح', `${ms.toFixed(0)} ms`]]) },
      use: { on: ['K', 'use'], flows: [['K', 'use']], detail: kv([['يُحفظ مع البيانات', 'التكرارات (u32) + الملح (16 بايت)'], ['المقبول عند القراءة', '10,000 … 10,000,000']]) },
      cost: { on: ['c', 'Uc', 'K'], detail: kv([['هدف NFR-05', '0.2–0.8 ثانية'], ['المقاس (release، حاسوب التطوير)', '0.015 ثانية (T-CORE_nfr_release.log)'], ['المقاس هنا (المتصفح)', `${(ms / 1000).toFixed(3)} ثانية`]]) },
    };
    return flowSlide(el, spec, STEPS.pbkdf2, plan);
  },
};

// ---------------------------------------------------------------- SHA-256
S.sha256 = {
  html: () => `${stepList()}
    <p class="note"><b>نطاق تعليمي:</b> كلمة «الحارس» (12 بايت UTF-8)، فهي كتلة واحدة من 512 بت. أعمدة السجلات هي القيم الحقيقية ذات 32 بت للسجلات من a إلى h بعد كل جولة (تنفيذ تعليمي لمعيار FIPS 180-4 في <code>src/lib/sha256.js</code>، والبصمة مطابقة لـ WebCrypto). الحارس يستخدم المكتبة <code>sha2</code>.</p>
    ${src('NIST FIPS 180-4 [19] · التوثيق: القسم 2.1.1.7 · crypto.rs (sha256)، keys.rs (fingerprint) · store.rs (file_sha256)')}`,
  scene: async (el) => {
    const M = utf8('الحارس');
    const tr = sha(M, true);
    const blk = tr.blocks[0];
    const web = new Uint8Array(await subtle.digest('SHA-256', M));
    const H0 = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const spec = {
      camera: [0, -0.5, 23], target: [0, -0.8, 0],
      nodes: [
        N('M', 'الرسالة M', [-6.6, 4.6], COLORS.plain, 'input', 3), N('pad', 'الحشو ← 512 بت', [-2.2, 4.6], COLORS.steel, 'pad', 3),
        N('W', 'W0 … W15', [2.2, 4.6], COLORS.nonce, 'words', 3), N('sch', 'W16 … W63', [6.6, 4.6], COLORS.nonce, 'schedule', 3),
        N('init', 'H0 … H7 ← a … h', [-6.6, 2], COLORS.key, 'init', 3), N('round', 'الجولة t (×64)', [-2.2, 2], COLORS.cipher, 'round1', 3),
        N('add', 'Hᵢ = Hᵢ₋₁ + (a … h)', [2.2, 2], COLORS.aad, 'add', 3.4), N('dig', 'البصمة 256 بت', [6.6, 2], COLORS.tag, 'digest', 3),
        N('use', 'البصمات · PSS · OAEP · HMAC · السجل', [6.6, -0.5], COLORS.steel, 'use', 4.2),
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
    const setRegs = (regs) => regs.forEach((x, i) => {
      const h = 0.15 + (x / 2 ** 32) * 3;
      bars[i].m.scale.y = h;
      bars[i].m.position.y = -5.6 + h / 2;
      bars[i].l.position.set(0, 0.5 / h + 0.1, 0);
      bars[i].v.position.set(0, -0.5 / h - 0.25, 0);
      bars[i].v.el.textContent = word(x);
    });
    let timer = 0;
    const PLAN = {
      input: { on: ['M'], sub: { M: '"الحارس"' }, detail: kv([['M (UTF-8)', hex(M)], ['الطول', `${M.length} بايت = ${M.length * 8} بت`]]) },
      pad: { on: ['M', 'pad'], flows: [['M', 'pad']], detail: kv([['الكتلة بعد الحشو', hex(tr.padded)]]) },
      words: { on: ['pad', 'W'], flows: [['pad', 'W']], detail: kv(blk.W.slice(0, 16).map((w, i) => [`W${i}`, word(w)])) },
      schedule: { on: ['W', 'sch'], flows: [['W', 'sch']], detail: kv([16, 17, 18, 62, 63].map((i) => [`W${i}`, word(blk.W[i])])) },
      init: { on: ['init'], regs: H0, detail: kv(H0.map((h, i) => [`H${i}`, word(h)])) },
      round1: { on: ['init', 'round', 'sch'], flows: [['init', 'round'], ['sch', 'round']], regs: blk.rounds[0], detail: kv(blk.rounds[0].map((x, i) => ['abcdefgh'[i], word(x)])) },
      rounds: { on: ['round'], flows: [['sch', 'round']], play: true, detail: kv(blk.rounds[63].map((x, i) => [`${'abcdefgh'[i]} بعد الجولة 64`, word(x)])) },
      add: { on: ['round', 'add'], flows: [['round', 'add']], regs: blk.H, detail: kv(blk.H.map((h, i) => [`H${i}`, word(h)])) },
      digest: { on: ['add', 'dig'], ok: ['dig'], flows: [['add', 'dig']], regs: blk.H, detail: kv([['البصمة', hex(tr.digest)], ['SHA-256 في WebCrypto', hex(web)], ['متطابقتان', yn(equal(tr.digest, web))]]) },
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
            fs.flow.readout(`<b>الجولة ${t + 1} من 64</b><br>a = <span class="mono">${word(blk.rounds[t][0])}</span> · e = <span class="mono">${word(blk.rounds[t][4])}</span>`);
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

// ---------------------------------------------------------------- RSA-OAEP
S.oaep = {
  html: () => `${stepList()}
    <p class="note">محسوبة الآن على مفتاح RSA-2048 حقيقي: يُبنى ترميز EME-OAEP خطوة خطوة (RFC 8017، القسم 7.1)، ويُرفع للأس e بمقياس n بأعداد BigInt في JavaScript، ثم <b>يفك WebCrypto</b> النص المشفر الناتج (256 بايت) إلى مفتاح الجلسة نفسه — دليلًا على أن القيم الوسيطة هي الخوارزمية الحقيقية.</p>
    ${src('RFC 8017 [4] §7.1 · التوثيق: القسم 2.1.1.4، المعادلة 2.1.2 · keys.rs (oaep_wrap / oaep_unwrap: Oaep::new::&lt;Sha256&gt;، ملصق فارغ)')}`,
  scene: async (el) => {
    const { bob } = await identities();
    const K = randomBytes(32);
    const t = await oaepTrace(bob, K);
    const u = await oaepUnwrapTrace(bob, t.c);
    const spec = {
      camera: [0, 0.5, 22],
      nodes: [
        N('K', 'مفتاح الجلسة K (32 بايت)', [-6.6, 4.4], COLORS.key, 'inputs', 3.2), N('PK', 'المفتاح العام للمستلم (n، e)', [-1.8, 4.4], COLORS.steel, 'inputs', 3.6),
        N('L', 'الملصق (فارغ)', [2.6, 4.4], COLORS.steel, 'inputs', 2.6), N('lh', 'lHash = SHA-256(L)', [6.6, 4.4], COLORS.white, 'lhash', 3),
        N('DB', 'DB = lHash ‖ PS ‖ 01 ‖ K', [-3.6, 1.8], COLORS.aad, 'db', 4), N('seed', 'بذرة عشوائية (32 بايت)', [3.6, 1.8], COLORS.salt, 'seed', 3.2),
        N('mdb', 'maskedDB = DB ⊕ MGF1(seed)', [-3.6, -0.8], COLORS.nonce, 'mask1', 4.2), N('ms', 'maskedSeed = seed ⊕ MGF1(maskedDB)', [3.6, -0.8], COLORS.nonce, 'mask2', 4.6),
        N('EM', 'EM = 00 ‖ maskedSeed ‖ maskedDB', [-3.6, -3.4], COLORS.cipher, 'em', 4.4), N('c', 'c = EMᵉ mod n', [2.2, -3.4], COLORS.cipher, 'rsa', 2.8),
        N('back', 'فك التغليف ← K', [6.8, -3.4], COLORS.tag, 'unwrap', 2.6),
      ],
      edges: [
        { a: 'L', b: 'lh' }, { a: 'lh', b: 'DB', c: COLORS.white }, { a: 'K', b: 'DB', c: COLORS.key }, { a: 'DB', b: 'mdb', c: COLORS.aad }, { a: 'seed', b: 'mdb', c: COLORS.salt },
        { a: 'mdb', b: 'ms', c: COLORS.nonce }, { a: 'seed', b: 'ms', c: COLORS.salt }, { a: 'mdb', b: 'EM' }, { a: 'ms', b: 'EM' }, { a: 'EM', b: 'c' }, { a: 'PK', b: 'c', lift: 2 }, { a: 'c', b: 'back', c: COLORS.tag },
      ],
    };
    const plan = {
      inputs: { on: ['K', 'PK', 'L'], sub: { K: short(K, 4), PK: `${t.k * 8} بت · e = 65537` }, detail: kv([['K', hex(K)], ['k (بايتات المقياس)', String(t.k)]]) },
      lhash: { on: ['L', 'lh'], flows: [['L', 'lh']], detail: kv([['lHash', hex(t.lHash)]]) },
      db: { on: ['lh', 'K', 'DB'], flows: [['lh', 'DB'], ['K', 'DB']], sub: { DB: `${t.DB.length} بايت` }, detail: kv([['PS (أصفار)', `${t.ps.length} بايت`], ['DB', short(t.DB, 20)], ['نهاية DB', hex(t.DB.subarray(t.DB.length - 33))]]) },
      seed: { on: ['seed'], sub: { seed: short(t.seed, 4) }, detail: kv([['البذرة', hex(t.seed)]]) },
      mask1: { on: ['DB', 'seed', 'mdb'], flows: [['DB', 'mdb'], ['seed', 'mdb']], detail: kv([['MGF1(seed, 223)', short(t.dbMask, 20)], ['maskedDB', short(t.maskedDB, 20)]]) },
      mask2: { on: ['mdb', 'seed', 'ms'], flows: [['mdb', 'ms'], ['seed', 'ms']], detail: kv([['MGF1(maskedDB, 32)', hex(t.seedMask)], ['maskedSeed', hex(t.maskedSeed)]]) },
      em: { on: ['mdb', 'ms', 'EM'], flows: [['mdb', 'EM'], ['ms', 'EM']], sub: { EM: `${t.EM.length} بايت` }, detail: kv([['EM', short(t.EM, 24)]]) },
      rsa: { on: ['EM', 'PK', 'c'], flows: [['EM', 'c'], ['PK', 'c']], sub: { c: `${t.c.length} بايت` }, detail: kv([['c (المفتاح المغلف)', short(t.c, 24)], ['WebCrypto RSA-OAEP يفك c إلى K', yn(t.ok)]]) },
      unwrap: { on: ['c', 'back'], ok: ['back'], flows: [['c', 'back']], detail: kv([['cᵈ mod n = EM', yn(equal(u.EM, t.EM))], ['فحص lHash', u.lHashOk ? 'نجح' : 'فشل'], ['K المستعاد', hex(u.K)], ['مساوٍ لـ K', yn(equal(u.K, K))]]) },
      why: { on: ['K', 'c'], detail: kv([['أقصى رسالة لـ RSA-2048 مع OAEP-SHA-256', `${t.k} − 2·32 − 2 = ${t.k - 66} بايت`], ['ما يغلّفه الحارس', 'مفتاح الجلسة ذو 32 بايت فقط']]) },
    };
    return flowSlide(el, spec, STEPS.oaep, plan);
  },
};

// ---------------------------------------------------------------- RSA-PSS
S.pss = {
  html: () => `${stepList()}
    <p class="note">البيانات الموقعة هنا هي النطاق الموقّع الحقيقي للظرف في الشريحة 20 (من الإصدار حتى الوسم). يُبنى ترميز EMSA-PSS خطوة خطوة (RFC 8017، القسم 9.1)، ويُوقّع بأعداد BigInt، ثم <b>يتحقق WebCrypto</b> من التوقيع.</p>
    ${src('RFC 8017 [4] §9.1 · التوثيق: القسم 2.1.1.5، المعادلة 2.1.3 · keys.rs (pss_sign: Pss::new::&lt;Sha256&gt;، ملح 32 بايت؛ يوقّع sha256(msg)) · envelope.rs، chat.rs')}`,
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
        N('M', 'البيانات M (الإصدار … الوسم)', [-6.6, 4.4], COLORS.plain, 'inputs', 3.6), N('mh', 'mHash = SHA-256(M)', [-2, 4.4], COLORS.white, 'mhash', 3.2),
        N('salt', 'الملح (32 بايت عشوائية)', [2.4, 4.4], COLORS.salt, 'salt', 3), N('SK', 'المفتاح الخاص للمرسل', [6.6, 4.4], COLORS.key, 'inputs', 3),
        N('H', 'H = SHA-256(0⁸ ‖ mHash ‖ salt)', [-1.8, 1.8], COLORS.white, 'h', 4.4), N('DB', 'DB = PS ‖ 01 ‖ salt', [-6.6, -0.8], COLORS.aad, 'db', 3.2),
        N('mdb', 'maskedDB = DB ⊕ MGF1(H)', [-1.8, -0.8], COLORS.nonce, 'db', 3.8), N('EM', 'EM = maskedDB ‖ H ‖ bc', [3.4, -0.8], COLORS.cipher, 'em', 3.6),
        N('s', 'التوقيع s = EMᵈ mod n', [6.6, 1.8], COLORS.sig, 'sign', 3.6), N('V', 'التحقق: sᵉ mod n ← مقارنة H', [-1, -3.6], COLORS.tag, 'verify', 4.4),
        N('U', 'الظروف · hello · ack · إطارات المحادثة', [5.6, -3.6], COLORS.steel, 'use', 4.2),
      ],
      edges: [
        { a: 'M', b: 'mh' }, { a: 'mh', b: 'H', c: COLORS.white }, { a: 'salt', b: 'H', c: COLORS.salt }, { a: 'salt', b: 'DB', c: COLORS.salt, lift: 3 },
        { a: 'DB', b: 'mdb' }, { a: 'H', b: 'mdb', c: COLORS.white }, { a: 'mdb', b: 'EM' }, { a: 'H', b: 'EM', c: COLORS.white }, { a: 'EM', b: 's', c: COLORS.sig },
        { a: 'SK', b: 's', c: COLORS.key }, { a: 's', b: 'V', c: COLORS.sig, lift: 1.5 }, { a: 'V', b: 'U' },
      ],
    };
    const plan = {
      inputs: { on: ['M', 'SK'], sub: { M: `${M.length} بايت` }, detail: kv([['M', short(M, 20)], ['المفتاح', `RSA-${d.alice.bits} (Alice)`]]) },
      mhash: { on: ['M', 'mh'], flows: [['M', 'mh']], detail: kv([['mHash', hex(t.mHash)]]) },
      salt: { on: ['salt'], sub: { salt: short(t.salt, 4) }, detail: kv([['الملح', hex(t.salt)]]) },
      h: { on: ['mh', 'salt', 'H'], flows: [['mh', 'H'], ['salt', 'H']], detail: kv([["M′", hex(t.Mp)], ['H', hex(t.H)]]) },
      db: { on: ['DB', 'mdb', 'H'], flows: [['salt', 'DB'], ['DB', 'mdb'], ['H', 'mdb']], detail: kv([['نهاية DB', hex(t.DB.subarray(t.DB.length - 33))], ['maskedDB', short(t.maskedDB, 20)]]) },
      em: { on: ['mdb', 'H', 'EM'], flows: [['mdb', 'EM'], ['H', 'EM']], detail: kv([['EM', short(t.EM, 24)], ['البايت الأخير', '0x' + hex(t.EM.subarray(t.EM.length - 1))]]) },
      sign: { on: ['EM', 'SK', 's'], flows: [['EM', 's'], ['SK', 's']], sub: { s: `${t.s.length} بايت` }, detail: kv([['s', short(t.s, 24)]]) },
      verify: { on: ['s', 'V'], ok: ['V'], flows: [['s', 'V']], detail: kv([['sᵉ mod n = EM', yn(t.recovered)], ['تحقق WebCrypto بـ RSA-PSS', t.webcrypto ? 'صحيح' : 'غير صحيح (غير متوقع)']]) },
      tamper: { on: ['M', 'V'], bad: ['M', 'V'], sub: { M: 'البايت 40 متغير' }, detail: kv([['التحقق على M المتغيرة', tampered ? 'صحيح (غير متوقع)' : 'غير صحيح ← «توقيع غير صالح»']]) },
      use: { on: ['V', 'U'], flows: [['V', 'U']] },
    };
    return flowSlide(el, spec, STEPS.pss, plan);
  },
};

// ---------------------------------------------------------------- سير الإخفاء (الشكلان 2-3 و2-4)
async function stegoFrame(text, password = 'committee') {
  return A.frameSeal(A.payloadEncode(1, '', utf8(text)), { password, iterations: 100_000 });
}
S['stego-flow'] = {
  html: () => `${fig('2-3')}${fig('2-4', 'second')}${stepList()}
    ${src(`التوثيق: الأقسام 2.1.3.1–2.1.3.3، ${figRef('2-3')}، ${figRef('2-4')}، الجدول 2-2 · stego/mod.rs (Payload وFrame::seal)، sealed.rs، detect.rs، api/system.rs (الكتابة الآمنة)`)}`,
  scene: async (el) => {
    const secret = 'غيّر موعد الاجتماع إلى الخميس';
    const frame = await stegoFrame(secret);
    const blob = frame.subarray(4);
    const opened = await A.sealedOpen(A.MAGIC_STEGO, blob, { password: 'committee' });
    let wrong = '';
    try { await A.sealedOpen(A.MAGIC_STEGO, blob, { password: 'wrong' }); } catch (e) { wrong = e.message; }
    const cap = (256 * 256 * 3) / 8;
    const spec = {
      camera: [0, 0.4, 23],
      nodes: [
        N('prepare', '1 تجهيز البيانات', [-7, 4.4], COLORS.plain, 'prepare', 3), N('mode', 'حماية المفتاح حسب الوضع', [-2.4, 2], COLORS.salt, 'mode', 3.4),
        N('encrypt', '2 تشفير إلزامي AES-256-GCM', [-2.4, 4.4], COLORS.cipher, 'encrypt', 3.6), N('frame', 'الإطار: الطول ‖ كتلة ALH1', [2.4, 2], COLORS.aad, 'frame', 3.6),
        N('capacity', '3 الحامل + السعة', [2.4, 4.4], COLORS.steel, 'capacity', 3.2), N('embed', '4 التضمين', [7, 4.4], COLORS.nonce, 'embed', 3),
        N('output', 'الحامل: PNG · WAV · AVI · نص · Polyglot', [0, -0.6], COLORS.steel, 'output', 5.6),
        N('identify', 'س1 التعرف والاستخراج', [-7, -3.4], COLORS.steel, 'identify', 3.2), N('key', 'س2 استعادة المفتاح', [-2.4, -3.4], COLORS.salt, 'key', 3),
        N('gcm', 'س3 التحقق من GCM', [2.4, -3.4], COLORS.cipher, 'gcm', 3.2), N('release', 'س4 إطلاق البيانات', [7, -3.4], COLORS.tag, 'release', 3),
      ],
      edges: [
        { a: 'prepare', b: 'encrypt' }, { a: 'mode', b: 'encrypt', c: COLORS.salt }, { a: 'encrypt', b: 'frame', c: COLORS.cipher }, { a: 'frame', b: 'capacity' },
        { a: 'capacity', b: 'embed' }, { a: 'embed', b: 'output', c: COLORS.nonce }, { a: 'output', b: 'identify', c: COLORS.nonce }, { a: 'identify', b: 'key' },
        { a: 'key', b: 'gcm' }, { a: 'gcm', b: 'release', c: COLORS.tag },
      ],
    };
    const plan = {
      prepare: { on: ['prepare'], sub: { prepare: `النوع 1 (نص) · ${utf8(secret).length} بايت` }, detail: kv([['الحمولة', `01 0000 ‖ "${secret}"`]]) },
      mode: { on: ['mode'], sub: { mode: 'كلمة مرور · PBKDF2 100k' }, detail: kv([['بايت الوضع', '01 = كلمة مرور (02 = مستلم)'], ['التكرارات', hex(blob.subarray(6, 10)) + ' = 100,000'], ['الملح', hex(blob.subarray(10, 26))]]) },
      encrypt: { on: ['prepare', 'mode', 'encrypt'], flows: [['prepare', 'encrypt'], ['mode', 'encrypt']], detail: kv([['الرمز السحري', `${hex(blob.subarray(0, 4))} = "ALH1"`], ['الإصدار', hex(blob.subarray(4, 5))], ['المتجه', hex(blob.subarray(26, 38))], ['النص المشفر ‖ الوسم', `${blob.length - 38} بايت`]]) },
      frame: { on: ['encrypt', 'frame'], flows: [['encrypt', 'frame']], sub: { frame: `${frame.length} بايت` }, detail: kv([['الطول (u32)', `${hex(frame.subarray(0, 4))} = ${blob.length}`], ['الإطار', short(frame, 20)]]) },
      capacity: { on: ['frame', 'capacity'], flows: [['frame', 'capacity']], ok: ['capacity'], detail: kv([['سعة PNG بأبعاد 256 × 256', `${cap} بايت`], ['المطلوب', `${frame.length} بايت`], ['يتسع؟', frame.length <= cap ? 'نعم' : 'لا ← يُرفض (FR-18)']]) },
      embed: { on: ['capacity', 'embed'], flows: [['capacity', 'embed']], sub: { embed: 'LSB / عديمة العرض / إلحاق' } },
      output: { on: ['embed', 'output'], flows: [['embed', 'output']], detail: kv([['الكتابة', '<name>.tmp ثم إعادة التسمية (NFR-10)'], ['المقاييس', 'MSE وPSNR وSSIM وBER حيث تنطبق']]) },
      identify: { on: ['output', 'identify'], flows: [['output', 'identify']], detail: kv([['يُتعرف عليه بـ', 'توقيع PNG، وRIFF/WAVE، وRIFF/AVI، وU+2063، والذيل «ALHP»'], ['الإطار الموجود', `${frame.length} بايت، يبدأ بـ ALH1`]]) },
      key: { on: ['identify', 'key'], flows: [['identify', 'key']] },
      gcm: { on: ['key', 'gcm'], flows: [['key', 'gcm']], ok: ['gcm'], detail: kv([['كلمة مرور صحيحة', 'الوسم صحيح'], ['كلمة مرور خاطئة', wrong]]) },
      release: { on: ['gcm', 'release'], ok: ['release'], flows: [['gcm', 'release']], sub: { release: `"${fromUtf8(opened.subarray(3))}"` }, detail: kv([['النص المستعاد', fromUtf8(opened.subarray(3))]]) },
    };
    const h = flowSlide(el, spec, STEPS['stego-flow'], plan, '2-3');
    const f4 = DOC.figures['2-4'];
    h.overlay2 = figureOverlay(el, f4.file, `الشكل الأصلي 2-4 — ${AR.figures['2-4']} (القسم ${f4.sectionNo}، صفحة ${f4.page})`);
    const base = h.dispose;
    h.dispose = () => { h.overlay2.dispose(); base(); };
    return h;
  },
  actions: [{ label: 'الشكل الأصلي 2-3', toggle: true, run: (h, on) => h?.overlay?.toggle(on) }, { label: 'الشكل الأصلي 2-4', toggle: true, run: (h, on) => h?.overlay2?.toggle(on) }],
};

// ---------------------------------------------------------------- LSB في الصور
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
    <p class="note">صورة الغطاء مولدة بأبعاد 256 × 256؛ والإطار كتلة ALH1 مختومة حقيقية (وضع كلمة المرور، مئة ألف تكرار). التضمين والمقاييس والاستخراج والفك كلها تجري على هذه البايتات الحقيقية. والبرج يعرض مستويات البت الثمانية لأول 24 × 24 بكسل من القناة الحمراء.</p>
    ${src('stego/png.rs (rgb_indices وembed وextract)، stego/mod.rs (bits_of: البت الأهم أولًا)، metrics.rs · التوثيق: القسم 2.1.3.3، المعادلة 2.1.5، الجدول 2-2 · FR-14، FR-18 · NFR-06، NFR-07')}`,
  scene: async (el) => {
    const W = 256;
    const sc = bitPlaneScene(el);
    if (!sc) return null;
    const cover = coverRGBA(W, W);
    const frame = await stegoFrame('نلتقي عند البوابة الشمالية');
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
      cover: () => { sc.spread(1); sc.load(cover, null, W, 0); return kv([['الأبعاد', `${W} × ${W}، RGBA بعمق 8 بت`], ['البكسل (0,0) R,G,B,A', px(cover.subarray(0, 4))]]); },
      channels: () => kv([['البايتات المستخدمة لكل بكسل', '3 (R وG وB)'], ['بايتات الشفافية المتغيرة', alphaSame ? '0' : 'بعضها (غير متوقع)']]),
      planes: () => { sc.spread(2.2); return kv([['المستويات', 'البت 7 (128) … البت 0 (1)'], ['قيمة الأحمر للبكسل (0,0)', `${cover[0]} = ${cover[0].toString(2).padStart(8, '0')}b`]]); },
      bits: () => kv([['الإطار', `${frame.length} بايت = ${bits.length} بت`], ['أول 32 بت (الطول)', bits.slice(0, 32).join('')], ['32 بت التالية («ALH1»)', bits.slice(32, 64).join('')]]),
      embed: () => { sc.spread(1.6); sc.load(cover, out, W, 0); return kv([['البكسل (0,0) قبل', px(cover.subarray(0, 4))], ['البكسل (0,0) بعد', px(out.subarray(0, 4))], ['البايتات المتغيرة', `${changed} من ${bits.length} مكتوبة`]]); },
      capacity: () => kv([['Cmax', `${W} × ${W} × 3 = ${W * W * 3} بت = ${(W * W * 3) / 8} بايت`], ['المستخدم', `${bits.length} بت (${((bits.length / (W * W * 3)) * 100).toFixed(2)} %)`]]),
      quality: () => kv([['MSE (R,G,B)', m.toFixed(6)], ['PSNR', `${psnr(m, 255).toFixed(1)} dB (الهدف > 40)`], ['SSIM (الإضاءة)', ss.toFixed(5) + ' (الهدف ≥ 0.98)']]),
      extract: () => kv([['حقل الطول', `${got.length - 4} بايت`], ['الرمز السحري', fromUtf8(got.subarray(4, 8))], ['البتات المختلفة عن المضمّنة (BER)', String(bits.filter((b, i) => b !== read[i]).length)]]),
      decrypt: () => kv([['GCM', 'الوسم صحيح'], ['نص الحمولة', fromUtf8(plain.subarray(3))]]),
    };
    const st = stepper(el, { steps: STEPS.lsb, onStep: (i, s) => { const d = PLAN[s.id](); say(`<b>${s.title}</b><br>${s.body}`); return d; } });
    return { dispose() { st.dispose(); sc.dispose(); } };
  },
};

// ---------------------------------------------------------------- الصوت والفيديو وPolyglot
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
  html: () => `${table(['الحامل', 'مكان البتات', 'يُرفض', 'المقاييس (الجدول 2-2)'], [
      ['WAV PCM بعمق 16 بت', 'LSB لكل عينة بترتيبها المتشابك', 'أعماق البت الأخرى / الأعداد العشرية', 'MSE وPSNR (القيمة القصوى 65,535) وBER'],
      ['AVI غير مضغوط', 'LSB لبايتات إطارات <code>00db</code> داخل <code>movi</code>', 'AVI بلا إطارات <code>00db</code>', 'MSE وPSNR ومتوسط SSIM إن كان 24-bit BI_RGB وBER'],
      ['Polyglot PNG', 'بالإلحاق: PNG ‖ الكتلة المختومة ‖ len u32 ‖ «ALHP»', 'الملفات غير PNG', 'BER فقط (البكسلات لا تتغير)'],
    ])}${stepList()}
    <p class="note">قيم WAV أعداد حقيقية بعمق 16 بت عدّلها إطار حقيقي؛ وملف Polyglot يُبنى الآن من صورة PNG حقيقية بأبعاد 32 × 32 ويبقى المتصفح قادرًا على فتحها صورة. لا يُنشأ ملف AVI في المتصفح: تلك الخطوة وصف لـ <code>stego/avi.rs</code>.</p>
    ${src('stego/wav.rs، stego/avi.rs، stego/polyglot.rs · FR-15، FR-17، FR-34 · التوثيق: القسم 2.1.3.3، الشكل 2-4، القسم 3.15.2')}`,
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
        N('frame', 'الإطار المختوم (ALH1)', [-7, 1], COLORS.cipher, 'wav', 3.2), N('wav', 'WAV: LSB لعينات 16 بت', [0, 3.6], COLORS.nonce, 'wav', 4),
        N('weff', '±1 من 65,536 مستوى', [6.6, 3.6], COLORS.steel, 'wav-effect', 3.2), N('avi', 'AVI: LSB لبايتات إطارات 00db', [0, 1], COLORS.nonce, 'avi', 4.2),
        N('poly', 'PNG ‖ الكتلة ‖ الطول ‖ «ALHP»', [0, -1.6], COLORS.aad, 'polyglot', 4.2), N('cond', 'أرسله ملفًا، بلا إعادة ضغط', [0, -4.2], COLORS.fail, 'recovery', 5),
      ],
      edges: [{ a: 'frame', b: 'wav' }, { a: 'wav', b: 'weff' }, { a: 'frame', b: 'avi' }, { a: 'frame', b: 'poly', lift: 0.4 }, { a: 'poly', b: 'cond', c: COLORS.fail }, { a: 'avi', b: 'cond', c: COLORS.fail, lift: 0.5 }],
    };
    const plan = {
      wav: { on: ['frame', 'wav'], flows: [['frame', 'wav']], detail: kv(cover.map((v, i) => [`العينة ${i}: ${v} ← ${after[i]}`, `${b16(v)} → ${b16(after[i])}`])) },
      'wav-effect': { on: ['wav', 'weff'], flows: [['wav', 'weff']], detail: kv([['أكبر تغيير', 'مستوى واحد'], ['المدى الكامل', '65,536 مستوى (−32,768 … 32,767)'], ['القيمة القصوى في PSNR', '65,535']]) },
      avi: { on: ['frame', 'avi'], flows: [['frame', 'avi']], detail: kv([['التحليل', 'RIFF ← LIST movi ← المقاطع'], ['المستخدم', 'بايتات إطارات 00db (DIB غير مضغوط)'], ['المرفوض', 'لا إطارات 00db (مثلًا 00dc مضغوطة فقط)']]) },
      polyglot: { on: ['frame', 'poly'], flows: [['frame', 'poly']], ok: viewable ? ['poly'] : [], detail: kv([['PNG', `${png.length} بايت`], ['Polyglot', `${poly.length} بايت`], ['آخر 8 بايتات', hex(poly.subarray(poly.length - 8)) + ' (الطول ‖ «ALHP»)'], ['الكتلة المستخرجة = الكتلة المضمّنة', yn(equal(back, blob))], ['المتصفح ما زال يفتحه صورة PNG', viewable ? 'نعم' : 'لا']]) },
      recovery: { on: ['cond'], bad: ['cond'], flows: [['poly', 'cond'], ['avi', 'cond']], detail: kv([['يدمّره', 'JPEG أو MP3 أو إعادة ترميز الفيديو، و«تحسين» تطبيقات المراسلة'], ['القيد الموثق', 'القسم 3.15.2']]) },
    };
    return flowSlide(el, spec, STEPS.media, plan);
  },
};

// ---------------------------------------------------------------- المحارف عديمة العرض
S.zw = {
  html: () => `${table(['المحرف', 'الاسم', 'الدور'], [['U+200B', 'ZERO WIDTH SPACE', 'البت 0'], ['U+200C', 'ZERO WIDTH NON-JOINER', 'البت 1'], ['U+2063', 'INVISIBLE SEPARATOR', 'علامة البداية والنهاية']])}
    ${stepList()}
    ${src('stego/text.rs (embed وextract) · FR-16 · التوثيق: القسم 2.1.3.3، القسم 3.15.2 · إطار مختوم حقيقي، وتنفيذ المتصفح متحقق منه بالنواة (T-CORE_interop.log)')}`,
  scene: async (el) => {
    const cover = 'أراك غدًا إن شاء الله';
    const secret = 'غيّر موعد الاجتماع إلى الخميس';
    const frame = await stegoFrame(secret);
    const text = A.zwEmbed(cover, frame);
    const visible = text.replace(/[\u200b\u200c\u2063]/g, '');
    const back = A.zwExtract(text);
    const plain = await A.sealedOpen(A.MAGIC_STEGO, back.subarray(4), { password: 'committee' });
    const stripped = text.replace(/\u200c/g, '');
    let strippedErr = '';
    try { const f = A.zwExtract(stripped); await A.sealedOpen(A.MAGIC_STEGO, f.subarray(4), { password: 'committee' }); strippedErr = 'ما زال يُفتح (غير متوقع)'; } catch (e) { strippedErr = e.message; }
    const sc = zwScene(el, text);
    if (!sc) return null;
    const bitsStr = bitsOf(frame.subarray(0, 2)).join('');
    const PLAN = {
      inputs: [false, [['الغطاء', cover], ['الإطار', `${frame.length} بايت (ALH1 مختومة، وضع كلمة المرور)`]]],
      bits: [false, [['أول 16 بت', bitsStr]]],
      map: [true, [['أول 16 محرفًا', bitsStr.replace(/0/g, '200B ').replace(/1/g, '200C ')]]],
      marks: [true, [['البداية', 'U+2063'], ['النهاية', 'U+2063']]],
      insert: [false, [['النص الظاهر بعد التضمين', visible], ['مطابق للغطاء', yn(visible === cover)]]],
      size: [true, [['المحارف المخفية', `${frame.length * 8 + 2}`], ['البايتات المضافة (UTF-8)', `${utf8(text).length - utf8(cover).length} = 3 × ${frame.length * 8 + 2}`]]],
      extract: [true, [['الإطار المقروء', `${back.length} بايت`], ['مساوٍ للإطار المضمّن', yn(equal(back, frame))]]],
      decrypt: [false, [['السر المستعاد', fromUtf8(plain.subarray(3))]]],
      fragile: [false, [['منصة حذفت كل U+200C', strippedErr]]],
    };
    const st = stepper(el, { steps: STEPS.zw, onStep: (i, s) => { const [rev, rows] = PLAN[s.id]; sc.reveal(rev); say(`<b>${s.title}</b><br>${s.body}`); return kv(rows); } });
    return { dispose() { st.dispose(); sc.dispose(); } };
  },
};

// ---------------------------------------------------------------- الظرف
S.envelope = {
  html: () => `${table(['الحقل', 'الحجم', 'AAD', 'موقّع'], [
      ['version', 'u8 = 1', '✓', '✓'], ['sender_fp', '32', '✓', '✓'], ['n_recipients', 'u8 (1–10)', '✓', '✓'],
      ['recipient_fp · wrapped_len · wrapped', '32 + 2 + 256 لكل مستلم', '✓', '✓'], ['nonce', '12', '—', '✓'], ['ct_len', 'u32', '—', '✓'],
      ['ciphertext‖tag', 'ct_len', '—', '✓'], ['sig_len · signature', '2 + 256', '—', '—'],
    ])}${stepList()}
    <p class="note">«ALHARIS1.» هو <b>ظرف الرسائل</b> (الركيزة الأولى). أما الحاويات فصيغة مختلفة برمزها السحري <code>ALHC</code> (الشريحة 32). والمشهد هو الظرف الحقيقي من الشريحة 20.</p>
    ${src('envelope.rs (seal وparse وopen) · FR-10، FR-11 · التوثيق: القسم 2.1.2 · فحص التوافق T-CORE_interop.log')}`,
  scene: async (el) => {
    const d = await demoEnvelope();
    const fields = d.parsed.fields;
    const sc = layoutScene(el);
    if (!sc) return null;
    const idx = (name) => fields.findIndex((f) => f.name === name);
    const hdrEnd = idx('nonce') - 1;
    const sigEnd = idx('sig_len') - 1;
    const AAD = { name: 'AAD (الترويسة)', from: 0, to: hdrEnd, color: 0x80b4ff };
    const SIG = { name: 'نطاق التوقيع', from: 0, to: sigEnd, color: 0xf0c46a };
    const upto = (k) => fields.slice(0, k + 1);
    const fv = (name) => fields[idx(name)];
    const PLAN = {
      version: [upto(0), [], -1, [['version', hex(fv('version').bytes)]]],
      sender: [upto(1), [], -1, [['sender_fp', short(fv('sender_fp').bytes, 16)]]],
      recipients: [upto(hdrEnd), [], -1, [['n_recipients', hex(fv('n_recipients').bytes)], ['recipient_fp[0]', short(fv('recipient_fp[0]').bytes, 12)], ['wrapped[0]', `${fv('wrapped[0]').bytes.length} بايت`]]],
      aad: [upto(hdrEnd), [AAD], -1, [['طول الترويسة', `${d.parsed.header.length} بايت`]]],
      cipher: [upto(sigEnd), [AAD], -1, [['nonce', hex(fv('nonce').bytes)], ['ct_len', hex(fv('ct_len').bytes)], ['ciphertext‖tag', `${fv('ciphertext‖tag').bytes.length} بايت`]]],
      sign: [fields, [AAD, SIG], -1, [['النطاق الموقّع', `${d.parsed.signed.length} بايت`], ['التوقيع', `${fv('signature').bytes.length} بايت`]]],
      text: [fields, [AAD, SIG], -1, [['الشكل النصي', d.env.armored.slice(0, 44) + '…'], ['عدد الأحرف', String(d.env.armored.length)]]],
      parse: [fields, [], -1, [['الحقول المحللة', String(fields.length)], ['النتيجة', d.open.steps[0].note]]],
      verify: [fields, [SIG], -1, [['المرسل', d.open.steps[1].note], ['RSA-PSS', d.open.steps[2].note]]],
      unwrap: [fields, [], idx('wrapped[0]'), [['مدخلي', d.open.steps[3].note], ['RSA-OAEP', d.open.steps[4].note]]],
      decrypt: [fields, [AAD], -1, [['AES-256-GCM', d.open.steps[5].note], ['النص', d.open.text]]],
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
      tamper: (name) => { const k = idx(name); sc.build(fields, [AAD, SIG], k); sc.readout(`<b>تعديل الحقل ${name}</b><br>داخل نطاق التوقيع: ${d.badCt.error}`); },
      dispose() { st.dispose(); sc.dispose(); },
    };
  },
  actions: [{ label: 'عبث بالنص المشفر', run: (h) => h?.tamper('ciphertext‖tag') }, { label: 'عبث بالمفتاح المغلف', run: (h) => h?.tamper('wrapped[0]') }],
};

// ---------------------------------------------------------------- الحاوية
/** نسخة عرض من check_entry_path في container.rs. */
function entryOk(p) {
  if (p.includes('\\') || (p.length >= 2 && p[1] === ':')) return false;
  if (p.startsWith('/')) return false;
  return !p.split('/').some((c) => c === '..');
}
S.container = {
  html: () => `${fig('2-5')}${stepList()}
    <p class="note"><b>نطاق تعليمي:</b> يشفّر العرض نصًا قصيرًا بمقاطع من 32 بايت لتظهر عدة مقاطع؛ أما التطبيق فيجمع تدفق tar.gz بمقاطع 1 ميبي بايت. الترويسة والمتجهات والبيانات المرافقة وفحوص الفتح هي الصيغة الحقيقية.</p>
    ${src(`التوثيق: القسمان 2.1.4.1–2.1.4.2، ${figRef('2-5')} · sealed.rs (StreamSealer وStreamOpener وchunk_nonce) · container.rs (check_entry_path وvalidate وopen_file وcreate_file) · FR-21…FR-25، NFR-10 · docs/v12_container_update.md`)}`,
  scene: async (el) => {
    const sc = chunkScene(el);
    if (!sc) return null;
    const data = utf8('تقرير سري: الميزانية المقترحة للعام القادم ثلاثة ملايين، والتوقيع يوم الأحد.');
    const c = await A.streamSeal(A.MAGIC_CONTAINER, data, { password: 'committee', iterations: 100_000 }, 32);
    const hdr = `ALHC · ${hex(c.header.subarray(4, 5))} · الوضع ${c.header[5]} · ${hex(c.header.subarray(6, 10))} · الملح · البادئة ${hex(c.prefix)} · المقطع 32`;
    const items = (chunks, res) => chunks.map((ch, i) => ({ label: `المقطع ${i}`, sub: `ctr=${i} last=${i === chunks.length - 1 ? 1 : 0}`, state: res ? (res.results[i] ? (res.results[i].ok ? 'ok' : 'bad') : 'skip') : undefined, info: `المتجه = <span class="mono">${hex(A.chunkNonce(c.prefix, i, i === chunks.length - 1))}</span>` }));
    const intact = await A.streamOpen(A.MAGIC_CONTAINER, c.header, c.chunks, { password: 'committee' });
    const swapped = c.chunks.slice();
    [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
    const sw = await A.streamOpen(A.MAGIC_CONTAINER, c.header, swapped, { password: 'committee' });
    const paths = ['report/budget.pdf', '../../Windows/System32/x.dll', '/etc/passwd', 'C:\\Users\\x', 'a\\b.txt', 'photos/2026/trip.png'];
    const PLAN = {
      select: () => { sc.build('(لا ترويسة بعد)', [], null); return kv([['الحد', '5 جيجابايت'], ['الروابط الرمزية', 'تُتجاوز عند الجمع']]); },
      pack: () => { sc.build('(لا ترويسة بعد)', [], null); return kv([['الصيغة', 'tar + gzip، بالتدفق إلى المشفّر'], ['مدخل العرض', `${data.length} بايت من النص`]]); },
      key: () => { sc.build(hdr, [], null); return kv([['الوضع', `${c.header[5]} = كلمة مرور`], ['التكرارات', hex(c.header.subarray(6, 10)) + ' = 100,000'], ['الملح', hex(c.header.subarray(10, 26))]]); },
      header: () => { sc.build(hdr, [], null); return kv([['الترويسة', short(c.header, 24)], ['بادئة المتجه', hex(c.prefix)], ['حقل حجم المقطع', hex(c.header.subarray(c.header.length - 4)) + ' (العرض: 32؛ التطبيق: 00100000 = 1 ميبي بايت)']]); },
      chunks: () => { sc.build(hdr, items(c.chunks), null); return kv(c.chunks.map((ch, i) => [`متجه المقطع ${i}`, hex(A.chunkNonce(c.prefix, i, i === c.chunks.length - 1))])); },
      save: () => { sc.build(hdr, items(c.chunks), { t: 'كُتب إلى <name>.alh.tmp ← ثم أُعيدت تسميته', ok: true }); return kv([['الأصول', 'لم تُعدّل'], ['انقطاع الكتابة', 'يتأثر الملف .tmp فقط']]); },
      'open-key': () => { sc.build(hdr, items(c.chunks), null); return kv([['الرمز والإصدار', 'ALHC · 02'], ['المفتاح', 'PBKDF2 بالملح والتكرارات المحفوظة']]); },
      verify: () => { sc.build(hdr, items(c.chunks, intact), { t: 'المرور 1: كل الوسوم صحيحة، ولم يُكتب شيء', ok: true }); return kv([['المقاطع المتحقق منها', `${intact.results.length} / ${c.chunks.length}`]]); },
      paths: () => kv(paths.map((p) => [p, entryOk(p) ? 'مقبول' : 'مرفوض (UnsafePath)'])),
      extract: () => { sc.build(hdr, items(c.chunks, intact), { t: 'المرور 2 ← مجلد مؤقت ← نقل إلى الهدف', ok: true }); return kv([['المستعاد', fromUtf8(intact.plain)]]); },
      attacks: () => { sc.build(hdr, items(swapped, sw).map((x, i) => ({ ...x, moved: i < 2 })), { t: `يفشل GCM عند المقطع ${sw.failedAt}: لم يُكتب شيء`, ok: false }); return kv([['تبديل المقطعين 0 و1', `رُفض عند المقطع ${sw.failedAt}`]]); },
    };
    const st = stepper(el, { steps: STEPS.container, onStep: (i, s) => { const d = PLAN[s.id](); sc.readout(`<b>${s.title}</b><br>${s.body}`); return d; } });
    const run = async (chunks, label, marks = {}) => {
      const r = await A.streamOpen(A.MAGIC_CONTAINER, c.header, chunks, { password: 'committee' });
      sc.build(hdr, items(chunks, r).map((x, i) => ({ ...x, moved: marks[i] })), r.ok ? { t: 'كل الوسوم صحيحة', ok: true } : { t: `${label}: يفشل GCM عند المقطع ${r.failedAt}`, ok: false });
    };
    return {
      truncate: () => run(c.chunks.slice(0, -1), 'بعد القطع'),
      append: () => run([...c.chunks, c.chunks[0]], 'بعد الإلحاق', { [c.chunks.length]: true }),
      dispose() { st.dispose(); sc.dispose(); },
    };
  },
  actions: [{ label: 'قطع آخر مقطع', run: (h) => h?.truncate() }, { label: 'إلحاق نسخة', run: (h) => h?.append() }],
};

// ---------------------------------------------------------------- المحادثة (الشكل 2-6)
S.chat = {
  html: () => `${fig('2-6')}${stepList()}
    <p class="note"><b>التوثيق مقابل الكود:</b> يضع الشكل 2-6 حماية مفتاح الجلسة بـ RSA-OAEP داخل الخطوة 3 لكل رسالة؛ أما <code>chat.rs</code> فيغلّف مفتاح الجلسة <b>مرة واحدة لكل جلسة</b> في رسالة hello ثم يشفّر به كل رسالة. وشارة موثّق / غير موثّق في FR-28 تعكس التحقق اليدوي من بصمة جهة الاتصال؛ أما الرسالة التي يفشل توقيعها فتُرفض ولا تُعرض «غير موثقة».</p>
    <p class="note">القيم في المشهد من إعادة تنفيذ <code>chat.rs</code> في المتصفح (hello وack وإطار الرسالة وفحص الإعادة) على مفتاحي RSA-2048؛ وخلافًا للظرف، لم تتحقق النواة من إعادة التنفيذ هذه.</p>
    ${src(`التوثيق: القسم 2.1.5، ${figRef('2-6')} · chat.rs (initiate وaccept وconfirm وencrypt وdecrypt وsave_message)، api/chat.rs (handle_incoming وhandle_frame) · FR-26…FR-29 · اختبارات chat.rs (T-CORE_cargo_test.log)`)}`,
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
    const json = JSON.stringify({ id, ts, body: 'هل ما زال موعدنا الساعة التاسعة؟' });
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
        N('pre', 'شرط مسبق: UC-02 + العنوان محفوظ', [0, 6.6], COLORS.steel, 'pre', 5),
        N('hello', '1 hello (المبادر A)', [-6.5, 4.6], COLORS.nonce, 'hello'), N('prep', '2 الرسالة: {id, ts, body}', [-6.5, 2.4], COLORS.plain, 'prepare'),
        N('enc', '3 AES-256-GCM بالمفتاح K', [-6.5, 0.2], COLORS.cipher, 'encrypt'), N('sign', '4 RSA-PSS (nonce ‖ ct)', [-6.5, -2], COLORS.sig, 'sign'),
        N('send', '5 الإطار على تدفق QUIC', [-6.5, -4.2], COLORS.aad, 'send'),
        N('ack', '1 ack (المستجيب B)', [6.5, 4.6], COLORS.tag, 'ack'), N('ver', '6 فحص التوقيع', [6.5, 2.4], COLORS.sig, 'verify'),
        N('gcm', '7 فحص GCM', [6.5, 0.2], COLORS.cipher, 'gcm'), N('rep', '8 فحص المعرّف والوقت', [6.5, -2], COLORS.key, 'replay'),
        N('store', 'مشفرة على القرص (D3)', [6.5, -4.2], COLORS.aad, 'store'), N('show', '9 العرض + الشارة', [0, -6], COLORS.tag, 'show', 3.6),
        N('rej', 'مرفوضة · CHAT_REJECT', [0, -1], COLORS.fail, 'replay', 3.6),
      ],
      edges: [
        { a: 'hello', b: 'ack', c: COLORS.nonce, lift: 1 }, { a: 'prep', b: 'enc' }, { a: 'enc', b: 'sign' }, { a: 'sign', b: 'send' }, { a: 'send', b: 'ver', c: COLORS.aad, lift: 2.4 },
        { a: 'ver', b: 'gcm' }, { a: 'gcm', b: 'rep' }, { a: 'rep', b: 'store' }, { a: 'store', b: 'show', c: COLORS.tag }, { a: 'rep', b: 'rej', c: COLORS.fail },
      ],
    };
    const plan = {
      pre: { on: ['pre'] },
      hello: { on: ['hello'], packets: [{ a: 'hello', b: 'ack', t: 'hello', c: COLORS.nonce }], sub: { hello: `${hello.length} بايت` }, detail: kv([['K', hex(K)], ['sender_fp', short(alice.fp, 8)], ['OAEP(K)', `${wrapped.length} بايت`], ['PSS(fp ‖ wrapped)', `${sigH.length} بايت`], ['hello', `${hello.length} بايت`]]) },
      ack: { on: ['hello', 'ack'], ok: ['ack'], packets: [{ a: 'ack', b: 'hello', t: 'ack', c: COLORS.tag }], detail: kv([['B: توقيع hello', helloOk ? 'صحيح' : 'غير صحيح (غير متوقع)'], ['B: K المفكوك = K', yn(equal(K2, K))], ['ack = PSS(SHA-256(wrapped))', `${ack.length} بايت`], ['A: ack صحيح', yn(ackOk)]]) },
      prepare: { on: ['prep'], sub: { prep: `id ${id.slice(0, 8)}…` }, detail: kv([['JSON', json]]) },
      encrypt: { on: ['prep', 'enc'], flows: [['prep', 'enc']], detail: kv([['المتجه', hex(nonce)], ['AAD', 'فارغة'], ['النص المشفر ‖ الوسم', `${ct.length} بايت`]]) },
      sign: { on: ['enc', 'sign'], flows: [['enc', 'sign']], detail: kv([['الموقّع', `nonce ‖ ct = ${12 + ct.length} بايت`], ['التوقيع', `${sig.length} بايت`]]) },
      send: { on: ['sign', 'send'], flows: [['sign', 'send']], packets: [{ a: 'send', b: 'ver', t: 'إطار', c: COLORS.cipher }], detail: kv([['الإطار', `${frameBytes.length} بايت`], ['على السلك', `طول u32 ${hex(u32be(frameBytes.length))} ‖ الإطار (≤ 1 ميبي بايت)`]]) },
      verify: { on: ['ver'], ok: ['ver'], flows: [['send', 'ver']], detail: kv([['RSA-PSS بمفتاح A', sigOk ? 'صحيح' : 'غير صحيح (غير متوقع)']]) },
      gcm: { on: ['gcm'], ok: ['ver', 'gcm'], flows: [['ver', 'gcm']], detail: kv([['المفكوك', JSON.stringify(plain)]]) },
      replay: { on: ['rep', 'rej'], ok: ['rep'], bad: ['rej'], flows: [['gcm', 'rep'], ['rep', 'rej']], detail: kv([['الاستلام الأول', firstOk ? 'قُبل' : 'رُفض'], ['الإطار نفسه مرة أخرى', replayRejected ? 'رُفض: «إعادة إرسال مرفوضة»' : 'قُبل (غير متوقع)'], ['نافذة الوقت', '±5 دقائق']]) },
      store: { on: ['rep', 'store'], flows: [['rep', 'store']], detail: kv([['مفتاح التخزين', 'مفتاح منفصل 32 بايت، مغلّف بمفتاح المستخدم RSA في setting'], ['AAD', `معرّف الرسالة ${plain.id}`], ['body_ciphertext', short(stored, 12)]]) },
      show: { on: ['store', 'show'], ok: ['show'], flows: [['store', 'show']], sub: { show: `"${plain.body}"` } },
    };
    return flowSlide(el, spec, STEPS.chat, plan, '2-6');
  },
  actions: [figureAction],
};

export default S;
