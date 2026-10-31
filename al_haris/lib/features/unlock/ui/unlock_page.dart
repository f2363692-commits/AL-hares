import 'package:flutter/material.dart';

import '../../../core/utils/ui_helpers.dart';
import '../../../core/widgets/ui_kit.dart';
import '../../keys/ui/create_key_form.dart';
import '../data/unlock_service.dart';

/// شاشة الفتح: كلمة المرور إن وُجدت هوية، وإلا إنشاء أول مفتاح.
class UnlockPage extends StatefulWidget {
  const UnlockPage({super.key});

  @override
  State<UnlockPage> createState() => _UnlockPageState();
}

class _UnlockPageState extends State<UnlockPage> {
  final _password = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  Future<void> _unlock() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await UnlockService.unlock(_password.text);
    } catch (e) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = errorText(e);
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final hasIdentity = UnlockService.hasIdentity();
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 400),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Center(child: SealMark(size: 88)),
                  const SizedBox(height: 16),
                  Text(
                    'الحارس',
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 28),
                  if (hasIdentity) ..._unlockForm() else ..._firstRun(),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  List<Widget> _unlockForm() => [
    PasswordField(
      controller: _password,
      label: 'كلمة المرور',
      autofocus: true,
      // readOnly بدل enabled حتى لا يفقد الحقل تركيزه أثناء التحقق.
      readOnly: _busy,
      errorText: _error,
      onSubmitted: (_) => _unlock(),
    ),
    const SizedBox(height: 16),
    BusyButton(label: 'فتح', onPressed: _unlock, busy: _busy),
  ];

  List<Widget> _firstRun() => [
    const Text(
      'أنشئ مفتاحك الأول للبدء. كلمة المرور لا يمكن استرجاعها إن نسيتها.',
      textAlign: TextAlign.center,
    ),
    const SizedBox(height: 20),
    CreateKeyForm(onCreated: () => setState(() {})),
  ];
}
