import 'package:al_haris/src/rust/api/system.dart' as api;

/// وصول الصفحة الرئيسية إلى النواة.
class HomeService {
  static String coreVersion() => api.coreVersion();
}
