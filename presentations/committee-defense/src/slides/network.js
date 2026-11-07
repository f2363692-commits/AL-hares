// الشريحتان 34–35: معمارية الاتصال الحقيقية (iroh ومُرحّل n0) من الكود ومن توثيق مكتبة iroh 1.4.1،
// مع فصل صريح بين التصميم الموثق والتنفيذ والسلوك المرصود فعلًا.
import { STEPS, stepList, src, table, say } from './common.js';
import { irohScene } from '../scenes/irohnet.js';
import { stepper, kv } from '../lib/steps.js';
import { hex, randomBytes } from '../lib/bytes.js';

const S = {};
const SRC_IROH = 'net.rs (Node::start بإعداد presets::N0، وALPN alharis/chat/1، وCONNECT_TIMEOUT 20 ثانية، وPATH_POLL ثانيتان، وselected_is_direct) · api/chat.rs (chat_start، وchat_connect: wait_online 10 ثوانٍ، وhandle_incoming، وreject) · chat.rs (transport_key) · chat_thread_page.dart (النصوص ولافتة إعادة الاتصال) · مكتبة iroh 1.4.1: README.md وsrc/lib.rs وendpoint/presets.rs وaddress_lookup/pkarr.rs';

// ---------------------------------------------------------------- المفاهيم
S.iroh = {
  html: () => `<p class="lead"><b>iroh</b> مكتبة بلغة Rust (الإصدار 1.4.1 في <code>Cargo.lock</code>) تفتح اتصالات <b>QUIC</b> مشفرة بين جهازين يُعرف كل منهما بمفتاحه العام. وفي الحارس تُستخدم <b>فقط</b> تحت المحادثة الآمنة (<code>net.rs</code>)؛ ولا تبدأ الشبكة إلا عند فتح المحادثة (NFR-04، NFR-12).</p>
    ${table(['المفهوم', 'معناه هنا'], [
      ['الطرف / نقطة الاتصال', 'كل محادثة مفتوحة في الحارس نقطة iroh. ومعرّفها <b>Endpoint ID</b> هو النصف العام لمفتاح نقل من 32 بايت، ويظهر للمستخدم عنوان اتصال من 64 رمزًا.'],
      ['تأسيس الاتصال', 'يبحث A عن معرّف B، ويصله أولًا عبر المُرحّل الرئيسي لـ B، ثم يحاول الطرفان فتح مسار مباشر (ثقب NAT).'],
      ['الاتصال المباشر', 'حزم UDP تنتقل بين عنواني IP للجهازين؛ لا خادم في الطريق. ويعرض التطبيق «مباشر».'],
      ['مُرحّل n0', 'خوادم تمرير تشغّلها شركة number 0 (مطوّرة iroh)، يختارها وضع المُرحّلات الافتراضي. تمرّر حزمًا مشفرة موجهة بالمعرّف.'],
      ['لماذا المُرحّل', 'الموجّهات (NAT) وجدران الحماية قد تمنع الاتصال الوارد. وإن لم يوجد مسار مباشر تستمر الحركة عبر المُرحّل. ويعرض التطبيق «عبر مُرحّل».'],
      ['خدمة العناوين', 'إعداد N0 ينشر أيضًا عنوان المُرحّل الرئيسي لكل نقطة في خدمة DNS الخاصة بـ n0 (pkarr) ويبحث فيها عن الطرف؛ وافتراضيًا لا يُنشر إلا عنوان المُرحّل.'],
    ])}
    <h3>هل يستطيع المُرحّل قراءة الرسائل؟</h3>
    ${table(['الطبقة', 'الحماية', 'من يملك المفتاح'], [
      ['QUIC / TLS (من iroh)', 'الاتصال مشفر من طرف إلى طرف بين المعرّفين؛ والمُرحّل «لا يستطيع قراءة أي حركة» (README مكتبة iroh)', 'مفتاحا النقل للجهازين'],
      ['إطار الحارس (في الداخل)', 'AES-256-GCM لكل رسالة + توقيع RSA-PSS؛ ومفتاح الجلسة مغلّف بـ RSA-OAEP', 'مفتاحا RSA للمستخدمين'],
    ])}
    <p class="note"><b>ما يبقى مرئيًا (تحليل من نموذج التمرير):</b> عناوين IP للجهازين، ومعرّفاهما، وأوقات الحزم وأحجامها، ومتى تحدث الجلسات؛ وخدمة DNS الخاصة بـ n0 ترى السجل المنشور وطلبات البحث. والحارس لا يعتمد على تشفير iroh وحده.</p>
    <h3>التصميم الموثق والتنفيذ والمرصود</h3>
    ${table(['', 'العبارة', 'المصدر'], [
      ['الموثق', '«اتصال مباشر بين الجهازين … بلا خادم وسيط» — والتوثيق لا يذكر iroh ولا المُرحّلات أبدًا', 'FR-26، الأشكال 1-1 و2-6 و3-3 و3-5'],
      ['المنفذ', 'المسار المباشر أولًا؛ ومُرحّل n0 احتياطيًا؛ وDNS/pkarr من n0 للبحث عن العناوين؛ ولا إعادة اتصال آلية', 'net.rs، api/chat.rs، presets.rs في iroh'],
      ['المرصود في هذه المراجعة', 'نقطتان محليتان (بلا مُرحّل) تبادلتا 100 إطار وأُغلقتا بنظافة؛ والتُقطت لافتة «تعذّر الوصول للطرف» على Windows. أما جلسة حقيقية بين جهازين عبر المُرحّل أو بثقب NAT فلم <b>تُرصد</b> (اختبار الجهازين محجوب)', 'T-CORE_cargo_test.log (net::tests)، windows/tour/60، TEST_SCENARIOS.xlsx TS-CM-04'],
    ])}
    ${src(SRC_IROH)}`,
  scene: (el) => {
    const sc = irohScene(el);
    if (!sc) return null;
    sc.apply({
      on: ['A-NA', 'direct', 'NB-B'], show: ['NA-R', 'R-NB', 'A-D', 'B-D'],
      packets: [{ route: ['A-NA', 'direct', 'NB-B'], t: 'إطار AES-GCM داخل QUIC' }],
      status: { t: 'نظرة عامة: المسار المباشر (أخضر) · مسار المُرحّل (ذهبي) · خدمة العناوين (بنفسجي)', c: '' },
    });
    sc.readout('<b>حزمة بطبقتين</b><br>النواة الذهبية = إطار الحارس (AES-256-GCM + RSA-PSS). والغلاف السماوي = QUIC/TLS من iroh. في الشريحة التالية: الأوضاع الثلاثة خطوة بخطوة.');
    return sc;
  },
};

