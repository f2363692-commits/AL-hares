import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';

import 'app.dart';
import 'core/session/app_session.dart';
import 'core/utils/files.dart';
import 'src/rust/api/system.dart';
import 'src/rust/frb_generated.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await RustLib.init();
  final dir = await getApplicationSupportDirectory();
  await initStore(dbPath: '${dir.path}${Platform.pathSeparator}alharis.db');
  AppSession.instance.loadSettings();
  // لا تبقى نسخ صريحة من الملفات المختارة بعد قفل الجلسة.
  AppSession.instance.addLockHook(() => unawaited(clearTemporaryCopies()));
  runApp(const HarisApp());
}
