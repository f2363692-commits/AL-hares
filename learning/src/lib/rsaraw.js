// RSA الخام بأعداد BigInt على مفاتيح WebCrypto حقيقية، لتشريح OAEP وPSS (RFC 8017) للعرض.
// يُتحقق من الصحة بأن يقبل WebCrypto ما نبنيه يدويًا، وبأن نفك يدويًا ما يبنيه WebCrypto.
import { sha256 } from './sha256.js';
import { concat, u32be, xor, fromB64 } from './bytes.js';

const b64u = (s) => fromB64(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
export const os2ip = (b) => BigInt('0x' + (Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('') || '0'));
export function i2osp(x, len) {
  const h = x.toString(16).padStart(len * 2, '0');
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = parseInt(h.substr(2 * i, 2), 16);
  return out;
}

export function modPow(b, e, m) {
  let r = 1n;
  b %= m;
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return r;
}

/** n, e, d من مفتاح WebCrypto خاص قابل للتصدير. */
export async function rawKey(privateKey) {
  const j = await crypto.subtle.exportKey('jwk', privateKey);
  const n = os2ip(b64u(j.n));
  return { n, e: os2ip(b64u(j.e)), d: os2ip(b64u(j.d)), k: b64u(j.n).length, bits: n.toString(2).length };
}

// MGF1 مع SHA-256: T = H(seed‖0) ‖ H(seed‖1) ‖ …
export function mgf1(seed, len) {
  const parts = [];
  for (let c = 0; parts.length * 32 < len; c++) parts.push(sha256(concat(seed, u32be(c))));
  return concat(...parts).subarray(0, len);
}

const L_HASH = sha256(new Uint8Array(0)); // label فارغ كما في Oaep::new

/** ترميز EME-OAEP، يعيد كل الأجزاء الوسيطة. */
export function oaepEncode(M, k, seed = crypto.getRandomValues(new Uint8Array(32))) {
  const hLen = 32;
  if (M.length > k - 2 * hLen - 2) throw new Error('الرسالة أطول من سعة OAEP');
  const PS = new Uint8Array(k - M.length - 2 * hLen - 2);
  const DB = concat(L_HASH, PS, Uint8Array.of(1), M);
  const dbMask = mgf1(seed, k - hLen - 1);
  const maskedDB = xor(DB, dbMask);
  const seedMask = mgf1(maskedDB, hLen);
  const maskedSeed = xor(seed, seedMask);
  const EM = concat(Uint8Array.of(0), maskedSeed, maskedDB);
  return { lHash: L_HASH, PS, DB, seed, dbMask, maskedDB, seedMask, maskedSeed, EM };
}

export function oaepDecode(EM) {
  const hLen = 32;
  const maskedSeed = EM.subarray(1, 1 + hLen);
  const maskedDB = EM.subarray(1 + hLen);
  const seed = xor(maskedSeed, mgf1(maskedDB, hLen));
  const DB = xor(maskedDB, mgf1(seed, maskedDB.length));
  const one = DB.indexOf(1, hLen);
  return { Y: EM[0], seed, DB, lHashOk: L_HASH.every((b, i) => b === DB[i]), M: DB.subarray(one + 1), psLen: one - hLen };
}

/** فك توقيع PSS خامًا: EM = s^e mod n، ثم استخراج salt وH. */
export function pssDecode(EM, emBits) {
  const hLen = 32;
  const emLen = EM.length;
  const maskedDB = EM.subarray(0, emLen - hLen - 1);
  const H = EM.subarray(emLen - hLen - 1, emLen - 1);
  const trailer = EM[emLen - 1];
  const DB = xor(maskedDB, mgf1(H, maskedDB.length));
  DB[0] &= 0xff >> (8 * emLen - emBits);
  const sep = DB.indexOf(1);
  const salt = DB.subarray(sep + 1);
  return { maskedDB, H, trailer, DB, salt, psLen: sep };
}

/** إعادة حساب H' = SHA-256(0x00×8 ‖ mHash ‖ salt) للتحقق. */
export function pssHashPrime(mHash, salt) {
  return sha256(concat(new Uint8Array(8), mHash, salt));
}
