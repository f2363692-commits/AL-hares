import { head, sec, src, note, table, eq, tx, lab, chamber, procon, steps, code, $ } from '../lib/ui.js';
import { toyKey, modPow, egcd, modPowSteps, isPrime } from '../lib/rsatoy.js';
import { rsaRingScene } from '../scenes/rsaring.js';

export default {
  id: 'rsa',
  title: 'رياضيات RSA',
  en: 'RSA math',
  group: 'crypto',
  keywords: 'rsa prime factor euler totient modular inverse public private key',
  html: () => `
  ${head('التشفير · الفصل 7', 'RSA: الرياضيات قبل الحشو', 'Rivest–Shamir–Adleman — RFC 8017 (PKCS #1 v2.2)', 'مفتاح عام يقفل ولا يفتح، ومفتاح خاص يفتح. هذا الفصل يبني RSA بأعداد صغيرة تستطيع حسابها بيدك، ثم يشرح لماذا «RSA الخام» غير آمن، وهو ما يحتّم OAEP وPSS في الفصلين التاليين.', src('doc', '§2.1.1.4, §2.1.1.5, FR-01'))}

  ${sec('def', 'التعريف والمشكلة', 1, `
    <p><b>التشفير غير المتماثل <span class="en">asymmetric / public-key</span></b>: لكل مستخدم مفتاحان مرتبطان رياضيًا. العام ${tx('(n, e)')} يُنشر للجميع، والخاص ${tx('d')} لا يغادر الجهاز.</p>
    <p><b>المشكلة التي يحلها:</b> AES يحتاج أن يملك الطرفان المفتاح نفسه، فكيف ترسل مفتاح AES لشخص عبر واتساب دون أن يراه أحد؟ تقفله بمفتاحه العام، فلا يفتحه إلا هو. وبالعكس: ما توقّعه بمفتاحك الخاص يتحقق منه أي شخص بمفتاحك العام. هذان الاستخدامان (التغليف والتوقيع) هما ما يستخدمه الحارس ${src('doc', 'Table 2-1')}.</p>
    ${table(['طول المفتاح', 'الأمان المكافئ (NIST SP 800-57)', 'حجم الغلاف/التوقيع', 'في الحارس'], [
      ['2048 بت', '≈ 112 بت', '256 بايت', 'الافتراضي ' + src('code', 'keys.rs: generate')],
      ['3072 بت', '≈ 128 بت', '384 بايت', 'متاح'],
      ['4096 بت', '≈ 140+ بت', '512 بايت', 'متاح'],
      ['أقل من 2048', 'غير مقبول', '—', 'يُرفض عند الاستيراد ' + src('code', 'parse_public_pem')],
    ])}`)}

  ${sec('math', 'الأساس الرياضي خطوة بخطوة', 2, `
    ${steps([
      `اختر عددين أوليين كبيرين ${tx('p')} و${tx('q')} (لكل منهما 1024 بت في مفتاح 2048).`,
      `احسب ${tx('n = p \\cdot q')}، وهو جزء من المفتاح العام وطوله هو «طول المفتاح».`,
      `احسب دالة أويلر ${tx('\\varphi(n) = (p-1)(q-1)')}. معرفتها تتطلب معرفة ${tx('p')} و${tx('q')}.`,
      `اختر ${tx('e')} بحيث ${tx('\\gcd(e, \\varphi(n)) = 1')}. القيمة المعيارية ${tx('e = 65537 = 2^{16}+1')}: أولية، وتحقق سرعة الأس (17 عملية تربيع/ضرب فقط).`,
      `احسب ${tx('d = e^{-1} \\bmod \\varphi(n)')} بخوارزمية إقليدس الموسّعة. هذا هو السر.`,
    ])}
    ${eq('c = m^{e} \\bmod n, \\qquad m = c^{d} \\bmod n', [['m', 'الرسالة كعدد، 0 ≤ m < n'], ['c', 'النص المشفّر'], ['(n,e)', 'المفتاح العام'], ['d', 'المفتاح الخاص']])}
    <p><b>لماذا يعود الفك بالرسالة نفسها؟</b> لأن ${tx('ed \\equiv 1 \\pmod{\\varphi(n)}')} أي ${tx('ed = 1 + k\\varphi(n)')}، ومن مبرهنة أويلر ${tx('m^{\\varphi(n)} \\equiv 1 \\pmod n')} (حين ${tx('\\gcd(m,n)=1')}، وتثبت لكل m بمبرهنة الباقي الصيني):</p>
    ${eq('c^{d} = m^{ed} = m^{1 + k\\varphi(n)} = m \\cdot \\big(m^{\\varphi(n)}\\big)^{k} \\equiv m \\cdot 1^{k} = m \\pmod n', [])}
    <p><b>لماذا هو آمن؟</b> حساب ${tx('d')} يتطلب ${tx('\\varphi(n)')}، الذي يتطلب تحليل ${tx('n')} إلى ${tx('p \\cdot q')}. أفضل خوارزمية معروفة (غربال حقل الأعداد العام GNFS) تحتاج زمنًا دون أسي هائل لـ 2048 بت. أكبر عدد RSA حُلّل علنًا 829 بت (RSA-250، عام 2020) ${src('extra')}.</p>`)}

  ${sec('lab', 'المختبر والمشهد: RSA بأعداد صغيرة', 2, `
    ${lab('rsa-lab', 'ابنِ مفتاح RSA بيدك', `
      <div class="row">
        <label class="field">p <input id="r-p" type="number" value="11" min="3" max="997"></label>
        <label class="field">q <input id="r-q" type="number" value="13" min="3" max="997"></label>
        <label class="field">e <input id="r-e" type="number" value="7" min="3"></label>
        <label class="field">الرسالة m <input id="r-m" type="number" value="9" min="0"></label>
      </div>
      <div id="r-out" class="out"></div>`)}
    ${chamber('rsa-scene', 'حلقة الأعداد بباقي n', { simplification: 'أعداد صغيرة للفهم فقط؛ انقر أي نقطة لتشفيرها', hint: 'انقر نقطة لاختيار m · اسحب للتدوير' })}
    <p>لاحظ في الحلقة أن كل نقطة تذهب إلى نقطة واحدة ولا تتصادم نقطتان: ${tx('m \\mapsto m^e \\bmod n')} تبديل للأعداد. والمفتاح الخاص هو «التبديل المعاكس» الذي لا يُعرف إلا بمعرفة ${tx('p')} و${tx('q')}.</p>`)}

  ${sec('textbook', 'لماذا RSA الخام غير آمن', 2, `
    <p>RSA كما في المعادلة أعلاه يسمى «RSA الكتب المدرسية» <span class="en">textbook RSA</span>، وله ثلاث مشكلات قاتلة:</p>
    ${table(['المشكلة', 'المثال', 'الحل في الحارس'], [
      ['<b>حتمي</b>: الرسالة نفسها تعطي النص المشفّر نفسه دائمًا', 'المهاجم يشفّر «نعم» و«لا» بالمفتاح العام ويقارن', 'OAEP يضيف بذرة عشوائية: كل تغليف مختلف'],
      ['<b>قابل للتشكيل</b> <span class="en">malleable</span>', tx('c_1 c_2 = (m_1 m_2)^e \\bmod n') + ': ضرب نصين مشفّرين يضرب الرسالتين', 'OAEP يجعل أي تعديل يُفسد بنية الحشو فيُرفض'],
      ['<b>تزوير التوقيع</b> الخام', 'أي عدد ' + tx('s') + ' هو توقيع صالح للرسالة ' + tx('s^e \\bmod n'), 'PSS: يوقّع ملخصًا مُرمَّزًا ببنية لا يمكن إنتاجها عشوائيًا'],
      ['رسالة صغيرة مع e صغير', 'إن كان ' + tx('m^e < n') + ' فالجذر العادي يكشف m', 'الحشو يجعل m بطول n تقريبًا'],
    ])}
    <p>جرّب المختبر أعلاه: الرسالة نفسها تعطي النص نفسه في كل مرة، وضرب نصين مشفّرين يعطي تشفير حاصل ضرب الرسالتين (يظهر في المخرجات).</p>`)}

  ${sec('alharis', 'RSA داخل الحارس', 1, `
    ${code(`/// توليد زوج مفاتيح؛ الأطوال المقبولة 2048/3072/4096 فقط (FR-01).
pub fn generate(bits: u32) -> Result<RsaPrivateKey> {
    if !matches!(bits, 2048 | 3072 | 4096) { return Err(...) }
    RsaPrivateKey::new(&mut OsRng, bits as usize)   // e = 65537 افتراضيًا
}`, 'haris_core/src/keys.rs')}
    <ul>
      <li><b>زوج واحد لكل هوية</b> يُستخدم للتغليف (OAEP) وللتوقيع (PSS) معًا. انظر سؤال «فصل المفاتيح» في فصل المناقشة.</li>
      <li><b>المفتاح العام</b> يُصدَّر SPKI PEM (FR-03)، ويُستورد مع رفض أي طول أقل من 2048 (FR-04).</li>
      <li><b>المفتاح الخاص</b> لا يُخزّن صريحًا أبدًا: PKCS#8 مشفّر بـ PBES2 (FR-02)، ويُفتح مرة عند الدخول ويبقى في ذاكرة Rust كنوع معتم <code>UnlockedKey</code> لا يعبر إلى Dart ${src('code', 'api/session.rs')}.</li>
      <li><b>تنبيه أمني معروف:</b> مكتبة <code>rsa</code> عليها تنبيه RUSTSEC-2023-0071 (هجوم توقيت Marvin على فك التشفير). يخففه أن الفك يحدث محليًا على جهاز المستخدم، وليس خدمة يرسل لها المهاجم آلاف النصوص ويقيس الزمن ${src('code', 'README القيود')}.</li>
    </ul>`)}

  ${sec('cmp', 'المميزات والعيوب والبدائل', 2, `
    ${procon(['أقدم وأوسع خوارزمية مفتاح عام، مراجعة منذ 1977', 'تدعم التشفير والتوقيع بالزوج نفسه', 'صيغ PEM/PKCS#8 قياسية يفهمها أي برنامج'], ['بطيئة جدًا مقارنة بـ AES: لذلك تُغلّف مفتاحًا فقط', 'مفاتيح وتوقيعات كبيرة (256–512 بايت)', 'توليد مفتاح 4096 قد يستغرق ثوانٍ على الجوال', 'غير مقاومة للحاسوب الكمومي (خوارزمية Shor)'])}
    ${table(['البديل', 'المقارنة'], [
      ['ECC: X25519 للتبادل وEd25519 للتوقيع', 'أمان 128 بت بمفاتيح 32 بايت وسرعة أعلى بكثير. التوثيق اعتمد RSA-OAEP/PSS من RFC 8017.'],
      ['ML-KEM وML-DSA (FIPS 203/204)', 'معايير ما بعد الكم 2024. مراجع المشروع تناقش أطرًا هجينة لها (arXiv 2602.16922، 2604.06942) كعمل مستقبلي.'],
      ['ElGamal', 'تستخدمه إحدى الدراسات المراجَعة [11]؛ نص مشفّر بضعف الحجم، وأقل انتشارًا.'],
    ])}`)}
  `,
  mount(root) {
    const scene = rsaRingScene(root.querySelector('#rsa-scene'), ({ m }) => {
      $(root, '#r-m').value = m;
      render('none'); // النقر في المشهد اختار m بالفعل؛ لا نعيد الاختيار حتى لا تتكرر الدعوة
    });
    function render(rebuild = true) {
      const p = Number($(root, '#r-p').value);
      const q = Number($(root, '#r-q').value);
      const e = Number($(root, '#r-e').value);
      const k = toyKey(p, q, e);
      const out = $(root, '#r-out');
      if (!k.ok) {
        out.className = 'out bad';
        out.innerHTML = !isPrime(p) || !isPrime(q) ? 'p وq يجب أن يكونا أوليين ومختلفين.' : `e = ${e} لا يصلح: يجب أن يكون gcd(e, φ) = 1 و e &lt; φ = ${k.phi}.`;
        return;
      }
      if (k.n > 5000n) {
        out.className = 'out bad';
        out.textContent = 'اختر p وq أصغر حتى تبقى الحلقة مقروءة (n ≤ 5000).';
        return;
      }
      const m = BigInt(Math.max(0, Number($(root, '#r-m').value))) % k.n;
      const st = modPowSteps(m, k.e, k.n);
      const c = st.r;
      const back = modPow(c, k.d, k.n);
      const eg = egcd(k.e, k.phi);
      const m2 = 2n % k.n;
      const c2 = modPow(m2, k.e, k.n);
      out.className = 'out ok';
      out.innerHTML = `<div class="kv">
        <span>n = p·q</span><span>${p} × ${q} = <b>${k.n}</b></span>
        <span>φ(n)</span><span>(${p}−1)(${q}−1) = <b>${k.phi}</b></span>
        <span>d = e⁻¹ mod φ</span><span><b class="k-key">${k.d}</b> — تحقق: ${k.e}×${k.d} mod ${k.phi} = ${(k.e * k.d) % k.phi}</span>
        <span>إقليدس الموسّع</span><span class="ltr" style="font-family:var(--font-mono);font-size:13px">${eg.steps.map((s) => `${s.r0} = ${s.q}·${s.r1} + ${s.r0 - s.q * s.r1}`).join(' ; ')}</span>
        <span>التشفير</span><span>c = ${m}<sup>${k.e}</sup> mod ${k.n} = <b class="k-cipher">${c}</b></span>
        <span>التربيع والضرب</span><span class="ltr" style="font-family:var(--font-mono);font-size:13px">${st.steps.map((s) => `bit${s.i}=${s.bit}→r=${s.r}`).join('  ')}</span>
        <span>الفك</span><span>m = ${c}<sup>${k.d}</sup> mod ${k.n} = <b>${back}</b> ${back === m ? '<b class="k-tag">✓</b>' : ''}</span>
        <span>الحتمية</span><span>تشفير ${m} مرة أخرى يعطي ${modPow(m, k.e, k.n)} نفسه دائمًا</span>
        <span>قابلية التشكيل</span><span>c(${m}) × c(2) mod n = ${(c * c2) % k.n}، وتشفير ${(m * m2) % k.n} = ${modPow((m * m2) % k.n, k.e, k.n)} <b class="k-fail">متساويان</b></span></div>`;
      if (rebuild === true) scene?.build(k, Number(m));
      else if (rebuild === false) scene?.pick(Number(m));
    }
    ['#r-p', '#r-q', '#r-e'].forEach((s) => $(root, s).addEventListener('input', () => render(true)));
    $(root, '#r-m').addEventListener('input', () => render(false));
    render(true);
    return () => scene?.dispose();
  },
};
