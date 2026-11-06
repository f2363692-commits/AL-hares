// يولّد عينات بصيغ الحارس من كود المتصفح ليفتحها haris_core الحقيقي.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const L = new URL('../../src/lib/', import.meta.url).href;
const A = await import(L + 'alharis.js');
const B = await import(L + 'bytes.js');
// التشغيل: node tools/interop/gen.mjs [مجلد العينات]
const out = process.argv[2] ?? fileURLToPath(new URL('./samples', import.meta.url));
mkdirSync(out, { recursive: true });

const alice = await A.generateIdentity(2048, 'alice');
const bob = await A.generateIdentity(2048, 'bob');
writeFileSync(`${out}/alice_pub.pem`, A.toPem(alice.spki, 'PUBLIC KEY'));
writeFileSync(`${out}/bob_priv.pem`, A.toPem(bob.pkcs8, 'PRIVATE KEY'));

const env = await A.envelopeSeal('مرحبا من المتصفح 🔐', alice, [A.publicOnly(bob)]);
writeFileSync(`${out}/envelope.txt`, env.armored);

// كتلة إخفاء v1 بكلمة مرور (100,000 تكرار) وحمولة نص.
const payload = A.payloadEncode(1, '', B.utf8('حمولة مخفية'));
const blob = await A.sealedSeal(A.MAGIC_STEGO, payload, { password: 'pw-123' });
writeFileSync(`${out}/stego_v1.bin`, blob);

// نص Zero-Width كامل بإطار مختوم لمستلم (bob).
const frame = await A.frameSeal(payload, { recipient: A.publicOnly(bob) });
writeFileSync(`${out}/zw.txt`, A.zwEmbed('غطاء بريء', frame));

// حاوية STREAM (الصيغة 2) بمقاطع 64 بايت: الترويسة ثم المقاطع متتالية.
const data = B.utf8('x'.repeat(200) + ' نهاية');
const s = await A.streamSeal(A.MAGIC_CONTAINER, data, { password: 'pw-123' }, 64);
writeFileSync(`${out}/stream_v2.bin`, B.concat(s.header, ...s.chunks));
writeFileSync(`${out}/stream_plain.txt`, data);
console.log('generated', s.chunks.length, 'chunks');
