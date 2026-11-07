// Committee presentation shell: routing, keyboard shortcuts, scene lifecycle and controls.
// Keys: → next · ← previous · ↓/↑ next/previous step · F fullscreen · R reset camera · H hide interface · Space pause · Esc close/exit.
import './styles.css';
import { SLIDES } from './slides.js';

const $ = (s) => document.querySelector(s);
const panel = $('#panel');
const stageEl = $('#chamber');
const actionsEl = $('#actions');
let index = 0;
let handle = null;
let token = 0;
const toggles = {};
// روابط مشهد البداية (أعمدة الركائز) والمعرّفات القديمة إلى شرائح العرض الحالية
const ALIAS = { envelope: 'pillar-messaging', stego: 'pillar-stego', containers: 'pillar-containers', chat: 'pillar-chat', communication: 'pillar-chat', diagrams: 'usecase-diagram' };

function disposeScene() {
  try {
    if (typeof handle === 'function') handle();
    else handle?.dispose?.();
  } catch (e) {
    console.error(e);
  }
  handle = null;
  globalThis.__alharisStage = null;
  stageEl.querySelector('.stage').innerHTML = '';
  stageEl.querySelector('.readout').hidden = true;
}

async function show(i) {
  index = Math.max(0, Math.min(SLIDES.length - 1, i));
  const s = SLIDES[index];
  if (location.hash !== `#/${s.n}`) history.replaceState(null, '', `#/${s.n}`);
  disposeScene();
  const my = ++token;
  document.body.classList.toggle('wide', !!s.wide);
  document.body.classList.toggle('cover', s.id === 'title' || s.id === 'qa');
  panel.classList.remove('in');
  panel.innerHTML = `<header><span class="num">${String(s.n).padStart(2, '0')} / ${SLIDES.length}</span><h2>${s.title}</h2></header><div class="body">${s.html()}</div>`;
  void panel.offsetWidth;
  panel.classList.add('in');
  panel.scrollTop = 0;
  $('#progress').style.width = `${((index + 1) / SLIDES.length) * 100}%`;
  $('#counter').textContent = `${s.n} / ${SLIDES.length}`;
  $('#hint').textContent = s.hint || 'اسحب للتدوير · العجلة للتقريب · السحب بالزر الأيمن للتحريك · ↓/↑ للخطوات · انقر العناصر للتفاصيل';
  actionsEl.innerHTML = (s.actions || []).map((a, k) => `<button data-a="${k}" ${a.toggle ? 'aria-pressed="false"' : ''}>${a.label}</button>`).join('');
  try {
    const h = await s.scene(stageEl);
    if (my !== token) {
      // انتقل المستخدم أثناء التحضير: حرّر المشهد المتأخر فورًا
      typeof h === 'function' ? h() : h?.dispose?.();
      return;
    }
    handle = h;
    applyLayers();
  } catch (e) {
    console.error('Scene failed', e);
  }
}

function applyLayers() {
  const st = globalThis.__alharisStage;
  if (!st) return;
  for (const name of ['labels', 'flows', 'floor']) st.setLayer(name, toggles[name] !== false);
}

const next = () => show(index + 1);
const prev = () => show(index - 1);

function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}
function pause(v = !globalThis.__alharisPaused) {
  globalThis.__alharisPaused = v;
  $('#btn-pause').setAttribute('aria-pressed', String(v));
  $('#btn-pause').textContent = v ? 'استئناف' : 'إيقاف مؤقت';
}
function resetCamera() {
  globalThis.__alharisStage?.resetView();
}
function toggleUI() {
  document.body.classList.toggle('bare');
}
function closeLightbox() {
  const lb = $('#lightbox');
  if (lb.hidden) return false;
  lb.hidden = true;
  return true;
}

document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select')) return;
  if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); next(); }
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
  else if (e.key === 'ArrowDown' && globalThis.__alharisSteps) { e.preventDefault(); globalThis.__alharisSteps.next(); }
  else if (e.key === 'ArrowUp' && globalThis.__alharisSteps) { e.preventDefault(); globalThis.__alharisSteps.prev(); }
  else if (e.key === 'f' || e.key === 'F') fullscreen();
  else if (e.key === 'r' || e.key === 'R') resetCamera();
  else if (e.key === 'h' || e.key === 'H') toggleUI();
  else if (e.key === ' ') { e.preventDefault(); pause(); }
  else if (e.key === 'Escape') { if (!closeLightbox() && document.fullscreenElement) document.exitFullscreen?.(); }
  else if (e.key === 'Home') show(0);
  else if (e.key === 'End') show(SLIDES.length - 1);
});

document.addEventListener('click', (e) => {
  const t = e.target;
  if (t.closest('#btn-next')) next();
  if (t.closest('#btn-prev')) prev();
  if (t.closest('#btn-full')) fullscreen();
  if (t.closest('#btn-reset')) resetCamera();
  if (t.closest('#btn-pause')) pause();
  if (t.closest('#btn-ui')) toggleUI();
  const layer = t.closest('[data-layer]');
  if (layer) {
    const name = layer.dataset.layer;
    toggles[name] = toggles[name] === false;
    layer.setAttribute('aria-pressed', String(toggles[name] !== false));
    applyLayers();
  }
  const act = t.closest('#actions [data-a]');
  if (act) {
    const a = SLIDES[index].actions[Number(act.dataset.a)];
    let on;
    if (a.toggle) {
      on = act.getAttribute('aria-pressed') !== 'true';
      act.setAttribute('aria-pressed', String(on));
    }
    a.run(handle, on);
  }
  const fig = t.closest('figure[data-full]');
  if (fig) {
    $('#lightbox img').src = fig.dataset.full;
    $('#lightbox figcaption').innerHTML = fig.querySelector('figcaption').innerHTML;
    $('#lightbox').hidden = false;
  } else if (t.closest('#lightbox')) closeLightbox();
  const dot = t.closest('[data-goto]');
  if (dot) show(Number(dot.dataset.goto));
});

// تنقل بالسحب على الشاشات اللمسية (خارج المشهد ثلاثي الأبعاد)
let touchX = null;
panel.addEventListener('touchstart', (e) => (touchX = e.touches[0].clientX), { passive: true });
panel.addEventListener('touchend', (e) => {
  if (touchX === null) return;
  const d = e.changedTouches[0].clientX - touchX;
  if (Math.abs(d) > 70) (d < 0 ? next : prev)();
  touchX = null;
}, { passive: true });

function fromHash() {
  const m = location.hash.match(/^#\/([\w-]+)/);
  if (!m) return 0;
  const key = ALIAS[m[1]] || m[1];
  const byNum = SLIDES.findIndex((s) => String(s.n) === key);
  if (byNum >= 0) return byNum;
  const byId = SLIDES.findIndex((s) => s.id === key);
  return byId >= 0 ? byId : 0;
}
window.addEventListener('hashchange', () => {
  const i = fromHash();
  if (i !== index) show(i);
});

$('#toc').innerHTML = SLIDES.map((s, i) => `<button data-goto="${i}" title="${s.n}. ${s.title}">${s.n}</button>`).join('');
globalThis.__alharisPaused = false;
show(fromHash());
