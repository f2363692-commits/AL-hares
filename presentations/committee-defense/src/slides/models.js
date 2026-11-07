// الشرائح 9–17: حالات الاستخدام والمخططات الأصلية من التوثيق، معاد رسمها في 3D مع الشكل الأصلي للمقارنة.
// النصوص المعروضة ترجمة عربية للأصل (src/data/doc_ar.json)، وتسميات المخططات باقية كما في التوثيق.
import { DOC, AR, STEPS, fig, figRef, stepList, src, table, list, say, figureAction } from './common.js';
import { diagramScene, figureOverlay } from '../scenes/diagram.js';
import { layersScene } from '../scenes/layers.js';
import { stepper } from '../lib/steps.js';
import * as D from '../data/diagrams.js';

const S = {};
const UC = Object.fromEntries(AR.usecases.map((u) => [u.id, u]));
const UC_EN = Object.fromEntries(DOC.usecases.map((u) => [u.id, u]));
const INCLUDE = { 'UC-03': 'unlock', 'UC-04': 'unlock', 'UC-05': 'encrypt', 'UC-07': 'encrypt', 'UC-06': 'decrypt', 'UC-08': 'decrypt' };
const INCLUDE_AR = { unlock: 'فتح المفتاح الخاص (Unlock Private Key)', encrypt: 'تشفير الحمولة (Encrypt Payload, AES-256-GCM)', decrypt: 'فك الحمولة (Decrypt Payload, AES-256-GCM)' };

/** مشهد مخطط: إعادة الرسم + الشكل الأصلي فوقه عند الطلب + خطوات الشرح. */
function diagramSlide(el, { spec, highlights, steps, figure, info, onStep }) {
  const d = diagramScene(el, { ...spec, info });
  const f = DOC.figures[figure];
  const overlay = figureOverlay(el, f.file, `الشكل الأصلي ${figure} — ${AR.figures[figure]} (التوثيق، القسم ${f.sectionNo}، صفحة ${f.page})`);
  const st = d && stepper(el, {
    steps,
    onStep: (i, s) => {
      d.highlight(highlights[s.id] ?? null);
      return onStep?.(i, s);
    },
  });
  return { overlay, stepper: st, dispose() { st?.dispose(); overlay.dispose(); d?.dispose(); } };
}

const ucInfo = Object.fromEntries(AR.usecases.map((u) => [u.id, `<b>${u.id} ${u.name}</b><br>${u.brief}<br><span class="muted">${u.pillar} · الجدول ${UC_EN[u.id].table.n}، صفحة ${UC_EN[u.id].table.page}</span>`]));
const ACTOR_EN = { 'المستخدم': 'User', 'الطرف البعيد': 'Remote Peer' };

// ---------------------------------------------------------------- مخطط حالات الاستخدام
S['usecase-diagram'] = {
  html: () => `${fig('3-1')}
    ${table(['الفاعل', 'النوع', 'الدور (الجدول 3-1)'], AR.actors.map((a) => [`<b>${a.actor}</b> <span class="muted">(${ACTOR_EN[a.actor]})</span>`, a.type, a.role]))}
    ${stepList()}
    ${src(`التوثيق: القسمان 3.3 و3.6، ${figRef('3-1')}، الجدول 3-1 (ص ${DOC.actors.table.page})، الجدول 3-9 (ص ${DOC.usecaseSummary.page}). المشهد يعيد رسم كل فاعل وحالة استخدام وارتباط وعلاقة «include» في الشكل، بتسمياته الأصلية، ولا يضيف شيئًا.`)}`,
  scene: (el) => diagramSlide(el, { spec: D.usecaseDiagram, highlights: D.usecaseHighlights, steps: STEPS['usecase-diagram'], figure: '3-1', info: ucInfo }),
  actions: [figureAction],
  hint: 'انقر حالة استخدام · ↓/↑ للخطوات · زر «الشكل الأصلي» يعرض الشكل 3-1 كما هو',
};

