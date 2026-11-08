// بطاقة «حاسبة السعة» لخطوة فحص السعة في الركيزة الثانية.
// المعادلات منقولة من النواة: png.rs وwav.rs وavi.rs (capacity_*) وMIN_OVERHEAD في stego/mod.rs.
// السعة بالبايت = (عدد «المقاعد» ÷ 8) − 61، والمقعد مكان يحمل بتًا واحدًا (آخر بت في قيمة).

// أقل زيادة تضيفها الصيغة: عدّاد الطول 4 + الختم بكلمة مرور 54 + ترويسة الحمولة 3 (FR-19)
export const OVERHEAD = 4 + 54 + 3;
const cap = (seats) => Math.max(0, Math.floor(seats / 8) - OVERHEAD);

const KB = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(2)} ميجابايت` : b >= 1024 ? `${(b / 1024).toFixed(1)} كيلوبايت` : `${b} بايت`);
const N = (x) => x.toLocaleString('en-US');

// لكل نوع: تشبيه، وما هو «المقعد»، ومدخلات، ودالة تحسب عدد المقاعد
const KINDS = {
  png: {
    tab: 'صورة PNG',
    story: 'كل بكسل حافلة صغيرة فيها <b>3 مقاعد</b>: الأحمر والأخضر والأزرق. يجلس في كل مقعد <b>بت واحد</b> مكان آخر بت في اللون، فلا تلحظ العين الفرق. قناة الشفافية لا تُلمس.',
    seat: ['R', 'G', 'B'],
    formula: 'العرض × الارتفاع × 3 ÷ 8 − 61',
    inputs: [{ id: 'w', label: 'العرض (بكسل)', min: 64, max: 4000, step: 16, v: 1920 }, { id: 'h', label: 'الارتفاع (بكسل)', min: 64, max: 3000, step: 16, v: 1080 }],
    seats: (v) => v.w * v.h * 3,
    show: (v) => `${N(v.w)} × ${N(v.h)} × 3 = <b>${N(v.w * v.h * 3)}</b> مقعدًا`,
  },
  wav: {
    tab: 'صوت WAV',
    story: 'الصوت سلسلة عيّنات، كل عيّنة رقم من 16 بتًا. نغيّر <b>آخر بت</b> في كل عيّنة، أي <b>مقعد واحد لكل عيّنة</b>؛ تغيير بهذا الصغر لا تسمعه الأذن. يُقبل PCM 16-bit فقط.',
    seat: ['1', '0', '1', '1', '0', '0', '1', '0'],
    formula: 'الثواني × معدل العيّنات × القنوات ÷ 8 − 61',
    inputs: [{ id: 's', label: 'المدة (ثانية)', min: 1, max: 300, step: 1, v: 60 }, { id: 'c', label: 'القنوات (1 أحادي · 2 ستيريو)', min: 1, max: 2, step: 1, v: 2 }],
    seats: (v) => v.s * 44100 * v.c,
    show: (v) => `${N(v.s)} × 44,100 × ${v.c} = <b>${N(v.s * 44100 * v.c)}</b> عيّنة`,
  },
  avi: {
    tab: 'فيديو AVI',
    story: 'الفيديو غير المضغوط صور متتالية. <b>كل بايت</b> من بايتات الإطارات مقعد لبت واحد، أي أن كل بكسل (24 بت) يعطي 3 مقاعد في كل إطار. الفيديو المضغوط مرفوض، لأن الضغط يمحو البتات.',
    seat: ['0', '1', '1', '0', '1', '0', '0', '1'],
    formula: 'بايتات كل الإطارات ÷ 8 − 61',
    inputs: [{ id: 'w', label: 'العرض (بكسل)', min: 64, max: 1280, step: 16, v: 320 }, { id: 'h', label: 'الارتفاع (بكسل)', min: 64, max: 720, step: 16, v: 240 }, { id: 'f', label: 'عدد الإطارات', min: 1, max: 600, step: 1, v: 100 }],
    seats: (v) => v.w * v.h * 3 * v.f,
    show: (v) => `${N(v.w)} × ${N(v.h)} × 3 × ${N(v.f)} ≈ <b>${N(v.w * v.h * 3 * v.f)}</b> بايت إطارات`,
  },
  text: {
    tab: 'نص · Polyglot',
    story: '<b>بلا حد من الحامل.</b> في النص يتحول كل بت إلى محرف لا يُرى (U+200B للصفر، وU+200C للواحد) بعد أول حرف، فيكبر الملف ولا يتغير ما يظهر للقارئ. وفي Polyglot تُلحق الكتلة المشفرة بعد نهاية صورة PNG كما هي.',
    seat: ['1', '1', '0', '1', '0', '0', '1', '0'],
    formula: 'النص: كل بايت سر = 8 محارف خفية (24 بايت UTF-8) · Polyglot: الصورة + الكتلة + 8 بايت',
    inputs: [],
    seats: () => Infinity,
    show: () => 'لا يُفحص سقف للسعة؛ الحد الوحيد حجم الملف الناتج',
  },
};

/** يضيف البطاقة إلى الغرفة؛ show(true/false) يظهرها أو يخفيها. */
export function capacityCard(el) {
  const box = document.createElement('div');
  box.className = 'capcard';
  box.hidden = true;
  box.innerHTML = `<header><b>حاسبة السعة</b><span>كم سرًا يتسع هذا الحامل؟</span><button class="x" aria-label="إغلاق">×</button></header>
    <nav>${Object.entries(KINDS).map(([k, d], i) => `<button data-k="${k}" aria-pressed="${i === 0}">${d.tab}</button>`).join('')}</nav>
    <div class="body"></div>`;
  el.appendChild(box);
  const body = box.querySelector('.body');
  const state = { kind: 'png', secret: 50 * 1024, v: {} };
  for (const [k, d] of Object.entries(KINDS)) state.v[k] = Object.fromEntries(d.inputs.map((x) => [x.id, x.v]));

  // يُبنى هيكل النوع مرة واحدة، ثم تتحدث القيم فقط حتى لا ينقطع سحب المنزلق
  function build() {
    const d = KINDS[state.kind];
    const v = state.v[state.kind];
    const seatsRow = Array.from({ length: 8 }, (_, i) => `<i class="seat">${d.seat[i % d.seat.length]}</i>`).join('');
    body.innerHTML = `<p class="story">${d.story}</p>
      <div class="byte"><span>${seatsRow}</span><em>8 مقاعد = بايت واحد من الكتلة المشفرة</em></div>
      ${d.inputs.map((x) => `<label>${x.label} <b data-o="${x.id}"></b><input type="range" data-i="${x.id}" min="${x.min}" max="${x.max}" step="${x.step}" value="${v[x.id]}"></label>`).join('')}
      <p class="calc"></p>
      <p class="formula">${d.formula}</p>
      <p class="room"></p>
      <label>حجم السر بعد التشفير <b data-o="s"></b><input type="range" data-s min="1024" max="${5 * 1048576}" step="1024" value="${state.secret}"></label>
      <div class="gauge"><span></span></div>
      <p class="verdict"></p>
      <p class="fine">الـ61 بايتًا: عدّاد الطول 4 + الختم بكلمة مرور 54 + ترويسة الحمولة 3. ومع مفتاح المستلم تزيد الكلفة بمقدار المفتاح المغلّف.</p>`;
    update();
  }

  function update() {
    const d = KINDS[state.kind];
    const v = state.v[state.kind];
    const seats = d.seats(v);
    const room = Number.isFinite(seats) ? cap(seats) : Infinity;
    const fits = state.secret <= room;
    const pct = Number.isFinite(room) ? Math.min(100, room ? (state.secret / room) * 100 : 100) : 4;
    for (const x of d.inputs) body.querySelector(`[data-o="${x.id}"]`).textContent = N(v[x.id]);
    body.querySelector('[data-o="s"]').textContent = KB(state.secret);
    body.querySelector('.calc').innerHTML = d.show(v);
    body.querySelector('.room').innerHTML = `السعة: <b>${Number.isFinite(room) ? `${N(room)} بايت (${KB(room)})` : 'بلا حد'}</b>`;
    const g = body.querySelector('.gauge');
    g.className = `gauge ${fits ? 'ok' : 'bad'}`;
    g.firstElementChild.style.width = `${pct.toFixed(1)}%`;
    const vd = body.querySelector('.verdict');
    vd.className = `verdict ${fits ? 'ok' : 'bad'}`;
    vd.textContent = fits ? '✓ يتسع — يبدأ الإخفاء' : '✗ لا يتسع — تتوقف العملية قبل أي تعديل، ويُقترح حامل أكبر أو Polyglot';
  }

  box.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.i) state.v[state.kind][t.dataset.i] = Number(t.value);
    else if ('s' in t.dataset) state.secret = Number(t.value);
    else return;
    update();
  });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('nav button');
    if (b) {
      state.kind = b.dataset.k;
      box.querySelectorAll('nav button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      build();
    }
    if (e.target.closest('.x')) box.hidden = true;
  });
  // لا تنتقل الشرائح بالأسهم أثناء تحريك المنزلقات
  box.addEventListener('keydown', (e) => e.stopPropagation());
  build();
  return {
    show(on) { box.hidden = !on; },
    toggle() { box.hidden = !box.hidden; },
    dispose() { box.remove(); },
  };
}
