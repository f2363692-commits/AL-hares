// بطاقة «حاسبة السعة» المختصرة لخطوة فحص السعة في الركيزة الثانية.
// المعادلات من النواة: capacity_png / capacity_wav / capacity_avi و MIN_OVERHEAD في stego/mod.rs.
// السعة بالبايت = (عدد المقاعد ÷ 8) − 61، والمقعد مكان يحمل بتًا واحدًا.

// العدّاد 4 + الختم بكلمة مرور 54 + ترويسة الحمولة 3
export const OVERHEAD = 4 + 54 + 3;
const cap = (seats) => Math.max(0, Math.floor(seats / 8) - OVERHEAD);
const KB = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(2)} ميجابايت` : `${(b / 1024).toFixed(1)} كيلوبايت`);

const TAIL = [['عدد البايتات', 'عدد البتات ÷ 8 (البايت = 8 بت)'], ['السعة', 'عدد البايتات − حجم الترويسة (61 بايت)']];

const KINDS = {
  png: {
    tab: 'PNG',
    line: 'كل بكسل = 3 مقاعد (R G B)',
    seat: ['R', 'G', 'B'],
    formula: 'السعة = (العرض × الارتفاع × عدد القنوات) ÷ 8 − حجم الترويسة',
    input: { label: 'الصورة', min: 360, max: 2160, step: 180, v: 1080, fmt: (h) => `${Math.round((h * 16) / 9)}×${h}` },
    seats: (h) => Math.round((h * 16) / 9) * h * 3,
    work: [['عدد البكسلات', 'العرض × الارتفاع'], ['عدد البتات', 'عدد البكسلات × عدد القنوات (R G B = 3)'], ...TAIL],
  },
  wav: {
    tab: 'WAV',
    line: 'كل عيّنة 16 بت، ونغيّر آخر بت من اليمين فقط = مقعد واحد',
    seat: ['1', '0', '1', '1', '0', '0', '1', '0'],
    sample: true,
    formula: 'السعة = (المدة × معدل العيّنات × عدد القنوات) ÷ 8 − حجم الترويسة',
    input: { label: 'المدة', min: 5, max: 300, step: 5, v: 60, fmt: (s) => `${s} ث` },
    seats: (s, ch) => s * 44100 * ch,
    work: [['عدد العيّنات', 'المدة بالثواني × معدل العيّنات × عدد القنوات (أحادي 1، ستيريو 2)'], ['عدد البتات', 'عدد العيّنات (آخر بت من كل عيّنة 16 بت)'], ...TAIL],
  },
  avi: {
    tab: 'AVI',
    line: 'كل بايت إطار غير مضغوط = مقعد',
    seat: ['0', '1', '1', '0', '1', '0', '0', '1'],
    formula: 'السعة = (عرض الإطار × ارتفاعه × 3 × عدد الإطارات) ÷ 8 − حجم الترويسة',
    input: { label: 'إطارات 320×240', min: 10, max: 600, step: 10, v: 100, fmt: (f) => `${f} إطار` },
    seats: (f) => 320 * 240 * 3 * f,
    work: [['بايتات الإطار', 'عرض الإطار × ارتفاعه × 3 (بكسل 24 بت)'], ['عدد البتات', 'بايتات الإطار × عدد الإطارات (آخر بت من كل بايت)'], ...TAIL],
  },
  text: {
    tab: 'نص · Polyglot',
    line: 'بلا حد: النص يكبر بمحارف خفية، وPolyglot يُلحق بالصورة',
    seat: ['1', '1', '0', '1', '0', '0', '1', '0'],
    formula: 'السعة: بلا حد من الحامل',
    input: null,
    seats: () => Infinity,
    work: [['حجم النص الناتج', 'النص الأصلي + (حجم الكتلة × 8 محارف خفية)'], ['حجم ملف Polyglot', 'حجم الصورة + حجم الكتلة + 8 بايت']],
  },
};

// عيّنة WAV من 16 بت (القيمة 1000): يتغير البت الأخير من اليمين فقط بين 0 و1، أي ±1 من 65,536
const SAMPLE = `<div class="sample" dir="ltr">${'000000111110100'.split('').map((b, i) => `<i${i % 4 === 3 ? ' class="gap"' : ''}>${b}</i>`).join('')}<i class="lsb"></i></div>
  <p class="sample-note">عيّنة 16 بت: 1000 ↔ 1001 — التغيير 1 من 65,536 فلا تسمعه الأذن</p>`;

/** يضيف البطاقة إلى الغرفة؛ show(true/false) يظهرها أو يخفيها. */
export function capacityCard(el, walk = null) {
  const box = document.createElement('div');
  box.className = 'capcard';
  box.hidden = true;
  box.innerHTML = `<header><b>حاسبة السعة</b><button class="x" aria-label="إغلاق">×</button></header>
    <nav>${Object.entries(KINDS).map(([k, d], i) => `<button data-k="${k}" aria-pressed="${i === 0}">${d.tab}</button>`).join('')}</nav>
    <div class="body"></div>`;
  el.appendChild(box);
  const body = box.querySelector('.body');
  const state = { kind: 'png', ch: 2, v: Object.fromEntries(Object.entries(KINDS).map(([k, d]) => [k, d.input?.v])) };

  function build() {
    const d = KINDS[state.kind];
    const seats = Array.from({ length: 8 }, (_, i) => `<i class="seat">${d.seat[i % d.seat.length]}</i>`).join('');
    body.innerHTML = `<p class="line">${d.line}</p>
      ${d.sample ? SAMPLE : ''}
      <div class="byte"><span>${seats}</span><em>8 مقاعد = بايت</em></div>
      ${d.sample ? `<div class="chan"><button data-ch="1" aria-pressed="${state.ch === 1}">أحادي</button><button data-ch="2" aria-pressed="${state.ch === 2}">ستيريو</button></div>` : ''}
      ${d.input ? `<label>${d.input.label} <b data-o dir="ltr"></b><input type="range" min="${d.input.min}" max="${d.input.max}" step="${d.input.step}" value="${state.v[state.kind]}"></label>` : ''}
      <p class="formula">${d.formula}</p>
      <table class="work">${d.work.map(([a, b]) => `<tr><td>${a}</td><td>= ${b}</td></tr>`).join('')}</table>
      <p class="room"></p>
      ${Number.isFinite(d.seats(state.v[state.kind], state.ch)) ? `<details class="why61"><summary>لماذا − 61؟</summary><p>بايتات ثابتة تُضاف لكل سر قبل إخفائه (MIN_OVERHEAD في الكود):</p>
        <table><tr><td>عدّاد الطول</td><td>4</td></tr><tr><td>ALH1 · الإصدار · الوضع</td><td>4 + 1 + 1</td></tr><tr><td>عدد التكرارات · الملح</td><td>4 + 16</td></tr><tr><td>nonce · وسم GCM</td><td>12 + 16</td></tr><tr><td>نوع الحمولة · طول الاسم</td><td>1 + 2</td></tr><tr><th>المجموع</th><th>61</th></tr></table>
        <p>ثابت مع كلمة المرور وسر نصي. اسم الملف يضيف بايتاته، ومفتاح المستلم يضيف نحو 270 بايتًا (بصمة 32 + المفتاح المغلّف 256 + طوله 2، بدل التكرارات والملح).</p></details>` : ''}
      ${state.kind === 'png' ? '<button class="walk-open">شرح الإخفاء في الصورة خطوة بخطوة ◂</button>' : ''}`;
    update();
  }

  // تتحدث القيم فقط حتى لا ينقطع سحب المنزلق
  function update() {
    const d = KINDS[state.kind];
    const v = state.v[state.kind];
    const n = d.seats(v, state.ch);
    const room = Number.isFinite(n) ? cap(n) : Infinity;
    const o = body.querySelector('[data-o]');
    if (o) o.textContent = d.input.fmt(v);
    body.querySelector('.room').innerHTML = `السعة ≈ <b>${Number.isFinite(room) ? KB(room) : 'بلا حد'}</b>`;
  }

  box.addEventListener('input', (e) => {
    if (e.target.type !== 'range') return;
    state.v[state.kind] = Number(e.target.value);
    update();
  });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('nav button');
    if (b) {
      state.kind = b.dataset.k;
      box.querySelectorAll('nav button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      build();
    }
    const c = e.target.closest('[data-ch]');
    if (c) {
      state.ch = Number(c.dataset.ch);
      box.querySelectorAll('[data-ch]').forEach((x) => x.setAttribute('aria-pressed', String(x === c)));
      update();
    }
    if (e.target.closest('.walk-open')) walk?.open();
    if (e.target.closest('.x')) box.hidden = true;
  });
  // لا تنتقل الشرائح بالأسهم أثناء تحريك المنزلق
  box.addEventListener('keydown', (e) => e.stopPropagation());
  build();
  return {
    show(on) { box.hidden = !on; },
    toggle() { box.hidden = !box.hidden; },
    dispose() { box.remove(); },
  };
}
