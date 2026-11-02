# الحارس — خطة التنفيذ (MVP) — مبنية على التوثيق v12

> للوكيل: نفّذ أول مهمة `[ ]` فقط ← تحقق ← أشّر `[x]` ← commit. توقف عند كل ⏸.
> القواعد والإصدارات والمعمارية في `CLAUDE.md` — ملزمة. كل الأعداد Big-Endian.

## خريطة المراحل
| # | المرحلة | المتطلبات |
|---|---|---|
| 0 | الأساس والربط | — |
| 1 | النواة التشفيرية + القاعدة + فتح/قفل الجلسة | FR-02, FR-30, FR-32, NFR-01/02 |
| 2 | المفاتيح وجهات الاتصال | FR-01..05, UC-01/02 |
| 3 | المرحلة 1: الرسائل `ALHARIS1.` | FR-07..12, UC-03/04 |
| 4 | المرحلة 3: الحاويات `*.alh` | FR-21..24, UC-07/08 |
| 5 | المرحلة 2: الإخفاء | FR-13..16, 18..20, 34, UC-05/06 |
| 6 | المرحلة 4: المحادثة المباشرة عبر أي شبكة (iroh) | FR-26..29, UC-09 |
| 7 | السجل والإعدادات وQR | FR-06, 31..33, UC-10 |
| 8 | اختياري (Should/Could المتبقية) | FR-17, FR-25 |
| 9 | الاختبار مقابل NFR والتسليم | NFR-01..13 |
| 10 | سد الفجوات مع التوثيق v12 (مراجعة 2026-11-01) | FR-02/04/26/32, UC-02/03/04/05/08, 2.1.3.2, Table 2-2 |
| 11 | حاويات حتى 5 جيجا بالتدفق (طلب المستخدم 2026-11-02) | FR-21..25, NFR-10 |

---

## المرحلة 0 — الأساس والربط
- [x] **0.1 فحص البيئة:** `flutter doctor`، `rustc --version`، `flutter_rust_bridge_codegen --version` (إن لم تكن 2.12.0: `cargo install flutter_rust_bridge_codegen --version 2.12.0 --locked`).
  *قبول:* الثلاثة تعمل؛ أي خطأ في toolchain يُعرض على المستخدم وتتوقف.
- [x] **0.2 الهيكل** (تخطَّ الموجود):
  ```powershell
  cd E:\haress ; git init
  flutter create --org com.alharis --platforms=android,windows al_haris
  cd al_haris ; flutter_rust_bridge_codegen integrate ; cd ..
  cargo new haris_core --lib
  ```
  *قبول:* `flutter run -d windows` يعرض `Hello, Tom!`.
- [x] **0.3 النواة:** deps المرحلة 0 + `[profile.dev.package."*"] opt-level = 3`. أنشئ `lib.rs` (`pub fn version()`)، `error.rs` (`HarisError` برسائل عربية: `InvalidInput(String)`, `InvalidFormat`, `UnknownSender`, `BadSignature`, `NotForYou`, `Integrity`, `WrongPassword`, `InvalidKey(String)`, `CapacityExceeded{needed, available}`, `UnsafePath(String)`, `Storage(String)`, `Io(String)` + `pub type Result<T>`)، والوحدات الأخرى في القسم 3 من CLAUDE.md فارغة بتعليق.
  *قبول:* `cargo test` ناجح.
- [x] **0.4 الجسر:** أضف `haris_core`, `anyhow`, والـ profile. احذف `api/simple.rs` وأنشئ `api/system.rs` (`init_app` بـ `#[frb(init)]`، و`core_version()` sync). `api/mod.rs` = `pub mod system;`. احذف `lib/src/rust/api/simple.dart` و`integration_test/simple_test.dart`. `generate`.
- [x] **0.5 هيكل Flutter:** `flutter pub add flutter_localizations --sdk=flutter`. `main.dart` (`RustLib.init()`)، `app.dart` (عربي RTL، `GlobalMaterialLocalizations.delegates`، ثيمان فاتح/داكن بـ `colorSchemeSeed: Color(0xFF0F4C5C)`)، و`features/home/ui/home_page.dart` يعرض "النواة متصلة — الإصدار x".
  *قبول:* التطبيق يعمل على Windows ويعرض `0.1.0`.
- [x] **0.6 الجذر:** `.gitignore` = `**/target/`؛ `.vscode/settings.json` بـ `rust-analyzer.linkedProjects` للمشروعين. commit.
  **⏸ توقف.**

---

## المرحلة 1 — النواة التشفيرية + القاعدة + الجلسة
- [x] **1.1 `crypto.rs` (CryptoCore).** أضف deps المرحلة 1.
  `random_bytes<const N: usize>() -> [u8; N]` · `sha256(&[u8]) -> [u8; 32]` · `sha256_hex(&[u8]) -> String` ·
  `derive_key(password: &str, salt: &[u8;16], iterations: u32) -> Zeroizing<[u8;32]>` (PBKDF2-HMAC-SHA256) ·
  `gcm_encrypt(key: &[u8;32], aad: &[u8], plaintext: &[u8]) -> Result<([u8;12], Vec<u8>)>` (يولّد nonce) ·
  `gcm_decrypt(key, nonce, aad, ct_and_tag) -> Result<Vec<u8>>` (فشل ← `Integrity`).
  ثوابت: `PBKDF2_ITERATIONS = 100_000`، `MIN_ITER = 10_000`، `MAX_ITER = 10_000_000`.
  *اختبارات (NFR-01/02):*
  - متجه GCM: K=0³², IV=0¹², P=0¹⁶ ← C=`cea7403d4d606b6e074ec5d3baf39d18`، T=`d0d1c8a799996bf0265b98b5d48ab919`.
  - متجه PBKDF2-HMAC-SHA256: P=`"password"`, S=`"salt"`, c=1, 32 بايت ← `120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b`.
  - 10,000 تشفير بنفس المفتاح ← لا تكرار في nonce.
  - تعديل بايت واحد في ct أو aad ← `Integrity`.
