// شبكة iroh الفعلية للمحادثة: جهازان خلف موجّهين (NAT)، مُرحّلات n0، وخدمة عناوين n0 (DNS / pkarr).
// الحزمة طبقتان: نواة ذهبية = إطار الحارس (AES-256-GCM + RSA-PSS)، وغلاف سماوي = تشفير QUIC/TLS من iroh.
import { createStage, THREE, COLORS, mat, flow, floor, ease } from '../lib/stage.js';

export function irohScene(el) {
  const s = createStage(el, { camera: [0, 10, 27], target: [0, 1.5, 0], minDistance: 8, maxDistance: 50 });
  if (!s) return null;
  floor(s, 50);

  const nodes = {};
  function node(id, mesh, pos, title, sub) {
    mesh.position.set(...pos);
    s.scene.add(mesh);
    const l = s.label(title, 'big');
    l.position.set(0, 1.5, 0);
    mesh.add(l);
    const sl = s.label(sub || '', 'mono');
    sl.position.set(0, -1.25, 0);
    sl.el.hidden = !sub;
    mesh.add(sl);
    nodes[id] = { mesh, l, sl };
    mesh.traverse((o) => o.material && (o.material.transparent = true));
    return mesh;
  }
  // الحاسوب (A) والهاتف (B)
  const laptop = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 1.6), mat(COLORS.steel));
  const screen = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.5, 0.08), mat(0x1b3a42, { emissive: 0x5fbfc8, emissiveIntensity: 0.25 }));
  screen.position.set(0, 0.78, -0.78);
  screen.rotation.x = -0.18;
  laptop.add(base, screen);
  node('A', laptop, [-10, 0, 2], 'Device A (sender)', 'Windows · Al-Haris');
  const phone = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.14), mat(0x1b3a42, { emissive: 0x5fbfc8, emissiveIntensity: 0.25 }));
  node('B', phone, [10, 0.4, 2], 'Device B (receiver)', 'Android · Al-Haris');
  const router = () => new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 1), mat(0x34555c));
  node('NA', router(), [-6, 0, 2], 'Router / NAT (A)');
  node('NB', router(), [6, 0, 2], 'Router / NAT (B)');
  const tower = (h, c) => {
    const g = new THREE.Group();
    for (let i = 0; i < h; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 1.2), mat(c, { emissive: c, emissiveIntensity: 0.15 }));
      b.position.y = i * 0.6;
      g.add(b);
    }
    return g;
  };
  node('R', tower(4, COLORS.key), [0, 5.2, -4], 'n0 relay servers', 'home relay · forwards by Endpoint ID');
  node('D', tower(2, COLORS.nonce), [-7, 5.6, -6], 'n0 address lookup', 'DNS / pkarr');

  // الروابط: a → b مع ارتفاع المنحنى
  const linkDefs = {
    'A-NA': ['A', 'NA', 0.2, COLORS.cipher], 'NB-B': ['NB', 'B', 0.2, COLORS.cipher],
    direct: ['NA', 'NB', 0.6, COLORS.tag],
    'NA-R': ['NA', 'R', 1.2, COLORS.key], 'R-NB': ['R', 'NB', 1.2, COLORS.key],
    'A-D': ['NA', 'D', 1.6, COLORS.nonce], 'B-D': ['NB', 'D', 2.6, COLORS.nonce],
  };
  const pos = (id) => {
    const p = nodes[id].mesh.position.clone();
    if (id === 'R') p.y += 0.9;
    if (id === 'D') p.y += 0.3;
    return p;
  };
  const links = {};
  for (const [id, [a, b, lift, c]] of Object.entries(linkDefs)) {
    const pa = pos(a);
    const pb = pos(b);
    const grp = flow(s, pa.toArray(), pb.toArray(), c, { lift, count: 6, speed: 0.35 });
    const curve = new THREE.QuadraticBezierCurve3(pa, pa.clone().lerp(pb, 0.5).add(new THREE.Vector3(0, lift, 0)), pb);
    s.scene.add(grp);
    // علامة فشل في منتصف الرابط
    const x = s.label('✗', 'bad big');
    x.position.copy(curve.getPoint(0.5));
    x.el.hidden = true;
    s.scene.add(x);
    links[id] = { grp, curve, color: c, x };
  }

  // لوحة الحالة كما تظهر في التطبيق
  const status = s.label('', 'big');
  status.position.set(0, -2.3, 3);
  s.scene.add(status);

  // الحزمة ذات الطبقتين
  function makePacket(label) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), new THREE.MeshStandardMaterial({ color: COLORS.key, emissive: COLORS.key, emissiveIntensity: 0.7 }));
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), new THREE.MeshStandardMaterial({ color: COLORS.cipher, transparent: true, opacity: 0.32, emissive: COLORS.cipher, emissiveIntensity: 0.3 }));
    g.add(core, shell);
    const l = s.label(label || '', 'mono');
    l.position.set(0, 0.7, 0);
    l.el.hidden = !label;
    g.add(l);
    s.scene.add(g);
    return g;
  }
  let packets = [];
  function clearPackets() {
    for (const p of packets) {
      p.g.traverse((o) => { o.element?.remove(); o.geometry?.dispose(); o.material?.dispose(); });
      s.scene.remove(p.g);
    }
    packets = [];
  }

  s.onFrame((dt, t) => {
    for (const p of packets) {
      p.u += dt * 0.55;
      const total = p.route.length + p.hold;
      const cyc = p.u % (total + 0.6);
      const leg = Math.floor(cyc);
      if (leg < p.route.length) {
        const { curve, rev } = p.route[leg];
        const v = ease(cyc - leg);
        p.g.position.copy(curve.getPoint(rev ? 1 - v : v));
        p.g.visible = true;
      } else p.g.visible = leg < total;
      p.g.rotation.y += dt * 1.5;
    }
    nodes.R.mesh.rotation.y = Math.sin(t * 0.4) * 0.15;
  });

  /**
   * حالة الخطوة: {on:[linkIds], fail:[linkIds], dim:[nodeIds], packets:[{route:[linkIds], rev:[bool], t}], status:{t, c}, sub:{nodeId:text}}
   */
  function apply(st) {
    for (const [id, l] of Object.entries(links)) {
      const on = (st.on || []).includes(id);
      const fail = (st.fail || []).includes(id);
      l.grp.visible = on || fail || (st.show || []).includes(id);
      l.grp.userData.active = on;
      l.grp.children.forEach((c, k) => { if (k > 0) c.visible = on; });
      l.grp.children[0].material.opacity = on ? 0.9 : 0.25;
      l.grp.children[0].material.color.setHex(fail ? COLORS.fail : l.color);
      l.x.el.hidden = !fail;
    }
    for (const [id, n] of Object.entries(nodes)) {
      const dim = (st.dim || []).includes(id);
      n.mesh.traverse((o) => { if (o.material && 'opacity' in o.material) o.material.opacity = dim ? 0.25 : 1; });
      if (st.sub && id in st.sub) {
        n.sl.el.textContent = st.sub[id];
        n.sl.el.hidden = !st.sub[id];
      }
    }
    status.el.textContent = st.status?.t ?? '';
    status.el.className = 'lbl3d big ' + (st.status?.c ?? '');
    status.el.hidden = !st.status;
    clearPackets();
    for (const p of st.packets || []) {
      const route = p.route.map((id, i) => ({ curve: links[id].curve, rev: p.rev?.[i] ?? false }));
      packets.push({ g: makePacket(p.t), route, u: 0, hold: p.hold ?? 0 });
    }
  }

  return { apply, readout: (h) => s.readout(h), dispose: () => { clearPackets(); s.dispose(); } };
}
