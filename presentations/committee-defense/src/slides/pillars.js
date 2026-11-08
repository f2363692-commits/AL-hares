// الشرائح 19–22: الركائز الأربع، لكل ركيزة سير عمليات تفاعلي مختصر.
// المشهد يُقرأ من اليمين لليسار: جهة الإنشاء يمينًا، والقناة أو الحامل في الوسط، وجهة الاستلام يسارًا.
// في كل خطوة تُضاء المرحلة الحالية، وتتحرك «حزمة» إليها من المرحلة السابقة.
import { DOC, AR, STEPS, figRef, stepList, src, figureAction } from './common.js';
import { flowScene } from '../scenes/flow.js';
import { figureOverlay } from '../scenes/diagram.js';
import { stepper } from '../lib/steps.js';
import { COLORS } from '../lib/stage.js';
import { capacityCard } from './capacity.js';
import { stegoWalk } from './stegowalk.js';

// حاسبة السعة وشرح الإخفاء في الصورة معًا: الحاسبة تفتح الشرح من تبويب PNG
function stegoExtras(el) {
  const walk = stegoWalk(el);
  const card = capacityCard(el, walk);
  return { show: card.show, toggle: card.toggle, walk, dispose() { card.dispose(); walk.dispose(); } };
}

const S = {};
const N = (id, t, sub, pos, c, at) => ({ id, t, sub, pos, c, at, w: 3.6, h: 0.9 });

/**
 * nodes: عُقد المشهد، وat = الخطوة التي تظهر فيها العقدة.
 * chain: لكل خطوة العقدة الحالية (node)، والعقدة التي تأتي منها الحزمة (from)، وbad لخطوات الرفض.
 */
function pillarSlide(el, { key, figure, nodes, edges, chain, extra }) {
  const steps = STEPS[key];
  const at = (id) => steps.findIndex((s) => s.id === id);
  // بعد الكاميرا يُحسب من نسبة الغرفة حتى يظهر سير العمليات كاملًا على أي شاشة
  const xs = nodes.map((n) => n.pos[0]);
  const ys = nodes.map((n) => n.pos[1]);
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const needW = Math.max(...xs) - Math.min(...xs) + 3.6 + 2.2;
  const needH = Math.max(...ys) - Math.min(...ys) + 0.9 + 3.6; // التسميات وشريط الخطوات والقراءة
  const host = el.querySelector('.stage');
  const aspect = (host?.clientWidth || 800) / (host?.clientHeight || 600);
  const half = Math.tan((45 / 2) * (Math.PI / 180));
  const dist = Math.max(needH / 2 / half, needW / 2 / half / aspect, 14);
  const f = flowScene(el, { camera: [0, cy + 0.4, dist], target: [0, cy - 0.3, 0], nodes: nodes.map((n) => ({ ...n, at: at(n.at) })), edges });
  if (!f) return null;
  const fg = DOC.figures[figure];
  // إضافة خاصة بالشريحة (مثل حاسبة السعة) تظهر في خطوة بعينها
  const card = extra ? extra.make(el) : null;
  const overlay = figureOverlay(el, fg.file, `الشكل الأصلي ${figure} — ${AR.figures[figure]} (القسم ${fg.sectionNo}، صفحة ${fg.page})`);
  const st = stepper(el, {
    steps,
    interval: 3200,
    onStep: (i, s) => {
      const c = chain[s.id];
      // المراحل السابقة تُلوَّن بالأخضر، إلا في خطوة الرفض فتبقى المرحلة الفاشلة وحدها
      const visited = steps.slice(0, i).map((x) => chain[x.id].node).filter((v) => v !== c.node);
      f.apply({
        i,
        on: [c.node],
        ok: c.bad ? [] : visited,
        bad: c.bad || [],
        flows: c.from ? [[c.from, c.node]] : [],
        packets: c.from ? [{ a: c.from, b: c.node, t: c.packet, c: c.color ?? COLORS.key }] : [],
      });
      f.readout(`<b>${s.title}</b><br>${s.body}`);
      card?.show(s.id === extra.step);
    },
  });
  return { overlay, card, stepper: st, dispose() { st.dispose(); card?.dispose(); overlay.dispose(); f.dispose(); } };
}