// ---------------------------------------------------------------- مواصفات حالات الاستخدام
function ucSpec(u) {
  const en = UC_EN[u.id];
  const inc = INCLUDE[u.id];
  return `<div class="ucspec">
    <h3>${u.id}: ${u.name} <span class="muted">(${en.name})</span></h3>
    <p class="muted">الجدول ${en.table.n} · التوثيق، القسم ${en.table.sectionNo} · صفحة ${en.table.page} · ${u.pillar} · ترجمة عربية لنص الجدول الأصلي</p>
    <p>${u.intro}</p>
    ${table(['الحقل', 'المحتوى الموثق'], [
      ['الفاعل الأساسي', en.primary.startsWith('User') ? 'المستخدم' + (en.primary.includes('sender') ? ' (المرسل)' : en.primary.includes('recipient') ? ' (المستلم)' : '') : en.primary],
      ['الفاعلون الثانويون', en.secondary === 'None' ? 'لا يوجد' : 'الطرف البعيد'],
      ['الوصف', u.description],
      ['الشروط المسبقة', u.pre],
      ['السيناريو الأساسي', `<ol class="tight">${u.basic.map((b) => `<li value="${b.id}">${b.text}</li>`).join('')}</ol>`],
      ['المسارات البديلة والاستثناءات', `<ul class="tight">${u.alt.map((a) => `<li><b>${a.id}.</b> ${a.text}</li>`).join('')}</ul>`],
      ['النتيجة', u.post],
      ['المتطلبات المرتبطة', en.reqs.join('، ')],
      ['«include» في الشكل 3-1', inc ? INCLUDE_AR[inc] : 'لا يوجد'],
    ])}
  </div>`;
}
S['usecase-specs'] = {
  html: () => `${stepList('chips')}<div data-uc></div>
    ${src('التوثيق: القسم 3.7، الجداول 3-10 إلى 3-19 (الصفحات 54–62)، مستخرجة حرفيًا من ملف DOCX بالأداة tools/extract_doc.py، ومترجمة إلى العربية في tools/doc_ar.py مع ربط كل خطوة برقمها في الأصل.')}`,
  scene: (el) => {
    const steps = AR.usecases.map((u) => ({ id: u.id, title: `${u.id} ${u.name}`, body: u.brief }));
    return diagramSlide(el, {
      spec: D.usecaseDiagram,
      highlights: Object.fromEntries(DOC.usecases.map((u) => {
        const ids = [u.id, 'user', 'user-label', 'a-user-' + u.id];
        if (u.secondary === 'Remote Peer') ids.push('peer', 'peer-label', 'a-peer-' + u.id);
        if (INCLUDE[u.id]) ids.push(INCLUDE[u.id], 'i-' + u.id);
        return [u.id, ids];
      })),
      steps,
      figure: '3-1',
      info: ucInfo,
      onStep: (i, s) => {
        const u = UC[s.id];
        const host = document.querySelector('#panel [data-uc]');
        if (host) host.innerHTML = ucSpec(u);
        say(ucInfo[u.id]);
        return `<p><b>المسار الأساسي:</b> ${u.basic.length} خطوات · <b>البدائل:</b> ${u.alt.map((a) => a.id).join('، ')}</p><p><b>المتطلبات:</b> ${UC_EN[u.id].reqs.join('، ')}</p>`;
      },
    });
  },
  actions: [figureAction],
  wide: true,
  hint: '↓/↑ أو الأزرار الصغيرة: حالة استخدام في كل خطوة · اللوحة تعرض مواصفتها الموثقة كاملة',
};

// ---------------------------------------------------------------- المعمارية العامة (الشكل 1-1)
S['architecture-doc'] = {
  html: () => `${fig('1-1')}
    <p class="lead">${AR.quotes.architecture}.</p>
    ${stepList()}
    <p class="note"><b>التصميم الموثق مقابل التنفيذ:</b> يقول الشكل «لا يوجد خادم مركزي في المعمارية». أما طبقة النقل المنفذة للمحادثة (iroh) فقد تمرّر الحزم المشفرة عبر مُرحّلات n0 إذا فشل المسار المباشر — شريحة الركيزة الرابعة. والمخطط نفسه باقٍ كما وثق تمامًا.</p>
    ${src(`التوثيق: القسم 1.5، ${figRef('1-1')}`)}`,
  scene: (el) => diagramSlide(el, { spec: D.architectureDiagram, highlights: D.architectureHighlights, steps: STEPS['architecture-doc'], figure: '1-1' }),
  actions: [figureAction],
};

