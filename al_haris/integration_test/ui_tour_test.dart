// جولة كاملة عبر الواجهة الفعلية: كل عملية تُنفَّذ بالأزرار والحقول كما يفعل المستخدم،
// وتُفحص نتيجتها. نوافذ النظام (اختيار الملفات والحفظ) تُستبدل بخطافي files.dart.
//
// لقطات الشاشة اختيارية: --dart-define=SHOT_DIR=<مجلد>
import 'dart:io';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:al_haris/app.dart';
import 'package:al_haris/core/session/app_session.dart';
import 'package:al_haris/core/utils/files.dart';
import 'package:al_haris/core/widgets/ui_kit.dart';
import 'package:al_haris/features/audit/data/audit_service.dart';
import 'package:al_haris/features/chat/data/chat_service.dart' show ChatService;
import 'package:al_haris/features/keys/data/keys_service.dart';
import 'package:al_haris/src/rust/api/system.dart';
import 'package:al_haris/src/rust/frb_generated.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

const _shotDir = String.fromEnvironment('SHOT_DIR');
// تكبير خط النظام، لكشف فيض النصوص: --dart-define=TEXT_SCALE=1.3
const _textScale = String.fromEnvironment('TEXT_SCALE');
const _password = 'password-1';
const _phone = Size(390, 844);
const _desktop = Size(1180, 760);

late WidgetTester _t;
int _shotNo = 0;

Future<void> _settle([int ms = 300]) async {
  for (var i = 0; i < 6; i++) {
    await _t.pump(Duration(milliseconds: ms ~/ 6));
  }
}

/// ينتظر ظهور عنصر، وعند انتهاء المهلة يطبع ما على الشاشة لتشخيص السبب.
Future<void> _waitFor(Finder finder, {int seconds = 40}) async {
  for (var i = 0; i < seconds * 10; i++) {
    await _t.pump(const Duration(milliseconds: 100));
    if (finder.evaluate().isNotEmpty) return;
  }
  final shown = find
      .byType(Text)
      .evaluate()
      .map((e) => (e.widget as Text).data)
      .whereType<String>()
      .join(' | ');
  throw TestFailure('لم يظهر: $finder\nالظاهر: $shown');
}

/// يضغط نصًا ظاهرًا، ويمرر الصفحة إن كان خارج الشاشة.
Future<void> _tap(String text, {bool last = false}) async {
  await _tapFinder(find.text(text), last: last);
}

Future<void> _tapFinder(Finder finder, {bool last = false}) async {
  ScaffoldMessenger.maybeOf(
    _t.element(find.byType(Scaffold).first),
  )?.removeCurrentSnackBar();
  await _settle(120);
  final view = _t.view.physicalSize / _t.view.devicePixelRatio;
  final center = Offset(view.width / 2, view.height / 2);
  for (var attempt = 0; attempt < 40; attempt++) {
    final visible = finder.hitTestable();
    if (visible.evaluate().isNotEmpty) {
      await _t.tap(last ? visible.last : visible.first);
      await _settle();
      return;
    }
    // نزولًا أولًا، ثم صعودًا إن لم يظهر.
    final down = attempt < 14;
    await _t.dragFrom(center, Offset(0, down ? -260 : 260));
    await _settle(120);
  }
  throw TestFailure('لا يمكن الضغط على: $finder');
}

/// يكتب في حقل بعنوانه، ويستدعي onChanged كما يفعل الإدخال الحقيقي.
void _type(String label, String text) {
  final field = _t.widget<TextField>(
    find.widgetWithText(TextField, label).first,
  );
  field.controller!.text = text;
  field.onChanged?.call(text);
}

/// يكتب في حقل ظاهر بلا عنوان ثابت (تلميح فقط).
void _typeVisible(String text) {
  final field = _t.widget<TextField>(
    find.byType(TextField).hitTestable().first,
  );
  field.controller!.text = text;
  field.onChanged?.call(text);
}

Future<void> _pickDropdown(String current, String option) async {
  await _tap(current);
  await _tap(option, last: true);
}

Future<void> _shot(String name) async {
  if (_shotDir.isEmpty) return;
  await _settle();
  final view = _t.binding.renderViews.first;
  final layer = view.debugLayer! as OffsetLayer;
  final bytes = await _t.runAsync(() async {
    final image = await layer.toImage(Offset.zero & view.size);
    final data = await image.toByteData(format: ui.ImageByteFormat.png);
    return data!.buffer.asUint8List();
  });
  _shotNo++;
  final index = _shotNo.toString().padLeft(2, '0');
  final file = File('$_shotDir${Platform.pathSeparator}$index-$name.png');
  await file.writeAsBytes(bytes!);
}

/// حجم العرض يُفرض على الكمبيوتر فقط؛ الجوال يختبر بحجمه الحقيقي.
void _size(Size size) {
  if (Platform.isAndroid) return;
  _t.view.devicePixelRatio = 1;
  _t.view.physicalSize = size;
}

/// عدد مقابس UDP المفتوحة لهذه العملية؛ النقل عبر iroh يعمل فوق UDP.
Future<int> _udpSockets() async {
  final result = await Process.run('powershell', [
    '-NoProfile',
    '-Command',
    '(Get-NetUDPEndpoint -OwningProcess $pid -ErrorAction SilentlyContinue | '
        'Measure-Object).Count',
  ]);
  return int.parse((result.stdout as String).trim());
}

/// زر الرجوع؛ pageBack يبحث عن تلميح إنجليزي فلا يعمل بالعربية.
Future<void> _back() async {
  await _tapFinder(find.byType(BackButton));
  await _settle(500);
}

Future<void> _section(String label) async {
  await _tapFinder(
    find.descendant(
      of: find.byWidgetPredicate(
        (w) => w is NavigationBar || w is NavigationRail,
      ),
      matching: find.text(label),
    ),
  );
}

Future<Uint8List> _makePng(int size) async {
  final recorder = ui.PictureRecorder();
  final canvas = ui.Canvas(recorder);
  for (var y = 0; y < size; y += 8) {
    for (var x = 0; x < size; x += 8) {
      canvas.drawRect(
        ui.Rect.fromLTWH(x.toDouble(), y.toDouble(), 8, 8),
        ui.Paint()
          ..color = ui.Color.fromARGB(255, x % 256, y % 256, (x + y) % 256),
      );
    }
  }
  final image = await recorder.endRecording().toImage(size, size);
  final data = await image.toByteData(format: ui.ImageByteFormat.png);
  return data!.buffer.asUint8List();
}

List<int> _wav(int samples) {
  final data = samples * 2;
  final out = BytesBuilder();
  final head = ByteData(44);
  void tag(int at, String s) =>
      head.buffer.asUint8List().setAll(at, s.codeUnits);
  tag(0, 'RIFF');
  head.setUint32(4, 36 + data, Endian.little);
  tag(8, 'WAVEfmt ');
  head.setUint32(16, 16, Endian.little);
  head.setUint16(20, 1, Endian.little);
  head.setUint16(22, 1, Endian.little);
  head.setUint32(24, 8000, Endian.little);
  head.setUint32(28, 16000, Endian.little);
  head.setUint16(32, 2, Endian.little);
  head.setUint16(34, 16, Endian.little);
  tag(36, 'data');
  head.setUint32(40, data, Endian.little);
  out.add(head.buffer.asUint8List());
  out.add(List<int>.generate(data, (i) => i % 251));
  return out.takeBytes();
}

