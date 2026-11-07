// نقطة الدخول: التوجيه بالـ hash، شريط الفصول، فلتر المستوى، الثيم، البحث، ووضع العرض.
import './styles/main.css';
import { CHAPTERS, GROUPS } from './chapters/index.js';
import { $, $$, esc } from './lib/ui.js';

const store = {
  get(k, d) {
    try {
      return localStorage.getItem('alharis.' + k) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('alharis.' + k, v);
    } catch {
      /* التخزين غير متاح: لا مشكلة */
    }
  },
};

const app = document.getElementById('app');
const nav = document.getElementById('nav');
const main = document.getElementById('main');
let cleanup = null;
let routeToken = 0;
let visited = new Set(JSON.parse(store.get('visited', '[]')));

// ---------- الشريط الجانبي ----------
function buildNav() {
  nav.innerHTML = GROUPS.map(
    (g) => `<div class="nav-group">${g.title}</div>` +
      CHAPTERS.filter((c) => c.group === g.id)
        .map((c) => `<a href="#/${c.id}" data-id="${c.id}" data-search="${esc((c.title + ' ' + (c.en || '') + ' ' + (c.keywords || '')).toLowerCase())}"><i class="dot"></i><span>${c.title}</span>${c.en ? `<small>${c.en}</small>` : ''}</a>`)
        .join(''),
  ).join('');
  markNav();
}

function markNav(current) {
  $$(nav, 'a').forEach((a) => {
    a.classList.toggle('visited', visited.has(a.dataset.id));
    if (a.dataset.id === current) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

// ---------- التوجيه ----------
async function route() {
  const id = (location.hash.match(/^#\/([\w-]+)/) || [])[1] || 'home';
  const anchor = (location.hash.match(/^#\/[\w-]+\/([\w-]+)/) || [])[1];
  const idx = Math.max(0, CHAPTERS.findIndex((c) => c.id === id));
  const ch = CHAPTERS[idx];
  if (cleanup) {
    try {
      cleanup();
    } catch (e) {
      console.error(e);
    }
    cleanup = null;
  }
  exitPresent();
  const prev = CHAPTERS[idx - 1];
  const next = CHAPTERS[idx + 1];
  main.innerHTML = `<article class="chapter" data-ch="${ch.id}">${ch.html()}
    <nav class="pager">${prev ? `<a class="prev" href="#/${prev.id}"><small>السابق</small><b>${prev.title}</b></a>` : ''}
    ${next ? `<a class="next" href="#/${next.id}"><small>التالي</small><b>${next.title}</b></a>` : ''}</nav></article>`;
  buildToc();
  document.title = ch.id === 'home' ? 'الحارس — المرجع التفاعلي' : `${ch.title} — الحارس`;
  visited.add(ch.id);
  store.set('visited', JSON.stringify([...visited]));
  markNav(ch.id);
  document.body.classList.remove('nav-open');
  if (anchor) document.getElementById(anchor)?.scrollIntoView();
  else window.scrollTo(0, 0);
  // بعض الفصول تولّد مفاتيح RSA قبل أن تكتمل؛ إن انتقل المستخدم أثناء ذلك نحرر الفصل القديم فورًا.
  const token = ++routeToken;
  try {
    const fn = (await ch.mount?.(main.querySelector('.chapter'))) || null;
    if (token !== routeToken) fn?.();
    else cleanup = fn;
  } catch (e) {
    console.error('تعذّر تشغيل تفاعلات الفصل', e);
  }
}

// فهرس الأقسام أعلى الفصل يُبنى من عناوين الأقسام نفسها.
function buildToc() {
  const toc = main.querySelector('.toc');
  if (!toc) return;
  toc.innerHTML = $$(main, '.chapter > .sec')
    .map((s) => `<a href="#/${main.querySelector('.chapter').dataset.ch}/${s.id}" data-level="${s.dataset.level}" data-jump="${s.id}">${s.dataset.title}</a>`)
    .join('');
  toc.addEventListener('click', (e) => {
    const a = e.target.closest('[data-jump]');
    if (!a) return;
    e.preventDefault();
    document.getElementById(a.dataset.jump)?.scrollIntoView({ behavior: 'smooth' });
  });
}

// ---------- المستوى والثيم والبحث ----------
function setLevel(l) {
  document.body.dataset.level = l;
  store.set('level', l);
  $$(document, '[data-set-level]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setLevel === l)));
}

function setTheme(t) {
  if (t === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = t;
  store.set('theme', t);
}

function toggleTheme() {
  const cur = document.documentElement.dataset.theme;
  const sysDark = matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = cur ? cur === 'dark' : sysDark;
  setTheme(isDark ? 'light' : 'dark');
}

function search(q) {
  const s = q.trim().toLowerCase();
  $$(nav, 'a').forEach((a) => (a.style.display = !s || a.dataset.search.includes(s) || a.textContent.toLowerCase().includes(s) ? '' : 'none'));
}

// ---------- وضع العرض: قسم واحد في الشاشة، والأسهم للتنقل ----------
let slideIdx = 0;
function slides() {
  const lvl = Number(document.body.dataset.level || 3);
  return $$(main, '.chapter > .ch-head, .chapter > .hero, .chapter > .sec').filter((s) => !s.dataset.level || Number(s.dataset.level) <= lvl);
}
function showSlide(i) {
  const all = slides();
  slideIdx = Math.max(0, Math.min(all.length - 1, i));
  all.forEach((s, j) => s.classList.toggle('is-current', j === slideIdx));
  document.getElementById('present-count').textContent = `${slideIdx + 1} / ${all.length}`;
  window.scrollTo(0, 0);
}
function enterPresent() {
  document.body.classList.add('present');
  showSlide(0);
  document.documentElement.requestFullscreen?.().catch(() => {});
}
function exitPresent() {
  if (!document.body.classList.contains('present')) return;
  document.body.classList.remove('present');
  $$(main, '.is-current').forEach((s) => s.classList.remove('is-current'));
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}

document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select, [contenteditable]')) return;
  const present = document.body.classList.contains('present');
  if (present) {
    // في واجهة RTL يكون "التالي" إلى اليسار.
    if (['ArrowLeft', ' ', 'PageDown'].includes(e.key)) { e.preventDefault(); showSlide(slideIdx + 1); }
    if (['ArrowRight', 'PageUp'].includes(e.key)) { e.preventDefault(); showSlide(slideIdx - 1); }
    if (e.key === 'Escape') exitPresent();
  }
  if (e.key === 'p' || e.key === 'P') present ? exitPresent() : enterPresent();
});

// ---------- الربط ----------
document.addEventListener('click', (e) => {
  const lv = e.target.closest('[data-set-level]');
  if (lv) setLevel(lv.dataset.setLevel);
  if (e.target.closest('#theme-btn')) toggleTheme();
  if (e.target.closest('#menu-btn')) document.body.classList.toggle('nav-open');
  if (e.target.closest('#present-btn')) enterPresent();
  if (e.target.closest('#present-exit')) exitPresent();
  if (e.target.closest('#present-next')) showSlide(slideIdx + 1);
  if (e.target.closest('#present-prev')) showSlide(slideIdx - 1);
});
$(document, '#search').addEventListener('input', (e) => search(e.target.value));

const savedTheme = store.get('theme', 'system');
if (savedTheme !== 'system') setTheme(savedTheme);
setLevel(store.get('level', '3'));
buildNav();
window.addEventListener('hashchange', route);
route();
app.hidden = false;
