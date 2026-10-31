import 'dart:io';

import 'package:al_haris/app.dart';
import 'package:al_haris/core/session/app_session.dart';
import 'package:al_haris/core/utils/ui_helpers.dart';
import 'package:al_haris/core/widgets/protection_picker.dart';
import 'package:al_haris/features/containers/data/containers_service.dart';
import 'package:al_haris/features/keys/data/keys_service.dart';
import 'package:al_haris/features/keys/ui/create_key_form.dart';
import 'package:al_haris/features/messaging/data/messaging_service.dart'
    hide ContactInfo;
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
    await waitFor(tester, find.byType(NavigationBar));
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

  testWidgets('تشفير رسالة وفكها عبر الجسر مع رفض التعديل', (tester) async {
    await tester.runAsync(() async {
      await UnlockService.unlock(_password);
      final me = (await KeysService.listKeys()).first;
      final pem = await KeysService.exportPublic(me.keyId);
      final contact = await KeysService.importContact('أنا', pem);
      expect(contact.fingerprint, me.fingerprint);
      expect(() => KeysService.importContact('مكرر', pem), throwsA(anything));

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
        await File(out).delete();
        await source.delete(recursive: true);
      }
    });
  });
}
