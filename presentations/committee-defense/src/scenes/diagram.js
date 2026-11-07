// إعادة رسم مخططات التوثيق الأصلية في 3D من إحداثيات الشكل نفسه (بكسل الشكل ← وحدات المشهد).
// القاعدة: كل عنصر وعلاقة واتجاه وتسمية من الشكل الأصلي فقط؛ لا يُضاف شيء غير موثق.
import { createStage, THREE } from '../lib/stage.js';

const PX = 100; // بكسل من الشكل لكل وحدة في المشهد
const RES = 1.6; // دقة نص القماش لكل بكسل من الشكل
const FONT = "'IBM Plex Sans Arabic', 'Segoe UI', sans-serif";

/** الصورة الأصلية فوق المشهد للمقارنة المباشرة. */
export function figureOverlay(chamber, src, caption) {
  const wrap = document.createElement('figure');
  wrap.className = 'figover';
  wrap.hidden = true;
  wrap.innerHTML = `<img src="${src}" alt="${caption}"><figcaption>${caption}</figcaption>`;
  chamber.append(wrap);
  return { toggle: (on) => (wrap.hidden = !on), dispose: () => wrap.remove() };
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// يرسم وجه العنصر (حدود + نص) على قماش بحجم العنصر نفسه في الشكل
function faceTexture(e) {
  const pad = 6;
  const W = Math.ceil((e.w + pad * 2) * RES);
  const H = Math.ceil((e.h + pad * 2) * RES);
  const c = document.createElement('canvas');
  c.width = Math.min(W, 4096);
  c.height = Math.min(H, 4096);
  const g = c.getContext('2d');
  g.scale(c.width / (e.w + pad * 2), c.height / (e.h + pad * 2));
  g.translate(pad, pad);
  g.lineWidth = e.lw ?? 3;
  g.strokeStyle = e.stroke ?? '#1f3864';
  g.fillStyle = e.fill ?? '#edf2f9';
  if (e.dash) g.setLineDash(e.dash);
  if (e.kind === 'ellipse') {
    g.beginPath();
    g.ellipse(e.w / 2, e.h / 2, e.w / 2 - 2, e.h / 2 - 2, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  } else if (e.kind !== 'text' && e.kind !== 'actor') {
    roundRect(g, 1.5, 1.5, e.w - 3, e.h - 3, e.radius ?? 10);
    if (e.kind !== 'frame') g.fill();
    g.stroke();
  }
  g.setLineDash([]);
  // شريط الرقم في عمليات DFD، وعنوان الصنف أو الجدول
  if (e.band) {
    g.beginPath();
    g.moveTo(0, e.band);
    g.lineTo(e.w, e.band);
    g.stroke();
  }
  if (e.header) {
    g.fillStyle = e.headerFill ?? '#dde4f0';
    roundRect(g, 1.5, 1.5, e.w - 3, e.header, e.radius ?? 8);
    g.fill();
    g.beginPath();
    g.moveTo(0, e.header);
    g.lineTo(e.w, e.header);
    g.stroke();
  }
  for (const y of e.rules || []) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(e.w, y);
    g.stroke();
  }
  if (e.dup) {
    // الشرطة المائلة في زاوية الكيان المكرر (Table 3-22)
    g.beginPath();
    g.moveTo(e.w - 34, 0);
    g.lineTo(e.w, 34);
    g.stroke();
  }
  if (e.compartment) {
    g.beginPath();
    g.moveTo(e.compartment, 0);
    g.lineTo(e.compartment, e.h);
    g.stroke();
  }
  for (const l of e.lines || []) {
    g.font = `${l.b ? 700 : 400} ${l.s ?? 28}px ${FONT}`;
    g.fillStyle = l.c ?? '#111';
    g.textBaseline = 'middle';
    g.textAlign = l.align ?? 'center';
    const x = l.x ?? (l.align === 'left' ? 20 : e.w / 2);
    g.fillText(l.t, x, l.y);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, w: e.w + pad * 2, h: e.h + pad * 2 };
}

/**
 * spec: { W, H, elements:[…], links:[{id, pts:[[x,y]…], dash, color, head:'filled'|'open'|'crow'|'bar', start, label}], camera }
 * عنصر: {id, kind:'box'|'ellipse'|'frame'|'text'|'actor', x, y, w, h, fill, stroke, dash, lines:[{t, y, s, b, c, align, x}]}
 */
export function diagramScene(el, spec) {
  // بعد الكاميرا يُحسب من نسبة الغرفة حتى يظهر الشكل كاملًا، مع هامش لشريط الخطوات أعلاه
  const host = el.querySelector('.stage');
  const aspect = (host?.clientWidth || 800) / (host?.clientHeight || 600);
  const half = Math.tan((40 / 2) * (Math.PI / 180));
  const needW = spec.W / PX + 1;
  const needH = spec.H / PX + 2.2;
  const dist = Math.max(needH / 2 / half, needW / 2 / half / aspect) * 1.04;
  const s = createStage(el, { camera: spec.camera ?? [0, -needH * 0.06, dist], target: [0, -0.5, 0], minDistance: 3, maxDistance: dist * 2.5, fov: 40 });
  if (!s) return null;
  const toX = (x) => (x - spec.W / 2) / PX;
  const toY = (y) => -(y - spec.H / 2) / PX;
  const items = new Map();
  const root = new THREE.Group();
  root.rotation.x = -0.12;
  s.scene.add(root);
  // ورقة الشكل البيضاء خلف المخطط، كما في التوثيق
  const sheet = new THREE.Mesh(
    new THREE.BoxGeometry(spec.W / PX + 0.6, spec.H / PX + 0.6, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xf7f9fb, roughness: 0.9 }),
  );
  sheet.position.z = -0.4;
  root.add(sheet);

  for (const e of spec.elements) {
    const g = new THREE.Group();
    const cx = toX(e.x + e.w / 2);
    const cy = toY(e.y + e.h / 2);
    g.position.set(cx, cy, 0);
    const depth = e.kind === 'text' || e.kind === 'frame' ? 0 : e.depth ?? 0.22;
    const mats = [];
    if (depth) {
      let shape;
      if (e.kind === 'ellipse') {
        shape = new THREE.Shape();
        shape.absellipse(0, 0, e.w / 2 / PX, e.h / 2 / PX, 0, Math.PI * 2);
      } else if (e.kind === 'actor') {
        shape = null;
      } else {
        const w = e.w / PX;
        const h = e.h / PX;
        const r = Math.min(0.1, w / 4, h / 4);
        shape = new THREE.Shape();
        shape.moveTo(-w / 2 + r, -h / 2);
        shape.lineTo(w / 2 - r, -h / 2);
        shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
        shape.lineTo(w / 2, h / 2 - r);
        shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
        shape.lineTo(-w / 2 + r, h / 2);
        shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
        shape.lineTo(-w / 2, -h / 2 + r);
        shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2, -h / 2);
      }
      if (shape) {
        const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(e.stroke ?? '#1f3864'), roughness: 0.6, transparent: true });
        const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 40 }), m);
        body.position.z = -depth;
        g.add(body);
        mats.push(m);
      }
    }
    if (e.kind === 'actor') {
      // شخص UML: رأس دائري وجسم وذراعان وساقان، بلون الشكل
      const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(e.stroke ?? '#1f3864'), transparent: true });
      mats.push(m);
      const k = e.h / PX;
      const head = new THREE.Mesh(new THREE.TorusGeometry(0.11 * k, 0.018 * k, 10, 40), m);
      head.position.y = 0.36 * k;
      g.add(head);
      const limb = (x1, y1, x2, y2) => {
        const a = new THREE.Vector3(x1 * k, y1 * k, 0);
        const b = new THREE.Vector3(x2 * k, y2 * k, 0);
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * k, 0.018 * k, a.distanceTo(b), 8), m);
        cyl.position.copy(a).lerp(b, 0.5);
        cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        g.add(cyl);
      };
      limb(0, 0.25, 0, -0.03);
      limb(-0.2, 0.14, 0.2, 0.14);
      limb(0, -0.03, -0.15, -0.3);
      limb(0, -0.03, 0.15, -0.3);
    }
    // وجه العنصر: الحدود والنص من الشكل (تسمية الشخص عنصر نصي مستقل في البيانات)
    if (e.kind !== 'actor') {
      const f = faceTexture(e);
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(f.w / PX, f.h / PX),
        new THREE.MeshBasicMaterial({ map: f.tex, transparent: true, depthWrite: false }),
      );
      face.position.z = 0.012;
      g.add(face);
      mats.push(face.material);
    }
    if (e.kind === 'frame' && !e.dash) {
      // حد النظام: إطار رفيع بارز
      const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(e.stroke ?? '#1f3864'), transparent: true });
      mats.push(m);
      const w = e.w / PX;
      const h = e.h / PX;
      for (const [x, y, bw, bh] of [[0, h / 2, w, 0.05], [0, -h / 2, w, 0.05], [-w / 2, 0, 0.05, h], [w / 2, 0, 0.05, h]]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.12), m);
        bar.position.set(x, y, -0.05);
        g.add(bar);
      }
    }
    root.add(g);
    items.set(e.id, { g, mats, kind: 'el', def: e });
    if (spec.info?.[e.id]) g.children.forEach((c) => c.isMesh && s.onClick(c, () => s.readout(spec.info[e.id])));
  }

  // الروابط: أنابيب رفيعة (متصلة أو متقطعة) ورؤوس أسهم بالنوع الموجود في الشكل
  const R = 0.022;
  for (const l of spec.links) {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(l.color ?? '#404040'), transparent: true });
    const pts = l.pts.map(([x, y]) => new THREE.Vector3(toX(x), toY(y), 0.06));
    const seg = (a, b) => {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(R, R, a.distanceTo(b), 6), m);
      cyl.position.copy(a).lerp(b, 0.5);
      cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      g.add(cyl);
    };
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!l.dash) seg(a, b);
      else {
        const len = a.distanceTo(b);
        const dir = b.clone().sub(a).normalize();
        for (let t = 0; t < len; t += 0.2) seg(a.clone().addScaledVector(dir, t), a.clone().addScaledVector(dir, Math.min(len, t + 0.12)));
      }
    }
    const head = (tip, from, type) => {
      const dir = tip.clone().sub(from).normalize();
      if (type === 'filled') {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 14), m);
        cone.position.copy(tip).addScaledVector(dir, -0.15);
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        g.add(cone);
      } else if (type === 'open') {
        const side = new THREE.Vector3(-dir.y, dir.x, 0);
        seg(tip, tip.clone().addScaledVector(dir, -0.28).addScaledVector(side, 0.14));
        seg(tip, tip.clone().addScaledVector(dir, -0.28).addScaledVector(side, -0.14));
      } else if (type === 'crow') {
        // طرف "متعدد" في علاقة 1:N
        const side = new THREE.Vector3(-dir.y, dir.x, 0);
        const back = tip.clone().addScaledVector(dir, -0.22);
        seg(back, tip.clone().addScaledVector(side, 0.16));
        seg(back, tip.clone().addScaledVector(side, -0.16));
      } else if (type === 'bar') {
        const side = new THREE.Vector3(-dir.y, dir.x, 0);
        const c = tip.clone().addScaledVector(dir, -0.14);
        seg(c.clone().addScaledVector(side, 0.14), c.clone().addScaledVector(side, -0.14));
      }
    };
    if (l.head) head(pts[pts.length - 1], pts[pts.length - 2], l.head);
    if (l.start) head(pts[0], pts[1], l.start);
    for (const lab of l.labels || []) {
      const f = faceTexture({ kind: 'text', w: lab.w ?? 360, h: lab.h ?? 40 * lab.lines.length, lines: lab.lines.map((t, i) => ({ t, y: 20 + i * 40, s: lab.s ?? 26, c: lab.c ?? '#333', align: lab.align, x: lab.align === 'left' ? 4 : lab.align === 'right' ? (lab.w ?? 360) - 4 : undefined })) });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(f.w / PX, f.h / PX), new THREE.MeshBasicMaterial({ map: f.tex, transparent: true, depthWrite: false }));
      const w = lab.w ?? 360;
      const h = lab.h ?? 40 * lab.lines.length;
      const ax = lab.align === 'left' ? lab.x + w / 2 : lab.align === 'right' ? lab.x - w / 2 : lab.x;
      p.position.set(toX(ax), toY(lab.y - 20 + h / 2), 0.08);
      g.add(p);
    }
    root.add(g);
    items.set(l.id, { g, mats: [m, ...g.children.filter((c) => c.material?.map).map((c) => c.material)], kind: 'link', def: l });
  }

  let pulse = new Set();
  s.onFrame((dt, t) => {
    for (const [id, it] of items) {
      const z = pulse.has(id) && it.kind === 'el' ? 0.35 + Math.sin(t * 3) * 0.05 : 0;
      it.g.position.z += (z - it.g.position.z) * Math.min(1, dt * 6);
    }
  });

  /** إبراز عناصر وروابط؛ الباقي يخفت. null = كل شيء بلا إبراز. */
  function highlight(ids) {
    pulse = new Set(ids || []);
    for (const [id, it] of items) {
      const on = !ids || pulse.has(id);
      for (const m of it.mats) m.opacity = on ? 1 : 0.16;
    }
  }

  return { stage: s, highlight, readout: (h) => s.readout(h), dispose: () => s.dispose() };
}
