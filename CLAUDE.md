# الحارس (Al-Haris) — تعليمات الوكيل الذكي

> يُقرأ في بداية كل جلسة. الخطة التنفيذية في `PLAN.md`.
> المرجع الوحيد للمتطلبات: التوثيق **v12** (الفصول 1–3). رموز المتطلبات (FR-xx / NFR-xx / UC-xx) في الخطة تشير إليه.
> اكتب ردودك للمستخدم بالعربية. أسماء الكود والملفات والمصطلحات التقنية بالإنجليزية.

## 1. ما هو المشروع
**"الحارس: نظام أمني للتراسل المشفّر وإخفاء البيانات وحماية الملفات"** — منصة بلا خوادم تعمل على **Windows 10/11 (64-bit)** و**Android 10+**.
كل العمليات التشفيرية محلية على الجهاز. لا تسجيل، لا خادم، لا telemetry.

المراحل الأربع + وحدتان:
| الوحدة | المتطلبات | حالات الاستخدام |
|---|---|---|
| إدارة المفاتيح والهوية | FR-01..06 | UC-01, UC-02 |
| المرحلة 1: رسائل مشفّرة وموقّعة عبر أي قناة (ظرف `ALHARIS1.`) | FR-07..12 | UC-03, UC-04 |
| المرحلة 2: إخفاء بعد تشفير إلزامي (PNG, WAV, نص Zero-Width, Polyglot, AVI) | FR-13..20, FR-34 | UC-05, UC-06 |
| المرحلة 3: حاويات مشفّرة `*.alh` للملفات والمجلدات | FR-21..25 | UC-07, UC-08 |
| المرحلة 4: محادثة مباشرة بين جهازين بلا خادم | FR-26..29 | UC-09 |
| السجل والإعدادات | FR-30..33 | UC-10 |

الفاعلون: **المستخدم** (مرسل/مستقبل) و**الطرف البعيد** (في المحادثة فقط). لا Admin.

## 2. قواعد العمل (إلزامية)
1. افتح `PLAN.md` ونفّذ **أول مهمة غير مؤشَّرة `[ ]` فقط**. لا تقفز ولا تدمج مهام.
2. اقرأ الملفات قبل تعديلها.
3. بعد كل مهمة: أوامر التحقق (القسم 7) ← أشّر `[x]` ← `git commit -m "phase-X.Y: وصف"`.
4. نهاية كل **مرحلة** (⏸): توقف، واكتب للمستخدم ملخصًا قصيرًا + خطوات اختبار يدوي. لا تكمل حتى يوافق.
5. إذا فشل أمر مرتين بنفس الخطأ: توقف واشرح المشكلة.
6. **لا تضف مكتبة غير مذكورة في القسم 4** دون سؤال المستخدم.
7. لا تضف ميزات خارج المهمة، ولا تعِد هيكلة كود يعمل.
8. كود بسيط وواضح ومعلَّق بالعربية عند الحاجة — سيُشرح أمام لجنة. اذكر رمز المتطلب في التعليق (مثل `// FR-24`).

## 3. المعمارية (ثلاث طبقات — لا تخلطها) — NFR-11
```
E:\haress\
├─ haris_core\                ← طبقة 1: نواة Rust — كل المنطق. لا تعرف Flutter.
│  └─ src\
│     lib.rs  error.rs
│     crypto.rs      ← AES-GCM, PBKDF2, SHA-256, عشوائية (CryptoCore)
│     keys.rs        ← RSA, PKCS#8 مشفّر, بصمات (KeyIdentity)
│     envelope.rs    ← ظرف ALHARIS1. (Envelope)
│     sealed.rs      ← الكتلة المختومة المشتركة بين الحاويات والإخفاء
│     container.rs   ← *.alh + Tar/Gzip + Anti Zip-Slip (Container)
│     stego\ mod.rs png.rs wav.rs text.rs polyglot.rs detect.rs metrics.rs (StegoEngine)
│     chat.rs        ← بروتوكول المحادثة المشفّر (ChatSession)
│     net.rs         ← النقل عبر iroh: اتصال مباشر + اختراق NAT + مُرحّل احتياطي
│     store.rs       ← SQLite: المفاتيح، جهات الاتصال، المحادثات، السجل، الإعدادات (AuditLog)
├─ al_haris\                  ← تطبيق Flutter
│  ├─ rust\src\api\           ← طبقة 2: الجسر — دوال قصيرة فقط
│  ├─ rust_builder\           ← مولَّد — لا تعدّله
│  └─ lib\
│     main.dart  app.dart
│     core\ theme\ bridge\ session\ utils\ widgets\
│     src\rust\               ← مولَّد — لا تعدّله
│     features\<f>\ data\<f>_service.dart  ui\<f>_page.dart
│        (home, keys, messaging, stego, containers, chat, audit, settings, unlock)
```
قواعد الطبقات:
- **haris_core**: كل دالة عامة تُرجع `crate::error::Result<T>`. تعمل على بايتات. الاستثناءات الوحيدة التي تلمس الملفات: `container.rs` (تجميع المجلدات وفكّها) و`store.rs` (ملف القاعدة). لكل وحدة `#[cfg(test)]`.
- **الجسر** (`al_haris/rust/src/api/<f>.rs`): ملف لكل وحدة؛ كل دالة قصيرة تستدعي النواة ثم تسجّل في السجل (FR-30) وتُرجع `anyhow::Result<T>`.
  - الثقيلة بلا `#[frb(sync)]` (تصبح Future). الخفيفة فقط بـ `#[frb(sync)]`.
  - المفتاح الخاص المفتوح يُمثَّل بنوع معتم `#[frb(opaque)] pub struct UnlockedKey` لا يعبر إلى Dart كبايتات أبدًا.
