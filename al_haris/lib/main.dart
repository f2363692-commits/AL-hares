import 'package:al_haris/src/rust/api/system.dart';
import 'package:al_haris/src/rust/frb_generated.dart';
import 'package:flutter/material.dart';

Future<void> main() async {
  await RustLib.init();
  runApp(MaterialApp(home: Scaffold(body: Center(child: Text(coreVersion())))));
}
