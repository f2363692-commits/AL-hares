// اختبار شبكة حقيقي بين جهازين عبر iroh (مُرحّلات واكتشاف n0).
//
// يعمل فقط مع: --dart-define=E2E_ROLE=initiator|responder
// كل طرف يكتب عنوانه ومفتاحه العام في ملف، وينتظر ملف الطرف الآخر في E2E_DIR.
import 'dart:convert';
import 'dart:io';

import 'package:al_haris/core/session/app_session.dart';
import 'package:al_haris/features/audit/data/audit_service.dart';
import 'package:al_haris/features/chat/data/chat_service.dart';
import 'package:al_haris/features/keys/data/keys_service.dart' hide ContactInfo;
import 'package:al_haris/features/unlock/data/unlock_service.dart';
import 'package:al_haris/src/rust/api/system.dart';
import 'package:al_haris/src/rust/frb_generated.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:path_provider/path_provider.dart';

const _role = String.fromEnvironment('E2E_ROLE');
const _dirDefine = String.fromEnvironment('E2E_DIR');
const _password = 'password1';

Future<Directory> _exchangeDir() async {
  if (_dirDefine.isNotEmpty) return Directory(_dirDefine);
  return (await getExternalStorageDirectory())!;
}

Future<Map<String, dynamic>> _waitFor(File file) async {
  for (var i = 0; i < 300; i++) {
    if (await file.exists()) {
      final text = await file.readAsString();
      if (text.endsWith('}')) return jsonDecode(text) as Map<String, dynamic>;
    }
    await Future<void>.delayed(const Duration(seconds: 1));
  }
  throw TestFailure('لم يصل ملف الطرف الآخر: ${file.path}');
}

Future<void> main() async {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'محادثة حقيقية بين جهازين',
    skip: _role.isEmpty,
    (tester) async {
      await tester.runAsync(() async {
        await RustLib.init();
        final temp = await Directory.systemTemp.createTemp('alharis_e2e');
        await initStore(dbPath: '${temp.path}${Platform.pathSeparator}e2e.db');

        await KeysService.createIdentity('E2E-$_role', 2048, _password);
        await UnlockService.unlock(_password);
        final me = (await KeysService.listKeys()).first;
        final pem = await KeysService.exportPublic(me.keyId);

        final chat = ChatService.instance;
        final address = await chat.start();
        expect(address, await chat.myAddress());

        final dir = await _exchangeDir();
        final sep = Platform.pathSeparator;
        final other = _role == 'initiator' ? 'responder' : 'initiator';
        final mine = File('${dir.path}$sep$_role.json');
        await mine.writeAsString(jsonEncode({'addr': address, 'pem': pem}));
        debugPrint('E2E_READY $_role');

        final peer = await _waitFor(File('${dir.path}$sep$other.json'));

        // المستجيب لا يعرف المبادر بعد، فيجب أن يرفض أول اتصال ويسجله (FR-26).
        if (_role == 'responder') {
          var rejected = false;
          final sub = chat.events.listen((event) {
            if (event.kind == ChatEventKind.rejected) rejected = true;
          });
          for (var i = 0; i < 90 && !rejected; i++) {
            await Future<void>.delayed(const Duration(seconds: 1));
          }
          await sub.cancel();
          expect(rejected, isTrue, reason: 'لم يُرفض الطرف غير المعروف');
          final rejects = await AuditService.list(op: 'CHAT_REJECT');
          expect(rejects, isNotEmpty);
          debugPrint('E2E_REJECTED_UNKNOWN');
        }

        final imported = await KeysService.importContact(
          'peer',
          peer['pem'] as String,
        );
        final contact = imported.contact!;
        await KeysService.markVerified(contact.contactId);
        await chat.setEndpoint(contact.contactId, peer['addr'] as String);

        final received = <ChatMessage>[];
        chat.events.listen((event) async {
          if (event.kind == ChatEventKind.message) {
            received.add(event.message!);
            debugPrint('E2E_GOT ${event.message!.body} direct=${event.direct}');
            if (_role == 'responder' && event.message!.body == 'ping-سلام') {
              await chat.send(contact.contactId, 'pong-وعليكم');
            }
          }
        });

        if (_role == 'initiator') {
          // نشر العنوان عبر الاكتشاف قد يتأخر قليلًا عن بدء الطرف الآخر.
          Object? lastError;
          for (var i = 0; i < 14; i++) {
            try {
              await chat.connect(contact.contactId);
              lastError = null;
              break;
            } catch (e) {
              lastError = e;
              debugPrint('E2E_RETRY $e');
              await Future<void>.delayed(const Duration(seconds: 5));
            }
          }
          expect(lastError, isNull);
          await chat.send(contact.contactId, 'ping-سلام');
        }

        final expected = _role == 'initiator' ? 'pong-وعليكم' : 'ping-سلام';
        for (var i = 0; i < 240 && received.isEmpty; i++) {
          await Future<void>.delayed(const Duration(seconds: 1));
        }
        expect(received.map((m) => m.body), contains(expected));
        expect(received.first.verified, isTrue);

        // تبقى الرسائل محفوظة ومفكوكة، والمسار معروف.
        await Future<void>.delayed(const Duration(seconds: 3));
        final history = await chat.messages(contact.contactId);
        expect(history.map((m) => m.body), contains(expected));
        debugPrint(
          'E2E_DONE $_role path=${await chat.refreshPath(contact.contactId)}',
        );

        // المستجيب يُبقي الاتصال قليلًا حتى يتسلم المبادر الرد.
        await Future<void>.delayed(const Duration(seconds: 5));
        AppSession.instance.lock();
        await chat.stop();
        // Windows لا يسمح بحذف قاعدة مفتوحة.
        await initStore(dbPath: ':memory:');
        await temp.delete(recursive: true);
      });
    },
    timeout: const Timeout(Duration(minutes: 8)),
  );
}
