// المسرح ثلاثي الأبعاد المشترك: كاميرا وتحكم مداري وتسميات HTML وإيقاف تلقائي خارج الشاشة وتحرير الذاكرة.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';

export { THREE };

// الألوان الدلالية نفسها في CSS، لأن المشاهد تعيش داخل غرفة داكنة ثابتة.
export const COLORS = {
  key: 0xe6bb5c,
  plain: 0xefe3c4,
  cipher: 0x4fd8c9,
  nonce: 0xab94ff,
  aad: 0x80b4ff,
  tag: 0x7fdc96,
  fail: 0xff7d70,
  salt: 0xf39cc6,
  sig: 0xf0c46a,
  steel: 0x5d7f86,
  dim: 0x23434b,
  white: 0xe9f6f3,
};

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * ينشئ مسرحًا داخل غرفة `.chamber`.
 * opts: { camera:[x,y,z], target:[x,y,z], minDistance, maxDistance, fov }
 */
export function createStage(chamberEl, opts = {}) {
  const host = chamberEl.querySelector('.stage');
  const readout = chamberEl.querySelector('.readout');
  if (!webglOk()) {
    host.innerHTML = '<div class="nogl">WebGL is not available in this browser, so the 3D scene cannot be shown. The rest of the slide still works.</div>';
    return null;
  }
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x081a20, 30, 80);
  const camera = new THREE.PerspectiveCamera(opts.fov ?? 45, 1, 0.1, 200);
  camera.position.set(...(opts.camera ?? [0, 6, 16]));
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.domElement.style.cssText = 'position:absolute;inset:0;pointer-events:none;direction:ltr;z-index:1'; // سياق تكديس: لا تعلو التسميات فوق البطاقات
  host.appendChild(labels.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = opts.minDistance ?? 4;
  controls.maxDistance = opts.maxDistance ?? 40;
  controls.target.set(...(opts.target ?? [0, 0, 0]));
  controls.update();
  controls.saveState(); // نقطة العودة لزر Reset view

  scene.add(new THREE.HemisphereLight(0xcfe9ff, 0x0a1a1f, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(6, 12, 8);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x5fbfc8, 0.8);
  rim.position.set(-8, 4, -10);
  scene.add(rim);

  const frameFns = new Set();
  const clickables = [];
  let running = false;
  let visible = false;
  let raf = 0;
  const clock = new THREE.Clock();

  function resize() {
    const w = host.clientWidth || 600;
    const h = host.clientHeight || 400;
    camera.aspect = w / h;
    // إزاحة الصورة جانبيًا (لترك مكان لنص فوق المشهد) على الشاشات العريضة فقط
    if (opts.viewShift && w > 960) camera.setViewOffset(w, h, w * opts.viewShift, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = w + 'px';
    renderer.domElement.style.height = h + 'px';
    labels.setSize(w, h);
  }

  function tick() {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    // Space يوقف الحركة مؤقتًا، ويبقى التدوير والتقريب يعملان
    if (!globalThis.__alharisPaused) for (const fn of frameFns) fn(dt, t);
    controls.update();
    renderer.render(scene, camera);
    labels.render(scene, camera);
  }

  function start() {
    if (running) return;
    running = true;
    clock.getDelta();
    tick();
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(host);
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    visible && !document.hidden ? start() : stop();
  });
  io.observe(host);
  const onVis = () => (visible && !document.hidden ? start() : stop());
  document.addEventListener('visibilitychange', onVis);

  // نقر على العناصر عبر Raycaster
  const ray = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  let downAt = null;
  renderer.domElement.addEventListener('pointerdown', (e) => (downAt = [e.clientX, e.clientY]));
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5 || !clickables.length) return;
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(clickables.map((c) => c.obj), true)[0];
    if (!hit) return;
    clickables
      .filter((c) => c.obj === hit.object || c.obj.getObjectById(hit.object.id))
      .forEach((c) => c.fn(hit));
  });

  resize();

  const api = {
    THREE,
    scene,
    camera,
    renderer,
    controls,
    reduceMotion: reduceMotion(),
    onFrame(fn) {
      frameFns.add(fn);
      return () => frameFns.delete(fn);
    },
    onClick(obj, fn) {
      clickables.push({ obj, fn });
    },
    /** إفراغ مجموعة وتحرير ذاكرتها ودوال إطارها ونقراتها، لإعادة بناء مشهد ديناميكي. */
    clearGroup(group) {
      group.traverse((o) => {
        o.userData.off?.();
        const i = clickables.findIndex((c) => c.obj === o);
        if (i >= 0) clickables.splice(i, 1);
      });
      while (group.children.length) {
        const c = group.children[0];
        group.remove(c);
        c.traverse((o) => {
          o.element?.remove();
          o.geometry?.dispose();
          const m = o.material;
          (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => { x.map?.dispose(); x.dispose(); });
        });
      }
    },
    label(text, cls = '') {
      const el = document.createElement('div');
      el.className = 'lbl3d ' + cls;
      el.textContent = text;
      const o = new CSS2DObject(el);
      o.el = el;
      return o;
    },
    /** طبقات العرض: labels (التسميات) وflows (جسيمات تدفق البيانات) وfloor (الأرضية). */
    setLayer(name, on) {
      if (name === 'labels') labels.domElement.style.display = on ? '' : 'none';
      scene.traverse((o) => {
        if (name === 'flows' && o.userData.isFlow) o.visible = on;
        if (name === 'floor' && o.isGridHelper) o.visible = on;
      });
    },
    readout(html) {
      if (!readout) return;
      readout.hidden = !html;
      readout.innerHTML = html || '';
    },
    resetView() {
      // نفرّغ بقايا الدوران والتقريب دون تخميد، ثم نعود للحالة المحفوظة
      controls.enableDamping = false;
      controls.update();
      controls.reset();
      controls.enableDamping = true;
    },
    dispose() {
      stop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      scene.traverse((o) => {
        o.geometry?.dispose();
        const m = o.material;
        (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => {
          x.map?.dispose();
          x.dispose();
        });
      });
      controls.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      host.innerHTML = '';
    },
  };
  // آخر مسرح أُنشئ؛ يستخدمه العرض لأزرار إعادة الكاميرا والطبقات
  globalThis.__alharisStage = api;
  return api;
}

