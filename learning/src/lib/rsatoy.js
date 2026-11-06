// RSA مصغّر بأعداد صغيرة لفهم الرياضيات فقط — غير آمن إطلاقًا.
// الحارس يستخدم مفاتيح 2048/3072/4096 بت عبر مكتبة rsa (RustCrypto) مع OAEP وPSS.

export function modPow(base, exp, mod) {
  let b = BigInt(base) % BigInt(mod);
  let e = BigInt(exp);
  const m = BigInt(mod);
  let r = 1n;
  while (e > 0n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return r;
}

export function gcd(a, b) {
  a = BigInt(a);
  b = BigInt(b);
  while (b) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}

// خوارزمية إقليدس الموسّعة مع حفظ الخطوات للعرض.
export function egcd(a, b) {
  a = BigInt(a);
  b = BigInt(b);
  const steps = [];
  let [r0, r1, s0, s1, t0, t1] = [a, b, 1n, 0n, 0n, 1n];
  while (r1 !== 0n) {
    const q = r0 / r1;
    steps.push({ q, r0, r1 });
    [r0, r1] = [r1, r0 - q * r1];
    [s0, s1] = [s1, s0 - q * s1];
    [t0, t1] = [t1, t0 - q * t1];
  }
  return { g: r0, x: s0, y: t0, steps };
}

export function modInv(a, m) {
  const { g, x } = egcd(a, m);
  if (g !== 1n) return null;
  return ((x % BigInt(m)) + BigInt(m)) % BigInt(m);
}

export function isPrime(n) {
  n = Number(n);
  if (n < 2) return false;
  for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
  return true;
}

export const SMALL_PRIMES = Array.from({ length: 400 }, (_, i) => i).filter(isPrime);

/** توليد مفتاح مصغّر: يعيد كل القيم الوسيطة للعرض. */
export function toyKey(p, q, e = 17) {
  p = BigInt(p);
  q = BigInt(q);
  e = BigInt(e);
  const n = p * q;
  const phi = (p - 1n) * (q - 1n);
  const ok = isPrime(p) && isPrime(q) && p !== q && gcd(e, phi) === 1n && e < phi;
  const d = ok ? modInv(e, phi) : null;
  return { p, q, n, phi, e, d, ok };
}

// مراحل الأس السريع (square-and-multiply) لعرضها خطوة بخطوة.
export function modPowSteps(base, exp, mod) {
  const m = BigInt(mod);
  let b = BigInt(base) % m;
  let e = BigInt(exp);
  let r = 1n;
  const steps = [];
  let i = 0;
  while (e > 0n) {
    const bit = e & 1n;
    if (bit) r = (r * b) % m;
    steps.push({ i, bit: Number(bit), b, r });
    b = (b * b) % m;
    e >>= 1n;
    i++;
  }
  return { r, steps };
}
