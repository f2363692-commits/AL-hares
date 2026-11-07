// حالة AES 4×4 كمكعبات بايتات، تتحرك عبر خطوات التتبّع الحقيقية من lib/aes.js:
// SubBytes يغيّر الألوان، ShiftRows يزيح الصفوف، MixColumns ينبض بالأعمدة، AddRoundKey ينزل لوح المفتاح.
import { createStage, THREE, COLORS, mat, ease, textPlane } from '../lib/stage.js';

// المصفوفة رياضية فتُرسم من اليسار لليمين كما في FIPS 197: العمود 0 يسارًا.
const pos = (r, c) => new THREE.Vector3((c - 1.5) * 1.45, (1.5 - r) * 1.45, 0);

export function aesScene(el, onStep) {
  const s = createStage(el, { camera: [3.5, 2.5, 11], target: [0, 0, 0], minDistance: 5, maxDistance: 25 });
  if (!s) return null;
  const cubes = [];
  for (let i = 0; i < 16; i++) {
    const r = i % 4;
    const c = Math.floor(i / 4); // الحالة عمودًا بعد عمود: state[r + 4c]
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), mat(0x2a5560));
    g.add(m);
    g.position.copy(pos(r, c));
    g.userData = { r, c, mesh: m, face: null };
    s.scene.add(g);
    cubes.push(g);
  }
  // لوح مفتاح الجولة
  const keyPlate = new THREE.Mesh(new THREE.BoxGeometry(6.2, 6.2, 0.12), mat(COLORS.key, { transparent: true, opacity: 0.0, emissive: 0x6b4a0c }));
  keyPlate.position.set(0, 0, 1.4);
  s.scene.add(keyPlate);
  const stepLabel = s.label('', 'big');
  stepLabel.position.set(0, 3.9, 0);
  s.scene.add(stepLabel);
  const rowLbls = [0, 1, 2, 3].map((r) => {
    const l = s.label(`صف ${r}`, '');
    l.position.set(3.7, (1.5 - r) * 1.45, 0);
    s.scene.add(l);
    return l;
  });

  let trace = [];
  let idx = 0;
  let anim = null;

  function setFace(g, byte) {
    if (g.userData.face) {
      g.remove(g.userData.face);
      g.userData.face.geometry.dispose();
      g.userData.face.material.map.dispose();
      g.userData.face.material.dispose();
    }
    const f = textPlane(byte.toString(16).padStart(2, '0'), { w: 1.1, h: 1.1, font: '600 220px JetBrains Mono' });
    f.position.z = 0.61;
    g.add(f);
    g.userData.face = f;
    // اللون يعكس قيمة البايت: الاختلاف البصري يُظهر الانتشار
    g.userData.mesh.material.color.setHSL(0.47 + (byte / 255) * 0.22, 0.55, 0.22 + (byte / 255) * 0.28);
  }

  function show(i, animate = true) {
    idx = Math.max(0, Math.min(trace.length - 1, i));
    const st = trace[idx];
    const prev = trace[idx - 1];
    stepLabel.el.textContent = `${st.round === 0 && st.step === 'input' ? 'الكتلة المدخلة' : `الجولة ${st.round}`} · ${st.step}`;
    const kind = animate && prev ? st.step : 'none';
    anim = { t: 0, kind };
    cubes.forEach((g, k) => {
      setFace(g, st.state[k]);
      g.position.copy(pos(g.userData.r, g.userData.c));
      if (kind === 'ShiftRows') {
        // قبل الإزاحة كان البايت في عمود (c + r) mod 4
        const from = pos(g.userData.r, (g.userData.c + g.userData.r) % 4);
        g.userData.from = from;
      }
    });
    onStep?.(st, idx, trace.length);
  }

  s.onFrame((dt) => {
    if (!anim) return;
    anim.t = Math.min(1, anim.t + dt * 1.6);
    const e = ease(anim.t);
    cubes.forEach((g) => {
      const home = pos(g.userData.r, g.userData.c);
      if (anim.kind === 'ShiftRows' && g.userData.from) {
        g.position.lerpVectors(g.userData.from, home, e);
        g.position.z = Math.sin(e * Math.PI) * 1.2 * (g.userData.r > 0 ? 1 : 0);
      } else if (anim.kind === 'MixColumns') {
        g.scale.setScalar(1 + Math.sin(e * Math.PI) * 0.25 * (1 - Math.abs(g.userData.c - 1.5) / 3));
        g.position.z = Math.sin(e * Math.PI) * 0.6;
      } else if (anim.kind === 'SubBytes') {
        g.rotation.y = (1 - e) * Math.PI;
      } else {
        g.scale.setScalar(1);
        g.rotation.y = 0;
      }
    });
    if (anim.kind === 'AddRoundKey') {
      keyPlate.material.opacity = Math.sin(e * Math.PI) * 0.55;
      keyPlate.position.z = 3 - e * 2.4;
    } else keyPlate.material.opacity = 0;
    if (anim.t >= 1) {
      cubes.forEach((g) => { g.scale.setScalar(1); g.rotation.y = 0; g.position.z = 0; g.userData.from = null; });
      anim = null;
    }
  });

  return {
    load(t) { trace = t; show(0, false); },
    next() { show(idx + 1); },
    prev() { show(idx - 1, false); },
    go(i) { show(i, false); },
    get index() { return idx; },
    rowLbls,
    dispose: () => s.dispose(),
  };
}
