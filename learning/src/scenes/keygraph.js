// خريطة المفاتيح في الحارس (Fig. 2-1 مجسّمة): كل عقدة مفتاح أو عملية، والحواف علاقات الاشتقاق والحماية.
// زر «قفل الجلسة» يُظهر ما يُمحى من الذاكرة (FR-32) وما يبقى مشفّرًا على القرص.
import { createStage, THREE, COLORS, mat, flow } from '../lib/stage.js';

const NODES = [
  ['pw', 'كلمة المرور', [-7, 3, 0], COLORS.plain, 'mem', 'يكتبها المستخدم عند الدخول. لا تُخزّن أبدًا.'],
  ['pbkdf', 'PBKDF2 ×100k', [-7, 0.5, 0], COLORS.salt, 'op', 'مع salt عشوائي 16 بايت مخزّن داخل PKCS#8.'],
  ['kek', 'مفتاح حماية 256 بت', [-7, -2, 0], COLORS.key, 'mem', 'يُشتق عند الفتح فقط ثم يُمحى؛ يفك AES-256-CBC داخل PBES2.'],
  ['enc', 'المفتاح الخاص المشفّر', [-2.5, -4, 0], COLORS.dim, 'disk', 'key_pair.private_key_pem_enc في SQLite: ENCRYPTED PRIVATE KEY. هذا وحده ما يبقى على القرص.'],
  ['priv', 'المفتاح الخاص المفتوح', [-2.5, -0.5, 0], COLORS.key, 'mem', 'UnlockedKey: نوع معتم في ذاكرة Rust لا يعبر إلى Dart كبايتات. يُمحى عند القفل أو الإغلاق.'],
  ['pub', 'المفتاح العام', [2.5, -0.5, 0], COLORS.aad, 'disk', 'SPKI PEM، يُصدَّر ويُشارك ويُعرض QR (ALHPUB1:).'],
  ['fp', 'البصمة SHA-256', [2.5, -4, 0], COLORS.white, 'disk', 'SHA-256(SPKI DER): 64 hex تُطابَق يدويًا عبر قناة موثوقة.'],
  ['sess', 'مفتاح جلسة 32 بايت', [2.5, 4, 0], COLORS.key, 'mem', 'عشوائي من OsRng لكل ظرف أو حاوية أو جلسة محادثة. Zeroizing يمحوه بعد الاستخدام.'],
  ['gcm', 'AES-256-GCM', [7, 4, 0], COLORS.cipher, 'op', 'يشفّر المحتوى ويصادق الترويسة.'],
  ['oaep', 'RSA-OAEP', [7, 1, 0], COLORS.nonce, 'op', 'يغلّف مفتاح الجلسة بالمفتاح العام للمستلم.'],
  ['pss', 'RSA-PSS', [-2.5, 3, 0], COLORS.sig, 'op', 'يوقّع بالمفتاح الخاص للمرسل.'],
  ['peer', 'المفتاح العام للمستلم', [7, -2, 0], COLORS.aad, 'disk', 'من جهات الاتصال، ويُوثَّق بمطابقة البصمة (verified).'],
];
const EDGES = [
  ['pw', 'pbkdf'], ['pbkdf', 'kek'], ['kek', 'enc'], ['enc', 'priv'], ['priv', 'pub'], ['pub', 'fp'],
  ['priv', 'pss'], ['sess', 'gcm'], ['sess', 'oaep'], ['peer', 'oaep'], ['priv', 'oaep', true],
];

export function keyGraphScene(el) {
  const s = createStage(el, { camera: [0, 2, 19], target: [0, 0, 0], minDistance: 6, maxDistance: 40 });
  if (!s) return null;
  const nodes = {};
  for (const [id, t, p, c, kind, info] of NODES) {
    const g = kind === 'op' ? new THREE.OctahedronGeometry(0.7) : kind === 'disk' ? new THREE.CylinderGeometry(0.7, 0.7, 0.5, 24) : new THREE.SphereGeometry(0.65, 24, 24);
    const m = new THREE.Mesh(g, mat(c, { emissive: c, emissiveIntensity: 0.25, transparent: true }));
    m.position.set(...p);
    m.userData = { kind, c, info, t };
    s.scene.add(m);
    const l = s.label(t, 'big');
    l.position.set(0, 1.1, 0);
    m.add(l);
    nodes[id] = m;
    s.onClick(m, () => s.readout(`<b>${t}</b><br>${info}<br><span style="color:#8fb3ae">${kind === 'mem' ? 'في الذاكرة فقط' : kind === 'disk' ? 'مخزّن على الجهاز' : 'عملية'}</span>`));
  }
  const flows = EDGES.map(([a, b, unwrap]) => {
    const f = flow(s, nodes[a].position.toArray(), nodes[b].position.toArray(), unwrap ? COLORS.nonce : COLORS.white, { lift: 0.6, count: 4, speed: 0.3, size: 0.07 });
    f.userData.edge = [a, b];
    s.scene.add(f);
    return f;
  });
  let locked = false;
  s.onFrame((dt, t) => {
    for (const m of Object.values(nodes)) {
      const target = locked && m.userData.kind === 'mem' ? 0.12 : 1;
      m.material.opacity += (target - m.material.opacity) * Math.min(1, dt * 4);
      if (m.userData.kind === 'op') m.rotation.y += dt * 0.6;
    }
  });
  s.readout('<b>انقر أي عقدة</b><br>الكرات في الذاكرة، والأسطوانات على القرص، والمجسمات المدببة عمليات.');
  return {
    lock(v) {
      locked = v;
      flows.forEach((f) => {
        const [a, b] = f.userData.edge;
        const dead = v && [a, b].some((x) => nodes[x].userData.kind === 'mem');
        f.visible = !dead;
      });
      s.readout(v ? '<b>الجلسة مقفلة</b><br>مُحيت المفاتيح المؤقتة والمفتاح الخاص المفتوح من الذاكرة. على القرص يبقى فقط: المفتاح الخاص المشفّر، والمفتاح العام، والبصمة، وجهات الاتصال.' : '<b>الجلسة مفتوحة</b><br>المفتاح الخاص في ذاكرة Rust فقط.');
    },
    dispose: () => s.dispose(),
  };
}