const panel = (lead, figure, ucs, reqs) => `<p class="lead">${lead}</p>${stepList()}
  <p class="muted">حالات الاستخدام: ${ucs} · المتطلبات: ${reqs} · زر «الشكل الأصلي» يعرض ${figRef(figure)}</p>`;

// ---------------------------------------------------------------- الركيزة الأولى: الرسائل
S['pillar-messaging'] = {
  html: () => `${panel('رسالة نصية تصبح ظرفًا مشفرًا موقّعًا يبدأ بـ <code>ALHARIS1.</code>، تنقله بأي تطبيق، ولا يفتحه إلا المستلم.', '2-2', 'UC-03، UC-04', 'FR-07…FR-12')}
    ${src(`التوثيق: القسمان 2.1.2.2–2.1.2.3، ${figRef('2-2')} · الكود: envelope.rs (seal وopen)`)}`,
  scene: (el) => pillarSlide(el, {
    key: 'pillar-messaging',
    figure: '2-2',
    nodes: [
      N('write', 'كتابة الرسالة', 'النص + المستلمون', [6.5, 3.6], COLORS.plain, 'write'),
      N('encrypt', 'التشفير', 'AES-256-GCM + RSA-OAEP', [6.5, 1.2], COLORS.cipher, 'encrypt'),
      N('sign', 'التوقيع', 'RSA-PSS', [6.5, -1.2], COLORS.sig, 'sign'),
      N('channel', 'أي قناة', 'بريد · تطبيق · USB', [0, -1.2], COLORS.steel, 'send'),
      N('verify', 'التحقق', 'الصيغة ← التوقيع', [-6.5, -1.2], COLORS.sig, 'verify'),
      N('open', 'الفك والعرض', 'OAEP ← GCM ← «موثّق»', [-6.5, 1.2], COLORS.tag, 'open'),
      N('reject', 'رفض', 'بسبب واضح · بلا محتوى', [-6.5, 3.6], COLORS.fail, 'reject'),
    ],
    edges: [
      { a: 'write', b: 'encrypt', c: COLORS.plain }, { a: 'encrypt', b: 'sign', c: COLORS.cipher }, { a: 'sign', b: 'channel', c: COLORS.aad },
      { a: 'channel', b: 'verify', c: COLORS.aad }, { a: 'verify', b: 'open', c: COLORS.tag }, { a: 'verify', b: 'reject', c: COLORS.fail, lift: 1.4 },
    ],
    chain: {
      write: { node: 'write' },
      encrypt: { node: 'encrypt', from: 'write', packet: 'النص', color: COLORS.plain },
      sign: { node: 'sign', from: 'encrypt', packet: 'نص مشفر', color: COLORS.cipher },
      send: { node: 'channel', from: 'sign', packet: 'ALHARIS1.…', color: COLORS.aad },
      verify: { node: 'verify', from: 'channel', packet: 'ALHARIS1.…', color: COLORS.aad },
      open: { node: 'open', from: 'verify', packet: 'الرسالة', color: COLORS.tag },
      reject: { node: 'reject', from: 'verify', packet: 'معدّلة', color: COLORS.fail, bad: ['reject'] },
    },
  }),
  actions: [figureAction],
};

