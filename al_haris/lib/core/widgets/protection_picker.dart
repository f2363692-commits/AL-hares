import 'package:flutter/material.dart';

import 'ui_kit.dart';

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

  /// يتغير عند المسح حتى تعود قائمة المستلم إلى حالتها الأولى.
  int generation = 0;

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
    return contactId == null ? 'اختر المستلم' : null;
  }

  void clear() {
    password.clear();
    confirm.clear();
    contactId = null;
    generation++;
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
              PasswordField(
                controller: controller.password,
                label: 'كلمة المرور',
              ),
              const SizedBox(height: 8),
              PasswordField(
                controller: controller.confirm,
                label: 'تأكيد كلمة المرور',
              ),
            ] else if (contacts.isEmpty)
              const EmptyHint(
                icon: Icons.group_outlined,
                text: 'لا توجد جهات اتصال. استورد مفتاحًا من صفحة المفاتيح.',
              )
            else
              DropdownButtonFormField<int>(
                isExpanded: true,
                key: ValueKey(controller.generation),
                initialValue: controller.contactId,
                decoration: const InputDecoration(labelText: 'المستلم'),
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
    this.keyPicker,
  });

  final bool usePassword;
  final ValueChanged<bool> onChanged;
  final TextEditingController password;

  /// قائمة اختيار المفتاح، تظهر عند الفتح بالمفتاح.
  final Widget? keyPicker;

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
          PasswordField(controller: password, label: 'كلمة المرور'),
        ] else if (keyPicker != null) ...[
          const SizedBox(height: 12),
          keyPicker!,
        ],
      ],
    );
  }
}
