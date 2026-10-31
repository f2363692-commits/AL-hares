import 'package:flutter/material.dart';

/// ثيما التطبيق الفاتح والداكن.
class AppTheme {
  static const _seed = Color(0xFF0F4C5C);

  static ThemeData get light =>
      ThemeData(colorSchemeSeed: _seed, brightness: Brightness.light);

  static ThemeData get dark =>
      ThemeData(colorSchemeSeed: _seed, brightness: Brightness.dark);
}