- [x] **1.2 `keys.rs` (KeyIdentity).**
  - `generate(bits: u32) -> Result<RsaPrivateKey>` (يقبل 2048/3072/4096 فقط).
  - `private_to_encrypted_pem(&RsaPrivateKey, password) -> Result<String>`: PKCS#8 مشفّر عبر `pkcs8::pkcs5::pbes2::Parameters::pbkdf2_sha256_aes256cbc(100_000, &salt16, &iv16)` ثم `PrivateKeyInfo::encrypt_with_params` ثم PEM (`ENCRYPTED PRIVATE KEY`).
  - `unlock(enc_pem, password) -> Result<RsaPrivateKey>` (`DecodePrivateKey::from_pkcs8_encrypted_pem`؛ فشل ← `WrongPassword`).
  - `public_pem(&RsaPublicKey) -> String` (SPKI) · `parse_public_pem(&str) -> Result<RsaPublicKey>` (يرفض < 2048 ← `InvalidKey`).
  - `fingerprint(&RsaPublicKey) -> [u8;32]` · `fingerprint_display([u8;32]) -> String` (`ABCD 1234 …` 16 مجموعة).
  - `change_password(enc_pem, old, new) -> Result<String>` (FR-05).
  - `oaep_wrap(pub, key32) -> Vec<u8>` · `oaep_unwrap(priv, wrapped) -> Result<Zeroizing<[u8;32]>>` (SHA-256).
  - `pss_sign(priv, msg) -> Vec<u8>` · `pss_verify(pub, msg, sig) -> Result<()>` (فشل ← `BadSignature`).
  *اختبارات (بمفاتيح 2048 فقط للسرعة):* PEM مشفّر لا يحوي `BEGIN PRIVATE KEY`؛ unlock بكلمة صحيحة/خاطئة؛ تغيير كلمة المرور؛ wrap/unwrap؛ sign/verify وتعديل الرسالة يفشل؛ ثبات البصمة؛ رفض نص عشوائي.
- [x] **1.3 `store.rs` (SQLite — Table 3-24 حرفيًا).** `open(db_path) -> Result<()>` يحفظ اتصالًا عامًا (`OnceLock<Mutex<Connection>>`)، يفعّل `PRAGMA foreign_keys = ON`، وينشئ الجداول الستة:
  - `key_pair(key_id PK, owner_name, key_bits CHECK IN (2048,3072,4096), public_key_pem, private_key_pem_enc, fingerprint UNIQUE, is_primary, created_at)`
  - `contact(contact_id PK, display_name, public_key_pem, key_bits, fingerprint UNIQUE, verified DEFAULT 0, verified_at, imported_at)`
  - `conversation(conversation_id PK, contact_id FK→contact ON DELETE CASCADE, created_at, last_message_at)`
  - `chat_message(message_id TEXT PK, conversation_id FK ON DELETE CASCADE, direction CHECK IN ('sent','received'), sent_at, body_ciphertext BLOB, body_nonce BLOB, verification_status CHECK IN ('verified','unverified'))`
  - `audit_log(event_id PK, occurred_at, operation_type, status, file_sha256)`
  - `setting(name PK, value)`
  الأوقات ISO 8601 عبر `chrono::Utc::now().to_rfc3339()`. دوال CRUD لكل جدول + `audit(op, status, file_sha256: Option<&str>)` + `audit_query(op: Option, from: Option, to: Option)`.
  *اختبارات* على قاعدة مؤقتة: إنشاء، UNIQUE على البصمة، الحذف المتسلسل (حذف contact يحذف محادثاته ورسائله).
- [x] **1.4 الجسر `api/system.rs` + `api/session.rs`:** `init_store(db_path)`؛ `#[frb(opaque)] pub struct UnlockedKey { key_id, private: RsaPrivateKey, public: RsaPublicKey }`؛ `has_identity() -> bool` (sync)؛ `unlock_primary(password) -> Result<UnlockedKey>` (يسجل `UNLOCK`). generate.
- [x] **1.5 الجلسة في Flutter:** `flutter pub add path_provider`. `main.dart` يستدعي `initStore('<ApplicationSupport>/alharis.db')`.
  `core/session/app_session.dart`: يحمل `UnlockedKey?`، `lock()` يستدعي `dispose()` ويمسح المرجع؛ مؤقت خمول (افتراضي 5 دقائق من `setting.lock_timeout`) يعيد التصفير مع كل لمس (`Listener` في `app.dart`) — FR-32.
  `features/unlock/ui/unlock_page.dart`: إن وُجدت هوية ← حقل كلمة المرور؛ وإلا ← انتقال لإنشاء المفتاح (المرحلة 2).
  الهيكل العام: `NavigationBar` بخمسة أقسام: الرئيسية، المفاتيح، الرسائل، الإخفاء، الحاويات؛ والمحادثة والسجل والإعدادات من الرئيسية وأيقونات الشريط العلوي.
  *قبول:* القفل التلقائي يعيد لشاشة الفتح؛ كلمة خاطئة تُظهر رسالة عربية.
  **⏸ توقف.**

---

## المرحلة 2 — المفاتيح وجهات الاتصال (UC-01, UC-02)
- [x] **2.1 الجسر `api/keys.rs`:** `create_identity(owner_name, bits, password) -> KeyInfo` (أول مفتاح يصبح primary؛ يسجل `KEY_GENERATE`)، `list_my_keys() -> Vec<KeyInfo>`، `set_primary(key_id)`، `delete_key(key_id)`، `change_key_password(key_id, old, new)`، `export_public_pem(key_id) -> String`.
  `api/contacts.rs`: `inspect_public_key(pem) -> KeyPreview{bits, fingerprint_display}` (sync)، `import_contact(name, pem) -> ContactInfo` (بصمة مكررة ← خطأ "المفتاح موجود باسم X" — UC-02 4b)، `list_contacts()`، `mark_verified(contact_id)`، `delete_contact(contact_id)`.
  DTOs: `KeyInfo{key_id, owner_name, bits, fingerprint, is_primary, created_at}`، `ContactInfo{contact_id, display_name, bits, fingerprint, verified, imported_at}`.
