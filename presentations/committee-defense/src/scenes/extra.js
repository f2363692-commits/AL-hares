// Additional scenes for the committee presentation: ambient backdrop, research-gap matrix,
// generic 3D bars, threat board and Zero-Width text. All labels are in English.
import { createStage, THREE, COLORS, mat, flow, floor } from '../lib/stage.js';

/** Calm backdrop for text-heavy slides: a slowly turning shield core with four pillar beacons. */
export function ambientScene(el, { title = '' } = {}) {
  const s = createStage(el, { camera: [0, 2.5, 13], target: [0, 0.4, 0], minDistance: 6, maxDistance: 30 });
  if (!s) return null;
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 1), new THREE.MeshStandardMaterial({ color: 0x5fbfc8, wireframe: true, transparent: true, opacity: 0.35 }));
  const inner = new THREE.Mesh(new THREE.OctahedronGeometry(1.0), mat(COLORS.key, { emissive: 0x6b4a0c, metalness: 0.6, roughness: 0.25 }));
  s.scene.add(core, inner);
  const names = ['التشفير', 'الإخفاء', 'الحاويات', 'الاتصال'];
  const cols = [COLORS.aad, COLORS.nonce, COLORS.cipher, COLORS.tag];
  names.forEach((n, i) => {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 20), mat(cols[i], { emissive: cols[i], emissiveIntensity: 0.5 }));
    b.position.set(Math.cos(a) * 5, Math.sin(a * 2) * 0.6, Math.sin(a) * 5);
    s.scene.add(b);
    const l = s.label(n, '');
    l.position.set(0, 0.7, 0);
    b.add(l);
    s.scene.add(flow(s, [0, 0, 0], b.position.toArray(), cols[i], { lift: 0.8, count: 5, speed: 0.2 }));
  });
  if (title) {
    const l = s.label(title, 'big key');
    l.position.set(0, 3.2, 0);
    s.scene.add(l);
  }
  const pts = new Float32Array(1200);
  for (let i = 0; i < pts.length; i++) pts[i] = (Math.random() - 0.5) * 60;
  s.scene.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pts, 3)), new THREE.PointsMaterial({ color: 0x4fd8c9, size: 0.05, transparent: true, opacity: 0.55 })));
  s.controls.autoRotate = !s.reduceMotion;
  s.controls.autoRotateSpeed = 0.35;
  s.onFrame((dt) => {
    core.rotation.y += dt * 0.15;
    inner.rotation.y -= dt * 0.4;
  });
  return { dispose: () => s.dispose() };
}

/** Capability matrix: rows = tools, columns = capabilities; a tall glowing column = established by the source. */
export function gapMatrixScene(el, rows, cols, cells) {
  const s = createStage(el, { camera: [-3, 10, 19], target: [-1.5, -0.5, 0], minDistance: 6, maxDistance: 45 });
  if (!s) return null;
  floor(s);
  const dx = 2.1;
  const dz = 1.7;
  rows.forEach((r, i) => {
    const z = (i - (rows.length - 1) / 2) * dz;
    const l = s.label(r, i === rows.length - 1 ? 'big key' : 'big');
    l.position.set(-((cols.length + 1) / 2) * dx - 0.6, 0, z);
    s.scene.add(l);
    cols.forEach((c, j) => {
      const x = (j - (cols.length - 1) / 2) * dx;
      const v = cells[i][j]; // 2 = established, 1 = partial, 0 = not stated
      const h = v === 2 ? 2.2 : v === 1 ? 1.1 : 0.15;
      const color = i === rows.length - 1 ? COLORS.key : v === 2 ? COLORS.cipher : v === 1 ? COLORS.nonce : COLORS.dim;
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, h, 1.0), mat(color, { emissive: color, emissiveIntensity: v ? 0.25 : 0 }));
      m.position.set(x, h / 2 - 2.1, z);
      s.scene.add(m);
      s.onClick(m, () => s.readout(`<b>${r} — ${c}</b><br>${v === 2 ? 'يثبته المصدر المذكور' : v === 1 ? 'جزئيًا أو بقيود' : 'لا تذكره المصادر المراجعة'}`));
    });
  });
  cols.forEach((c, j) => {
    const l = s.label(c, '');
    l.position.set((j - (cols.length - 1) / 2) * dx, -2.1, ((rows.length + 1) / 2) * dz);
    s.scene.add(l);
  });
  s.readout('<b>انقر أي عمود</b><br>الطويل = يثبته المصدر، والقصير = جزئي، والمسطح = غير مذكور. الصف الذهبي هو الحارس.');
  return { dispose: () => s.dispose() };
}

/** Generic 3D bars: groups of stacked bars with labels and values. data: [{group, parts:[{label, value, color}]}] */
export function barsScene(el, data, { unit = '', scale = 0.2 } = {}) {
  // بعد الكاميرا يتسع لكل الأعمدة حسب نسبة عرض الغرفة إلى ارتفاعها
  const n = data.length;
  const host = el.querySelector('.stage');
  const aspect = (host?.clientWidth || 800) / (host?.clientHeight || 600);
  const z = Math.max(17, ((n * 2.6 + 1.5) / 2 / Math.tan((45 / 2) * (Math.PI / 180)) / aspect) * 0.95);
  const s = createStage(el, { camera: [0, 6 * (z / 17), z], target: [0, 1.5, 0], minDistance: 6, maxDistance: Math.max(45, z * 2) });
  if (!s) return null;
  floor(s);
  data.forEach((g, i) => {
    const x = (i - (n - 1) / 2) * 2.6;
    let y = -2.2;
    g.parts.forEach((p) => {
      if (!p.value) return;
      const h = Math.max(0.12, p.value * scale);
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.6, h, 1.6), mat(p.color, { emissive: p.color, emissiveIntensity: 0.2 }));
      m.position.set(x, y + h / 2, 0);
      s.scene.add(m);
      s.onClick(m, () => s.readout(`<b>${g.group}</b><br>${p.label}: <b>${p.value}${unit}</b>`));
      const l = s.label(`${p.value}`, 'mono');
      l.position.set(0, 0, 0.9);
      m.add(l);
      y += h;
    });
    const t = s.label(g.group, 'big');
    t.position.set(x, -2.8, 1);
    s.scene.add(t);
  });
  s.readout('<b>انقر جزءًا من العمود</b> لترى قيمته الدقيقة.');
  return { dispose: () => s.dispose() };
}

