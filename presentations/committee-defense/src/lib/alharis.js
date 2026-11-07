// إعادة بناء صيغ الحارس الثنائية في المتصفح عبر WebCrypto، بايتًا ببايت كما في النواة:
//   envelope.rs (ALHARIS1.)، sealed.rs (الصيغة 1 و2 STREAM)، stego/mod.rs (الحمولة والإطار)،
//   stego/text.rs (Zero-Width)، stego/polyglot.rs.
// الغرض تعليمي: لتشريح البايتات وتجربة التلاعب. التطبيق الحقيقي يعمل بنواة Rust.

import { b64, concat, equal, fromB64, fromUtf8, readU16, readU32, u16be, u32be, utf8 } from './bytes.js';

const subtle = globalThis.crypto.subtle;

// رسائل الأخطاء نفسها في haris_core/src/error.rs (FR-11).
export const ERR = {
  InvalidFormat: 'صيغة غير صالحة',
  UnknownSender: 'مرسل غير معروف',
  BadSignature: 'توقيع غير صالح',
  NotForYou: 'الرسالة ليست موجهة لك',
  Integrity: 'البيانات معدّلة أو كلمة مرور خاطئة',
};

export class HarisError extends Error {
  constructor(code, detail) {
    super(ERR[code] ?? code);
    this.code = code;
    this.detail = detail;
  }
}

export const PREFIX = 'ALHARIS1.';
export const PBKDF2_ITERATIONS = 100_000;
export const MIN_ITER = 10_000;
export const MAX_ITER = 10_000_000;
export const MAGIC_CONTAINER = utf8('ALHC');
export const MAGIC_STEGO = utf8('ALH1');

export const sha256 = async (data) => new Uint8Array(await subtle.digest('SHA-256', data));

// ---------- الهوية: زوج RSA واحد يُستخدم للتغليف (OAEP) وللتوقيع (PSS)، كما في keys.rs ----------

export async function generateIdentity(bits = 2048, name = '') {
  const pair = await subtle.generateKey(
    { name: 'RSA-PSS', modulusLength: bits, publicExponent: Uint8Array.of(1, 0, 1), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  return identityFrom(pair.privateKey, pair.publicKey, name, bits);
}

async function identityFrom(pssPriv, pssPub, name, bits) {
  const spki = new Uint8Array(await subtle.exportKey('spki', pssPub));
  const pkcs8 = new Uint8Array(await subtle.exportKey('pkcs8', pssPriv));
  const oaep = { name: 'RSA-OAEP', hash: 'SHA-256' };
  return {
    name,
    bits,
    spki,
    pkcs8,
    fp: await sha256(spki), // البصمة = SHA-256 على DER للمفتاح العام (SPKI)
    pssPriv,
    pssPub,
    oaepPub: await subtle.importKey('spki', spki, oaep, true, ['encrypt']),
    oaepPriv: await subtle.importKey('pkcs8', pkcs8, oaep, true, ['decrypt']),
  };
}

export const publicOnly = (id) => ({ name: id.name, bits: id.bits, spki: id.spki, fp: id.fp, pssPub: id.pssPub, oaepPub: id.oaepPub });

export function toPem(der, label) {
  const body = b64(der).match(/.{1,64}/g).join('\n');
  return `-----BEGIN ${label}-----\n${body}\n-----END ${label}-----\n`;
}

// RSA-OAEP مع SHA-256 (MGF1-SHA256 وlabel فارغ) — مثل Oaep::new::<Sha256>().
export const oaepWrap = async (pub, key32) => new Uint8Array(await subtle.encrypt({ name: 'RSA-OAEP' }, pub.oaepPub, key32));
export async function oaepUnwrap(me, wrapped) {
  try {
    const k = new Uint8Array(await subtle.decrypt({ name: 'RSA-OAEP' }, me.oaepPriv, wrapped));
    if (k.length !== 32) throw new Error();
    return k;
  } catch {
    throw new HarisError('Integrity', 'فشل فك تغليف RSA-OAEP');
  }
}

// RSA-PSS مع SHA-256 وطول salt = 32 بايت (Pss::new يستخدم طول الملخّص كطول للـ salt).
export const pssSign = async (me, msg) =>
  new Uint8Array(await subtle.sign({ name: 'RSA-PSS', saltLength: 32 }, me.pssPriv, msg));
export const pssVerify = async (pub, msg, sig) => subtle.verify({ name: 'RSA-PSS', saltLength: 32 }, pub.pssPub, sig, msg);

// ---------- AES-256-GCM عبر WebCrypto ----------

const aesKey = (raw, usage) => subtle.importKey('raw', raw, 'AES-GCM', false, [usage]);

export async function gcmSeal(key32, nonce, aad, pt) {
  const k = await aesKey(key32, 'encrypt');
  return new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: aad, tagLength: 128 }, k, pt));
}

