// أعمدة كلمات ثنائية: كل عمود عيّنة صوت 16-bit أو بايت إطار فيديو 8-bit، وكل مكعب بت.
// فوقها منحنى القيم. البتات التي غيّرها التضمين تُضاء بالأحمر، وكلها في الصف الأدنى (LSB).
import { createStage, THREE, COLORS } from '../lib/stage.js';

export function wordTowerScene(el, { count = 48, bits = 16, title = '' } = {}) {
  const s = createStage(el, { camera: [0, 6, 22], target: [0, 4, 0], minDistance: 6, maxDistance: 60 });
  if (!s) return null;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), new THREE.MeshStandardMaterial({ roughness: 0.6 }), count * bits);
  const d = new THREE.Object3D();
  const dim = new THREE.Color(0x10262c);
  const one = new THREE.Color(COLORS.cipher);
  const sign = new THREE.Color(COLORS.nonce);
  const red = new THREE.Color(COLORS.fail);
  for (let c = 0; c < count; c++) for (let b = 0; b < bits; b++) {
    d.position.set((c - count / 2) * 0.42, b * 0.42, 0);
    d.updateMatrix();
    mesh.setMatrixAt(c * bits + b, d.matrix);
    mesh.setColorAt(c * bits + b, dim);
  }
  s.scene.add(mesh);
  const lsb = s.label('LSB ← the bit that carries data', 'key');
  lsb.position.set((count / 2) * 0.42 + 2.2, 0, 0);
  s.scene.add(lsb);
  const msb = s.label(bits === 16 ? 'sign bit (MSB)' : 'MSB', '');
  msb.position.set((count / 2) * 0.42 + 1.6, (bits - 1) * 0.42, 0);
  s.scene.add(msb);
  const tl = s.label(title, 'big');
  tl.position.set(0, bits * 0.42 + 2.6, 0);
  s.scene.add(tl);
  const lineGeo = new THREE.BufferGeometry();
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: COLORS.key }));
  s.scene.add(line);
  const mask = (1 << bits) - 1;

  function load(before, after) {
    let flips = 0;
    const pts = [];
    for (let c = 0; c < count; c++) {
      const v0 = before[c] & mask;
      const v1 = (after ?? before)[c] & mask;
      for (let b = 0; b < bits; b++) {
        const b1 = (v1 >> b) & 1;
        const diff = ((v0 >> b) & 1) !== b1;
        if (diff) flips++;
        mesh.setColorAt(c * bits + b, diff ? red : b1 ? (bits === 16 && b === 15 ? sign : one) : dim);
      }
      const signed = bits === 16 ? (before[c] << 16) >> 16 : before[c];
      const norm = bits === 16 ? signed / 32768 : signed / 255 - 0.5;
      pts.push(new THREE.Vector3((c - count / 2) * 0.42, bits * 0.42 + 1.2 + norm * 1.6, 0));
    }
    mesh.instanceColor.needsUpdate = true;
    lineGeo.setFromPoints(pts);
    s.readout(after ? `<b>${count} ${bits === 16 ? 'samples' : 'bytes'} in sequence</b><br>Bits changed: <b>${flips}</b>, all in the LSB row; each change is ±1.` : `<b>Before embedding</b>`);
  }
  return { load, dispose: () => s.dispose() };
}
