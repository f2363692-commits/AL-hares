// مكوّنات المحتوى المشتركة: أقسام بمستويات، معادلات KaTeX، علامات المصدر، جداول، مختبرات، غرف ثلاثية الأبعاد.
import katex from 'katex';

const LEVELS = { 1: 'أساسي', 2: 'متوسط', 3: 'متقدم' };

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** رأس الفصل مع فهرس أقسامه (يُبنى تلقائيًا من الأقسام). */
export function head(kicker, title, en, lede, sources = '') {
  return `<header class="ch-head"><div class="ch-kicker">${kicker}</div><h1>${title}</h1>
    ${en ? `<span class="en-title">${en}</span>` : ''}<p class="lede">${lede}</p>
    ${sources ? `<div style="margin-top:12px">${sources}</div>` : ''}<nav class="toc" aria-label="أقسام الفصل"></nav></header>`;
}

/** قسم بمستوى تعليمي: 1 أساسي، 2 متوسط، 3 متقدم. فلتر المستوى في الشريط العلوي يخفي ما فوق المختار. */
export function sec(id, title, level, body) {
  return `<section class="sec" id="${id}" data-level="${level}" data-title="${esc(title)}">
    <h2>${title} <span class="lvl lvl-${level}">${LEVELS[level]}</span></h2>${body}</section>`;
}

/** معادلة مع جدول معاني الرموز. */
export function eq(tex, symbols = [], caption = '') {
  const math = katex.renderToString(tex, { displayMode: true, throwOnError: false, strict: false, output: 'html' });
  const dl = symbols.length
    ? `<dl>${symbols.map(([s, m]) => `<dt>${katex.renderToString(s, { throwOnError: false, strict: false })}</dt><dd>${m}</dd>`).join('')}</dl>`
    : '';
  return `<div class="eq">${caption ? `<b>${caption}</b>` : ''}${math}${dl}</div>`;
}

/** رياضيات داخل السطر. */
export const tx = (tex) => `<span class="m">${katex.renderToString(tex, { throwOnError: false, strict: false })}</span>`;

/**
 * علامة المصدر: من أين تأتي المعلومة. الأنواع:
 * doc التوثيق · code كود النواة المشترك · win كود Windows · android كود Android · test نتيجة اختبار فعلية · extra شرح علمي إضافي · gap فجوة/اختلاف
 */
const SRC_NAME = { doc: 'التوثيق', code: 'الكود', win: 'Windows', android: 'Android', test: 'نتيجة مُقاسة', extra: 'شرح إضافي', gap: 'اختلاف' };
export function src(kind, ref = '') {
  return `<span class="src src-${kind}">${SRC_NAME[kind]}${ref ? ` <span class="ltr">${esc(ref)}</span>` : ''}</span>`;
}

export function note(kind, title, body) {
  return `<div class="note ${kind}"><b>${title}</b>${body}</div>`;
}

export function table(headers, rows) {
  return `<div class="tbl-wrap"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export const steps = (items) => `<ol class="steps">${items.map((i) => `<li>${i}</li>`).join('')}</ol>`;

export function procon(pros, cons) {
  return `<div class="procon"><div class="pro"><h4>المميزات</h4><ul>${pros.map((p) => `<li>${p}</li>`).join('')}</ul></div>
    <div class="con"><h4>العيوب والقيود</h4><ul>${cons.map((p) => `<li>${p}</li>`).join('')}</ul></div></div>`;
}

/** مقتطف من الكود الحقيقي مع مساره. */
export function code(text, ref) {
  const html = esc(text).replace(/(\/\/.*)$/gm, '<span class="c">$1</span>');
  return `<pre class="code">${html}</pre><div class="code-ref">${src('code', ref)}</div>`;
}

/** مختبر تفاعلي. */
export function lab(id, title, body, tag = 'محاكاة تفاعلية') {
  return `<div class="lab" id="${id}"><div class="lab-head"><h3>${title}</h3><span class="tag">${tag}</span></div><div class="lab-body">${body}</div></div>`;
}

/** غرفة المشهد ثلاثي الأبعاد. simplification: نص يوضح حدود التمثيل البصري. */
export function chamber(id, title, { controls = '', simplification = 'تمثيل بصري مبسّط للعملية', hint = 'اسحب للتدوير · العجلة للتقريب · زر الفأرة الأيمن للإزاحة' } = {}) {
  return `<div class="chamber" id="${id}">
    <div class="stage"></div>
    <div class="readout" hidden></div>
    <div class="simp">${simplification}</div>
    <div class="cap"><h3>${title}</h3><div class="ctrl">${controls}</div><span class="hint">${hint}</span></div>
  </div>`;
}

export function legend(items) {
  return `<div class="legend">${items.map(([c, t]) => `<span><i style="background:var(--${c})"></i>${t}</span>`).join('')}</div>`;
}

export const $ = (root, sel) => root.querySelector(sel);
export const $$ = (root, sel) => Array.from(root.querySelectorAll(sel));

/** خلايا hex ملوّنة. */
export function byteCells(bytes, cls = '', max = 64) {
  const shown = Array.from(bytes.subarray(0, max), (b) => `<span class="${cls}">${b.toString(16).padStart(2, '0')}</span>`).join('');
  return `<div class="bytes">${shown}${bytes.length > max ? `<span>… +${bytes.length - max}</span>` : ''}</div>`;
}

export const hexSpan = (hexStr, cls) => `<span class="hexline ${cls}">${hexStr}</span>`;

/** تشغيل غير متزامن مع تعطيل الزر أثناء العمل. */
export async function busy(btn, fn) {
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'جارٍ التنفيذ…';
  try {
    return await fn();
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}
