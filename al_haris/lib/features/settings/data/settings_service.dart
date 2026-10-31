import '../../../src/rust/api/system.dart' as api;

/// الإعدادات المحفوظة في جدول setting.
class SettingsService {
  static const languageKey = 'language';

  static String language() => api.getSetting(name: languageKey) ?? 'ar';

  static void setLanguage(String value) =>
      api.setSetting(name: languageKey, value: value);
}
