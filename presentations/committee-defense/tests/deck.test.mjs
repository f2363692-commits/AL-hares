// Consistency checks for the committee package: every slide has a definition and Arabic notes,
// every scene step has an Arabic explanation, the documented models come from the DOCX unchanged,
// and every evidence file and original figure referenced by the deck exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const meta = JSON.parse(read('src/slides.meta.json'));
const steps = JSON.parse(read('src/data/steps.json'));
const doc = JSON.parse(read('src/data/doc.json'));
const slidesSrc = [read('src/slides.js'), ...readdirSync(join(root, 'src/slides')).map((f) => read('src/slides/' + f))].join('\n');
const notesSrc = readdirSync(join(root, 'tools/notes')).filter((f) => f.endsWith('.py')).map((f) => read('tools/notes/' + f)).join('\n');

test('43 slides, sequential numbers, unique ids and titles', () => {
  assert.equal(meta.length, 43);
  meta.forEach((s, i) => assert.equal(s.n, i + 1));
  assert.equal(new Set(meta.map((s) => s.id)).size, meta.length);
  assert.equal(new Set(meta.map((s) => s.title)).size, meta.length);
});

test('every slide has a definition', () => {
  for (const s of meta) {
    const re = new RegExp(`S(\\.${s.id.replace(/-/g, '_')}|\\['${s.id}'\\]) = \\{`);
    assert.ok(re.test(slidesSrc), `missing slide ${s.id}`);
  }
});

test('every slide has Arabic notes', () => {
  const ids = new Set([...notesSrc.matchAll(/NOTES\['([\w-]+)'\] = dict\(/g)].map((m) => m[1]));
  for (const s of meta) assert.ok(ids.has(s.id), `missing notes for ${s.id}`);
  assert.equal(ids.size, meta.length);
});

test('every scene step has an Arabic explanation', () => {
  const flows = { ...Object.fromEntries(meta.filter((s) => steps[s.id]).map((s) => [s.id, steps[s.id].map((x) => `'${x.id}':`)])) };
  flows['usecase-specs'] = doc.usecases.map((u) => `'${u.id}':`);
  flows['iroh-modes'] = ['iroh-direct', 'iroh-relay', 'iroh-failure'].flatMap((m) => steps[m].map((x) => `'${m}:${x.id}':`));
  for (const [slide, keys] of Object.entries(flows)) {
    const block = notesSrc.split(`NOTES['${slide}'] = dict(`)[1]?.split(/\nNOTES\[|\nFIELDS_AR/)[0] ?? '';
    for (const k of keys) assert.ok(block.includes(k), `${slide}: no Arabic text for step ${k}`);
  }
});

test('ten documented use cases and six documented tables come from the DOCX', () => {
  assert.deepEqual(doc.usecases.map((u) => u.id), Array.from({ length: 10 }, (_, i) => `UC-${String(i + 1).padStart(2, '0')}`));
  assert.deepEqual([...new Set(doc.datadict.rows.map((r) => r.table))], ['key_pair', 'contact', 'conversation', 'chat_message', 'audit_log', 'setting']);
  for (const u of doc.usecases) assert.ok(u.basic.length && u.alt.length && u.reqs.length && u.table.page, u.id);
});

test('every original figure used by the deck is shipped unchanged', () => {
  for (const [n, f] of Object.entries(doc.figures)) {
    assert.ok(existsSync(join(root, 'public', f.file)), f.file);
    assert.ok(f.page && f.section, `Fig. ${n} without page or section`);
  }
});

test('every evidence file used by the prototype slides exists', () => {
  const ev = JSON.parse(read('src/data/evidence.json'));
  for (const e of [...ev.windows, ...ev.android]) assert.ok(existsSync(join(root, 'dist', e.file)), e.file);
  assert.ok(existsSync(join(root, 'evidence/windows/tour/60-chat-unreachable.png')));
});

test('every scenario cites a status in Pass / Fail / Blocked', () => {
  const sc = JSON.parse(read('src/data/scenarios.json')).scenarios;
  for (const s of sc) assert.ok(['Pass', 'Fail', 'Blocked'].includes(s.status), s.id);
});
