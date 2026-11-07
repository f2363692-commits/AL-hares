// تكرارات PBKDF2 كحلزون: كل حلقة HMAC واحدة (U₁, U₂, …)، والمُراكِم T = U₁ ⊕ U₂ ⊕ … يتوهج في المحور.
// طول الحلزون يتناسب لوغاريتميًا مع عدد التكرارات، ولون الحلقات مشتق من الـ salt.
import { createStage, THREE, COLORS, mat } from '../lib/stage.js';

export function pbkdf2Scene(el) {
  const s = createStage(el, { camera: [10, 5, 12], target: [0, 3, 0], minDistance: 6, maxDistance: 40 });
  if (!s) return null;
  const group = new THREE.Group();
  s.scene.add(group);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1, 24), mat(COLORS.key, { emissive: 0x6b4a0c, emissiveIntensity: 0.6 }));
  s.scene.add(core);
  const pw = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 24), mat(COLORS.plain));
  pw.position.set(-3, -0.8, 0);
  const salt = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 24), mat(COLORS.salt));
  salt.position.set(3, -0.8, 0);
  s.scene.add(pw, salt);
  const lp = s.label('password P', 'big');
  lp.position.set(0, 1, 0);
  pw.add(lp);
  const ls = s.label('salt S (16 bytes)', 'big');
  ls.position.set(0, 1, 0);
  salt.add(ls);
  const out = s.label('', 'key big');
  s.scene.add(out);
  const counter = s.label('', 'mono');
  s.scene.add(counter);
  let rings = [];
  let height = 6;
  let pulse = 0;
  let total = 0;

  function build(iterations, saltBytes) {
    s.clearGroup(group);
    rings = [];
    total = iterations;
    const n = Math.min(400, Math.max(12, Math.round(Math.log10(iterations) * 60)));
    height = 1.2 + Math.log10(iterations) * 1.6;
    const geo = new THREE.TorusGeometry(0.9, 0.05, 8, 40);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const b = saltBytes[i % saltBytes.length];
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.47 + (b / 255) * 0.5, 0.6, 0.55), emissive: 0x000000, transparent: true, opacity: 0.85 }));
      const ang = t * Math.PI * 2 * (n / 14);
      m.position.set(Math.cos(ang) * 1.9, t * height, Math.sin(ang) * 1.9);
      m.lookAt(0, t * height, 0);
      group.add(m);
      rings.push(m);
    }
    // الكاميرا تتبع طول الحلزون حتى يظهر كاملًا
    s.camera.position.set(height * 1.05 + 4, height * 0.62, height * 1.25 + 5);
    s.controls.target.set(0, height / 2 - 0.4, 0);
    s.controls.update();
    s.controls.saveState();
    core.scale.y = height;
    core.position.y = height / 2;
    out.position.set(0, height + 0.9, 0);
    counter.position.set(3.4, height * 0.55, 0);
    pulse = 0;
  }

  s.onFrame((dt) => {
    if (!rings.length) return;
    pulse = (pulse + dt * (s.reduceMotion ? 0.05 : 0.35)) % 1;
    const k = Math.floor(pulse * rings.length);
    rings.forEach((r, i) => {
      const on = i <= k;
      r.material.emissive.setHex(on ? 0x3a2a0a : 0x000000);
      r.material.opacity = on ? 1 : 0.35;
    });
    core.material.emissiveIntensity = 0.3 + pulse * 0.9;
    counter.el.textContent = `iteration ≈ ${Math.max(1, Math.round(pulse * total)).toLocaleString('en-US')} / ${total.toLocaleString('en-US')}`;
  });

  return {
    build,
    setKey(hexKey) { out.el.textContent = `K = ${hexKey.slice(0, 16)}…`; },
    dispose: () => s.dispose(),
  };
}
