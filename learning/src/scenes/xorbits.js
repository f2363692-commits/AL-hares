// بايتان A وB كمفاتيح بتات ثلاثية الأبعاد، والصف الثالث A ⊕ B يتحدّث فورًا.
// انقر أي بت في A أو B لقلبه.
import { createStage, THREE, COLORS, mat } from '../lib/stage.js';

export function xorScene(el, onChange) {
  const s = createStage(el, { camera: [0, 3.5, 11], target: [0, 0, 0], minDistance: 5, maxDistance: 22 });
  if (!s) return () => {};
  const state = { A: 0b10110010, B: 0b01101100 };
  const rows = { A: [], B: [], X: [] };
  const geo = new THREE.BoxGeometry(0.9, 0.5, 0.9);
  const mk = (row, y, color) => {
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(geo, mat(color));
      m.position.set((3.5 - i) * 1.1, y, 0); // البت 7 (الأعلى) يمينًا، مثل كتابة الأعداد
      m.userData = { row, bit: 7 - i };
      s.scene.add(m);
      rows[row].push(m);
      if (row !== 'X') s.onClick(m, () => { state[row] ^= 1 << (7 - i); update(); });
    }
    const l = s.label(row === 'X' ? 'A ⊕ B' : row, 'big mono');
    l.position.set(5.2, y, 0);
    s.scene.add(l);
  };
  mk('A', 2, COLORS.plain);
  mk('B', 0, COLORS.key);
  mk('X', -2, COLORS.cipher);
  const hexL = { A: s.label('', 'mono'), B: s.label('', 'mono'), X: s.label('', 'mono cipher') };
  [['A', 2], ['B', 0], ['X', -2]].forEach(([r, y]) => { hexL[r].position.set(-5.6, y, 0); s.scene.add(hexL[r]); });
  for (let i = 0; i < 8; i++) {
    const w = s.label(`2^${7 - i}`, 'mono');
    w.position.set((3.5 - i) * 1.1, 3.1, 0);
    s.scene.add(w);
  }

  function update() {
    const X = state.A ^ state.B;
    const vals = { A: state.A, B: state.B, X };
    for (const r of ['A', 'B', 'X']) {
      rows[r].forEach((m) => {
        const on = (vals[r] >> m.userData.bit) & 1;
        m.userData.target = on ? 0.55 : 0;
        m.material.emissive.setHex(on ? (r === 'A' ? 0x6b5a2a : r === 'B' ? 0x6b4a0c : 0x0f6a62) : 0x000000);
        m.material.opacity = on ? 1 : 0.35;
        m.material.transparent = true;
      });
      hexL[r].el.textContent = `0x${vals[r].toString(16).padStart(2, '0')} = ${vals[r].toString(2).padStart(8, '0')}`;
    }
    onChange?.(vals);
  }
  s.onFrame((dt) => {
    for (const r of ['A', 'B', 'X']) rows[r].forEach((m) => {
      const y0 = r === 'A' ? 2 : r === 'B' ? 0 : -2;
      m.position.y += (y0 + (m.userData.target || 0) - m.position.y) * Math.min(1, dt * 10);
    });
  });
  update();
  s.readout('<b>انقر بتًّا في A أو B</b><br>البت الناتج = 1 فقط إذا اختلف البتان. لاحظ: (A ⊕ B) ⊕ B يعيد A — وهذا أساس عدّاد AES-CTR داخل GCM.');
  return () => s.dispose();
}