// ---------------------------------------------------------------- الركيزة الثانية: الإخفاء
S['pillar-stego'] = {
  html: () => `${panel('نخفي السر داخل صورة أو صوت أو نص عادي، لكن بعد تشفيره دائمًا: لو اكتُشف الإخفاء يبقى المحتوى غير مقروء.', '2-3', 'UC-05، UC-06', 'FR-13…FR-20، FR-34')}
    ${src(`التوثيق: الأقسام 2.1.3.1–2.1.3.3، ${figRef('2-3')}، ${figRef('2-4')} · الكود: stego/ (Frame::seal وpng وwav وavi وtext وpolyglot وdetect)`)}`,
  scene: (el) => pillarSlide(el, {
    key: 'pillar-stego',
    extra: { step: 'capacity', make: stegoExtras },
    figure: '2-3',
    nodes: [
      N('choose', 'السر والحامل', 'نص/ملف · PNG/WAV/AVI/نص', [6.5, 3.6], COLORS.plain, 'choose'),
      N('encrypt', 'التشفير أولًا', 'PBKDF2 أو RSA-OAEP ← AES-256-GCM', [6.5, 1.2], COLORS.cipher, 'encrypt'),
      N('capacity', 'فحص السعة', 'يتسع؟', [6.5, -1.2], COLORS.steel, 'capacity'),
      N('embed', 'الإخفاء', 'LSB · عديمة العرض · Polyglot', [0, 1.2], COLORS.nonce, 'embed'),
      N('carrier', 'حامل يبدو عاديًا', 'يُرسل ملفًا بلا ضغط', [0, -1.6], COLORS.aad, 'send'),
      N('extract', 'الاستخراج والتحقق', 'التعرف ← الكتلة ← GCM ← السر', [-6.5, 0], COLORS.tag, 'extract'),
    ],
    edges: [
      { a: 'choose', b: 'encrypt', c: COLORS.plain }, { a: 'encrypt', b: 'capacity', c: COLORS.cipher }, { a: 'capacity', b: 'embed', c: COLORS.cipher },
      { a: 'embed', b: 'carrier', c: COLORS.nonce }, { a: 'carrier', b: 'extract', c: COLORS.aad },
    ],
    chain: {
      choose: { node: 'choose' },
      encrypt: { node: 'encrypt', from: 'choose', packet: 'السر', color: COLORS.plain },
      capacity: { node: 'capacity', from: 'encrypt', packet: 'كتلة ALH1', color: COLORS.cipher },
      embed: { node: 'embed', from: 'capacity', packet: 'كتلة ALH1', color: COLORS.cipher },
      send: { node: 'carrier', from: 'embed', packet: 'صورة / صوت / نص', color: COLORS.nonce },
      extract: { node: 'extract', from: 'carrier', packet: 'الحامل', color: COLORS.aad },
    },
  }),
  actions: [figureAction, { label: 'حاسبة السعة', run: (h) => h?.card?.toggle() }, { label: 'الإخفاء في الصورة خطوة بخطوة', run: (h) => h?.card?.walk.toggle() }],
};

// ---------------------------------------------------------------- الركيزة الثالثة: الحاويات
S['pillar-containers'] = {
  html: () => `${panel('نقفل ملفًا أو مجلدًا كاملًا في ملف واحد <code>*.alh</code> مشفر، يُحفظ على الجهاز أو يُنقل بين Windows وAndroid.', '2-5', 'UC-07، UC-08', 'FR-21…FR-25')}
    ${src(`التوثيق: القسمان 2.1.4.1–2.1.4.2، ${figRef('2-5')} · الكود: container.rs وsealed.rs`)}`,
  scene: (el) => pillarSlide(el, {
    key: 'pillar-containers',
    figure: '2-5',
    nodes: [
      N('select', 'اختيار المحتوى', 'ملف أو مجلد · ≤ 5 جيجابايت', [6.5, 3.6], COLORS.plain, 'select'),
      N('pack', 'الضغط والقفل', 'tar.gz ← مفتاح ← AES-256-GCM بمقاطع', [6.5, 1.2], COLORS.cipher, 'pack'),
      N('save', 'حفظ آمن', '*.alh.tmp ← إعادة التسمية', [6.5, -1.2], COLORS.aad, 'save'),
      N('move', 'التخزين أو النقل', 'Windows ↔ Android', [0, -1.2], COLORS.steel, 'move'),
      N('verify', 'الفتح والتحقق', 'كل المقاطع قبل الكتابة', [-6.5, -1.2], COLORS.sig, 'verify'),
      N('restore', 'المسارات ثم الاستعادة', 'Anti Zip-Slip ← الملفات', [-6.5, 1.2], COLORS.tag, 'restore'),
    ],
    edges: [
      { a: 'select', b: 'pack', c: COLORS.plain }, { a: 'pack', b: 'save', c: COLORS.cipher }, { a: 'save', b: 'move', c: COLORS.aad },
      { a: 'move', b: 'verify', c: COLORS.aad }, { a: 'verify', b: 'restore', c: COLORS.tag },
    ],
    chain: {
      select: { node: 'select' },
      pack: { node: 'pack', from: 'select', packet: 'الملفات', color: COLORS.plain },
      save: { node: 'save', from: 'pack', packet: 'مقاطع مشفرة', color: COLORS.cipher },
      move: { node: 'move', from: 'save', packet: '*.alh', color: COLORS.aad },
      verify: { node: 'verify', from: 'move', packet: '*.alh', color: COLORS.aad },
      restore: { node: 'restore', from: 'verify', packet: 'الملفات', color: COLORS.tag },
    },
  }),
  actions: [figureAction],
};

