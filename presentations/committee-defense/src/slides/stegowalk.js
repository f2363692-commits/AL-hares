// شرح الإخفاء في صورة PNG خطوة بخطوة (الركيزة الثانية).
// الصيغة مطابقة للنواة بايتًا ببايت:
//   الحمولة  : kind u8 · name_len u16 · name · data            (stego/mod.rs Payload::encode)
//   الختم    : ALH1 · ver · mode · iter u32 · salt 16 · nonce 12 · ciphertext · tag 16   (sealed.rs seal)
//   الإطار   : len u32 · الكتلة المختومة                        (stego/mod.rs Frame::seal)
//   الإخفاء  : كل بت (الأعلى أولًا) في آخر بت من R ثم G ثم B لكل بكسل، وAlpha لا تُلمس (png.rs embed)
// الملح والـ nonce والنص المشفر والوسم قيم مثال؛ في التطبيق عشوائية وتتغير في كل عملية.

const hex = (b) => b.toString(16).toUpperCase().padStart(2, '0');
const bin = (b) => b.toString(2).padStart(8, '0');

const SECRET = 'سر';
const PLAIN = [...new TextEncoder().encode(SECRET)]; // D8 B3 D8 B1
const PAYLOAD = [0x01, 0x00, 0x00, ...PLAIN]; // نوع = نص · طول الاسم = 0 · البيانات
const EX = (n, seed) => Array.from({ length: n }, (_, i) => (seed * (i + 7) * 37 + i * 101) & 0xff);
const SALT = EX(16, 3);
const NONCE = EX(12, 5);
const CT = EX(PAYLOAD.length, 11);
const TAG = EX(16, 13);
const ITER = [0x00, 0x01, 0x86, 0xa0]; // 100,000
const BLOB_LEN = 4 + 1 + 1 + 4 + 16 + 12 + CT.length + 16; // 61
const SEGS = [
  ['len', 'الطول', [0, 0, 0, BLOB_LEN], '#7f8c8d'],
  ['magic', 'ALH1', [0x41, 0x4c, 0x48, 0x31], '#5fbfc8'],
  ['ver', 'الإصدار', [0x01], '#5fbfc8'],
  ['mode', 'كلمة مرور', [0x01], '#5fbfc8'],
  ['iter', 'التكرارات', ITER, '#ab94ff'],
  ['salt', 'الملح', SALT, '#ab94ff'],
  ['nonce', 'nonce', NONCE, '#80b4ff'],
  ['ct', 'النص المشفر', CT, '#e6bb5c'],
  ['tag', 'الوسم', TAG, '#7fdc96'],
];
const FRAME = SEGS.flatMap((s) => s[2]);
const BITS = FRAME.flatMap((b) => bin(b).split('').map(Number));

// ثلاثة بكسلات من الغلاف (التاسع إلى الحادي عشر) تستقبل بتات البايت الرابع 0x3D
const COVER = [[200, 117, 54], [201, 120, 60], [199, 115, 57]];
const FIRST = 24; // رقم أول بت للبايت الرابع = رقم أول قناة
const CH = ['R', 'G', 'B'];

const boxes = (bytes, cls = '') => `<div class="sw-bytes ${cls}" dir="ltr">${bytes.map((b) => `<span>${hex(b)}</span>`).join('')}</div>`;
const bitrow = (b, hi = -1) => `<span class="sw-bits" dir="ltr">${bin(b).split('').map((x, i) => `<i${i === hi ? ' class="hi"' : ''}>${x}</i>`).join('')}</span>`;

function pixels(after) {
  return `<div class="sw-pixels" dir="ltr">${COVER.map((px, p) => {
    const vals = px.map((v, c) => {
      const k = p * 3 + c;
      const bit = k < 8 ? BITS[FIRST + k] : null;
      const nv = after && bit !== null ? (v & 0xfe) | bit : v;
      return { v, nv, bit, c };
    });
    const rgb = vals.map((x) => x.nv);
    return `<div class="px"><b style="background:rgb(${rgb.join(',')})">بكسل ${9 + p}</b>${vals.map((x) => `<div class="ch ch-${CH[x.c]}">
        <em>${CH[x.c]}</em>${bitrow(x.nv, 7)}<span class="num">${x.v}${after && x.nv !== x.v ? ` → <b>${x.nv}</b>` : after && x.bit !== null ? ' <span class="same">✓</span>' : ''}</span>
        ${x.bit !== null ? `<span class="put">بت ${x.bit}</span>` : '<span class="put off">—</span>'}</div>`).join('')}</div>`;
  }).join('')}</div>`;
}

