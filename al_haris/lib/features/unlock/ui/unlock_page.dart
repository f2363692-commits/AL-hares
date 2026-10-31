import 'package:flutter/material.dart';

import '../../../core/utils/ui_helpers.dart';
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
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Icon(
                  Icons.shield_outlined,
                  size: 64,
                  color: Theme.of(context).colorScheme.primary,
                ),
                const SizedBox(height: 12),
                Text(
                  'الحارس',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.headlineMedium,
                ),
                const SizedBox(height: 24),
                if (hasIdentity) ..._unlockForm() else ..._firstRun(),
              ],
            ),
          ),
        ),
      ),
    );
  }

  List<Widget> _unlockForm() => [
    TextField(
      controller: _password,
      obscureText: true,
      autofocus: true,
      // readOnly بدل enabled حتى لا يفقد الحقل تركيزه أثناء التحقق.
      readOnly: _busy,
      onSubmitted: (_) => _unlock(),
      decoration: InputDecoration(
        labelText: 'كلمة المرور',
        border: const OutlineInputBorder(),
        errorText: _error,
      ),
    ),
    const SizedBox(height: 16),
    FilledButton(
      onPressed: _busy ? null : _unlock,
      child: _busy
          ? const SizedBox.square(
              dimension: 20,
              child: CircularProgressIndicator(strokeWidth: 2),
            )
          : const Text('فتح'),
    ),
  ];

  List<Widget> _firstRun() => [
    const Text(
      'أنشئ مفتاحك الأول للبدء. كلمة المرور لا يمكن استرجاعها إن نُسيت.',
      textAlign: TextAlign.center,
    ),
    const SizedBox(height: 16),
    CreateKeyForm(onCreated: () => setState(() {})),
  ];
}
