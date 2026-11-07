// أدوات مشتركة بين ملفات الشرائح: جداول، أشكال التوثيق الأصلية، قائمة الخطوات، هويات RSA مخزّنة.
import DOC from '../data/doc.json';
import STEPS from '../data/steps.json';
import * as A from '../lib/alharis.js';
import { hex } from '../lib/bytes.js';

export { DOC, STEPS };

export const pill = (s) => `<span class="pill pill-${s.toLowerCase().replace(/[^a-z]+/g, '-')}">${s}</span>`;
export const list = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
export const src = (t) => `<p class="src">${t}</p>`;
export const table = (h, rows) => `<table><thead><tr>${h.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

/** الشكل الأصلي من التوثيق، قابل للتكبير، مع رقمه وقسمه وصفحته. */
export function fig(n, cls = '') {
  const f = DOC.figures[n];
  return `<figure class="docfig ${cls}" data-full="${f.file}"><img src="${f.file}" alt="Original Fig. ${n}" loading="lazy"><figcaption><b>Original Fig. ${n}</b> ${f.caption}<span>Documentation §${f.sectionNo} · page ${f.page} · click to enlarge</span></figcaption></figure>`;
}
export const figRef = (n) => `Fig. ${n} (§${DOC.figures[n].sectionNo}, p. ${DOC.figures[n].page})`;

/** مكان قائمة الخطوات في اللوحة؛ يملؤه متحكم الخطوات ويبرز الخطوة الحالية. */
export const stepList = (cls = '') => `<ol class="steplist ${cls}" data-steps></ol>`;

/** كتابة في نافذة القراءة للمشهد الحالي. */
export const say = (html) => globalThis.__alharisStage?.readout(html);

export const short = (b, n = 16) => {
  const h = hex(b);
  return h.length > n * 2 ? `${h.slice(0, n * 2)}… (${b.length} B)` : h;
};
export const group4 = (b) => hex(b).toUpperCase().match(/.{1,4}/g).join(' ');

// هويات RSA-2048 حقيقية (WebCrypto) تُولَّد مرة وتُستخدم في كل الشرائح
let cached = null;
export function identities() {
  cached ??= Promise.all([A.generateIdentity(2048, 'Alice'), A.generateIdentity(2048, 'Bob')]).then(([alice, bob]) => ({ alice, bob }));
  return cached;
}

/** إجراء "Original figure" الموحّد لشرائح المخططات والخوارزميات. */
export const figureAction = { label: 'Original figure', toggle: true, run: (h, on) => h?.overlay?.toggle(on) };
