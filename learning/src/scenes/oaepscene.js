// تشريح OAEP ثلاثي الأبعاد على بايتات حقيقية: seed وDB كشبكتين من المكعبات،
// ثم قناع MGF1 على DB، ثم قناع على seed، ثم EM يدخل القفل (n, e) فيخرج النص المشفّر.
import { createStage, THREE, COLORS, mat, flow } from '../lib/stage.js';

const PHASES = [
  ['١. بناء DB', 'DB = lHash ‖ PS(أصفار) ‖ 01 ‖ M — وM هنا مفتاح AES ذو 32 بايت. seed عشوائي 32 بايت.'],
  ['٢. قناع DB', 'maskedDB = DB ⊕ MGF1(seed): البذرة العشوائية تبعثر DB كله، فيختلف ناتج كل تغليف.'],
  ['٣. قناع seed', 'maskedSeed = seed ⊕ MGF1(maskedDB): جولة Feistel ثانية تربط الجزأين ببعضهما.'],
  ['٤. RSA', 'EM = 00 ‖ maskedSeed ‖ maskedDB كعدد صحيح، ثم c = EMᵉ mod n بالمفتاح العام للمستلم.'],
];

export function oaepScene(el) {
  const s = createStage(el, { camera: [0, 4, 22], target: [0, 0, 0], minDistance: 8, maxDistance: 45 });
  if (!s) return null;
  const geo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
  const seedMesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.5 }), 32);
  const dbMesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.5 }), 223);
  const ctMesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.5 }), 256);
  const d = new THREE.Object3D();
  const place = (mesh, count, cols, ox, oy) => {
    for (let i = 0; i < count; i++) {
      d.position.set(ox + (i % cols) * 0.5, oy - Math.floor(i / cols) * 0.5, 0);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
      mesh.setColorAt(i, new THREE.Color(0x11262b)); // ينشئ لون النسخ قبل أول رسم
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  place(seedMesh, 32, 4, -9, 3);
  place(dbMesh, 223, 16, -5.5, 3);
  place(ctMesh, 256, 16, 6.5, 3);
  s.scene.add(seedMesh, dbMesh, ctMesh);
  const lock = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.3, 0.6), mat(COLORS.key, { metalness: 0.6, roughness: 0.3 }));
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.11, 10, 30, Math.PI), mat(0xcfd8d6, { metalness: 0.8 }));
  shackle.position.y = 0.65;
  lock.add(body, shackle);
  lock.position.set(4.6, 0, 1);
  s.scene.add(lock);
  const L = (t, x, y, cls = 'big') => { const l = s.label(t, cls); l.position.set(x, y, 0); s.scene.add(l); return l; };
  L('seed', -8.25, 3.9);
  L('DB (223 بايت)', -1.75, 3.9);
  L('c (256 بايت)', 10.25, 3.9, 'big cipher');
  L('المفتاح العام (n, e)', 4.6, -1.2, 'key');
  const phaseL = L('', 0, -5.3, 'big');
  const f1 = flow(s, [-8.2, -1.2, 0], [-1.5, -3.6, 0], COLORS.nonce, { lift: -1.5, count: 8 });
  const f2 = flow(s, [-1.5, -3.6, 0], [-8.2, -1.6, 0], COLORS.cipher, { lift: -2.5, count: 8 });
  const f3 = flow(s, [-1, 0, 0], [4.6, 0, 1], COLORS.key, { lift: 1.2, count: 10 });
  s.scene.add(f1, f2, f3);
  let data = null;
  let phase = 0;
  const col = new THREE.Color();

  function paint() {
    if (!data) return;
    const { parts, ct } = data;
    const shade = (v, h) => col.setHSL(h + (v / 255) * 0.08, 0.55, 0.25 + (v / 255) * 0.4);
    for (let i = 0; i < 32; i++) seedMesh.setColorAt(i, phase >= 2 ? shade(parts.maskedSeed[i], 0.45) : shade(parts.seed[i], 0.72));
    const psEnd = 32 + parts.PS.length;
    for (let i = 0; i < 223; i++) {
      if (phase >= 1) dbMesh.setColorAt(i, shade(parts.maskedDB[i], 0.45));
      else if (i < 32) dbMesh.setColorAt(i, col.setHex(COLORS.steel));
      else if (i < psEnd) dbMesh.setColorAt(i, col.setHex(0x1a3238));
      else if (i === psEnd) dbMesh.setColorAt(i, col.setHex(0xffffff));
      else dbMesh.setColorAt(i, col.setHex(COLORS.key));
    }
    for (let i = 0; i < 256; i++) ctMesh.setColorAt(i, phase >= 3 ? shade(ct[i], 0.47) : col.setHex(0x11262b));
    [seedMesh, dbMesh, ctMesh].forEach((m) => (m.instanceColor.needsUpdate = true));
    f1.visible = phase === 1;
    f2.visible = phase === 2;
    f3.visible = phase === 3;
    lock.children[1].position.y = phase >= 3 ? 0.65 : 0.95;
    phaseL.el.textContent = PHASES[phase][0];
    s.readout(`<b>${PHASES[phase][0]}</b><br>${PHASES[phase][1]}`);
  }
  s.onFrame((dt, t) => { lock.rotation.y = Math.sin(t * 0.8) * 0.3; });
  return {
    load(parts, ct) { data = { parts, ct }; phase = 0; paint(); },
    step(dir) { phase = Math.max(0, Math.min(3, phase + dir)); paint(); },
    dispose: () => s.dispose(),
  };
}
