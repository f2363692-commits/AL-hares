import '../../../core/session/app_session.dart';
import '../../../src/rust/api/contacts.dart' as contacts;
import '../../../src/rust/api/keys.dart' as keys;
import '../../../src/rust/api/session.dart' as session;

export '../../../src/rust/api/contacts.dart'
    show ContactInfo, ImportResult, KeyPreview;
export '../../../src/rust/api/keys.dart' show KeyInfo;
export '../../../src/rust/api/session.dart' show UnlockedKey;

/// وصول صفحات المفاتيح وجهات الاتصال إلى النواة.
class KeysService {
  /// صيغة QR: البادئة ثم عنوان الاتصال ثم سطر جديد ثم المفتاح العام (FR-06).
  static const qrPrefix = 'ALHPUB1:';

  static String qrPayload(String endpoint, String pem) =>
      '$qrPrefix$endpoint\n$pem';

  /// يعيد (عنوان الاتصال، المفتاح) من نص QR، أو null إن لم يكن بالصيغة.
  static (String, String)? parseQr(String text) {
    final trimmed = text.trim();
    if (!trimmed.startsWith(qrPrefix)) return null;
    final newline = trimmed.indexOf('\n');
    if (newline < 0) return null;
    return (
      trimmed.substring(qrPrefix.length, newline).trim(),
      trimmed.substring(newline + 1),
    );
  }

  /// رقم المفتاح المفتوح في الجلسة الحالية.
  static int sessionKeyId() =>
      session.unlockedKeyId(key: AppSession.instance.requireKey);

  /// فتح مفتاح غير مفتاح الجلسة لعملية واحدة؛ على المستدعي dispose بعدها.
  static Future<session.UnlockedKey> unlockKey(int id, String password) =>
      session.unlockKey(keyId: id, password: password);

  /// هل هذا هو المفتاح المفتوح في الجلسة الحالية؟
  static bool isSessionKey(int id) {
    final key = AppSession.instance.key;
    return key != null && session.unlockedKeyId(key: key) == id;
  }

  static Future<keys.KeyInfo> createIdentity(
    String owner,
    int bits,
    String password,
  ) => keys.createIdentity(ownerName: owner, bits: bits, password: password);

  static Future<List<keys.KeyInfo>> listKeys() => keys.listMyKeys();

  static Future<void> setPrimary(int id) => keys.setPrimary(keyId: id);

  static Future<void> deleteKey(int id) => keys.deleteKey(keyId: id);

  static Future<void> changePassword(int id, String old, String next) =>
      keys.changeKeyPassword(keyId: id, old: old, new_: next);

  static Future<String> exportPublic(int id) => keys.exportPublicPem(keyId: id);

  static contacts.KeyPreview inspect(String pem) =>
      contacts.inspectPublicKey(pem: pem);

  static Future<contacts.ImportResult> importContact(
    String name,
    String pem, {
    bool renameExisting = false,
  }) => contacts.importContact(
    name: name,
    pem: pem,
    renameExisting: renameExisting,
  );

  static Future<List<contacts.ContactInfo>> listContacts() =>
      contacts.listContacts();

  static Future<void> markVerified(int id) =>
      contacts.markVerified(contactId: id);

  static Future<void> deleteContact(int id) =>
      contacts.deleteContact(contactId: id);
}
