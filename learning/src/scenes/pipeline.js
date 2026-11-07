// باني مشاهد «أعمدة المراحل»: كل عمود سلسلة ألواح (مرحلة لكل لوح) بقيم حقيقية،
// وروابط بين الألواح تتدفق فيها الجسيمات. يُستخدم لتوقيع PSS والتحقق منه ولمسار الرسائل.
import { createStage, THREE, COLORS, mat, flow, floor } from '../lib/stage.js';

export function pipelineScene(el, opts = {}) {
  const s = createStage(el, { camera: opts.camera ?? [0, 3, 20], target: opts.target ?? [0, 0, 0], minDistance: 6, maxDistance: 50 });
  if (!s) return null;
  floor(s);
  const group = new THREE.Group();
  s.scene.add(group);
  const slabs = new Map();

  /**
   * columns: [{ id, x, title, stages: [{ id, t, v, c, bad, ok, info }] }]
   * links:   [[fromId, toId, color]]
   */
  function build({ columns, links = [], banner }) {
    s.clearGroup(group);
    slabs.clear();
    for (const col of columns) {
      const top = ((col.stages.length - 1) * 1.55) / 2;
      const tl = s.label(col.title, 'big');
      tl.position.set(col.x, top + 1.5, 0);
      group.add(tl);
      col.stages.forEach((st, i) => {
        const color = st.bad ? COLORS.fail : st.ok ? COLORS.tag : st.c ?? COLORS.steel;
        const m = new THREE.Mesh(new THREE.BoxGeometry(st.w ?? 4.2, 0.9, 1.2), mat(color, { emissive: color, emissiveIntensity: st.bad || st.ok ? 0.4 : 0.12 }));
        m.position.set(col.x, top - i * 1.55, 0);
        group.add(m);
        const l = s.label(st.t + (st.v ? `  ${st.v}` : ''), 'mono ' + (st.bad ? 'bad' : st.ok ? 'ok' : ''));
        l.position.set(0, 0, 0.75);
        m.add(l);
        slabs.set(st.id, m);
        if (st.info) s.onClick(m, () => s.readout(st.info));
      });
    }
    for (const [a, b, c] of links) {
      const A = slabs.get(a);
      const B = slabs.get(b);
      if (!A || !B) continue;
      const pa = A.position.clone();
      const pb = B.position.clone();
      const sameCol = Math.abs(pa.x - pb.x) < 0.1;
      pa.y += sameCol ? -0.45 : 0;
      pb.y += sameCol ? 0.45 : 0;
      group.add(flow(s, pa.toArray(), pb.toArray(), c ?? COLORS.white, { lift: sameCol ? 0 : 1.2, count: 4, speed: 0.45, size: 0.07 }));
    }
    if (banner) {
      const b = s.label(banner.t, 'big ' + (banner.ok ? 'ok' : 'bad'));
      b.position.set(banner.x ?? 0, banner.y ?? -6, 0);
      group.add(b);
    }
  }
  return { build, readout: (h) => s.readout(h), dispose: () => s.dispose() };
}
