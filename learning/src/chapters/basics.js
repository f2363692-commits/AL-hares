import { head, sec, src, note, table, eq, tx, lab, chamber, $, esc } from '../lib/ui.js';
import { utf8, hex, b64, bin8, u32be, u16be } from '../lib/bytes.js';
import { xorScene } from '../scenes/xorbits.js';

export default {
  id: 'basics',
  title: 'لغة البتات',
  en: 'Bits & Bytes',
  group: 'start',
  keywords: 'bit byte hex base64 xor big endian utf-8 mod modular csprng',
  html: () => `
  ${head('المدخل · الفصل 2', 'لغة البتات والبايتات', 'Bits, Bytes, Hex, XOR, Big-Endian', 'كل خوارزمية في الحارس تعمل على بايتات. قبل AES وRSA يجب أن تقرأ البايتات بطلاقة: كيف تُكتب، وكيف تُرتّب، ولماذا XOR هو العملية الأهم في التشفير.')}

  ${sec('bit', 'البت والبايت والتمثيلات', 1, `
    <p><b>البت <span class="en">bit</span></b> قيمة واحدة: 0 أو 1. <b>البايت <span class="en">byte</span></b> ثمانية بتات، فيمثّل عددًا بين 0 و255. البت الأعلى وزنًا <span class="en">MSB</span> قيمته 128، والأدنى <span class="en">LSB</span> قيمته 1. هذا الأخير هو ما يعدّله الإخفاء في الصور والصوت، لأن تغييره يغيّر القيمة بمقدار 1 فقط.</p>
    ${eq('\\text{byte} = \\sum_{i=0}^{7} b_i \\cdot 2^{i}, \\qquad b_i \\in \\{0,1\\}', [['b_7', 'البت الأعلى MSB، وزنه 128'], ['b_0', 'البت الأدنى LSB، وزنه 1']])}
    ${table(['التمثيل', 'مثال: البايت 178', 'أين يظهر في الحارس'], [
      ['ثنائي <span class="en">binary</span>', '<code>10110010</code>', 'الإخفاء: كل بت من الإطار يُوضع في LSB'],
      ['ست عشري <span class="en">hex</span>', '<code>b2</code> (كل خانة 4 بتات)', 'البصمة: 64 خانة hex = 32 بايت = 256 بت'],
      ['Base64', '6 بتات لكل حرف', 'الظرف: <code>ALHARIS1.</code> + Base64 للبايتات'],
      ['UTF-8', 'الحرف العربي «ح» = <code>d8 ad</code> (بايتان)', 'النص يُحوّل إلى UTF-8 قبل التشفير'],
    ])}
    ${lab('conv', 'حوّل نصًا إلى بايتات', `
      <div class="field grow"><label for="conv-in">اكتب نصًا (عربي أو إنجليزي أو emoji)</label><input id="conv-in" type="text" value="الحارس 🔐"></div>
      <div id="conv-out" class="out"></div>`)}`)}

  ${sec('xor', 'XOR: العملية التي يقوم عليها التشفير المتماثل', 1, `
    <p><b>XOR</b> (الفصل الحصري، ⊕) يعطي 1 إذا اختلف البتان و0 إذا تساويا. خاصيته الذهبية أنه <b>يعكس نفسه</b>: إن خلطت رسالة بمفتاح ثم خلطت الناتج بالمفتاح نفسه، عادت الرسالة.</p>
    ${eq('C = P \\oplus K \\quad\\Rightarrow\\quad C \\oplus K = P \\oplus K \\oplus K = P', [['P', 'النص الصريح Plaintext'], ['K', 'سلسلة المفتاح Keystream'], ['C', 'النص المشفّر Ciphertext']])}
    ${chamber('xor-scene', 'مختبر XOR ثلاثي الأبعاد', { simplification: 'كل مكعب بت واحد؛ المرتفع = 1' })}
    <p>هذه العلاقة هي بالضبط ما يفعله وضع العدّاد <span class="en">CTR</span> داخل AES-GCM: AES لا يشفّر رسالتك مباشرة، بل يولّد سلسلة مفتاح شبه عشوائية، ثم تُخلط مع النص بـ XOR ${src('doc', 'Eq. 2.1')}. ولهذا السبب نفسه <b>تكرار nonce كارثي</b>: إن تكررت سلسلة المفتاح لرسالتين، فإن ${tx('C_1 \\oplus C_2 = P_1 \\oplus P_2')}، فيختفي المفتاح من المعادلة تمامًا ${src('extra')}.</p>
    ${note('defense', 'سؤال متوقع: لماذا لا نستخدم XOR وحده مع مفتاح؟', '<p>لأن XOR وحده آمن فقط إذا كان المفتاح عشوائيًا بطول الرسالة ولا يُستخدم مرتين (One-Time Pad)، وهذا غير عملي. AES-CTR يحل المشكلة: مفتاح قصير (32 بايت) يولّد سلسلة طويلة لا تتكرر طالما لم يتكرر nonce. وXOR لا يكشف التعديل: قلب بت في C يقلب البت نفسه في P، ولذلك يضيف GCM وسم المصادقة.</p>')}`)}

  ${sec('endian', 'ترتيب البايتات: Big-Endian', 2, `
    <p>العدد الأكبر من بايت يحتاج ترتيبًا متفقًا عليه. كل الأعداد في صيغ الحارس الثنائية <b>Big-Endian</b>: البايت الأعلى وزنًا أولًا ${src('code', 'CLAUDE.md §4')}. هذا ما يضمن أن ظرفًا كُتب على Windows (معالج x86 يخزّن داخليًا Little-Endian) يُقرأ حرفيًا على Android (ARM).</p>
    ${table(['الحقل', 'النوع', 'مثال القيمة', 'البايتات Big-Endian'], [
      ['<code>wrapped_len</code> في الظرف', 'u16', '256 (غلاف RSA-2048)', `<code>${hex(u16be(256), ' ')}</code>`],
      ['<code>ct_len</code> في الظرف', 'u32', '1000', `<code>${hex(u32be(1000), ' ')}</code>`],
      ['<code>iterations</code> في الكتلة المختومة', 'u32', '100000', `<code>${hex(u32be(100000), ' ')}</code>`],
      ['<code>len</code> في إطار الإخفاء', 'u32', '312', `<code>${hex(u32be(312), ' ')}</code>`],
    ])}
    ${note('info', 'استثناء مقصود', '<p>صيغة AVI (RIFF) تستخدم Little-Endian لأحجام قطعها، لأنها صيغة Microsoft قائمة لم يصممها المشروع. لذلك يقرأ <code>avi.rs</code> الأحجام بـ <code>u32::from_le_bytes</code> بينما صيغ الحارس نفسها كلها Big-Endian ' + src('code', 'stego/avi.rs') + '.</p>')}`)}

  ${sec('mod', 'الحساب المعياري: رياضيات RSA', 2, `
    <p>الحساب المعياري <span class="en">modular arithmetic</span> هو حساب «الساعة»: بعد أن تصل إلى ${tx('n')} تعود إلى الصفر. نكتب ${tx('a \\bmod n')} لباقي قسمة ${tx('a')} على ${tx('n')}.</p>
    ${eq('a \\equiv b \\pmod n \\iff n \\mid (a-b)', [['n', 'المعامل modulus'], ['\\mid', 'يقسم بلا باقٍ']])}
    <p>مثال: ${tx('17 \\bmod 5 = 2')}، و${tx('3^4 = 81 \\equiv 1 \\pmod{80}')}. RSA كلها أسس في هذا الحساب: رفع عدد إلى أس كبير ثم أخذ الباقي. حساب الأس سهل حتى لأعداد بـ 2048 بت (طريقة التربيع والضرب)، أما عكسه دون معرفة سرّ (تحليل ${tx('n')}) فصعب جدًا. هذا اللاتماثل هو أساس التشفير غير المتماثل. التفاصيل في فصل <a href="#/rsa">رياضيات RSA</a>.</p>`)}

  ${sec('rand', 'العشوائية الآمنة CSPRNG', 2, `
    <p>كل مفتاح جلسة وnonce وsalt في الحارس يأتي من مولّد أعداد عشوائية آمن تشفيريًا <span class="en">CSPRNG</span> هو <code>OsRng</code>، الذي يطلب البايتات من نظام التشغيل مباشرة (على Windows عبر <code>BCryptGenRandom</code>، وعلى Android عبر <code>getrandom</code> في نواة Linux) ${src('code', 'crypto.rs: random_bytes')} ${src('extra')}.</p>
    <p>الفرق بينه وبين <code>Math.random</code> أو <code>rand()</code> العادية أن مخرجاته لا يمكن توقعها حتى لمن رأى ملايين المخرجات السابقة. قاعدة المشروع: لا مكتبة <code>rand</code>، و<code>OsRng</code> فقط (NFR-02) ${src('code', 'CLAUDE.md §4')}.</p>
    ${eq('\\Pr[\\text{nonce collision}] \\approx \\frac{q^2}{2 \\cdot 2^{96}}', [['q', 'عدد عمليات التشفير بالمفتاح نفسه'], ['2^{96}', 'عدد قيم nonce الممكنة (12 بايت)']], 'احتمال تكرار nonce عشوائي (مفارقة عيد الميلاد)')}
    <p>في الحارس كل رسالة وكل حاوية لها <b>مفتاح جلسة جديد</b> أيضًا، فلا يتراكم ${tx('q')} أصلًا مع مفتاح واحد، إلا في جلسة المحادثة ومقاطع الحاوية. اختبار NFR-02 يشفّر 10,000 مرة بمفتاح واحد ويتحقق من عدم تكرار nonce ${src('test', 'nfr02_no_repeated_nonce')}.</p>`)}
  `,
  mount(root) {
    const input = $(root, '#conv-in');
    const out = $(root, '#conv-out');
    const render = () => {
      const b = utf8(input.value);
      const chars = Array.from(input.value)
        .map((c) => `<tr><td>${esc(c)}</td><td><code>U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}</code></td><td><code>${hex(utf8(c), ' ')}</code></td><td><code>${Array.from(utf8(c), bin8).join(' ')}</code></td></tr>`)
        .join('');
      out.innerHTML = `<div class="kv"><span>عدد الأحرف</span><span>${Array.from(input.value).length}</span><span>عدد البايتات UTF-8</span><span>${b.length}</span>
        <span>hex</span><span class="hexline">${hex(b, ' ')}</span><span>Base64</span><span class="hexline">${b.length ? b64(b) : ''}</span></div>
        <div class="tbl-wrap"><table><thead><tr><th>الحرف</th><th>نقطة الترميز</th><th>بايتات UTF-8</th><th>البتات</th></tr></thead><tbody>${chars}</tbody></table></div>`;
    };
    input.addEventListener('input', render);
    render();
    return xorScene(root.querySelector('#xor-scene'));
  },
};