- [x] **2.2 Flutter `features/keys/` (Fig. 3-8)** بثلاثة تبويبات:
  **إنشاء مفتاح:** اسم المالك، الطول (2048 افتراضي/3072/4096)، كلمة مرور + تأكيد (≥ 8) — إلزامية؛ مؤشر تحميل.
  **مفاتيحي:** بطاقة لكل مفتاح (الطول، البصمة، primary)، أوامر: نسخ المفتاح العام، نسخ البصمة، تصدير كملف `.pem` (`share_plus`)، تغيير كلمة المرور، حذف بتأكيد.
  **استيراد:** لصق PEM أو اختيار ملف + اسم ← معاينة البصمة ← حفظ. قائمة جهات الاتصال مع شارة "موثَّق/غير موثَّق" وزر "طابقت البصمة" (`mark_verified`).
  `flutter pub add file_picker share_plus`.
  *قبول:* إنشاء مفتاح على Windows، تصديره، استيراده على جهاز آخر وظهور نفس البصمة.
  **⏸ توقف.**

---

## المرحلة 3 — الرسائل المشفّرة الموقّعة `ALHARIS1.` (UC-03, UC-04)
- [x] **3.1 `envelope.rs`.** الصيغة الثنائية:
  | الحقل | الحجم |
  |---|---|
  | version | u8 = 1 |
  | sender_fp | 32 |
  | n_recipients | u8 (1..=10) |
  | لكل مستلم: recipient_fp · wrapped_len (u16) · wrapped (OAEP) | 32 + 2 + N |
  | nonce | 12 |
  | ct_len | u32 |
  | ciphertext‖tag | ct_len |
  | sig_len | u16 |
  | signature (PSS) | sig_len |

  - AAD لـ GCM = البايتات من `version` حتى نهاية كتلة المستلمين.
  - التوقيع يغطي كل البايتات من `version` حتى نهاية `ciphertext‖tag`.
  - النص النهائي = `"ALHARIS1." + base64::STANDARD(binary)`.
  - `seal(plaintext: &str, sender: &RsaPrivateKey, recipients: &[RsaPublicKey]) -> Result<String>` (FR-07..10, FR-12).
  - `peek_sender(armored) -> Result<[u8;32]>`.
  - `open(armored, sender_pub: &RsaPublicKey, me: &RsaPrivateKey) -> Result<String>` بالترتيب الإلزامي: صيغة ← توقيع ← البحث عن بصمتي ← unwrap ← GCM (FR-11). كل فشل بخطئه المحدد.
  *اختبارات:* مستلم واحد ومتعدد (كل مستلم يفتح)، نص عربي + emoji، توقيع مزوّر، بايت معدّل في كل جزء ← رفض 100% (NFR-03)، ليست موجهة لي، بادئة مفقودة.
- [x] **3.2 الجسر `api/messaging.rs`:** `encrypt_message(key: &UnlockedKey, text, recipient_contact_ids: Vec<i64>) -> String`؛ `decrypt_message(key: &UnlockedKey, armored) -> DecryptedMessage{text, sender_name, sender_fingerprint, sender_verified}` (يبحث عن المرسل بـ `peek_sender` في جهات الاتصال؛ غير موجود ← `UnknownSender`). يسجل `MSG_ENCRYPT/MSG_DECRYPT`.
- [x] **3.3 Flutter `features/messaging/` (Fig. 3-9, 3-10):** تبويب **تشفير** (3 خطوات: النص ← اختيار مستلم/مستلمين مع البصمة ← تشفير) والنتيجة مع نسخ/مشاركة. تبويب **فك** (لصق ← فك) يعرض النص + اسم المرسل + شارة التحقق، أو سبب الرفض.
  *قبول:* Windows ← واتساب ← Android والعكس (NFR-09)؛ تعديل حرف واحد يُرفض بسبب واضح.
  **⏸ توقف.**

---

## المرحلة 4 — الحاويات المشفّرة `*.alh` (UC-07, UC-08)
- [x] **4.1 `sealed.rs` (مشترك مع الإخفاء).**
  | الحقل | الحجم |
  |---|---|
  | magic | 4 (`b"ALHC"` حاوية، `b"ALH1"` إخفاء) |
  | version | u8 = 1 |
  | mode | u8: 1 = كلمة مرور، 2 = مستلم |
  | mode 1: iterations (u32 = 100000) · salt | 4 + 16 |
  | mode 2: recipient_fp · wrapped_len (u16) · wrapped | 32 + 2 + N |
  | nonce | 12 |
  | ciphertext‖tag | الباقي |

  AAD = كل البايتات قبل `ciphertext`.
  `enum Protection { Password(String), Recipient(RsaPublicKey) }` · `enum Unlock<'a> { Password(String), Key(&'a RsaPrivateKey) }`.
  `seal(magic, plaintext, &Protection) -> Result<Vec<u8>>` · `open(magic, blob, &Unlock) -> Result<Vec<u8>>` (iterations خارج [MIN,MAX] ← `InvalidFormat`؛ بصمة لا تطابق ← `NotForYou`).
  *اختبارات* للوضعين، وكلمة خاطئة، والتعديل.
- [x] **4.2 `container.rs`.** أضف tar, flate2.
  - `pack(sources: &[PathBuf]) -> Result<Vec<u8>>`: tar.gz في الذاكرة؛ المجلد بشجرته كاملة باسمه (`append_dir_all`)، والملف باسمه (FR-21).
  - `create(sources, &Protection) -> Result<Vec<u8>>` = `sealed::seal(b"ALHC", pack(...))`.
  - `open_and_extract(blob, &Unlock, target_dir) -> Result<Vec<String>>`:
    ① فك GCM كاملًا أولًا — لا كتابة قبل نجاحه (FR-23).
    ② **مرور تحقق** على كل المدخلات: ارفض المسار المطلق، و`Prefix`/`RootDir`، وأي `..`، والروابط الرمزية والصلبة ← `UnsafePath` دون كتابة أي ملف (FR-24).
    ③ فك إلى `target/.alharis_tmp_<hex>` ثم نقل العناصر العليا إلى `target` (اسم موجود ← خطأ)، وحذف المجلد المؤقت في كل الحالات (NFR-10).
  *اختبارات:* مجلد متداخل round-trip بمطابقة SHA-256 لكل ملف (NFR-07)؛ أرشيف مصنوع يدويًا يحوي `../evil.txt` ومسارًا مطلقًا ← رفض ولا ملف مكتوب؛ حاوية معدّلة ← رفض.
