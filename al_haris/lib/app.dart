import 'dart:ui' show AppExitResponse;

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'core/session/app_session.dart';
import 'core/theme/app_theme.dart';
import 'features/home/ui/shell_page.dart';
import 'features/unlock/ui/unlock_page.dart';

class HarisApp extends StatefulWidget {
  const HarisApp({super.key});

  @override
  State<HarisApp> createState() => _HarisAppState();
}

class _HarisAppState extends State<HarisApp> {
  static final _navigator = GlobalKey<NavigatorState>();

  final _session = AppSession.instance;
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    // محو المفاتيح عند الإغلاق أو طول الغياب في الخلفية (FR-32).
    _lifecycle = AppLifecycleListener(
      onExitRequested: () async {
        await _session.lockForExit();
        return AppExitResponse.exit;
      },
      onDetach: _session.lock,
      onHide: _session.noteLeft,
      onPause: _session.noteLeft,
      onResume: _session.noteReturned,
    );
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final session = _session;
    // كل لمس يعيد تصفير مؤقت القفل التلقائي (FR-32).
    return Listener(
      behavior: HitTestBehavior.translucent,
      onPointerDown: (_) => session.touch(),
      child: ValueListenableBuilder(
        valueListenable: session.themeMode,
        builder: (context, mode, _) => MaterialApp(
          navigatorKey: _navigator,
          title: 'الحارس',
          debugShowCheckedModeBanner: false,
          locale: const Locale('ar'),
          supportedLocales: const [Locale('ar')],
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
          theme: AppTheme.light,
          darkTheme: AppTheme.dark,
          themeMode: mode,
          home: ListenableBuilder(
            listenable: session,
            builder: (context, _) {
              // عند القفل تُغلق كل الصفحات المفتوحة فوق الهيكل.
              if (!session.isUnlocked) {
                WidgetsBinding.instance.addPostFrameCallback((_) {
                  _navigator.currentState?.popUntil((r) => r.isFirst);
                });
                return const UnlockPage();
              }
              return const ShellPage();
            },
          ),
        ),
      ),
    );
  }
}
