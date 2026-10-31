import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../src/rust/api/session.dart';
import '../../src/rust/api/system.dart' as api;

/// حالة الجلسة: المفتاح المفتوح ومؤقت القفل التلقائي (FR-32).
class AppSession extends ChangeNotifier {
  AppSession._();
  static final AppSession instance = AppSession._();

  static const defaultLockMinutes = 5;
  static const lockSetting = 'lock_timeout';

  UnlockedKey? _key;
  Timer? _idleTimer;
  final List<VoidCallback> _onLock = [];

  UnlockedKey? get key => _key;
  bool get isUnlocked => _key != null;

  /// مفتاح الجلسة الحالية؛ الصفحات الداخلية لا تعمل إلا بعد الفتح.
  UnlockedKey get requireKey => _key!;

  void open(UnlockedKey key) {
    _key = key;
    touch();
    notifyListeners();
  }

  /// عملية تُنفَّذ قبل القفل (مثل إغلاق المحادثات).
  void addLockHook(VoidCallback hook) => _onLock.add(hook);

  void lock() {
    if (_key == null) return;
    for (final hook in _onLock) {
      hook();
    }
    _idleTimer?.cancel();
    _key!.dispose();
    _key = null;
    notifyListeners();
  }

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