- [x] **4.3 الجسر `api/containers.rs`:** `create_container_password(paths, password, out_path)`، `create_container_recipient(paths, contact_id, out_path)`، `open_container_password(path, password, target_dir)`، `open_container_key(key: &UnlockedKey, path, target_dir)`. الكتابة إلى `out_path.tmp` ثم rename. يسجل `CONTAINER_CREATE/OPEN` مع SHA-256 للحاوية.
- [x] **4.4 Flutter `features/containers/` (Fig. 3-13, 3-14):**
  **إنشاء:** ① ملف أو مجلد (على Android: ملفات متعددة، لأن الوصول للمجلدات مقيّد) ② كلمة مرور أو مفتاح مستلم ③ حفظ `name.alh` في `<Documents>/AlHaris` + مشاركة.
  **فتح:** اختيار `.alh` ← كلمة المرور أو مفتاحي ← الاستعادة إلى `<Documents>/AlHaris/restored`، وعرض قائمة الملفات المستعادة.
  *قبول:* مجلد بملفات متنوعة ← حاوية ← فتحها على الجهاز الآخر بمطابقة كاملة.
  **⏸ توقف.**

---

## المرحلة 5 — الإخفاء بعد التشفير (UC-05, UC-06)
**الحمولة الموحّدة:** plaintext = `kind u8 (1 نص، 2 ملف) · name_len u16 · name UTF-8 · data` ← `sealed::seal(b"ALH1", …)` ← **الإطار** = `len u32 · sealed_blob`. (FR-13: لا توجد دالة تضمين تقبل بيانات غير مختومة — التضمين يستقبل `Payload` ويختمه داخليًا.)
- [x] **5.1 `stego/mod.rs` + `stego/png.rs` (FR-14, FR-18).** أضف image. يقبل PNG 8-bit فقط (غيره ← `InvalidInput` بشرح: "الوسائط المضغوطة مثل JPEG غير مدعومة"). البتات MSB-first في LSB لقنوات R,G,B (لا يلمس alpha) بترتيب الصفوف. السعة = `w*h*3` بت. يُحفظ بنفس نوع الألوان (RGB8 أو RGBA8). `capacity_png(&[u8]) -> Result<usize>` بالبايت المتاح للحمولة.
- [x] **5.2 `stego/wav.rs` (FR-15).** أضف hound. PCM 16-bit فقط؛ LSB لكل عيّنة بالترتيب المتشابك؛ السعة = عدد العيّنات بت؛ المخرج بنفس المواصفات.
- [x] **5.3 `stego/text.rs` (FR-16).** البت 0 = `U+200B`، والبت 1 = `U+200C`، محاطة بـ `U+2063` في البداية والنهاية، وتُدرج بعد أول حرف من نص الغطاء (غطاء فارغ ← خطأ). الاستخراج يأخذ ما بين أول `U+2063` وثانيه.
- [x] **5.4 `stego/polyglot.rs` (FR-34).** المخرج = بايتات PNG الأصلية كما هي، ثم `sealed_blob`، ثم `len u32`، ثم `b"ALHP"`. الصورة تبقى قابلة للعرض.
- [x] **5.5 `stego/detect.rs` (FR-19).** `detect(bytes) -> Carrier` بالترتيب: توقيع PNG وآخر 4 بايت `ALHP` ← Polyglot؛ PNG ← LSB؛ `RIFF....WAVE` ← WAV؛ نص UTF-8 فيه `U+2063` ← Text؛ غير ذلك ← `InvalidInput`.
  `embed(carrier_bytes, kind, payload, &Protection) -> Result<Vec<u8>>` و`extract(bytes, &Unlock) -> Result<Payload>` (تفشل GCM ← "قد تكون القناة أعادت ضغط الملف" — UC-06 4a).
  *اختبارات لكل وسيط:* round-trip بمطابقة SHA-256 (BER = 0)، تجاوز السعة ← `CapacityExceeded`، كلمة خاطئة، وسيط نظيف ← لا بيانات.
- [x] **5.6 `stego/metrics.rs` (FR-20).** `mse`, `psnr` (للصور 255، وللصوت 16-bit 65535)، `ssim` (للصور على الإضاءة Y بنوافذ 8×8، وثوابت C1/C2 القياسية)، `ber(original_frame, extracted_frame)`. تُحسب بعد التضمين وتُرجع `Metrics{mse, psnr, ssim: Option, ber}` حسب الوسيط (Table 2-2: لا MSE/PSNR/SSIM للنص وPolyglot).
  *اختبار:* صورة 256×256 بحمولة 50% سعة ← PSNR > 40 وSSIM ≥ 0.98 (NFR-06).
- [x] **5.7 الجسر `api/stego.rs`:** `capacity(carrier_path) -> usize`، `hide(carrier_path, payload_text|payload_file_path, protection, out_path) -> Metrics`، `hide_in_text(cover, secret, protection) -> String`، `extract(path_or_text, unlock) -> ExtractedPayload{kind, name, text?, saved_path?}`. يسجل `STEGO_EMBED/EXTRACT`.
- [x] **5.8 Flutter `features/stego/` (Fig. 3-11, 3-12):**
  **إخفاء جديد:** ① ماذا تُخفي (نص/ملف) ② نوع الوسيط (صورة PNG / صوت WAV / نص / Polyglot) + الملف مع عرض السعة ③ الحماية (كلمة مرور / مفتاح مستلم) ← تنفيذ ← عرض المقاييس + حفظ/مشاركة.
  **استخراج:** اختيار ملف أو لصق نص ← كلمة مرور أو مفتاحي ← عرض/حفظ.
  تنبيه ثابت: "أرسل الملف كمستند لا كصورة/مقطع — الضغط يمحو البيانات"، و"بعض التطبيقات تحذف المحارف الخفية".
  *قبول:* كل وسيط ينجح بعد إرساله كمستند بين المنصتين.
  **⏸ توقف.**

---

