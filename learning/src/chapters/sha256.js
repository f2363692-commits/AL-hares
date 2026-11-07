import { head, sec, src, note, table, eq, tx, lab, chamber, procon, code, steps, $ } from '../lib/ui.js';
import { utf8, hex, fingerprintDisplay, popcount, xor } from '../lib/bytes.js';
import { sha256, word } from '../lib/sha256.js';
import { shaScene } from '../scenes/shareg.js';

export default {
  id: 'sha256',
  title: 'SHA-256',
  en: 'Hash',
  group: 'crypto',
  keywords: 'hash fingerprint بصمة ملخص avalanche تجزئة',
  html: () => `
  ${head('التشفير · الفصل 3', 'SHA-256: البصمة التي لا تُزوّر', 'Secure Hash Algorithm 256 — FIPS 180-4', 'دالة تحوّل أي بيانات، مهما كان حجمها، إلى 32 بايت ثابتة. يستخدمها الحارس في البصمات والتوقيع والسجل، وتقوم عليها HMAC وPBKDF2 وOAEP وPSS.', src('doc', '§2.1.1.7, Table 2-1'))}

  ${sec('def', 'التعريف والمشكلة', 1, `
    <p><b>دالة التجزئة التشفيرية <span class="en">cryptographic hash function</span></b> تأخذ مدخلًا بأي طول وتُخرج «ملخصًا» بطول ثابت: 256 بت لـ SHA-256. لا مفتاح فيها، فكل شخص يحسب الملخص نفسه للمدخل نفسه.</p>
    <p><b>المشكلة التي تحلها:</b> كيف تتأكد أن مفتاحًا عامًا طوله 294 بايت هو نفسه الذي أرسله صديقك، دون أن تقارن 294 بايت حرفًا حرفًا عبر الهاتف؟ تقارن ملخصه فقط: 64 خانة hex. وإن تغيّر بت واحد في المفتاح تغيّر الملخص كليًا.</p>
    ${table(['الخاصية', 'المعنى العملي', 'الصعوبة لـ SHA-256'], [
      ['مقاومة الصورة الأولى <span class="en">preimage</span>', 'من الملخص لا يمكن استعادة المدخل', tx('\\approx 2^{256}')],
      ['مقاومة الصورة الثانية <span class="en">2nd preimage</span>', 'لا يمكن إيجاد مفتاح آخر له بصمة مفتاحك نفسها', tx('\\approx 2^{256}')],
      ['مقاومة التصادم <span class="en">collision</span>', 'لا يمكن إيجاد أي مدخلين لهما الملخص نفسه', tx('\\approx 2^{128}') + ' (مفارقة عيد الميلاد)'],
      ['أثر الانهيار <span class="en">avalanche</span>', 'قلب بت واحد يقلب نحو نصف بتات الملخص', 'نحو 128 من 256'],
    ])}`)}

  ${sec('math', 'الأساس الرياضي: بناء Merkle–Damgård', 3, `
    <p>تُحشى الرسالة ثم تُقسّم إلى كتل 512 بت، وتمر كل كتلة على «دالة ضغط» تخلطها بحالة من 8 كلمات (256 بت). الحالة النهائية هي الملخص ${src('doc', '[19] FIPS 180-4')}.</p>
    ${eq('H^{(i)} = H^{(i-1)} + C\\big(H^{(i-1)}, M^{(i)}\\big) \\pmod{2^{32}}', [['H^{(0)}', 'قيم ابتدائية: أول 32 بت من الأجزاء الكسرية للجذور التربيعية لأول 8 أعداد أولية'], ['M^{(i)}', 'الكتلة رقم i (512 بت)'], ['C', 'دالة الضغط: 64 جولة']])}
    <p>كل جولة ${tx('t')} تستخدم الدوال المنطقية التالية على كلمات 32 بت، حيث ${tx('\\text{ROTR}^n')} تدوير يميني:</p>
    ${eq('\\begin{aligned} \\mathrm{Ch}(e,f,g) &= (e \\wedge f) \\oplus (\\neg e \\wedge g) \\\\ \\mathrm{Maj}(a,b,c) &= (a\\wedge b)\\oplus(a\\wedge c)\\oplus(b\\wedge c) \\\\ \\Sigma_0(a) &= \\mathrm{ROTR}^2(a)\\oplus\\mathrm{ROTR}^{13}(a)\\oplus\\mathrm{ROTR}^{22}(a) \\\\ \\Sigma_1(e) &= \\mathrm{ROTR}^6(e)\\oplus\\mathrm{ROTR}^{11}(e)\\oplus\\mathrm{ROTR}^{25}(e) \\\\ T_1 &= h + \\Sigma_1(e) + \\mathrm{Ch}(e,f,g) + K_t + W_t \\\\ T_2 &= \\Sigma_0(a) + \\mathrm{Maj}(a,b,c) \\end{aligned}', [['K_t', 'ثابت الجولة: الجذور التكعيبية لأول 64 عددًا أوليًا'], ['W_t', 'جدول الرسالة: أول 16 كلمة من الكتلة، والباقي مشتق منها'], ['\\mathrm{Ch}', '«اختيار»: e يختار بين بتات f وg'], ['\\mathrm{Maj}', '«أغلبية»: البت الأكثر بين a,b,c']])}
    <p>ثم تُزاح السجلات: ${tx('h\\leftarrow g,\\ g\\leftarrow f,\\ f\\leftarrow e,\\ e\\leftarrow d+T_1,\\ d\\leftarrow c,\\ c\\leftarrow b,\\ b\\leftarrow a,\\ a\\leftarrow T_1+T_2')}. الجمع بباقي ${tx('2^{32}')} غير خطي بالنسبة لـ XOR، والتدوير ينشر البتات، فيتحقق الانهيار بعد جولات قليلة. شاهده في المشهد أدناه.</p>
    ${eq('\\text{padding:}\\; M \\,\\|\\, 1 \\,\\|\\, 0^{k} \\,\\|\\, \\langle \\ell \\rangle_{64}, \\quad \\ell + 1 + k \\equiv 448 \\pmod{512}', [['\\ell', 'طول الرسالة بالبت'], ['\\langle\\ell\\rangle_{64}', 'الطول بـ 64 بت Big-Endian']], 'الحشو')}`)}

  ${sec('lab', 'المختبر: الملخص والانهيار', 2, `
    ${lab('sha-lab', 'احسب SHA-256 وقارن مع رسالة تختلف ببت واحد', `
      <div class="field grow"><label for="sha-in">الرسالة</label><input id="sha-in" type="text" value="abc"></div>
      <div id="sha-out" class="out"></div>
      <p style="font-size:14px;color:var(--muted)">الحساب يتم مرتين: بتنفيذ تعليمي مكتوب من المعيار حرفيًا، وبـ WebCrypto في متصفحك. التطابق يُعرض أدناه. المتجه المعياري: "abc" ← ba7816bf…</p>`)}
    ${chamber('sha-scene', 'السجلات الثمانية عبر 64 جولة', {
      controls: `<button data-act="play" aria-pressed="true">إيقاف/تشغيل</button>
        <label>الجولة <input type="range" min="0" max="63" value="0" data-act="round"></label>
        <button data-act="flip" aria-pressed="true">مقارنة مع رسالة مقلوبة البت</button>`,
      simplification: 'يُعرض أول كتلة 512 بت فقط؛ الرسائل الأطول من 55 بايت لها كتل إضافية',
    })}
    <p id="sha-scene-note" style="font-size:15px"></p>`)}

  ${sec('alharis', 'SHA-256 داخل الحارس', 1, `
    ${table(['الاستخدام', 'على ماذا يُحسب', 'الملف'], [
      ['بصمة المفتاح العام', 'DER للمفتاح العام بصيغة SPKI، وتُعرض 64 hex كبيرة مجمّعة كل 4', src('code', 'keys.rs: fingerprint')],
      ['هوية المرسل والمستلم في الظرف', 'البصمة 32 بايت تُكتب في الحقول sender_fp وrecipient_fp', src('code', 'envelope.rs')],
      ['توقيع RSA-PSS', 'ملخص البايتات الموقّعة، ثم ترميز EMSA-PSS', src('code', 'keys.rs: pss_sign')],
      ['OAEP وMGF1', 'دالة الخلط داخل الحشو', src('code', 'Oaep::new::<Sha256>')],
      ['PBKDF2 وPBES2', 'HMAC-SHA-256 في كل تكرار', src('code', 'crypto.rs: derive_key')],
      ['السجل audit_log', 'بصمة الملف المعالَج، لا محتواه (FR-30)', src('code', 'store.rs')],
      ['ack في المحادثة', 'المستجيب يوقّع SHA-256(wrapped) فيثبت أنه فتح المفتاح', src('code', 'chat.rs: accept')],
    ])}
    ${code(`/// البصمة: SHA-256 على DER للمفتاح العام (SPKI).
pub fn fingerprint(key: &RsaPublicKey) -> Result<[u8; 32]> {
    let der = key.to_public_key_der()?;
    Ok(sha256(der.as_bytes()))
}`, 'haris_core/src/keys.rs')}
    ${note('key', 'لماذا SPKI DER وليس نص PEM؟', '<p>لأن نص PEM قد يختلف في نهايات الأسطر (LF أو CRLF) أو المسافات بين Windows وAndroid، بينما DER ترميز ثنائي وحيد للمفتاح نفسه. لذلك البصمة ثابتة مهما نُسخ المفتاح ' + src('extra') + '.</p>')}`)}

  ${sec('cmp', 'المميزات والعيوب والبدائل', 2, `
    ${procon(['معيار NIST مدروس منذ 2001 بلا هجوم عملي', 'سريع جدًا، وله تعليمات مخصصة في المعالجات (SHA-NI وARMv8)', 'متاح في كل مكتبة وكل منصة'], ['سريع أكثر من اللازم لكلمات المرور: لذلك يُغلّف بـ PBKDF2', 'بناء Merkle–Damgård يسمح بهجوم تمديد الطول <span class="en">length extension</span> إن استُخدم كـ MAC ساذج: الحارس يستخدم HMAC فلا يتأثر', 'البصمة لا تحمي إلا إذا قورنت عبر قناة موثوقة'])}
    ${table(['البديل', 'الحالة', 'لماذا لم يُختر'], [
      ['MD5 (128 بت)', 'مكسور: تصادمات عملية منذ 2004', 'غير آمن'],
      ['SHA-1 (160 بت)', 'مكسور: تصادم SHAttered 2017', 'غير آمن'],
      ['SHA-3-256', 'آمن، بناء Sponge مختلف', 'لا مكسب عملي هنا، ودعمه في PSS/OAEP أقل انتشارًا'],
      ['BLAKE3', 'آمن وأسرع', 'ليس معيار NIST، والتوثيق يلتزم بمعايير NIST/IETF'],
    ])}`)}
  `,
  mount(root) {
    const input = $(root, '#sha-in');
    const out = $(root, '#sha-out');
    const scene = shaScene(root.querySelector('#sha-scene'), ({ round, diff, hasB }) => {
      $(root, '[data-act="round"]').value = round;
      $(root, '#sha-scene-note').innerHTML = hasB
        ? `الجولة <b>${round + 1}</b> من 64: عدد البتات المختلفة بين الحالتين <b>${diff}</b> من 256. لاحظ أنها تبدأ من عدد صغير ثم تقترب من 128 خلال الجولات الأولى.`
        : `الجولة <b>${round + 1}</b> من 64.`;
    });
    let compare = true;
    const flipped = (b) => {
      const c = Uint8Array.from(b);
      if (c.length) c[c.length - 1] ^= 1;
      return c;
    };
    async function render() {
      const m = utf8(input.value).subarray(0, 4096);
      const mine = sha256(m);
      const ref = new Uint8Array(await crypto.subtle.digest('SHA-256', m));
      const m2 = flipped(m);
      const d2 = sha256(m2);
      const changed = popcount(xor(mine, d2));
      const tr = sha256(m, true);
      out.innerHTML = `<div class="kv">
        <span>الملخص (تعليمي)</span><span class="hexline k-cipher">${hex(mine)}</span>
        <span>WebCrypto</span><span class="hexline">${hex(ref)} ${hex(ref) === hex(mine) ? '<b class="k-tag">✓ متطابق</b>' : '<b class="k-fail">✗</b>'}</span>
        <span>عرض البصمة</span><span class="hexline">${fingerprintDisplay(mine)}</span>
        <span>بعد قلب آخر بت</span><span class="hexline k-fail">${hex(d2)}</span>
        <span>بتات الملخص المتغيرة</span><span><b>${changed}</b> من 256 (${((changed / 256) * 100).toFixed(1)}%)</span>
        <span>بعد الحشو</span><span>${tr.padded.length} بايت = ${tr.blocks.length} كتلة × 512 بت</span>
        <span>W₀..W₃</span><span class="hexline">${tr.blocks[0].W.slice(0, 4).map(word).join(' ')}</span>
      </div>`;
      if (scene && scene.load) scene.load(m.subarray(0, 55), compare ? flipped(m.subarray(0, 55)) : null);
    }
    input.addEventListener('input', render);
    root.querySelector('#sha-scene .ctrl')?.addEventListener('click', (e) => {
      const act = e.target.dataset?.act;
      if (act === 'play') e.target.setAttribute('aria-pressed', String(scene.toggle()));
      if (act === 'flip') {
        compare = !compare;
        e.target.setAttribute('aria-pressed', String(compare));
        render();
      }
    });
    $(root, '[data-act="round"]')?.addEventListener('input', (e) => scene.setRound(Number(e.target.value)));
    render();
    return () => scene?.dispose?.();
  },
};
