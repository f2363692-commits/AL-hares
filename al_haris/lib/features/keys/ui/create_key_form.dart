import 'package:flutter/material.dart';

import '../../../core/utils/ui_helpers.dart';
import '../data/keys_service.dart';

/// نموذج إنشاء مفتاح: كلمة المرور إلزامية (FR-01, FR-02).
class CreateKeyForm extends StatefulWidget {
  const CreateKeyForm({super.key, required this.onCreated});

  final VoidCallback onCreated;

  @override
  State<CreateKeyForm> createState() => _CreateKeyFormState();
}

class _CreateKeyFormState extends State<CreateKeyForm> {
  final _form = GlobalKey<FormState>();
  final _owner = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  int _bits = 2048;
  bool _busy = false;

  @override
  void dispose() {
    _owner.dispose();
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _create() async {
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    try {
      await KeysService.createIdentity(
        _owner.text.trim(),
        _bits,
        _password.text,
      );
      _owner.clear();
      _password.clear();
      _confirm.clear();
      if (mounted) showInfo(context, 'تم إنشاء المفتاح');
      widget.onCreated();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Form(
      key: _form,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          TextFormField(
            controller: _owner,
            enabled: !_busy,
            decoration: const InputDecoration(
              labelText: 'اسم المالك',
              border: OutlineInputBorder(),
            ),
            validator: (v) =>
                (v == null || v.trim().isEmpty) ? 'أدخل الاسم' : null,
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<int>(
            initialValue: _bits,
            decoration: const InputDecoration(
              labelText: 'طول المفتاح',
              border: OutlineInputBorder(),
            ),
            items: const [
              DropdownMenuItem(value: 2048, child: Text('2048 بت (افتراضي)')),
              DropdownMenuItem(value: 3072, child: Text('3072 بت')),
              DropdownMenuItem(value: 4096, child: Text('4096 بت (أبطأ)')),
            ],
            onChanged: _busy ? null : (v) => setState(() => _bits = v!),
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _password,
            enabled: !_busy,
            obscureText: true,
            decoration: const InputDecoration(
              labelText: 'كلمة المرور',
              border: OutlineInputBorder(),
            ),
            validator: (v) =>
                (v == null || v.length < 8) ? 'ثمانية أحرف على الأقل' : null,
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _confirm,
            enabled: !_busy,
            obscureText: true,
            decoration: const InputDecoration(
              labelText: 'تأكيد كلمة المرور',
              border: OutlineInputBorder(),
            ),
            validator: (v) => v != _password.text ? 'غير متطابقة' : null,
          ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _busy ? null : _create,
            child: _busy
                ? const SizedBox.square(
                    dimension: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Text('إنشاء المفتاح'),
          ),
        ],
      ),
    );
  }
}
