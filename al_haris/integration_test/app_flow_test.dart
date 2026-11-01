import 'dart:io';
import 'dart:typed_data';

import 'package:al_haris/app.dart';
import 'package:al_haris/core/session/app_session.dart';
import 'package:al_haris/core/utils/ui_helpers.dart';
import 'package:al_haris/core/widgets/protection_picker.dart';
import 'package:al_haris/features/audit/data/audit_service.dart';
import 'package:al_haris/features/containers/data/containers_service.dart';
import 'package:al_haris/features/keys/data/keys_service.dart';
import 'package:al_haris/features/keys/ui/create_key_form.dart';
import 'package:al_haris/features/messaging/data/messaging_service.dart'
    hide ContactInfo;
import 'package:al_haris/features/stego/data/stego_service.dart';
import 'package:al_haris/features/unlock/data/unlock_service.dart';
import 'package:al_haris/src/rust/api/system.dart';
import 'package:al_haris/src/rust/frb_generated.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

const _password = 'password1';

/// ينتظر حتى يظهر العنصر (عمليات RSA تستغرق وقتًا على خيط النواة).
Future<void> waitFor(WidgetTester tester, Finder finder) async {
  for (var i = 0; i < 300; i++) {
    await tester.pump(const Duration(milliseconds: 100));
    if (finder.evaluate().isNotEmpty) return;
  }
  final shown = find
      .byType(Text)
      .evaluate()
      .map((e) => (e.widget as Text).data)
      .join(' | ');
  throw TestFailure('لم يظهر: $finder\nالظاهر: $shown');
}

