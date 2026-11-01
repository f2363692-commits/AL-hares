import 'dart:async';

import 'package:flutter/material.dart';

import '../../src/rust/api/session.dart';
import '../../src/rust/api/system.dart' as api;

/// حالة الجلسة: المفتاح المفتوح ومؤقت القفل التلقائي (FR-32).
class AppSession extends ChangeNotifier {
  AppSession._();
  static final AppSession instance = AppSession._();

  static const defaultLockMinutes = 5;
  static const lockSetting = 'lock_timeout';
  static const themeSetting = 'theme_mode';

  /// الثيم المختار؛ يُقرأ من الإعدادات عند البدء (FR-33).
  final ValueNotifier<ThemeMode> themeMode = ValueNotifier(ThemeMode.system);

  void loadSettings() {
    themeMode.value = ThemeMode.values.firstWhere(
      (m) => m.name == api.getSetting(name: themeSetting),
      orElse: () => ThemeMode.system,
    );
  }

  void setThemeMode(ThemeMode mode) {
    api.setSetting(name: themeSetting, value: mode.name);
    themeMode.value = mode;
  }

  void setLockMinutes(int minutes) {
    api.setSetting(name: lockSetting, value: '$minutes');
    touch();
  }

  UnlockedKey? _key;
  Timer? _idleTimer;
  final List<Future<void> Function()> _onLock = [];
  Future<void> _lockWork = Future.value();
  DateTime? _leftAt;

  /// مصدر الوقت؛ يُستبدل في الاختبار لمحاكاة البقاء في الخلفية.
  @visibleForTesting
  DateTime Function() clock = DateTime.now;

  UnlockedKey? get key => _key;
  bool get isUnlocked => _key != null;

  /// مفتاح الجلسة الحالية؛ الصفحات الداخلية لا تعمل إلا بعد الفتح.
  UnlockedKey get requireKey => _key!;

  void open(UnlockedKey key) {
    _key = key;
    touch();
    notifyListeners();
  }

  /// عملية تُنفَّذ عند القفل (مثل إغلاق المحادثات ومحو النسخ المؤقتة).
  void addLockHook(Future<void> Function() hook) => _onLock.add(hook);

  void lock() {
    if (_key == null) return;
    _lockWork = Future.wait([for (final hook in _onLock) hook()]);
    _idleTimer?.cancel();
    _leftAt = null;
    _key!.dispose();
    _key = null;
    notifyListeners();
  }

  /// طلب إغلاق التطبيق: محو المفاتيح أولًا، ثم انتظار قصير لإغلاق المحادثات (FR-32).
  Future<void> lockForExit() async {
    lock();
    try {
      await _lockWork.timeout(const Duration(seconds: 3));
    } catch (_) {
      // الإغلاق لا يتعطل بسبب عملية تنظيف؛ المفاتيح مُحيت من الذاكرة.
    }
  }

  /// خرج التطبيق إلى الخلفية؛ قد لا يعمل المؤقت هناك على Android.
  void noteLeft() {
    if (_key != null) _leftAt ??= clock();
  }

  /// عاد التطبيق: يُقفل إن تجاوز الغياب مدة القفل.
  void noteReturned() {
    final left = _leftAt;
    _leftAt = null;
    if (left == null || _key == null) return;
    if (shouldLockAfter(clock().difference(left), lockMinutes)) {
      lock();
    } else {
      touch();
    }
  }

  /// هل تجاوز الغياب مدة القفل؟
  static bool shouldLockAfter(Duration away, int minutes) =>
      away >= Duration(minutes: minutes);

  int get lockMinutes =>
      int.tryParse(api.getSetting(name: lockSetting) ?? '') ??
      defaultLockMinutes;

  /// يعيد تصفير مؤقت الخمول مع كل لمس.
  void touch() {
    if (_key == null) return;
    _idleTimer?.cancel();
    _idleTimer = Timer(Duration(minutes: lockMinutes), lock);
  }
}
