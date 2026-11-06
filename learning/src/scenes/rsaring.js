// حلقة الأعداد بباقي n: كل نقطة عدد من 0 إلى n−1. التشفير m ↦ mᵉ mod n يُرسم قوسًا ذهبيًا،
// والفك c ↦ cᵈ mod n قوسًا فيروزيًا يعيد إلى m نفسها: التشفير تبديل (bijection) على الحلقة.
import { createStage, THREE, COLORS, mat } from '../lib/stage.js';
import { modPow } from '../lib/rsatoy.js';

export function rsaRingScene(el, onPick) {
  const s = createStage(el, { camera: [0, 11, 10], target: [0, 0, 0], minDistance: 5, maxDistance: 30 });
  if (!s) return null;
  const group = new THREE.Group();
  s.scene.add(group);
  let key = null;
  let pts = [];
  const R = 6;

  const at = (i, n, y = 0) => {
    const a = (i / n) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R);
  };

  function arc(a, b, color, lift) {
    const mid = a.clone().add(b).multiplyScalar(0.5);
    mid.y += lift;
    mid.multiplyScalar(0.55);
    mid.y = lift;
    const c = new THREE.QuadraticBezierCurve3(a, mid, b);
    return new THREE.Mesh(new THREE.TubeGeometry(c, 48, 0.05, 6, false), new THREE.MeshBasicMaterial({ color }));
  }

  function build(k, m) {
    s.clearGroup(group);
    key = k;
    const n = Number(k.n);
    pts = [];
    const geo = new THREE.SphereGeometry(n > 200 ? 0.07 : 0.12, 10, 10);
    for (let i = 0; i < n; i++) {
      const d = new THREE.Mesh(geo, mat(COLORS.dim));
      d.position.copy(at(i, n));
      d.userData.i = i;
      group.add(d);
      pts.push(d);
      s.onClick(d, () => pick(i));
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.02, 6, 160), new THREE.MeshBasicMaterial({ color: 0x2c5961 }));
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    [0, Math.floor(n / 4), Math.floor(n / 2), Math.floor((3 * n) / 4)].forEach((i) => {
      const l = s.label(String(i), 'mono');
      l.position.copy(at(i, n, 0).multiplyScalar(1.1));
      group.add(l);
    });
    const nl = s.label(`n = ${k.n}`, 'big key');
    nl.position.set(0, 0.2, 0);
    group.add(nl);
    pick(m);
  }

  let arcs = [];
  function pick(m) {
    if (!key) return;
    const n = Number(key.n);
    m = ((m % n) + n) % n;
    arcs.forEach((a) => { group.remove(a); a.geometry.dispose(); a.material.dispose(); a.children.forEach((c) => c.element?.remove()); });
    arcs = [];
    pts.forEach((p) => p.material.color.setHex(COLORS.dim));
    const c = Number(modPow(m, key.e, key.n));
    const back = Number(modPow(c, key.d, key.n));
    pts[m].material.color.setHex(COLORS.plain);
    pts[c].material.color.setHex(COLORS.cipher);
    pts[m].scale.setScalar(2.2);
    pts[c].scale.setScalar(2.2);
    const a1 = arc(at(m, n), at(c, n), COLORS.key, 2.2);
    const a2 = arc(at(c, n), at(back, n), COLORS.cipher, -1.6);
    const l1 = s.label(`m=${m} → c = m^${key.e} mod ${key.n} = ${c}`, 'key mono');
    l1.position.copy(at(m, n, 0).lerp(at(c, n, 0), 0.5)).setY(2.6);
    a1.add(l1);
    const l2 = s.label(`c^d mod n = ${back}`, 'cipher mono');
    l2.position.copy(at(c, n, 0).lerp(at(back, n, 0), 0.5)).setY(-1.9);
    a2.add(l2);
    group.add(a1, a2);
    arcs = [a1, a2];
    pts.forEach((p, i) => i !== m && i !== c && p.scale.setScalar(1));
    onPick?.({ m, c, back });
  }

  return { build, pick, dispose: () => s.dispose() };
}
