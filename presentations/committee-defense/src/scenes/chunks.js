// سلسلة مقاطع الحاوية (الصيغة 2): الترويسة في المقدمة وشعاع AAD منها إلى كل مقطع،
// وكل مقطع صندوق عليه nonce = prefix · counter · last. نتيجة الفتح تلوّن المقاطع.
import { createStage, THREE, COLORS, mat, flow, floor } from '../lib/stage.js';

export function chunkScene(el) {
  const s = createStage(el, { camera: [-3.5, 4.5, 13], target: [-2.2, 0, 0], minDistance: 6, maxDistance: 50 });
  if (!s) return null;
  floor(s);
  const group = new THREE.Group();
  s.scene.add(group);

  /** items: [{label, sub, state: 'ok'|'bad'|'skip'|undefined, moved, gap}] */
  function build(header, items, verdict) {
    s.clearGroup(group);
    const hx = -6.5;
    const h = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 2.2), mat(COLORS.aad, { emissive: COLORS.aad, emissiveIntensity: 0.15 }));
    h.position.set(hx, 0, 0);
    group.add(h);
    const hl = s.label('الترويسة = AAD', 'big');
    hl.position.set(0, 1.6, 0);
    h.add(hl);
    s.onClick(h, () => s.readout(`<b>الترويسة</b><br>${header}`));
    items.forEach((it, i) => {
      const x = hx + 3.2 + i * 2.2;
      if (it.gap) {
        const l = s.label('محذوف', 'bad');
        l.position.set(x, 0, 0);
        group.add(l);
        return;
      }
      const color = it.state === 'ok' ? COLORS.tag : it.state === 'bad' ? COLORS.fail : it.state === 'skip' ? COLORS.dim : COLORS.cipher;
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 1.7), mat(color, { emissive: color, emissiveIntensity: it.state === 'bad' ? 0.5 : 0.15, transparent: it.state === 'skip', opacity: it.state === 'skip' ? 0.4 : 1 }));
      m.position.set(x, it.moved ? 0.6 : 0, it.moved ? 0.8 : 0);
      group.add(m);
      const l = s.label(it.label, 'mono' + (it.state === 'bad' ? ' bad' : it.state === 'ok' ? ' ok' : ''));
      l.position.set(0, 1.35, 0);
      m.add(l);
      if (it.sub) {
        const sl = s.label(it.sub, 'mono');
        sl.position.set(0, -1.3, 0);
        m.add(sl);
      }
      s.onClick(m, () => s.readout(`<b>${it.label}</b><br>${it.info ?? ''}`));
      group.add(flow(s, [hx, 1.1, 0], [x, 0.9, 0], COLORS.aad, { lift: 1.2 + i * 0.1, count: 3, speed: 0.3, size: 0.05 }));
    });
    if (verdict) {
      const v = s.label(verdict.t, 'big ' + (verdict.ok ? 'ok' : 'bad'));
      v.position.set(hx + 3.2 + ((items.length - 1) * 2.2) / 2, -2.8, 0);
      group.add(v);
    }
  }
  return { build, readout: (h) => s.readout(h), dispose: () => s.dispose() };
}