export async function gcmOpen(key32, nonce, aad, ctTag) {
  const k = await aesKey(key32, 'decrypt');
  try {
    return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce, additionalData: aad, tagLength: 128 }, k, ctTag));
  } catch {
    throw new HarisError('Integrity', 'فشل التحقق من وسم GCM');
  }
}

// ---------- PBKDF2-HMAC-SHA-256 ----------

export async function deriveKey(password, salt, iterations) {
  const base = await subtle.importKey('raw', typeof password === 'string' ? utf8(password) : password, 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, 256));
}

// ---------- ظرف ALHARIS1. (envelope.rs) ----------

/**
 * الختم: version · sender_fp · n · [fp · len u16 · wrapped]… · nonce · ct_len u32 · ct‖tag · sig_len u16 · sig
 * AAD = من version حتى نهاية كتلة المستلمين. التوقيع يغطي من version حتى نهاية ct‖tag.
 */
export async function envelopeSeal(text, sender, recipients, opts = {}) {
  if (!recipients.length || recipients.length > 10) throw new Error('عدد المستلمين يجب أن يكون بين 1 و10');
  const sessionKey = opts.sessionKey ?? crypto.getRandomValues(new Uint8Array(32));
  const parts = [Uint8Array.of(1), sender.fp, Uint8Array.of(recipients.length)];
  for (const r of recipients) {
    const wrapped = await oaepWrap(r, sessionKey);
    parts.push(r.fp, u16be(wrapped.length), wrapped);
  }
  const header = concat(...parts);
  const nonce = opts.nonce ?? crypto.getRandomValues(new Uint8Array(12));
  const ct = await gcmSeal(sessionKey, nonce, header, utf8(text));
  const signed = concat(header, nonce, u32be(ct.length), ct);
  const sig = await pssSign(sender, signed);
  const binary = concat(signed, u16be(sig.length), sig);
  return { armored: PREFIX + b64(binary), binary, sessionKey, nonce, header };
}

/** تحليل الصيغة فقط؛ يعيد الحقول مع مواقعها لعرضها ملوّنة. أي تجاوز ← صيغة غير صالحة. */
export function envelopeParse(binary) {
  const fields = [];
  let pos = 0;
  const take = (n, name, kind) => {
    if (pos + n > binary.length) throw new HarisError('InvalidFormat', `انتهت البيانات عند الحقل ${name}`);
    const f = { name, kind, start: pos, end: pos + n, bytes: binary.subarray(pos, pos + n) };
    fields.push(f);
    pos += n;
    return f.bytes;
  };
  const version = take(1, 'version', 'meta')[0];
  if (version !== 1) throw new HarisError('InvalidFormat', 'رقم الإصدار ليس 1');
  const senderFp = take(32, 'sender_fp', 'fp');
  const count = take(1, 'n_recipients', 'meta')[0];
  if (count < 1 || count > 10) throw new HarisError('InvalidFormat', 'عدد المستلمين خارج 1..10');
  const recipients = [];
  for (let i = 0; i < count; i++) {
    const fp = take(32, `recipient_fp[${i}]`, 'fp');
    const len = readU16(take(2, `wrapped_len[${i}]`, 'len'), 0);
    recipients.push({ fp, wrapped: take(len, `wrapped[${i}]`, 'wrapped') });
  }
  const headerEnd = pos;
  const nonce = take(12, 'nonce', 'nonce');
  const ctLen = readU32(take(4, 'ct_len', 'len'), 0);
  const ct = take(ctLen, 'ciphertext‖tag', 'ct');
  const signedEnd = pos;
  const sigLen = readU16(take(2, 'sig_len', 'len'), 0);
  const sig = take(sigLen, 'signature', 'sig');
  if (pos !== binary.length) throw new HarisError('InvalidFormat', 'بايتات زائدة بعد التوقيع');
  return {
    fields,
    senderFp,
    recipients,
    nonce,
    ct,
    sig,
    header: binary.subarray(0, headerEnd),
    signed: binary.subarray(0, signedEnd),
  };
}

