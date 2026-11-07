// خط إنتاج AES-GCM ثلاثي الأبعاد بقيم حقيقية من lib/gcm.js:
// المسار العلوي (CTR): J0 ← CB1..CBn ← AES_K ← سلسلة المفتاح ⊕ P ← C
// المسار السفلي (GHASH): AAD ثم C ثم كتلة الأطوال، كل خطوة ضرب في H، ثم ⊕ E_K(J0) ← الوسم T
// انقر كتلة نص مشفّر لقلب بت فيها: يتلوّن مسار GHASH بعدها، ويُرفض الوسم.
import { createStage, THREE, COLORS, mat, flow, floor } from '../lib/stage.js';
import { hex } from '../lib/bytes.js';

export function gcmScene(el) {
  const s = createStage(el, { camera: [0, 2.5, 16], target: [0, 0.6, 0], minDistance: 6, maxDistance: 40 });
  if (!s) return null;
  floor(s);
  const root = new THREE.Group();
  s.scene.add(root);
  let data = null;
  let tampered = -1;
  let tagLabel = null;
  const blockGeo = new THREE.BoxGeometry(1.1, 1.1, 1.1);

  const clear = () => s.clearGroup(root);

  function cube(color, x, y, z, info, cls = '') {
    const m = new THREE.Mesh(blockGeo, mat(color, { emissive: color, emissiveIntensity: 0.15 }));
    m.position.set(x, y, z);
    m.userData.info = info;
    root.add(m);
    s.onClick(m, () => s.readout(info()));
    if (cls !== null) {
      const l = s.label(info.short || '', 'mono ' + cls);
      l.position.set(0, 0.85, 0);
      m.add(l);
    }
    return m;
  }

  function build() {
    clear();
    const { trace, ct, aad, pt, tag } = data;
    const n = trace.counters.length;
    const xs = (i, count) => (i - (count - 1) / 2) * 2.9;
    // AES المحرك: حلقة ذهبية مع المفتاح
    const engine = new THREE.Mesh(new THREE.TorusGeometry(Math.max(2.6, n * 1.15), 0.08, 12, 80), mat(COLORS.key, { emissive: 0x6b4a0c }));
    engine.rotation.x = Math.PI / 2;
    engine.position.set(0, 3.4, 0);
    engine.scale.set(1, 0.32, 1);
    root.add(engine);
    const el = s.label('AES-256 under key K', 'key big');
    el.position.set(xs(n, n + 1) + 1.6, 3.4, 0);
    root.add(el);

    const j0 = cube(COLORS.nonce, xs(0, n + 1) - 1.2, 5.2, 0, Object.assign(() => `<b>J₀ = nonce ‖ 00000001</b><span class="mono">${hex(trace.J0)}</span>Encrypted at the end to mask the tag; never used for plaintext.`, { short: 'J₀' }));
    for (let i = 0; i < n; i++) {
      const x = xs(i, n) + 0.9;
      const cb = trace.counters[i];
      const ks = trace.keystream[i];
      const p = pt.subarray(16 * i, 16 * i + 16);
      const c = ct.subarray(16 * i, 16 * i + 16);
      cube(COLORS.nonce, x, 5.2, 0, Object.assign(() => `<b>CB${i + 1} = inc32(…)</b><span class="mono">${hex(cb)}</span>Counter: the last 4 bytes increase by 1 per block.`, { short: `CB${i + 1}` }));
      cube(COLORS.key, x, 2.0, 0, Object.assign(() => `<b>Keystream AES_K(CB${i + 1})</b><span class="mono">${hex(ks)}</span>`, { short: 'E(CB)' }), 'key');
      cube(COLORS.plain, x + 1.3, 0.7, 0, Object.assign(() => `<b>P${i + 1} (plaintext)</b><span class="mono">${hex(p)}</span>`, { short: `P${i + 1}` }));
      const cm = cube(i === tampered ? COLORS.fail : COLORS.cipher, x, -0.6, 0, Object.assign(() => `<b>C${i + 1} = P${i + 1} ⊕ E(CB${i + 1})</b><span class="mono">${hex(c)}</span>${i === tampered ? '<span style="color:#ffc4bd">This block was tampered: its first bit was flipped.</span>' : 'Click the block to flip a bit and watch the rejection.'}`, { short: `C${i + 1}` }), i === tampered ? 'bad' : 'cipher');
      cm.userData.idx = i;
      s.onClick(cm, () => {
        tampered = tampered === i ? -1 : i;
        build();
        s.readout(cm.userData.info());
      });
      root.add(flow(s, [x, 4.6, 0], [x, 2.6, 0], COLORS.nonce, { lift: 0, count: 3, speed: 0.6, size: 0.06 }));
      root.add(flow(s, [x, 1.4, 0], [x, -0.1, 0], COLORS.key, { lift: 0, count: 3, speed: 0.6, size: 0.06 }));
      root.add(flow(s, [x + 1.3, 0.1, 0], [x + 0.35, -0.5, 0], COLORS.plain, { lift: 0.2, count: 3, speed: 0.6, size: 0.06 }));
      const xl = s.label('⊕', 'big');
      xl.position.set(x + 0.65, 0.7, 0.4);
      root.add(xl);
    }

    // GHASH: سلسلة عقد على مستوى أدنى
    const steps = trace.ghash;
    const gy = -3.4;
    let firstBad = -1;
    steps.forEach((st, k) => {
      const x = xs(k, steps.length);
      const isBad = tampered >= 0 && st.kind === 'C' && k - steps.findIndex((q) => q.kind === 'C') === tampered;
      if (isBad && firstBad < 0) firstBad = k;
      const tainted = firstBad >= 0 && k >= firstBad;
      const color = st.kind === 'AAD' ? COLORS.aad : st.kind === 'len' ? COLORS.steel : COLORS.cipher;
      cube(tainted ? COLORS.fail : color, x, gy, 2.4, Object.assign(() => `<b>${st.kind === 'AAD' ? 'AAD block' : st.kind === 'len' ? 'Length block [len(A)]₆₄‖[len(C)]₆₄' : 'Ciphertext block'}</b><span class="mono">${hex(st.block)}</span>`, { short: st.kind === 'len' ? 'len' : st.kind }), tainted ? 'bad' : '');
      const node = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 20), mat(tainted ? COLORS.fail : COLORS.tag, { emissive: tainted ? COLORS.fail : COLORS.tag, emissiveIntensity: 0.25 }));
      node.position.set(x, gy, 0);
      node.userData.info = () => `<b>Y${k + 1} = (Y${k} ⊕ X${k + 1}) · H</b><span class="mono">${hex(st.Y)}</span>Multiplication in GF(2¹²⁸)${tainted ? '<br><span style="color:#ffc4bd">This value changed because of the tampering</span>' : ''}`;
      root.add(node);
      s.onClick(node, () => s.readout(node.userData.info()));
      const nl = s.label('·H', 'mono');
      nl.position.set(0, 0.7, 0);
      node.add(nl);
      root.add(flow(s, [x, gy, 1.8], [x, gy, 0.45], tainted ? COLORS.fail : color, { lift: 0.3, count: 3, speed: 0.5, size: 0.06 }));
      if (k > 0) root.add(flow(s, [xs(k - 1, steps.length), gy, 0], [x, gy, 0], tainted ? COLORS.fail : COLORS.tag, { lift: 0.5, count: 4, speed: 0.4, size: 0.07 }));
    });
    const lastX = xs(steps.length - 1, steps.length);
    const hNode = cube(COLORS.key, xs(0, steps.length) - 2.3, gy, 0, Object.assign(() => `<b>H = AES_K(0¹²⁸)</b><span class="mono">${hex(trace.H)}</span>GHASH multiplication key, derived from K.`, { short: 'H' }), 'key');
    hNode.scale.setScalar(0.8);
    const tagOk = tampered < 0;
    const T = cube(tagOk ? COLORS.tag : COLORS.fail, lastX + 2.6, gy, 0, Object.assign(() => tagOk
      ? `<b>T = GHASH ⊕ AES_K(J₀)</b><span class="mono">${hex(tag)}</span>Computed tag equals the received tag: accepted.`
      : `<b>Tag mismatch</b>Received: <span class="mono">${hex(tag)}</span>The recomputed tag differs completely, so everything is rejected and no plaintext byte is released (NFR-03).`, { short: tagOk ? 'T ✓' : 'T ✗' }), tagOk ? 'ok' : 'bad');
    T.scale.setScalar(1.25);
    root.add(flow(s, [lastX, gy, 0], [lastX + 2.6, gy, 0], tagOk ? COLORS.tag : COLORS.fail, { lift: 0.6, count: 4 }));
    root.add(flow(s, [xs(0, n + 1) - 1.2, 4.6, 0], [lastX + 2.6, gy + 0.6, 0], COLORS.nonce, { lift: 2, count: 6, speed: 0.2, size: 0.06 }));
    tagLabel = s.label(tagOk ? 'Accepted' : 'Rejected: Integrity', tagOk ? 'ok big' : 'bad big');
    tagLabel.position.set(lastX + 2.6, gy - 1.3, 0);
    root.add(tagLabel);
    const g1 = s.label('CTR encryption path', 'big');
    g1.position.set(xs(0, n) - 2.2, 5.2, 0);
    root.add(g1);
    const g2 = s.label('GHASH authentication path', 'big');
    g2.position.set(xs(0, steps.length) - 2.3, gy + 1.4, 0);
    root.add(g2);
  }

  return {
    load(d) {
      data = d;
      tampered = -1;
      build();
      s.readout('<b>Click any cube</b> to see its real hex value.<br>Click a ciphertext block C to flip one bit.');
    },
    tamper(i) { tampered = i; build(); },
    dispose: () => s.dispose(),
  };
}
