import { head, sec, src, note, table } from '../lib/ui.js';

export default {
  id: 'testing',
  title: 'الاختبار والنتائج',
  en: 'Testing',
  group: 'files',
  keywords: 'tests nfr results measurement cargo test flutter test integration matrix verification',
  html: () => `
  ${head('المنظومة · الفصل 21', 'الاختبار والتحقق: ماذا ثبت فعلًا', 'Verification levels, real results, and gaps', 'التوثيق يميّز بين الأساس النظري والتصميم والمعايير المستهدفة التي تثبتها التجربة. هذا الفصل يضع أمامك ما اختُبر، وما قيس بأرقام، وما بقي يدويًا أو لم يُنفذ، حتى لا تدّعي أمام اللجنة ما لا يثبته المستودع.', src('doc', '§2.1 (3 levels), §2.2.5.3 (5-part framework)'))}

  ${sec('levels', 'إطار التحقق الخماسي في التوثيق', 1, `
    ${table(['المحور (§2.2.5.3)', 'كيف تحقق في المستودع', 'الحالة'], [
      ['(أ) وظيفي: إنشاء وفتح الأظرف والحاويات والوسائط', 'اختبارات وحدة لكل وحدة في haris_core، وجولة واجهة كاملة <code>ui_tour_test.dart</code>', src('test', 'آلي')],
      ['(ب) أمني: رفض المعدّل والتوقيع غير الصالح', '<code>nfr03_*</code> تعدّل كل بايت في ظرف وحاويتين ← رفض 100%', src('test', '7/7 nfr')],
      ['(ج) جودة الإخفاء MSE/PSNR/SSIM/BER', 'اختبار PSNR > 40 وSSIM ≥ 0.98 بصورة 256×256 بنصف السعة، وBER = 0', src('test', 'metrics.rs, nfr07')],
      ['(د) الأداء: زمن الاشتقاق والتشفير', '<code>nfr05_performance</code> يطبع القياسات', src('test', 'مقاس')],
      ['(هـ) التوافق Windows ↔ Android', 'مصفوفة <code>docs/test_matrix.md</code> للتعبئة اليدوية', src('gap', 'غير معبأة')],
    ])}`)}

  ${sec('auto', 'الاختبارات الآلية في المستودع', 1, `
    ${table(['الموقع', 'عدد الاختبارات', 'ماذا يغطي'], [
      ['<code>crypto.rs</code>', '5', 'متجه GCM، متجه PBKDF2، عدم تكرار nonce، رفض تعديل ct وaad'],
      ['<code>keys.rs</code>', '8', 'PEM مشفّر، فتح بكلمة صحيحة/خاطئة، تغيير كلمة المرور، OAEP، PSS، ثبات البصمة، رفض نص عشوائي'],
      ['<code>envelope.rs</code>', '9', 'مستلم ومتعدد، عربي وemoji، توقيع مزوّر، تعديل كل جزء، ليست موجهة لي، بادئة مفقودة'],
      ['<code>sealed.rs</code>', '18', 'الوضعان، كلمة خاطئة، التعديل، STREAM: حذف/تبديل/قطع/إلحاق، حدود المقطع'],
      ['<code>container.rs</code>', '21', 'round-trip بمطابقة SHA-256، Zip-Slip، الروابط، حذف .tmp، فتح الصيغة 1'],
      ['<code>stego/*</code>', '48', 'لكل وسيط: round-trip، تجاوز السعة، كلمة خاطئة، وسيط نظيف، المقاييس، AVI وSSIM'],
      ['<code>chat.rs</code> + <code>net.rs</code>', '15 + 5', 'مصافحة، اتجاهان، إعادة، وقت قديم، طرف ثالث؛ endpointان يتبادلان 100 إطار'],
      ['<code>store.rs</code>', '10', 'الجداول، UNIQUE على البصمة، الحذف المتسلسل'],
      ['<code>tests/nfr.rs</code>', '7', 'NFR-01, 02, 03 (×3), 05, 07'],
      ['<code>tests/no_network.rs</code>', '4', 'فحص ساكن: لا شبكة خارج المحادثة (NFR-04, NFR-12)'],
      ['<code>tests/large_container.rs</code>', '2', 'حاوية 5 GiB حقيقية وقياس الذاكرة (يُشغّل يدويًا)'],
      ['Flutter <code>test/</code> و<code>integration_test/</code>', '3 + 3 ملفات', 'قفل الجلسة، الملفات، تدفق التطبيق مع Rust، جولة الواجهة، محادثة طرفين حقيقية'],
    ])}
    <p>المجموع في النواة 154 اختبارًا (عدّ وسوم <code>#[test]</code> في المستودع، ومنها اختبار في <code>error.rs</code> وآخر في <code>lib.rs</code>) ${src('code', 'haris_core')}.</p>
    <pre class="code">cd haris_core ; cargo clippy --all-targets -- -D warnings ; cargo test
cargo test --release --test nfr -- --nocapture
cd al_haris ; flutter analyze ; flutter test
flutter test integration_test/app_flow_test.dart -d windows</pre>`)}

  ${sec('measured', 'النتائج المقاسة', 1, `
    ${table(['القياس', 'النتيجة', 'المعيار', 'الحكم', 'المصدر'], [
      ['PBKDF2 بـ 100,000 تكرار (release، جهاز التطوير)', '<b>0.011 s</b>', '0.2–0.8 s (NFR-05)', 'الحد الأعلى ✓، الأدنى ✗', src('test', 'تشغيل nfr أثناء إعداد المرجع')],
      ['AES-256-GCM تشفير 100 MB', '<b>964 MB/s</b>', '> 50 MB/s', '✓', src('test', 'nfr05')],
      ['AES-256-GCM فك 100 MB', '<b>733 MB/s</b>', '> 50 MB/s', '✓', src('test', 'nfr05')],
      ['تعديل كل بايت في ظرف/حاوية v1/حاوية v2', 'رفض 100%، ولا ملف مكتوب', 'NFR-03', '✓', src('test', 'nfr03 ×3')],
      ['10,000 تشفير بمفتاح واحد', 'لا تكرار nonce', 'NFR-02', '✓', src('test', 'nfr02')],
      ['WAV ونص: BER ومطابقة SHA-256', 'BER = 0، مطابق', 'NFR-07', '✓', src('test', 'nfr07')],
      ['حاوية 5 GiB: إنشاء / فتح / ذاكرة', '42 s / 47 s / 11 MB', 'FR-21..25', '✓ على Windows', src('test', 'v12_container_update.md')],
      ['إغلاق QUIC بعد القفل', 'حتى 8.2 s لتحرير مقبسي UDP', '—', 'مقاس على Windows فقط', src('test', 'README')],
    ])}
    ${note('warn', 'كن دقيقًا في عرض الأرقام', '<p>أرقام الأداء من جهاز تطوير واحد (Windows 11، 16 GB). لم تُقس على Android، ولا يوجد في المستودع ملف نتائج لأداء الجوال. سجل git يذكر «إغلاق المرحلة 10 بعد فحوص كاملة على Windows وS24 Ultra» (commit 9e26d7d)، لكنه لا يسجل أرقامًا. قل: «قِيس على Windows، وجُرّب وظيفيًا على Android».</p>')}`)}

  ${sec('reference', 'ما تحقّق منه هذا المرجع', 2, `
    ${table(['الفحص', 'النتيجة'], [
      ['AES-128 وAES-256 التعليميان مقابل FIPS 197 C.1 وC.3', '✓'],
      ['GCM التعليمي مقابل متجه PLAN 1.1، و20 حالة عشوائية مقابل WebCrypto (مع AAD وكتل ناقصة)', '✓'],
      ['SHA-256 التعليمي مقابل "abc" وأطوال حدّية 0/55/56/63/64/65', '✓'],
      ['PBKDF2 مقابل متجهي PLAN 1.1 وnfr.rs', '✓'],
      ['RSA المصغّر p=61, q=53 ← d=2753', '✓'],
      ['ظرف من المتصفح: ذهاب وإياب، وتعديل بايتات ← رفض، وNotForYou', '✓'],
      ['STREAM: تبديل/قطع/حذف ← فشل عند المقطع المتوقع', '✓'],
      ['<b>توافق مع النواة الحقيقية:</b> ظرف + كتلة إخفاء v1 + نص Zero-Width لمستلم + حاوية STREAM أنشأها JavaScript وفتحها <code>haris_core</code>', '✓ كلها'],
    ])}
    <pre class="code">cd learning ; npm test                      # 11 اختبارًا
node tools/interop/gen.mjs tools/interop/samples
cargo run --release --manifest-path tools/interop/Cargo.toml -- tools/interop/samples</pre>`)}

  ${sec('todo', 'قبل المناقشة: ما يجب إكماله', 1, `
    ${table(['البند', 'لماذا', 'الإجراء'], [
      ['تعبئة <code>docs/test_matrix.md</code>', 'NFR-09 يطلب نجاح 100% في الاتجاهين، والدليل غير مسجل', 'نفّذ كل صف بين جهازك وجوالك وسجّل ✅/❌'],
      ['قياس الأداء على Android', 'NFR-05 على المنصتين', 'شغّل <code>nfr</code> على الجوال أو قِس زمن الفتح في التطبيق'],
      ['نقل نص الحاويات إلى التوثيق', 'التوثيق ما زال يذكر 200 MB', 'docs/v12_container_update.md جاهز'],
      ['صياغة FR-26 (الوسيط)', 'المُرحّل وسيط شبكي', 'أضف جملة المُرحّل في الفصل 4'],
      ['قرار NFR-05', 'الحد الأدنى للزمن غير متحقق', 'وثّق التفسير، أو ارفع التكرارات إن قررتم'],
    ])}`)}
  `,
};