export function envelopeDecode(armored) {
  const t = armored.trim();
  if (!t.startsWith(PREFIX)) throw new HarisError('InvalidFormat', 'البادئة ALHARIS1. مفقودة');
  try {
    return fromB64(t.slice(PREFIX.length));
  } catch {
    throw new HarisError('InvalidFormat', 'Base64 غير صالح');
  }
}

/**
 * الفتح بالترتيب الإلزامي (FR-11): صيغة ← توقيع ← البحث عن بصمتي ← unwrap ← GCM.
 * contacts: جهات الاتصال المعروفة (للبحث عن المرسل ببصمته، كما في api/messaging.rs).
 * يعيد خطوات مع حالة كل خطوة؛ عند أول فشل تتوقف الخطوات ولا يُعاد أي نص.
 */
export async function envelopeOpen(armored, contacts, me) {
  const steps = [];
  const step = (name, ok, note) => steps.push({ name, ok, note });
  try {
    const binary = envelopeDecode(armored);
    const p = envelopeParse(binary);
    step('الصيغة', true, `${p.recipients.length} مستلم، نص مشفّر ${p.ct.length - 16} بايت + وسم 16`);
    const sender = contacts.find((c) => equal(c.fp, p.senderFp));
    if (!sender) throw new HarisError('UnknownSender', 'بصمة المرسل ليست في جهات الاتصال');
    step('المرسل', true, `بصمة المرسل تطابق «${sender.name}»`);
    if (!(await pssVerify(sender, p.signed, p.sig))) throw new HarisError('BadSignature', 'RSA-PSS رفض التوقيع');
    step('التوقيع RSA-PSS', true, 'التوقيع صحيح على كل البايتات من version حتى نهاية الوسم');
    const mine = p.recipients.find((r) => equal(r.fp, me.fp));
    if (!mine) throw new HarisError('NotForYou', 'بصمتي ليست ضمن المستلمين');
    step('بصمتي ضمن المستلمين', true, 'وُجد غلاف مفتاح موجّه لي');
    const key = await oaepUnwrap(me, mine.wrapped);
    step('فك التغليف RSA-OAEP', true, 'استُعيد مفتاح الجلسة 32 بايت');
    const plain = await gcmOpen(key, p.nonce, p.header, p.ct);
    step('AES-256-GCM', true, 'الوسم صحيح، والترويسة (AAD) سليمة');
    return { ok: true, text: fromUtf8(plain), steps, sender };
  } catch (e) {
    const code = e instanceof HarisError ? e.code : 'InvalidFormat';
    step(stageOf(code, steps.length), false, e.detail ?? e.message);
    return { ok: false, error: ERR[code] ?? e.message, code, steps };
  }
}

function stageOf(code, done) {
  return ['الصيغة', 'المرسل', 'التوقيع RSA-PSS', 'بصمتي ضمن المستلمين', 'فك التغليف RSA-OAEP', 'AES-256-GCM'][done] ?? code;
}

// ---------- الكتلة المختومة (sealed.rs) ----------