- **Flutter**: الصفحات لا تستورد `src/rust` — فقط عبر `features/<f>/data/<f>_service.dart`. الحالة: `StatefulWidget` + `setState`، والجلسة في `core/session/app_session.dart` (singleton).
- الواجهة عربية RTL، ثيم فاتح وداكن (`ThemeMode.system`). كل عملية تشفير/إخفاء ≤ 3 خطوات موجّهة (NFR-08) عبر `Stepper` أو خطوات مرقّمة.

## 4. القرارات التقنية المثبّتة (لا تغيّرها)
> ملاحظة: التوثيق (1.5.2) ذكر Python؛ قرار التنفيذ المعتمد الآن Flutter + Rust بنفس الخوارزميات والمعايير.

### Rust — `haris_core/Cargo.toml`
| المكتبة | الإصدار/الخصائص | المرحلة |
|---|---|---|
| sha2 | "0.10" | 0 |
| hex | "0.4" | 0 |
| thiserror | "2" | 0 |
| aes-gcm | "0.10" | 1 |
| pbkdf2 | "0.12" | 1 |
| zeroize | { version = "1", features = ["derive"] } | 1 |
| rsa | { version = "0.9", features = ["sha2"] } | 1 |
| pkcs8 | { version = "0.10", features = ["encryption", "pem", "std"] } | 1 |
| base64 | "0.22" | 1 |
| rusqlite | { version = "0.32", features = ["bundled"] } | 1 |
| chrono | { version = "0.4", default-features = false, features = ["clock", "std"] } | 1 |
| tar | "0.4" | 4 |
| flate2 | "1" | 4 |
| image | { version = "0.25", default-features = false, features = ["png"] } | 5 |
| hound | "3.5" | 5 |
| serde | { version = "1", features = ["derive"] } | 6 |
| serde_json | "1" | 6 |
| iroh | "1" | 6 |
| tokio | { version = "1", features = ["rt-multi-thread", "sync", "macros", "time"] } | 6 |

- العشوائية (CSPRNG — NFR-02): `aes_gcm::aead::OsRng` فقط (نفس `rand_core 0.6` الذي يستخدمه rsa وpkcs8). **لا تضف crate `rand`**.
- أضف لتسريع debug في `haris_core/Cargo.toml` وفي `al_haris/rust/Cargo.toml`:
  ```toml
  [profile.dev.package."*"]
  opt-level = 3
  ```
### الجسر `al_haris/rust/Cargo.toml`
`flutter_rust_bridge = "=2.12.0"` (موجود) · `haris_core = { path = "../../haris_core" }` · `anyhow = "1"`.

### Flutter
`flutter_localizations` (sdk) · `file_picker` · `path_provider` · `share_plus` · `qr_flutter` · `mobile_scanner` (المرحلة 7 فقط).
الشبكة في المحادثة: **في Rust فقط عبر `iroh`** (لا `dart:io` للشبكة). الأحداث تصل لـ Dart عبر `StreamSink` في الجسر.

