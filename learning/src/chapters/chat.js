import { head, sec, src, note, table, lab, chamber, procon, steps, code, $, busy, esc } from '../lib/ui.js';
import { concat, u16be, u32be, utf8, fromUtf8, hex, equal, readU16, readU32 } from '../lib/bytes.js';
import { generateIdentity, publicOnly, oaepWrap, oaepUnwrap, pssSign, pssVerify, gcmSeal, gcmOpen, sha256 } from '../lib/alharis.js';
import { chatScene } from '../scenes/chatnet.js';
import { COLORS } from '../lib/stage.js';

// نقل مختصر لـ chat.rs: hello / ack / msg، مع رفض التكرار وفارق الوقت (FR-27).
const MAX_SKEW = 5 * 60 * 1000;
async function initiate(me, peer) {
  const key = crypto.getRandomValues(new Uint8Array(32));
  const wrapped = await oaepWrap(peer, key);
  const sig = await pssSign(me, concat(me.fp, wrapped));
  return { session: { key, me, peer, seen: new Set(), transcript: await sha256(wrapped) }, hello: concat(me.fp, u16be(wrapped.length), wrapped, u16be(sig.length), sig) };
}
async function accept(me, peer, hello) {
  const wl = readU16(hello, 32);
  const wrapped = hello.subarray(34, 34 + wl);
  const sl = readU16(hello, 34 + wl);
  const sig = hello.subarray(36 + wl, 36 + wl + sl);
  if (!equal(hello.subarray(0, 32), peer.fp) || !(await pssVerify(peer, concat(peer.fp, wrapped), sig))) throw new Error('توقيع غير صالح');
  const key = await oaepUnwrap(me, wrapped);
  const transcript = await sha256(wrapped);
  return { session: { key, me, peer, seen: new Set(), transcript }, ack: await pssSign(me, transcript) };
}
const confirm = async (session, ack) => pssVerify(session.peer, session.transcript, ack);
async function encrypt(session, body, ts = Date.now()) {
  const id = hex(crypto.getRandomValues(new Uint8Array(16)));
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const ct = await gcmSeal(session.key, nonce, new Uint8Array(0), utf8(JSON.stringify({ id, ts, body })));
  const sig = await pssSign(session.me, concat(nonce, ct));
  session.seen.add(id);
  return concat(nonce, u32be(ct.length), ct, u16be(sig.length), sig);
}
async function decrypt(session, frame) {
  const nonce = frame.subarray(0, 12);
  const cl = readU32(frame, 12);
  const ct = frame.subarray(16, 16 + cl);
  const sl = readU16(frame, 16 + cl);
  const sig = frame.subarray(18 + cl, 18 + cl + sl);
  if (!(await pssVerify(session.peer, concat(nonce, ct), sig))) throw new Error('توقيع غير صالح');
  const msg = JSON.parse(fromUtf8(await gcmOpen(session.key, nonce, new Uint8Array(0), ct)));
  if (Math.abs(Date.now() - msg.ts) > MAX_SKEW || session.seen.has(msg.id)) throw new Error('إعادة إرسال مرفوضة');
  session.seen.add(msg.id);
  return msg;
}

