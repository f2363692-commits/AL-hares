// برج مستويات البت: بكسلات قناة واحدة من الصورة مفكوكة إلى 8 طبقات (MSB في الأعلى، LSB في الأسفل).
// بعد التضمين تُضاء البتات التي تغيّرت فعلًا في طبقة LSB، وتبقى الطبقات السبع العليا كما هي.
import { createStage, THREE, COLORS } from '../lib/stage.js';

export function bitPlaneScene(el) {
  const s = createStage(el, { camera: [14, 12, 18], target: [0, 3, 0], minDistance: 6, maxDistance: 60 });
  if (!s) return null;
  const S = 24; // نافذة 24×24 بكسل من أعلى يسار الصورة
  const N = S * S * 8;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.18, 0.42), new THREE.MeshStandardMaterial({ roughness: 0.6 }), N);
  const d = new THREE.Object3D();
  let spread = 1;
  const dim = new THREE.Color(0x10262c);
  const on = new THREE.Color(COLORS.cipher);
  const changed = new THREE.Color(COLORS.fail);
  const lsbOn = new THREE.Color(COLORS.key);
  for (let i = 0; i < N; i++) mesh.setColorAt(i, dim);
  s.scene.add(mesh);
  const labels = [];
  for (let b = 0; b < 8; b++) {
    const l = s.label(b === 7 ? 'MSB (128)' : b === 0 ? 'LSB (1) ← Al-Haris writes here' : `bit ${b} (${2 ** b})`, b === 0 ? 'key' : '');
    s.scene.add(l);
    labels.push(l);
  }
  // الصورة الأصلية مصغّرة فوق البرج
  const texCanvas = document.createElement('canvas');
  texCanvas.width = texCanvas.height = S;
  const tex = new THREE.CanvasTexture(texCanvas);
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(S * 0.5, S * 0.5), new THREE.MeshBasicMaterial({ map: tex }));
  plane.rotation.x = -Math.PI / 2;
  s.scene.add(plane);

  let state = null;
  function layout() {
    for (let b = 0; b < 8; b++) {
      const y = b * 1.0 * spread;
      for (let p = 0; p < S * S; p++) {
        d.position.set(((p % S) - S / 2) * 0.5, y, (Math.floor(p / S) - S / 2) * 0.5);
        d.updateMatrix();
        mesh.setMatrixAt(b * S * S + p, d.matrix);
      }
      labels[b].position.set(S * 0.27, y, S * 0.27);
    }
    plane.position.set(-0.25, 8 * spread + 0.4, -0.25);
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** before/after: مصفوفتا RGBA، width: عرض الصورة، ch: القناة 0..2 */
  function load(before, after, width, ch) {
    state = { before, after, width, ch };
    const g = texCanvas.getContext('2d');
    const img = g.createImageData(S, S);
    let flips = 0;
    for (let p = 0; p < S * S; p++) {
      const x = p % S;
      const y = Math.floor(p / S);
      const idx = (y * width + x) * 4;
      for (let k = 0; k < 4; k++) img.data[p * 4 + k] = before[idx + k];
      const v0 = before[idx + ch];
      const v1 = (after ?? before)[idx + ch];
      for (let b = 0; b < 8; b++) {
        const bit1 = (v1 >> b) & 1;
        const diff = ((v0 >> b) & 1) !== bit1;
        if (diff) flips++;
        mesh.setColorAt(b * S * S + p, diff ? changed : bit1 ? (b === 0 ? lsbOn : on) : dim);
      }
    }
    g.putImageData(img, 0, 0);
    tex.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    s.readout(after ? `<b>24×24 window, channel ${'RGB'[ch]}</b><br>Bits changed: <b>${flips}</b> of ${S * S * 8}, all in the LSB plane. The upper planes that carry the image structure are untouched.` : `<b>Before embedding</b><br>The upper planes carry the image structure; the LSB plane already looks like noise.`);
  }
  layout();
  return {
    load,
    spread(v) { spread = v; layout(); },
    dispose: () => s.dispose(),
  };
}
