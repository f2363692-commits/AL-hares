// المعمارية ذات الطبقات الثلاث (NFR-11) كمنصات مكدّسة، والنواة نفسها تُبنى لـ Windows وAndroid.
// النقر على أي وحدة يعرض دورها وملفها.
import { createStage, THREE, COLORS, mat, flow, floor } from '../lib/stage.js';

const LAYERS = [
  {
    y: 3.2, color: 0x2e6f7c, name: 'طبقة 3: واجهة Flutter (Dart)', mods: [
      ['keys', 'المفاتيح', 'features/keys: إنشاء وتصدير واستيراد ومطابقة البصمة وQR'],
      ['messaging', 'الرسائل', 'features/messaging: تشفير في 3 خطوات وفك مع شارة التحقق'],
      ['stego', 'الإخفاء', 'features/stego: ماذا تخفي ← الوسيط ← الحماية، وعرض المقاييس'],
      ['containers', 'الحاويات', 'features/containers: إنشاء وفتح مع مؤشر تقدم'],
      ['chat', 'المحادثة', 'features/chat: قائمة المحادثات وشارة المسار والتحقق'],
      ['session', 'الجلسة', 'core/session/app_session.dart: المفتاح المفتوح والقفل التلقائي (FR-32)'],
    ],
  },
  {
    y: 0.6, color: 0x7a5a1a, name: 'طبقة 2: الجسر flutter_rust_bridge', mods: [
      ['api', 'api/*.rs', 'دوال قصيرة: تستدعي النواة ثم تسجّل العملية في audit_log (FR-30)'],
      ['opaque', 'UnlockedKey', 'نوع معتم #[frb(opaque)]: المفتاح الخاص لا يعبر إلى Dart كبايتات أبدًا'],
      ['stream', 'StreamSink', 'أحداث المحادثة تصل إلى Dart كتيار'],
    ],
  },
  {
    y: -2.0, color: 0x0f4c5c, name: 'طبقة 1: النواة haris_core (Rust)', mods: [
      ['crypto', 'crypto.rs', 'AES-256-GCM وPBKDF2 وSHA-256 وOsRng'],
      ['keysrs', 'keys.rs', 'RSA وPKCS#8 المشفّر والبصمات وOAEP وPSS'],
      ['env', 'envelope.rs', 'ظرف ALHARIS1.'],
      ['sealed', 'sealed.rs', 'الكتلة المختومة v1 ومقاطع STREAM v2'],
      ['cont', 'container.rs', 'tar.gz وAnti Zip-Slip والكتابة الآمنة'],
      ['stg', 'stego/', 'PNG وWAV وAVI ونص وPolyglot والمقاييس'],
      ['chatrs', 'chat.rs + net.rs', 'بروتوكول hello/ack/msg فوق iroh'],
      ['store', 'store.rs', 'SQLite: ستة جداول Table 3-24'],
    ],
  },
];

export function layersScene(el) {
  const s = createStage(el, { camera: [9, 7, 13], target: [0, 0.6, 0], minDistance: 6, maxDistance: 32 });
  if (!s) return () => {};
  floor(s);
  const blocks = [];
  LAYERS.forEach((L) => {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(12, 0.18, 5), mat(L.color, { transparent: true, opacity: 0.55, roughness: 0.8 }));
    plate.position.y = L.y;
    s.scene.add(plate);
    const lbl = s.label(L.name, 'big');
    lbl.position.set(0, L.y - 0.1, 2.9);
    s.scene.add(lbl);
    const n = L.mods.length;
    L.mods.forEach(([id, t, d], i) => {
      const cols = Math.min(n, 4);
      const row = Math.floor(i / cols);
      const col = i % cols;
      const x = (col - (cols - 1) / 2) * 2.7;
      const z = (row - (Math.ceil(n / cols) - 1) / 2) * 1.9;
      const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 1.3), mat(0xd9ece8, { emissive: L.color, emissiveIntensity: 0.25 }));
      b.position.set(x, L.y + 0.45, z);
      b.userData = { t, d };
      s.scene.add(b);
      const l = s.label(t, 'mono');
      l.position.set(0, 0.6, 0);
      b.add(l);
      blocks.push(b);
      s.onClick(b, () => {
        blocks.forEach((o) => o.material.emissiveIntensity = 0.25);
        b.material.emissiveIntensity = 0.9;
        s.readout(`<b>${t}</b><br>${d}`);
      });
    });
  });
  // تدفق: الواجهة ← الجسر ← النواة
  s.scene.add(flow(s, [-3, 3.3, 0], [-1, 0.7, 0], COLORS.key, { lift: 0.4, count: 5 }));
  s.scene.add(flow(s, [1, 0.7, 0], [3, -1.9, 0], COLORS.key, { lift: 0.4, count: 5 }));

  // المنصتان: النواة نفسها تُترجم لكل منهما
  const devices = [
    { x: -9, label: 'Windows 10/11 · x86_64', w: 3.4, h: 2.2, c: COLORS.nonce },
    { x: 9, label: 'Android 10+ · arm64', w: 1.3, h: 2.6, c: COLORS.tag },
  ];
  devices.forEach((d) => {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(d.w, d.h, 0.15), mat(0x16343b, { metalness: 0.5 }));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(d.w - 0.2, d.h - 0.2), new THREE.MeshBasicMaterial({ color: d.c, transparent: true, opacity: 0.35 }));
    screen.position.z = 0.08;
    g.add(frame, screen);
    g.position.set(d.x, 0.6, 0);
    g.rotation.y = d.x < 0 ? 0.5 : -0.5;
    const l = s.label(d.label, 'big');
    l.position.set(0, d.h / 2 + 0.5, 0);
    g.add(l);
    s.scene.add(g);
    s.scene.add(flow(s, [d.x < 0 ? -6 : 6, -1.8, 0], [d.x * 0.9, -0.3, 0], d.c, { lift: 1.2, count: 7 }));
  });
  const same = s.label('نفس haris_core ونفس الصيغ الثنائية على المنصتين (NFR-09)', 'key');
  same.position.set(0, -3.3, 0);
  s.scene.add(same);
  s.readout('<b>انقر أي وحدة</b><br>لمعرفة دورها وملفها في المستودع.');
  return () => s.dispose();
}