const STEPS = [
  {
    t: 'السر: من حروف إلى بايتات',
    v: () => `<div class="sw-big">«${SECRET}»</div><div class="sw-arrow">UTF-8 ↓</div>${boxes(PLAIN)}
      <div class="sw-col" dir="ltr">${PLAIN.map((b) => `<div><code>${hex(b)}</code> = ${bitrow(b)}</div>`).join('')}</div>`,
    x: 'كل حرف يتحول إلى بايتات: «س» = D8 B3 و«ر» = D8 B1. <b>البت</b> رقم 0 أو 1، و<b>البايت</b> 8 بتات (قيمة من 0 إلى 255). السر هنا 4 بايتات = 32 بتًا.',
  },
  {
    t: 'تجهيز الحمولة',
    v: () => `<div class="sw-strip">${[['النوع: نص', [0x01], '#7f8c8d'], ['طول اسم الملف', [0, 0], '#7f8c8d'], ['البيانات', PLAIN, '#e6f1ee']].map(([l, b, c]) => `<div style="--c:${c}"><small>${l}</small>${boxes(b)}</div>`).join('')}</div>
      <p class="sw-sum">الحمولة = ${PAYLOAD.length} بايتات</p>`,
    x: 'تُضاف ثلاثة بايتات قبل السر: النوع (1 = نص، 2 = ملف، 3 = مجلد) وطول اسم الملف (0 للنص). ويمكن ضغط البيانات بـ gzip اختياريًا قبل التشفير.',
  },
  {
    t: 'اشتقاق المفتاح من كلمة المرور',
    v: () => `<div class="sw-flow"><span>كلمة المرور</span><span>+ ملح عشوائي 16 بايت</span><span class="op">PBKDF2-HMAC-SHA-256 × 100,000</span><span class="key">مفتاح 32 بايت = 256 بت</span></div>`,
    x: 'كلمة المرور لا تُستخدم مباشرة: تمر مئة ألف مرة على HMAC-SHA-256 مع ملح عشوائي، فيخرج مفتاح AES من 256 بتًا. الملح يُحفظ في الترويسة، والمفتاح لا يُحفظ أبدًا.',
  },
  {
    t: 'التشفير بـ AES-256-GCM',
    v: () => `<div class="sw-enc"><div><small>الحمولة (واضحة)</small>${boxes(PAYLOAD)}</div><div class="op">AES-256-GCM<br><small>المفتاح + nonce عشوائي 12 بايت</small></div>
      <div><small>النص المشفر (نفس الطول)</small>${boxes(CT, 'ct')}<small>+ وسم المصادقة 16 بايت</small>${boxes(TAG, 'tag')}</div></div>`,
    x: 'الحمولة (7 بايتات) تصبح 7 بايتات مشفرة لا معنى لها، ومعها <b>وسم</b> من 16 بايتًا يكشف أي تعديل. والترويسة كلها بيانات مرافقة (AAD)، فتغيير أي بايت فيها يُرفض أيضًا.',
  },
  {
    t: 'مخرج التشفير: الكتلة المختومة',
    v: () => `<div class="sw-strip wide">${SEGS.map(([, l, b, c]) => `<div style="--c:${c};flex:${Math.max(b.length, 2)}"><small>${l} · ${b.length}</small>${boxes(b)}</div>`).join('')}</div>
      <p class="sw-sum">${FRAME.length} بايت = ${BITS.length} بت ← هذا ما يدخل الإخفاء، لا السر نفسه</p>`,
    x: `الكتلة = عدّاد الطول 4 + الترويسة والوسم 54 + الحمولة ${PAYLOAD.length} = <b>${FRAME.length} بايتًا</b>. لذلك نطرح 61 في معادلة السعة (4 + 54 + 3 للترويسة). لا يوجد في الكود طريق للإخفاء دون هذا الختم (FR-13).`,
  },
  {
    t: 'من البايتات إلى بتات',
    v: () => `<div class="sw-col" dir="ltr"><div>البايت الرابع: <code>${hex(FRAME[3])}</code> = ${bitrow(FRAME[3])}</div></div>
      <div class="sw-arrow">↓ البت الأعلى أولًا</div><div class="sw-bitline" dir="ltr">${BITS.slice(0, 48).map((b, i) => `<i class="${i >= 24 && i < 32 ? 'hi' : ''}">${b}</i>`).join('')}<span>… ${BITS.length} بت</span></div>
      <p class="sw-sum">${BITS.length} بت ÷ 3 قنوات = ${Math.ceil(BITS.length / 3)} بكسلًا فقط من الصورة</p>`,
    x: `كل بايت يُفك إلى 8 بتات بدءًا من البت الأعلى. البتات ${FIRST + 1}–${FIRST + 8} (المظللة) هي البايت الرابع <code>${hex(FRAME[3])}</code>، وسنتابعها في الخطوة التالية.`,
  },
  {
    t: 'الإخفاء: آخر بت في كل قناة',
    v: () => `<div class="sw-two"><div><small>قبل</small>${pixels(false)}</div><div><small>بعد (✓ = البت كان مطابقًا فلم تتغير القيمة)</small>${pixels(true)}</div></div>`,
    x: 'كل بكسل فيه ثلاث قنوات: أحمر وأخضر وأزرق، وكل قناة رقم من 8 بتات. نستبدل <b>آخر بت من اليمين</b> فقط ببت من السر: القيمة تتغير بـ 1 على الأكثر أو تبقى كما هي. الترتيب: بكسل بعد بكسل، صفًا بعد صف، R ثم G ثم B؛ وقناة الشفافية لا تُلمس.',
  },
  {
    t: 'مخرج الإخفاء: صورة PNG جديدة',
    v: () => `<div class="sw-flow"><span>نفس الأبعاد</span><span>كل قناة ±1 على الأكثر</span><span class="op">حفظ PNG بلا فقد<br><small>ملف .tmp ثم إعادة تسمية</small></span><span class="key">صورة تبدو كما هي</span></div>
      <p class="sw-warn">أرسلها <b>ملفًا</b>: إرسالها «صورة» في تطبيق يعيد ضغطها فيمحو آخر بت.</p>`,
    x: 'الناتج ملف PNG جديد، والأصل لا يُلمس (NFR-10). العين لا تلحظ تغييرًا بمقدار 1 من 256 (PSNR فوق 40 ديسيبل، NFR-06). وPNG ضغطه بلا فقد، فتبقى البتات كما هي.',
  },
  {
    t: 'بعد الإخفاء: الاستخراج والتحقق',
    v: () => `<div class="sw-flow rev"><span>قراءة آخر بت من R G B</span><span>8 بتات ← بايت</span><span>أول 4 بايتات = الطول ${BLOB_LEN}</span><span>التحقق من ALH1</span>
      <span class="op">PBKDF2 بالملح ← المفتاح<br>GCM: الوسم سليم؟</span><span class="key">«${SECRET}»</span></div>
      <p class="sw-warn bad">أي بت تغيّر ← «كلمة مرور خاطئة أو بيانات معدّلة» ولا يظهر أي جزء من السر.</p>`,
    x: 'المستلم يعيد الطريق بالعكس: يقرأ آخر بت من القنوات بالترتيب نفسه، ويجمع كل 8 بتات في بايت، ويقرأ الطول، ويتحقق من العلامة ALH1، ثم يشتق المفتاح ويتحقق من الوسم قبل فك أي شيء.',
  },
];