/// AVI 24-bit BI_RGB بعرض وارتفاع محددين وترويسة strf صحيحة.
List<int> _avi(int frames, int width, int height) {
  final frameLen = (width * 3 + 3) ~/ 4 * 4 * height;
  List<int> le(int v) => [
    v & 255,
    (v >> 8) & 255,
    (v >> 16) & 255,
    (v >> 24) & 255,
  ];
  final movi = <int>[...'movi'.codeUnits];
  for (var n = 0; n < frames; n++) {
    movi
      ..addAll('00db'.codeUnits)
      ..addAll(le(frameLen))
      ..addAll(List<int>.generate(frameLen, (i) => (i + n) % 256));
  }
  List<int> chunk(String id, List<int> data) => [
    ...id.codeUnits,
    ...le(data.length),
    ...data,
  ];
  final strh = <int>[...'vids'.codeUnits, ...List<int>.filled(52, 0)];
  final strf = <int>[
    ...le(40),
    ...le(width),
    ...le(height),
    1,
    0,
    24,
    0,
    ...le(0),
    ...List<int>.filled(20, 0),
  ];
  final strl = <int>[
    ...'strl'.codeUnits,
    ...chunk('strh', strh),
    ...chunk('strf', strf),
  ];
  final hdrl = <int>[...'hdrl'.codeUnits, ...chunk('LIST', strl)];
  final body = <int>[
    ...'AVI '.codeUnits,
    ...chunk('LIST', hdrl),
    ...'LIST'.codeUnits,
    ...le(movi.length),
    ...movi,
  ];
  return [...'RIFF'.codeUnits, ...le(body.length), ...body];
}

