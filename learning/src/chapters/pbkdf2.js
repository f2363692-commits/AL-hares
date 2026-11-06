import { head, sec, src, note, table, eq, tx, lab, chamber, procon, steps, code, $, busy } from '../lib/ui.js';
import { utf8, hex, concat, u32be, xor, randomBytes } from '../lib/bytes.js';
import { deriveKey } from '../lib/alharis.js';
import { pbkdf2Scene } from '../scenes/pbkdf2helix.js';

async function hmac(keyBytes, data) {
  const k = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

export default {
  id: 'pbkdf2',
  title: 'PBKDF2',
  en: 'KDF',
  group: 'crypto',
  keywords: 'pbkdf2 hmac salt iterations كلمة مرور اشتقاق brute force pbes2',
  html: () => `
  ${head('التشفير · الفصل 6', 'PBKDF2-HMAC-SHA-256: من كلمة مرور إلى مفتاح', 'Password-Based Key Derivation Function 2 — NIST SP 800-132', 'كلمة المرور ليست مفتاحًا: قصيرة ومتوقعة. PBKDF2 يحوّلها إلى مفتاح 256 بت، ويجعل كل تخمين يكلّف 100,000 عملية HMAC. يحمي المفتاح الخاص والحاويات والإخفاء بكلمة مرور.', src('doc', '§2.1.1.6, Eq. 2.1.4, FR-02, FR-22'))}

  ${sec('def', 'التعريف والمشكلة', 1, `
    <p><b>دالة اشتقاق المفتاح من كلمة مرور <span class="en">Password-Based KDF</span></b> تأخذ كلمة مرور وقيمة عشوائية (salt) وعدد تكرارات، وتُخرج مفتاحًا بالطول المطلوب.</p>
    <p><b>المشكلتان اللتان تحلهما:</b></p>
    <ol><li><b>طول المفتاح:</b> AES-256 يحتاج 32 بايت عشوائية تمامًا، وكلمة المرور «Haris2026» 9 بايت متوقعة.</li>
    <li><b>التخمين:</b> لو كان المفتاح = SHA-256(كلمة المرور) لجرّب المهاجم مليارات الكلمات في الثانية على GPU. PBKDF2 يكرر HMAC آلاف المرات فيضرب كلفة كل تخمين في عدد التكرارات ${tx('c')}.</li></ol>
    ${table(['المعامل', 'القيمة في الحارس', 'الغرض'], [
      ['الدالة الشبه عشوائية PRF', 'HMAC-SHA-256', 'خلط كلمة المرور بكل تكرار'],
      ['salt', '16 بايت عشوائية لكل عملية', 'يمنع الجداول المحسوبة مسبقًا (Rainbow tables)، ويجعل كلمة المرور نفسها تعطي مفتاحًا مختلفًا لكل حاوية'],
      ['التكرارات c', '<b>100,000</b> (تُكتب في الترويسة u32)', 'إبطاء كل تخمين'],
      ['dkLen', '32 بايت (256 بت)', 'مفتاح AES-256 مباشرة'],
    ])}`)}

  ${sec('math', 'الأساس الرياضي: HMAC ثم سلسلة التكرارات', 3, `
    <p><b>HMAC</b> يحوّل دالة تجزئة إلى «MAC بمفتاح» آمن، مع مقاومة لهجوم تمديد الطول:</p>
    ${eq('\\mathrm{HMAC}(K, m) = H\\big((K\' \\oplus \\mathrm{opad}) \\,\\|\\, H((K\' \\oplus \\mathrm{ipad}) \\,\\|\\, m)\\big)', [['K\'', 'المفتاح محشوًّا إلى 64 بايت (كتلة SHA-256)'], ['\\mathrm{ipad}', 'البايت 0x36 مكررًا 64 مرة'], ['\\mathrm{opad}', 'البايت 0x5c مكررًا 64 مرة']])}
    <p>في PBKDF2 تكون كلمة المرور هي مفتاح HMAC، وكل كتلة ناتج ${tx('T_i')} (32 بايت) تُحسب هكذا:</p>
    ${eq('\\begin{aligned} U_1 &= \\mathrm{HMAC}(P,\\; S \\,\\|\\, \\mathrm{INT}_{32}(i)) \\\\ U_j &= \\mathrm{HMAC}(P,\\; U_{j-1}), \\quad j = 2..c \\\\ T_i &= U_1 \\oplus U_2 \\oplus \\cdots \\oplus U_c \\end{aligned}', [['P', 'كلمة المرور (بايتات UTF-8)'], ['S', 'salt'], ['\\mathrm{INT}_{32}(i)', 'رقم الكتلة 4 بايت Big-Endian؛ للحارس كتلة واحدة i=1 لأن 32 بايت = ناتج SHA-256'], ['c', 'عدد التكرارات = 100,000']])}
    ${eq('K = \\mathrm{PBKDF2}(\\mathrm{HMAC\\text{-}SHA256},\\; P,\\; S,\\; c = 100000,\\; dkLen = 256)', [], 'المعادلة (2.1.4) في التوثيق')}
    <p><b>لماذا XOR كل U وليس الأخير فقط؟</b> حتى لا يستطيع المهاجم اختصار السلسلة: كل تكرار يساهم في الناتج، فلا بد من حساب كل الـ ${tx('c')}. وكل تكرار يعتمد على السابق، فلا يمكن توزيع تكرارات التخمين الواحد على أنوية متوازية.</p>
    ${eq('\\text{الوقت المتوقع للكسر} \\approx \\frac{|\\Sigma|^{L}}{2} \\times t_{\\text{guess}}', [['|\\Sigma|', 'حجم أبجدية كلمة المرور'], ['L', 'طولها'], ['t_{\\text{guess}}', 'زمن اشتقاق واحد بـ c تكرار']], 'كلفة البحث الشامل')}`)}

  ${sec('scene', 'المشهد: حلزون التكرارات', 2, `
    ${chamber('pb-scene', 'سلسلة HMAC المتراكمة', {
      controls: `<label>التكرارات <select data-act="it"><option value="1000">1,000</option><option value="10000">10,000</option><option value="100000" selected>100,000 (الحارس)</option><option value="600000">600,000</option><option value="1000000">1,000,000</option></select></label><button data-act="salt">salt جديد</button>`,
      simplification: 'كل حلقة تمثل مجموعة من التكرارات (المقياس لوغاريتمي)؛ ألوانها مشتقة من بايتات salt الحقيقية',
    })}`)}

  ${sec('lab', 'المختبر: سلسلة U بيدك، ثم الزمن والكلفة', 2, `
    ${lab('pb-chain', 'احسب U₁ … U_c يدويًا وقارن مع WebCrypto', `
      <div class="row"><div class="field grow"><label>كلمة المرور</label><input id="pb-pw" type="text" value="password"></div><div class="field grow"><label>salt (نص)</label><input id="pb-salt" type="text" value="salt"></div>
      <label class="field">c <input id="pb-c" type="number" min="1" max="2000" value="2"></label><button class="btn" id="pb-run">احسب</button></div>
      <div id="pb-chain-out" class="out"></div>
      <p style="font-size:14px;color:var(--muted)">المتجه المعياري: password / salt / c=1 ← 120fb6cf… (مثبت في خطة المشروع 1.1 وفي اختبار النواة).</p>`)}
    ${lab('pb-time', 'كم يكلّف تخمين واحد على جهازك؟', `
      <div class="row"><label class="field">التكرارات <select id="pt-it"><option>10000</option><option selected>100000</option><option>600000</option><option>1000000</option></select></label><button class="btn" id="pt-run">قِس</button></div>
      <div class="row"><label class="field">طول كلمة المرور <input id="pt-len" type="number" min="4" max="20" value="8"></label>
      <label class="field">الأبجدية <select id="pt-cs"><option value="10">أرقام فقط (10)</option><option value="26">حروف إنجليزية صغيرة (26)</option><option value="62" selected>حروف + أرقام (62)</option><option value="94">كل الرموز المطبوعة (94)</option></select></label></div>
      <div id="pt-out" class="out">اضغط «قِس».</div>`)}`)}

  ${sec('alharis', 'PBKDF2 داخل الحارس: ثلاثة مواضع', 1, `
    ${table(['الموضع', 'الصيغة', 'ما يُشفّر بالمفتاح المشتق', 'المصدر'], [
      ['المفتاح الخاص RSA (FR-02)', 'PKCS#8 المشفّر <code>ENCRYPTED PRIVATE KEY</code>، مخطط PBES2', 'DER المفتاح الخاص بـ AES-256-CBC (IV 16 بايت عشوائي)', src('code', 'keys.rs: private_to_encrypted_pem')],
      ['الحاوية بكلمة مرور (FR-22)', 'الترويسة: mode=1 · iterations u32 · salt 16', 'المقاطع بـ AES-256-GCM', src('code', 'sealed.rs: begin')],
      ['الإخفاء بكلمة مرور', 'نفس الكتلة المختومة <code>ALH1</code>', 'الحمولة بـ AES-256-GCM', src('code', 'stego/mod.rs: Frame::seal')],
    ])}
    ${code(`Protection::Password(password) => {
    let salt = random_bytes::<16>();
    out.push(MODE_PASSWORD);
    out.extend_from_slice(&PBKDF2_ITERATIONS.to_be_bytes());   // u32 = 100000
    out.extend_from_slice(&salt);
    derive_key(password, &salt, PBKDF2_ITERATIONS)              // Zeroizing<[u8; 32]>
}
// ... وعند الفتح:
if !(MIN_ITER..=MAX_ITER).contains(&iterations) {   // [10,000 .. 10,000,000]
    return Err(HarisError::InvalidFormat);
}`, 'haris_core/src/sealed.rs')}
    ${note('key', 'لماذا يُقرأ عدد التكرارات من الملف وله حدود؟', `<p>كتابته في الترويسة تتيح رفعه مستقبلًا دون كسر الحاويات القديمة (NFR-11). لكن الاشتقاق يحدث <b>قبل</b> التحقق من وسم GCM، فلو قبلنا أي رقم لاستطاع مهاجم وضع 4 مليارات تكرار فيتجمد الجهاز عند الفتح (حجب خدمة)، أو 1 تكرار فيضعف الحماية لملف يصنعه هو. الحدود [10k, 10M] تغلق الطرفين، وبما أن الترويسة داخل AAD فأي تعديل عليها يُكشف بعد الاشتقاق ${src('code', 'crypto.rs: MIN_ITER/MAX_ITER')}.</p>`)}
    ${note('warn', 'نقطة يجب أن تعرفها قبل اللجنة: NFR-05', `<p>التوثيق يطلب أن يستغرق PBKDF2 بـ 100k بين 0.2 و0.8 ثانية. القياس الفعلي في <code>nfr05_performance</code> على جهاز التطوير: <b>0.011 ثانية</b> ${src('test', 'cargo test --release --test nfr')}. أي أن الحد الأعلى متحقق (لا يعيق المستخدم)، أما الحد الأدنى فلا يتحقق على المعالجات الحديثة ذات تعليمات SHA. الاختبار يفرض الحد الأعلى فقط عمدًا، والـ README يذكر ذلك. الإجابة المقترحة: «عدد التكرارات مثبت في التوثيق بـ 100,000؛ والزمن نتيجة لسرعة العتاد؛ والصيغة تخزّن العدد في الترويسة فيمكن رفعه — مثلًا إلى 600,000 التي توصي بها OWASP لـ PBKDF2-HMAC-SHA256 — دون كسر أي ملف قديم.» ${src('extra', 'OWASP Password Storage')}</p>`)}`)}

  ${sec('cmp', 'المميزات والعيوب والبدائل', 2, `
    ${procon(['معيار NIST SP 800-132 وجزء من PKCS#5، متاح في كل مكتبة', 'المعاملات (salt، التكرارات) مخزّنة مع البيانات فيمكن تغييرها لاحقًا', 'متسلسل: لا يمكن تسريع التخمين الواحد بالتوازي'], ['لا يحتاج ذاكرة: GPU وASIC تنفّذ ملايين التخمينات المتوازية (كل تخمين مستقل) بكلفة رخيصة', 'الحماية تساوي قوة كلمة المرور في النهاية', 'لا استرجاع لكلمة منسية (قرار تصميم §3.15.1)'])}
    ${table(['البديل', 'الفكرة', 'لماذا لم يُختر'], [
      ['Argon2id (RFC 9106)', 'صعب الذاكرة <span class="en">memory-hard</span>: كل تخمين يحتاج عشرات MB، فيُبطئ GPU', 'الأقوى اليوم، لكنه ليس ضمن معايير NIST المعتمدة في التوثيق، وPKCS#8 القياسي يدعم PBES2 لا Argon2'],
      ['scrypt', 'صعب الذاكرة أيضًا', 'السبب نفسه'],
      ['bcrypt', 'مصمم لتخزين كلمات المرور', 'ناتجه 184 بت وليس دالة اشتقاق مفاتيح عامة'],
      ['SHA-256(كلمة المرور)', 'تجزئة واحدة', 'سريع جدًا، وبلا salt يسمح بالجداول المسبقة: مرفوض'],
    ])}`)}
  `,
  mount(root) {
    const scene = pbkdf2Scene(root.querySelector('#pb-scene'));
    let sceneSalt = randomBytes(16);
    async function rebuild() {
      const it = Number(root.querySelector('[data-act="it"]').value);
      scene?.build(it, sceneSalt);
      const k = await deriveKey('Haris2026', sceneSalt, it);
      scene?.setKey(hex(k));
    }
    root.querySelector('#pb-scene .ctrl').addEventListener('change', rebuild);
    root.querySelector('#pb-scene .ctrl').addEventListener('click', (e) => {
      if (e.target.dataset?.act === 'salt') {
        sceneSalt = randomBytes(16);
        rebuild();
      }
    });
    rebuild();

    $(root, '#pb-run').addEventListener('click', (e) =>
      busy(e.target, async () => {
        const P = utf8($(root, '#pb-pw').value);
        const S = utf8($(root, '#pb-salt').value);
        const c = Math.max(1, Math.min(2000, Number($(root, '#pb-c').value) || 1));
        let U = await hmac(P, concat(S, u32be(1)));
        let T = U;
        const rows = [`<tr><td>U₁ = HMAC(P, S‖00000001)</td><td class="hexline">${hex(U)}</td></tr>`];
        for (let j = 2; j <= c; j++) {
          U = await hmac(P, U);
          T = xor(T, U);
          if (j <= 5 || j === c) rows.push(`<tr><td>U${j}</td><td class="hexline">${hex(U)}</td></tr>`);
          else if (j === 6) rows.push('<tr><td>…</td><td></td></tr>');
        }
        const ref = await deriveKey(P, S, c);
        $(root, '#pb-chain-out').innerHTML = `<div class="tbl-wrap"><table><tbody>${rows.join('')}</tbody></table></div>
          <div class="kv"><span>T = ⊕ U</span><span class="hexline k-key">${hex(T)}</span><span>WebCrypto deriveBits</span><span class="hexline">${hex(ref)} ${hex(ref) === hex(T) ? '<b class="k-tag">✓ متطابق</b>' : '<b class="k-fail">✗</b>'}</span></div>`;
      }),
    );

    $(root, '#pt-run').addEventListener('click', (e) =>
      busy(e.target, async () => {
        const it = Number($(root, '#pt-it').value);
        const salt = randomBytes(16);
        await deriveKey('warmup', salt, 1000);
        const t0 = performance.now();
        await deriveKey('كلمة مرور للقياس', salt, it);
        const t = (performance.now() - t0) / 1000;
        const len = Number($(root, '#pt-len').value);
        const cs = Number($(root, '#pt-cs').value);
        const space = cs ** len;
        const seconds = (space / 2) * t;
        const years = seconds / (365.25 * 24 * 3600);
        const fmt = (y) => (y > 1e6 ? y.toExponential(2) : y.toLocaleString('ar', { maximumFractionDigits: 1 }));
        $(root, '#pt-out').innerHTML = `<div class="stats"><div class="stat">${(t * 1000).toFixed(1)} ms<small>زمن اشتقاق واحد بـ ${it.toLocaleString('en-US')} تكرار في هذا المتصفح</small></div>
          <div class="stat">${Math.round(1 / t).toLocaleString('en-US')}<small>تخمين في الثانية على نواة واحدة هنا</small></div>
          <div class="stat">${fmt(years)} سنة<small>متوسط البحث الشامل لـ ${cs}^${len} = ${space.toExponential(2)} احتمال، بهذه السرعة</small></div></div>
          <p style="font-size:14px;margin:6px 0 0">المهاجم الحقيقي يوزّع التخمينات على آلاف أنوية GPU، فاقسم الرقم الأخير على عدد الأنوية المتوازية التي تفترضها. هذا بالضبط سبب أن طول كلمة المرور أهم من عدد التكرارات: كل حرف إضافي يضرب الكلفة في ${cs}، بينما مضاعفة التكرارات تضربها في 2 فقط.</p>`;
      }),
    );
    return () => scene?.dispose();
  },
};