// ---------------------------------------------------------------- الركيزة الرابعة: المحادثة
S['pillar-chat'] = {
  html: () => `${panel('محادثة مباشرة بين جهازين داخل التطبيق: كل رسالة مشفرة وموقّعة، ولا خادم يخزن شيئًا.', '2-6', 'UC-09', 'FR-26…FR-29')}
    <p class="note">التوثيق يصف «اتصالًا مباشرًا بلا خادم وسيط». والتنفيذ (iroh) يحاول المسار المباشر أولًا، وإن تعذّر يمرّ عبر مُرحّل n0 يمرّر حزمًا مشفرة ولا يقرؤها، لكنه يرى أن جهازين يتحادثان ومتى. ولم تُختبر جلسة كاملة بين جهازين في هذه المراجعة.</p>
    ${src(`التوثيق: القسم 2.1.5، ${figRef('2-6')}، FR-26 · الكود: chat.rs وnet.rs (presets::N0، مهلة 20 ثانية) وapi/chat.rs · الدليل: evidence/windows/tour/60-chat-unreachable.png`)}`,
  scene: (el) => pillarSlide(el, {
    key: 'pillar-chat',
    figure: '2-6',
    nodes: [
      N('start', 'فتح المحادثة', 'جهة موثقة + عنوانها', [6.5, 3.6], COLORS.plain, 'start'),
      N('connect', 'الاتصال', 'مباشر أولًا · مُرحّل n0 احتياطيًا', [0, 3.6], COLORS.steel, 'connect'),
      N('handshake', 'المصافحة', 'hello ↔ ack', [0, 1.2], COLORS.nonce, 'handshake'),
      N('message', 'رسالة', 'AES-256-GCM + RSA-PSS + معرّف ووقت', [6.5, 1.2], COLORS.cipher, 'message'),
      N('receive', 'الاستلام والتحقق', 'توقيع ← GCM ← المعرّف والوقت', [-6.5, 1.2], COLORS.sig, 'receive'),
      N('store', 'العرض والحفظ', '«موثّق» · محفوظة مشفرة', [-6.5, -1.4], COLORS.tag, 'store'),
      N('fail', 'تعذّر الاتصال', '20 ثانية ← «إعادة الاتصال»', [0, -1.6], COLORS.fail, 'fail'),
    ],
    edges: [
      { a: 'start', b: 'connect', c: COLORS.plain }, { a: 'connect', b: 'handshake', c: COLORS.steel }, { a: 'handshake', b: 'message', c: COLORS.nonce },
      { a: 'message', b: 'receive', c: COLORS.cipher, lift: 2.2 }, { a: 'receive', b: 'store', c: COLORS.tag }, { a: 'connect', b: 'fail', c: COLORS.fail, lift: -1.5 },
    ],
    chain: {
      start: { node: 'start' },
      connect: { node: 'connect', from: 'start', packet: 'العنوان', color: COLORS.plain },
      handshake: { node: 'handshake', from: 'connect', packet: 'hello / ack', color: COLORS.nonce },
      message: { node: 'message', from: 'handshake', packet: 'مفتاح الجلسة', color: COLORS.key },
      receive: { node: 'receive', from: 'message', packet: 'إطار مشفر موقّع', color: COLORS.cipher },
      store: { node: 'store', from: 'receive', packet: 'الرسالة', color: COLORS.tag },
      fail: { node: 'fail', from: 'connect', packet: 'لا رد', color: COLORS.fail, bad: ['fail'] },
    },
  }),
  actions: [figureAction],
};

export default S;