## المرحلة 6 — المحادثة المباشرة عبر أي شبكة (UC-09)
**قرار تصميم (يُوثَّق في الفصل 4):** النقل عبر مكتبة **iroh 1.x** (QUIC):
- كل جهاز له **عنوان اتصال** = `EndpointId` (مفتاح عام 32 بايت)، لا IP.
- iroh يحاول الاتصال المباشر أولًا (نفس الشبكة أو اختراق NAT بـ UDP hole punching).
- إذا فشل يمرّر الحزم المشفّرة عبر مُرحّل (relay) عام من n0 لا يستطيع قراءتها.
- بروتوكولنا (hello/ack/msg بتشفير AES-GCM وتوقيع RSA-PSS) يعمل **فوق** iroh. الأمان لا يعتمد على iroh.

- [x] **6.1 `chat.rs` (البروتوكول — بلا شبكة).** أضف serde وserde_json.
  - **hello** (من المبادر): `sender_fp 32 · wrapped_len u16 · wrapped(K لمفتاح المستجيب) · sig_len u16 · sig_PSS(sender_fp‖wrapped)`.
  - **ack** (من المستجيب): `sig_PSS(SHA-256(wrapped))` ← المبادر يتحقق من هوية المستجيب.
  - **msg**: `nonce 12 · ct_len u32 · ct‖tag · sig_len u16 · sig_PSS(nonce‖ct‖tag)`، وplaintext = JSON `{"id": 32hex عشوائي, "ts": unix_ms, "body": "..."}`.
  - `pub struct ChatSession { key: Zeroizing<[u8;32]>, me: RsaPrivateKey, peer: RsaPublicKey, seen: HashSet<String> }`.
  - `initiate(me, peer) -> (ChatSession, hello)` · `hello_sender(hello) -> [u8;32]` · `accept(me, peer, hello) -> (ChatSession, ack)` · `confirm(&session, ack) -> Result<()>` · `encrypt(&mut, body) -> (frame, id, ts)` · `decrypt(&mut, frame) -> Result<ChatMsg>`.
  - الرفض (FR-27): توقيع خاطئ، أو GCM فاشل، أو `id` مكرر، أو `|now − ts| > 5 دقائق` ← "إعادة إرسال مرفوضة".
  *اختبارات:* مصافحة كاملة، تبادل في الاتجاهين، إعادة نفس الإطار ← رفض، ts قديم ← رفض، توقيع طرف ثالث ← رفض.
- [x] **6.2 تخزين السجل المشفّر (FR-29) — حسم البند المؤجل في Table 3-25:**
  - مفتاح تخزين عشوائي 32 بايت يُغلَّف بـ OAEP بمفتاحي العام ويُحفظ في `setting.chat_storage_key` (base64)، ويُفك بـ `UnlockedKey`.
  - كل رسالة تُحفظ في `body_ciphertext/body_nonce` بـ AES-GCM.
  - **تعديل على Table 3-24 (يُوثَّق في الفصل 4):** أضف عمود `contact.endpoint_id TEXT` اختياري (عنوان اتصال جهة الاتصال).
  - دوال: `save_message`، `load_conversation`، `delete_conversation`، `set_contact_endpoint`.
- [x] **6.3 `net.rs` (النقل عبر iroh).** أضف iroh وtokio. اتبع أمثلة iroh 1.x الرسمية (`examples/echo.rs`) للـ API الدقيق.
  - **Runtime:** `OnceLock<tokio::runtime::Runtime>` خاص بالوحدة (multi-thread). كل المهام الشبكية تُنفَّذ عليه.
  - **هوية النقل:** `SecretKey` الخاص بـ iroh (32 بايت) يُولَّد مرة واحدة، ويُغلَّف بـ OAEP بمفتاحي العام في `setting.transport_key`، فيبقى `EndpointId` ثابتًا بين التشغيلات.
  - `start(me: &RsaPrivateKey) -> Result<String>`: ينشئ `Endpoint` بالإعداد الافتراضي لـ n0 (اكتشاف + مُرحّلات)، وبـ ALPN = `b"alharis/chat/1"`، ويُرجع `EndpointId` نصيًا. يبدأ حلقة `accept`.
  - **الإطارات على الـ bi-stream:** `len u32 · bytes` (hello، ثم ack، ثم msg…). حد أقصى للإطار 1 MB.
  - `connect(endpoint_id) -> Result<Conn>`؛ مهلة 20 ثانية ← "تعذّر الوصول للطرف".
  - **الأحداث** عبر قناة `tokio::sync::mpsc`: `Incoming{conn_id, hello}`, `Frame{conn_id, bytes}`, `PathChanged{conn_id, direct: bool}`, `Closed{conn_id}`, `Error{conn_id, msg}`.
  - `stop()` يغلق الـ endpoint.
  *اختبار تكامل:* endpointان في نفس العملية يتبادلان 100 إطار ويُغلقان بنظافة. (اختبار NAT الحقيقي يدوي في 6.5.)
- [x] **6.4 الجسر `api/chat.rs`:**
  - `chat_start(key: &UnlockedKey) -> String` (عنواني)، و`chat_events(sink: StreamSink<ChatEvent>)` يمرّر الأحداث لـ Dart.
  - `chat_connect(key, contact_id) -> conn_id` يتصل بـ `contact.endpoint_id`، ويرسل hello، وينتظر ack ويتحقق منه.
  - عند `Incoming`: يحدد المرسل بـ `hello_sender`. إن لم يكن جهة اتصال ← رفض وإغلاق و`CHAT_REJECT`. وإلا `accept` وإرسال ack.
  - `chat_send(conn_id, body)` يشفّر ويحفظ ويرسل.
  - الإطارات الواردة تُفك وتُحفظ، وتصل لـ Dart كـ `ChatEvent::Message{conn_id, contact_id, id, ts, body, verification_status, direct}`. تكون `verified` فقط إن كانت جهة الاتصال `verified = 1` (FR-28).
  - `chat_close(conn_id)`، `list_conversations`، `load_messages`، `delete_conversation`، `set_contact_endpoint(contact_id, endpoint_id)`.
  - يسجل `CHAT_SESSION/CHAT_REJECT`.
