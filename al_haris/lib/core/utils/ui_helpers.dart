import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_rust_bridge/flutter_rust_bridge_for_generated.dart'
    show AnyhowException;

/// نص الخطأ العربي القادم من النواة، بلا تتبع المكدس.
String errorText(Object error) {
  final raw = error is AnyhowException ? error.message : error.toString();
  return raw.split('\n').first.trim();
}

void showError(BuildContext context, Object error) {
  if (!context.mounted) return;
  final colors = Theme.of(context).colorScheme;
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: Text(
          errorText(error),
          style: TextStyle(color: colors.onErrorContainer),
        ),
        backgroundColor: colors.errorContainer,
      ),
    );
}

void showInfo(BuildContext context, String message) {
  if (!context.mounted) return;
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(message)));
}

Future<void> copyText(BuildContext context, String text, String label) async {
  await Clipboard.setData(ClipboardData(text: text));
  if (context.mounted) showInfo(context, 'نُسخ: $label');
}

Future<bool> confirm(
  BuildContext context,
  String title,
  String body, {
  String action = 'تأكيد',
}) async {
  final answer = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(title),
      content: Text(body),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context, false),
          child: const Text('إلغاء'),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(context, true),
          child: Text(action),
        ),
      ],
    ),
  );
  return answer ?? false;
}

/// يعزل نصًا لاتينيًا (اسم ملف مثلًا) داخل جملة عربية فلا يختلط اتجاهه.
String ltrIsolate(String text) => '\u2066$text\u2069';

/// وقت ISO 8601 بتوقيت الجهاز.
String formatTime(String iso) {
  final local = DateTime.tryParse(iso)?.toLocal();
  if (local == null) return iso;
  String two(int v) => v.toString().padLeft(2, '0');
  return '${local.year}/${two(local.month)}/${two(local.day)} '
      '${two(local.hour)}:${two(local.minute)}';
}

/// حوار إدخال عنوان اتصال جهة؛ يعيد النص أو null عند الإلغاء.
Future<String?> askEndpoint(BuildContext context, String? current) {
  return showDialog<String>(
    context: context,
    builder: (_) => _EndpointDialog(current: current),
  );
}

/// الحوار يملك وحدة التحكم، فتبقى حية طوال حركة إغلاقه.
class _EndpointDialog extends StatefulWidget {
  const _EndpointDialog({required this.current});

  final String? current;

  @override
  State<_EndpointDialog> createState() => _EndpointDialogState();
}

class _EndpointDialogState extends State<_EndpointDialog> {
  late final _controller = TextEditingController(text: widget.current ?? '');

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('عنوان اتصال الجهة'),
      content: TextField(
        controller: _controller,
        maxLines: 3,
        minLines: 2,
        textDirection: TextDirection.ltr,
        decoration: const InputDecoration(
          hintText: '64 حرفًا تصلك من صاحب العنوان',
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('إلغاء'),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(context, _controller.text.trim()),
          child: const Text('حفظ العنوان'),
        ),
      ],
    );
  }
}
