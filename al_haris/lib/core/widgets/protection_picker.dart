import 'package:flutter/material.dart';

/// جهة اتصال معروضة في منتقي الحماية، بلا اعتماد على الجسر.
class ProtectionContact {
  const ProtectionContact(this.id, this.name);
  final int id;
  final String name;
}

/// خيار الحماية عند الختم: كلمة مرور أو مفتاح مستلم.
class ProtectionController extends ChangeNotifier {
  bool usePassword = true;
  int? contactId;
  final password = TextEditingController();
  final confirm = TextEditingController();

  void select(bool value) {
    usePassword = value;
    notifyListeners();
  }

  /// سبب عدم صلاحية الاختيار، أو null إن كان صالحًا.
  String? validate() {
    if (usePassword) {
      if (password.text.length < 8) return 'كلمة المرور ثمانية أحرف على الأقل';
      if (password.text != confirm.text) return 'كلمتا المرور غير متطابقتين';
      return null;
    }
    return contactId == null ? 'اختر جهة الاتصال' : null;
  }

  void clear() {
    password.clear();
    confirm.clear();
    contactId = null;
    notifyListeners();
  }

  @override
  void dispose() {
    password.dispose();
    confirm.dispose();
    super.dispose();
  }
}

class ProtectionPicker extends StatelessWidget {
  const ProtectionPicker({
    super.key,
    required this.controller,
    required this.contacts,
  });

  final ProtectionController controller;
  final List<ProtectionContact> contacts;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: controller,
      builder: (context, _) {
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SegmentedButton<bool>(
              segments: const [
                ButtonSegment(value: true, label: Text('كلمة مرور')),
                ButtonSegment(value: false, label: Text('مفتاح مستلم')),
              ],
              selected: {controller.usePassword},
              onSelectionChanged: (s) => controller.select(s.first),
            ),
            const SizedBox(height: 12),
            if (controller.usePassword) ...[
              TextField(
                controller: controller.password,
                obscureText: true,
                decoration: const InputDecoration(
                  labelText: 'كلمة المرور',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: controller.confirm,
                obscureText: true,
                decoration: const InputDecoration(
                  labelText: 'تأكيد كلمة المرور',
                  border: OutlineInputBorder(),
                ),
              ),
            ] else if (contacts.isEmpty)
              const Text('لا توجد جهات اتصال. استورد مفتاحًا من صفحة المفاتيح.')
            else
              DropdownButtonFormField<int>(
                initialValue: controller.contactId,
                decoration: const InputDecoration(
                  labelText: 'المستلم',
                  border: OutlineInputBorder(),
                ),
                items: [
                  for (final c in contacts)
                    DropdownMenuItem(value: c.id, child: Text(c.name)),
                ],
                onChanged: (v) => controller.contactId = v,
              ),
          ],
        );
      },
    );
  }
}

/// خيار الفتح: كلمة مرور أو مفتاحي المفتوح.
class OpenMethodPicker extends StatelessWidget {
  const OpenMethodPicker({
    super.key,
    required this.usePassword,
    required this.onChanged,
    required this.password,
  });

  final bool usePassword;
  final ValueChanged<bool> onChanged;
  final TextEditingController password;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SegmentedButton<bool>(
          segments: const [
            ButtonSegment(value: true, label: Text('كلمة مرور')),
            ButtonSegment(value: false, label: Text('مفتاحي')),
          ],
          selected: {usePassword},
          onSelectionChanged: (s) => onChanged(s.first),
        ),
        if (usePassword) ...[
          const SizedBox(height: 12),
          TextField(
            controller: password,
            obscureText: true,
            decoration: const InputDecoration(
              labelText: 'كلمة المرور',
              border: OutlineInputBorder(),
            ),
          ),
        ],
      ],
    );
  }
}
