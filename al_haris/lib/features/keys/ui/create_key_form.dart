import 'package:flutter/material.dart';

import '../../../core/utils/ui_helpers.dart';
import '../../../core/widgets/ui_kit.dart';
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
      if (mounted) showInfo(context, 'أُنشئ المفتاح');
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
            readOnly: _busy,
            decoration: const InputDecoration(labelText: 'اسم المالك'),
            validator: (v) =>
                (v == null || v.trim().isEmpty) ? 'أدخل الاسم' : null,
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<int>(
            isExpanded: true,
            initialValue: _bits,
            decoration: const InputDecoration(labelText: 'طول المفتاح'),
            items: const [
              DropdownMenuItem(
                value: 2048,
                child: Text('2048 بت (مناسب لمعظم الاستخدامات)'),
              ),
              DropdownMenuItem(value: 3072, child: Text('3072 بت')),
              DropdownMenuItem(value: 4096, child: Text('4096 بت (أبطأ)')),
            ],
            onChanged: _busy ? null : (v) => setState(() => _bits = v!),
          ),
          const SizedBox(height: 12),
          PasswordField(
            controller: _password,
            label: 'كلمة المرور',
            readOnly: _busy,
            validator: (v) =>
                (v == null || v.length < 8) ? 'ثمانية أحرف على الأقل' : null,
          ),
          const SizedBox(height: 12),
          PasswordField(
            controller: _confirm,
            label: 'تأكيد كلمة المرور',
            readOnly: _busy,
            validator: (v) => v != _password.text ? 'غير متطابقة' : null,
          ),
          const SizedBox(height: 16),
          BusyButton(
            label: _busy ? 'جارٍ إنشاء المفتاح' : 'إنشاء المفتاح',
            onPressed: _create,
            busy: _busy,
          ),
        ],
      ),
    );
  }
}