// ---------- أدوات بناء مشتركة ----------

export const mat = (color, opts = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.15, ...opts });

export function box(w, h, d, color, opts) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
}

/** خط منحنٍ بين نقطتين مع جسيمات تتحرك عليه (لتدفّق البيانات). */
export function flow(stage, from, to, color, { lift = 1.5, count = 8, speed = 0.35, size = 0.09 } = {}) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, lift, 0));
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(curve.getPoints(40)),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.35 }),
  );
  const group = new THREE.Group();
  group.add(line);
  const dots = [];
  const g = new THREE.SphereGeometry(size, 10, 10);
  const m = new THREE.MeshBasicMaterial({ color });
  for (let i = 0; i < count; i++) {
    const d = new THREE.Mesh(g, m);
    d.userData.u = i / count;
    group.add(d);
    dots.push(d);
  }
  group.userData.active = true;
  group.userData.isFlow = true;
  // يُستدعى عند إعادة بناء المشهد حتى لا تتراكم دوال الإطار
  group.userData.off = stage.onFrame((dt) => {
    if (!group.userData.active) return;
    for (const d of dots) {
      d.userData.u = (d.userData.u + dt * speed) % 1;
      d.position.copy(curve.getPoint(d.userData.u));
    }
  });
  group.setColor = (c) => {
    line.material.color.set(c);
    m.color.set(c);
  };
  return group;
}

/** لوحة نصية مرسومة على قماش، لعرض hex على سطح مجسم. */
export function textPlane(lines, { w = 2, h = 1, color = '#e9f6f3', bg = 'rgba(6,22,27,0.0)', font = '600 34px JetBrains Mono' } = {}) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = color;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const arr = Array.isArray(lines) ? lines : [lines];
  arr.forEach((l, i) => g.fillText(l, c.width / 2, ((i + 0.5) * c.height) / arr.length));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
}

export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** أرضية شبكية خافتة. */
export function floor(stage, size = 40) {
  const grid = new THREE.GridHelper(size, size, 0x1d4048, 0x12303a);
  grid.position.y = -2.2;
  grid.material.transparent = true;
  grid.material.opacity = 0.55;
  stage.scene.add(grid);
  return grid;
}
