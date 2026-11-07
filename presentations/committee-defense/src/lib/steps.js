// متحكم الخطوات المشترك لكل مشاهد الخوارزميات والمخططات:
// السابق · التالي · تشغيل/إيقاف · من البداية · فحص المرحلة الحالية، مع مزامنة قائمة الخطوات في اللوحة.
// المفاتيح (في main.js): ↓ الخطوة التالية · ↑ الخطوة السابقة.

/**
 * chamber: عنصر .chamber · steps: [{id, title, body, simplified?}]
 * onStep(i, step): يرسم المرحلة في المشهد ويعيد HTML للقيم الحقيقية (اختياري، قد يكون Promise)
 */
export function stepper(chamber, { steps, onStep, interval = 3600 }) {
  const bar = document.createElement('div');
  bar.className = 'stepbar';
  bar.innerHTML = `
    <button data-s="restart" title="العودة إلى أول خطوة">⟲ من البداية</button>
    <button data-s="prev" title="الخطوة السابقة (↑)">الخطوة السابقة</button>
    <button data-s="play" aria-pressed="false" title="تشغيل الخطوات تلقائيًا">▶ تشغيل</button>
    <button data-s="next" title="الخطوة التالية (↓)">الخطوة التالية</button>
    <span class="steplabel"></span>
    <button data-s="inspect" aria-pressed="false" title="فحص المرحلة الحالية وقيمها الحقيقية">فحص</button>`;
  const inspect = document.createElement('div');
  inspect.className = 'inspect';
  inspect.hidden = true;
  chamber.append(bar, inspect);

  let list = steps;
  let index = -1;
  let timer = 0;
  let detail = '';
  let token = 0;
  const label = bar.querySelector('.steplabel');
  const playBtn = bar.querySelector('[data-s="play"]');
  const inspectBtn = bar.querySelector('[data-s="inspect"]');

  // قائمة الخطوات في اللوحة اليسرى، إن وُجد لها مكان
  function syncPanel() {
    const host = document.querySelector('#panel [data-steps]');
    if (!host) return;
    host.innerHTML = list
      .map((s, i) => `<li class="${i === index ? 'on' : i < index ? 'done' : ''}" data-step="${i}"><b>${s.title}</b><span>${s.body}</span></li>`)
      .join('');
    host.querySelector('li.on')?.scrollIntoView({ block: 'nearest' });
  }

  function renderInspect() {
    const s = list[index];
    if (!s) return;
    inspect.innerHTML = `<div class="ihead">المرحلة ${index + 1} من ${list.length}</div><h4>${s.title}</h4><p>${s.body}</p>${detail || '<p class="muted">لا توجد قيم محسوبة لهذه المرحلة.</p>'}${s.simplified ? '<p class="simp-note">تبسيط تعليمي: انظر الملاحظة في الشريحة.</p>' : ''}`;
  }

  async function go(i) {
    const n = Math.max(0, Math.min(list.length - 1, i));
    index = n;
    const my = ++token;
    const s = list[n];
    label.innerHTML = `<b>${n + 1} / ${list.length}</b> ${s.title}`;
    syncPanel();
    detail = '';
    renderInspect();
    const out = await onStep?.(n, s);
    if (my !== token) return;
    detail = out || '';
    renderInspect();
  }

  function stopPlay() {
    clearInterval(timer);
    timer = 0;
    playBtn.setAttribute('aria-pressed', 'false');
    playBtn.textContent = '▶ تشغيل';
  }
  function play() {
    if (timer) return stopPlay();
    if (index >= list.length - 1) go(0);
    playBtn.setAttribute('aria-pressed', 'true');
    playBtn.textContent = '❚❚ إيقاف';
    timer = setInterval(() => {
      // Space (الإيقاف العام) يجمّد التشغيل التلقائي أيضًا
      if (globalThis.__alharisPaused) return;
      if (index >= list.length - 1) return stopPlay();
      go(index + 1);
    }, interval);
  }

  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    const a = b.dataset.s;
    if (a === 'next') { stopPlay(); go(index + 1); }
    if (a === 'prev') { stopPlay(); go(index - 1); }
    if (a === 'restart') { stopPlay(); go(0); }
    if (a === 'play') play();
    if (a === 'inspect') {
      inspect.hidden = !inspect.hidden;
      inspectBtn.setAttribute('aria-pressed', String(!inspect.hidden));
    }
  });
  const onPanelClick = (e) => {
    const li = e.target.closest('#panel [data-steps] [data-step]');
    if (li) { stopPlay(); go(Number(li.dataset.step)); }
  };
  document.addEventListener('click', onPanelClick);

  const api = {
    go,
    next: () => { stopPlay(); go(index + 1); },
    prev: () => { stopPlay(); go(index - 1); },
    get index() { return index; },
    get steps() { return list; },
    /** استبدال الخطوات (مثل تبديل أوضاع الشبكة في شريحة iroh). */
    setSteps(next, start = 0) { stopPlay(); list = next; go(start); },
    dispose() {
      stopPlay();
      ++token;
      document.removeEventListener('click', onPanelClick);
      bar.remove();
      inspect.remove();
      if (globalThis.__alharisSteps === api) globalThis.__alharisSteps = null;
    },
  };
  globalThis.__alharisSteps = api;
  go(0);
  return api;
}

/** صف قيم للعرض في نافذة الفحص. */
// القيم الست عشرية والتقنية بخط ثابت العرض ومن اليسار لليمين؛ والنص العربي بخط العرض العادي
const ARABIC = /[؀-ۿ]/;
export const kv = (rows) => `<table class="kv">${rows.map(([k, v]) => `<tr><th>${k}</th><td class="${ARABIC.test(String(v)) ? 'ar' : 'mono'}">${v}</td></tr>`).join('')}</table>`;
