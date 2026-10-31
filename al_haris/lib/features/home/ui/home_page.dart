import 'package:flutter/material.dart';

import '../data/home_service.dart';

class HomePage extends StatelessWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('الحارس')),
      body: Center(
        child: Text('النواة متصلة — الإصدار ${HomeService.coreVersion()}'),
      ),
    );
  }
}
