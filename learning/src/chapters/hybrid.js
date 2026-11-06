import { head, sec, src, note, table, eq, tx, lab, chamber, procon, steps, code, $, busy } from '../lib/ui.js';
import { generateIdentity, gcmSeal } from '../lib/alharis.js';
import { keyGraphScene } from '../scenes/keygraph.js';

export default {
  id: 'hybrid',
  title: 'التشفير الهجين وإدارة المفاتيح',
  en: 'Hybrid & keys',
  group: 'crypto',
  keywords: 'hybrid kem dem key management zeroize session key pkcs8 pbes2 fingerprint trust',
  html: () => `
  ${head('التشفير · الفصل 10', 'التشفير الهجين وإدارة المفاتيح', 'Hybrid Encryption & Key Management', 'أقوى خوارزمية لا تنفع إن تسرّب المفتاح. هذا الفصل يجمع الخوارزميات الخمس في منظومة واحدة: من يولّد أي مفتاح، وأين يعيش، ومتى يُمحى، وكيف تُبنى الثقة بلا سلطة شهادات.', src('doc', 'Fig. 2-1, §2.1.1, FR-01..06, FR-32'))}

  ${sec('def', 'لماذا «هجين»؟', 1, `
    <p><b>التشفير الهجين</b> يجمع مزايا النوعين: التشفير غير المتماثل يحل مشكلة <b>توزيع المفتاح</b>، والمتماثل يحل مشكلة <b>السرعة والحجم</b>. يُسمى أيضًا نمط KEM/DEM: آلية تغليف مفتاح <span class="en">Key Encapsulation</span> + آلية تغليف بيانات <span class="en">Data Encapsulation</span>.</p>
    ${steps([
      'ولّد مفتاح جلسة عشوائيًا ' + tx('K \\leftarrow \\{0,1\\}^{256}') + ' من OsRng.',
      'شفّر المحتوى: ' + tx('(N, C\\|T) = \\text{AES-256-GCM}_K(\\text{AAD}, P)') + '.',
      'غلّف المفتاح لكل مستلم: ' + tx('W_i = \\text{RSA-OAEP}(PK_i, K)') + '.',
      'وقّع الكل: ' + tx('S = \\text{RSA-PSS}(SK_{sender}, \\ldots)') + '.',
      'امحُ ' + tx('K') + ' من الذاكرة (Zeroizing).',
    ])}
    <p>النتيجة: رسالة بحجم 1 MB لعشرة مستلمين تكلف تشفير AES واحدًا للمحتوى، وعشرة تغليفات RSA لـ 32 بايت فقط. وبدون الهجين، تشفير 1 MB بـ RSA-2048 مباشرة يحتاج أكثر من 5,500 عملية RSA لكل مستلم.</p>
    ${lab('hy-lab', 'قِس الفرق بنفسك', `
      <div class="row"><label class="field">حجم المحتوى <select id="hy-size"><option value="65536">64 KB</option><option value="1048576" selected>1 MB</option><option value="10485760">10 MB</option></select></label><button class="btn" id="hy-run">قِس</button></div>
      <div id="hy-out" class="out">يُقاس AES-GCM للمحتوى كله، وRSA-OAEP لعدد من الكتل ثم يُستقرأ.</div>`)}`)}

  ${sec('roles', 'أدوار المفاتيح: الخريطة المجسّمة', 1, `
    ${chamber('kg-scene', 'خريطة المفاتيح ودورة حياتها', {
      controls: '<button data-act="lock" aria-pressed="false">قفل الجلسة</button>',
      simplification: 'خريطة مفاهيمية مبنية على Fig. 2-1 والكود؛ المواقع للتوضيح',
    })}
    ${table(['المفتاح', 'يُولَّد', 'يُخزّن', 'يُمحى', 'المصدر'], [
      ['زوج RSA', 'مرة عند إنشاء الهوية، OsRng', 'العام صريحًا، والخاص PKCS#8 مشفّر في <code>key_pair</code>', 'عند حذف المفتاح', src('code', 'keys.rs, store.rs')],
      ['مفتاح حماية المفتاح الخاص', 'PBKDF2 عند كل فتح', 'لا يُخزّن', 'فور فك PKCS#8', src('code', 'pkcs8 PBES2')],
      ['المفتاح الخاص المفتوح', 'من فك PKCS#8', 'ذاكرة Rust فقط (UnlockedKey)', 'القفل اليدوي، أو الخمول (5 دقائق افتراضيًا)، أو الإغلاق، أو الخلفية الطويلة', src('code', 'app_session.dart, PLAN 10.1')],
      ['مفتاح جلسة الظرف/الحاوية', 'OsRng لكل عملية', 'مغلّفًا بـ OAEP داخل الملف فقط', 'بعد العملية (Zeroizing)', src('code', 'envelope.rs, sealed.rs')],
      ['مفتاح كلمة مرور الحاوية', 'PBKDF2 مع salt جديد', 'لا يُخزّن؛ salt والتكرارات في الترويسة', 'بعد العملية', src('code', 'sealed.rs')],
      ['مفتاح جلسة المحادثة', 'المبادر، OsRng', 'الذاكرة طوال الجلسة', 'عند إغلاقها أو القفل', src('code', 'chat.rs')],
      ['مفتاح تخزين المحادثة', 'مرة لكل مفتاح خاص', 'مغلّفًا لمفتاحي العام في <code>setting</code>', 'لا يُفك إلا بالمفتاح الخاص', src('code', 'chat.rs: storage_key')],
    ])}`)}

  ${sec('pkcs8', 'حماية المفتاح الخاص: PKCS#8 وPBES2', 2, `
    <p>المتطلب FR-02 يمنع تخزين المفتاح الخاص صريحًا. يستخدم الحارس الصيغة القياسية <code>-----BEGIN ENCRYPTED PRIVATE KEY-----</code> (PKCS#8 EncryptedPrivateKeyInfo) بمخطط PBES2 من PKCS#5 v2.1:</p>
    ${eq('\\text{EncPriv} = \\text{AES-256-CBC}_{\\,\\text{PBKDF2}(pw,\\; salt_{16},\\; 100000)}\\big(IV_{16},\\; \\text{DER}(SK)\\big)', [['salt_{16}, IV_{16}', 'عشوائيان، مخزّنان داخل البنية ASN.1 نفسها'], ['\\text{DER}(SK)', 'المفتاح الخاص بترميز PKCS#8 الثنائي']])}
    ${code(`let params = pkcs8::pkcs5::pbes2::Parameters::pbkdf2_sha256_aes256cbc(PBKDF2_ITERATIONS, &salt, &iv)?;
let encrypted = info.encrypt_with_params(params, password)?;
encrypted.to_pem("ENCRYPTED PRIVATE KEY", LineEnding::LF)`, 'haris_core/src/keys.rs: private_to_encrypted_pem')}
    ${note('defense', 'سؤال: لماذا CBC هنا وأنتم تقولون GCM في كل مكان؟', '<p>لأن PBES2 في PKCS#5 يعرّف مخططات التشفير القياسية لـ PKCS#8، وAES-256-CBC هو الشائع المدعوم في كل الأدوات (OpenSSL وغيرها)، فيبقى المفتاح المصدَّر قابلًا للقراءة بأدوات معيارية. والسلامة هنا تأتي من بنية ASN.1 للمفتاح المفكوك: كلمة مرور خاطئة تعطي بايتات لا تُحلل كمفتاح RSA صالح، فيُرفض بـ «كلمة المرور خاطئة». CBC هنا ليس تشفيرًا لمحتوى يصل لمهاجم عبر شبكة، فلا ينطبق هجوم Padding Oracle عمليًا. ' + src('extra') + '</p>')}`)}

  ${sec('trust', 'الثقة بلا سلطة شهادات: البصمة', 2, `
    <p>لا يوجد في الحارس خادم ولا PKI ${src('doc', '§1.4.2')}. الثقة تُبنى يدويًا: تستورد المفتاح العام لصديقك (نص PEM أو QR)، وتقارن البصمة مع ما يقرؤه لك عبر قناة موثوقة (لقاء، مكالمة صوتية)، ثم تضغط «طابقت البصمة» فيصبح <code>contact.verified = 1</code> ${src('code', 'mark_verified')}.</p>
    ${table(['الحالة', 'ما يحدث في الحارس'], [
      ['مرسل غير موجود في جهات الاتصال', 'تظهر بصمته ويُرفض الفك بـ «مرسل غير معروف» (حماية من مرسل مجهول)'],
      ['جهة اتصال غير موثّقة', 'الفك يعمل، لكن الرسالة تظهر بشارة «غير موثّق»؛ وقبل بدء محادثة تُعرض البصمة ويُطلب اختيار صريح (FR-26، PLAN 10.8)'],
      ['استيراد مفتاح بصمته موجودة', 'تنبيه «هذا المفتاح موجود باسم X» مع تأكيد إعادة التسمية (UC-02 4b)'],
      ['مفتاح أقل من 2048 بت', 'يُرفض عند الاستيراد'],
    ])}
    ${note('warn', 'الحد المتبقي (من نموذج التهديد)', '<p>«الأمان يعتمد على سلامة القناة التي تُتبادل عبرها البصمة نفسها» ' + src('doc', 'Table 3-21') + '. إن خدعك مهاجم في المكالمة نفسها فلن تكشفه أي خوارزمية. هذا حد كل أنظمة «الثقة عند أول استخدام» ومنها Signal (أرقام الأمان).</p>')}`)}

  ${sec('memory', 'محو الأسرار من الذاكرة', 3, `
    <ul>
      <li><b>Zeroizing:</b> كل مفتاح متماثل ومشتق في Rust مغلّف بـ <code>Zeroizing&lt;[u8; 32]&gt;</code> فيُكتب فوقه أصفارًا عند خروجه من النطاق ${src('code', 'crypto.rs, sealed.rs, chat.rs')}.</li>
      <li><b>النوع المعتم:</b> <code>#[frb(opaque)] UnlockedKey</code> يجعل Dart يحمل مقبضًا فقط، و<code>dispose()</code> عند القفل يحرر الكائن في Rust ${src('code', 'api/session.rs')}.</li>
      <li><b>القفل التلقائي:</b> مؤقت خمول قابل للضبط (1/5/15/30 دقيقة)، والقفل عند الإغلاق، وعلى Android عند العودة من خلفية طويلة لأن المؤقت قد لا يعمل فيها ${src('code', 'PLAN 7.2, 10.1')}.</li>
    </ul>
    ${note('warn', 'حدود يجب أن تعترف بها', '<p>(1) كلمة المرور تمر عبر حقل نص Flutter كـ <code>String</code> في Dart، وDart لا يتيح محوها بضمان لأن جامع القمامة يدير الذاكرة. (2) <code>RsaPrivateKey</code> في مكتبة rsa يمحو أجزاءه عند التحرير، لكن نظام التشغيل قد ينقل صفحات الذاكرة إلى ملف التبديل. (3) الجهاز المخترق بأداة تسجيل مفاتيح خارج النطاق ' + src('doc', '§3.15.1') + ' ' + src('extra') + '.</p>')}`)}

  ${sec('cmp', 'المميزات والعيوب', 2, `
    ${procon(['كل محتوى مشفّر بمفتاح جديد: لا يتراكم خطر nonce، واختراق مفتاح واحد لا يكشف غيره', 'الملف يحمل كل ما يلزم لفتحه (بصمة المستلم والغلاف) فيُنقل عبر أي قناة', 'مستلمون متعددون بغلاف لكل منهم دون تكرار المحتوى'], ['لا سرية أمامية <span class="en">forward secrecy</span>: إن سُرق المفتاح الخاص لاحقًا مع كلمة مروره، تُفك كل الأظرف القديمة الموجهة له. Signal يحل ذلك بمفاتيح مؤقتة (Double Ratchet)', 'لا إبطال للمفاتيح المسروقة إلا بإبلاغ جهات الاتصال يدويًا', 'الزوج نفسه للتغليف والتوقيع'])}`)}
  `,
  mount(root) {
    const scene = keyGraphScene(root.querySelector('#kg-scene'));
    root.querySelector('#kg-scene .ctrl').addEventListener('click', (e) => {
      if (e.target.dataset?.act !== 'lock') return;
      const v = e.target.getAttribute('aria-pressed') !== 'true';
      e.target.setAttribute('aria-pressed', String(v));
      e.target.textContent = v ? 'فتح الجلسة' : 'قفل الجلسة';
      scene?.lock(v);
    });
    $(root, '#hy-run').addEventListener('click', (e) =>
      busy(e.target, async () => {
        const size = Number($(root, '#hy-size').value);
        const id = await generateIdentity(2048);
        const data = new Uint8Array(size);
        for (let i = 0; i < size; i += 65536) crypto.getRandomValues(data.subarray(i, i + 65536));
        const key = crypto.getRandomValues(new Uint8Array(32));
        let t0 = performance.now();
        await gcmSeal(key, crypto.getRandomValues(new Uint8Array(12)), new Uint8Array(0), data);
        const tAes = performance.now() - t0;
        t0 = performance.now();
        const sample = 20;
        for (let i = 0; i < sample; i++) await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, id.oaepPub, data.subarray(i * 190, i * 190 + 190));
        const perBlock = (performance.now() - t0) / sample;
        const blocks = Math.ceil(size / 190);
        t0 = performance.now();
        const pk = await crypto.subtle.exportKey('pkcs8', id.pssPriv);
        const dk = await crypto.subtle.importKey('pkcs8', pk, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt']);
        const w = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, id.oaepPub, key);
        const t1 = performance.now();
        await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, dk, w);
        const tDec = performance.now() - t1;
        $(root, '#hy-out').innerHTML = `<div class="stats">
          <div class="stat">${tAes.toFixed(1)} ms<small>AES-256-GCM للمحتوى كله (${(size / 1048576).toFixed(2)} MB)</small></div>
          <div class="stat">${(perBlock * blocks).toFixed(0)} ms<small>RSA-OAEP مباشرة: ${blocks.toLocaleString('en-US')} كتلة × ${perBlock.toFixed(2)} ms (تشفير فقط)</small></div>
          <div class="stat">${(perBlock + tAes).toFixed(1)} ms<small>الهجين: تغليف 32 بايت + AES</small></div>
          <div class="stat">${tDec.toFixed(1)} ms<small>فك تغليف واحد بالمفتاح الخاص (أبطأ عمليات RSA)</small></div></div>
          <p style="font-size:14px;margin:4px 0 0">والحجم: RSA المباشر يحوّل كل 190 بايت إلى 256 (+35%)، بينما الهجين يضيف 256 بايت ثابتة لكل مستلم و16 للوسم و12 لـ nonce.</p>`;
      }),
    );
    return () => scene?.dispose();
  },
};
