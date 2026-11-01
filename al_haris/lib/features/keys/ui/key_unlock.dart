import 'package:flutter/material.dart';

import '../../../core/session/app_session.dart';
import '../../../core/utils/ui_helpers.dart';
import '../../../core/widgets/ui_kit.dart';
import '../data/keys_service.dart';

/// ينفذ عملية بأحد مفاتيحي: مفتاح الجلسة مباشرة، وغيره بعد إدخال كلمة مروره،
/// ويُمحى من الذاكرة فور انتهاء العملية. يعيد null إن ألغى المستخدم.
Future<T?> runWithMyKey<T>(
  BuildContext context, {
  required int keyId,
  required String Function(String owner) prompt,
  required Future<T> Function(UnlockedKey key) action,
}) async {
  if (KeysService.isSessionKey(keyId)) {
    return action(AppSession.instance.requireKey);
  }
  final keys = await KeysService.listKeys();
  final owner = keys.firstWhere((k) => k.keyId == keyId).ownerName;
  if (!context.mounted) return null;
  final key = await showDialog<UnlockedKey>(
    context: context,
    barrierDismissible: false,
    builder: (_) => _KeyUnlockDialog(keyId: keyId, message: prompt(owner)),
  );
  if (key == null) return null;
  try {
    return await action(key);
  } finally {
    key.dispose();
  }
}

class _KeyUnlockDialog extends StatefulWidget {
  const _KeyUnlockDialog({required this.keyId, required this.message});

  final int keyId;
  final String message;

  @override
  State<_KeyUnlockDialog> createState() => _KeyUnlockDialogState();
}

class _KeyUnlockDialogState extends State<_KeyUnlockDialog> {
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
      final key = await KeysService.unlockKey(widget.keyId, _password.text);
      if (mounted) {
        Navigator.pop(context, key);
      } else {
        key.dispose();
      }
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
    return AlertDialog(
      title: const Text('كلمة مرور المفتاح'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(widget.message),
          const SizedBox(height: 16),
          PasswordField(
            controller: _password,
            label: 'كلمة مرور المفتاح',
            autofocus: true,
            readOnly: _busy,
            errorText: _error,
            onSubmitted: (_) => _unlock(),
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: _busy ? null : () => Navigator.pop(context),
          child: const Text('إلغاء'),
        ),
        BusyButton(label: 'فتح المفتاح', onPressed: _unlock, busy: _busy),
      ],
    );
  }
}
