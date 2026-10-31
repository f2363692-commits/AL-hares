import '../../../core/session/app_session.dart';
import '../../../src/rust/api/session.dart' as api;

/// وصول شاشة الفتح إلى النواة.
class UnlockService {
  static bool hasIdentity() => api.hasIdentity();

  static Future<void> unlock(String password) async {
    final key = await api.unlockPrimary(password: password);
    AppSession.instance.open(key);
  }
}