Future<void> main() async {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('كل العمليات عبر الواجهة', (tester) async {
    _t = tester;
    _size(_phone);
    if (_textScale.isNotEmpty) {
      tester.platformDispatcher.textScaleFactorTestValue = double.parse(
        _textScale,
      );
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    }
    final sep = Platform.pathSeparator;

    late Directory temp;
    late String pngPath, wavPath, aviPath, secretPath;
    final secretBytes = List<int>.generate(900, (i) => (i * 7) % 256);
    late Set<String> outputsBefore;
    await tester.runAsync(() async {
      await RustLib.init();
      temp = await Directory.systemTemp.createTemp('alharis_tour');
      await initStore(dbPath: '${temp.path}${sep}tour.db');
      pngPath = '${temp.path}${sep}carrier.png';
      await File(pngPath).writeAsBytes(await _makePng(256));
      wavPath = '${temp.path}${sep}carrier.wav';
      await File(wavPath).writeAsBytes(_wav(60000));
      aviPath = '${temp.path}${sep}carrier.avi';
      await File(aviPath).writeAsBytes(_avi(12, 64, 64));
      secretPath = '${temp.path}${sep}secret.bin';
      await File(secretPath).writeAsBytes(secretBytes);
      final out = await outputDirectory();
      outputsBefore = {await for (final e in out.list(recursive: true)) e.path};
    });
    if (_shotDir.isNotEmpty) await Directory(_shotDir).create(recursive: true);

    var nextPick = <PickedFile>[];
    debugPickFiles = () async => nextPick;
    final exported = <(String, String)>[];
    debugExport = (path, name) => exported.add((path, name));

    AppSession.instance.setThemeMode(ThemeMode.light);
    await tester.pumpWidget(const HarisApp());
    await _settle();

    // ---------- UC-01: أول تشغيل وإنشاء المفتاح ----------
    await _shot('first-run');
    await _tap('إنشاء المفتاح');
    await _settle();
    expect(find.text('أدخل الاسم'), findsOneWidget);
    await _shot('first-run-validation');
    _type('اسم المالك', 'سلمى');
    _type('كلمة المرور', _password);
    _type('تأكيد كلمة المرور', _password);
    await _tap('إنشاء المفتاح');
    await _waitFor(find.text('فتح'));

    // ---------- FR-02: فتح الجلسة ----------
    _type('كلمة المرور', 'wrong-pass');
    await _tap('فتح');
    await _waitFor(find.text('كلمة المرور خاطئة'));
    await _shot('unlock-wrong-password');
    _type('كلمة المرور', _password);
    await _tap('فتح');
    await _waitFor(find.byType(NavigationBar));
    await _shot('home');

    // ---------- UC-01: مفاتيحي ----------
    await _section('المفاتيح');
    await _waitFor(find.text('سلمى'));
    await _shot('keys-mine');
    expect(find.text('أساسي'), findsOneWidget);

    await _tap('عرض QR');
    await _waitFor(find.text('مفتاح سلمى'));
    await _shot('keys-qr');
    await _back();
    await _settle();

    // تصدير .pem
    await _tapFinder(find.byTooltip('المزيد'));
    await _tap('تصدير ملف .pem');
    await _settle();
    expect(exported.last.$2, endsWith('.pem'));

    // مفتاح ثانٍ: جعله أساسيًا ثم تغيير كلمة مروره ثم حذفه.
    await _tap('إنشاء مفتاح');
    await _settle();
    _type('اسم المالك', 'مفتاح ثانٍ');
    _type('كلمة المرور', _password);
    _type('تأكيد كلمة المرور', _password);
    await _tap('إنشاء المفتاح');
    await _waitFor(find.text('أُنشئ المفتاح'));
    await _tap('مفاتيحي');
    await _waitFor(find.text('مفتاح ثانٍ'));
    await _shot('keys-two');

    await _tapFinder(find.byTooltip('المزيد'), last: true);
    await _tap('جعله أساسيًا');
    await _waitFor(find.text('صار أساسيًا، ويُستخدم عند الفتح التالي'));
    final keysNow = await tester.runAsync(KeysService.listKeys);
    expect(keysNow!.firstWhere((k) => k.isPrimary).ownerName, 'مفتاح ثانٍ');

    Finder menuOf(String owner) => find.descendant(
      of: find.ancestor(of: find.text(owner), matching: find.byType(Card)),
      matching: find.byTooltip('المزيد'),
    );

    await _tapFinder(menuOf('مفتاح ثانٍ'));
    await _tap('تغيير كلمة المرور');
    await _waitFor(find.text('كلمة المرور الحالية'));
    await _shot('keys-change-password');
    _type('كلمة المرور الحالية', 'bad-password');
    _type('كلمة المرور الجديدة', 'new-password-1');
    await _tap('تغيير كلمة المرور', last: true);
    await _waitFor(find.text('كلمة المرور خاطئة'));

    await _tapFinder(menuOf('مفتاح ثانٍ'));
    await _tap('تغيير كلمة المرور');
    await _waitFor(find.text('كلمة المرور الحالية'));
    _type('كلمة المرور الحالية', _password);
    _type('كلمة المرور الجديدة', 'new-password-1');
    await _tap('تغيير كلمة المرور', last: true);
    await _waitFor(find.text('غُيّرت كلمة المرور'));

    await _tapFinder(menuOf('مفتاح ثانٍ'));
    await _tap('حذف المفتاح');
    await _waitFor(find.text('لن تتمكن من فتح ما شُفّر لهذا المفتاح.'));
    await _tap('حذف المفتاح', last: true);
    await _waitFor(find.text('حُذف المفتاح'));
    await _settle();
    expect(find.text('مفتاح ثانٍ'), findsNothing);
    // حذف غير المفتوح لا يقفل الجلسة، والمتبقي يصبح أساسيًا.
    expect(AppSession.instance.isUnlocked, isTrue);
    expect(find.text('أساسي'), findsOneWidget);

    // ---------- UC-02: جهات الاتصال ----------
    final me = (await tester.runAsync(KeysService.listKeys))!.first;
    final pem = (await tester.runAsync(
      () => KeysService.exportPublic(me.keyId),
    ))!;
    final myAddress = (await tester.runAsync(ChatService.instance.myAddress))!;
    expect(ChatService.instance.isValidEndpoint(myAddress), isTrue);

    await _tap('استيراد');
    await _settle();
    await _shot('import-empty');
    _type('المفتاح العام', 'نص ليس مفتاحًا');
    await _settle();
    expect(find.textContaining('مفتاح غير صالح'), findsOneWidget);
    _type('اسم جهة الاتصال', 'نفسي');
    _type('المفتاح العام', KeysService.qrPayload(myAddress, pem));
    await _settle();
    await _waitFor(find.text('حفظ جهة الاتصال'));
    await _shot('import-preview');
    await _tap('حفظ جهة الاتصال');
    await _waitFor(find.text('حُفظت جهة الاتصال'));

    // البصمة المكررة تُرفض باسم صاحبها (UC-02 4b).
    _type('اسم جهة الاتصال', 'مكرر');
    _type('المفتاح العام', pem);
    await _settle();
    await _tap('حفظ جهة الاتصال');
    await _waitFor(find.textContaining('هذا المفتاح موجود باسم نفسي'));
    await _shot('import-duplicate');
    await _tap('إلغاء');
    await _settle();
    var existing = (await tester.runAsync(KeysService.listContacts))!.single;
    expect(existing.displayName, 'نفسي', reason: 'الإلغاء لا يغيّر شيئًا');
    await _tap('حفظ جهة الاتصال');
    await _waitFor(find.textContaining('هذا المفتاح موجود باسم نفسي'));
    await _tap('تغيير الاسم');
    await _waitFor(find.text('حُفظت جهة الاتصال'));
    existing = (await tester.runAsync(KeysService.listContacts))!.single;
    expect(existing.displayName, 'مكرر');
    await tester.runAsync(
      () => KeysService.importContact('نفسي', pem, renameExisting: true),
    );
    // إعادة تحميل قائمة جهات الاتصال بالاسم الأصلي.
    _type('اسم جهة الاتصال', 'نفسي');
    _type('المفتاح العام', pem);
    await _settle();
    await _tap('حفظ جهة الاتصال');
    await _waitFor(find.textContaining('هذا المفتاح موجود باسم نفسي'));
    await _tap('تغيير الاسم');
    await _waitFor(find.text('حُفظت جهة الاتصال'));

    _type('اسم جهة الاتصال', '');
    _type('المفتاح العام', '');
    await _settle();
    await _tap('نفسي');
    await _settle(600);
    await _shot('contact-expanded');
    await _tap('طابقت البصمة');
    await _waitFor(find.text('موثَّق'));
    final saved = (await tester.runAsync(KeysService.listContacts))!.single;
    expect(saved.verified, isTrue);
    expect(saved.endpointId, myAddress, reason: 'QR يحفظ العنوان مع المفتاح');

    // ---------- UC-03/04: الرسائل ----------
    await _section('الرسائل');
    await _settle();
    await _shot('msg-step1');
    await _tap('التالي');
    await _waitFor(find.text('اكتب نص الرسالة'));
    const secretText = 'رسالة سرية 🌙';
    _typeVisible(secretText);
    await _tap('التالي');
    await _waitFor(find.text('تشفير الرسالة'));
    await _tap('تشفير الرسالة');
    await _waitFor(find.text('اختر مستلمًا واحدًا على الأقل'));
    await _tap('نفسي');
    await _shot('msg-step2');
    await _tap('تشفير الرسالة');
    await _waitFor(find.text('شُفّرت الرسالة ووُقّعت'));
    await _shot('msg-result');
    final armored = tester.widget<MonoBlock>(find.byType(MonoBlock)).text;
    expect(armored, startsWith('ALHARIS1.'));
    expect(armored, isNot(contains(secretText)));

    await _tap('فك');
    await _settle();
    await _shot('msg-decrypt-empty');
    expect(find.text('يُحدَّد تلقائيًا من الرسالة بعد لصقها.'), findsOneWidget);
    _type('الرسالة المشفّرة', armored);
    await _settle();
    // المرسل ظاهر قبل الفك: مفتاحه العام هو ما يتحقق من التوقيع.
    expect(find.text('نفسي'), findsOneWidget);
    expect(find.byType(FingerprintPlate), findsOneWidget);
    await _shot('msg-decrypt-sender');
    await _tap('فك الرسالة');
    await _waitFor(find.text('التوقيع سليم'));
    expect(find.text(secretText), findsOneWidget);
    expect(find.text('من نفسي'), findsOneWidget);
    await _shot('msg-decrypted');

    final i = armored.length - 12;
    final flipped = armored[i] == 'A' ? 'B' : 'A';
    _type('الرسالة المشفّرة', armored.replaceRange(i, i + 1, flipped));
    await _tap('فك الرسالة');
    await _waitFor(find.text('رُفضت الرسالة'));
    expect(find.text('توقيع غير صالح'), findsOneWidget);
    expect(find.text(secretText), findsNothing, reason: 'NFR-03');
    await _shot('msg-rejected');
    _type('الرسالة المشفّرة', 'ليست رسالة');
    await _tap('فك الرسالة');
    await _waitFor(find.text('صيغة غير صالحة'));

    // زر المسح يزيل الرسالة ونتيجتها.
    _type('الرسالة المشفّرة', armored);
    await _tap('فك الرسالة');
    await _waitFor(find.text('التوقيع سليم'));
    await _tap('مسح');
    await _settle();
    expect(find.text(secretText), findsNothing);
    expect(find.text('التوقيع سليم'), findsNothing);
    expect(find.text('يُحدَّد تلقائيًا من الرسالة بعد لصقها.'), findsOneWidget);
    expect(
      _t
          .widget<TextField>(
            find.widgetWithText(TextField, 'الرسالة المشفّرة').first,
          )
          .controller!
          .text,
      isEmpty,
    );

    // التبويب يحفظ النتيجة عند العودة إليه.
    await _tap('تشفير');
    await _settle();
    expect(find.byType(MonoBlock), findsOneWidget);
    await _tap('رسالة جديدة');
    await _settle();

    // ---------- UC-05/06: الإخفاء ----------
    await _section('الإخفاء');
    await _settle();
    await _shot('stego-step1');

    var currentMedia = 'صورة PNG';
    Future<void> toCarrierStep({String? text, PickedFile? file}) async {
      if (file != null) {
        await _tap('ملف');
        nextPick = [file];
        await _tapFinder(find.byIcon(Icons.attach_file));
        await _waitFor(find.text(file.name));
      } else {
        await _tap('نص');
        _type('النص السري', text!);
      }
      await _tap('التالي');
      await _waitFor(find.text('نوع الوسيط'));
    }

    Future<void> chooseMedia(String option, {PickedFile? carrier}) async {
      if (option != currentMedia) {
        await _pickDropdown(currentMedia, option);
        currentMedia = option;
      }
      if (carrier != null) {
        nextPick = [carrier];
        await _tapFinder(find.byIcon(Icons.file_open_outlined));
        await _settle();
      }
    }

    Future<void> protect({bool recipient = false}) async {
      await _tap('التالي');
      await _waitFor(find.text('إخفاء البيانات'));
      if (recipient) {
        await _tap('مفتاح مستلم');
        await _tap('المستلم');
        await _tap('نفسي', last: true);
      } else {
        await _tap('كلمة مرور');
        _type('كلمة المرور', _password);
        _type('تأكيد كلمة المرور', _password);
      }
    }

    Future<String> finishHide(String shotName) async {
      await _tap('إخفاء البيانات');
      await _waitFor(find.text('أُخفيت البيانات بعد تشفيرها'));
      await _shot(shotName);
      await _tap(exportLabel);
      final path = exported.last.$1;
      await _tap('إخفاء جديد', last: true);
      await _waitFor(find.text('ماذا تُخفي؟'));
      return path;
    }

    Future<void> extractFile(
      String path, {
      String? password,
      required String expectTitle,
    }) async {
      await _tap('استخراج');
      await _tap('من ملف');
      nextPick = [PickedFile(path.split(sep).last, path)];
      await _tapFinder(find.byIcon(Icons.file_open_outlined));
      if (password != null) {
        await _tap('كلمة مرور');
        _type('كلمة المرور', password);
      } else {
        await _tap('مفتاحي');
      }
      await _tap('استخراج البيانات');
      await _waitFor(find.text(expectTitle));
    }

    // PNG + نص.
    await toCarrierStep(text: 'سر داخل صورة');
    await chooseMedia('صورة PNG', carrier: PickedFile('carrier.png', pngPath));
    await _waitFor(find.textContaining('السعة المتاحة'));
    await _shot('stego-step2');
    await protect();
    await _shot('stego-step3');
    final pngOut = await finishHide('stego-png-result');

    // الاستخراج: كلمة خاطئة، ثم وسيط نظيف، ثم الصحيح.
    await extractFile(
      pngOut,
      password: 'wrong-pass',
      expectTitle: 'لم تُستخرج البيانات',
    );
    expect(find.textContaining('أعادت ضغط الملف'), findsOneWidget);
    await _shot('stego-extract-wrong');
    await extractFile(
      pngPath,
      password: _password,
      expectTitle: 'لم تُستخرج البيانات',
    );
    expect(find.textContaining('لا توجد بيانات مخفية'), findsOneWidget);
    await extractFile(
      pngOut,
      password: _password,
      expectTitle: 'استُخرج النص المخفي',
    );
    expect(find.text('سر داخل صورة'), findsOneWidget);
    await _shot('stego-extract-ok');
    await _tap('إخفاء جديد');
    await _settle();

    // JPEG مرفوض بشرح، وتجاوز السعة مرفوض.
    await toCarrierStep(file: PickedFile('secret.bin', secretPath));
    final fakeJpeg = '${temp.path}${sep}photo.jpg';
    final smallPng = '${temp.path}${sep}small.png';
    await tester.runAsync(() async {
      await File(fakeJpeg).writeAsBytes([0xFF, 0xD8, 0xFF, 1, 2, 3]);
      await File(smallPng).writeAsBytes(await _makePng(32));
    });
    await chooseMedia('صورة PNG', carrier: PickedFile('photo.jpg', fakeJpeg));
    await _waitFor(find.textContaining('JPEG'));
    await chooseMedia('صورة PNG', carrier: PickedFile('small.png', smallPng));
    await _waitFor(find.textContaining('السعة المتاحة'));
    await protect();
    await _tap('كلمة مرور');
    _type('كلمة المرور', _password);
    _type('تأكيد كلمة المرور', _password);
    await _tap('إخفاء البيانات');
    await _waitFor(find.textContaining('السعة غير كافية'));
    expect(find.textContaining('استخدم وضع Polyglot'), findsOneWidget);
    await _shot('stego-capacity');

    // UC-05 4a: التحويل إلى Polyglot بنفس المدخلات، بلا إعادة إدخالها.
    await _tap('التحويل إلى Polyglot');
    await _waitFor(find.text('أُخفيت البيانات بعد تشفيرها'));
    await _shot('stego-capacity-polyglot');
    await _tap(exportLabel);
    final convertedOut = exported.last.$1;
    currentMedia = 'Polyglot (إلحاق بصورة PNG)';
    await _tap('إخفاء جديد', last: true);
    await _waitFor(find.text('ماذا تُخفي؟'));
    await extractFile(
      convertedOut,
      password: _password,
      expectTitle: 'استُخرج الملف',
    );
    await _tap('إخفاء جديد');
    await _settle();

    // WAV + ملف.
    await toCarrierStep(file: PickedFile('secret.bin', secretPath));
    await chooseMedia('صوت WAV', carrier: PickedFile('carrier.wav', wavPath));
    await _waitFor(find.textContaining('السعة المتاحة'));
    await protect();
    final wavOut = await finishHide('stego-wav-result');
    await extractFile(
      wavOut,
      password: _password,
      expectTitle: 'استُخرج الملف',
    );
    final wavExtracted = (await tester.runAsync(() async {
      final dir = await outputDirectory('restored');
      final list = await dir.list().toList();
      final file = list.whereType<File>().firstWhere(
        (f) => f.path.endsWith('secret.bin'),
      );
      return file.readAsBytes();
    }))!;
    expect(wavExtracted, secretBytes, reason: 'NFR-07');
    await _shot('stego-extract-file');
    await _tap(exportLabel);
    expect(exported.last.$2, 'secret.bin');
    await _tap('إخفاء جديد');
    await _settle();

    // AVI + نص بمفتاح مستلم، والفتح بمفتاحي.
    await toCarrierStep(text: 'سر داخل فيديو');
    await chooseMedia(
      'فيديو AVI غير مضغوط',
      carrier: PickedFile('carrier.avi', aviPath),
    );
    await _waitFor(find.textContaining('السعة المتاحة'));
    await protect(recipient: true);
    final aviOut = await () async {
      await _tap('إخفاء البيانات');
      await _waitFor(find.text('أُخفيت البيانات بعد تشفيرها'));
      // Table 2-2: SSIM يُعرض لإطارات الفيديو.
      final ssimRow = find.ancestor(
        of: find.text('SSIM'),
        matching: find.byType(Row),
      );
      expect(
        find.descendant(of: ssimRow, matching: find.text('لا ينطبق')),
        findsNothing,
      );
      await _shot('stego-avi-result');
      await _tap(exportLabel);
      final path = exported.last.$1;
      await _tap('إخفاء جديد', last: true);
      await _waitFor(find.text('ماذا تُخفي؟'));
      return path;
    }();
    await extractFile(aviOut, expectTitle: 'استُخرج النص المخفي');
    expect(find.text('سر داخل فيديو'), findsOneWidget);
    await _tap('إخفاء جديد');
    await _settle();

    // Polyglot + ملف.
    await toCarrierStep(file: PickedFile('secret.bin', secretPath));
    await chooseMedia(
      'Polyglot (إلحاق بصورة PNG)',
      carrier: PickedFile('carrier.png', pngPath),
    );
    await _waitFor(find.text('لا حد للحجم من الوسيط'));
    await protect();
    final polyOut = await finishHide('stego-polyglot-result');
    await extractFile(
      polyOut,
      password: _password,
      expectTitle: 'استُخرج الملف',
    );
    await _tap('إخفاء جديد');
    await _settle();

    // مجلد متداخل (Fig. 3-11): مجلد على Windows، وملفات تُجمَّع على Android.
    final hiddenStamp = DateTime.now().microsecondsSinceEpoch;
    final hiddenDir = Directory('${temp.path}${sep}hidden_$hiddenStamp');
    final hiddenInner = File(
      '${hiddenDir.path}${sep}sub${sep}h_$hiddenStamp.bin',
    );
    final hiddenBytes = List<int>.generate(700, (i) => (i * 3) % 256);
    await tester.runAsync(() async {
      await hiddenInner.parent.create(recursive: true);
      await hiddenInner.writeAsBytes(hiddenBytes);
    });
    await _tap('مجلد');
    if (Platform.isAndroid) {
      nextPick = [PickedFile('h_$hiddenStamp.bin', hiddenInner.path)];
    } else {
      debugPickDirectory = () async => hiddenDir.path;
    }
    await _tapFinder(find.byIcon(Icons.folder_outlined));
    await _settle();
    await _shot('stego-folder-source');
    expect(find.text('ضغط قبل الإخفاء').hitTestable(), findsNothing);
    await _tap('التالي');
    await _waitFor(find.text('نوع الوسيط'));
    await chooseMedia('صورة PNG', carrier: PickedFile('carrier.png', pngPath));
    await _waitFor(find.textContaining('حجم بياناتك'));
    await protect();
    final folderOut = await finishHide('stego-folder-result');
    debugPickDirectory = null;
    await extractFile(
      folderOut,
      password: _password,
      expectTitle: 'استُخرج المجلد',
    );
    await _shot('stego-folder-extracted');
    final hiddenFound = (await tester.runAsync(() async {
      final dir = await outputDirectory('restored');
      final all = await dir.list(recursive: true).toList();
      return all
          .whereType<File>()
          .firstWhere((f) => f.path.endsWith('h_$hiddenStamp.bin'))
          .readAsBytes();
    }))!;
    expect(hiddenFound, hiddenBytes, reason: 'NFR-07');
    await _tap('إخفاء جديد');
    await _settle();

    // نص مضغوط: يشغل أقل، ويُستخرج مطابقًا (2.1.3.2).
    final longSecret = 'سر طويل مكرر ' * 1500;
    await _tap('نص');
    _type('النص السري', longSecret);
    await _tap('ضغط قبل الإخفاء');
    await _shot('stego-compress');
    await _tap('التالي');
    await _waitFor(find.text('نوع الوسيط'));
    await chooseMedia('صورة PNG', carrier: PickedFile('carrier.png', pngPath));
    await _waitFor(find.textContaining('حجم بياناتك'));
    final compressedOut = await () async {
      await protect();
      return finishHide('stego-compressed-result');
    }();
    await extractFile(
      compressedOut,
      password: _password,
      expectTitle: 'استُخرج النص المخفي',
    );
    expect(find.text(longSecret), findsOneWidget);
    await _tap('إخفاء جديد');
    await _settle();

    // نص Zero-Width.
    await toCarrierStep(text: 'سر خفي');
    await chooseMedia('نص');
    _type('نص الغطاء', 'موعدنا غدًا في المكتبة');
    await protect();
    await _tap('إخفاء البيانات');
    await _waitFor(find.text('أُخفيت البيانات بعد تشفيرها'));
    await _shot('stego-text-result');
    final hidden = tester
        .widgetList<SelectableText>(find.byType(SelectableText))
        .first
        .data!;
    expect(hidden.length, greaterThan('موعدنا غدًا في المكتبة'.length));
    await _tap('إخفاء جديد', last: true);
    await _waitFor(find.text('ماذا تُخفي؟'));
    await _tap('استخراج');
    await _tap('من نص');
    _type('النص', hidden);
    await _tap('كلمة مرور');
    _type('كلمة المرور', _password);
    await _tap('استخراج البيانات');
    await _waitFor(find.text('استُخرج النص المخفي'));
    expect(find.text('سر خفي'), findsOneWidget);
    await _tap('إخفاء جديد');
    await _settle();

    // ---------- UC-07/08: الحاويات ----------
    await _section('الحاويات');
    await _settle();
    await _shot('container-step1');
    final stamp = DateTime.now().microsecondsSinceEpoch;
    final folderName = 'tour_$stamp';
    final folder = Directory('${temp.path}$sep$folderName');
    final inner = File('${folder.path}${sep}sub${sep}a.bin');
    await tester.runAsync(() async {
      await inner.parent.create(recursive: true);
      await inner.writeAsBytes(secretBytes);
    });

    await _tap('التالي');
    await _waitFor(find.text('اختر ملفًا أو مجلدًا'));
    nextPick = [PickedFile(folderName, folder.path)];
    await _tap('اختيار ملفات');
    await _waitFor(find.text(folderName));
    await _shot('container-source');
    await _tap('التالي');
    await _waitFor(find.text('مفتاح مستلم'));
    _type('كلمة المرور', 'short');
    await _tap('التالي');
    await _waitFor(find.text('كلمة المرور ثمانية أحرف على الأقل'));
    _type('كلمة المرور', _password);
    _type('تأكيد كلمة المرور', _password);
    await _tap('التالي');
    await _waitFor(find.text('إنشاء الحاوية'));
    // اسم فيه محارف مسارات لا يفشل.
    _type('اسم الحاوية', 'حاوية/تجربة:$stamp');
    await _shot('container-step3');
    await _tap('إنشاء الحاوية');
    await _waitFor(find.text('أُنشئت الحاوية'));
    await _shot('container-result');
    await _tap(exportLabel);
    final containerPath = exported.last.$1;
    expect(containerPath, endsWith('.alh'));

    if (!Platform.isAndroid) {
      await _tap('حذف الأصل بعد التحقق');
      await _waitFor(find.text('تحقق واحذف الأصل'));
      await _tap('تحقق واحذف الأصل');
      await _waitFor(find.text('حُذف الأصل بعد التحقق من الحاوية'));
      expect(folder.existsSync(), isFalse);
    }
    await _tap('حاوية جديدة');
    await _settle();

    // الفتح: كلمة خاطئة ثم الصحيحة ثم إخراج ملف مستعاد.
    await _tap('فتح');
    await _settle();
    await _shot('container-open');
    nextPick = [PickedFile('c.alh', containerPath)];
    await _tapFinder(find.byIcon(Icons.file_open_outlined));
    await _tap('كلمة مرور');
    _type('كلمة المرور', 'wrong-pass');
    await _tap('فتح الحاوية');
    await _waitFor(find.text('لم تُفتح الحاوية'));
    await _shot('container-open-rejected');
    _type('كلمة المرور', _password);
    await _tap('فتح الحاوية');
    await _waitFor(find.text('استُعيدت الملفات (1)'));
    await _shot('container-opened');
    await _tapFinder(find.byTooltip(exportLabel));
    final restoredPath = exported.last.$1;
    expect(exported.last.$2, 'a.bin');
    final restored = (await tester.runAsync(
      () => File(restoredPath).readAsBytes(),
    ))!;
    expect(restored, secretBytes, reason: 'NFR-07');
    if (Platform.isAndroid) {
      // Android: المسار ظاهر، وزر مشاركة كل الملفات المستعادة.
      final before = exported.length;
      await _tap('مشاركة الملفات المستعادة');
      expect(exported.length, before + 1);
      expect(find.text('اختيار مجلد الاستعادة'), findsNothing);
    } else {
      // Windows: الاستعادة إلى مجلد يختاره المستخدم (UC-08 خطوة 1).
      final chosen = '${temp.path}${sep}chosen_$stamp';
      await tester.runAsync(() => Directory(chosen).create());
      debugPickDirectory = () async => chosen;
      await _tap('اختيار مجلد الاستعادة');
      await _waitFor(find.text(chosen));
      await _shot('container-restore-dir');
      _type('كلمة المرور', _password);
      await _tap('فتح الحاوية');
      await _waitFor(find.text('استُعيدت الملفات (1)'));
      final inChosen = File('$chosen$sep$folderName${sep}sub${sep}a.bin');
      expect(
        await tester.runAsync(inChosen.readAsBytes),
        secretBytes,
        reason: 'NFR-07',
      );
      // رفض تعارض الأسماء يبقى كما هو، والأصل لا يُمس.
      _type('كلمة المرور', _password);
      await _tap('فتح الحاوية');
      await _waitFor(find.text('لم تُفتح الحاوية'));
      expect(find.textContaining('الاسم موجود مسبقًا'), findsOneWidget);
      expect(await tester.runAsync(inChosen.readAsBytes), secretBytes);
      debugPickDirectory = null;
    }

    // حاوية بمفتاح مستلم تُفتح بمفتاحي (الملف نفسه ما زال في مجلد الاستعادة).
    await _tap('إنشاء');
    await _settle();
    final loneFile = '${temp.path}${sep}lone_$stamp.txt';
    await tester.runAsync(() => File(loneFile).writeAsString('وحيد'));
    nextPick = [PickedFile('lone_$stamp.txt', loneFile)];
    await _tap('اختيار ملفات');
    await _waitFor(find.text('lone_$stamp.txt'));
    await _tap('التالي');
    await _waitFor(find.text('مفتاح مستلم'));
    await _tap('مفتاح مستلم');
    await _tap('المستلم');
    await _tap('نفسي', last: true);
    await _tap('التالي');
    await _waitFor(find.text('إنشاء الحاوية'));
    await _tap('إنشاء الحاوية');
    await _waitFor(find.text('أُنشئت الحاوية'));
    expect(find.text('حذف الأصل بعد التحقق'), findsNothing);
    await _tap(exportLabel);
    final recipientContainer = exported.last.$1;
    await _tap('حاوية جديدة');
    await _settle();
    await _tap('فتح');
    nextPick = [PickedFile('r.alh', recipientContainer)];
    await _tapFinder(find.byIcon(Icons.file_open_outlined));
    await _tap('مفتاحي');
    await _tap('فتح الحاوية');
    await _waitFor(find.text('استُعيدت الملفات (1)'));

    // ---------- مفتاح غير أساسي: التوقيع والفتح بكلمة مروره (Fig. 3-9, 3-10) ----------
    const thirdPassword = 'third-password';
    final thirdKey = (await tester.runAsync(() async {
      final key = await KeysService.createIdentity(
        'مفتاح ثالث',
        2048,
        thirdPassword,
      );
      final pemThird = await KeysService.exportPublic(key.keyId);
      await KeysService.importContact('ثالث', pemThird);
      return key;
    }))!;

    Future<void> enterKeyPassword() async {
      await _waitFor(find.text('كلمة مرور المفتاح').hitTestable());
      _type('كلمة مرور المفتاح', 'wrong-pass');
      await _tap('فتح المفتاح');
      await _waitFor(find.text('كلمة المرور خاطئة'));
      _type('كلمة مرور المفتاح', thirdPassword);
      await _tap('فتح المفتاح');
      await _settle();
    }

    // ظرف موجّه للمفتاح الثالث وحده.
    await _section('الرسائل');
    await _tap('تشفير');
    await _settle();
    _typeVisible('موجهة للمفتاح الثالث');
    await _tap('التالي');
    await _waitFor(find.text('تشفير الرسالة'));
    await _tap('ثالث');
    await _shot('msg-signing-key');
    await _tap('تشفير الرسالة');
    await _waitFor(find.text('شُفّرت الرسالة ووُقّعت'));
    final toThird = tester.widget<MonoBlock>(find.byType(MonoBlock)).text;
    await _tap('رسالة جديدة');
    await _settle();

    await _tap('فك');
    await _settle();
    _type('الرسالة المشفّرة', toThird);
    // القائمة تحدد المفتاح الموجهة إليه الرسالة مسبقًا، وتسمح باختيار غيره.
    await _waitFor(find.text('الرسالة موجّهة لهذا المفتاح.'));
    expect(find.text('مفتاح ثالث').hitTestable(), findsOneWidget);
    await _shot('msg-key-picker');
    await _pickDropdown('مفتاح ثالث', 'سلمى (المفتوح الآن)');
    await _waitFor(
      find.text('الرسالة موجّهة لمفتاحك «مفتاح ثالث»، لا للمفتاح المختار.'),
    );
    await _shot('msg-wrong-key-selected');
    await _tap('فك الرسالة');
    await _waitFor(find.text('الرسالة ليست موجهة لك'));
    expect(find.text('كلمة مرور المفتاح'), findsNothing);
    expect(find.text('موجهة للمفتاح الثالث'), findsNothing);
    await _pickDropdown('سلمى (المفتوح الآن)', 'مفتاح ثالث');
    await _tap('فك الرسالة');
    await _waitFor(find.textContaining('موجهة لمفتاحك «مفتاح ثالث»'));
    await _shot('msg-other-key-dialog');
    await enterKeyPassword();
    await _waitFor(find.text('التوقيع سليم'));
    expect(find.text('موجهة للمفتاح الثالث'), findsOneWidget);

    // إلغاء نافذة كلمة المرور لا يعرض خطأ ولا محتوى.
    await _tap('فك الرسالة');
    await _waitFor(find.textContaining('موجهة لمفتاحك «مفتاح ثالث»'));
    await _tap('إلغاء');
    await _settle();
    expect(find.text('موجهة للمفتاح الثالث'), findsNothing);
    expect(find.text('رُفضت الرسالة'), findsNothing);

    // التوقيع بالمفتاح الثالث، والمرسل يظهر باسم جهة اتصاله.
    await _tap('تشفير');
    await _settle();
    _typeVisible('موقعة بالمفتاح الثالث');
    await _tap('التالي');
    await _waitFor(find.text('مفتاح التوقيع'));
    await _pickDropdown('سلمى (المفتوح الآن)', 'مفتاح ثالث');
    await _tap('نفسي');
    await _tap('تشفير الرسالة');
    await enterKeyPassword();
    await _waitFor(find.text('شُفّرت الرسالة ووُقّعت'));
    final fromThird = tester.widget<MonoBlock>(find.byType(MonoBlock)).text;
    await _tap('رسالة جديدة');
    await _settle();
    await _tap('فك');
    await _settle();
    _type('الرسالة المشفّرة', fromThird);
    await _settle();
    // المفتاح العام محدد مسبقًا لمرسل الرسالة، واختيار غيره يُرفض بلا محتوى.
    await _pickDropdown('ثالث', 'نفسي');
    await _waitFor(find.text('المفتاح المختار ليس مفتاح مرسل هذه الرسالة.'));
    await _shot('msg-wrong-sender-selected');
    await _tap('فك الرسالة');
    await _waitFor(
      find.text('المفتاح العام المختار ليس مفتاح مرسل هذه الرسالة'),
    );
    expect(find.text('موقعة بالمفتاح الثالث'), findsNothing);
    await _pickDropdown('نفسي', 'ثالث');
    await _tap('فك الرسالة');
    await _waitFor(find.text('من ثالث'));
    expect(find.text('نص الرسالة'), findsOneWidget);
    // الرسالة ظاهرة دون تمرير.
    expect(find.text('موقعة بالمفتاح الثالث').hitTestable(), findsOneWidget);
    await _shot('msg-decrypted-message-first');

    // حاوية موجهة للمفتاح الثالث.
    await _section('الحاويات');
    await _tap('إنشاء');
    await _settle();
    final thirdFile = '${temp.path}${sep}third_$stamp.txt';
    await tester.runAsync(() => File(thirdFile).writeAsString('للثالث'));
    nextPick = [PickedFile('third_$stamp.txt', thirdFile)];
    await _tap('اختيار ملفات');
    await _waitFor(find.text('third_$stamp.txt'));
    await _tap('التالي');
    await _waitFor(find.text('مفتاح مستلم'));
    await _tap('مفتاح مستلم');
    await _tap('المستلم');
    await _tap('ثالث', last: true);
    await _tap('التالي');
    await _waitFor(find.text('إنشاء الحاوية'));
    await _tap('إنشاء الحاوية');
    await _waitFor(find.text('أُنشئت الحاوية'));
    await _tap(exportLabel);
    final thirdContainer = exported.last.$1;
    await _tap('حاوية جديدة');
    await _settle();
    await _tap('فتح');
    nextPick = [PickedFile('t.alh', thirdContainer)];
    await _tapFinder(find.byIcon(Icons.file_open_outlined));
    await _tap('مفتاحي');
    // القائمة تحدد المفتاح الموجهة إليه الحاوية مسبقًا، وتسمح باختيار غيره.
    await _waitFor(find.text('الملف موجّه لهذا المفتاح.'));
    expect(find.text('مفتاح ثالث').hitTestable(), findsOneWidget);
    await _shot('container-key-picker');
    await _pickDropdown('مفتاح ثالث', 'سلمى (المفتوح الآن)');
    await _waitFor(
      find.text('الملف موجّه لمفتاحك «مفتاح ثالث»، لا للمفتاح المختار.'),
    );
    await _tap('فتح الحاوية');
    await _waitFor(find.text('لم تُفتح الحاوية'));
    expect(find.text('الرسالة ليست موجهة لك'), findsOneWidget);
    await _shot('container-wrong-key');
    await _pickDropdown('سلمى (المفتوح الآن)', 'مفتاح ثالث');
    await _tap('فتح الحاوية');
    await _waitFor(
      find.textContaining('هذه الحاوية موجهة لمفتاحك «مفتاح ثالث»'),
    );
    await enterKeyPassword();
    await _waitFor(find.text('استُعيدت الملفات (1)'));

    // بيانات مخفية موجهة للمفتاح الثالث.
    await _section('الإخفاء');
    await _tap('إخفاء جديد');
    await _settle();
    await toCarrierStep(text: 'سر للثالث');
    await chooseMedia('صوت WAV', carrier: PickedFile('carrier.wav', wavPath));
    await _waitFor(find.textContaining('السعة المتاحة'));
    await _tap('التالي');
    await _waitFor(find.text('إخفاء البيانات'));
    await _tap('مفتاح مستلم');
    await _tap('المستلم');
    await _tap('ثالث', last: true);
    final thirdStego = await finishHide('stego-other-key-result');
    await _tap('استخراج');
    await _tap('من ملف');
    nextPick = [PickedFile('t.wav', thirdStego)];
    await _tapFinder(find.byIcon(Icons.file_open_outlined));
    await _tap('مفتاحي');
    await _waitFor(find.text('الملف موجّه لهذا المفتاح.'));
    expect(find.text('مفتاح ثالث').hitTestable(), findsOneWidget);
    await _tap('استخراج البيانات');
    await _waitFor(
      find.textContaining('هذه البيانات موجهة لمفتاحك «مفتاح ثالث»'),
    );
    await enterKeyPassword();
    await _waitFor(find.text('استُخرج النص المخفي'));
    expect(find.text('سر للثالث'), findsOneWidget);
    await _tap('إخفاء جديد');
    await _settle();

    // بعد حذف المفتاح الثالث: ليست لأي من مفاتيحي، دون طلب كلمة مرور.
    await tester.runAsync(() => KeysService.deleteKey(thirdKey.keyId));
    await _section('الرسائل');
    await _tap('فك');
    await _settle();
    _type('الرسالة المشفّرة', toThird);
    await _tap('فك الرسالة');
    await _waitFor(find.text('الرسالة ليست موجهة لك'));
    expect(find.text('كلمة مرور المفتاح'), findsNothing);
    await _shot('msg-not-for-me');
    await _tap('تشفير');
    await _settle();

    // ---------- UC-09: شاشات المحادثة ----------
    final other = (await tester.runAsync(() async {
      final key = await KeysService.createIdentity('مؤقت', 2048, _password);
      final pemOther = await KeysService.exportPublic(key.keyId);
      await KeysService.importContact('بلا عنوان', pemOther);
      await KeysService.deleteKey(key.keyId);
      return pemOther;
    }))!;
    expect(other, contains('PUBLIC KEY'));

    // NFR-04, NFR-12: كل العمليات السابقة لم تفتح أي مقبس UDP.
    if (Platform.isWindows) {
      final before = await tester.runAsync(_udpSockets);
      expect(before, 0, reason: 'مقبس UDP قبل دخول المحادثة');
    }

    await _tapFinder(find.byTooltip('المحادثة'));
    await _waitFor(find.text('عنوان اتصالي'));
    if (Platform.isWindows) {
      final during = await tester.runAsync(_udpSockets);
      expect(during, greaterThan(0), reason: 'المحادثة هي من يفتح الشبكة');
    }
    await _waitFor(find.text('بلا عنوان'));
    await _shot('chat-list');
    await _tap('الموثّقون');
    await _settle();
    expect(find.text('بلا عنوان'), findsNothing);
    await _tap('الموثّقون');
    await _settle();

    // جهة غير موثّقة: البصمة تظهر قبل بدء المحادثة (FR-26).
    await _tap('بلا عنوان');
    await _waitFor(find.text('متابعة دون تحقق'));
    expect(find.byType(FingerprintPlate), findsOneWidget);
    await _shot('chat-verify-dialog');
    // الإلغاء لا يبدأ شيئًا.
    await _tap('إلغاء');
    await _settle();
    expect(find.text('إضافة العنوان'), findsNothing);
    await _tap('بلا عنوان');
    await _waitFor(find.text('متابعة دون تحقق'));
    await _tap('متابعة دون تحقق');
    await _waitFor(find.text('إضافة العنوان'));
    expect(find.text('جهة غير موثّقة: لم تطابق بصمتها بعد.'), findsOneWidget);
    await _shot('chat-no-address');
    await _tap('إضافة العنوان');
    await _waitFor(find.text('عنوان اتصال الجهة'));
    await _shot('chat-address-dialog');
    _t.widget<TextField>(find.byType(TextField).last).controller!.text =
        'ليس عنوانًا';
    await _tap('حفظ العنوان');
    await _waitFor(find.text('عنوان الاتصال غير صالح'));
    await _back();
    await _settle();

    // "طابقت البصمة" توثّق الجهة وتفتح المحادثة بلا شريط تحذير.
    await _tap('ثالث');
    await _waitFor(find.text('طابقت البصمة'));
    await _tap('طابقت البصمة');
    await _waitFor(find.text('إضافة العنوان'));
    expect(find.text('جهة غير موثّقة: لم تطابق بصمتها بعد.'), findsNothing);
    final third = (await tester.runAsync(
      KeysService.listContacts,
    ))!.firstWhere((c) => c.displayName == 'ثالث');
    expect(third.verified, isTrue);
    await _back();
    await _settle();

    // جهة موثّقة مسبقًا: لا نافذة ولا تحذير.
    await _tap('نفسي');
    await _waitFor(find.text('الجلسة مشفّرة AES-256-GCM و RSA-PSS'));
    expect(find.text('متابعة دون تحقق'), findsNothing);
    expect(find.text('جهة غير موثّقة: لم تطابق بصمتها بعد.'), findsNothing);
    await _waitFor(find.text('إعادة الاتصال'), seconds: 60);
    await _shot('chat-unreachable');
    await _tapFinder(find.byTooltip('معلومات الجهة'));
    await _settle(500);
    await _shot('chat-info');
    await tester.tapAt(const Offset(10, 10));
    await _settle(500);
    await _back();
    await _settle();
    await _back();
    await _settle();

    // ---------- UC-10: السجل ----------
    await _tapFinder(find.byTooltip('السجل'));
    await _waitFor(find.text('كل العمليات'));
    await _waitFor(find.byType(ListTile));
    await _shot('audit');
    await _pickDropdown('كل العمليات', 'إنشاء حاوية');
    await _waitFor(find.textContaining('SHA-256'));
    await _shot('audit-filtered');
    await _tapFinder(find.byTooltip('تصدير CSV'));
    await _settle();
    expect(exported.last.$2, 'alharis_audit.csv');
    await _back();
    await _settle();

    final ops = {
      for (final e in (await tester.runAsync(AuditService.list))!)
        e.operationType,
    };
    for (final op in [
      'KEY_GENERATE',
      'KEY_IMPORT',
      'KEY_DELETE',
      'KEY_PASSWORD_CHANGE',
      'MSG_ENCRYPT',
      'MSG_DECRYPT',
      'STEGO_EMBED',
      'STEGO_EXTRACT',
      'CONTAINER_CREATE',
      'CONTAINER_OPEN',
      'CHAT_SESSION',
      'UNLOCK',
    ]) {
      expect(ops, contains(op), reason: 'لم تُسجَّل العملية $op');
    }
    final csv = (await tester.runAsync(AuditService.csv))!;
    for (final leak in [secretText, 'سر داخل صورة', _password]) {
      expect(csv, isNot(contains(leak)), reason: 'FR-30');
    }

    // ---------- الإعدادات والثيم ----------
    await _tapFinder(find.byTooltip('الإعدادات'));
    await _waitFor(find.text('قفل الآن'));
    await _shot('settings');
    await _pickDropdown('5 دقائق', '15 دقيقة');
    expect(AppSession.instance.lockMinutes, 15);
    await _pickDropdown('فاتح', 'داكن');
    await _settle(500);
    expect(AppSession.instance.themeMode.value, ThemeMode.dark);
    await _shot('settings-dark');
    await _back();
    await _settle();

    await _section('الرئيسية');
    await _settle();
    await _shot('home-dark');
    await _section('المفاتيح');
    await _settle();
    await _tap('مفاتيحي');
    await _settle();
    await _shot('keys-dark');
    await _section('الرسائل');
    await _settle();
    await _tap('فك');
    await _settle();
    _type('الرسالة المشفّرة', armored);
    await _tap('فك الرسالة');
    await _waitFor(find.text('التوقيع سليم'));
    await _shot('msg-decrypted-dark');

    // ---------- الشاشة العريضة ----------
    _size(_desktop);
    await _settle(500);
    await _section('الرئيسية');
    await _settle();
    if (!Platform.isAndroid) {
      expect(find.byType(NavigationRail), findsOneWidget);
    }
    await _shot('wide-home-dark');
    AppSession.instance.setThemeMode(ThemeMode.light);
    await _settle(500);
    await _shot('wide-home');
    await _section('المفاتيح');
    await _settle();
    await _shot('wide-keys');
    await _section('الرسائل');
    await _settle();
    await _shot('wide-messages');
    await _section('الإخفاء');
    await _settle();
    await _shot('wide-stego');
    await _section('الحاويات');
    await _settle();
    await _shot('wide-containers');
    _size(_phone);
    await _settle(500);

    // ---------- القفل، ثم حذف المفتاح المفتوح ----------
    await _tapFinder(find.byTooltip('قفل'));
    await _waitFor(find.text('فتح'));
    expect(AppSession.instance.isUnlocked, isFalse);
    await _shot('locked');
    // القفل يغلق النقل كله (FR-32).
    // إغلاق QUIC يكتمل في الخلفية؛ أطول زمن مقيس لتحرير المقابس 8.2 ثانية.
    if (Platform.isWindows) {
      final left = await tester.runAsync(() async {
        final limit = DateTime.now().add(const Duration(seconds: 15));
        var sockets = await _udpSockets();
        while (sockets != 0 && DateTime.now().isBefore(limit)) {
          await Future<void>.delayed(const Duration(milliseconds: 500));
          sockets = await _udpSockets();
        }
        return sockets;
      });
      expect(left, 0, reason: 'مقبس بعد القفل');
    }
    _type('كلمة المرور', _password);
    await _tap('فتح');
    await _waitFor(find.byType(NavigationBar));

    await _section('المفاتيح');
    await _settle();
    await _tap('مفاتيحي');
    await _settle();
    await _tapFinder(find.byTooltip('المزيد'));
    await _tap('حذف المفتاح');
    await _waitFor(find.textContaining('فستُقفل الجلسة'));
    await _tap('حذف المفتاح', last: true);
    await _waitFor(find.text('إنشاء المفتاح'));
    expect(AppSession.instance.isUnlocked, isFalse);

    // ---------- تنظيف ----------
    debugPickFiles = null;
    debugExport = null;
    await tester.runAsync(() async {
      final out = await outputDirectory();
      final created = await out.list(recursive: true).toList();
      for (final e in created.reversed) {
        if (!outputsBefore.contains(e.path) && await e.exists()) {
          await e.delete(recursive: true);
        }
      }
      await ChatService.instance.stop();
      await initStore(dbPath: ':memory:');
      await temp.delete(recursive: true);
    });
  }, timeout: const Timeout(Duration(minutes: 15)));
}
