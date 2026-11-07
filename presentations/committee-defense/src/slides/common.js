// أدوات مشتركة بين ملفات الشرائح: جداول، أشكال التوثيق الأصلية، قائمة الخطوات، هويات RSA مخزّنة.
import DOC from '../data/doc.json';
import AR from '../data/doc_ar.json';
import STEPS from '../data/steps.json';
import * as A from '../lib/alharis.js';
import { hex } from '../lib/bytes.js';

export { DOC, AR, STEPS };

// تصنيفات الحالة في ملفات التتبع إنجليزية؛ تُعرض بالعربية ويبقى اسم الصنف كما هو
export const STATUS_AR = {
  'Implemented and tested': 'منفّذ ومختبر', Implemented: 'منفّذ', 'Partially implemented': 'منفّذ جزئيًا',
  'Documented but not implemented': 'موثّق وغير منفّذ', 'Not verified': 'لم يُتحقق منه', Pass: 'نجح', Fail: 'فشل', Blocked: 'محجوب',
};
export const pill = (s) => `<span class="pill pill-${s.toLowerCase().replace(/[^a-z]+/g, '-')}">${STATUS_AR[s] ?? s}</span>`;
export const list = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
export const src = (t) => `<p class="src">${t}</p>`;
export const table = (h, rows) => `<table><thead><tr>${h.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

/** الشكل الأصلي من التوثيق، قابل للتكبير، مع رقمه وقسمه وصفحته. */
export function fig(n, cls = '') {
  const f = DOC.figures[n];
  return `<figure class="docfig ${cls}" data-full="${f.file}"><img src="${f.file}" alt="الشكل الأصلي ${n}" loading="lazy"><figcaption><b>الشكل الأصلي ${n}</b> ${AR.figures[n]}<span>التوثيق، القسم ${f.sectionNo}، صفحة ${f.page} · الشكل بالإنجليزية كما في التوثيق · انقر للتكبير</span></figcaption></figure>`;
}
export const figRef = (n) => `الشكل ${n} (القسم ${DOC.figures[n].sectionNo}، ص ${DOC.figures[n].page})`;

/** مكان قائمة الخطوات في اللوحة؛ يملؤه متحكم الخطوات ويبرز الخطوة الحالية. */
export const stepList = (cls = '') => `<ol class="steplist ${cls}" data-steps></ol>`;

/** كتابة في نافذة القراءة للمشهد الحالي. */
export const say = (html) => globalThis.__alharisStage?.readout(html);

export const short = (b, n = 16) => {
  const h = hex(b);
  return h.length > n * 2 ? `${h.slice(0, n * 2)}… (${b.length} بايت)` : h;
};
export const group4 = (b) => hex(b).toUpperCase().match(/.{1,4}/g).join(' ');

// هويات RSA-2048 حقيقية (WebCrypto) تُولَّد مرة وتُستخدم في كل الشرائح
let cached = null;
export function identities() {
  cached ??= Promise.all([A.generateIdentity(2048, 'Alice'), A.generateIdentity(2048, 'Bob')]).then(([alice, bob]) => ({ alice, bob }));
  return cached;
}

/** إجراء "Original figure" الموحّد لشرائح المخططات والخوارزميات. */
export const figureAction = { label: 'الشكل الأصلي', toggle: true, run: (h, on) => h?.overlay?.toggle(on) };
