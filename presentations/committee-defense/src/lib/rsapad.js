// ترميز RSA-OAEP وRSA-PSS خطوة بخطوة حسب RFC 8017 (SHA-256، MGF1-SHA-256، ملصق فارغ، ملح 32 بايت)
// على مفتاح RSA-2048 حقيقي. النتيجة تُفحص بـ WebCrypto: إن فكّها أو قبلها المتصفح فالترميز صحيح.
import { sha256 } from './sha256.js';
import { concat, xor, randomBytes } from './bytes.js';
import { modPow } from './rsatoy.js';

const subtle = globalThis.crypto.subtle;
const H_LEN = 32;

const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
const toBig = (b) => BigInt('0x' + (Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('') || '0'));
function toBytes(x, len) {
  const out = new Uint8Array(len);
  for (let i = len - 1; i >= 0; i--) {
    out[i] = Number(x & 0xffn);
    x >>= 8n;
  }
  return out;
}

/** n, e, d من المفتاح الخاص (JWK). */
export async function rsaNumbers(identity) {
  const jwk = await subtle.exportKey('jwk', identity.pssPriv);
  const nb = fromB64url(jwk.n);
  return { n: toBig(nb), e: toBig(fromB64url(jwk.e)), d: toBig(fromB64url(jwk.d)), k: nb.length, bits: nb.length * 8 };
}

/** MGF1-SHA-256 (RFC 8017 B.2.1). */
export function mgf1(seed, len) {
  const out = new Uint8Array(len);
  for (let c = 0, off = 0; off < len; c++, off += H_LEN) {
    const h = sha256(concat(seed, Uint8Array.of(c >>> 24, (c >>> 16) & 255, (c >>> 8) & 255, c & 255)));
    out.set(h.subarray(0, Math.min(H_LEN, len - off)), off);
  }
  return out;
}

/** EME-OAEP ثم RSAEP، مع كل القيم الوسيطة، والتحقق بفك WebCrypto. */
export async function oaepTrace(identity, K) {
  const { n, e, k } = await rsaNumbers(identity);
  const lHash = sha256(new Uint8Array(0));
  const ps = new Uint8Array(k - K.length - 2 * H_LEN - 2);
  const DB = concat(lHash, ps, Uint8Array.of(1), K);
  const seed = randomBytes(H_LEN);
  const dbMask = mgf1(seed, k - H_LEN - 1);
  const maskedDB = xor(DB, dbMask);
  const seedMask = mgf1(maskedDB, H_LEN);
  const maskedSeed = xor(seed, seedMask);
  const EM = concat(Uint8Array.of(0), maskedSeed, maskedDB);
  const c = toBytes(modPow(toBig(EM), e, n), k);
  // التحقق المستقل: WebCrypto يفك ما رمّزناه بأيدينا
  const back = new Uint8Array(await subtle.decrypt({ name: 'RSA-OAEP' }, identity.oaepPriv, c));
  return { k, lHash, ps, DB, seed, dbMask, maskedDB, seedMask, maskedSeed, EM, c, back, ok: back.length === K.length && back.every((x, i) => x === K[i]) };
}

/** فك يدوي بالمفتاح الخاص: m = c^d mod n ثم إزالة الأقنعة. */
export async function oaepUnwrapTrace(identity, c) {
  const { n, d, k } = await rsaNumbers(identity);
  const EM = toBytes(modPow(toBig(c), d, n), k);
  const maskedSeed = EM.subarray(1, 1 + H_LEN);
  const maskedDB = EM.subarray(1 + H_LEN);
  const seed = xor(maskedSeed, mgf1(maskedDB, H_LEN));
  const DB = xor(maskedDB, mgf1(seed, k - H_LEN - 1));
  const sep = DB.indexOf(1, H_LEN);
  return { EM, seed, DB, lHashOk: DB.subarray(0, H_LEN).every((x, i) => x === sha256(new Uint8Array(0))[i]), K: DB.subarray(sep + 1) };
}

/** EMSA-PSS ثم RSASP1، والتحقق بـ WebCrypto على الرسالة الأصلية. */
export async function pssTrace(identity, M) {
  const { n, d, e, k, bits } = await rsaNumbers(identity);
  const emBits = bits - 1;
  const emLen = Math.ceil(emBits / 8);
  const mHash = sha256(M);
  const salt = randomBytes(H_LEN);
  const Mp = concat(new Uint8Array(8), mHash, salt);
  const H = sha256(Mp);
  const PS = new Uint8Array(emLen - H_LEN - H_LEN - 2);
  const DB = concat(PS, Uint8Array.of(1), salt);
  const dbMask = mgf1(H, emLen - H_LEN - 1);
  const maskedDB = xor(DB, dbMask);
  maskedDB[0] &= 0xff >> (8 * emLen - emBits);
  const EM = concat(maskedDB, H, Uint8Array.of(0xbc));
  const s = toBytes(modPow(toBig(EM), d, n), k);
  const webcrypto = await subtle.verify({ name: 'RSA-PSS', saltLength: H_LEN }, identity.pssPub, s, M);
  // تحقق يدوي: s^e mod n يعيد EM
  const back = toBytes(modPow(toBig(s), e, n), emLen);
  return { mHash, salt, Mp, H, DB, maskedDB, EM, s, webcrypto, recovered: back.every((x, i) => x === EM[i]) };
}

export { toBig, toBytes };
