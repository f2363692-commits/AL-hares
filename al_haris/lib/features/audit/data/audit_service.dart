import '../../../src/rust/api/audit.dart' as api;

export '../../../src/rust/api/audit.dart' show AuditEntry, HomeStats;

/// وصول السجل إلى النواة.
class AuditService {
  /// أنواع العمليات كما في السجل، مع تسمية عربية للعرض.
  static const operations = {
    'KEY_GENERATE': 'إنشاء مفتاح',
    'KEY_IMPORT': 'استيراد مفتاح',
    'KEY_DELETE': 'حذف مفتاح',
    'KEY_PASSWORD_CHANGE': 'تغيير كلمة المرور',
    'MSG_ENCRYPT': 'تشفير رسالة',
    'MSG_DECRYPT': 'فك رسالة',
    'STEGO_EMBED': 'إخفاء',
    'STEGO_EXTRACT': 'استخراج',
    'CONTAINER_CREATE': 'إنشاء حاوية',
    'CONTAINER_OPEN': 'فتح حاوية',
    'CHAT_SESSION': 'جلسة محادثة',
    'CHAT_REJECT': 'رفض في المحادثة',
    'UNLOCK': 'فتح الجلسة',
  };

  static String label(String op) => operations[op] ?? op;

  static String? _start(DateTime? date) => date == null ? null : _iso(date);

  /// نهاية اليوم المحدد ضمن الفلتر.
  static String? _end(DateTime? date) =>
      date == null ? null : _iso(date.add(const Duration(days: 1)));

  static String _iso(DateTime date) =>
      DateTime(date.year, date.month, date.day).toUtc().toIso8601String();

  static Future<List<api.AuditEntry>> list({
    String? op,
    DateTime? from,
    DateTime? to,
  }) => api.auditList(op: op, from: _start(from), to: _end(to));

  static Future<String> csv({String? op, DateTime? from, DateTime? to}) =>
      api.auditCsv(op: op, from: _start(from), to: _end(to));

  static Future<api.HomeStats> homeStats() => api.homeStats();
}