- [x] **6.5 Flutter `features/chat/` (Fig. 3-15):**
  - **"عنوان اتصالي":** يظهر في صفحة المفاتيح بجانب البصمة (نسخ/مشاركة). وتحرير جهة الاتصال يسمح بلصق عنوانها.
  - الشاشات: قائمة المحادثات مع بحث وفلتر "الموثّقون"؛ المحادثة بشريط "الجلسة مشفّرة AES-256-GCM · RSA-PSS"، وشارة المسار **"مباشر"** أو **"عبر مُرحّل"**، وشارة تحقق لكل رسالة؛ ومعلومات جهة الاتصال مع البصمة.
  - الطرف غير متصل أو المهلة انتهت ← رسالة واقتراح إرسال ظرف `ALHARIS1.` عبر قناة خارجية (UC-09 2a).
  - قفل الجلسة ← `chat_close` لكل اتصال.
  *قبول:*
  - جهازان على نفس الـ Wi-Fi يتحادثان.
  - **جهازان على شبكتين مختلفتين** (مثل كمبيوتر على Wi-Fi المنزل وجوال على بيانات الجوال) يتحادثان، وتظهر شارة المسار.
  - الرسائل تبقى بعد إعادة الفتح ويمكن حذف المحادثة.
  **⏸ توقف.**

---

## المرحلة 7 — السجل والإعدادات والرئيسية وQR
- [x] **7.1 `features/audit/` (UC-10, FR-31):** قائمة زمنية مع فلتر بالنوع والتاريخ، ورسالة "لا توجد عمليات" عند الفراغ، وتصدير CSV (`occurred_at, operation_type, status, file_sha256`) عبر المشاركة.
- [x] **7.2 `features/settings/` (FR-32, FR-33):** مدة القفل (1/5/15/30 دقيقة)، قفل الآن، اللغة (عربي/إنجليزي — اكتفِ بالعربية في الـ MVP واترك المفتاح جاهزًا)، والثيم.
- [x] **7.3 الرئيسية (Fig. 3-7):** الاسم والشعار وشارة "محلي ومعزول"، بطاقة الخوارزميات (AES-256-GCM, RSA-OAEP, RSA-PSS, LSB)، عدّادا المفاتيح والعمليات، روابط سريعة، وآخر 5 عمليات من السجل.
- [x] **7.4 QR للمفتاح العام (FR-06):** `flutter pub add qr_flutter mobile_scanner`. زر "عرض QR" يعرض `"ALHPUB1:" + endpoint_id + "\n" + public_pem` (عنوان الاتصال + المفتاح العام معًا)؛ وعلى Android "مسح QR" يفتح الاستيراد بالمفتاح ممسوحًا (أضف إذن CAMERA). على Windows يُخفى زر المسح.
  *قبول:* استيراد مفتاح Windows إلى الجوال بمسح الشاشة.
  **⏸ توقف.**

---

## المرحلة 8 — اختياري (فقط بموافقة المستخدم)
- [x] **8.1 AVI غير مضغوط (FR-17 — Should):** تحليل RIFF `AVI ` يدويًا، والتضمين في LSB بايتات إطارات `00db` غير المضغوطة فقط. يُرفض أي AVI مضغوط بشرح.
- [x] **8.2 حذف الأصل بعد إنشاء الحاوية (FR-25 — Could):** خيار بعد التحقق من فتح الحاوية بنجاح، مع تنبيه حدود الحذف الآمن على SSD/flash.

---

## المرحلة 9 — الاختبار مقابل NFR والتسليم
- [x] **9.1 `haris_core/tests/nfr.rs`:** متجهات NFR-01؛ لا تكرار IV (NFR-02)؛ تعديل كل بايت في ظرف وحاوية صغيرين ← رفض 100% (NFR-03)؛ قياس زمن PBKDF2 (100k) وطباعته (NFR-05: 0.2–0.8 ث في `--release`)؛ قياس سرعة AES-GCM على 100 MB (> 50 MB/s)؛ BER = 0 (NFR-07).
- [x] **9.2 مصفوفة التوافق (NFR-09):** ملف `docs/test_matrix.md` لكل صيغة (ظرف، حاوية، PNG، WAV، نص، Polyglot) في الاتجاهين Windows↔Android، يملؤه المستخدم أثناء التجربة.
- [x] **9.3** `cargo test` + `cargo clippy` + `flutter analyze` + `flutter test` نظيفة؛ و`flutter build apk --release` و`flutter build windows --release` ناجحان.
- [x] **9.4 `README.md` بالعربية:** التشغيل، والمعمارية، والصيغ الثنائية (انسخها من هذه الخطة)، وقرارات الفصل 4 المتخذة (النقل عبر iroh، ومفتاح تخزين المحادثة، وعمود `endpoint_id`)، والقيود المعروفة:
  - مكتبة `rsa` عليها تنبيه RUSTSEC-2023-0071 (هجوم توقيت Marvin)، ويخففه أن فك التشفير محلي فقط.
  - المحادثة تتطلب أن يكون الطرفان متصلين في نفس الوقت. عند فشل الاتصال المباشر تمر الحزم المشفّرة عبر مُرحّل n0 العام (لا يقرؤها)، ويمكن مستقبلًا تشغيل مُرحّل خاص (`iroh-relay`).
  - JPEG وMP3 غير مدعومين في الإخفاء.
  - المحارف الخفية قد تُحذف في بعض التطبيقات.
  - لا يوجد استرجاع لكلمة المرور المنسية.
  **⏸ النهاية — ملخص للمستخدم.**


---

## المرحلة 10 — سد الفجوات مع التوثيق v12 (من مراجعة الكود بتاريخ 2026-11-01)
> كل مهمة هنا فجوة مؤكدة بين الكود والتوثيق. نفّذها بنفس القواعد: مهمة واحدة ← تحقق ← `[x]` ← commit مستقل.
> لا تغيّر أي صيغة ثنائية قائمة إلا كما هو مذكور، وحافظ على قراءة الملفات القديمة (NFR-11).

- [x] **10.1 قفل الجلسة عند الإغلاق والخلفية (FR-32: "erase keys … on locking or closing").**
  في `app.dart` أضف `AppLifecycleListener`:
  - `onExitRequested` ← `AppSession.instance.lock()` ثم `AppExitResponse.exit`، وهذا مهم على Windows.
  - `onDetach` ← `lock()`.
  - `onHide`/`onPause` ← سجّل وقت الخروج؛ وعند `onResume` إن تجاوزت المدة `lockMinutes` ← `lock()`، لأن المؤقت قد لا يعمل في الخلفية على Android.
  - `lock()` يغلق اتصالات المحادثة كذلك (`chat_stop`).
  *قبول:* إغلاق نافذة Windows ثم فتحها يطلب كلمة المرور. ترك الجوال في الخلفية أطول من مدة القفل ثم العودة يعرض شاشة الفتح.