export default {
  id: 'chat',
  title: 'المحادثة المباشرة',
  en: 'Direct chat',
  group: 'files',
  keywords: 'chat iroh quic relay nat hole punching hello ack replay timestamp endpoint',
  html: () => `
  ${head('المنظومة · الفصل 19', 'المحادثة المباشرة بين جهازين', 'In-app chat over iroh (QUIC) — FR-26..29, UC-09', 'الركيزة الرابعة: جلسة بين جهازين بلا خادم يخزّن الرسائل. المصافحة تثبت الهويتين وتتبادل مفتاح الجلسة، وكل رسالة بعدها مشفّرة وموقّعة ومحمية من الإعادة.', src('doc', '§2.1.5, FR-26..29') + src('code', 'chat.rs, net.rs'))}

  ${sec('proto', 'البروتوكول: ثلاث رسائل', 1, `
    ${table(['الإطار', 'المحتوى', 'ماذا يثبت'], [
      ['<b>hello</b> (من المبادر)', '<code>sender_fp 32 · wrapped_len u16 · wrapped · sig_len u16 · PSS(sender_fp‖wrapped)</code>', 'المبادر يملك مفتاحه الخاص، ومفتاح الجلسة لا يفتحه إلا المستجيب'],
      ['<b>ack</b> (من المستجيب)', '<code>PSS(SHA-256(wrapped))</code>', 'المستجيب هو صاحب المفتاح الخاص المقابل: فتح الغلاف ووقّع على ملخصه'],
      ['<b>msg</b> (كل رسالة)', '<code>nonce 12 · ct_len u32 · ct‖tag · sig_len u16 · PSS(nonce‖ct‖tag)</code>، والصريح JSON <code>{id, ts, body}</code>', 'السرية والسلامة (GCM) والمصدر (PSS) لكل رسالة'],
    ])}
    ${steps([
      'المبادر يجد جهة الاتصال وعنوانها <code>endpoint_id</code>؛ إن كانت غير موثّقة تُعرض البصمة ويُطلب اختيار صريح (PLAN 10.8).',
      'iroh يفتح اتصال QUIC (ALPN = <code>alharis/chat/1</code>)، ويرسل المبادر hello.',
      'المستجيب يقرأ <code>sender_fp</code>؛ إن لم يكن جهة اتصال ← رفض وإغلاق وتسجيل <code>CHAT_REJECT</code>. وإلا يتحقق من التوقيع ويفك المفتاح ويرسل ack.',
      'المبادر يتحقق من ack. الجلسة جاهزة، وتُسجل <code>CHAT_SESSION</code>.',
      'كل رسالة: id عشوائي 16 بايت + ts بالملّي ثانية، تُشفّر وتُوقّع وتُرسل في إطار <code>len u32 · bytes</code> (حد 1 MB).',
      'المستقبل: توقيع ← GCM ← id غير مكرر ← |now − ts| ≤ 5 دقائق. أي فشل ← رفض.',
    ])}`)}

  ${sec('scene', 'المشهد: المسار والإعادة', 2, `
    ${chamber('chat-scene', 'جهازان وشبكة بينهما', {
      controls: '<button data-act="hs">مصافحة</button><button data-act="msg">أرسل رسالة</button><button data-act="replay">المهاجم يعيد رسالة ملتقطة</button><button data-act="relay" aria-pressed="false">عبر مُرحّل</button>',
      simplification: 'مسار الحزم توضيحي؛ نتيجة الرفض تأتي من البروتوكول الحقيقي في المختبر',
    })}`)}

  ${sec('lab', 'المختبر: جلسة حقيقية بين علياء وبدر', 2, `
    ${lab('chat-lab', 'المصافحة والرسائل ومحاولات الهجوم', `
      <div class="row"><button class="btn" id="ch-start">ولّد المفاتيح وابدأ المصافحة</button></div>
      <div id="ch-log" class="out">سيُولّد مفتاحا RSA-2048 حقيقيان.</div>
      <div class="row"><div class="field grow"><label>رسالة من علياء</label><input id="ch-body" type="text" value="هل وصلت؟"></div><button class="btn" id="ch-send" disabled>أرسل</button></div>
      <div class="row"><button class="btn danger" id="ch-replay" disabled>أعد آخر إطار</button><button class="btn danger" id="ch-old" disabled>رسالة بوقت قديم 10 دقائق</button><button class="btn danger" id="ch-third" disabled>طرف ثالث يرسل hello</button><button class="btn danger" id="ch-flip" disabled>اقلب بتًا في إطار</button></div>
      <ul class="check-list" id="ch-msgs"></ul>`)}`)}

  ${sec('iroh', 'النقل: iroh وQUIC والمُرحّل', 2, `
    <p><b>iroh</b> مكتبة نقل نظير إلى نظير فوق <b>QUIC</b>: لكل جهاز عنوان اتصال هو <code>EndpointId</code> (مفتاح عام Ed25519 بطول 32 بايت) لا عنوان IP. تحاول المكتبة الاتصال المباشر أولًا (نفس الشبكة، أو اختراق NAT بإرسال UDP من الطرفين في الوقت نفسه)، وإن فشل تمرّر الحزم عبر مُرحّل عام من n0 ${src('code', 'PLAN 6.3, README قرارات الفصل 4')}.</p>
    ${table(['القرار', 'التفصيل'], [
      ['هوية النقل ثابتة', '<code>SecretKey</code> الخاص بـ iroh يُولّد مرة، ويُغلّف بـ OAEP بمفتاحي العام في <code>setting.transport_key.&lt;fp&gt;</code>، فيبقى العنوان ثابتًا بين التشغيلات'],
      ['الأمان لا يعتمد على iroh', 'QUIC مشفّر بـ TLS 1.3 أصلًا، لكن بروتوكول الحارس يشفّر ويوقّع فوقه: حتى لو انكشف النقل لا تنكشف الرسائل'],
      ['الشبكة فقط هنا', 'لا اتصال إلا عند دخول المحادثة (NFR-04, NFR-12)، واختبار <code>no_network.rs</code> يفحص الكود ساكنًا ' + src('test', 'tests/no_network.rs')],
      ['السجل المشفّر (FR-29)', 'كل رسالة تُحفظ بـ AES-GCM بمفتاح تخزين مغلّف لمفتاحي العام، ومعرّف الرسالة في AAD'],
      ['حالة التحقق (FR-28)', '«موثّقة» فقط إن كانت جهة الاتصال verified = 1 عند بدء الجلسة'],
    ])}
    ${note('warn', 'صياغة دقيقة أمام اللجنة', '<p>التوثيق يقول «بلا وسطاء سحابيين» و«لا خادم وسيط». الأدق: <b>لا خادم يخزّن الرسائل أو يقرؤها</b>. iroh يستخدم خدمات n0 للاكتشاف وللمُرحّل عند الحاجة، والمُرحّل يرى عناوين IP وتوقيت الحزم وأحجامها (بيانات وصفية) لكنه لا يرى المحتوى. ويمكن مستقبلًا تشغيل مُرحّل خاص (<code>iroh-relay</code>) ' + src('gap', 'FR-26 vs net.rs') + '.</p>')}`)}

  ${sec('cmp', 'المميزات والعيوب', 2, `
    ${procon(['مصادقة متبادلة: المبادر بالتوقيع في hello، والمستجيب بـ ack', 'رفض الإعادة بمعرّف فريد ووقت (Table 3-21)', 'يعمل عبر شبكتين مختلفتين بفضل اختراق NAT والمُرحّل', 'سجل محلي مشفّر يمكن حذفه'], ['الطرفان متصلان في الوقت نفسه؛ لا رسائل مؤجلة (§3.15.2)', 'لا سرية أمامية داخل الجلسة: مفتاح واحد لكل الجلسة، ومغلّف بـ RSA طويل الأمد', 'كل رسالة تحمل توقيعًا 256 بايت', 'الحماية من الإعادة تعتمد على دقة ساعة الجهاز (±5 دقائق)', 'مجموعة <code>seen</code> في الذاكرة لكل جلسة فقط', 'على Android قد لا يصل الطرف والشاشة مقفلة'])}
    <p><b>مقارنة مع Signal:</b> بروتوكول Signal يستخدم X3DH وDouble Ratchet فيعطي سرية أمامية وأمانًا بعد الاختراق، ورسائل غير متزامنة عبر خادم، لكنه يربط الحساب برقم هاتف ${src('doc', '§1.2 (1)')}. الحارس اختار البساطة وعدم التسجيل على حساب هذه الخصائص.</p>`)}
  `,
  mount(root) {
    const scene = chatScene(root.querySelector('#chat-scene'));
    const log = $(root, '#ch-log');
    const msgs = $(root, '#ch-msgs');
    let A = null;
    let B = null;
    let lastFrame = null;
    const add = (ok, st, text) => msgs.insertAdjacentHTML('afterbegin', `<li class="${ok ? 'ok' : 'bad'}"><span class="st">${st}</span><span>${text}</span></li>`);

    async function receive(frame, label) {
      try {
        const m = await decrypt(B.session, frame);
        add(true, 'قُبلت', `${label}: «${esc(m.body)}» <span class="en">id=${m.id.slice(0, 8)}… ts=${new Date(m.ts).toLocaleTimeString('en-GB')}</span>`);
        return true;
      } catch (e) {
        add(false, 'رُفضت', `${label}: <b>${esc(e.message === 'البيانات معدّلة أو كلمة مرور خاطئة' ? 'فشل GCM' : e.message)}</b>`);
        return false;
      }
    }

    $(root, '#ch-start').addEventListener('click', (e) =>
      busy(e.target, async () => {
        const alice = await generateIdentity(2048, 'علياء');
        const bob = await generateIdentity(2048, 'بدر');
        const t0 = performance.now();
        const i = await initiate(alice, publicOnly(bob));
        const r = await accept(bob, publicOnly(alice), i.hello);
        const ok = await confirm(i.session, r.ack);
        A = i;
        B = r;
        log.className = 'out ok';
        log.innerHTML = `<div class="kv"><span>hello</span><span>${i.hello.length} بايت = 32 fp + 2 + ${readU16(i.hello, 32)} غلاف + 2 + 256 توقيع</span>
          <span>ack</span><span>${r.ack.length} بايت = توقيع على SHA-256(wrapped) = <span class="hexline">${hex(r.session.transcript).slice(0, 32)}…</span></span>
          <span>مفتاح الجلسة متطابق؟</span><span>${equal(i.session.key, r.session.key) ? '<b class="k-tag">نعم، دون أن يمر صريحًا</b>' : 'لا'}</span>
          <span>تحقق المبادر من ack</span><span>${ok ? '<b class="k-tag">✓ المستجيب هو بدر فعلًا</b>' : '✗'}</span><span>زمن المصافحة</span><span>${(performance.now() - t0).toFixed(0)} ms</span></div>`;
        ['#ch-send', '#ch-replay', '#ch-old', '#ch-third', '#ch-flip'].forEach((s) => ($(root, s).disabled = false));
        scene?.send(1, 'hello', COLORS.nonce);
        setTimeout(() => scene?.send(-1, 'ack', COLORS.tag), 1200);
        msgs.innerHTML = '';
        root._third = await generateIdentity(2048, 'مالك');
      }),
    );
    $(root, '#ch-send').addEventListener('click', async () => {
      lastFrame = await encrypt(A.session, $(root, '#ch-body').value);
      scene?.send(1, 'msg', COLORS.cipher);
      await receive(lastFrame, `إطار ${lastFrame.length} بايت`);
    });
    $(root, '#ch-replay').addEventListener('click', async () => {
      if (!lastFrame) lastFrame = await encrypt(A.session, 'رسالة أولى');
      scene?.send(1, 'msg (مكرر)', COLORS.fail, { rejected: true, fromMallory: true });
      await receive(lastFrame, 'إعادة الإطار نفسه');
    });
    $(root, '#ch-old').addEventListener('click', async () => {
      const f = await encrypt(A.session, 'رسالة قديمة', Date.now() - 10 * 60 * 1000);
      scene?.send(1, 'msg ts قديم', COLORS.fail, { rejected: true, fromMallory: true });
      await receive(f, 'وقت قبل 10 دقائق');
    });
    $(root, '#ch-flip').addEventListener('click', async () => {
      const f = await encrypt(A.session, 'سليمة');
      f[20] ^= 1;
      scene?.send(1, 'msg معدّل', COLORS.fail, { rejected: true, fromMallory: true });
      await receive(f, 'إطار قُلب فيه بت');
    });
    $(root, '#ch-third').addEventListener('click', async () => {
      const m = root._third;
      const fake = await initiate(m, publicOnly(B.session.me));
      try {
        await accept(B.session.me, publicOnly(A.session.me), fake.hello);
        add(true, 'قُبلت', 'hello');
      } catch {
        add(false, 'رُفضت', 'hello من مالك ينتحل صفة علياء: البصمة أو التوقيع لا يطابقان مفتاح علياء. وإن قدّم بصمته الحقيقية فهو ليس جهة اتصال: CHAT_REJECT.');
      }
      scene?.send(1, 'hello مزيّف', COLORS.fail, { rejected: true, fromMallory: true });
    });
    root.querySelector('#chat-scene .ctrl').addEventListener('click', (e) => {
      const a = e.target.dataset?.act;
      if (a === 'hs') { scene?.send(1, 'hello', COLORS.nonce); setTimeout(() => scene?.send(-1, 'ack', COLORS.tag), 1200); }
      if (a === 'msg') { scene?.send(1, 'msg', COLORS.cipher); setTimeout(() => scene?.send(-1, 'msg', COLORS.cipher), 900); }
      if (a === 'replay') scene?.send(1, 'msg (مكرر)', COLORS.fail, { rejected: true, fromMallory: true });
      if (a === 'relay') {
        const v = e.target.getAttribute('aria-pressed') !== 'true';
        e.target.setAttribute('aria-pressed', String(v));
        scene?.relay(v);
      }
    });
    scene?.relay(false);
    return () => scene?.dispose();
  },
};
