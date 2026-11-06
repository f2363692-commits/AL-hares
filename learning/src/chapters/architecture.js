import { head, sec, src, note, table, chamber, procon, steps } from '../lib/ui.js';
import { pipelineScene } from '../scenes/pipeline.js';
import { COLORS } from '../lib/stage.js';

const JOURNEYS = {
  msg: {
    title: 'رسالة ALHARIS1.',
    columns: [
      { x: -8, title: 'جهاز المرسل', stages: [
        { id: 'a1', t: 'الواجهة: نص + مستلمون', c: COLORS.plain, info: 'features/messaging: ثلاث خطوات (NFR-08). Dart لا يرى المفتاح الخاص.' },
        { id: 'a2', t: 'messaging_service.dart', c: COLORS.steel },
        { id: 'a3', t: 'الجسر encrypt_message', c: COLORS.key, info: 'api/messaging.rs: يجلب المفاتيح العامة من جهات الاتصال، ويستدعي النواة، ويسجّل MSG_ENCRYPT.' },
        { id: 'a4', t: 'envelope::seal', c: COLORS.cipher, info: 'مفتاح جلسة ← OAEP لكل مستلم ← GCM بالترويسة AAD ← PSS.' },
        { id: 'a5', t: 'audit_log: MSG_ENCRYPT success', c: COLORS.aad, info: 'الوقت والنوع والحالة فقط (FR-30). لا نص ولا مفاتيح.' },
      ] },
      { x: 0, title: 'أي قناة خارجية', stages: [
        { id: 'b1', t: '"ALHARIS1." + Base64', c: COLORS.nonce, w: 5, info: 'واتساب، بريد، حافظة، USB. القناة لا تعرف شيئًا عن الحارس ولا تحتاج الثقة بها.' },
      ] },
      { x: 8, title: 'جهاز المستلم', stages: [
        { id: 'c1', t: 'لصق الظرف', c: COLORS.plain },
        { id: 'c2', t: 'peek_sender ← جهات الاتصال', c: COLORS.steel, info: 'غير موجود ← «مرسل غير معروف».' },
        { id: 'c3', t: 'التوقيع PSS', c: COLORS.sig },
        { id: 'c4', t: 'بصمتي ← unwrap OAEP', c: COLORS.nonce },
        { id: 'c5', t: 'GCM ← النص + شارة التحقق', c: COLORS.tag, info: 'sender_verified من جهة الاتصال. أي فشل ← سبب عربي واضح ولا محتوى (FR-11, NFR-03).' },
      ] },
    ],
    links: [['a1', 'a2'], ['a2', 'a3'], ['a3', 'a4'], ['a4', 'a5'], ['a4', 'b1', COLORS.nonce], ['b1', 'c1', COLORS.nonce], ['c1', 'c2'], ['c2', 'c3'], ['c3', 'c4'], ['c4', 'c5']],
  },
  stego: {
    title: 'إخفاء ثم استخراج',
    columns: [
      { x: -8, title: 'المُخفي', stages: [
        { id: 'a1', t: 'نص / ملف / مجلد (+ضغط)', c: COLORS.plain },
        { id: 'a2', t: 'Payload ← Frame::seal (ALH1)', c: COLORS.cipher, info: 'التشفير إلزامي في بنية النوع (FR-13).' },
        { id: 'a3', t: 'فحص السعة (FR-18)', c: COLORS.steel },
        { id: 'a4', t: 'LSB / ZW / Polyglot', c: COLORS.nonce },
        { id: 'a5', t: 'المقاييس MSE PSNR SSIM BER', c: COLORS.aad },
      ] },
      { x: 0, title: 'القناة (كمستند!)', stages: [{ id: 'b1', t: 'صورة / صوت / فيديو / نص', c: COLORS.key, w: 5, info: 'الضغط يمحو LSB؛ أرسل كمستند.' }] },
      { x: 8, title: 'المستخرِج', stages: [
        { id: 'c1', t: 'detect (FR-19)', c: COLORS.steel },
        { id: 'c2', t: 'read_frame: len ثم الكتلة', c: COLORS.nonce },
        { id: 'c3', t: 'PBKDF2 أو OAEP', c: COLORS.salt },
        { id: 'c4', t: 'GCM ← Payload', c: COLORS.tag, info: 'فشل ← «وقد تكون القناة أعادت ضغط الملف».' },
      ] },
    ],
    links: [['a1', 'a2'], ['a2', 'a3'], ['a3', 'a4'], ['a4', 'a5'], ['a4', 'b1', COLORS.key], ['b1', 'c1', COLORS.key], ['c1', 'c2'], ['c2', 'c3'], ['c3', 'c4']],
  },
  container: {
    title: 'حاوية',
    columns: [
      { x: -8, title: 'الإنشاء', stages: [
        { id: 'a1', t: 'ملفات / مجلد ≤ 5 GiB', c: COLORS.plain },
        { id: 'a2', t: 'tar ← gzip (تدفق)', c: COLORS.steel },
        { id: 'a3', t: 'StreamSealer: مقاطع GCM', c: COLORS.cipher },
        { id: 'a4', t: 'name.alh.tmp ← rename', c: COLORS.aad, info: 'NFR-10: الأصل لا يُلمس، ولا ملف ناقص.' },
      ] },
      { x: 0, title: 'التخزين / النقل', stages: [{ id: 'b1', t: '*.alh', c: COLORS.key, w: 3.4 }] },
      { x: 8, title: 'الفتح', stages: [
        { id: 'c1', t: 'المرور 1: كل الوسوم', c: COLORS.tag },
        { id: 'c2', t: 'المرور 1: كل المسارات', c: COLORS.salt, info: 'Anti Zip-Slip، الأنواع، الحجم.' },
        { id: 'c3', t: 'المرور 2: مجلد مؤقت', c: COLORS.steel },
        { id: 'c4', t: 'نقل إلى الهدف', c: COLORS.plain },
      ] },
    ],
    links: [['a1', 'a2'], ['a2', 'a3'], ['a3', 'a4'], ['a4', 'b1', COLORS.key], ['b1', 'c1', COLORS.key], ['c1', 'c2'], ['c2', 'c3'], ['c3', 'c4']],
  },
};

