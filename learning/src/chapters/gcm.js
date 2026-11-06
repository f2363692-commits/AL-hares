import { head, sec, src, note, table, eq, tx, lab, chamber, procon, steps, code, legend, $ } from '../lib/ui.js';
import { utf8, hex, xor, fromUtf8 } from '../lib/bytes.js';
import { gcmEncrypt, gcmDecrypt } from '../lib/gcm.js';
import { gcmScene } from '../scenes/gcmflow.js';

export default {
  id: 'gcm',
  title: 'AES-256-GCM',
  en: 'AEAD',
  group: 'crypto',
  keywords: 'gcm nonce iv tag aad ghash ctr aead مصادقة وسم',
  html: () => `
  ${head('التشفير · الفصل 5', 'AES-256-GCM: تشفير يكشف أي تلاعب', 'Galois/Counter Mode — NIST SP 800-38D', 'كل محتوى في الحارس — رسالة، حاوية، بيانات مخفية، رسالة محادثة — يمر عبر AES-256-GCM. يعطي في عملية واحدة السرية والسلامة ومصادقة الترويسة. هنا يُشرح nonce وAAD والوسم بقيم حقيقية.', src('doc', '§2.1.1.3, Eq. 2.1, 2.1.1') + src('code', 'crypto.rs'))}

  ${sec('def', 'التعريف والمشكلة', 1, `
    <p><b>GCM</b> وضع تشغيل يحوّل شيفرة الكتلة AES إلى <b>تشفير مصادَق مع بيانات مرافقة</b> <span class="en">AEAD: Authenticated Encryption with Associated Data</span>. يتكوّن من جزأين يعملان معًا:</p>
    <ul><li><b>CTR (العدّاد)</b> للسرية: AES يشفّر عدّادات متتالية، والناتج يُخلط بالنص بـ XOR.</li>
    <li><b>GHASH</b> للسلامة: دالة ضرب في الحقل ${tx('GF(2^{128})')} تلخّص AAD والنص المشفّر في وسم 128 بت.</li></ul>
    <p><b>المشكلة:</b> التشفير وحده لا يكشف التعديل. في CTR، قلب بت في النص المشفّر يقلب البت المقابل في النص الصريح بلا أي تنبيه، فيستطيع مهاجم تغيير «ادفع 100» إلى «ادفع 900» دون أن يعرف المفتاح. GCM يجعل أي تعديل، ولو بت واحد، يُفشل التحقق فيُرفض كل شيء ${src('doc', 'NFR-03')}.</p>
    ${table(['المكوّن', 'الطول في الحارس', 'سري؟', 'الدور'], [
      ['<span class="k-key">K</span> المفتاح', '32 بايت', 'نعم', 'مفتاح جلسة عشوائي لكل عملية، أو مشتق من كلمة مرور'],
      ['<span class="k-nonce">N</span> nonce / IV', '12 بايت', 'لا', 'يجب ألّا يتكرر أبدًا مع المفتاح نفسه'],
      ['<span class="k-aad">A</span> AAD', 'متغير', 'لا (يُقرأ صراحة)', 'ترويسة الصيغة: تُصادَق ولا تُشفّر'],
      ['<span class="k-plain">P</span> النص الصريح', 'متغير', 'نعم', 'المحتوى'],
      ['<span class="k-cipher">C</span> النص المشفّر', 'بطول P تمامًا', '—', 'CTR لا يحتاج حشوًا'],
      ['<span class="k-tag">T</span> الوسم', '16 بايت (128 بت)', 'لا', 'يُلحق بـ C؛ في الحارس يُخزّن كـ ct‖tag'],
    ])}`)}

  ${sec('math', 'المعادلات ومعاني الرموز', 3, `
    ${eq('H = E_K(0^{128}), \\qquad J_0 = N \\,\\|\\, 0^{31} \\,\\|\\, 1', [['E_K', 'تشفير AES-256 لكتلة واحدة بالمفتاح K'], ['H', 'مفتاح GHASH، مشتق من K ولا يُرسل'], ['J_0', 'كتلة العدّاد الأولى لـ nonce بطول 96 بت']])}
    ${eq('CB_i = \\mathrm{inc}_{32}(CB_{i-1}),\\; CB_0 = J_0 \\qquad C_i = P_i \\oplus E_K(CB_i)', [['\\mathrm{inc}_{32}', 'زيادة آخر 32 بت بمقدار 1 بباقي 2³²'], ['P_i, C_i', 'الكتلة رقم i (الأخيرة قد تكون أقصر)']], 'التشفير بالعدّاد — المعادلة (2.1) في التوثيق')}
    ${eq('Y_0 = 0,\\quad Y_i = (Y_{i-1} \\oplus X_i)\\cdot H \\qquad S = \\mathrm{GHASH}_H(A\\,\\|\\,0^v\\,\\|\\,C\\,\\|\\,0^u\\,\\|\\,[\\mathrm{len}(A)]_{64}\\,\\|\\,[\\mathrm{len}(C)]_{64})', [['X_i', 'الكتل: AAD محشوة، ثم C محشوة، ثم كتلة الأطوال بالبت'], ['\\cdot', 'ضرب في GF(2¹²⁸) بكثير الحدود x¹²⁸+x⁷+x²+x+1']], 'GHASH')}
    ${eq('T = \\mathrm{MSB}_{128}\\big(E_K(J_0) \\oplus S\\big)', [['T', 'وسم المصادقة'], ['E_K(J_0)', 'قناع يجعل الوسم غير قابل للتوقع دون K']], 'الوسم — المعادلة (2.1.1) في التوثيق')}
    <p><b>ماذا يعني هذا عمليًا؟</b> GHASH كثير حدود في ${tx('H')} معاملاته كتل بياناتك. تعديل أي كتلة يغيّر كثير الحدود، والمهاجم لا يعرف ${tx('H')} ولا القناع ${tx('E_K(J_0)')}، فاحتمال أن يخمّن وسمًا صحيحًا لبيانات معدّلة نحو ${tx('2^{-128}')} (مضروبًا في طول الرسالة بالكتل) ${src('extra')}.</p>
    <p><b>لماذا يدخل الطول في الحساب؟</b> كتلة الأطوال تمنع الالتباس بين نهاية AAD وبداية C، وتمنع إضافة أو حذف كتل صفرية دون تغيير الوسم.</p>`)}

  ${sec('scene', 'المشهد: مساران يلتقيان عند الوسم', 2, `
    ${legend([['c-nonce', 'nonce والعدّادات'], ['c-key', 'المفتاح وسلسلته'], ['c-plain', 'نص صريح'], ['c-cipher', 'نص مشفّر'], ['c-aad', 'AAD'], ['c-tag', 'GHASH والوسم'], ['c-fail', 'تلاعب']])}
    ${chamber('gcm-scene', 'خط إنتاج AES-GCM بقيم حقيقية', {
      controls: '<button data-act="tamper">قلب بت في C1</button><button data-act="reset">إلغاء التعديل</button>',
      simplification: 'القيم حقيقية (محسوبة بالمعيار ومطابقة لـ WebCrypto)؛ ضرب GF(2¹²⁸) ممثّل بعقدة',
    })}
    <p>الرسالة في المشهد هي ما تكتبه في المختبر التالي. لاحظ أن تعديل C₁ لا يغيّر شيئًا في مسار التشفير العلوي، لكنه يلوّث كل عقد GHASH بعده، فيتغيّر الوسم المحسوب ويُرفض كل شيء.</p>`)}

  ${sec('lab', 'المختبر: شفّر، ثم عدّل، ثم كرّر nonce', 2, `
    ${lab('gcm-lab', 'AES-256-GCM خطوة بخطوة', `
      <div class="row"><div class="field grow"><label>النص الصريح</label><input id="g-pt" type="text" value="ادفع 100 ريال لعلي"></div></div>
      <div class="row"><div class="field grow"><label>AAD (ترويسة غير مشفّرة لكن مصادَقة)</label><input id="g-aad" type="text" value="ALHARIS v1"></div></div>
      <div class="row">
        <label class="field">المفتاح <select id="g-key"><option value="zero">32 بايت صفرية (متجه المعيار)</option><option value="rand" selected>عشوائي جديد</option></select></label>
        <button class="btn ghost" id="g-new">مفتاح وnonce جديدان</button>
      </div>
      <div id="g-out" class="out"></div>
      <h4 style="margin:16px 0 4px">اختبر الرفض</h4>
      <div class="row">
        <button class="btn danger" data-t="ct">اقلب بتًا في النص المشفّر</button>
        <button class="btn danger" data-t="aad">غيّر حرفًا في AAD</button>
        <button class="btn danger" data-t="tag">اقلب بتًا في الوسم</button>
        <button class="btn danger" data-t="nonce">استخدم nonce آخر</button>
      </div>
      <div id="g-tamper" class="out"></div>`)}
    ${lab('nonce-lab', 'لماذا تكرار nonce كارثة', `
      <p style="margin-top:0">رسالتان بالمفتاح نفسه و<b>بالـ nonce نفسه</b>. المهاجم يرى C₁ وC₂ فقط:</p>
      <div class="row"><div class="field grow"><label>P₁</label><input id="n-p1" type="text" value="كلمة السر: صقر"></div><div class="field grow"><label>P₂ (يعرفها المهاجم أو يخمّنها)</label><input id="n-p2" type="text" value="موعدنا غدًا صبا"></div></div>
      <div id="n-out" class="out"></div>`)}`)}

  ${sec('example', 'المثال الرقمي المعياري', 2, `
    <p>متجه الاختبار المثبت في خطة المشروع (مأخوذ من متجهات GCM المعيارية) ${src('code', 'PLAN 1.1, tests/nfr.rs')}:</p>
    ${table(['القيمة', 'hex'], [
      ['K', '<code>00…00</code> (32 بايت)'], ['N', '<code>00…00</code> (12 بايت)'], ['P', '<code>00…00</code> (16 بايت)'], ['AAD', 'فارغة'],
      ['H = E_K(0)', `<code id="ex-h"></code>`],
      ['C', '<code>cea7403d4d606b6e074ec5d3baf39d18</code>'],
      ['T', '<code>d0d1c8a799996bf0265b98b5d48ab919</code>'],
    ])}
    <p>اختبار <code>nfr01_known_vectors</code> يفك هذه القيمة بنواة الحارس ويتحقق أنها تعود أصفارًا، واختبارات هذا المرجع تتحقق أن التنفيذ التعليمي يعطي النتيجة نفسها حرفيًا ${src('test', 'nfr01 + learning/tests')}.</p>`)}

  ${sec('alharis', 'GCM داخل الحارس: ماذا يدخل AAD في كل صيغة', 1, `
    ${table(['الصيغة', 'المفتاح', 'nonce', 'AAD', 'المصدر'], [
      ['ظرف <code>ALHARIS1.</code>', 'جلسة عشوائي 32 بايت', 'عشوائي 12 بايت', 'من version حتى نهاية كتلة المستلمين', src('code', 'envelope.rs')],
      ['كتلة مختومة v1 (إخفاء، حاوية قديمة)', 'PBKDF2 أو جلسة مغلّفة', 'عشوائي 12', 'كل البايتات قبل ct، ومنها nonce نفسه', src('code', 'sealed.rs: seal')],
      ['حاوية v2 بالمقاطع', 'PBKDF2 أو جلسة', 'prefix 7 عشوائي · counter u32 · last u8', 'الترويسة كاملة لكل مقطع', src('code', 'sealed.rs: chunk_nonce')],
      ['رسالة محادثة', 'مفتاح الجلسة من hello', 'عشوائي 12', 'فارغة، والتوقيع يغطي nonce‖ct', src('code', 'chat.rs: encrypt_at')],
      ['سجل المحادثة المخزّن', 'مفتاح التخزين', 'عشوائي 12', 'معرّف الرسالة', src('code', 'chat.rs: save_message')],
    ])}
    ${code(`/// فك AES-256-GCM؛ أي فشل تحقق ← رفض فوري بلا محتوى (NFR-03).
pub fn gcm_decrypt(key: &[u8; 32], nonce: &[u8; 12], aad: &[u8], ct_and_tag: &[u8]) -> Result<Vec<u8>> {
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(key));
    cipher.decrypt(Nonce::from_slice(nonce), Payload { msg: ct_and_tag, aad })
        .map_err(|_| HarisError::Integrity)   // "البيانات معدّلة أو كلمة مرور خاطئة"
}`, 'haris_core/src/crypto.rs')}
    ${note('key', 'لماذا الترويسة داخل AAD؟', '<p>لأن الترويسة تحدد كيف يُفك المحتوى: رقم الإصدار، ووضع الحماية، وعدد التكرارات، والبصمات. لو لم تكن مصادَقة لاستطاع مهاجم مثلًا خفض <code>iterations</code> في حاوية (هجوم خفض المعامل) أو تبديل بصمة المستلم. بإدخالها في AAD، أي تغيير فيها يُفشل الوسم. ' + src('code', 'sealed.rs') + '</p>')}
    ${note('defense', 'سؤال متوقع: عشوائية nonce مع 96 بت، أليست خطرة؟', `<p>الخطر يأتي من عدد الرسائل بالمفتاح <b>نفسه</b>. NIST تحدّ nonce العشوائي بـ ${tx('2^{32}')} رسالة لكل مفتاح. في الحارس كل ظرف وكل كتلة مختومة لها مفتاح جديد، فلا تتجاوز رسالة واحدة لكل مفتاح. الاستثناءان: جلسة المحادثة (آلاف الرسائل على الأكثر)، ومقاطع الحاوية التي لا تستخدم nonce عشوائيًا بل عدّادًا لا يتكرر بالتصميم.</p>`)}`)}

  ${sec('cmp', 'المميزات والعيوب والبدائل', 2, `
    ${procon(['سرية + سلامة + مصادقة الترويسة في تمريرة واحدة', 'سريع جدًا بتعليمات AES-NI وPCLMULQDQ', 'معيار NIST وIETF ومستخدم في TLS 1.3', 'النص المشفّر بطول النص تمامًا (+16 للوسم)'], ['تكرار nonce مع المفتاح نفسه يكشف XOR النصين ويسمح بتزوير الوسوم', 'الوسم يثبت أن صاحب المفتاح المتماثل كتبه، لا هوية شخص محدد: لذلك يضيف الحارس RSA-PSS', 'لا يُخفي طول الرسالة', 'حد نظري ≈ 64 GiB لكل رسالة واحدة: لذلك الحاويات الكبيرة مقاطع'])}
    ${table(['البديل', 'المقارنة'], [
      ['AES-CBC + HMAC-SHA256', 'آمن إن طُبّق «شفّر ثم وقّع MAC» بمفتاحين، لكنه تمريرتان وعرضة لأخطاء الحشو (Padding Oracle) إن أخطأ المطوّر الترتيب.'],
      ['ChaCha20-Poly1305', 'AEAD بديل ممتاز بلا عتاد خاص (RFC 8439). المعايير المعتمدة في التوثيق NIST، فاختير GCM.'],
      ['AES-GCM-SIV', 'مقاوم لسوء استخدام nonce (تكراره يكشف فقط تساوي الرسائل). أبطأ بتمريرتين، ولا حاجة له لأن الحارس يولّد مفتاحًا جديدًا لكل عملية.'],
      ['AES-CTR وحده', 'سرية بلا سلامة: مرفوض في هذا المشروع.'],
    ])}`)}
  `,
  mount(root) {
    const pt = $(root, '#g-pt');
    const aad = $(root, '#g-aad');
    const keySel = $(root, '#g-key');
    const out = $(root, '#g-out');
    const tout = $(root, '#g-tamper');
    const scene = gcmScene(root.querySelector('#gcm-scene'));
    let key = crypto.getRandomValues(new Uint8Array(32));
    let nonce = crypto.getRandomValues(new Uint8Array(12));
    let cur = null;

    $(root, '#ex-h').textContent = hex(gcmEncrypt(new Uint8Array(32), new Uint8Array(12), new Uint8Array(0), new Uint8Array(0)).trace.H);

    async function render() {
      const K = keySel.value === 'zero' ? new Uint8Array(32) : key;
      const N = keySel.value === 'zero' ? new Uint8Array(12) : nonce;
      const P = utf8(pt.value);
      const A = utf8(aad.value);
      const r = gcmEncrypt(K, N, A, P);
      const k = await crypto.subtle.importKey('raw', K, 'AES-GCM', false, ['encrypt']);
      const ref = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: N, additionalData: A }, k, P));
      const same = hex(ref) === hex(r.ct) + hex(r.tag);
      cur = { K, N, A, P, ...r };
      out.className = 'out ok';
      out.innerHTML = `<div class="kv">
        <span>K</span><span class="hexline k-key">${hex(K)}</span>
        <span>nonce</span><span class="hexline k-nonce">${hex(N)}</span>
        <span>H = E_K(0)</span><span class="hexline k-key">${hex(r.trace.H)}</span>
        <span>J₀</span><span class="hexline k-nonce">${hex(r.trace.J0)}</span>
        <span>P (${P.length} بايت)</span><span class="hexline k-plain">${hex(P)}</span>
        <span>C (${r.ct.length} بايت)</span><span class="hexline k-cipher">${hex(r.ct)}</span>
        <span>S = GHASH</span><span class="hexline">${hex(r.trace.S)}</span>
        <span>T = S ⊕ E_K(J₀)</span><span class="hexline k-tag">${hex(r.tag)}</span>
        <span>WebCrypto</span><span>${same ? '<b class="k-tag">✓ ct‖tag مطابق حرفيًا</b>' : '<b class="k-fail">✗ اختلاف</b>'}</span></div>`;
      // المشهد يعرض حتى 3 كتل نص وكتلتي AAD حتى يبقى مقروءًا
      const sp = P.subarray(0, 48);
      const sa = A.subarray(0, 32);
      const rs = sp.length === P.length && sa.length === A.length ? r : gcmEncrypt(K, N, sa, sp);
      scene?.load({ trace: rs.trace, ct: rs.ct, aad: sa, pt: sp, tag: rs.tag });
      tout.innerHTML = 'اختر نوع التعديل أعلاه.';
      tout.className = 'out';
      renderNonce();
    }

    function tamper(kind) {
      if (!cur) return;
      let { ct, tag, A, N } = cur;
      ct = Uint8Array.from(ct);
      tag = Uint8Array.from(tag);
      let desc = '';
      if (kind === 'ct') { ct[0] ^= 1; desc = 'قُلب البت الأدنى في أول بايت من C.'; }
      if (kind === 'aad') { A = utf8(aad.value.replace(/.$/, (c) => (c === 'X' ? 'Y' : 'X'))); desc = 'غُيّر آخر حرف في AAD.'; }
      if (kind === 'tag') { tag[15] ^= 0x80; desc = 'قُلب أعلى بت في آخر بايت من الوسم.'; }
      if (kind === 'nonce') { N = Uint8Array.from(N); N[11] ^= 1; desc = 'استُخدم nonce يختلف ببت واحد.'; }
      const r = gcmDecrypt(cur.K, N, A, ct, tag);
      tout.className = r.ok ? 'out ok' : 'out bad';
      tout.innerHTML = r.ok
        ? `قُبل: ${fromUtf8(r.pt)}`
        : `<b class="k-fail">مرفوض: البيانات معدّلة أو كلمة مرور خاطئة</b><br>${desc}<br>الوسم المرسل: <span class="hexline">${hex(tag)}</span>الوسم المحسوب: <span class="hexline k-fail">${hex(r.expected)}</span>لم يُخرج أي بايت من النص الصريح.`;
      if (kind === 'ct') scene?.tamper(0);
    }

    function renderNonce() {
      const K = key;
      const N = nonce;
      const p1 = utf8($(root, '#n-p1').value);
      const p2 = utf8($(root, '#n-p2').value);
      const c1 = gcmEncrypt(K, N, new Uint8Array(0), p1).ct;
      const c2 = gcmEncrypt(K, N, new Uint8Array(0), p2).ct;
      const x = xor(c1, c2);
      const recovered = xor(x, p2);
      let txt;
      try { txt = fromUtf8(recovered); } catch { txt = '(بايتات UTF-8 غير مكتملة)'; }
      $(root, '#n-out').innerHTML = `<div class="kv"><span>C₁</span><span class="hexline k-cipher">${hex(c1)}</span><span>C₂</span><span class="hexline k-cipher">${hex(c2)}</span>
        <span>C₁ ⊕ C₂</span><span class="hexline">${hex(x)}</span><span>P₁ ⊕ P₂</span><span class="hexline">${hex(xor(p1, p2))} ${hex(x) === hex(xor(p1, p2)) ? '<b class="k-fail">متطابقان: المفتاح اختفى من المعادلة</b>' : ''}</span>
        <span>(C₁⊕C₂)⊕P₂</span><span><b class="k-fail">${txt}</b> ← استعاد المهاجم P₁ دون أن يعرف المفتاح</span></div>`;
    }

    [pt, aad, keySel].forEach((i) => i.addEventListener('input', render));
    $(root, '#g-new').addEventListener('click', () => {
      key = crypto.getRandomValues(new Uint8Array(32));
      nonce = crypto.getRandomValues(new Uint8Array(12));
      keySel.value = 'rand';
      render();
    });
    root.querySelector('#gcm-lab').addEventListener('click', (e) => e.target.dataset?.t && tamper(e.target.dataset.t));
    ['#n-p1', '#n-p2'].forEach((s) => $(root, s).addEventListener('input', renderNonce));
    root.querySelector('#gcm-scene .ctrl').addEventListener('click', (e) => {
      if (e.target.dataset?.act === 'tamper') scene?.tamper(0);
      if (e.target.dataset?.act === 'reset') scene?.tamper(-1);
    });
    render();
    return () => scene?.dispose();
  },
};
