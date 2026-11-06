// سجلات SHA-256 الثمانية (a..h) كأعمدة من 32 بتًا، عبر 64 جولة.
// الوضع المقارن: رسالة ثانية تختلف ببت واحد، والبتات المختلفة تُضاء بالأحمر — انتشار الانهيار جولة بعد جولة.
import { createStage, THREE, COLORS } from '../lib/stage.js';
import { sha256 } from '../lib/sha256.js';

export function shaScene(el, ui) {
  const s = createStage(el, { camera: [0, 9, 20], target: [0, 4.5, 0], minDistance: 8, maxDistance: 40 });
  if (!s) return () => {};
  const N = 8 * 32;
  const geo = new THREE.BoxGeometry(0.42, 0.24, 0.42);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.5 }), N);
  const dummy = new THREE.Object3D();
  for (let r = 0; r < 8; r++) {
    for (let b = 0; b < 32; b++) {
      dummy.position.set((3.5 - r) * 1.5, b * 0.3, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(r * 32 + b, dummy.matrix);
      mesh.setColorAt(r * 32 + b, new THREE.Color(0x1d3d45));
    }
    const l = s.label('abcdefgh'[r], 'big mono');
    l.position.set((3.5 - r) * 1.5, -0.6, 0);
    s.scene.add(l);
  }
  s.scene.add(mesh);
  const c0 = new THREE.Color(0x1d3d45);
  const c1 = new THREE.Color(COLORS.cipher);
  const cBad = new THREE.Color(COLORS.fail);
  let A = null;
  let B = null;
  let round = 0;
  let playing = !s.reduceMotion;
  let acc = 0;

  function load(msgA, msgB) {
    A = sha256(msgA, true).blocks[0];
    B = msgB ? sha256(msgB, true).blocks[0] : null;
    round = 0;
    paint();
  }
  function paint() {
    const regsA = A.rounds[round];
    const regsB = B?.rounds[round];
    let diff = 0;
    for (let r = 0; r < 8; r++) for (let b = 0; b < 32; b++) {
      const bitA = (regsA[r] >>> b) & 1;
      const bitB = regsB ? (regsB[r] >>> b) & 1 : bitA;
      const d = bitA !== bitB;
      if (d) diff++;
      mesh.setColorAt(r * 32 + b, d ? cBad : bitA ? c1 : c0);
    }
    mesh.instanceColor.needsUpdate = true;
    ui?.({ round, diff, hasB: !!B });
  }
  s.onFrame((dt) => {
    if (!playing || !A) return;
    acc += dt;
    if (acc > 0.18) {
      acc = 0;
      round = (round + 1) % 64;
      paint();
    }
  });
  s.readout('<b>كل عمود سجل 32 بت</b><br>الفيروزي = 1، الداكن = 0، الأحمر = بت يختلف بين الرسالتين.');
  return {
    load,
    setRound(r) { round = r; playing = false; paint(); },
    toggle() { playing = !playing; return playing; },
    dispose: () => s.dispose(),
  };
}
