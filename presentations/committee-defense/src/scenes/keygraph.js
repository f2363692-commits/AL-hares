// خريطة المفاتيح في الحارس (Fig. 2-1 مجسّمة): كل عقدة مفتاح أو عملية، والحواف علاقات الاشتقاق والحماية.
// زر «قفل الجلسة» يُظهر ما يُمحى من الذاكرة (FR-32) وما يبقى مشفّرًا على القرص.
import { createStage, THREE, COLORS, mat, flow } from '../lib/stage.js';

const NODES = [
  ['pw', 'Password', [-7, 3, 0], COLORS.plain, 'mem', 'Typed at unlock; never stored.'],
  ['pbkdf', 'PBKDF2 ×100k', [-7, 0.5, 0], COLORS.salt, 'op', 'With a random 16-byte salt stored inside PKCS#8.'],
  ['kek', '256-bit key-encryption key', [-7, -2, 0], COLORS.key, 'mem', 'Derived only at unlock, then erased; decrypts AES-256-CBC inside PBES2.'],
  ['enc', 'Encrypted private key', [-2.5, -4, 0], COLORS.dim, 'disk', 'key_pair.private_key_pem_enc in SQLite: ENCRYPTED PRIVATE KEY. The only form kept on disk.'],
  ['priv', 'Unlocked private key', [-2.5, -0.5, 0], COLORS.key, 'mem', 'UnlockedKey: an opaque Rust object never exposed to Dart as bytes. Erased on lock or exit.'],
  ['pub', 'Public key', [2.5, -0.5, 0], COLORS.aad, 'disk', 'SPKI PEM; exported, shared, shown as QR (ALHPUB1:).'],
  ['fp', 'SHA-256 fingerprint', [2.5, -4, 0], COLORS.white, 'disk', 'SHA-256(SPKI DER): 64 hex digits compared manually over a trusted channel.'],
  ['sess', '32-byte session key', [2.5, 4, 0], COLORS.key, 'mem', 'Fresh from OsRng for each envelope, container or chat session; Zeroizing wipes it after use.'],
  ['gcm', 'AES-256-GCM', [7, 4, 0], COLORS.cipher, 'op', 'Encrypts content and authenticates the header.'],
  ['oaep', 'RSA-OAEP', [7, 1, 0], COLORS.nonce, 'op', 'Wraps the session key with the recipient public key.'],
  ['pss', 'RSA-PSS', [-2.5, 3, 0], COLORS.sig, 'op', 'Signs with the sender private key.'],
  ['peer', 'Recipient public key', [7, -2, 0], COLORS.aad, 'disk', 'From the contact book; trusted after fingerprint verification (verified).'],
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
    s.onClick(m, () => s.readout(`<b>${t}</b><br>${info}<br><span style="color:#8fb3ae">${kind === 'mem' ? 'memory only' : kind === 'disk' ? 'stored on device' : 'operation'}</span>`));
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
  s.readout('<b>Click any node</b><br>Spheres live in memory, cylinders on disk, octahedra are operations.');
  return {
    lock(v) {
      locked = v;
      flows.forEach((f) => {
        const [a, b] = f.userData.edge;
        const dead = v && [a, b].some((x) => nodes[x].userData.kind === 'mem');
        f.visible = !dead;
      });
      s.readout(v ? '<b>Session locked</b><br>Ephemeral keys and the unlocked private key are erased from memory. Only the encrypted private key, the public key, the fingerprint and contacts remain on disk.' : '<b>Session unlocked</b><br>The private key lives only in Rust memory.');
    },
    dispose: () => s.dispose(),
  };
}
