import { head, sec, src, note, table, eq, tx, lab, chamber, procon, steps, code, $, busy } from '../lib/ui.js';
import { hex, equal } from '../lib/bytes.js';
import { generateIdentity } from '../lib/alharis.js';
import { rawKey, oaepEncode, oaepDecode, os2ip, i2osp, modPow } from '../lib/rsaraw.js';
import { oaepScene } from '../scenes/oaepscene.js';

export default {
  id: 'oaep',
  title: 'RSA-OAEP',
  en: 'Key wrap',
  group: 'crypto',
  keywords: 'oaep mgf1 key wrapping تغليف مفتاح الجلسة padding',
  html: () => `
  ${head('التشفير · الفصل 8', 'RSA-OAEP: تغليف مفتاح الجلسة', 'Optimal Asymmetric Encryption Padding — RFC 8017 §7.1', 'الحارس لا يشفّر رسالتك بـ RSA أبدًا. يشفّر بها شيئًا واحدًا فقط: مفتاح AES ذا 32 بايت، ملفوفًا في حشو عشوائي يجعل كل تغليف مختلفًا ويكشف أي تلاعب.', src('doc', '§2.1.1.4, Eq. 2.1.2, FR-08'))}

  ${sec('def', 'التعريف والمشكلة', 1, `
    <p><b>OAEP</b> مخطط حشو يحوّل RSA الخام الحتمي القابل للتشكيل إلى تشفير احتمالي آمن ضد هجمات النص المختار <span class="en">IND-CCA2</span> (في نموذج الأوراكل العشوائي). ابتكره Bellare وRogaway عام 1994، وهو ضمن PKCS #1 v2.2.</p>
    <p><b>المشكلة:</b> رأيت في الفصل السابق أن RSA الخام يعطي النتيجة نفسها لنفس المدخل، وأن ضرب نصين مشفّرين يضرب رسالتيهما. ومخطط الحشو القديم PKCS#1 v1.5 للتشفير مكسور عمليًا بهجوم Bleichenbacher (1998) الذي يستعمل رسائل الخطأ «أوراكل». OAEP يعالج الثلاثة.</p>
    ${eq('W = \\text{RSA-OAEP-Encrypt}(PK_R,\\; K_{AES})', [['PK_R', 'المفتاح العام للمستلم'], ['K_{AES}', 'مفتاح الجلسة 32 بايت'], ['W', 'الغلاف wrapped: 256 بايت لمفتاح 2048']], 'المعادلة (2.1.2) في التوثيق')}
    ${note('key', 'ما الذي يحميه OAEP وما الذي لا يحميه', `<p>يحمي <b>سرية المفتاح</b>: لا يفتح الغلاف إلا صاحب المفتاح الخاص. لكنه <b>لا يثبت هوية المرسل</b>، لأن المفتاح العام للمستلم متاح للجميع فأي شخص يستطيع تغليف مفتاح له ${src('doc', '§2.1.1.4')}. لهذا يقترن دائمًا في الحارس بتوقيع RSA-PSS.</p>`)}`)}

  ${sec('math', 'البنية: جولتا Feistel بدالة MGF1', 3, `
    <p>لمفتاح 2048 بت: ${tx('k = 256')} بايت، ودالة التجزئة SHA-256 فـ ${tx('h_{Len} = 32')}.</p>
    ${eq('\\begin{aligned} DB &= \\mathrm{lHash} \\,\\|\\, PS \\,\\|\\, \\texttt{01} \\,\\|\\, M & (k - h_{Len} - 1 = 223 \\text{ بايت}) \\\\ \\mathrm{maskedDB} &= DB \\oplus \\mathrm{MGF1}(\\mathrm{seed},\\, 223) \\\\ \\mathrm{maskedSeed} &= \\mathrm{seed} \\oplus \\mathrm{MGF1}(\\mathrm{maskedDB},\\, 32) \\\\ EM &= \\texttt{00} \\,\\|\\, \\mathrm{maskedSeed} \\,\\|\\, \\mathrm{maskedDB} & (256 \\text{ بايت}) \\\\ c &= EM^{\\,e} \\bmod n \\end{aligned}', [['\\mathrm{lHash}', 'SHA-256 للوسم label؛ في الحارس فارغ'], ['PS', 'أصفار حشو؛ طولها 223 − 32 − 1 − |M| = 158 لمفتاح 32 بايت'], ['\\mathrm{seed}', '32 بايت عشوائية جديدة لكل تغليف'], ['\\mathrm{MGF1}(x, \\ell)', 'H(x‖0) ‖ H(x‖1) ‖ … مقطوعًا إلى ℓ بايت']])}
    ${eq('|M| \\le k - 2h_{Len} - 2 = 256 - 64 - 2 = 190 \\text{ بايت}', [], 'السعة القصوى لمفتاح 2048')}
    <p><b>عند الفك</b> يعكس المستلم الخطوات بمفتاحه الخاص، ثم يتحقق: البايت الأول 00، وlHash مطابق، وبعد الأصفار يوجد 01. أي خلل ← رفض بلا تمييز بين أسبابه (حتى لا يتحول الخطأ إلى أوراكل). في الحارس يتحول كل ذلك إلى خطأ واحد <code>Integrity</code>، ويُرفض أيضًا أي مفتاح مستعاد طوله غير 32 ${src('code', 'keys.rs: oaep_unwrap')}.</p>`)}

  ${sec('scene', 'المشهد: كيف يُلف المفتاح', 2, `
    ${chamber('oaep-scene', 'OAEP على بايتات حقيقية من المختبر', {
      controls: '<button data-act="prev">المرحلة السابقة</button><button data-act="next">المرحلة التالية</button>',
      simplification: 'كل مكعب بايت حقيقي، ولونه يتبع قيمته؛ الأسهم تمثّل MGF1',
    })}`)}

  ${sec('lab', 'المختبر: تغليف حقيقي بمفتاح 2048 مع تشريحه', 2, `
    ${lab('oaep-lab', 'غلّف مفتاح AES، ثم افتح الغلاف بالرياضيات الخام', `
      <div class="row"><button class="btn" id="o-gen">ولّد مفتاح RSA-2048 ومفتاح جلسة</button><button class="btn ghost" id="o-again" disabled>غلّف المفتاح نفسه مرة أخرى</button></div>
      <div id="o-out" class="out">يولّد WebCrypto مفتاحًا حقيقيًا في متصفحك (قد يستغرق ثانية).</div>`)}
    <p>ما يحدث في المختبر: (1) WebCrypto يغلّف المفتاح بـ RSA-OAEP-SHA256 كما يفعل الحارس. (2) نفك الغلاف <b>يدويًا</b> بـ ${tx('c^d \\bmod n')} ونفكك EM لنرى seed وDB داخل غلاف حقيقي. (3) نبني ترميز OAEP بأنفسنا ونرفعه للأس ${tx('e')}، ثم نعطيه لـ WebCrypto ليفكه: إن قبله فترميزنا مطابق للمعيار بايتًا ببايت.</p>`)}

  ${sec('alharis', 'OAEP داخل الحارس', 1, `
    ${code(`/// تغليف مفتاح الجلسة بـ RSA-OAEP مع SHA-256.
pub fn oaep_wrap(key: &RsaPublicKey, session_key: &[u8; 32]) -> Result<Vec<u8>> {
    key.encrypt(&mut OsRng, Oaep::new::<Sha256>(), session_key)
}
pub fn oaep_unwrap(key: &RsaPrivateKey, wrapped: &[u8]) -> Result<Zeroizing<[u8; 32]>> {
    let plain = Zeroizing::new(key.decrypt(Oaep::new::<Sha256>(), wrapped)
        .map_err(|_| HarisError::Integrity)?);
    if plain.len() != 32 { return Err(HarisError::Integrity); }
    ...
}`, 'haris_core/src/keys.rs')}
    ${table(['أين يُغلَّف مفتاح', 'لمن', 'المصدر'], [
      ['ظرف <code>ALHARIS1.</code>', 'لكل مستلم غلاف مستقل (حتى 10)، مع بصمته', src('code', 'envelope.rs: seal') + ' FR-12'],
      ['حاوية أو إخفاء بوضع المستلم', 'مستلم واحد، mode = 2', src('code', 'sealed.rs: begin')],
      ['hello في المحادثة', 'مفتاح جلسة المحادثة للطرف الآخر', src('code', 'chat.rs: initiate')],
      ['مفتاح تخزين المحادثة', '<b>لمفتاحي العام أنا</b>، ليُفك عند الدخول', src('code', 'chat.rs: storage_key')],
      ['هوية النقل في iroh', 'لمفتاحي العام، فيبقى عنوان الاتصال ثابتًا', src('code', 'net.rs')],
    ])}
    ${note('defense', 'سؤال: لماذا لا نشفّر الرسالة كلها بـ RSA؟', '<p>(1) السعة: 190 بايت كحد أقصى لمفتاح 2048، والرسائل والملفات أكبر. (2) السرعة: فك RSA-2048 يكلف أضعاف آلاف تشفير AES لكتلة. (3) الحجم: كل 190 بايت تصبح 256. لذلك التشفير الهجين: RSA لـ 32 بايت فقط، وAES-GCM للباقي. التفاصيل في فصل <a href="#/hybrid">التشفير الهجين</a>.</p>')}`)}

  ${sec('cmp', 'المميزات والعيوب والبدائل', 2, `
    ${procon(['احتمالي: الغلاف يختلف في كل مرة (جرّبه)', 'أي تعديل في الغلاف يُكتشف عند الفك', 'معيار IETF، ومدعوم في WebCrypto وOpenSSL وRustCrypto، فالتوافق بين المنصات مضمون'], ['لا يثبت هوية المرسل', 'حجم الغلاف = حجم المفتاح (256–512 بايت لكل مستلم)', 'التنفيذ يجب أن يكون ثابت الزمن؛ مكتبة rsa عليها تنبيه Marvin'])}
    ${table(['البديل', 'المقارنة'], [
      ['PKCS#1 v1.5 للتشفير', 'مكسور بهجوم Bleichenbacher وتنويعاته (ROBOT 2017). مرفوض.'],
      ['RSA-KEM', 'يشفّر عددًا عشوائيًا كاملًا ثم يشتق منه المفتاح؛ أبسط إثباتًا لكنه أقل دعمًا في المكتبات.'],
      ['ECIES / X25519 + HKDF', 'اتفاق مفاتيح منحنيات إهليلجية: أصغر وأسرع، لكنه خارج المعايير المختارة في التوثيق.'],
    ])}`)}
  `,
  mount(root) {
    const scene = oaepScene(root.querySelector('#oaep-scene'));
    root.querySelector('#oaep-scene .ctrl').addEventListener('click', (e) => {
      if (e.target.dataset?.act === 'next') scene?.step(1);
      if (e.target.dataset?.act === 'prev') scene?.step(-1);
    });
    const out = $(root, '#o-out');
    let id = null;
    let raw = null;
    let session = null;
    let firstWrap = null;

    async function wrapAndDissect() {
      const wrapped = new Uint8Array(await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, id.oaepPub, session));
      const EM = i2osp(modPow(os2ip(wrapped), raw.d, raw.n), raw.k);
      const dec = oaepDecode(EM);
      // الاتجاه المعاكس: ترميز يدوي ثم فك بـ WebCrypto
      const mine = oaepEncode(session, raw.k);
      const c = i2osp(modPow(os2ip(mine.EM), raw.e, raw.n), raw.k);
      let accepted = false;
      try {
        accepted = equal(new Uint8Array(await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, id.oaepPriv, c)), session);
      } catch { accepted = false; }
      const same = firstWrap && equal(firstWrap, wrapped);
      firstWrap = firstWrap || wrapped;
      out.className = 'out ok';
      out.innerHTML = `<div class="kv">
        <span>المفتاح</span><span>RSA-${raw.bits}، e = ${raw.e}، k = ${raw.k} بايت</span>
        <span>مفتاح الجلسة M</span><span class="hexline k-key">${hex(session)}</span>
        <span>الغلاف W (WebCrypto)</span><span class="hexline k-cipher">${hex(wrapped).slice(0, 96)}… (${wrapped.length} بايت)</span>
        <span>تغليف ثانٍ للمفتاح نفسه</span><span>${firstWrap === wrapped ? 'اضغط «غلّف مرة أخرى» للمقارنة' : same ? 'مطابق (غير متوقع)' : '<b class="k-tag">مختلف كليًا: OAEP احتمالي</b>'}</span>
        <span colspan="2"><b>تشريح الغلاف بالفك الخام c^d mod n:</b></span><span></span>
        <span>البايت الأول Y</span><span class="hexline">${dec.Y.toString(16).padStart(2, '0')} ${dec.Y === 0 ? '✓' : ''}</span>
        <span>seed المستعاد</span><span class="hexline k-nonce">${hex(dec.seed)}</span>
        <span>lHash داخل DB</span><span class="hexline">${hex(dec.DB.subarray(0, 32))} ${dec.lHashOk ? '✓ = SHA-256("")' : ''}</span>
        <span>PS</span><span>${dec.psLen} بايت أصفار ثم 01</span>
        <span>M المستخرج</span><span class="hexline k-key">${hex(dec.M)} ${equal(dec.M, session) ? '<b class="k-tag">✓ هو مفتاح الجلسة</b>' : ''}</span>
        <span>ترميزنا اليدوي</span><span>${accepted ? '<b class="k-tag">✓ قبله WebCrypto وأعاد المفتاح نفسه: الترميز مطابق للمعيار</b>' : '<b class="k-fail">✗ رُفض</b>'}</span></div>`;
      scene?.load(mine, c);
      $(root, '#o-again').disabled = false;
    }

    $(root, '#o-gen').addEventListener('click', (e) =>
      busy(e.target, async () => {
        id = await generateIdentity(2048);
        raw = await rawKey(id.pssPriv);
        session = crypto.getRandomValues(new Uint8Array(32));
        firstWrap = null;
        await wrapAndDissect();
      }),
    );
    $(root, '#o-again').addEventListener('click', (e) => busy(e.target, wrapAndDissect));
    // مشهد ابتدائي بقيم عشوائية حتى يظهر شيء قبل التوليد
    const demo = oaepEncode(crypto.getRandomValues(new Uint8Array(32)), 256);
    scene?.load(demo, crypto.getRandomValues(new Uint8Array(256)));
    $(root, '#o-gen').click(); // تشغيل أولي بمفتاح حقيقي
    return () => scene?.dispose();
  },
};
