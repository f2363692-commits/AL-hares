// AES تعليمي (FIPS 197) مع تتبّع كل جولة، للعرض فقط.
// التطبيق نفسه لا يستخدم هذا الملف: النواة تستخدم مكتبة aes-gcm من RustCrypto (NFR-01).
// يُتحقق منه في tests/ بمتجه FIPS 197 وبمقارنة ناتجه مع WebCrypto.

const SBOX = new Uint8Array(256);
const INV_SBOX = new Uint8Array(256);

// مضاعفة في GF(2^8) بكثير الحدود x^8 + x^4 + x^3 + x + 1 (0x11B).
export function gmul(a, b) {
  let p = 0;
  for (let i = 0; i < 8; i++) {
    if (b & 1) p ^= a;
    const hi = a & 0x80;
    a = (a << 1) & 0xff;
    if (hi) a ^= 0x1b;
    b >>= 1;
  }
  return p;
}

// بناء S-box رياضيًا: المعكوس الضربي في GF(2^8) ثم التحويل التآلفي.
(function buildSbox() {
  const inv = new Uint8Array(256);
  for (let x = 1; x < 256; x++) for (let y = 1; y < 256; y++) if (gmul(x, y) === 1) { inv[x] = y; break; }
  for (let x = 0; x < 256; x++) {
    const b = inv[x];
    let s = b;
    for (let i = 1; i <= 4; i++) s ^= ((b << i) | (b >>> (8 - i))) & 0xff;
    s ^= 0x63;
    SBOX[x] = s;
    INV_SBOX[s] = x;
  }
})();

export { SBOX, INV_SBOX };

const RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

// توسيع المفتاح: 16/24/32 بايت ← (Nr+1) مفاتيح جولة كل منها 16 بايت.
export function expandKey(key) {
  const nk = key.length / 4;
  if (![4, 6, 8].includes(nk)) throw new Error('طول مفتاح AES غير صالح');
  const nr = nk + 6;
  const w = [];
  for (let i = 0; i < nk; i++) w.push(Array.from(key.slice(4 * i, 4 * i + 4)));
  for (let i = nk; i < 4 * (nr + 1); i++) {
    let t = w[i - 1].slice();
    if (i % nk === 0) {
      t = [t[1], t[2], t[3], t[0]].map((b) => SBOX[b]);
      t[0] ^= RCON[i / nk - 1];
    } else if (nk > 6 && i % nk === 4) {
      t = t.map((b) => SBOX[b]);
    }
    w.push(w[i - nk].map((b, j) => b ^ t[j]));
  }
  const roundKeys = [];
  for (let r = 0; r <= nr; r++) roundKeys.push(Uint8Array.from(w.slice(4 * r, 4 * r + 4).flat()));
  return { nr, roundKeys };
}

// الحالة 4×4 مخزّنة عمودًا بعد عمود كما في المعيار: state[r + 4c].
const subBytes = (s) => s.map((b) => SBOX[b]);

function shiftRows(s) {
  const o = new Uint8Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[r + 4 * c] = s[r + 4 * ((c + r) % 4)];
  return o;
}

function mixColumns(s) {
  const o = new Uint8Array(16);
  for (let c = 0; c < 4; c++) {
    const [a0, a1, a2, a3] = s.slice(4 * c, 4 * c + 4);
    o[4 * c] = gmul(a0, 2) ^ gmul(a1, 3) ^ a2 ^ a3;
    o[4 * c + 1] = a0 ^ gmul(a1, 2) ^ gmul(a2, 3) ^ a3;
    o[4 * c + 2] = a0 ^ a1 ^ gmul(a2, 2) ^ gmul(a3, 3);
    o[4 * c + 3] = gmul(a0, 3) ^ a1 ^ a2 ^ gmul(a3, 2);
  }
  return o;
}

const addRoundKey = (s, k) => s.map((b, i) => b ^ k[i]);

/**
 * تشفير كتلة واحدة 16 بايت مع تتبّع.
 * trace: قائمة خطوات {round, step, state} حيث step ∈ input|SubBytes|ShiftRows|MixColumns|AddRoundKey.
 */
export function encryptBlock(key, block, wantTrace = false) {
  const { nr, roundKeys } = typeof key.nr === 'number' ? key : expandKey(key);
  const trace = [];
  const log = (round, step, state) => wantTrace && trace.push({ round, step, state: Uint8Array.from(state) });
  let s = Uint8Array.from(block);
  log(0, 'input', s);
  s = addRoundKey(s, roundKeys[0]);
  log(0, 'AddRoundKey', s);
  for (let r = 1; r <= nr; r++) {
    s = subBytes(s);
    log(r, 'SubBytes', s);
    s = shiftRows(s);
    log(r, 'ShiftRows', s);
    if (r < nr) {
      s = mixColumns(s);
      log(r, 'MixColumns', s);
    }
    s = addRoundKey(s, roundKeys[r]);
    log(r, 'AddRoundKey', s);
  }
  return wantTrace ? { out: s, trace, nr, roundKeys } : s;
}

// عدد البتات المختلفة بين كتلتين: لقياس أثر الانهيار (avalanche).
export function bitDiff(a, b) {
  let n = 0;
  for (let i = 0; i < a.length; i++) {
    let v = a[i] ^ b[i];
    while (v) {
      n += v & 1;
      v >>= 1;
    }
  }
  return n;
}
