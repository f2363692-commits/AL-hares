// بطاقة «حاسبة السعة» المختصرة لخطوة فحص السعة في الركيزة الثانية.
// المعادلات من النواة: capacity_png / capacity_wav / capacity_avi و MIN_OVERHEAD في stego/mod.rs.
// السعة بالبايت = (عدد المقاعد ÷ 8) − 61، والمقعد مكان يحمل بتًا واحدًا.

// العدّاد 4 + الختم بكلمة مرور 54 + ترويسة الحمولة 3
export const OVERHEAD = 4 + 54 + 3;
const cap = (seats) => Math.max(0, Math.floor(seats / 8) - OVERHEAD);
const KB = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(2)} ميجابايت` : `${(b / 1024).toFixed(1)} كيلوبايت`);

const KINDS = {
  png: {
    tab: 'PNG',
    line: 'كل بكسل = 3 مقاعد (R G B)',
    seat: ['R', 'G', 'B'],
    formula: 'العرض × الارتفاع × 3 ÷ 8 − 61',
    input: { label: 'الصورة', min: 360, max: 2160, step: 180, v: 1080, fmt: (h) => `${Math.round((h * 16) / 9)}×${h}` },
    seats: (h) => Math.round((h * 16) / 9) * h * 3,
  },
  wav: {
    tab: 'WAV',
    line: 'كل عيّنة صوت = مقعد واحد',
    seat: ['1', '0', '1', '1', '0', '0', '1', '0'],
    formula: 'الثواني × 44,100 × 2 ÷ 8 − 61',
    input: { label: 'المدة (ستيريو)', min: 5, max: 300, step: 5, v: 60, fmt: (s) => `${s} ث` },
    seats: (s) => s * 44100 * 2,
  },
  avi: {
    tab: 'AVI',
    line: 'كل بايت إطار غير مضغوط = مقعد',
    seat: ['0', '1', '1', '0', '1', '0', '0', '1'],
    formula: 'بايتات الإطارات ÷ 8 − 61',
    input: { label: 'إطارات 320×240', min: 10, max: 600, step: 10, v: 100, fmt: (f) => `${f} إطار` },
    seats: (f) => 320 * 240 * 3 * f,
  },
  text: {
    tab: 'نص · Polyglot',
    line: 'بلا حد: النص يكبر بمحارف خفية، وPolyglot يُلحق بالصورة',
    seat: ['1', '1', '0', '1', '0', '0', '1', '0'],
    formula: '—',
    input: null,
    seats: () => Infinity,
  },
};

/** يضيف البطاقة إلى الغرفة؛ show(true/false) يظهرها أو يخفيها. */
export function capacityCard(el) {
  const box = document.createElement('div');
  box.className = 'capcard';
  box.hidden = true;
  box.innerHTML = `<header><b>حاسبة السعة</b><button class="x" aria-label="إغلاق">×</button></header>
    <nav>${Object.entries(KINDS).map(([k, d], i) => `<button data-k="${k}" aria-pressed="${i === 0}">${d.tab}</button>`).join('')}</nav>
    <div class="body"></div>`;
  el.appendChild(box);
  const body = box.querySelector('.body');
  const state = { kind: 'png', v: Object.fromEntries(Object.entries(KINDS).map(([k, d]) => [k, d.input?.v])) };

  function build() {
    const d = KINDS[state.kind];
    const seats = Array.from({ length: 8 }, (_, i) => `<i class="seat">${d.seat[i % d.seat.length]}</i>`).join('');
    body.innerHTML = `<p class="line">${d.line}</p>
      <div class="byte"><span>${seats}</span><em>8 مقاعد = بايت</em></div>
      ${d.input ? `<label>${d.input.label} <b data-o dir="ltr"></b><input type="range" min="${d.input.min}" max="${d.input.max}" step="${d.input.step}" value="${state.v[state.kind]}"></label>` : ''}
      <p class="formula">${d.formula}</p>
      <p class="room"></p>`;
    update();
  }

  // تتحدث القيم فقط حتى لا ينقطع سحب المنزلق
  function update() {
    const d = KINDS[state.kind];
    const v = state.v[state.kind];
    const room = Number.isFinite(d.seats(v)) ? cap(d.seats(v)) : Infinity;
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
