// الشرائح 9–17: حالات الاستخدام والمخططات الأصلية من التوثيق، معاد رسمها في 3D مع الشكل الأصلي للمقارنة.
import { DOC, STEPS, fig, figRef, stepList, src, table, list, say, figureAction } from './common.js';
import { diagramScene, figureOverlay } from '../scenes/diagram.js';
import { layersScene } from '../scenes/layers.js';
import { stepper } from '../lib/steps.js';
import * as D from '../data/diagrams.js';

const S = {};
const UC = Object.fromEntries(DOC.usecases.map((u) => [u.id, u]));
const INCLUDE = { 'UC-03': 'unlock', 'UC-04': 'unlock', 'UC-05': 'encrypt', 'UC-07': 'encrypt', 'UC-06': 'decrypt', 'UC-08': 'decrypt' };

/** مشهد مخطط: إعادة الرسم + الشكل الأصلي فوقه عند الطلب + خطوات الشرح. */
function diagramSlide(el, { spec, highlights, steps, figure, info, onStep }) {
  const d = diagramScene(el, { ...spec, info });
  const f = DOC.figures[figure];
  const overlay = figureOverlay(el, f.file, `Original Fig. ${figure} — ${f.caption} (Documentation §${f.sectionNo}, p. ${f.page})`);
  const st = d && stepper(el, {
    steps,
    onStep: (i, s) => {
      d.highlight(highlights[s.id] ?? null);
      return onStep?.(i, s);
    },
  });
  return { overlay, stepper: st, dispose() { st?.dispose(); overlay.dispose(); d?.dispose(); } };
}

const ucInfo = Object.fromEntries(DOC.usecases.map((u) => [u.id, `<b>${u.id} ${u.name}</b><br>${u.summary.brief}<br><span class="muted">${u.summary.pillar} · Table ${u.table.n}, p. ${u.table.page}</span>`]));

// 9 ---------------------------------------------------------------- Use Case Diagram
S['usecase-diagram'] = {
  html: () => `${fig('3-1')}
    ${table(['Actor', 'Type', 'Role (Table 3-1)'], DOC.actors.rows.map((a) => [`<b>${a.actor}</b>`, a.type, a.role]))}
    ${stepList()}
    ${src(`Documentation §3.3, §3.6, ${figRef('3-1')}, Table 3-1 (p. ${DOC.actors.table.page}), Table 3-9 (p. ${DOC.usecaseSummary.page}). The 3D view redraws every actor, use case, association and «include» of the figure; nothing is added.`)}`,
  scene: (el) => diagramSlide(el, { spec: D.usecaseDiagram, highlights: D.usecaseHighlights, steps: STEPS['usecase-diagram'], figure: '3-1', info: ucInfo }),
  actions: [figureAction],
  hint: 'Click a use case · ↑/↓ steps · "Original figure" shows Fig. 3-1 unchanged',
};

// 10 ---------------------------------------------------------------- Use case specifications
function ucSpec(u) {
  const inc = INCLUDE[u.id];
  return `<div class="ucspec">
    <h3>${u.id}: ${u.name}</h3>
    <p class="muted">Table ${u.table.n} · Documentation §${u.table.sectionNo} · page ${u.table.page} · ${u.summary.pillar}</p>
    <p>${u.intro}</p>
    ${table(['Field', 'Documented content'], [
      ['Primary actor', u.primary],
      ['Secondary actors', u.secondary],
      ['Description', u.description],
      ['Preconditions', u.pre],
      ['Basic scenario', `<ol class="tight">${u.basic.map((b) => `<li value="${b.id}">${b.text}</li>`).join('')}</ol>`],
      ['Alternative paths and exceptions', `<ul class="tight">${u.alt.map((a) => `<li><b>${a.id}.</b> ${a.text}</li>`).join('')}</ul>`],
      ['Postconditions', u.post],
      ['Associated requirements', u.reqs.join(', ')],
      ['«include» in Fig. 3-1', inc ? { unlock: 'Unlock Private Key', encrypt: 'Encrypt Payload (AES-256-GCM)', decrypt: 'Decrypt Payload (AES-256-GCM)' }[inc] : 'None'],
    ])}
  </div>`;
}
S['usecase-specs'] = {
  html: () => `${stepList('chips')}<div data-uc></div>
    ${src('Documentation §3.7, Tables 3-10 … 3-19 (pp. 54–62), extracted verbatim from the DOCX by tools/extract_doc.py')}`,
  scene: (el) => {
    const steps = DOC.usecases.map((u) => ({ id: u.id, title: `${u.id} ${u.name}`, body: u.summary.brief }));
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
        return `<p><b>Main flow:</b> ${u.basic.length} steps · <b>alternatives:</b> ${u.alt.map((a) => a.id).join(', ')}</p><p><b>Requirements:</b> ${u.reqs.join(', ')}</p>`;
      },
    });
  },
  actions: [figureAction],
  wide: true,
  hint: '↑/↓ or the chips: one use case per step · the panel shows its full documented specification',
};

