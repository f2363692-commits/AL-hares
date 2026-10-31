import 'package:flutter_rust_bridge/flutter_rust_bridge_for_generated.dart'
    show Int64List;

import '../../../core/session/app_session.dart';
import '../../../src/rust/api/contacts.dart' as contacts;
import '../../../src/rust/api/messaging.dart' as api;

export '../../../src/rust/api/contacts.dart' show ContactInfo;
export '../../../src/rust/api/messaging.dart' show DecryptedMessage;

/// وصول صفحة الرسائل إلى النواة.
class MessagingService {
  static Future<List<contacts.ContactInfo>> listContacts() =>
      contacts.listContacts();

  static Future<String> encrypt(String text, List<int> recipients) =>
      api.encryptMessage(
        key: AppSession.instance.requireKey,
        text: text,
        recipientContactIds: Int64List.fromList(recipients),
      );

  static Future<api.DecryptedMessage> decrypt(String armored) =>
      api.decryptMessage(key: AppSession.instance.requireKey, armored: armored);
}
