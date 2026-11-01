import 'package:al_haris/core/session/app_session.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('FR-32: حد القفل بعد الغياب', () {
    const five = 5;
    expect(
      AppSession.shouldLockAfter(const Duration(minutes: 4, seconds: 59), five),
      isFalse,
    );
    expect(
      AppSession.shouldLockAfter(const Duration(minutes: 5), five),
      isTrue,
    );
    expect(AppSession.shouldLockAfter(const Duration(hours: 1), five), isTrue);
  });
}
