// مشهد سير العمل العام: عُقد البيانات والمراحل في الفضاء، وحواف تتدفق عليها البيانات،
// وكل خطوة تكشف عُقدًا وتضيء المرحلة الحالية وتمرّر "حزمة" بين مرحلتين.
import { createStage, THREE, COLORS, mat, flow, floor, ease } from '../lib/stage.js';

/**
 * spec: { camera, target, nodes:[{id, t, sub, pos:[x,y,z], w, h, d, c, at}], edges:[{a, b, c, lift, at}] }
 * at = أول خطوة تظهر فيها العقدة أو الحافة (0 افتراضيًا).
 */
export function flowScene(el, spec) {
  const s = createStage(el, { camera: spec.camera ?? [0, 2, 22], target: spec.target ?? [0, 0, 0], maxDistance: 60 });
  if (!s) return null;
  if (spec.floor !== false) floor(s);
  const root = new THREE.Group();
  s.scene.add(root);

  const nodes = new Map();
  for (const n of spec.nodes) {
    const g = new THREE.Group();
    const m = mat(n.c ?? COLORS.steel, { transparent: true, emissive: new THREE.Color(n.c ?? COLORS.steel), emissiveIntensity: 0.12 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(n.w ?? 3.2, n.h ?? 1, n.d ?? 0.6), m);
    g.add(box);
    g.position.set(...n.pos);
    const title = s.label(n.t, 'big');
    title.position.set(0, (n.h ?? 1) / 2 + 0.42, 0);
    g.add(title);
    const sub = s.label(n.sub || '', 'mono');
    sub.position.set(0, -(n.h ?? 1) / 2 - 0.38, 0);
    sub.el.hidden = !n.sub;
    g.add(sub);
    root.add(g);
    nodes.set(n.id, { def: n, g, box, m, title, sub, base: n.c ?? COLORS.steel });
    if (n.info) s.onClick(box, () => s.readout(`<b>${n.t}</b><br>${n.info}`));
  }

  const edges = (spec.edges || []).map((e) => {
    const a = nodes.get(e.a).def.pos;
    const b = nodes.get(e.b).def.pos;
    const grp = flow(s, a, b, e.c ?? COLORS.cipher, { lift: e.lift ?? 0.9, count: 7, speed: 0.4 });
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), new THREE.Vector3(...a).lerp(new THREE.Vector3(...b), 0.5).add(new THREE.Vector3(0, e.lift ?? 0.9, 0)), new THREE.Vector3(...b));
    root.add(grp);
    return { def: e, grp, curve };
  });
  const edgeOf = (a, b) => edges.find((x) => (x.def.a === a && x.def.b === b) || (x.def.a === b && x.def.b === a));

  // الحزم: مكعب صغير يحمل تسمية ويتحرك مرة واحدة على الحافة
  const packets = [];
  function packet(p) {
    const e = edgeOf(p.a, p.b);
    if (!e) return;
    const reverse = e.def.a !== p.a;
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), new THREE.MeshStandardMaterial({ color: p.c ?? COLORS.key, emissive: new THREE.Color(p.c ?? COLORS.key), emissiveIntensity: 0.6 }));
    const lbl = s.label(p.t || '', 'mono');
    lbl.position.set(0, 0.5, 0);
    lbl.el.hidden = !p.t;
    cube.add(lbl);
    root.add(cube);
    packets.push({ cube, curve: e.curve, reverse, u: 0 });
  }

  let state = { on: [], bad: [], ok: [] };
  let stepNo = 0;
  s.onFrame((dt, t) => {
    for (const [id, n] of nodes) {
      const on = state.on.includes(id);
      const target = on ? 1.08 + Math.sin(t * 4) * 0.03 : 1;
      n.g.scale.setScalar(n.g.scale.x + (target - n.g.scale.x) * Math.min(1, dt * 8));
    }
    for (let i = packets.length - 1; i >= 0; i--) {
      const p = packets[i];
      p.u = Math.min(1, p.u + dt * 0.7);
      p.cube.position.copy(p.curve.getPoint(ease(p.reverse ? 1 - p.u : p.u)));
      p.cube.rotation.y += dt * 2;
      if (p.u >= 1) {
        // تبقى الحزمة عند وجهتها حتى الخطوة التالية
        p.done = true;
      }
    }
  });

  function clearPackets() {
    for (const p of packets.splice(0)) {
      p.cube.traverse((o) => o.element?.remove());
      root.remove(p.cube);
      p.cube.geometry.dispose();
      p.cube.material.dispose();
    }
  }

  /** تطبيق حالة خطوة: {i, on, bad, ok, flows:[[a,b]], packets:[{a,b,t,c}], sub:{id:text}} */
  function apply(st) {
    stepNo = st.i ?? stepNo;
    state = { on: st.on || [], bad: st.bad || [], ok: st.ok || [] };
    for (const [id, n] of nodes) {
      const visible = (n.def.at ?? 0) <= stepNo || state.on.includes(id);
      n.g.visible = visible;
      const col = state.bad.includes(id) ? COLORS.fail : state.ok.includes(id) ? COLORS.tag : n.base;
      n.m.color.setHex(col);
      n.m.emissive.setHex(col);
      const lit = state.on.includes(id) || state.bad.includes(id) || state.ok.includes(id);
      n.m.emissiveIntensity = lit ? 0.55 : 0.1;
      n.m.opacity = lit ? 1 : 0.42;
      if (st.sub && id in st.sub) {
        n.sub.el.textContent = st.sub[id];
        n.sub.el.hidden = !st.sub[id];
      }
    }
    const flowing = (st.flows || []).map(([a, b]) => edgeOf(a, b));
    for (const e of edges) {
      const visible = nodes.get(e.def.a).g.visible && nodes.get(e.def.b).g.visible && (e.def.at ?? 0) <= stepNo;
      e.grp.visible = visible;
      const active = flowing.includes(e);
      e.grp.userData.active = active;
      // النقاط تظهر فقط على الحافة النشطة
      e.grp.children.forEach((c, k) => { if (k > 0) c.visible = active; });
      e.grp.children[0].material.opacity = active ? 0.85 : 0.22;
    }
    clearPackets();
    (st.packets || []).forEach(packet);
  }

  return {
    stage: s,
    apply,
    readout: (h) => s.readout(h),
    dispose: () => { clearPackets(); s.dispose(); },
  };
}
