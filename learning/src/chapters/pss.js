import { head, sec, src, note, table, eq, tx, lab, chamber, procon, code, $, busy } from '../lib/ui.js';
import { hex, utf8, equal } from '../lib/bytes.js';
import { sha256 } from '../lib/sha256.js';
import { generateIdentity, pssSign, pssVerify } from '../lib/alharis.js';
import { rawKey, os2ip, i2osp, modPow, pssDecode, pssHashPrime } from '../lib/rsaraw.js';
import { pipelineScene } from '../scenes/pipeline.js';
import { COLORS } from '../lib/stage.js';

const short = (b) => hex(b).slice(0, 12) + '…';

export default {
  id: 'pss',
  title: 'RSA-PSS',
  en: 'Signature',
  group: 'crypto',
  keywords: 'pss signature توقيع رقمي non-repudiation salt mgf1 verify',
  html: () => `
  ${head('التشفير · الفصل 9', 'RSA-PSS والتوقيع الرقمي', 'Probabilistic Signature Scheme — RFC 8017 §8.1', 'GCM يثبت أن البيانات لم تُعدَّل منذ شُفّرت بالمفتاح المتماثل، لكنه لا يقول من كتبها. التوقيع الرقمي يربط البيانات بمفتاح خاص لا يملكه إلا المرسل. في الحارس كل ظرف وكل رسالة محادثة موقّعة.', src('doc', '§2.1.1.5, Eq. 2.1.3, FR-09, FR-27'))}

  ${sec('def', 'التعريف والمشكلة', 1, `
    <p><b>التوقيع الرقمي</b> عملية يحسبها صاحب المفتاح الخاص على بيانات، ويتحقق منها أي شخص بالمفتاح العام. يحقق ثلاث خصائص:</p>
    <ul><li><b>مصادقة المصدر</b> <span class="en">origin authentication</span>: الموقّع يملك المفتاح الخاص المقابل.</li>
    <li><b>السلامة</b>: تغيير بت في البيانات يُفشل التحقق.</li>
    <li><b>عدم الإنكار</b> <span class="en">non-repudiation</span>: من الناحية التشفيرية، بشرط أن يكون ربط المفتاح العام بصاحبه موثقًا (مطابقة البصمة) ${src('doc', '§2.1.1.1 (3)')}.</li></ul>
    ${table(['', 'وسم GCM', 'توقيع RSA-PSS'], [
      ['المفتاح', 'متماثل: يملكه المرسل والمستقبل', 'غير متماثل: الخاص عند الموقّع فقط'],
      ['من يستطيع إنتاجه', 'أي طرف يعرف المفتاح', 'صاحب المفتاح الخاص وحده'],
      ['يثبت الهوية أمام طرف ثالث؟', 'لا', 'نعم'],
      ['الحجم', '16 بايت', '256 بايت (RSA-2048)'],
      ['السرعة', 'مئات MB/s', 'بضعة ملّي ثوانٍ لكل توقيع'],
    ])}`)}

  ${sec('math', 'بنية PSS: لماذا «احتمالي»', 3, `
    <p>التوقيع لا يُحسب على الرسالة مباشرة، بل على ترميز EM مبني من ملخصها وقيمة salt عشوائية:</p>
    ${eq('\\begin{aligned} m_{Hash} &= \\mathrm{SHA256}(M) \\\\ M\' &= \\texttt{00}^{8} \\,\\|\\, m_{Hash} \\,\\|\\, \\mathrm{salt} \\\\ H &= \\mathrm{SHA256}(M\') \\\\ DB &= PS \\,\\|\\, \\texttt{01} \\,\\|\\, \\mathrm{salt} \\\\ \\mathrm{maskedDB} &= DB \\oplus \\mathrm{MGF1}(H) \\\\ EM &= \\mathrm{maskedDB} \\,\\|\\, H \\,\\|\\, \\texttt{BC} \\\\ s &= EM^{\\,d} \\bmod n \\end{aligned}', [['M', 'البايتات الموقّعة (في الظرف: من version حتى نهاية الوسم)'], ['\\mathrm{salt}', '32 بايت عشوائية في الحارس (طول الملخص)'], ['H', 'ملخص يربط mHash بالـ salt'], ['\\texttt{BC}', 'بايت ختامي ثابت'], ['s', 'التوقيع: 256 بايت']])}
    ${eq('\\text{Verify: } EM = s^{e} \\bmod n \\;\\Rightarrow\\; \\mathrm{salt} \\leftarrow DB \\;\\Rightarrow\\; H\' = \\mathrm{SHA256}(\\texttt{00}^8 \\| \\mathrm{SHA256}(M) \\| \\mathrm{salt}) \\stackrel{?}{=} H', [], 'التحقق')}
    <p><b>لماذا salt؟</b> لأن التوقيع الحتمي (PKCS#1 v1.5) يعطي التوقيع نفسه لنفس الرسالة دائمًا، بينما PSS يملك إثبات أمان محكمًا <span class="en">tight security proof</span> يربط كسره بكسر RSA نفسه. نتيجة عملية: توقيع الرسالة نفسها مرتين يعطي توقيعين مختلفين، وكلاهما صحيح ${src('doc', '§2.1.1.5')}.</p>
    <p><b>تفصيل تنفيذي:</b> في <code>keys.rs</code> تُمرَّر <code>sha256(msg)</code> لدالة <code>sign_with_rng</code>، أي أن mHash يُحسب مرة في الحارس، ثم تبني المكتبة M′ وEM. وطول salt في <code>Pss::new::&lt;Sha256&gt;()</code> هو طول الملخص (32) ${src('code', 'rsa 0.9 pss.rs')}.</p>`)}

  ${sec('scene', 'المشهد: التوقيع والتحقق، ثم التلاعب', 2, `
    ${chamber('pss-scene', 'من الرسالة إلى التوقيع وبالعكس', {
      controls: '<button data-act="tamper">عدّل حرفًا في الرسالة بعد التوقيع</button><button data-act="ok">الرسالة الأصلية</button>',
      simplification: 'القيم حقيقية من توقيع RSA-2048 في المختبر؛ الألواح مراحل الترميز',
    })}`)}

  ${sec('lab', 'المختبر: وقّع، وقّع مرة أخرى، ثم شرّح التوقيع', 2, `
    ${lab('pss-lab', 'توقيع RSA-PSS حقيقي', `
      <div class="row"><div class="field grow"><label>الرسالة</label><input id="s-msg" type="text" value="أنا أحمد، وهذا مفتاحي"></div><button class="btn" id="s-run">ولّد مفتاحًا ووقّع</button></div>
      <div id="s-out" class="out">سيُولّد مفتاح RSA-2048 حقيقي في متصفحك.</div>`)}`)}

  ${sec('alharis', 'PSS داخل الحارس', 1, `
    ${code(`/// توقيع RSA-PSS مع SHA-256 (MGF1-SHA256).
pub fn pss_sign(key: &RsaPrivateKey, msg: &[u8]) -> Result<Vec<u8>> {
    key.sign_with_rng(&mut OsRng, Pss::new::<Sha256>(), &sha256(msg))
}
pub fn pss_verify(key: &RsaPublicKey, msg: &[u8], sig: &[u8]) -> Result<()> {
    key.verify(Pss::new::<Sha256>(), &sha256(msg), sig).map_err(|_| HarisError::BadSignature)
}`, 'haris_core/src/keys.rs')}
    ${table(['ما يُوقَّع', 'البايتات المغطاة', 'لماذا هذا النطاق', 'المصدر'], [
      ['ظرف <code>ALHARIS1.</code>', 'من version حتى نهاية ciphertext‖tag', 'التوقيع على النص المشفّر (Encrypt-then-Sign) يكشف التعديل قبل أي فك، ويغطي قائمة المستلمين والأغلفة', src('code', 'envelope.rs')],
      ['hello', 'sender_fp ‖ wrapped', 'يثبت أن المبادر هو من غلّف مفتاح الجلسة', src('code', 'chat.rs')],
      ['ack', 'SHA-256(wrapped)', 'يثبت أن المستجيب هو صاحب المفتاح الخاص (فتح الغلاف)', src('code', 'chat.rs')],
      ['كل رسالة محادثة', 'nonce ‖ ct‖tag', 'مصادقة كل رسالة على حدة (FR-27)', src('code', 'chat.rs')],
    ])}
    ${note('key', 'ترتيب التحقق في الظرف مهم', '<p>يتحقق الحارس من التوقيع <b>قبل</b> فك أي شيء: الصيغة ← المرسل ← التوقيع ← بصمتي ← unwrap ← GCM. فظرف مزوّر يُرفض قبل أن يلمس المفتاح الخاص للمستلم عملية فك OAEP، وهذا يقلل سطح هجمات التوقيت على الفك ' + src('code', 'envelope.rs: open') + '.</p>')}
    ${note('defense', 'سؤال: هل يضمن التوقيع عدم الإنكار فعلًا؟', '<p>تشفيريًا نعم: لا أحد غير صاحب المفتاح الخاص يستطيع إنتاج التوقيع. لكن قانونيًا وعمليًا يعتمد على ثلاثة افتراضات يصرّح بها التوثيق: أن المفتاح العام مُطابَق ببصمته عبر قناة موثوقة، وأن المفتاح الخاص لم يُسرق (محمي بكلمة مرور)، وأن الجهاز غير مخترق ' + src('doc', '§3.15.1') + '. لا توجد سلطة شهادات (PKI)، فالثقة «وجهًا لوجه» بمطابقة البصمة.</p>')}`)}

  ${sec('cmp', 'المميزات والعيوب والبدائل', 2, `
    ${procon(['إثبات أمان محكم، ويُوصى به بدل v1.5 في التطبيقات الجديدة', 'يعمل بالمفتاح نفسه المستخدم في OAEP (هوية واحدة)', 'مدعوم في كل المكتبات وWebCrypto'], ['توقيع كبير: 256 بايت يضاف لكل رسالة محادثة', 'أبطأ من Ed25519 بكثير في التوقيع', 'استخدام الزوج نفسه للتشفير والتوقيع خلاف مبدأ «فصل المفاتيح» المستحسن'])}
    ${table(['البديل', 'المقارنة'], [
      ['RSA PKCS#1 v1.5 للتوقيع', 'حتمي وما زال آمنًا عمليًا إن طُبّق جيدًا، لكن بلا إثبات محكم، وتاريخ من أخطاء التحقق (Bleichenbacher 2006 مع e = 3).'],
      ['Ed25519', 'توقيع 64 بايت ومفتاح 32، حتمي بتصميم آمن، وأسرع بكثير. خارج معايير التوثيق.'],
      ['ECDSA', 'أصغر من RSA، لكن يحتاج عشوائية ممتازة لكل توقيع (تكرار k يكشف المفتاح، كما حدث في PS3).'],
      ['ML-DSA (FIPS 204)', 'توقيع ما بعد الكم؛ توقيعات بالكيلوبايت.'],
    ])}`)}
  `,
  mount(root) {
    const scene = pipelineScene(root.querySelector('#pss-scene'), { camera: [0, 1, 22] });
    const out = $(root, '#s-out');
    let st = null;

    function draw(tampered) {
      if (!st || !scene) return;
      const msg = tampered ? st.bad : st.msg;
      const mh = sha256(msg);
      const hp = pssHashPrime(mh, st.dec.salt);
      const ok = equal(hp, st.dec.H);
      scene.build({
        columns: [
          { x: -6, title: 'التوقيع (المفتاح الخاص)', stages: [
            { id: 'm', t: 'M', v: `${st.msg.length} بايت`, c: COLORS.plain, info: `<b>الرسالة الأصلية</b><span class="mono">${hex(st.msg)}</span>` },
            { id: 'h', t: 'mHash', v: short(st.mHash), c: COLORS.aad },
            { id: 'mp', t: "M' = 00⁸‖mHash‖salt", c: COLORS.salt, info: `<b>salt</b><span class="mono">${hex(st.dec.salt)}</span>` },
            { id: 'H', t: 'H', v: short(st.dec.H), c: COLORS.aad },
            { id: 'em', t: 'EM = maskedDB‖H‖BC', c: COLORS.nonce },
            { id: 's', t: 's = EMᵈ mod n', v: short(st.sig), c: COLORS.sig, info: `<b>التوقيع</b><span class="mono">${hex(st.sig)}</span>` },
          ] },
          { x: 6, title: 'التحقق (المفتاح العام)', stages: [
            { id: 'vm', t: tampered ? "M (معدّلة)" : 'M', v: `${msg.length} بايت`, c: COLORS.plain, bad: tampered, info: `<b>الرسالة المستلمة</b><span class="mono">${hex(msg)}</span>` },
            { id: 'vh', t: 'mHash', v: short(mh), c: COLORS.aad, bad: tampered },
            { id: 'vs', t: 'EM = sᵉ mod n', c: COLORS.nonce },
            { id: 'vsalt', t: 'salt ← DB', v: short(st.dec.salt), c: COLORS.salt },
            { id: 'vhp', t: "H'", v: short(hp), c: COLORS.aad, bad: !ok, ok },
            { id: 'cmp', t: ok ? "H' = H ✓" : "H' ≠ H ✗", c: COLORS.steel, ok, bad: !ok },
          ] },
        ],
        links: [['m', 'h'], ['h', 'mp'], ['mp', 'H'], ['H', 'em'], ['em', 's'], ['s', 'vs', COLORS.sig], ['vm', 'vh'], ['vs', 'vsalt'], ['vsalt', 'vhp'], ['vh', 'vhp'], ['vhp', 'cmp'], ['H', 'cmp', COLORS.aad]],
        banner: { t: ok ? 'التوقيع صحيح' : 'توقيع غير صالح (BadSignature)', ok, y: -6 },
      });
      scene.readout(ok ? '<b>التحقق ناجح</b><br>H′ المحسوب من الرسالة يساوي H المستخرج من التوقيع.' : '<b>تغيّر حرف واحد</b><br>فتغيّر mHash ثم H′ كليًا، ولا يمكن إصلاحه دون المفتاح الخاص.');
    }

    $(root, '#s-run').addEventListener('click', (e) =>
      busy(e.target, async () => {
        const id = await generateIdentity(2048);
        const raw = await rawKey(id.pssPriv);
        const msg = utf8($(root, '#s-msg').value);
        const sig = await pssSign(id, msg);
        const sig2 = await pssSign(id, msg);
        const ok1 = await pssVerify(id, msg, sig);
        const ok2 = await pssVerify(id, msg, sig2);
        const bad = Uint8Array.from(msg);
        bad[bad.length - 1] ^= 1;
        const okBad = await pssVerify(id, bad, sig);
        const EM = i2osp(modPow(os2ip(sig), raw.e, raw.n), raw.k);
        const dec = pssDecode(EM, raw.bits - 1);
        const mHash = sha256(msg);
        const hp = pssHashPrime(mHash, dec.salt);
        st = { msg, bad, sig, dec, mHash };
        out.className = 'out ok';
        out.innerHTML = `<div class="kv">
          <span>التوقيع s₁</span><span class="hexline k-sig">${hex(sig).slice(0, 96)}… (${sig.length} بايت)</span>
          <span>توقيع ثانٍ s₂ للرسالة نفسها</span><span class="hexline k-sig">${hex(sig2).slice(0, 96)}…</span>
          <span>s₁ = s₂ ؟</span><span>${equal(sig, sig2) ? 'نعم' : '<b class="k-tag">لا، مختلفان، وكلاهما صحيح</b>'} (التحقق: ${ok1 && ok2 ? '✓ ✓' : '✗'})</span>
          <span>بعد قلب بت في الرسالة</span><span>${okBad ? 'قُبل (خطأ!)' : '<b class="k-fail">رُفض: توقيع غير صالح</b>'}</span>
          <span><b>تشريح s₁ بـ sᵉ mod n</b></span><span></span>
          <span>البايت الختامي</span><span class="hexline">${dec.trailer.toString(16)} ${dec.trailer === 0xbc ? '✓ = BC' : ''}</span>
          <span>H داخل EM</span><span class="hexline">${hex(dec.H)}</span>
          <span>salt المستخرج</span><span class="hexline k-salt">${hex(dec.salt)} (${dec.salt.length} بايت)</span>
          <span>H′ = SHA256(00⁸‖mHash‖salt)</span><span class="hexline">${hex(hp)} ${equal(hp, dec.H) ? '<b class="k-tag">✓ = H: تحققنا يدويًا كما يفعل المعيار</b>' : '✗'}</span></div>`;
        draw(false);
      }),
    );
    root.querySelector('#pss-scene .ctrl').addEventListener('click', (e) => {
      if (!st) {
        scene?.readout('<b>اضغط «ولّد مفتاحًا ووقّع»</b> في المختبر أدناه أولًا.');
        return;
      }
      if (e.target.dataset?.act === 'tamper') draw(true);
      if (e.target.dataset?.act === 'ok') draw(false);
    });
    scene?.readout('<b>جارٍ توليد مفتاح RSA-2048…</b>');
    $(root, '#s-run').click(); // تشغيل أولي حتى يمتلئ المشهد بقيم حقيقية
    return () => scene?.dispose();
  },
};
