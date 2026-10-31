import 'package:flutter/material.dart';

import '../data/home_service.dart';

class HomePage extends StatelessWidget {
  const HomePage({super.key, required this.onNavigate});

  /// الانتقال إلى قسم آخر في الهيكل العام.
  final ValueChanged<int> onNavigate;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Text('النواة متصلة — الإصدار ${HomeService.coreVersion()}'),
    );
  }
}