// ---------------------------------------------------------------- الأوضاع
const idA = hex(randomBytes(32));
const idB = hex(randomBytes(32));
const sh = (id) => id.slice(0, 6) + '…' + id.slice(-4);
const RELAY_PATH = ['A-NA', 'NA-R', 'R-NB', 'NB-B'];
const DIRECT_PATH = ['A-NA', 'direct', 'NB-B'];
const BACK = (route) => ({ route: [...route].reverse(), rev: route.map(() => true) });
const ST = {
  off: { t: 'غير متصل', c: '' },
  online: { t: 'متصل بالإنترنت · المُرحّل الرئيسي جاهز', c: '' },
  relaying: { t: 'جارٍ الاتصال عبر المُرحّل…', c: 'key' },
  direct: { t: 'مباشر', c: 'ok' },
  relay: { t: 'عبر مُرحّل', c: 'key' },
};
const PLANS = {
  direct: {
    start: { status: ST.off, sub: { A: `Endpoint ID ${sh(idA)}`, B: `Endpoint ID ${sh(idB)}` }, detail: kv([['Endpoint ID للجهاز A (مثال)', idA], ['مفتاح النقل', '32 بايت عشوائية، محفوظة مغلّفة بمفتاح RSA الخاص بـ A (الإعداد transport_key.<fp>)'], ['الإعداد', 'presets::N0'], ['ALPN', 'alharis/chat/1']]) },
    home: { on: ['A-NA', 'NA-R', 'R-NB', 'NB-B', 'A-D', 'B-D'], packets: [{ route: ['A-NA', 'A-D'], t: 'نشر المُرحّل الرئيسي' }, { route: ['NB-B', 'B-D'], rev: [true, false], t: 'نشر المُرحّل الرئيسي' }], status: ST.online, detail: kv([['المنشور', 'سجل موقّع: عنوان المُرحّل الرئيسي (المُرحّل فقط افتراضيًا)'], ['الخدمة', 'DNS / pkarr من n0']]) },
    exchange: { show: [], status: ST.off, sub: { A: `جهة الاتصال B = ${sh(idB)}` }, detail: kv([['يُحفظ في', 'contact.endpoint_id'], ['يُتحقق منه بأنه', '64 رمزًا ست عشريًا']]) },
    dial: { on: ['A-NA', 'A-D', ...RELAY_PATH], packets: [{ route: ['A-NA', 'A-D'], t: `البحث عن ${sh(idB)}` }, { route: RELAY_PATH, t: 'مصافحة QUIC' }], status: ST.relaying, detail: kv([['المهلة', '20 ثانية (CONNECT_TIMEOUT)'], ['الموثَّق', 'معرّف B (TLS)']]) },
    punch: { on: DIRECT_PATH, show: ['NA-R', 'R-NB'], packets: [{ route: DIRECT_PATH, t: 'ثقب NAT بـ UDP' }, { ...BACK(DIRECT_PATH), t: 'ثقب NAT بـ UDP' }], status: ST.direct, detail: kv([['فحص المسار', 'كل ثانيتين (PATH_POLL)'], ['يصبح مباشرًا عندما', 'يكون المسار المختار مسار IP'], ['المُرحّل', 'لم يعد جزءًا من الاتصال']]) },
    handshake: { on: DIRECT_PATH, packets: [{ route: DIRECT_PATH, t: 'hello' }, { ...BACK(DIRECT_PATH), t: 'ack', hold: 0.5 }], status: ST.direct, sub: { B: 'جهة اتصال معروفة ✓ · PSS ✓' }, detail: kv([['B يقبل', 'البصمة الموجودة في جهات اتصاله فقط'], ['يُسجل', 'CHAT_SESSION نجاح']]) },
    messages: { on: DIRECT_PATH, packets: [{ route: DIRECT_PATH, t: 'رسالة' }, { ...BACK(DIRECT_PATH), t: 'رسالة' }], status: ST.direct },
  },
  relay: {
    start: { on: ['A-NA', 'NA-R', 'R-NB', 'NB-B'], status: ST.online, sub: { A: `جهة الاتصال B = ${sh(idB)}` } },
    dial: { on: RELAY_PATH, packets: [{ route: RELAY_PATH, t: 'مصافحة QUIC' }], status: ST.relaying },
    fail: { on: RELAY_PATH, fail: ['direct'], packets: [{ route: DIRECT_PATH, t: 'محاولة UDP (محجوبة)' }], status: { t: 'فشل ثقب NAT', c: 'bad' }, sub: { NA: 'NAT صارم / جدار حماية', NB: 'NAT صارم / جدار حماية' } },
    forward: { on: RELAY_PATH, fail: ['direct'], packets: [{ route: RELAY_PATH, t: 'رسالة' }, { ...BACK(RELAY_PATH), t: 'رسالة' }], status: ST.relay, sub: { R: 'يمرّر حسب Endpoint ID · لا يستطيع الفك' }, detail: kv([['المُرحّل يمرّر', 'حزم QUIC مشفرة'], ['في الداخل', 'إطار الحارس AES-256-GCM + RSA-PSS']]) },
    metadata: { on: RELAY_PATH, show: ['A-D', 'B-D'], packets: [{ route: RELAY_PATH, t: 'رسالة' }], status: ST.relay, sub: { R: 'يرى: IP · المعرّفات · الأحجام · الأوقات', D: 'يرى: السجلات المنشورة · طلبات البحث' }, detail: kv([['المحتوى', 'غير مقروء'], ['البيانات الوصفية', 'عناوين IP، والمعرّفات، وأحجام الحزم وأوقاتها، وأوقات الجلسات']]) },
    label: { on: RELAY_PATH, show: ['direct'], packets: [{ route: RELAY_PATH, t: 'رسالة' }], status: ST.relay, detail: kv([['نص الواجهة', 'عبر مُرحّل'], ['التبديل', 'إلى «مباشر» إذا ظهر مسار مباشر (حدث PathChanged)']]) },
  },
  failure: {
    address: { status: { t: 'لم يُحفظ عنوان اتصال لهذه الجهة', c: 'bad' }, dim: ['R', 'D'], detail: kv([['لا عنوان', 'لم يُحفظ عنوان اتصال لهذه الجهة'], ['عنوان غير صالح', 'عنوان الاتصال غير صالح']]) },
    'relay-down': { fail: ['NA-R', 'R-NB'], show: ['direct', 'A-NA', 'NB-B'], dim: ['R'], status: { t: 'المُرحّل غير متاح: انتظار ≤ 10 ثوانٍ ثم المحاولة', c: 'key' }, detail: kv([['wait_online', '10 ثوانٍ، والنتيجة ليست قاتلة'], ['ما زال ممكنًا', 'المسار المباشر إذا كان B متاحًا مباشرة']]) },
    timeout: { fail: ['direct', 'R-NB'], on: ['A-NA', 'NA-R'], dim: ['B', 'NB'], packets: [{ route: ['A-NA', 'NA-R'], t: 'لا رد' }], status: { t: 'تعذّر الوصول للطرف (بعد 20 ثانية)', c: 'bad' }, detail: kv([['يُسجل', 'CHAT_SESSION فشل'], ['الاقتراح المعروض', 'يجب أن يفتح الطرف الآخر المحادثة أيضًا، أو أرسل ظرفًا عبر أي تطبيق (UC-09 2a)'], ['الدليل', 'windows/tour/60-chat-unreachable.png']]) },
    identity: { on: DIRECT_PATH, packets: [{ route: DIRECT_PATH, t: 'hello (مفتاح مجهول)' }], status: { t: 'مرفوض · CHAT_REJECT', c: 'bad' }, sub: { B: 'بصمة مجهولة ← إغلاق' }, detail: kv([['الرسالة', 'رُفض اتصال من طرف غير موجود في جهات الاتصال'], ['ما يُعرض للمستخدم', 'لا شيء من الطرف المرفوض']]) },
    drop: { fail: ['direct'], show: ['A-NA', 'NB-B'], status: { t: 'غير متصل · انقطع الاتصال', c: 'bad' }, detail: kv([['عند الإغلاق', 'يُزال الاتصال ويصل حدث Closed'], ['الإرسال الآن', 'الاتصال مغلق'], ['السجل', 'يبقى مشفرًا في chat_message']]) },
    reconnect: { on: DIRECT_PATH, packets: [{ route: DIRECT_PATH, t: 'hello جديدة · K جديد' }, { ...BACK(DIRECT_PATH), t: 'ack', hold: 0.5 }], status: { t: 'ضُغط «إعادة الاتصال» ← جلسة جديدة', c: 'ok' }, detail: kv([['إعادة الاتصال الآلية', 'لا توجد'], ['طابور الرسائل', 'لا يوجد'], ['مفتاح جلسة جديد', 'نعم، 32 بايت عشوائية']]) },
  },
};
const MODES = { direct: 'iroh-direct', relay: 'iroh-relay', failure: 'iroh-failure' };
const MODE_AR = { direct: '1 · الاتصال المباشر بين الطرفين', relay: '2 · الاتصال بمساعدة المُرحّل', failure: '3 · الفشل وإعادة الاتصال' };
S['iroh-modes'] = {
  html: () => `<p class="lead">اختر وضعًا بالأزرار في المشهد، ثم امشِ في خطواته. كل خطوة تتبع مسارات الكود في <code>net.rs</code> و<code>api/chat.rs</code>.</p>
    <p data-mode class="mode-name"></p>${stepList()}
    ${table(['الحد المنفذ', 'القيمة'], [['مهلة الاتصال', '20 ثانية ← «تعذّر الوصول للطرف»'], ['انتظار المُرحّل قبل الاتصال', '≤ 10 ثوانٍ، وليس قاتلًا'], ['إعادة فحص المسار', 'كل ثانيتين'], ['حجم الإطار', '≤ 1 ميبي بايت، بطول u32 في البداية'], ['الأطراف المقبولة', 'جهات الاتصال فقط (بالبصمة في hello)'], ['إعادة الاتصال', 'يدوية: زر «إعادة الاتصال»']])}
    <div class="gallery single"><figure data-full="../evidence/windows/tour/60-chat-unreachable.png"><img src="../evidence/windows/tour/60-chat-unreachable.png" alt="لافتة تعذّر الوصول للطرف" loading="lazy"><figcaption><b>معالجة الفشل المرصودة (Windows)</b><span>windows/tour/60-chat-unreachable.png · جولة الواجهة</span></figcaption></figure></div>
    ${src(SRC_IROH)}`,
  scene: (el) => {
    const sc = irohScene(el);
    if (!sc) return null;
    let mode = 'direct';
    const setName = () => {
      const m = document.querySelector('#panel [data-mode]');
      if (m) m.innerHTML = `الوضع: <b>${MODE_AR[mode]}</b>`;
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
    { label: '1 · مباشر', run: (h) => h?.mode('direct') },
    { label: '2 · عبر المُرحّل', run: (h) => h?.mode('relay') },
    { label: '3 · الفشل وإعادة الاتصال', run: (h) => h?.mode('failure') },
  ],
};

export default S;
