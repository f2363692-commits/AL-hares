import 'package:flutter_rust_bridge/flutter_rust_bridge_for_generated.dart'
    show Int64List;

import '../../../core/session/app_session.dart';
import '../../../src/rust/api/contacts.dart' as contacts;
import '../../../src/rust/api/messaging.dart' as api;
import '../../../src/rust/api/session.dart' show UnlockedKey;

export '../../../src/rust/api/contacts.dart' show ContactInfo;
export '../../../src/rust/api/messaging.dart'
    show DecryptedMessage, MessageSender;

/// وصول صفحة الرسائل إلى النواة.
class MessagingService {
  static Future<List<contacts.ContactInfo>> listContacts() =>
      contacts.listContacts();

  /// التوقيع والفك بمفتاح الجلسة ما لم يُحدَّد مفتاح آخر.
  static Future<String> encrypt(
    String text,
    List<int> recipients, {
    UnlockedKey? key,
  }) => api.encryptMessage(
    key: key ?? AppSession.instance.requireKey,
    text: text,
    recipientContactIds: Int64List.fromList(recipients),
  );

  static Future<api.DecryptedMessage> decrypt(
    String armored, {
    UnlockedKey? key,
  }) => api.decryptMessage(
    key: key ?? AppSession.instance.requireKey,
    armored: armored,
  );

  /// مفاتيحي بين مستلمي الظرف؛ null إن كانت صيغته غير صالحة.
  static List<int>? myRecipientKeys(String armored) {
    try {
      return [
        for (final id in api.myRecipientKeys(armored: armored)) id.toInt(),
      ];
    } catch (_) {
      return null;
    }
  }

  /// المرسل المذكور في الظرف؛ null إن كانت صيغته غير صالحة.
  static api.MessageSender? senderOf(String armored) {
    try {
      return api.messageSender(armored: armored);
    } catch (_) {
      return null;
    }
  }

  /// رفض مسجَّل لمفتاح عام مختار لا يطابق مرسل الظرف؛ يرمي سبب الرفض.
  static Future<void> rejectWrongSender() => api.rejectWrongSender();

  /// رفض مسجَّل لظرف ليس موجهًا لأي من مفاتيحي؛ يرمي سبب الرفض.
  static Future<void> rejectNotForMe() => api.rejectNotForMe();
}
