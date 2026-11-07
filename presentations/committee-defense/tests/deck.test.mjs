// Consistency checks for the committee package: every slide has a definition and Arabic notes,
// titles are unique, and every evidence file referenced by the deck exists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const meta = JSON.parse(readFileSync(join(root, 'src/slides.meta.json'), 'utf8'));
const slidesSrc = readFileSync(join(root, 'src/slides.js'), 'utf8');
const notesSrc = readdirSync(join(root, 'tools/notes')).filter((f) => f.endsWith('.py')).map((f) => readFileSync(join(root, 'tools/notes', f), 'utf8')).join('\n');

test('31 slides, sequential numbers, unique ids and titles', () => {
  assert.equal(meta.length, 31);
  meta.forEach((s, i) => assert.equal(s.n, i + 1));
  assert.equal(new Set(meta.map((s) => s.id)).size, meta.length);
  assert.equal(new Set(meta.map((s) => s.title)).size, meta.length);
});

test('every slide has a definition in slides.js', () => {
  for (const s of meta) {
    const re = new RegExp(`S(\\.${s.id.replace(/-/g, '_')}|\\['${s.id}'\\]) = \\{`);
    assert.ok(re.test(slidesSrc), `missing slide ${s.id}`);
  }
});

test('every slide has Arabic speaker notes', () => {
  const nums = new Set([...notesSrc.matchAll(/(?:NOTES\[(\d+)\] = |\{(\d+): )dict\(/g)].map((m) => Number(m[1] ?? m[2])));
  for (const s of meta) assert.ok(nums.has(s.n), `missing notes for slide ${s.n}`);
  assert.equal(nums.size, meta.length);
});

test('every evidence file used by the prototype slides exists', () => {
  const ev = JSON.parse(readFileSync(join(root, 'src/data/evidence.json'), 'utf8'));
  for (const e of [...ev.windows, ...ev.android]) assert.ok(existsSync(join(root, 'dist', e.file)), e.file);
});

test('every scenario cites a status in Pass / Fail / Blocked', () => {
  const sc = JSON.parse(readFileSync(join(root, 'src/data/scenarios.json'), 'utf8')).scenarios;
  for (const s of sc) assert.ok(['Pass', 'Fail', 'Blocked'].includes(s.status), s.id);
});