/** بداية الترويسة ومفتاح التشفير: magic · version · mode · (iterations · salt | fp · len · wrapped). */
async function begin(magic, version, protection) {
  if ('password' in protection) {
    const salt = protection.salt ?? crypto.getRandomValues(new Uint8Array(16));
    const it = protection.iterations ?? PBKDF2_ITERATIONS;
    const key = await deriveKey(protection.password, salt, it);
    return { head: concat(magic, Uint8Array.of(version, 1), u32be(it), salt), key };
  }
  const key = crypto.getRandomValues(new Uint8Array(32));
  const wrapped = await oaepWrap(protection.recipient, key);
  return { head: concat(magic, Uint8Array.of(version, 2), protection.recipient.fp, u16be(wrapped.length), wrapped), key };
}

async function readKey(blob, pos, unlock) {
  const mode = blob[pos++];
  if (mode === 1) {
    const it = readU32(blob, pos);
    if (it < MIN_ITER || it > MAX_ITER) throw new HarisError('InvalidFormat', 'عدد التكرارات خارج الحدود');
    const salt = blob.subarray(pos + 4, pos + 20);
    if (!('password' in unlock)) throw new Error('هذه البيانات محمية بكلمة مرور');
    return { key: await deriveKey(unlock.password, salt, it), pos: pos + 20 };
  }
  if (mode === 2) {
    const fp = blob.subarray(pos, pos + 32);
    const len = readU16(blob, pos + 32);
    const wrapped = blob.subarray(pos + 34, pos + 34 + len);
    if (!('key' in unlock)) throw new Error('هذه البيانات محمية بمفتاح مستلم');
    if (!equal(fp, unlock.key.fp)) throw new HarisError('NotForYou');
    return { key: await oaepUnwrap(unlock.key, wrapped), pos: pos + 34 + len };
  }
  throw new HarisError('InvalidFormat', 'وضع حماية غير معروف');
}

/** الصيغة 1: الترويسة · nonce 12 · ct‖tag، وAAD = كل ما قبل ct. */
export async function sealedSeal(magic, plaintext, protection) {
  const { head, key } = await begin(magic, 1, protection);
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const aad = concat(head, nonce);
  return concat(aad, await gcmSeal(key, nonce, aad, plaintext));
}

export async function sealedOpen(magic, blob, unlock) {
  if (!equal(blob.subarray(0, 4), magic) || blob[4] !== 1) throw new HarisError('InvalidFormat');
  const { key, pos } = await readKey(blob, 5, unlock);
  const nonce = blob.subarray(pos, pos + 12);
  return gcmOpen(key, nonce, blob.subarray(0, pos + 12), blob.subarray(pos + 12));
}

// ---------- الصيغة 2: مقاطع STREAM (sealed.rs: StreamSealer / StreamOpener) ----------

/** nonce المقطع = prefix(7) · counter u32 · last u8. */
export function chunkNonce(prefix, counter, last) {
  return concat(prefix, u32be(counter), Uint8Array.of(last ? 1 : 0));
}

/** يعيد الترويسة وقائمة المقاطع المشفّرة منفصلة، ليُعرض كل مقطع ويُتلاعب به. */
export async function streamSeal(magic, plaintext, protection, chunkSize = 64) {
  const { head, key } = await begin(magic, 2, protection);
  const prefix = crypto.getRandomValues(new Uint8Array(7));
  const header = concat(head, prefix, u32be(chunkSize));
  const chunks = [];
  const n = Math.max(1, Math.ceil(plaintext.length / chunkSize));
  for (let i = 0; i < n; i++) {
    const part = plaintext.subarray(i * chunkSize, (i + 1) * chunkSize);
    chunks.push(await gcmSeal(key, chunkNonce(prefix, i, i === n - 1), header, part));
  }
  return { header, chunks, prefix };
}

