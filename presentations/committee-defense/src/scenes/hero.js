// مشهد البداية: النواة التشفيرية في المركز، والركائز الأربع حولها، وتدفق البيانات بينها.
// النقر على ركيزة ينقل إلى فصلها.
import { createStage, THREE, COLORS, mat, flow } from '../lib/stage.js';

export function heroScene(el) {
  const s = createStage(el, { camera: [0, 5.5, 19.5], target: [0, 0.4, 0], minDistance: 8, maxDistance: 30 });
  if (!s) return () => {};
  s.controls.autoRotate = !s.reduceMotion;
  s.controls.autoRotateSpeed = 0.6;
  s.controls.enablePan = false;

  // النواة: مجسم بلّوري حوله حلقات الخوارزميات
  const core = new THREE.Group();
  const shell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.6, 1),
    new THREE.MeshStandardMaterial({ color: 0x5fbfc8, wireframe: true, transparent: true, opacity: 0.55 }),
  );
  const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.85), mat(COLORS.key, { emissive: 0x6b4a0c, metalness: 0.6, roughness: 0.25 }));
  core.add(shell, inner);
  core.position.y = 0.6;
  s.scene.add(core);
  const coreLabel = s.label('haris_core · Rust', 'big mono key');
  coreLabel.position.set(0, 2.7, 0);
  core.add(coreLabel);

  const algos = ['AES-256-GCM', 'RSA-OAEP', 'RSA-PSS', 'PBKDF2', 'SHA-256'];
  const ring = new THREE.Group();
  algos.forEach((a, i) => {
    const ang = (i / algos.length) * Math.PI * 2;
    const l = s.label(a, 'mono');
    l.position.set(Math.cos(ang) * 2.6, 0, Math.sin(ang) * 2.6);
    ring.add(l);
  });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.015, 8, 120), new THREE.MeshBasicMaterial({ color: 0x5fbfc8, transparent: true, opacity: 0.5 }));
  torus.rotation.x = Math.PI / 2;
  ring.add(torus);
  ring.position.y = 0.6;
  s.scene.add(ring);

  // الركائز الأربع
  const pillars = [
    { t: 'Cryptography · ALHARIS1. envelopes', id: 'envelope', c: COLORS.aad },
    { t: 'Steganography', id: 'stego', c: COLORS.nonce },
    { t: 'Secure containers *.alh', id: 'containers', c: COLORS.cipher },
    { t: 'Secure communication', id: 'chat', c: COLORS.tag },
  ];
  pillars.forEach((p, i) => {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const x = Math.cos(ang) * 6.2;
    const z = Math.sin(ang) * 6.2;
    const g = new THREE.Group();
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 3.4, 6), mat(p.c, { emissive: p.c, emissiveIntensity: 0.12, transparent: true, opacity: 0.92 }));
    col.position.y = -0.5;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.2, 6), mat(0xe9f6f3, { metalness: 0.4 }));
    cap.position.y = 1.3;
    g.add(col, cap);
    g.position.set(x, 0, z);
    const l = s.label(p.t, 'big');
    l.position.set(0, 2.1, 0);
    g.add(l);
    s.scene.add(g);
    s.scene.add(flow(s, [0, 0.6, 0], [x, 1.2, z], p.c, { lift: 1.2, count: 6, speed: 0.25 + i * 0.03 }));
    s.onClick(g, () => (location.hash = '#/' + p.id));
  });

  // طبقة السجل والمفاتيح أسفل النواة
  const base = new THREE.Mesh(new THREE.CylinderGeometry(8.4, 8.6, 0.25, 64), mat(0x0f2c33, { roughness: 0.9 }));
  base.position.y = -2.3;
  s.scene.add(base);
  const baseLabel = s.label('Local SQLite: keys · contacts · audit log · settings', '');
  baseLabel.position.set(0, -2.1, 8.6);
  s.scene.add(baseLabel);

  // نجوم بتات خافتة
  const pts = new Float32Array(900);
  for (let i = 0; i < pts.length; i++) pts[i] = (Math.random() - 0.5) * 50;
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pts, 3)), new THREE.PointsMaterial({ color: 0x4fd8c9, size: 0.05, transparent: true, opacity: 0.6 }));
  s.scene.add(stars);

  s.onFrame((dt, t) => {
    const k = s.reduceMotion ? 0.1 : 1;
    shell.rotation.y += dt * 0.25 * k;
    shell.rotation.x += dt * 0.1 * k;
    inner.rotation.y -= dt * 0.6 * k;
    ring.rotation.y += dt * 0.15 * k;
    inner.position.y = Math.sin(t * 1.4) * 0.08;
  });
  return () => s.dispose();
}