Future<void> main() async {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  setUpAll(() async {
    await RustLib.init();
    final dir = await Directory.systemTemp.createTemp('alharis_it');
    await initStore(dbPath: '${dir.path}${Platform.pathSeparator}test.db');
  });

  testWidgets('إنشاء الهوية ثم القفل والفتح', (tester) async {
    await tester.pumpWidget(const HarisApp());
    await tester.pumpAndSettle();

    // أول تشغيل: نموذج إنشاء المفتاح.
    expect(find.byType(CreateKeyForm), findsOneWidget);
    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'مختبِر');
    await tester.enterText(fields.at(1), _password);
    await tester.enterText(fields.at(2), _password);
    await tester.tap(find.text('إنشاء المفتاح'));

    // بعد الإنشاء: شاشة كلمة المرور.
    final passwordField = find.byType(TextField);
    await waitFor(tester, find.text('فتح'));

    // كلمة خاطئة تُظهر رسالة عربية.
    tester.widget<TextField>(passwordField).controller!.text = 'wrong-password';
    await tester.tap(find.text('فتح'));
    await waitFor(tester, find.text('كلمة المرور خاطئة'));
    expect(AppSession.instance.isUnlocked, isFalse);

    // كلمة صحيحة تفتح الهيكل العام.
    tester.widget<TextField>(passwordField).controller!.text = _password;
    await tester.tap(find.text('فتح'));
    await waitFor(
      tester,
      find.byWidgetPredicate((w) => w is NavigationBar || w is NavigationRail),
    );
    expect(AppSession.instance.isUnlocked, isTrue);

    // صفحة المفاتيح تعرض البصمة بأربع مجموعات hex متتالية.
    await tester.tap(find.text('المفاتيح').last);
    await tester.pumpAndSettle();
    await waitFor(tester, find.text('مختبِر'));
    expect(find.text('أساسي'), findsOneWidget);

    // القفل يعيد إلى شاشة الفتح (FR-32).
    await tester.tap(find.byTooltip('قفل'));
    await tester.pumpAndSettle();
    expect(find.text('فتح'), findsOneWidget);
    expect(AppSession.instance.isUnlocked, isFalse);
  });

  testWidgets('FR-32: القفل عند الغياب في الخلفية والإغلاق', (tester) async {
    final session = AppSession.instance;
    final binding = tester.binding;
    var now = DateTime(2026, 11, 1, 12);
    session.clock = () => now;
    addTearDown(() => session.clock = DateTime.now);
    await tester.pumpWidget(const HarisApp());

    void goToBackground() {
      binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    }

    void comeBack() {
      binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    }

    await tester.runAsync(() => UnlockService.unlock(_password));
    await tester.pump();
    expect(session.isUnlocked, isTrue);

    // غياب أقل من المدة: تبقى الجلسة مفتوحة.
    goToBackground();
    now = now.add(const Duration(minutes: 4));
    comeBack();
    expect(session.isUnlocked, isTrue);

    // غياب يبلغ المدة: تُقفل عند العودة.
    goToBackground();
    now = now.add(const Duration(minutes: 5));
    expect(session.isUnlocked, isTrue, reason: 'يُفحص عند العودة');
    comeBack();
    expect(session.isUnlocked, isFalse);

    // طلب الإغلاق يمحو المفتاح قبل الخروج.
    await tester.runAsync(() => UnlockService.unlock(_password));
    expect(session.isUnlocked, isTrue);
    await tester.runAsync(session.lockForExit);
    expect(session.isUnlocked, isFalse);

    // فصل المحرك يقفل كذلك.
    await tester.runAsync(() => UnlockService.unlock(_password));
    expect(session.isUnlocked, isTrue);
    goToBackground();
    binding.handleAppLifecycleStateChanged(AppLifecycleState.detached);
    expect(session.isUnlocked, isFalse);
    // إعادة حالة دورة الحياة للاختبارات التالية.
    binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();
  });

  testWidgets('تشفير رسالة وفكها عبر الجسر مع رفض التعديل', (tester) async {
    await tester.runAsync(() async {
      await UnlockService.unlock(_password);
      final me = (await KeysService.listKeys()).first;
      final pem = await KeysService.exportPublic(me.keyId);
      final contact = (await KeysService.importContact('أنا', pem)).contact!;
      expect(contact.fingerprint, me.fingerprint);

      // UC-02 4b: بلا تأكيد لا يتغير شيء، وبعد التأكيد يتغير الاسم فقط.
      final duplicate = await KeysService.importContact('مكرر', pem);
      expect(duplicate.contact, isNull);
      expect(duplicate.duplicateOf!.displayName, 'أنا');
      final renamed = await KeysService.importContact(
        'أنا الجديد',
        pem,
        renameExisting: true,
      );
      expect(renamed.contact!.contactId, contact.contactId);
      expect(renamed.contact!.displayName, 'أنا الجديد');
      await KeysService.importContact('أنا', pem, renameExisting: true);

      const text = 'رسالة سرية 🌙';
      final armored = await MessagingService.encrypt(text, [contact.contactId]);
      expect(armored, startsWith('ALHARIS1.'));
      final opened = await MessagingService.decrypt(armored);
      expect(opened.text, text);
      expect(opened.senderName, 'أنا');
      expect(opened.senderVerified, isFalse);

      final i = armored.length - 10;
      final flipped = armored[i] == 'A' ? 'B' : 'A';
      final tampered = armored.replaceRange(i, i + 1, flipped);
      Object? rejected;
      try {
        await MessagingService.decrypt(tampered);
      } catch (e) {
        rejected = e;
      }
      expect(errorText(rejected!), 'توقيع غير صالح');
      AppSession.instance.lock();
    });
  });

  testWidgets('حاوية بكلمة مرور: إنشاء وفتح بمطابقة كاملة', (tester) async {
    await tester.runAsync(() async {
      final sep = Platform.pathSeparator;
      final source = await Directory.systemTemp.createTemp('alharis_src');
      final name = 'it_${DateTime.now().microsecondsSinceEpoch}';
      final folder = Directory('${source.path}$sep$name');
      await Directory('${folder.path}${sep}sub').create(recursive: true);
      final bytes = List<int>.generate(70000, (i) => i % 251);
      await File('${folder.path}${sep}sub${sep}a.bin').writeAsBytes(bytes);

      final protection = ProtectionController();
      protection.password.text = _password;
      protection.confirm.text = _password;
      final out = await ContainersService.create(
        [folder.path],
        name,
        protection,
      );

      Object? rejected;
      try {
        await ContainersService.open(out, password: 'bad-password');
      } catch (e) {
        rejected = e;
      }
      expect(errorText(rejected!), 'البيانات معدّلة أو كلمة مرور خاطئة');

      final (target, files) = await ContainersService.open(
        out,
        password: _password,
      );
      final restored = Directory('$target$sep$name');
      try {
        expect(files, ['$name/sub/a.bin']);
        expect(
          await File('${restored.path}${sep}sub${sep}a.bin').readAsBytes(),
          bytes,
        );
        expect(File('$out.tmp').existsSync(), isFalse);
      } finally {
        await restored.delete(recursive: true);
        // حذف الأصل يرفض كلمة خاطئة ولا يمس الملفات (FR-25).
        await expectLater(
          ContainersService.deleteSources(out, 'bad-password', [folder.path]),
          throwsA(anything),
        );
        expect(folder.existsSync(), isTrue);
        await ContainersService.deleteSources(out, _password, [folder.path]);
        expect(folder.existsSync(), isFalse);
        await File(out).delete();
        await source.delete(recursive: true);
      }
    });
  });

  testWidgets('الإخفاء: نص وملف عبر الجسر مع استخراج مطابق', (tester) async {
    await tester.runAsync(() async {
      final protection = ProtectionController();
      protection.password.text = _password;
      protection.confirm.text = _password;

      // نص في نص غطاء.
      final hidden = await StegoService.hideInText(
        'غطاء بريء',
        'السر',
        protection,
      );
      final fromText = await StegoService.extractText(
        hidden,
        password: _password,
      );
      expect(fromText.text, 'السر');

      // ملف WAV صالح بلا مكتبة: ترويسة PCM 16-bit ثم عيّنات صامتة.
      final sep = Platform.pathSeparator;
      final temp = await Directory.systemTemp.createTemp('alharis_stego');
      final carrier = File('${temp.path}${sep}c.wav');
      await carrier.writeAsBytes(_silentWav(40000));
      final secret = File('${temp.path}${sep}secret.bin');
      final bytes = List<int>.generate(1000, (i) => i % 256);
      await secret.writeAsBytes(bytes);

      expect(
        await StegoService.capacity(carrier.path, CarrierKind.wav),
        greaterThan(1000),
      );
      final (out, metrics) = await StegoService.hide(
        carrierPath: carrier.path,
        kind: CarrierKind.wav,
        filePath: secret.path,
        protection: protection,
      );
      expect(metrics.ber, 0);
      expect(metrics.psnr, greaterThan(40));
      expect(metrics.ssim, isNull);

      final extracted = await StegoService.extractFile(
        out,
        password: _password,
      );
      expect(extracted.name, 'secret.bin');
      try {
        expect(await File(extracted.savedPath!).readAsBytes(), bytes);
      } finally {
        await File(extracted.savedPath!).delete();
        await File(out).delete();
        await temp.delete(recursive: true);
      }
    });
  });

  testWidgets('صيغة QR والسجل والإعدادات والرئيسية', (tester) async {
    await tester.runAsync(() async {
      final payload = KeysService.qrPayload('abc', 'PEM\nLINE');
      expect(KeysService.parseQr(payload), ('abc', 'PEM\nLINE'));
      expect(KeysService.parseQr('hello'), isNull);

      // العمليات السابقة في هذا الملف مسجَّلة، بلا أي محتوى صريح.
      final all = await AuditService.list();
      expect(all, isNotEmpty);
      final unlocks = await AuditService.list(op: 'UNLOCK');
      expect(unlocks.every((e) => e.operationType == 'UNLOCK'), isTrue);
      final csv = await AuditService.csv();
      expect(csv, startsWith('occurred_at,operation_type,status,file_sha256'));
      expect(csv, isNot(contains('رسالة سرية')));
      final none = await AuditService.list(from: DateTime(2999));
      expect(none, isEmpty);

      final stats = await AuditService.homeStats();
      expect(stats.keyCount, 1);
      expect(stats.recent.length, 5);
    });

    AppSession.instance.setLockMinutes(15);
    expect(AppSession.instance.lockMinutes, 15);
    AppSession.instance.setThemeMode(ThemeMode.dark);
    AppSession.instance.loadSettings();
    expect(AppSession.instance.themeMode.value, ThemeMode.dark);
    AppSession.instance.setThemeMode(ThemeMode.system);
  });
}

List<int> _silentWav(int samples) {
  final data = samples * 2;
  final header = ByteData(44);
  void tag(int at, String s) =>
      header.buffer.asUint8List().setAll(at, s.codeUnits);
  tag(0, 'RIFF');
  header.setUint32(4, 36 + data, Endian.little);
  tag(8, 'WAVEfmt ');
  header.setUint32(16, 16, Endian.little);
  header.setUint16(20, 1, Endian.little);
  header.setUint16(22, 1, Endian.little);
  header.setUint32(24, 8000, Endian.little);
  header.setUint32(28, 16000, Endian.little);
  header.setUint16(32, 2, Endian.little);
  header.setUint16(34, 16, Endian.little);
  tag(36, 'data');
  header.setUint32(40, data, Endian.little);
  return [...header.buffer.asUint8List(), ...List<int>.filled(data, 0)];
}