// 11 ---------------------------------------------------------------- General Architecture (Fig. 1-1)
S['architecture-doc'] = {
  html: () => `${fig('1-1')}
    <p class="lead">${DOC.quotes.architecture.split('. The figure was produced')[0]}.</p>
    ${stepList()}
    <p class="note"><b>Documented design vs implementation:</b> the figure states "There is no central server in the architecture". The implemented chat transport (iroh) may route encrypted packets through n0 relay servers when a direct path fails — slides 34–35. The diagram itself is kept exactly as documented.</p>
    ${src(`Documentation §1.5, ${figRef('1-1')}`)}`,
  scene: (el) => diagramSlide(el, { spec: D.architectureDiagram, highlights: D.architectureHighlights, steps: STEPS['architecture-doc'], figure: '1-1' }),
  actions: [figureAction],
};

// 12 ---------------------------------------------------------------- Implementation architecture
S.architecture = {
  html: () => `<p class="lead">One repository, one shared security core, two platform builds — <b>not</b> two separate applications.</p>
    ${table(['Layer', 'Technology', 'Shared?'], [
      ['1 · Security core <code>haris_core</code>', 'Rust · RustCrypto (aes-gcm, rsa, pbkdf2, sha2) · rusqlite · iroh', 'Identical on both'],
      ['2 · Bridge <code>al_haris/rust/src/api</code>', 'flutter_rust_bridge 2.12 · opaque <code>UnlockedKey</code>', 'Identical on both'],
      ['3 · UI <code>al_haris/lib</code>', 'Flutter, Arabic RTL, light/dark', 'Shared code, platform branches'],
    ])}
    <h3>How Fig. 1-1 maps to the code</h3>
    ${table(['Fig. 1-1 component', 'Implemented in'], [
      ['User Interface', '<code>al_haris/lib/features/*/ui</code>'],
      ['The Four Engines', '<code>envelope.rs</code> · <code>stego/</code> · <code>container.rs</code> · <code>chat.rs</code>'],
      ['Cryptographic Core', '<code>crypto.rs</code> · <code>keys.rs</code> · <code>sealed.rs</code>'],
      ['Local Storage', '<code>store.rs</code> (SQLite) and <code>*.alh</code> files'],
      ['Direct connection', '<code>net.rs</code> over iroh (direct path, or n0 relay fallback)'],
    ])}
    <h3>Platform-specific behaviour (UI layer only)</h3>
    ${list(['Windows: folder selection, chosen restore folder, save-as, delete originals (FR-25, password mode), lock on window close.', 'Android: multiple-file selection, app-folder restore + share, QR scanning with camera, lock on resume after timeout, INTERNET/CAMERA permissions.'])}
    ${src('haris_core/src/*.rs · al_haris/rust/src/api · docs/CODE_AUDIT.md §1 · NFR-11')}`,
  scene: (el) => layersScene(el),
};

// 13 ---------------------------------------------------------------- Context diagram
S.context = {
  html: () => `${fig('3-3')}<p>${DOC.quotes.context}</p>${stepList()}${src(`Documentation §3.11, ${figRef('3-3')}`)}`,
  scene: (el) => diagramSlide(el, { spec: D.contextDiagram, highlights: D.contextHighlights, steps: STEPS.context, figure: '3-3' }),
  actions: [figureAction],
};

// 14/15 ---------------------------------------------------------------- DFD level 1
const symbols = () => table(['Symbol', 'Name', 'Meaning (Table 3-22)'], DOC.dfd.symbols.rows.map((r) => [r.symbol, `<b>${r.name}</b>`, r.meaning]));
const stores = (part) => table(['Store', 'Description', 'Requirements (Table 3-23)'], DOC.dfd.stores.rows.filter((r) => r.part === 'Both parts' || r.part === part).map((r) => [`<b>${r.store}</b>`, r.description, r.reqs]));
S.dfd1 = {
  html: () => `${fig('3-4')}<p>${DOC.quotes.dfd1}</p>${stepList()}${stores('Part one')}${symbols()}${src(`Documentation §3.11, ${figRef('3-4')}, Tables 3-22 and 3-23 (p. 68), Gane–Sarson notation [29]`)}`,
  scene: (el) => diagramSlide(el, { spec: D.dfd1Diagram, highlights: D.dfd1Highlights, steps: STEPS.dfd1, figure: '3-4' }),
  actions: [figureAction],
};
S.dfd2 = {
  html: () => `${fig('3-5')}<p>${DOC.quotes.dfd2}</p>${stepList()}${stores('Part two')}${src(`Documentation §3.11, ${figRef('3-5')}, Table 3-23`)}`,
  scene: (el) => diagramSlide(el, { spec: D.dfd2Diagram, highlights: D.dfd2Highlights, steps: STEPS.dfd2, figure: '3-5' }),
  actions: [figureAction],
};