- [x] **10.2 استيراد مفتاح مكرر مع تأكيد (UC-02 4b: "alerts the user and requests confirmation").**
  - **النواة:** أضف `store::contact_rename(contact_id, name)`.
  - **الجسر:** `import_contact(name, pem, rename_existing: bool) -> ImportResult { contact: Option<ContactInfo>, duplicate_of: Option<ContactInfo> }`.
    - بصمة مكررة و`rename_existing = false` ← `duplicate_of` بلا أي تعديل.
    - بصمة مكررة و`rename_existing = true` ← يغيّر اسم جهة الاتصال الموجودة ويُرجعها.
  - **الواجهة:** نافذة "هذا المفتاح موجود باسم X. هل تريد تغيير اسمه إلى Y؟" (تأكيد/إلغاء).
  - يسجل `KEY_IMPORT`.
  *اختبار* للحالتين في `store`.

- [x] **10.3 اختيار المفتاح الخاص في الرسائل والفتح بمفتاح غير الأساسي (Fig. 3-9, 3-10, UC-03 خطوة 2).**
  حاليًا تعمل كل العمليات بالمفتاح الأساسي فقط، فالظرف الموجّه لمفتاح آخر من مفاتيحي يُرفض بـ "ليست موجهة لك".
  - **الجسر `api/session.rs`:** `unlock_key(key_id, password) -> UnlockedKey` (يسجل `UNLOCK`).
  - **الجسر `api/messaging.rs`:** `my_recipient_keys(armored) -> Vec<i64>` (sync): أرقام مفاتيحي التي تظهر بصماتها في قائمة مستلمي الظرف، وتعتمد على تحليل الصيغة فقط. أضف في `envelope.rs` الدالة `peek_recipients(armored) -> Vec<[u8;32]>`.
  - **واجهة التشفير:** قائمة "مفتاح التوقيع" بمفاتيحي، والافتراضي المفتوح في الجلسة. إن اختير غيره ← نافذة كلمة مروره ← `unlock_key` ← تشفير ← `dispose()` فورًا.
  - **واجهة الفك:**
    - إن لم يكن مفتاح الجلسة ضمن `my_recipient_keys` وكان أحد مفاتيحي الأخرى ضمنها ← نافذة "هذه الرسالة موجهة لمفتاحك «اسم المالك»، أدخل كلمة مروره" ← فك ← `dispose()`.
    - إن لم يكن أي من مفاتيحي ضمنها ← "الرسالة ليست موجهة لك" دون طلب كلمة مرور.
  - **الحاويات والإخفاء بوضع المستلم:**
    - أضف `sealed::peek_recipient(blob) -> Option<[u8;32]>`.
    - أضف في الجسر `my_key_for_container(path) -> Option<i64>` و`my_key_for_stego(path_or_text) -> Option<i64>`، والأخيرة تستخرج الإطار ثم تقرأ البصمة دون فك.
    - طبّق نفس منطق نافذة كلمة المرور قبل الفتح.
  *قبول:* مستخدم بمفتاحين يستقبل ظرفًا وحاوية موجهين لمفتاحه غير الأساسي ويفتحهما بإدخال كلمة مرور ذلك المفتاح.

- [x] **10.4 اختيار مجلد الاستعادة (UC-08 خطوة 1: "selects the container and the restoration folder").**
  - **Windows:** خطوة في واجهة الفتح "مجلد الاستعادة" بزر `pickDirectory()`، والافتراضي `Documents/AlHaris/restored`.
  - **Android:** يبقى المجلد الافتراضي داخل التطبيق، لأن الكتابة المباشرة في مجلدات المستخدم مقيّدة. اعرض المسار بوضوح مع زر "مشاركة الملفات المستعادة".
  *قبول:* الاستعادة على Windows إلى مجلد يختاره المستخدم، مع بقاء رفض التعارض والمسارات غير الآمنة كما هو.

- [x] **10.5 إخفاء مجلد وخيار الضغط (2.1.3.2: "text or file … with the option of compressing it"، Fig. 3-11: "a file or folder, or a text").**
  - **النواة `stego/mod.rs` — تمديد متوافق للخلف:**
    - `KIND_FOLDER = 3`، وبياناته tar.gz من `container::pack`.
    - البت الأعلى في `kind` (`0x80`) = البيانات مضغوطة gzip، ويُستخدم للنص والملف فقط.
    - الحمولات القديمة (1 و2 بلا البت) تُقرأ كما هي.
  - **النواة `container.rs`:** استخرج من `open_and_extract` دالة عامة `extract_tar_gz(tar_gz, target_dir) -> Result<Vec<String>>` (validate ← temp ← نقل)، واستخدمها في الحاويات وفي استخراج مجلد مخفي، حتى يطبَّق Anti Zip-Slip نفسه (FR-24).
  - **الجسر:** `hide_payload` يستقبل `payload_folder_path: Option<String>` و`compress: bool`. والاستخراج لمجلد يحفظ في مجلد الاستعادة ويُرجع قائمة الملفات.
  - **الواجهة:**
    - في الخطوة ① "ماذا تُخفي": نص / ملف / مجلد (المجلد على Windows؛ وعلى Android ملفات متعددة تُجمَّع كمجلد).
    - مفتاح "ضغط قبل الإخفاء".
    - عرض السعة يحسب الحجم بعد الضغط.
  *اختبارات:* round-trip لمجلد متداخل بمطابقة SHA-256؛ نص مضغوط؛ قراءة حمولة قديمة بلا ضغط؛ مجلد مخفي يحوي `../` ← رفض.

- [x] **10.6 اقتراح وسيط أكبر أو Polyglot عند تجاوز السعة (UC-05 4a).**
  - **النواة `error.rs`:** رسالة `CapacityExceeded` تصبح: "السعة غير كافية: المطلوب {needed} بايت والمتاح {available} بايت. اختر وسيطًا أكبر أو استخدم وضع Polyglot."
  - **الواجهة:** عند هذا الخطأ في صورة PNG أضف زر "التحويل إلى Polyglot" يعيد العملية بنفس المدخلات.
  - حدّث اختبار `messages_are_arabic`.

