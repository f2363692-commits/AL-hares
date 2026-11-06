// اختبارات صحة الأمثلة: كل محاكاة في المرجع تعتمد على هذه الدوال.
// تشغيل: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptBlock } from '../src/lib/aes.js';
import { gcmEncrypt, gcmDecrypt } from '../src/lib/gcm.js';
import { sha256 } from '../src/lib/sha256.js';
import { fromHex, hex, utf8, concat, bitsOf } from '../src/lib/bytes.js';
import { toyKey, modPow } from '../src/lib/rsatoy.js';
import { ssim, mse, psnr } from '../src/lib/metrics.js';
import * as A from '../src/lib/alharis.js';

const subtle = globalThis.crypto.subtle;

test('AES-256 — متجه FIPS 197 الملحق C.3', () => {
  const key = fromHex('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f');
  const pt = fromHex('00112233445566778899aabbccddeeff');
  assert.equal(hex(encryptBlock(key, pt)), '8ea2b7ca516745bfeafc49904b496089');
});

test('AES-128 — متجه FIPS 197 الملحق C.1', () => {
  const key = fromHex('000102030405060708090a0b0c0d0e0f');
  const pt = fromHex('00112233445566778899aabbccddeeff');
  assert.equal(hex(encryptBlock(key, pt)), '69c4e0d86a7b0430d8cdb78070b4c55a');
});

test('GCM — متجه الحارس في PLAN 1.1 (K=0, IV=0, P=0¹⁶)', () => {
  const r = gcmEncrypt(new Uint8Array(32), new Uint8Array(12), new Uint8Array(0), new Uint8Array(16));
  assert.equal(hex(r.ct), 'cea7403d4d606b6e074ec5d3baf39d18');
  assert.equal(hex(r.tag), 'd0d1c8a799996bf0265b98b5d48ab919');
});

test('GCM التعليمي يطابق WebCrypto مع AAD ونص غير مكتمل الكتل', async () => {
  for (let i = 0; i < 20; i++) {
    const key = crypto.getRandomValues(new Uint8Array(32));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const aad = crypto.getRandomValues(new Uint8Array(i * 3));
    const pt = crypto.getRandomValues(new Uint8Array(i * 7 + 1));
    const mine = gcmEncrypt(key, iv, aad, pt);
    const k = await subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']);
    const ref = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, k, pt));
    assert.equal(hex(concat(mine.ct, mine.tag)), hex(ref));
    assert.ok(gcmDecrypt(key, iv, aad, mine.ct, mine.tag).ok);
    const bad = Uint8Array.from(mine.ct);
    bad[0] ^= 1;
    assert.equal(gcmDecrypt(key, iv, aad, bad, mine.tag).ok, false);
  }
});

test('SHA-256 — متجه "abc" ومقارنة مع WebCrypto', async () => {
  assert.equal(hex(sha256(utf8('abc'))), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  for (const n of [0, 55, 56, 63, 64, 65, 200]) {
    const m = crypto.getRandomValues(new Uint8Array(n));
    assert.equal(hex(sha256(m)), hex(new Uint8Array(await subtle.digest('SHA-256', m))));
  }
});

test('PBKDF2 — متجه PLAN 1.1 ومتجه nfr.rs', async () => {
  assert.equal(hex(await A.deriveKey('password', utf8('salt'), 1)), '120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b');
  assert.equal(
    hex(await A.deriveKey('password', utf8('0123456789abcdef'), 1000)),
    '8514638175a45bc45eb1f22f04ff7d27f4f8be480498c455ff4b494ce8d1e7d2',
  );
});

test('RSA مصغّر: p=61, q=53, e=17 ← d=2753 (المثال الكلاسيكي)', () => {
  const k = toyKey(61, 53, 17);
  assert.equal(k.n, 3233n);
  assert.equal(k.d, 2753n);
  const c = modPow(65, k.e, k.n);
  assert.equal(c, 2790n);
  assert.equal(modPow(c, k.d, k.n), 65n);
});

test('ظرف ALHARIS1.: ذهاب وإياب، وتعديل كل بايت يُرفض (NFR-03)', async () => {
  const alice = await A.generateIdentity(2048, 'علياء');
  const bob = await A.generateIdentity(2048, 'بدر');
  const sealed = await A.envelopeSeal('سر 🔐', alice, [A.publicOnly(bob)]);
  const ok = await A.envelopeOpen(sealed.armored, [A.publicOnly(alice)], bob);
  assert.equal(ok.ok, true);
  assert.equal(ok.text, 'سر 🔐');
  const step = Math.max(1, Math.floor(sealed.binary.length / 40));
  for (let i = 0; i < sealed.binary.length; i += step) {
    const bad = Uint8Array.from(sealed.binary);
    bad[i] ^= 0x80;
    const r = await A.envelopeOpen(A.PREFIX + Buffer.from(bad).toString('base64'), [A.publicOnly(alice)], bob);
    assert.equal(r.ok, false, `البايت ${i}`);
  }
  const mallory = await A.generateIdentity(2048, 'م');
  const notMine = await A.envelopeOpen(sealed.armored, [A.publicOnly(alice)], mallory);
  assert.equal(notMine.code, 'NotForYou');
});

test('الكتلة المختومة v1 والمقاطع v2: الحذف والتبديل والقطع تُرفض', async () => {
  const pt = crypto.getRandomValues(new Uint8Array(300));
  const prot = { password: 'pw', iterations: 10_000 };
  const blob = await A.sealedSeal(A.MAGIC_CONTAINER, pt, prot);
  assert.equal(hex(await A.sealedOpen(A.MAGIC_CONTAINER, blob, prot)), hex(pt));
  const s = await A.streamSeal(A.MAGIC_CONTAINER, pt, prot, 64);
  assert.equal(s.chunks.length, 5);
  assert.equal((await A.streamOpen(A.MAGIC_CONTAINER, s.header, s.chunks, prot)).ok, true);
  const swapped = [s.chunks[1], s.chunks[0], ...s.chunks.slice(2)];
  assert.equal((await A.streamOpen(A.MAGIC_CONTAINER, s.header, swapped, prot)).failedAt, 0);
  const truncated = s.chunks.slice(0, 3);
  assert.equal((await A.streamOpen(A.MAGIC_CONTAINER, s.header, truncated, prot)).failedAt, 2);
  const dropped = [s.chunks[0], ...s.chunks.slice(2)];
  assert.equal((await A.streamOpen(A.MAGIC_CONTAINER, s.header, dropped, prot)).failedAt, 1);
});

test('Zero-Width: إدراج بعد أول حرف واستخراج الإطار', async () => {
  const frame = await A.frameSeal(A.payloadEncode(1, '', utf8('نص')), { password: 'pw', iterations: 10_000 });
  const out = A.zwEmbed('مرحبا بكم', frame);
  assert.equal(out.replace(/[​‌⁣]/g, ''), 'مرحبا بكم');
  assert.equal(hex(A.zwExtract(out)), hex(frame));
  assert.equal(bitsOf(frame).length, frame.length * 8);
});

test('المقاييس: صورتان متطابقتان ← MSE=0 وSSIM=1', () => {
  const img = new Uint8ClampedArray(16 * 16 * 4).map((_, i) => (i * 37) % 256);
  assert.equal(mse(img, img), 0);
  assert.equal(psnr(0, 255), Infinity);
  assert.ok(Math.abs(ssim(img, img, 16, 16) - 1) < 1e-12);
});
