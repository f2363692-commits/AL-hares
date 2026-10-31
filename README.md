# الحارس (Al-Haris)

نظام أمني للتراسل المشفّر وإخفاء البيانات وحماية الملفات، بلا خوادم ولا تسجيل ولا telemetry.
يعمل على **Windows 10/11 (64-bit)** و**Android 10+**، وكل العمليات التشفيرية محلية على الجهاز.

| الوحدة | ما تقدمه |
|---|---|
| المفاتيح والهوية | توليد RSA (2048/3072/4096)، حماية PKCS#8، بصمات، جهات اتصال، QR |
| الرسائل `ALHARIS1.` | نص مشفّر وموقّع يُرسل عبر أي قناة، لمستلم أو أكثر (حتى 10) |
| الإخفاء | PNG، WAV، AVI غير مضغوط، نص Zero-Width، Polyglot، مع تشفير إلزامي ومقاييس جودة |
| الحاويات `*.alh` | تشفير ملفات ومجلدات بكلمة مرور أو مفتاح مستلم، مع حماية من Zip-Slip |
| المحادثة | محادثة مباشرة بين جهازين عبر أي شبكة، وسجل محلي مشفّر |
| السجل والإعدادات | سجل عمليات بلا محتوى، تصدير CSV، قفل تلقائي، ثيم |

## التشغيل

المتطلبات: Flutter 3.41، Rust، وAndroid NDK لبناء Android.

```powershell
cargo install flutter_rust_bridge_codegen --version 2.12.0 --locked
cd E:\haress\al_haris
flutter pub get
flutter run -d windows     # Windows
flutter run                # جوال Android متصل
```

بناء الإصدارات:

```powershell
flutter build apk --release
flutter build windows --release
```

الاختبارات:

```powershell
cd E:\haress\haris_core ; cargo clippy --all-targets -- -D warnings ; cargo test
cargo test --release --test nfr -- --nocapture             # قياسات NFR
cd E:\haress\al_haris ; flutter analyze ; flutter test
flutter test integration_test/app_flow_test.dart -d windows # التطبيق كاملًا مع مكتبة Rust
```

**تنبيه:** `flutter test integration_test/... -d <جوال>` يحذف التطبيق من الجوال مع بياناته عند انتهائه، و`-d windows` يستبدل `al_haris.exe` في مجلد `Debug` بنسخة اختبار. لتشغيل البرنامج نفسه استخدم `flutter run` أو نسختي الإصدار، وأعد بعد الاختبار `flutter build windows --debug` وتثبيت APK.

اختبار المحادثة الحقيقي `integration_test/chat_e2e_test.dart` يعمل على جهازين معًا ويحتاج `--dart-define=E2E_ROLE=initiator` أو `responder`. مصفوفة التجربة اليدوية بين المنصتين في [docs/test_matrix.md](docs/test_matrix.md).

**ملاحظة بناء:** إن وُجد سكربت Gradle عام يفرض `jvmTarget = 1.8`، فملف `al_haris/android/build.gradle.kts` يعيدها إلى 17 لكل الوحدات.

## المعمارية (NFR-11)

ثلاث طبقات لا تختلط:

```
haris_core\       طبقة 1: نواة Rust، كل المنطق، لا تعرف Flutter
  crypto  keys  envelope  sealed  container  stego\  chat  net  store
al_haris\rust\src\api\   طبقة 2: الجسر، دوال قصيرة تستدعي النواة وتسجّل العملية
al_haris\lib\            طبقة 3: واجهة Flutter عربية RTL
  features\<f>\data\<f>_service.dart  ← الوصول الوحيد إلى الجسر
  features\<f>\ui\<f>_page.dart
```

المفتاح الخاص المفتوح نوع معتم في Rust ولا يعبر إلى Dart كبايتات أبدًا.

## الخوارزميات

| العنصر | القيمة |
|---|---|
| تشفير المحتوى | AES-256-GCM، nonce عشوائي 12 بايت لكل عملية، tag 128-bit، الترويسة داخل AAD |
| مفتاح الجلسة | 32 بايت عشوائي لكل عملية |
| تغليف المفتاح | RSA-OAEP مع SHA-256 |
| التوقيع | RSA-PSS مع SHA-256 (MGF1-SHA256) |
| الاشتقاق من كلمة مرور | PBKDF2-HMAC-SHA-256، 100,000 تكرار، salt 16 بايت |
| حماية المفتاح الخاص | PKCS#8 PEM مشفّر (PBES2: PBKDF2-HMAC-SHA256 100k + AES-256-CBC) |
| البصمة | SHA-256 على DER للمفتاح العام (SPKI)، 64 hex كبيرة مجمّعة كل 4 |
| العشوائية | `OsRng` من النظام فقط |

كل الخوارزميات من مكتبات RustCrypto، ولا يوجد تشفير مكتوب يدويًا. الأعداد في الصيغ الثنائية Big-Endian.

## الصيغ الثنائية

### ظرف الرسالة `ALHARIS1.`

النص النهائي = `"ALHARIS1." + base64::STANDARD(binary)`.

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
- التوقيع يغطي البايتات من `version` حتى نهاية `ciphertext‖tag`.
- ترتيب الفتح الإلزامي: صيغة ← توقيع ← البحث عن بصمتي ← unwrap ← GCM.

### الكتلة المختومة (`*.alh` والإخفاء)

| الحقل | الحجم |
|---|---|
| magic | 4 (`ALHC` حاوية، `ALH1` إخفاء) |
| version | u8 = 1 |
| mode | u8: 1 = كلمة مرور، 2 = مستلم |
| mode 1: iterations (u32 = 100000) · salt | 4 + 16 |
| mode 2: recipient_fp · wrapped_len (u16) · wrapped | 32 + 2 + N |
| nonce | 12 |
| ciphertext‖tag | الباقي |

