import '../../../src/rust/api/contacts.dart' as contacts;
import '../../../src/rust/api/keys.dart' as keys;

export '../../../src/rust/api/contacts.dart' show ContactInfo, KeyPreview;
export '../../../src/rust/api/keys.dart' show KeyInfo;

/// وصول صفحات المفاتيح وجهات الاتصال إلى النواة.
class KeysService {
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

  static Future<contacts.ContactInfo> importContact(String name, String pem) =>
      contacts.importContact(name: name, pem: pem);

  static Future<List<contacts.ContactInfo>> listContacts() =>
      contacts.listContacts();

  static Future<void> markVerified(int id) =>
      contacts.markVerified(contactId: id);

  static Future<void> deleteContact(int id) =>
      contacts.deleteContact(contactId: id);
}