export default {
  id: 'architecture',
  title: 'المعمارية الأمنية والتهديدات',
  en: 'Security architecture',
  group: 'files',
  keywords: 'threat model تهديد افتراضات حدود معمارية data flow audit log strengths weaknesses',
  html: () => `
  ${head('المنظومة · الفصل 20', 'المعمارية الأمنية المتكاملة', 'Data journeys, threat model, assumptions, limits', 'كيف تتعاون الخوارزميات في رحلة البيانات، وما الذي يحميه النظام فعلًا، وما الذي لا يدّعي حمايته. هذا الفصل هو خريطتك لأسئلة «ماذا لو…؟».', src('doc', '§3.10, §3.11, §3.15'))}

  ${sec('journey', 'رحلة البيانات', 1, `
    ${chamber('arch-scene', 'اختر مسارًا', {
      controls: '<button data-j="msg" aria-pressed="true">رسالة</button><button data-j="stego">إخفاء</button><button data-j="container">حاوية</button>',
      simplification: 'مراحل من الكود الفعلي؛ انقر أي لوح لتفاصيله',
    })}
    ${table(['الضمانة', 'الرسائل', 'الإخفاء', 'الحاويات', 'المحادثة'], [
      ['السرية', 'AES-GCM', 'AES-GCM', 'AES-GCM', 'AES-GCM'],
      ['السلامة', 'GCM + PSS', 'GCM', 'GCM لكل مقطع + STREAM', 'GCM + PSS'],
      ['مصادقة المصدر', 'PSS', '<b>لا توقيع</b>: كلمة المرور أو المستلم فقط', '<b>لا توقيع</b>', 'PSS + ack'],
      ['إخفاء الوجود', '—', 'LSB / ZW / Polyglot', '—', '—'],
      ['حماية الإعادة', '—', '—', '—', 'id + ts'],
      ['التوجيه لمستلم', 'OAEP (حتى 10)', 'OAEP أو كلمة مرور', 'OAEP أو كلمة مرور', 'OAEP في hello'],
    ])}
    ${note('defense', 'نقطة دقيقة: الإخفاء والحاويات بلا توقيع', '<p>الكتلة المختومة <code>sealed</code> لا تحمل توقيعًا. في وضع المستلم، أي شخص يملك مفتاحك العام يستطيع إنشاء حاوية لك، فلا تثبت الحاوية من أرسلها، بل فقط أنها لم تُعدَّل منذ خُتمت وأنها موجّهة لك. التوقيع موجود في الظرف والمحادثة فقط. هذا يتفق مع التوثيق الذي لم يطلب توقيع الحاويات، وحذف «container signing» صراحة من الواجهات ' + src('doc', '§3.13') + '. إن سُئلت: «الحاوية لحماية البيانات المخزنة، والظرف لإثبات المصدر؛ ويمكن إرسال ظرف موقّع يحوي بصمة الحاوية SHA-256».</p>')}`)}

  ${sec('threats', 'نموذج التهديد', 1, `
    <p>الجدول 3-21 من التوثيق، مع ربط كل إجراء بالكود ${src('doc', 'Table 3-21')}:</p>
    ${table(['التهديد', 'الإجراء', 'في الكود', 'الحد المتبقي'], [
      ['انتحال هوية جهة اتصال', 'مطابقة بصمة SHA-256 قبل الاستخدام (UC-02)', '<code>verified</code>، شارات التحقق، نافذة البصمة قبل المحادثة', 'يعتمد على سلامة قناة تبادل البصمة نفسها'],
      ['التلاعب بالظرف أو الحزمة', 'وسم GCM وتوقيع PSS، والرفض عند أي فشل', '<code>nfr03_*</code>: تعديل كل بايت ← رفض 100%', 'يكشف التعديل ولا يمنعه؛ الرسالة المعدلة تُرفض'],
      ['إعادة رسالة سابقة', 'معرّف فريد ووقت لكل رسالة', '<code>seen</code> وMAX_SKEW = 5 دقائق', 'يعتمد على دقة وقت جهاز المستقبل'],
      ['كشف محتوى الحاوية عند فقد الجهاز', 'AES-256-GCM، وPBKDF2 بوضع كلمة المرور', '<code>sealed.rs</code>', 'قوة كلمة المرور؛ ولا استرجاع لها'],
      ['كشف وجود الرسالة المخفية', 'تشفير قبل الإخفاء، وقياس PSNR وSSIM', '<code>Frame::seal</code>, <code>metrics.rs</code>', 'التحليل الإحصائي يكشف بعض طرق LSB [21]'],
      ['الفحص على الجهاز قبل التشفير', 'التشفير داخل التطبيق قبل القناة', '—', 'لا يمنع فحصًا داخل الجهاز نفسه'],
      ['كشف سجل العمليات', 'لا نص ولا مفاتيح، أنواع وبصمات فقط', '<code>audit_log</code>', 'نوع العملية مرئي لمن يفتح الجهاز'],
    ])}
    <h3>تهديدات إضافية يعالجها التنفيذ (لم يسردها الجدول)</h3>
    ${table(['التهديد', 'المعالجة', 'المصدر'], [
      ['Zip-Slip وروابط رمزية وقنبلة فك ضغط', 'مرور تحقق كامل قبل الكتابة، وحد 5 GiB، و256 MB لفك ضغط الإخفاء', src('code', 'container.rs, stego/mod.rs')],
      ['خفض عدد تكرارات PBKDF2 أو رفعه لحجب الخدمة', 'حدود [10k, 10M] والترويسة في AAD', src('code', 'sealed.rs')],
      ['حذف أو تبديل أو قطع مقاطع الحاوية', 'STREAM: رقم المقطع وعلامة الأخير في nonce', src('code', 'sealed.rs')],
      ['ملفات تحليلها يسبب تجاوز ذاكرة', 'قارئ آمن بحدود، وحد إطار 1 MB في المحادثة، وحد 200 MB للإخفاء', src('code', 'envelope.rs: Reader, net.rs')],
      ['مفتاح ضعيف مستورد', 'رفض RSA أقل من 2048', src('code', 'keys.rs')],
      ['ترك ملف ناقص عند انقطاع العملية', '.tmp ثم rename، ومجلد مؤقت يُحذف', src('code', 'NFR-10')],
      ['ترك المفتاح في الذاكرة', 'Zeroizing، UnlockedKey معتم، قفل بالخمول والإغلاق والخلفية', src('code', 'FR-32')],
    ])}`)}

  ${sec('assume', 'الافتراضات والقيود', 1, `
    ${steps([
      '<b>تبادل المفاتيح العامة ومطابقة البصمات عبر قناة موثوقة</b> أو لقاء مباشر، لعدم وجود سلطة شهادات ' + src('doc', '§3.15.1'),
      '<b>الجهاز غير مخترق</b> على مستوى النواة أو بأدوات تسجيل لوحة المفاتيح (خارج النطاق §1.4.2).',
      '<b>المستخدم يحفظ كلمة مروره</b>؛ لا استرجاع للمفتاح الخاص المنسي — قرار تصميم يتسق مع السيادة الكاملة على البيانات.',
    ])}
    ${table(['القيد التشغيلي', 'الأثر'], [
      ['منصات التواصل تعيد ضغط الصور والصوت', 'يُمحى LSB؛ أرسل الوسائط كمستندات'],
      ['بعض التطبيقات تحذف المحارف الخفية', 'إخفاء النص غير موثوق عليها'],
      ['المحادثة تتطلب الاتصال المتزامن', 'لا رسائل مؤجلة'],
      ['لا JPEG ولا MP3 ولا AVI مضغوط', 'الوسائط المتاحة محدودة'],
      ['مكتبة rsa: RUSTSEC-2023-0071', 'هجوم توقيت Marvin نظريًا على فك RSA؛ مخفف بأن الفك محلي'],
      ['لا سرية أمامية', 'سرقة المفتاح الخاص مع كلمة مروره تكشف الأظرف السابقة الموجهة له'],
    ])}`)}

  ${sec('audit', 'السجل: ما يُسجّل وما لا يُسجّل', 2, `
    <p>كل دالة في الجسر تسجّل بعد استدعاء النواة: <code>occurred_at · operation_type · status · file_sha256</code> ${src('code', 'store.rs: audit')}. الأنواع: <code>KEY_GENERATE, KEY_IMPORT, KEY_DELETE, KEY_PASSWORD_CHANGE, MSG_ENCRYPT, MSG_DECRYPT, STEGO_EMBED, STEGO_EXTRACT, CONTAINER_CREATE, CONTAINER_OPEN, CHAT_SESSION, CHAT_REJECT, UNLOCK</code>، والحالة <code>success | failure</code>. يُعرض بفلترة بالنوع والتاريخ ويُصدَّر CSV (FR-31).</p>
    <p><b>لماذا SHA-256 للملف فقط؟</b> يسمح بإثبات أن ملفًا محددًا عولج («هل هذه الحاوية هي التي أنشأتها يوم الأحد؟») دون تخزين أي محتوى منه.</p>`)}

  ${sec('sw', 'نقاط القوة والضعف بصراحة', 1, `
    ${procon([
      'معايير NIST/IETF فقط، عبر RustCrypto، بلا تشفير مكتوب يدويًا (NFR-01)',
      'نواة واحدة للمنصتين: توافق بالتصميم (NFR-09)',
      'مسارات رفض واضحة مرتبة، ورسائل عربية محددة لكل سبب (FR-11)',
      'التشفير الإلزامي في الإخفاء مفروض بنظام الأنواع، لا بالواجهة (FR-13)',
      'حاويات 5 GiB بذاكرة 11 MB، ومقاومة الحذف والتبديل (STREAM)',
      'دفاع متعدد الطبقات ضد Zip-Slip',
      'لا خادم ولا تسجيل ولا telemetry، والشبكة في المحادثة فقط',
      'أكثر من 150 اختبارًا في النواة، واختبار NFR آلي',
    ], [
      'لا سرية أمامية ولا إبطال مفاتيح',
      'زوج RSA واحد للتشفير والتوقيع',
      'الحاويات والإخفاء بلا توقيع مصدر',
      'LSB تسلسلي قابل للكشف إحصائيًا',
      'PBKDF2 ليس صعب الذاكرة، و100k أقل من توصية OWASP الحالية',
      'المحادثة تمر أحيانًا عبر مُرحّل n0 (بيانات وصفية)',
      'كلمة المرور تمر في Dart بلا محو مضمون',
      'مصفوفة التوافق اليدوية غير معبأة في المستودع، وقياسات 5 GiB على Windows فقط',
    ])}`)}
  `,
  mount(root) {
    const scene = pipelineScene(root.querySelector('#arch-scene'), { camera: [0, 1, 24] });
    const show = (k) => {
      scene?.build(JOURNEYS[k]);
      scene?.readout(`<b>${JOURNEYS[k].title}</b><br>انقر أي مرحلة.`);
    };
    root.querySelector('#arch-scene .ctrl').addEventListener('click', (e) => {
      const j = e.target.dataset?.j;
      if (!j) return;
      root.querySelectorAll('#arch-scene [data-j]').forEach((b) => b.setAttribute('aria-pressed', String(b === e.target)));
      show(j);
    });
    show('msg');
    return () => scene?.dispose();
  },
};
