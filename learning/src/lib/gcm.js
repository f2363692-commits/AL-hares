// GCM تعليمي حسب NIST SP 800-38D، مكتوب حرفيًا من المعادلات مع تتبّع كامل.
// للعرض فقط؛ يُقارَن ناتجه مع WebCrypto في المحاكاة وفي tests/.

import { encryptBlock, expandKey } from './aes.js';
import { concat, hex } from './bytes.js';

const R = 0xe1n << 120n;

export const toBig = (b) => BigInt('0x' + (hex(b) || '0'));
export function fromBig(x) {
  const s = x.toString(16).padStart(32, '0');
  const out = new Uint8Array(16);
  for (let i = 0; i < 16; i++) out[i] = parseInt(s.substr(2 * i, 2), 16);
  return out;
}

// الضرب في GF(2^128) — الخوارزمية 1 في SP 800-38D. البت 0 هو الأعلى في أول بايت.
export function gfMul(X, Y) {
  let Z = 0n;
  let V = Y;
  for (let i = 127n; i >= 0n; i--) {
    if ((X >> i) & 1n) Z ^= V;
    V = V & 1n ? (V >> 1n) ^ R : V >> 1n;
  }
  return Z;
}

function blocksOf(data) {
  const out = [];
  for (let i = 0; i < data.length; i += 16) {
    const b = new Uint8Array(16);
    b.set(data.subarray(i, i + 16));
    out.push(b);
  }
  return out;
}

function lenBlock(aadLen, ctLen) {
  const b = new Uint8Array(16);
  const v = new DataView(b.buffer);
  v.setBigUint64(0, BigInt(aadLen) * 8n);
  v.setBigUint64(8, BigInt(ctLen) * 8n);
  return b;
}

// زيادة آخر 32 بت من كتلة العدّاد (inc32).
export function inc32(block) {
  const out = Uint8Array.from(block);
  const v = new DataView(out.buffer);
  v.setUint32(12, (v.getUint32(12) + 1) >>> 0);
  return out;
}

/**
 * تشفير GCM كامل بمتجه 96-bit مع التتبّع.
 * يعيد: { ct, tag, trace: { H, J0, counters[], keystream[], ghash[] (قيم Y بعد كل كتلة), S, EJ0 } }
 */
export function gcmEncrypt(key, iv, aad, pt) {
  if (iv.length !== 12) throw new Error('هذا العرض يدعم nonce بطول 12 بايت فقط (كما في الحارس)');
  const ks = expandKey(key);
  const H = encryptBlock(ks, new Uint8Array(16));
  const J0 = concat(iv, Uint8Array.of(0, 0, 0, 1));
  const counters = [];
  const keystream = [];
  const ct = new Uint8Array(pt.length);
  let cb = J0;
  for (let i = 0; i < pt.length; i += 16) {
    cb = inc32(cb);
    const k = encryptBlock(ks, cb);
    counters.push(cb);
    keystream.push(k);
    for (let j = 0; j < 16 && i + j < pt.length; j++) ct[i + j] = pt[i + j] ^ k[j];
  }
  const { S, steps } = ghash(H, aad, ct);
  const EJ0 = encryptBlock(ks, J0);
  const tag = fromBig(toBig(EJ0) ^ S);
  return { ct, tag, trace: { H, J0, counters, keystream, ghash: steps, S: fromBig(S), EJ0 } };
}

// GHASH_H(A ‖ 0^v ‖ C ‖ 0^u ‖ [len(A)]64 ‖ [len(C)]64)
export function ghash(H, aad, ct) {
  const h = toBig(H);
  const input = [
    ...blocksOf(aad).map((b) => ({ kind: 'AAD', b })),
    ...blocksOf(ct).map((b) => ({ kind: 'C', b })),
    { kind: 'len', b: lenBlock(aad.length, ct.length) },
  ];
  let Y = 0n;
  const steps = [];
  for (const { kind, b } of input) {
    Y = gfMul(Y ^ toBig(b), h);
    steps.push({ kind, block: b, Y: fromBig(Y) });
  }
  return { S: Y, steps };
}

// فك GCM: التحقق من الوسم أولًا، ولا يُعاد أي نص صريح عند الفشل (NFR-03).
export function gcmDecrypt(key, iv, aad, ct, tag) {
  const ks = expandKey(key);
  const H = encryptBlock(ks, new Uint8Array(16));
  const J0 = concat(iv, Uint8Array.of(0, 0, 0, 1));
  const { S } = ghash(H, aad, ct);
  const expected = fromBig(toBig(encryptBlock(ks, J0)) ^ S);
  let d = 0;
  for (let i = 0; i < 16; i++) d |= expected[i] ^ tag[i];
  if (d !== 0) return { ok: false, expected };
  const pt = new Uint8Array(ct.length);
  let cb = J0;
  for (let i = 0; i < ct.length; i += 16) {
    cb = inc32(cb);
    const k = encryptBlock(ks, cb);
    for (let j = 0; j < 16 && i + j < ct.length; j++) pt[i + j] = ct[i + j] ^ k[j];
  }
  return { ok: true, pt, expected };
}
