// اختبار دخان: كل فصل يُبنى HTML بلا خطأ (يكشف المتغيرات غير المعرّفة والمعادلات المكسورة).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS, GROUPS } from '../src/chapters/index.js';

test('كل الفصول تُعرض، ومعرّفاتها فريدة، ومجموعاتها معروفة', () => {
  const ids = new Set();
  for (const ch of CHAPTERS) {
    assert.ok(!ids.has(ch.id), `معرّف مكرر ${ch.id}`);
    ids.add(ch.id);
    assert.ok(GROUPS.some((g) => g.id === ch.group), `مجموعة غير معروفة في ${ch.id}`);
    const html = ch.html();
    assert.ok(html.length > 500, `${ch.id} قصير جدًا`);
    assert.ok(!html.includes('undefined'), `${ch.id} يحوي undefined`);
    assert.ok(!html.includes('katex-error'), `${ch.id} فيه معادلة لم تُعرض`);
  }
});

test('كل روابط #/ الداخلية تشير إلى فصول موجودة', () => {
  const ids = new Set(CHAPTERS.map((c) => c.id));
  for (const ch of CHAPTERS) {
    for (const m of ch.html().matchAll(/href="#\/([\w-]+)"/g)) assert.ok(ids.has(m[1]), `${ch.id} → ${m[1]}`);
  }
});
