# الحارس — المرجع التعليمي التفاعلي

مرجع عربي تفاعلي ثلاثي الأبعاد لفهم مشروع الحارس والاستعداد لمناقشته: 24 فصلًا، و21 مشهد Three.js، ومحاكاة حقيقية تعمل بـ WebCrypto، و42 سؤالًا للجنة بإجابات مفصلة.

## التشغيل

**بلا أي تثبيت:** افتح `dist/index.html` في Chrome أو Edge أو Firefox (نقرة مزدوجة). كل المكتبات والخطوط مضمّنة، ولا يحتاج إنترنت.

**أو بخادم محلي:**

```powershell
cd learning
npm run serve      # http://localhost:5178
```

الاختصارات: `P` وضع العرض (قسم في كل شاشة)، والأسهم للتنقل فيه، و`Esc` للخروج. فلتر المستوى في الشريط العلوي يعرض الأساسي فقط أو يضيف المتوسط والمتقدم.

## التطوير

```powershell
cd learning
npm install        # three 0.169.0 · katex 0.16.11 · esbuild 0.24.0 · خطوط fontsource
npm run build      # src → dist (ملف IIFE واحد يعمل من file://)
npm test           # 13 اختبارًا: متجهات FIPS/NIST، مطابقة WebCrypto، صيغ الحارس، وعرض كل الفصول
```

## التحقق من التوافق مع النواة الحقيقية

يولّد كود المتصفح ظرفًا وكتلة إخفاء ونص Zero-Width وحاوية STREAM، ثم يفتحها `haris_core`:

```powershell
cd learning
node tools/interop/gen.mjs
cargo run --release --manifest-path tools/interop/Cargo.toml -- tools/interop/samples
```

النتيجة المتوقعة في آخر سطر: `ALL OK`.

## البنية

```
learning/
├─ src/
│  ├─ index.html  main.js          ← الهيكل والتوجيه والمستويات ووضع العرض
│  ├─ styles/main.css              ← نظام الألوان الدلالي (لكل مكوّن تشفيري لون ثابت)
│  ├─ lib/                         ← aes, gcm, sha256 تعليمية + صيغ الحارس عبر WebCrypto + المقاييس
│  ├─ scenes/                      ← مشاهد Three.js
│  └─ chapters/                    ← فصل لكل موضوع
├─ tests/                          ← node --test
├─ tools/interop/                  ← التحقق مقابل haris_core
└─ dist/                           ← النسخة الجاهزة للتشغيل
```

## ملاحظات علمية

- ملفات `lib/aes.js` و`lib/gcm.js` و`lib/sha256.js` تعليمية لتتبّع الجولات، ومتحقق منها بالمتجهات المعيارية وبمطابقة WebCrypto. التطبيق نفسه لا يستخدمها: النواة تستخدم RustCrypto فقط (NFR-01).
- كل فقرة تحمل علامة مصدرها: التوثيق، أو الكود، أو Windows/Android، أو نتيجة مقاسة، أو شرح إضافي، أو اختلاف بين التوثيق والتنفيذ.
- المشاهد ثلاثية الأبعاد تمثيلات بصرية؛ القيم المعروضة فيها حقيقية حيث يُذكر ذلك، وحدود كل تمثيل مكتوبة أسفله.
