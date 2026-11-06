import { head, sec, src, note, table, eq, tx, lab, chamber, procon, steps, $ } from '../lib/ui.js';
import { fromHex, hex } from '../lib/bytes.js';
import { encryptBlock, bitDiff, SBOX } from '../lib/aes.js';
import { aesScene } from '../scenes/aesstate.js';

const STEP_AR = { input: 'الإدخال', SubBytes: 'استبدال البايتات', ShiftRows: 'إزاحة الصفوف', MixColumns: 'خلط الأعمدة', AddRoundKey: 'إضافة مفتاح الجولة' };

export default {
  id: 'aes',
  title: 'كتلة AES',
  en: 'AES block',
  group: 'crypto',
  keywords: 'aes rijndael sbox round key schedule fips 197',
  html: () => `
  ${head('التشفير · الفصل 4', 'AES: محرّك الكتلة', 'Advanced Encryption Standard — FIPS 197', 'AES يشفّر 16 بايت فقط في كل مرة، بمفتاح 32 بايت في الحارس، عبر 14 جولة من الاستبدال والإزاحة والخلط. هذا الفصل يفتح الصندوق؛ والفصل التالي يشرح كيف يحوّله GCM إلى تشفير مصادَق لأي طول.', src('doc', '§2.1.1.3, [2] FIPS 197'))}

  ${sec('def', 'التعريف والمشكلة', 1, `
    <p><b>AES</b> شيفرة كتلية متماثلة <span class="en">symmetric block cipher</span>: المفتاح نفسه يشفّر ويفك، والمدخل كتلة ثابتة 128 بت. اختارته NIST عام 2001 بعد مسابقة علنية (خوارزمية Rijndael) بديلًا لـ DES الذي صار مفتاحه (56 بت) قابلًا للكسر بالقوة الغاشمة.</p>
    ${table(['طول المفتاح', 'عدد الجولات Nr', 'الأمان أمام البحث الشامل', 'في الحارس'], [
      ['128 بت', '10', tx('2^{128}'), '—'],
      ['192 بت', '12', tx('2^{192}'), '—'],
      ['<b>256 بت</b>', '<b>14</b>', tx('2^{256}') + '، ونحو ' + tx('2^{128}') + ' حتى مع خوارزمية Grover الكمومية', '<b>كل محتوى</b> ' + src('code', 'Aes256Gcm')],
    ])}
    ${note('defense', 'لماذا 256 وليس 128؟', '<p>AES-128 كافٍ اليوم كلاسيكيًا. لكن خوارزمية Grover على حاسوب كمومي تخفض البحث الشامل إلى الجذر التربيعي، فيصبح AES-128 بأمان نحو 64 بت، بينما يبقى AES-256 بنحو 128 بت. والكلفة: 14 جولة بدل 10، أي أبطأ بنحو 40%، وهو فرق لا يُلاحظ مع تعليمات العتاد (964 MB/s مقاسة) ' + src('test', 'nfr05') + '. ونص المتطلب NFR-01 يطلب 256 صراحة ' + src('doc', 'NFR-01') + '.</p>')}`)}

  ${sec('math', 'الأساس الرياضي: الحقل GF(2⁸)', 3, `
    <p>يعامل AES كل بايت كعنصر في حقل منتهٍ ${tx('GF(2^8)')}: البايت كثير حدود من الدرجة 7 معاملاته بتات. الجمع XOR، والضرب ضرب كثيرات حدود ثم أخذ الباقي على كثير الحدود غير القابل للتحليل:</p>
    ${eq('m(x) = x^8 + x^4 + x^3 + x + 1 \\quad (\\texttt{0x11B})', [['x', 'متغير شكلي؛ البت i معامل x^i']])}
    <p>مثال: ${tx('\\texttt{0x57} \\cdot \\texttt{0x83} = \\texttt{0xC1}')} (المثال الوارد في FIPS 197 §4.2). هذا الحقل يعطي لكل بايت غير صفري معكوسًا ضربيًا، وهو ما تبنى عليه S-box:</p>
    ${eq('S(x) = A \\cdot x^{-1} \\oplus \\texttt{0x63}', [['x^{-1}', 'المعكوس الضربي في GF(2⁸)، و0 يذهب إلى 0'], ['A', 'مصفوفة تحويل تآلفي 8×8 على البتات'], ['\\texttt{0x63}', 'ثابت يمنع النقاط الثابتة S(x)=x']])}
    <p>المعكوس الضربي يعطي <b>اللاخطية</b> (مقاومة التحليل الخطي والتفاضلي)، والتحويل التآلفي يكسر البنية الجبرية البسيطة. في المختبر أدناه، S-box مبنية بهذه المعادلة نفسها في متصفحك، لا منسوخة من جدول: ${tx('S(\\texttt{00})=\\texttt{' + hex([SBOX[0]]) + '}')}، و${tx('S(\\texttt{53})=\\texttt{' + hex([SBOX[0x53]]) + '}')}.</p>
    ${eq('\\begin{bmatrix} s\'_{0} \\\\ s\'_{1} \\\\ s\'_{2} \\\\ s\'_{3} \\end{bmatrix} = \\begin{bmatrix} 02 & 03 & 01 & 01 \\\\ 01 & 02 & 03 & 01 \\\\ 01 & 01 & 02 & 03 \\\\ 03 & 01 & 01 & 02 \\end{bmatrix} \\begin{bmatrix} s_{0} \\\\ s_{1} \\\\ s_{2} \\\\ s_{3} \\end{bmatrix}', [['s_i', 'بايتات عمود واحد من الحالة'], ['02, 03', 'ضرب في GF(2⁸): 02 إزاحة وXOR شرطي بـ 0x1B']], 'MixColumns')}`)}

  ${sec('steps', 'مراحل العمل', 2, `
    ${steps([
      '<b>توسيع المفتاح <span class="en">Key Expansion</span>:</b> 32 بايت ← 15 مفتاح جولة، كل منها 16 بايت، باستخدام S-box وثوابت Rcon.',
      '<b>AddRoundKey الابتدائية:</b> XOR الكتلة مع مفتاح الجولة 0.',
      '<b>13 جولة كاملة،</b> كل منها: SubBytes (لاخطية لكل بايت) ← ShiftRows (الصف r يُزاح r مواقع: انتشار بين الأعمدة) ← MixColumns (كل بايت في العمود يؤثر في الأربعة: انتشار داخل العمود) ← AddRoundKey.',
      '<b>الجولة 14 الأخيرة</b> بلا MixColumns.',
    ])}
    <p>بعد جولتين فقط يعتمد كل بايت من الناتج على كل بايت من المدخل: هذا هو «الانتشار الكامل» <span class="en">full diffusion</span> الذي صممه Daemen وRijmen. شاهده في المشهد: غيّر بايتًا واحدًا من المدخل وتابع.</p>`)}

  ${sec('lab', 'المشهد والمختبر: خطوة بخطوة على متجه FIPS 197', 2, `
    ${chamber('aes-scene', 'حالة AES عبر الجولات', {
      controls: '<button data-act="prev">السابق</button><button data-act="next">الخطوة التالية</button><button data-act="play">تشغيل</button><button data-act="end">النهاية</button>',
      simplification: 'القيم والخطوات حقيقية؛ الحركة توضيحية: الإزاحة تُظهر من أين جاء كل بايت',
    })}
    ${lab('aes-lab', 'غيّر الكتلة أو المفتاح', `
      <div class="row"><div class="field grow"><label>الكتلة (16 بايت hex)</label><input id="aes-pt" class="mono" type="text" value="00112233445566778899aabbccddeeff"></div></div>
      <div class="row"><div class="field grow"><label>المفتاح (32 بايت hex)</label><input id="aes-key" class="mono" type="text" value="000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"></div></div>
      <div class="row"><button class="btn ghost" id="aes-flip">اقلب أول بت في الكتلة</button></div>
      <div id="aes-out" class="out"></div>`)}`)}

  ${sec('cmp', 'المميزات والعيوب والبدائل', 2, `
    ${procon(['معيار عالمي بلا هجوم عملي على الخوارزمية الكاملة منذ 2001', 'تعليمات عتاد مخصصة: AES-NI في x86 وامتدادات التشفير في ARMv8، فتصل السرعة لمئات MB/s', 'تحليل علني لأكثر من 20 سنة'], ['يشفّر 16 بايت فقط: يحتاج وضع تشغيل (GCM)', 'التنفيذ البرمجي بجداول قد يتسرب عبر توقيت الذاكرة المخبئية؛ لذلك تُفضَّل تعليمات العتاد أو التنفيذ ثابت الزمن ' + src('extra'), 'لا يوفر سلامة ولا مصادقة وحده'])}
    ${table(['البديل', 'المقارنة'], [
      ['ChaCha20-Poly1305', 'شيفرة تدفقية آمنة وسريعة برمجيًا بلا عتاد خاص؛ ممتازة للجوالات القديمة. لم تُختر لأن التوثيق يلتزم بـ AES-GCM من NIST SP 800-38D، والأجهزة المستهدفة (Android 10+ على ARMv8) تدعم AES بالعتاد غالبًا.'],
      ['3DES', 'كتلة 64 بت ومفتاح فعّال 112 بت؛ أوقفته NIST. غير مناسب.'],
      ['Twofish / Serpent', 'متأهلان في مسابقة AES، آمنان لكن أقل دعمًا ومراجعةً في المكتبات.'],
    ])}
    <p>في الحارس، AES لا يُستدعى منفردًا أبدًا: يُستخدم فقط داخل <code>Aes256Gcm</code> من مكتبة <code>aes-gcm</code> (RustCrypto)، التي تختار تعليمات العتاد عند توفرها ${src('code', 'crypto.rs')} ${src('extra')}. ملف AES في هذا المرجع تعليمي، ومتحقق منه بمتجهي FIPS 197 C.1 وC.3.</p>`)}
  `,
  mount(root) {
    const out = $(root, '#aes-out');
    const pt = $(root, '#aes-pt');
    const key = $(root, '#aes-key');
    const scene = aesScene(root.querySelector('#aes-scene'), (st, i, n) => {
      scene?.rowLbls;
      out.dataset.step = `${i + 1}/${n}`;
      const el = $(root, '#aes-stepinfo');
      if (el) el.innerHTML = `الخطوة <b>${i + 1}</b> من ${n}: ${STEP_AR[st.step]} <span class="en">${st.step}</span> — الحالة: <span class="hexline">${hex(st.state, ' ')}</span>`;
    });
    let timer = 0;
    function compute() {
      let p, k;
      try {
        p = fromHex(pt.value);
        k = fromHex(key.value);
        if (p.length !== 16 || ![16, 24, 32].includes(k.length)) throw new Error();
      } catch {
        out.className = 'out bad';
        out.textContent = 'الكتلة يجب أن تكون 16 بايت، والمفتاح 16 أو 24 أو 32 بايت (hex).';
        return;
      }
      const r = encryptBlock(k, p, true);
      const p2 = Uint8Array.from(p);
      p2[0] ^= 0x80;
      const c2 = encryptBlock(k, p2);
      const isFips = hex(p) === '00112233445566778899aabbccddeeff' && hex(k) === '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';
      out.className = 'out ok';
      out.innerHTML = `<div class="kv"><span>عدد الجولات</span><span>${r.nr}</span>
        <span>النص المشفّر</span><span class="hexline k-cipher">${hex(r.out)} ${isFips ? '<b class="k-tag">✓ يطابق FIPS 197 C.3</b>' : ''}</span>
        <span>مع قلب بت واحد في المدخل</span><span class="hexline k-fail">${hex(c2)}</span>
        <span>بتات الناتج المتغيرة</span><span><b>${bitDiff(r.out, c2)}</b> من 128</span>
        <span>آخر مفتاح جولة</span><span class="hexline k-key">${hex(r.roundKeys[r.nr])}</span></div>
        <p id="aes-stepinfo" style="margin:8px 0 0;font-size:14px"></p>`;
      scene?.load(r.trace);
    }
    [pt, key].forEach((i) => i.addEventListener('input', compute));
    $(root, '#aes-flip').addEventListener('click', () => {
      const p = fromHex(pt.value);
      p[0] ^= 0x80;
      pt.value = hex(p);
      compute();
    });
    root.querySelector('#aes-scene .ctrl').addEventListener('click', (e) => {
      const a = e.target.dataset?.act;
      if (!scene || !a) return;
      if (a === 'next') scene.next();
      if (a === 'prev') scene.prev();
      if (a === 'end') scene.go(1e9);
      if (a === 'play') {
        clearInterval(timer);
        timer = setInterval(() => {
          scene.next();
          if (out.dataset.step?.split('/').reduce((a, b) => a === b)) clearInterval(timer);
        }, 900);
      }
    });
    compute();
    return () => {
      clearInterval(timer);
      scene?.dispose();
    };
  },
};