AAD = كل البايتات قبل `ciphertext`. محتوى الحاوية: tar.gz يُفك بعد نجاح GCM ومرور تحقق كامل على المسارات.

### الإخفاء

- الحمولة: `kind u8 (1 نص، 2 ملف) · name_len u16 · name UTF-8 · data` ← الختم بـ `ALH1` ← الإطار `len u32 · sealed_blob`.
- لا توجد دالة تضمين تقبل بيانات غير مختومة (FR-13).
- **PNG:** بتات MSB-first في LSB لقنوات R,G,B (لا تُلمس alpha)، بترتيب الصفوف. RGB8 وRGBA8 فقط.
- **WAV:** LSB لكل عيّنة PCM 16-bit بالترتيب المتشابك.
- **AVI:** LSB لبايتات إطارات `00db` غير المضغوطة فقط.
- **نص:** البت 0 = `U+200B`، والبت 1 = `U+200C`، محاطة بـ `U+2063` بعد أول حرف من الغطاء.
- **Polyglot:** PNG الأصلية كما هي · `sealed_blob` · `len u32` · `ALHP`.

### المحادثة

- **hello:** `sender_fp 32 · wrapped_len u16 · wrapped · sig_len u16 · sig_PSS(sender_fp‖wrapped)`
- **ack:** `sig_PSS(SHA-256(wrapped))`
- **msg:** `nonce 12 · ct_len u32 · ct‖tag · sig_len u16 · sig_PSS(nonce‖ct‖tag)`، والنص الصريح JSON `{"id", "ts", "body"}`.
- **النقل:** ALPN = `alharis/chat/1`، الإطارات `len u32 · bytes`، بحد أقصى 1 MB.
- **الرفض:** توقيع خاطئ، أو GCM فاشل، أو `id` مكرر، أو فارق وقت أكبر من 5 دقائق.

### QR للمفتاح العام

`"ALHPUB1:" + endpoint_id + "\n" + public_pem`

## قرارات الفصل 4

1. **النقل عبر iroh 1.x (QUIC):** لكل جهاز عنوان اتصال هو `EndpointId` لا IP. يحاول iroh الاتصال المباشر أولًا (نفس الشبكة أو اختراق NAT)، وإن فشل يمرّر الحزم المشفّرة عبر مُرحّل n0 العام. بروتوكولنا يعمل فوقه، ولا يعتمد الأمان على iroh. لا تُفتح الشبكة إلا عند دخول المحادثة (NFR-04, NFR-12).
2. **مفتاح تخزين المحادثة (حسم Table 3-25):** مفتاح عشوائي 32 بايت يُغلَّف بـ OAEP بمفتاحي العام. الإعداد لكل مفتاح على حدة باسم `chat_storage_key.<fingerprint>`، وكذلك هوية النقل `transport_key.<fingerprint>`، لأن التغليف يرتبط بالمفتاح. عند تبديل المفتاح الأساسي يتغير عنوان الاتصال، وتظهر الرسائل القديمة بنص توضيحي بدل محتواها.
3. **عمود `contact.endpoint_id`:** تعديل على Table 3-24 لحفظ عنوان اتصال جهة الاتصال.
4. **أحداث المحادثة:** بنية مسطّحة `ChatEvent` مع `ChatEventKind` بدل enum بحقول، لأن الأخير يتطلب مكتبة `freezed` غير المعتمدة.
5. **`HarisError::Network`:** نوع خطأ أضيف لرسائل الشبكة لأنها لا تندرج تحت الأنواع المحددة في الخطة.

## القيود المعروفة

- مكتبة `rsa` عليها تنبيه RUSTSEC-2023-0071 (هجوم توقيت Marvin)، ويخففه أن فك التشفير محلي فقط.
- المحادثة تتطلب أن يكون الطرفان متصلين في نفس الوقت. عند فشل الاتصال المباشر تمر الحزم المشفّرة عبر مُرحّل n0 العام (لا يقرؤها)، ويمكن مستقبلًا تشغيل مُرحّل خاص (`iroh-relay`).
- على Android قد لا يصل الطرف الآخر إلى الجهاز والشاشة مقفلة: أبقِ التطبيق مفتوحًا والشاشة مضاءة أثناء المحادثة.
- JPEG وMP3 وAVI المضغوط غير مدعومة في الإخفاء.
- المحارف الخفية قد تُحذف في بعض التطبيقات، وضغط الصور والمقاطع يمحو البيانات المخفية: أرسل الملف كمستند.
- لا يوجد استرجاع لكلمة المرور المنسية.
- لا يُفتح الظرف إلا من مرسل موجود في جهات الاتصال، فلا يقرأ المرسل رسائله إلا إن أضاف نفسه مستلمًا وجهة اتصال.
- حد حجم الملف أو المجلد في الـ MVP: 200 MB، وتُعالج البيانات في الذاكرة.
- حذف الأصل بعد إنشاء الحاوية (FR-25) متاح على Windows وبكلمة مرور فقط، وهو حذف عادي لا يضمن المحو على SSD وذاكرة flash.
- زمن PBKDF2 بـ 100,000 تكرار على الأجهزة الحديثة قد يقل عن 0.2 ثانية (NFR-05)؛ عدد التكرارات مثبت في التوثيق.
- نسخة APK الحالية موقّعة بمفتاح debug، ويلزم مفتاح خاص قبل أي نشر عام.