// 16 ---------------------------------------------------------------- Class diagram
S.classes = {
  html: () => `${fig('3-2')}<p>${DOC.quotes.classes.split('; it will be detailed')[0]}.</p>${stepList()}
    ${table(['Class', 'Requirements', 'Implemented module'], [
      ['KeyIdentity', 'FR-01–FR-06', '<code>keys.rs</code>, contacts in <code>store.rs</code>'],
      ['CryptoCore', 'Table 2-1', '<code>crypto.rs</code> (AES-GCM, PBKDF2, SHA-256) + <code>keys.rs</code> (OAEP, PSS)'],
      ['AuditLog', 'FR-30–FR-31', '<code>store.rs</code> (<code>audit_log</code>)'],
      ['Envelope', 'FR-07–FR-12', '<code>envelope.rs</code>'],
      ['StegoEngine', 'FR-13–FR-20, FR-34', '<code>stego/</code> (png, wav, avi, text, polyglot, detect, metrics)'],
      ['Container', 'FR-21–FR-25', '<code>container.rs</code> + <code>sealed.rs</code>'],
      ['ChatSession', 'FR-26–FR-29', '<code>chat.rs</code> (protocol) + <code>net.rs</code> (transport)'],
    ])}
    ${src(`Documentation §3.9, ${figRef('3-2')} · haris_core/src`)}`,
  scene: (el) => diagramSlide(el, { spec: D.classDiagram, highlights: D.classHighlights, steps: STEPS.classes, figure: '3-2' }),
  actions: [figureAction],
};

// 17 ---------------------------------------------------------------- Database
const ddRows = (t) => DOC.datadict.rows.filter((r) => r.table === t).map((r) => [`<code>${r.field}</code>`, r.type, r.description]);
S.database = {
  html: () => `${fig('3-6')}<p>${DOC.quotes.database}</p>${stepList()}<div data-dd></div>
    <p class="note">${DOC.quotes.dbNote}</p>
    ${src(`Documentation §3.12, ${figRef('3-6')}, Table 3-24 (p. ${DOC.datadict.table.page}) · checked against haris_core/src/store.rs (CREATE TABLE statements, migrate())`)}`,
  scene: (el) => diagramSlide(el, {
    spec: D.erdDiagram,
    highlights: D.erdHighlights,
    steps: STEPS.database,
    figure: '3-6',
    onStep: (i, s) => {
      const host = document.querySelector('#panel [data-dd]');
      const names = ['key_pair', 'contact', 'conversation', 'chat_message', 'audit_log', 'setting'];
      if (host) {
        if (names.includes(s.id)) host.innerHTML = `<h3>Table 3-24: <code>${s.id}</code></h3>${table(['Field', 'Type and constraint', 'Description and source'], ddRows(s.id))}`;
        else if (s.id === 'impl') host.innerHTML = `<h3>Documentation vs store.rs</h3>${table(['Item', 'Fig. 3-6 / Table 3-24', 'Code'], [
          ['Six tables and their fields', 'Documented', 'Present, same names'],
          ['<code>contact.endpoint_id</code>', 'Not documented', 'Added by <code>migrate()</code> for the chat address'],
          ['Index (operation_type, occurred_at)', 'Shown in Fig. 3-6', '<b>Not created</b> (filtering still works, without the index)'],
          ['ON DELETE CASCADE', 'Documented', '<code>REFERENCES … ON DELETE CASCADE</code> + <code>PRAGMA foreign_keys = ON</code>'],
          ['Chat storage key location (Table 3-25 deferred)', 'Not settled', '<code>setting</code> row <code>chat_storage_key.&lt;fingerprint&gt;</code>, wrapped with the user\'s RSA key'],
        ])}`;
        else host.innerHTML = '';
      }
    },
  }),
  actions: [figureAction],
};

export default S;