/** طبقة الشرح فوق المشهد؛ open() يفتحها من الخطوة الأولى. */
export function stegoWalk(el) {
  const box = document.createElement('div');
  box.className = 'stegowalk';
  box.hidden = true;
  box.innerHTML = `<header><b>الإخفاء في الصورة خطوة بخطوة</b><span class="cnt"></span>
      <button data-w="prev">السابق</button><button data-w="next">التالي</button><button data-w="close" aria-label="إغلاق">×</button></header>
    <ol class="sw-nav">${STEPS.map((s, i) => `<li data-i="${i}">${s.t}</li>`).join('')}</ol>
    <div class="sw-view"></div><p class="sw-text"></p>`;
  el.appendChild(box);
  let i = 0;
  const go = (k) => {
    i = Math.max(0, Math.min(STEPS.length - 1, k));
    box.querySelector('.cnt').textContent = `${i + 1} / ${STEPS.length}`;
    box.querySelectorAll('.sw-nav li').forEach((li, n) => li.classList.toggle('on', n === i));
    box.querySelector('.sw-view').innerHTML = `<h4>${STEPS[i].t}</h4>${STEPS[i].v()}`;
    box.querySelector('.sw-text').innerHTML = STEPS[i].x;
  };
  box.addEventListener('click', (e) => {
    const w = e.target.closest('[data-w]')?.dataset.w;
    if (w === 'prev') go(i - 1);
    if (w === 'next') go(i + 1);
    if (w === 'close') box.hidden = true;
    const li = e.target.closest('.sw-nav li');
    if (li) go(Number(li.dataset.i));
  });
  // الأسهم داخل الشرح تتنقل بين خطواته، لا بين الشرائح
  box.addEventListener('keydown', (e) => e.stopPropagation());
  const onKey = (e) => {
    if (box.hidden) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); e.stopImmediatePropagation(); go(i + 1); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); e.stopImmediatePropagation(); go(i - 1); }
    else if (e.key === 'Escape') { e.stopImmediatePropagation(); box.hidden = true; }
  };
  window.addEventListener('keydown', onKey, true);
  go(0);
  return {
    open() { go(0); box.hidden = false; },
    toggle() { if (box.hidden) this.open(); else box.hidden = true; },
    dispose() { window.removeEventListener('keydown', onKey, true); box.remove(); },
  };
}