/** Threat board: assets in a ring, attacks launched from the centre; each control lights up on its asset. */
export function threatScene(el, threats) {
  const s = createStage(el, { camera: [0, 9, 14], target: [0, 0, 0], minDistance: 6, maxDistance: 40 });
  if (!s) return null;
  floor(s);
  const attacker = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.6, 6), mat(COLORS.fail, { emissive: 0x5a1a14 }));
  s.scene.add(attacker);
  const al = s.label('المهاجم', 'bad big');
  al.position.set(0, 1.3, 0);
  s.scene.add(al);
  const nodes = threats.map((t, i) => {
    const a = (i / threats.length) * Math.PI * 2;
    const g = new THREE.Group();
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.25, 6), mat(COLORS.tag, { emissive: COLORS.tag, emissiveIntensity: 0.15 }));
    shield.rotation.x = Math.PI / 2;
    g.add(shield);
    g.position.set(Math.cos(a) * 6, 0, Math.sin(a) * 6);
    g.lookAt(0, 0, 0);
    const l = s.label(t.name, 'big');
    l.position.set(0, 1.3, 0);
    g.add(l);
    s.scene.add(g);
    s.onClick(g, () => fire(i));
    return { g, shield, t };
  });
  let beam = null;
  function fire(i) {
    if (beam) { s.scene.remove(beam); beam.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
    const n = nodes[i];
    beam = flow(s, [0, 0.5, 0], n.g.position.toArray(), COLORS.fail, { lift: 1.5, count: 10, speed: 0.6, size: 0.1 });
    s.scene.add(beam);
    nodes.forEach((m, j) => { m.shield.material.emissiveIntensity = j === i ? 0.9 : 0.15; });
    s.readout(`<b>${n.t.name}</b><br><b>الهجوم:</b> ${n.t.attack}<br><b>الضابط:</b> ${n.t.control}<br><b>النتيجة:</b> ${n.t.result}<br><span style="color:#8fb3ae">${n.t.evidence}</span>`);
  }
  s.onFrame((dt) => { attacker.rotation.y += dt * 0.8; });
  s.readout('<b>انقر درعًا</b> لتشغيل الهجوم ورؤية الضابط الذي يوقفه.');
  return { fire, dispose: () => s.dispose() };
}

/** Zero-Width text line: visible glyphs are tall blocks; invisible U+200B/U+200C/U+2063 are flat tiles that rise on reveal. */
export function zwScene(el, text, maxBits = 40) {
  const s = createStage(el, { camera: [0, 6, 16], target: [0, 0, 0], minDistance: 5, maxDistance: 40 });
  if (!s) return null;
  const ZERO = '​';
  const ONE = '‌';
  const MARK = '⁣';
  const tiles = [];
  let reveal = 1;
  let target = 1;
  const shown = [];
  let bits = 0;
  let inside = false;
  for (const c of Array.from(text)) {
    if (c === MARK) { shown.push(c); inside = !inside; continue; }
    if (inside) { if (bits++ < maxBits) shown.push(c); continue; }
    if (shown.filter((x) => x !== ZERO && x !== ONE && x !== MARK).length < 14) shown.push(c);
  }
  const step = 0.42;
  let x = -(shown.length * step) / 2;
  for (const c of shown) {
    const hidden = c === ZERO || c === ONE || c === MARK;
    const color = c === MARK ? COLORS.key : c === ZERO ? COLORS.nonce : c === ONE ? COLORS.cipher : COLORS.plain;
    const m = new THREE.Mesh(new THREE.BoxGeometry(hidden ? 0.28 : 0.32, hidden ? 0.08 : 1.4, 0.3), mat(color, { emissive: color, emissiveIntensity: 0.2 }));
    m.position.set(x, hidden ? -0.66 : 0, 0);
    s.scene.add(m);
    if (!hidden) {
      const l = s.label(c, 'big');
      l.position.set(0, 1.1, 0);
      m.add(l);
    } else tiles.push(m);
    x += step;
  }
  const l = s.label(`البتات المخفية المعروضة: ${Math.min(bits, maxBits)} من ${bits}`, '');
  l.position.set(0, -2.2, 0);
  s.scene.add(l);
  s.onFrame((dt) => {
    reveal += (target - reveal) * Math.min(1, dt * 3);
    tiles.forEach((t, i) => {
      t.position.y = -0.66 + reveal * (0.9 + Math.sin(i * 0.5) * 0.08);
      t.scale.y = 1 + reveal * 6;
    });
  });
  s.readout('<b>البنفسجي = U+200B (البت 0)</b><br>السماوي = U+200C (البت 1)، والذهبي = الفاصل U+2063. عرضها الحقيقي في النص صفر.');
  return { reveal(v) { target = v ? 1 : 0; }, dispose: () => s.dispose() };
}
