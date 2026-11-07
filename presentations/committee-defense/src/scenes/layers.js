// المعمارية ذات الطبقات الثلاث (NFR-11) كمنصات مكدّسة، والنواة نفسها تُبنى لـ Windows وAndroid.
// النقر على أي وحدة يعرض دورها وملفها.
import { createStage, THREE, COLORS, mat, flow, floor } from '../lib/stage.js';

const LAYERS = [
  {
    y: 3.2, color: 0x2e6f7c, name: 'Layer 3 · Flutter UI (Dart)', mods: [
      ['keys', 'Keys', 'features/keys: generate, export, import, fingerprint check, QR'],
      ['messaging', 'Messaging', 'features/messaging: 3-step encryption, decryption with verification badge'],
      ['stego', 'Stego', 'features/stego: payload → carrier → protection, with metrics'],
      ['containers', 'Containers', 'features/containers: create and open with progress'],
      ['chat', 'Chat', 'features/chat: conversations, path and verification badges'],
      ['session', 'Session', 'core/session/app_session.dart: unlocked key and auto-lock (FR-32)'],
    ],
  },
  {
    y: 0.6, color: 0x7a5a1a, name: 'Layer 2 · flutter_rust_bridge API', mods: [
      ['api', 'api/*.rs', 'Short functions: call the core, then write audit_log (FR-30)'],
      ['opaque', 'UnlockedKey', '#[frb(opaque)] handle: the private key never reaches Dart as bytes'],
      ['stream', 'StreamSink', 'Chat events stream to Dart'],
    ],
  },
  {
    y: -2.0, color: 0x0f4c5c, name: 'Layer 1 · haris_core security core (Rust)', mods: [
      ['crypto', 'crypto.rs', 'AES-256-GCM, PBKDF2, SHA-256, OsRng'],
      ['keysrs', 'keys.rs', 'RSA, encrypted PKCS#8, fingerprints, OAEP, PSS'],
      ['env', 'envelope.rs', 'ALHARIS1. envelope'],
      ['sealed', 'sealed.rs', 'Sealed blob v1 and STREAM v2 chunks'],
      ['cont', 'container.rs', 'tar.gz, Anti Zip-Slip, safe writes'],
      ['stg', 'stego/', 'PNG, WAV, AVI, text, polyglot, metrics'],
      ['chatrs', 'chat.rs + net.rs', 'hello/ack/msg protocol over iroh'],
      ['store', 'store.rs', 'SQLite: six tables (Table 3-24)'],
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
  const same = s.label('Same haris_core and identical binary formats on both platforms (NFR-09)', 'key');
  same.position.set(0, -3.3, 0);
  s.scene.add(same);
  s.readout('<b>Click any module</b><br>to see its role and source file.');
  return () => s.dispose();
}