// ---------------------------------------------------------------- معمارية التنفيذ
S.architecture = {
  html: () => `<p class="lead">مستودع واحد، ونواة أمنية مشتركة واحدة، وبناءان للمنصتين — <b>لا</b> تطبيقان منفصلان.</p>
    ${table(['الطبقة', 'التقنية', 'مشتركة؟'], [
      ['1 · النواة الأمنية <code>haris_core</code>', 'Rust · RustCrypto (aes-gcm, rsa, pbkdf2, sha2) · rusqlite · iroh', 'متطابقة على المنصتين'],
      ['2 · الجسر <code>al_haris/rust/src/api</code>', 'flutter_rust_bridge 2.12 · النوع المعتم <code>UnlockedKey</code>', 'متطابق على المنصتين'],
      ['3 · الواجهة <code>al_haris/lib</code>', 'Flutter، عربية من اليمين لليسار، فاتحة وداكنة', 'كود مشترك مع فروع لكل منصة'],
    ])}
    <h3>كيف يقابل الشكل 1-1 الكود</h3>
    ${table(['المكوّن في الشكل 1-1', 'مكان تنفيذه'], [
      ['User Interface (واجهة المستخدم)', '<code>al_haris/lib/features/*/ui</code>'],
      ['The Four Engines (المحركات الأربعة)', '<code>envelope.rs</code> · <code>stego/</code> · <code>container.rs</code> · <code>chat.rs</code>'],
      ['Cryptographic Core (النواة التشفيرية)', '<code>crypto.rs</code> · <code>keys.rs</code> · <code>sealed.rs</code>'],
      ['Local Storage (التخزين المحلي)', '<code>store.rs</code> (SQLite) وملفات <code>*.alh</code>'],
      ['Direct connection (الاتصال المباشر)', '<code>net.rs</code> فوق iroh (مسار مباشر، أو مُرحّل n0 احتياطيًا)'],
    ])}
    <h3>الفروق بين المنصتين (في طبقة الواجهة فقط)</h3>
    ${list(['Windows: اختيار مجلد، واختيار مجلد الاستعادة، والحفظ باسم، وحذف الأصول (FR-25، وضع كلمة المرور)، والقفل عند إغلاق النافذة.', 'Android: اختيار عدة ملفات، والاستعادة داخل مجلد التطبيق مع المشاركة، ومسح QR بالكاميرا، والقفل عند العودة من الخلفية بعد المهلة، وصلاحيتا INTERNET وCAMERA.'])}
    ${src('haris_core/src/*.rs · al_haris/rust/src/api · docs/CODE_AUDIT.md §1 · NFR-11')}`,
  scene: (el) => layersScene(el),
};

// ---------------------------------------------------------------- مخطط السياق
S.context = {
  html: () => `${fig('3-3')}<p>${AR.quotes.context}</p>${stepList()}${src(`التوثيق: القسم 3.11، ${figRef('3-3')}`)}`,
  scene: (el) => diagramSlide(el, { spec: D.contextDiagram, highlights: D.contextHighlights, steps: STEPS.context, figure: '3-3' }),
  actions: [figureAction],
};

// ---------------------------------------------------------------- مخططا تدفق البيانات
const symbols = () => table(['الرمز', 'الاسم', 'المعنى (الجدول 3-22)'], AR.symbols.map((r) => [r.symbol, `<b>${r.name}</b>`, r.meaning]));
const stores = (part) => table(['المخزن', 'الوصف', 'المتطلبات (الجدول 3-23)'], AR.stores.filter((r) => r.part === 'الجزآن' || r.part === part).map((r) => [`<b>${r.store}</b>`, r.description, r.reqs]));
S.dfd1 = {
  html: () => `${fig('3-4')}<p>${AR.quotes.dfd1}</p>${stepList()}${stores('الجزء الأول')}${symbols()}${src(`التوثيق: القسم 3.11، ${figRef('3-4')}، الجدولان 3-22 و3-23 (ص 68)، ترميز Gane–Sarson [29]`)}`,
  scene: (el) => diagramSlide(el, { spec: D.dfd1Diagram, highlights: D.dfd1Highlights, steps: STEPS.dfd1, figure: '3-4' }),
  actions: [figureAction],
};
S.dfd2 = {
  html: () => `${fig('3-5')}<p>${AR.quotes.dfd2}</p>${stepList()}${stores('الجزء الثاني')}${src(`التوثيق: القسم 3.11، ${figRef('3-5')}، الجدول 3-23`)}`,
  scene: (el) => diagramSlide(el, { spec: D.dfd2Diagram, highlights: D.dfd2Highlights, steps: STEPS.dfd2, figure: '3-5' }),
  actions: [figureAction],
};