### الخوارزميات والمعاملات (من التوثيق — Table 2-1)
| العنصر | القيمة |
|---|---|
| تشفير المحتوى | AES-256-GCM، nonce عشوائي 12 بايت لكل عملية، tag 128-bit، ترويسة الصيغة داخل AAD |
| الحاويات (الصيغة 2) | مقاطع 1 MiB بطريقة STREAM: nonce = بادئة عشوائية 7 · رقم المقطع u32 · علامة آخر مقطع u8 |
| مفتاح الجلسة | 32 بايت عشوائي لكل عملية |
| تغليف المفتاح | RSA-OAEP مع SHA-256 |
| التوقيع | RSA-PSS مع SHA-256 (MGF1-SHA256) |
| اشتقاق من كلمة مرور | PBKDF2-HMAC-SHA-256، **100,000** تكرار، salt 16 بايت، مفتاح 256-bit |
| أطوال RSA | 2048 (افتراضي) / 3072 / 4096 — يُرفض أقل من 2048 |
| حماية المفتاح الخاص | PKCS#8 PEM مشفّر (PBES2: PBKDF2-HMAC-SHA256 100k + AES-256-CBC) — FR-02 |
| البصمة | SHA-256 على DER للمفتاح العام (SPKI)، تُعرض 64 hex كبيرة مجمّعة كل 4 |
| الأعداد في الصيغ الثنائية | Big-Endian |

الصيغ الثنائية التفصيلية (ALHARIS1., sealed, *.alh, الإخفاء، المحادثة) في `PLAN.md` — التزم بها بايتًا ببايت (NFR-09: نفس الصيغة على المنصتين).

## 5. قواعد الأمان
- لا خوارزمية تشفير مكتوبة يدويًا؛ مكتبات RustCrypto فقط (NFR-01).
- لا تطبع/تسجّل مفاتيح أو كلمات مرور أو نصوصًا صريحة. السجل (audit_log) يحفظ: الوقت، النوع، الحالة، SHA-256 للملف فقط (FR-30).
- `Zeroizing` لكل مفتاح متماثل وكلمة مرور مشتقة داخل Rust.
- فشل أي تحقق (توقيع/GCM) ← رفض فوري بلا أي جزء من المحتوى (NFR-03)، مع **سبب واضح بالعربية** (FR-11): صيغة غير صالحة / مرسل غير معروف / توقيع غير صالح / الرسالة ليست موجهة لك / البيانات معدّلة أو كلمة مرور خاطئة.
- الإخفاء يرفض أي بيانات غير مشفّرة — لا يوجد مسار برمجي للإخفاء بلا `sealed` (FR-13).
- الكتابة الآمنة (NFR-10): كل ملف مخرَج يُكتب إلى `<name>.tmp` ثم `rename` بعد النجاح؛ الأصل لا يُلمس.
- لا اتصال شبكي إلا في المحادثة المباشرة (NFR-04, NFR-12). المُرحّل (relay) يمرّر حزم QUIC مشفّرة فقط، ورسائلنا مشفّرة وموقّعة فوقها أصلًا — لا يُعتمد على تشفير iroh وحده.
- حد الحجم: الحاويات **5 GiB** بالتدفق (تحقق في Dart وفي النواة)، والإخفاء **200 MB** (تحقق في Dart قبل الإرسال).

## 6. أنواع العمليات في السجل (operation_type)
`KEY_GENERATE, KEY_IMPORT, KEY_DELETE, KEY_PASSWORD_CHANGE, MSG_ENCRYPT, MSG_DECRYPT, STEGO_EMBED, STEGO_EXTRACT, CONTAINER_CREATE, CONTAINER_OPEN, CHAT_SESSION, CHAT_REJECT, UNLOCK`  — status: `success` | `failure`.

## 7. الأوامر (Windows PowerShell)
```powershell
cd E:\haress\haris_core ; cargo fmt ; cargo clippy -- -D warnings ; cargo test
cd E:\haress\al_haris ; flutter_rust_bridge_codegen generate   # بعد أي تعديل في rust\src\api\
cd E:\haress\al_haris ; flutter analyze ; flutter test
flutter run -d windows     # تطوير سريع
flutter run                # جوال Android متصل
```

## 8. تعريف "المهمة منتهية"
- [ ] `cargo test` ناجح و`cargo clippy` بلا تحذيرات.
- [ ] `flutter_rust_bridge_codegen generate` ناجح (إن تغيّر الجسر)، و`flutter analyze` نظيف.
- [ ] شرط القبول في المهمة متحقق.
- [ ] المهمة مؤشَّرة `[x]` و commit تم.
