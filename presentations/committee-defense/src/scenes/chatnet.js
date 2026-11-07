// جهازان والشبكة بينهما: مسار مباشر (اختراق NAT) أو عبر مُرحّل n0 يمرّر حزم QUIC مشفّرة.
// الحزم: hello ثم ack ثم msg؛ والمهاجم يعيد إرسال رسالة ملتقطة فتُرفض.
import { createStage, THREE, COLORS, mat, floor } from '../lib/stage.js';

export function chatScene(el) {
  const s = createStage(el, { camera: [0, 7, 17], target: [0, 1, 0], minDistance: 6, maxDistance: 45 });
  if (!s) return null;
  floor(s);
  const dev = (x, label, c) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.8, 0.25), mat(0x16343b, { metalness: 0.5 })));
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.5), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.4 }));
    sc.position.z = 0.13;
    g.add(sc);
    g.position.set(x, 1, 0);
    const l = s.label(label, 'big');
    l.position.set(0, 2, 0);
    g.add(l);
    s.scene.add(g);
    return g;
  };
  dev(-7, 'Alice (initiator)', COLORS.nonce);
  dev(7, 'Bob (responder)', COLORS.tag);
  const relay = new THREE.Mesh(new THREE.TorusKnotGeometry(0.6, 0.18, 80, 10), mat(COLORS.steel, { emissive: 0x1d3d45 }));
  relay.position.set(0, 5.2, -1);
  s.scene.add(relay);
  const rl = s.label('n0 relay (sees encrypted QUIC only)', '');
  rl.position.set(0, 6.3, -1);
  s.scene.add(rl);
  const mallory = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.4, 6), mat(COLORS.fail, { emissive: 0x5a1a14 }));
  mallory.position.set(0, -1, 3.5);
  s.scene.add(mallory);
  const ml = s.label('Network attacker', 'bad');
  ml.position.set(0, -2.1, 3.5);
  s.scene.add(ml);

  const packets = [];
  let viaRelay = false;
  const pathPoints = (from, to) => {
    const a = new THREE.Vector3(from, 1.2, 0);
    const b = new THREE.Vector3(to, 1.2, 0);
    if (!viaRelay) return new THREE.QuadraticBezierCurve3(a, new THREE.Vector3(0, 2.6, 0), b);
    return new THREE.CatmullRomCurve3([a, relay.position.clone(), b]);
  };
  function send(dir, label, color, { rejected = false, fromMallory = false } = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.45), mat(color, { emissive: color, emissiveIntensity: 0.4 }));
    const l = s.label(label, 'mono' + (rejected ? ' bad' : ''));
    l.position.y = 0.6;
    m.add(l);
    const curve = fromMallory
      ? new THREE.QuadraticBezierCurve3(mallory.position.clone(), new THREE.Vector3(3.5, 2, 2), new THREE.Vector3(7, 1.2, 0))
      : pathPoints(dir > 0 ? -7 : 7, dir > 0 ? 7 : -7);
    s.scene.add(m);
    packets.push({ m, l, curve, u: 0, rejected });
  }
  s.onFrame((dt, t) => {
    relay.rotation.y += dt * 0.6;
    for (let i = packets.length - 1; i >= 0; i--) {
      const p = packets[i];
      p.u += dt * 0.38;
      if (p.u >= 1) {
        if (p.rejected && !p.done) {
          p.done = true;
          p.l.element.textContent += ' ✗ rejected';
          p.u = 0.999;
          p.hold = 1.4;
        }
        if (p.hold > 0) { p.hold -= dt; continue; }
        s.scene.remove(p.m);
        p.l.element.remove();
        p.m.geometry.dispose();
        p.m.material.dispose();
        packets.splice(i, 1);
        continue;
      }
      p.m.position.copy(p.curve.getPoint(Math.min(p.u, 1)));
    }
  });
  return {
    send,
    relay(v) {
      viaRelay = v;
      relay.material.emissive.setHex(v ? 0x2c5961 : 0x1d3d45);
      s.readout(v ? '<b>Relayed path</b><br>The direct path failed (strict NAT), so encrypted QUIC packets travel through an n0 relay. The relay sees only ciphertext, and Al-Haris messages are already encrypted and signed above QUIC.' : '<b>Direct path</b><br>iroh reached the peer directly (same LAN or UDP hole punching). The UI shows a “direct” badge.');
    },
    dispose: () => s.dispose(),
  };
}