/** الفتح بالمقاطع: أي حذف أو تبديل أو قطع أو إلحاق ← فشل GCM عند مقطع محدد. */
export async function streamOpen(magic, header, chunks, unlock) {
  if (!equal(header.subarray(0, 4), magic) || header[4] !== 2) throw new HarisError('InvalidFormat');
  const { key, pos } = await readKey(header, 5, unlock);
  const prefix = header.subarray(pos, pos + 7);
  const results = [];
  const out = [];
  for (let i = 0; i < chunks.length; i++) {
    const last = i === chunks.length - 1;
    try {
      const plain = await gcmOpen(key, chunkNonce(prefix, i, last), header, chunks[i]);
      out.push(plain);
      results.push({ index: i, ok: true, last });
    } catch {
      results.push({ index: i, ok: false, last });
      return { ok: false, results, failedAt: i };
    }
  }
  return { ok: true, results, plain: concat(...out) };
}

// ---------- الإخفاء: الحمولة والإطار (stego/mod.rs) ----------

export const KIND = { text: 1, file: 2, folder: 3 };

/** الحمولة: kind u8 · name_len u16 · name UTF-8 · data (بلا ضغط في العرض). */
export function payloadEncode(kind, name, data) {
  const n = utf8(name);
  return concat(Uint8Array.of(kind), u16be(n.length), n, data);
}

/** الإطار = len u32 · sealed_blob(ALH1). الطريق الوحيد لبنائه هو الختم (FR-13). */
export async function frameSeal(payload, protection) {
  const blob = await sealedSeal(MAGIC_STEGO, payload, protection);
  return concat(u32be(blob.length), blob);
}

export function frameRead(bits, capacityBits) {
  const byteAt = (i) => {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i * 8 + j];
    return v;
  };
  if (bits.length < 32) throw new Error('لا توجد بيانات مخفية في هذا الوسيط');
  const len = ((byteAt(0) << 24) >>> 0) + (byteAt(1) << 16) + (byteAt(2) << 8) + byteAt(3);
  if (len < 4 || len > Math.floor(capacityBits / 8) - 4) throw new Error('لا توجد بيانات مخفية في هذا الوسيط');
  const frame = new Uint8Array(len + 4);
  for (let i = 0; i < frame.length; i++) frame[i] = byteAt(i);
  if (!equal(frame.subarray(4, 8), MAGIC_STEGO)) throw new Error('لا توجد بيانات مخفية في هذا الوسيط');
  return frame;
}

// ---------- Zero-Width (stego/text.rs) ----------

export const ZW = { ZERO: '​', ONE: '‌', MARK: '⁣' };

export function zwEmbed(cover, frameBytes) {
  const chars = Array.from(cover);
  if (!chars.length) throw new Error('نص الغطاء فارغ');
  let hidden = ZW.MARK;
  for (const b of frameBytes) for (let j = 7; j >= 0; j--) hidden += (b >> j) & 1 ? ZW.ONE : ZW.ZERO;
  hidden += ZW.MARK;
  return chars[0] + hidden + chars.slice(1).join('');
}

export function zwExtract(text) {
  const s = text.indexOf(ZW.MARK);
  if (s < 0) throw new Error('لا توجد بيانات مخفية في هذا الوسيط');
  const e = text.indexOf(ZW.MARK, s + 1);
  if (e < 0) throw new Error('لا توجد بيانات مخفية في هذا الوسيط');
  const bits = [];
  for (const c of text.slice(s + 1, e)) {
    if (c === ZW.ZERO) bits.push(0);
    else if (c === ZW.ONE) bits.push(1);
    else throw new HarisError('InvalidFormat');
  }
  return frameRead(bits, bits.length);
}

// ---------- Polyglot (stego/polyglot.rs) ----------

export function polyglotBuild(png, blob) {
  return concat(png, blob, u32be(blob.length), utf8('ALHP'));
}

export function polyglotExtract(bytes) {
  const n = bytes.length;
  if (n < 8 || fromUtf8(bytes.subarray(n - 4)) !== 'ALHP') throw new Error('لا توجد بيانات مخفية في هذا الوسيط');
  const len = readU32(bytes, n - 8);
  if (len > n - 8) throw new Error('لا توجد بيانات مخفية في هذا الوسيط');
  return bytes.subarray(n - 8 - len, n - 8);
}
