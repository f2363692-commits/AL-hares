// عرض مفجَّر لصيغة ثنائية: كل حقل لوح عرضه يتناسب مع جذر حجمه، وصناديق شفافة تُظهر
// مدى AAD ومدى التوقيع. حقل معدّل يتلون بالأحمر، وكذلك كل مدى يحتويه.
import { createStage, THREE, COLORS, mat } from '../lib/stage.js';

const KIND_COLOR = { meta: COLORS.steel, fp: COLORS.white, len: 0x3d6d75, wrapped: COLORS.nonce, nonce: COLORS.nonce, ct: COLORS.cipher, sig: COLORS.sig, salt: COLORS.salt, magic: COLORS.aad, key: COLORS.key, tag: COLORS.tag };

export function layoutScene(el) {
  const s = createStage(el, { camera: [0, 6, 22], target: [0, 0, 0], minDistance: 6, maxDistance: 60 });
  if (!s) return null;
  const group = new THREE.Group();
  s.scene.add(group);

  /** fields: [{name, kind, start, end, info}] · ranges: [{name, from, to, color}] بالفهارس · bad: فهرس الحقل المعدّل */
  function build(fields, ranges = [], bad = -1) {
    s.clearGroup(group);
    const widths = fields.map((f) => 0.35 + Math.sqrt(f.end - f.start) * 0.22);
    const gap = 0.18;
    const total = widths.reduce((a, b) => a + b, 0) + gap * (fields.length - 1);
    // ضبط بعد الكاميرا ليملأ الملف عرض الغرفة مهما كان عدد حقوله
    s.camera.position.set(0, 2.2 + total * 0.14, Math.max(10, total * 1.15));
    s.controls.target.set(0, 0, 0);
    s.controls.update();
    s.controls.saveState();
    let x = -total / 2;
    const xs = [];
    fields.forEach((f, i) => {
      const w = widths[i];
      const color = i === bad ? COLORS.fail : KIND_COLOR[f.kind] ?? COLORS.steel;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, 1.4), mat(color, { emissive: color, emissiveIntensity: i === bad ? 0.5 : 0.15 }));
      m.position.set(x + w / 2, 0, 0);
      xs.push([x, x + w]);
      group.add(m);
      const l = s.label(`${f.name} · ${f.end - f.start} بايت`, 'mono' + (i === bad ? ' bad' : ''));
      l.position.set(0, [1.15, -1.15, 1.8, -1.8][i % 4], 0);
      m.add(l);
      s.onClick(m, () => s.readout(`<b>${f.name}</b> — ${f.end - f.start} بايت، الموضع ${f.start}..${f.end - 1}<br>${f.info ?? ''}`));
      x += w + gap;
    });
    ranges.forEach((r, k) => {
      const x0 = xs[r.from][0] - 0.1;
      const x1 = xs[r.to][1] + 0.1;
      const hit = bad >= r.from && bad <= r.to;
      const box = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 2.2 + k * 0.9, 2.2 + k * 0.9), new THREE.MeshBasicMaterial({ color: hit ? COLORS.fail : r.color, transparent: true, opacity: 0.08, depthWrite: false }));
      box.position.set((x0 + x1) / 2, 0, 0);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry), new THREE.LineBasicMaterial({ color: hit ? COLORS.fail : r.color }));
      box.add(edges);
      group.add(box);
      const l = s.label(r.name + (hit ? ' ✗' : ''), hit ? 'bad big' : 'big');
      l.position.set(0, 1.4 + k * 0.45, 1.2 + k * 0.45);
      box.add(l);
    });
  }
  return { build, readout: (h) => s.readout(h), dispose: () => s.dispose() };
}