- [x] **10.7 SSIM لإطارات الفيديو (Table 2-2: SSIM ينطبق على "Images and video frames").**
  - **`stego/avi.rs`:** حلّل `strf` داخل `LIST hdrl/strl` (BITMAPINFOHEADER):
    - العرض والارتفاع من `biWidth` و`biHeight`.
    - `biBitCount == 24`، و`biCompression == 0` (BI_RGB).
    - صفوف BGR من الأسفل للأعلى، كل صف مبطّن إلى مضاعف 4.
  - **`metrics::video_metrics`:**
    - SSIM لكل إطار بتحويله إلى `DynamicImage` واستخدام `ssim` الموجودة، ويُعاد المتوسط.
    - إن لم تكن الصيغة 24-bit BI_RGB ← `ssim: None`، وتبقى MSE وPSNR كما هي.
  - **الاختبار:** حدّث `test_video::sample` ليكتب `strf` صحيحًا، وتحقق أن SSIM ≥ 0.98 وأنه `None` لصيغة 8-bit.
  - **الواجهة:** تعرض SSIM للفيديو إن وُجد.

- [x] **10.8 التحقق من جهة الاتصال قبل بدء المحادثة (FR-26: "with a verified contact"، UC-09 خطوة 1).**
  - **عند بدء محادثة مع جهة اتصال `verified = 0`:** نافذة تعرض بصمتها، مع:
    - "طابقت البصمة" ← `mark_verified` ثم الاتصال.
    - "متابعة دون تحقق" ← اتصال، ويظهر شريط تحذير ثابت أعلى المحادثة، وتبقى رسائلها "غير موثّقة" (FR-28).
  - **الجلسات الواردة من جهة غير موثّقة:** تُقبل مع نفس شريط التحذير.
  *قبول:* لا تبدأ محادثة مع جهة غير موثّقة دون أن يرى المستخدم بصمتها ويختار صراحة.

- [x] **10.9 الإغلاق.**
  - شغّل كامل الاختبارات (`cargo test`، `clippy`، `flutter analyze`، `flutter test`) وجولة الواجهة على Windows وS24 Ultra.
  - حدّث `README.md`: المتطلبات المغطاة، وقسم "قرارات الفصل 4"، والقيود.
  - أضف إلى `docs/test_matrix.md` صفوفًا لـ: مجلد مخفي، نص مضغوط، مفتاح غير أساسي، استعادة إلى مجلد مختار.
  **⏸ توقف — ملخص للمستخدم.**

- [ ] **10.10 (اختياري — Could، بموافقة المستخدم فقط) واجهة ثنائية اللغة (FR-33).**
  - `flutter gen-l10n` بملفي `app_ar.arb` و`app_en.arb`، ونقل كل نصوص الواجهة إليهما.
  - رسائل `HarisError` تبقى عربية في النواة. تُترجم في Dart حسب نوع الخطأ، أو تُضاف رموز أخطاء ثابتة.
  - اللغة من `setting.ui_language`، والاتجاه RTL/LTR تلقائي.

---

## المرحلة 11 — حاويات حتى 5 جيجا بالتدفق (طلب المستخدم بتاريخ 2026-11-02)
> الحد القديم 200 MB كان لأن الحاوية تُبنى كاملة في الذاكرة. الإخفاء يبقى 200 MB وصيغته كما هي.

**صيغة الحاوية 2:**
| الحقل | الحجم |
|---|---|
| magic | 4 (`ALHC`) |
| version | u8 = 2 |
| mode | u8: 1 = كلمة مرور، 2 = مستلم |
| mode 1: iterations (u32) · salt | 4 + 16 |
| mode 2: recipient_fp · wrapped_len (u16) · wrapped | 32 + 2 + N |
| nonce_prefix | 7 (عشوائي لكل حاوية) |
| chunk_size | u32 (1 MiB) |
| المقاطع | كل مقطع `ciphertext‖tag`؛ طوله `chunk_size + 16` عدا الأخير |

- طريقة STREAM: nonce لكل مقطع = `nonce_prefix · counter (u32) · last (u8: 1 للمقطع الأخير)`.
- AAD لكل مقطع = الترويسة كاملة (كل البايتات قبل أول مقطع).
- حذف مقطع أو تبديله أو قطع الملف أو الإلحاق به ← فشل GCM ← رفض.
- الفتح بمرورين: ① فك كل المقاطع والتحقق من كل المدخلات بلا أي كتابة (FR-23, FR-24) ② الفك في مجلد مؤقت ثم النقل.
- الحاويات بالصيغة 1 تبقى قابلة للفتح، ولا تُنشأ حاويات جديدة بها.

- [x] **11.1 النواة:** `sealed.rs`: `StreamSealer` و`StreamOpener`. `container.rs`: `create_file`، `open_file`، `verify_file`، `peek_recipient_file`، `file_sha256`، وحد `MAX_CONTAINER_BYTES = 5 GiB`.
  *اختبارات:* round-trip، حذف/تبديل/قطع/إلحاق مقطع، تعديل الترويسة، كلمة خاطئة، حدود المقطع، مسار غير آمن بلا كتابة، فتح حاوية بالصيغة 1، حذف `.tmp` عند الفشل، تعديل كل بايت (NFR-03).
- [x] **11.2 الجسر:** الحاويات لا تقرأ الملف كاملًا، و`container_progress()` لمؤشر التقدم.
- [ ] **11.3 Flutter:** حد 5 جيجا للحاويات و200 ميجا للإخفاء، مؤشر تقدم، نسخ ملفات Android بالتدفق، وحفظ الملفات الكبيرة على Windows بالنسخ إلى مجلد.
- [ ] **11.4 التحقق والتوثيق:** اختبار حقيقي بملف 5 GiB مع قياس الذاكرة (`tests/large_container.rs`)، وتحديث `CLAUDE.md` وREADME و`docs/test_matrix.md`.
  **⏸ توقف — ملخص للمستخدم.**