// ---------------------------------------------------------------- مخطط الأصناف
S.classes = {
  html: () => `${fig('3-2')}<p>${AR.quotes.classes}.</p>${stepList()}
    ${table(['الصنف', 'المتطلبات', 'الوحدة المنفذة'], [
      ['KeyIdentity', 'FR-01–FR-06', '<code>keys.rs</code>، وجهات الاتصال في <code>store.rs</code>'],
      ['CryptoCore', 'الجدول 2-1', '<code>crypto.rs</code> (AES-GCM وPBKDF2 وSHA-256) + <code>keys.rs</code> (OAEP وPSS)'],
      ['AuditLog', 'FR-30–FR-31', '<code>store.rs</code> (<code>audit_log</code>)'],
      ['Envelope', 'FR-07–FR-12', '<code>envelope.rs</code>'],
      ['StegoEngine', 'FR-13–FR-20، FR-34', '<code>stego/</code> (png وwav وavi وtext وpolyglot وdetect وmetrics)'],
      ['Container', 'FR-21–FR-25', '<code>container.rs</code> + <code>sealed.rs</code>'],
      ['ChatSession', 'FR-26–FR-29', '<code>chat.rs</code> (البروتوكول) + <code>net.rs</code> (النقل)'],
    ])}
    ${src(`التوثيق: القسم 3.9، ${figRef('3-2')} · haris_core/src`)}`,
  scene: (el) => diagramSlide(el, { spec: D.classDiagram, highlights: D.classHighlights, steps: STEPS.classes, figure: '3-2' }),
  actions: [figureAction],
};

// ---------------------------------------------------------------- قاعدة البيانات
const ddRows = (t) => AR.datadict.filter((r) => r.table === t).map((r) => [`<code>${r.field}</code>`, r.type, r.description]);
S.database = {
  html: () => `${fig('3-6')}<p>${AR.quotes.database}</p>${stepList()}<div data-dd></div>
    <p class="note">${AR.quotes.dbNote}</p>
    ${src(`التوثيق: القسم 3.12، ${figRef('3-6')}، الجدول 3-24 (ص ${DOC.datadict.table.page}) · مقارنة مع haris_core/src/store.rs (عبارات CREATE TABLE والدالة migrate())`)}`,
  scene: (el) => diagramSlide(el, {
    spec: D.erdDiagram,
    highlights: D.erdHighlights,
    steps: STEPS.database,
    figure: '3-6',
    onStep: (i, s) => {
      const host = document.querySelector('#panel [data-dd]');
      const names = ['key_pair', 'contact', 'conversation', 'chat_message', 'audit_log', 'setting'];
      if (host) {
        if (names.includes(s.id)) host.innerHTML = `<h3>الجدول 3-24: <code>${s.id}</code></h3>${table(['الحقل', 'النوع والقيد', 'الوصف والمصدر'], ddRows(s.id))}`;
        else if (s.id === 'impl') host.innerHTML = `<h3>التوثيق مقابل store.rs</h3>${table(['البند', 'الشكل 3-6 / الجدول 3-24', 'الكود'], [
          ['الجداول الستة وحقولها', 'موثقة', 'موجودة بالأسماء نفسها'],
          ['<code>contact.endpoint_id</code>', 'غير موثق', 'تضيفه الدالة <code>migrate()</code> لعنوان المحادثة'],
          ['الفهرس (operation_type, occurred_at)', 'مرسوم في الشكل 3-6', '<b>غير منشأ</b> (التصفية تعمل دون الفهرس)'],
          ['ON DELETE CASCADE', 'موثق', '<code>REFERENCES … ON DELETE CASCADE</code> + <code>PRAGMA foreign_keys = ON</code>'],
          ['مكان مفتاح تخزين المحادثة (مؤجل في الجدول 3-25)', 'لم يُحسم', 'صف في <code>setting</code> باسم <code>chat_storage_key.&lt;fingerprint&gt;</code>، مغلّف بالمفتاح العام للمستخدم'],
        ])}`;
        else host.innerHTML = '';
      }
    },
  }),
  actions: [figureAction],
};

export default S;
