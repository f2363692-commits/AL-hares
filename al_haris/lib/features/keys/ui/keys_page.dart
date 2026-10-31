import 'dart:io';

import 'package:flutter/material.dart';

import '../../../core/utils/files.dart';
import '../../../core/utils/ui_helpers.dart';
import '../../../core/session/app_session.dart';
import '../../../src/rust/api/session.dart' show unlockedKeyId;
import '../../chat/data/chat_service.dart' show ChatService;
import '../data/keys_service.dart';
import 'create_key_form.dart';
import 'qr_pages.dart';

/// صفحة المفاتيح بثلاثة تبويبات (Fig. 3-8).
class KeysPage extends StatefulWidget {
  const KeysPage({super.key});

  @override
  State<KeysPage> createState() => _KeysPageState();
}

class _KeysPageState extends State<KeysPage> {
  int _revision = 0;

  void _refresh() => setState(() => _revision++);

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 3,
      initialIndex: 1,
      child: Column(
        children: [
          const TabBar(
            tabs: [
              Tab(text: 'إنشاء مفتاح'),
              Tab(text: 'مفاتيحي'),
              Tab(text: 'استيراد'),
            ],
          ),
          Expanded(
            child: TabBarView(
              children: [
                SingleChildScrollView(
                  padding: const EdgeInsets.all(16),
                  child: CreateKeyForm(onCreated: _refresh),
                ),
                _MyKeysTab(key: ValueKey(_revision), onChanged: _refresh),
                const _ImportTab(),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _MyKeysTab extends StatefulWidget {
  const _MyKeysTab({super.key, required this.onChanged});

  final VoidCallback onChanged;

  @override
  State<_MyKeysTab> createState() => _MyKeysTabState();
}

class _MyKeysTabState extends State<_MyKeysTab> {
  late Future<List<KeyInfo>> _keys = KeysService.listKeys();
  late final Future<String> _address = ChatService.instance.myAddress();

  Future<void> _run(Future<void> Function() action, [String? done]) async {
    try {
      await action();
      if (mounted && done != null) showInfo(context, done);
      setState(() => _keys = KeysService.listKeys());
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _showQr(KeyInfo key) async {
    try {
      final pem = await KeysService.exportPublic(key.keyId);
      final address = await _address;
      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => ShowQrPage(
            payload: KeysService.qrPayload(address, pem),
            owner: key.ownerName,
          ),
        ),
      );
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _changePassword(KeyInfo key) async {
    final result = await showDialog<(String, String)>(
      context: context,
      builder: (_) => const _ChangePasswordDialog(),
    );
    if (result == null) return;
    await _run(
      () => KeysService.changePassword(key.keyId, result.$1, result.$2),
      'تم تغيير كلمة المرور',
    );
  }

  Future<void> _delete(KeyInfo key) async {
    final ok = await confirm(
      context,
      'حذف المفتاح',
      'لن تتمكن من فتح ما شُفّر لهذا المفتاح. هل تريد المتابعة؟',
    );
    if (ok) await _run(() => KeysService.deleteKey(key.keyId), 'تم الحذف');
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder(
      future: _keys,
      builder: (context, snap) {
        if (snap.hasError) return Center(child: Text(errorText(snap.error!)));
        if (!snap.hasData) {
          return const Center(child: CircularProgressIndicator());
        }
        final keys = snap.data!;
        if (keys.isEmpty) return const Center(child: Text('لا توجد مفاتيح'));
        return ListView(
          padding: const EdgeInsets.all(12),
          children: [
            FutureBuilder(
              future: _address,
              builder: (context, snap) {
                if (!snap.hasData) return const SizedBox.shrink();
                return Card(
                  child: ListTile(
                    leading: const Icon(Icons.wifi_tethering),
                    title: const Text('عنوان اتصالي'),
                    subtitle: SelectableText(
                      snap.data!,
                      textDirection: TextDirection.ltr,
                    ),
                    trailing: Wrap(
                      children: [
                        IconButton(
                          tooltip: 'نسخ',
                          icon: const Icon(Icons.copy),
                          onPressed: () =>
                              copyText(context, snap.data!, 'العنوان'),
                        ),
                        if (canShareText)
                          IconButton(
                            tooltip: 'مشاركة',
                            icon: const Icon(Icons.share),
                            onPressed: () => shareText(snap.data!),
                          ),
                      ],
                    ),
                  ),
                );
              },
            ),
            for (final key in keys) _card(key),
          ],
        );
      },
    );
  }

  Widget _card(KeyInfo key) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    key.ownerName,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
                if (key.isPrimary) const Chip(label: Text('أساسي')),
              ],
            ),
            Text('${key.bits} بت'),
            const SizedBox(height: 8),
            FingerprintText(key.fingerprint),
            Wrap(
              spacing: 4,
              children: [
                TextButton(
                  onPressed: () async {
                    final pem = await KeysService.exportPublic(key.keyId);
                    if (mounted) await copyText(context, pem, 'المفتاح العام');
                  },
                  child: const Text('نسخ المفتاح العام'),
                ),
                TextButton(
                  onPressed: () => copyText(context, key.fingerprint, 'البصمة'),
                  child: const Text('نسخ البصمة'),
                ),
                TextButton(
                  onPressed: () => _run(() async {
                    final pem = await KeysService.exportPublic(key.keyId);
                    await exportText(pem, 'alharis_${key.keyId}.pem');
                  }),
                  child: const Text('تصدير .pem'),
                ),
                // العنوان يخص المفتاح المفتوح في الجلسة فقط.
                if (key.keyId ==
                    unlockedKeyId(key: AppSession.instance.requireKey))
                  TextButton(
                    onPressed: () => _showQr(key),
                    child: const Text('عرض QR'),
                  ),
                TextButton(
                  onPressed: () => _changePassword(key),
                  child: const Text('تغيير كلمة المرور'),
                ),
                if (!key.isPrimary)
                  TextButton(
                    onPressed: () =>
                        _run(() => KeysService.setPrimary(key.keyId)),
                    child: const Text('جعله أساسيًا'),
                  ),
                TextButton(
                  onPressed: () => _delete(key),
                  child: const Text('حذف'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// البصمة بخط ثابت ومن اليسار لليمين دائمًا.
class FingerprintText extends StatelessWidget {
  const FingerprintText(this.fingerprint, {super.key});

  final String fingerprint;

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.ltr,
      child: SelectableText(
        fingerprint,
        style: const TextStyle(fontFamily: 'monospace', fontSize: 12),
      ),
    );
  }
}

class _ChangePasswordDialog extends StatefulWidget {
  const _ChangePasswordDialog();

  @override
  State<_ChangePasswordDialog> createState() => _ChangePasswordDialogState();
}

class _ChangePasswordDialogState extends State<_ChangePasswordDialog> {
  final _form = GlobalKey<FormState>();
  final _old = TextEditingController();
  final _new = TextEditingController();

  @override
  void dispose() {
    _old.dispose();
    _new.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('تغيير كلمة المرور'),
      content: Form(
        key: _form,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextFormField(
              controller: _old,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'الحالية'),
            ),
            TextFormField(
              controller: _new,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'الجديدة'),
              validator: (v) =>
                  (v == null || v.length < 8) ? 'ثمانية أحرف على الأقل' : null,
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('إلغاء'),
        ),
        FilledButton(
          onPressed: () {
            if (_form.currentState!.validate()) {
              Navigator.pop(context, (_old.text, _new.text));
            }
          },
          child: const Text('تغيير'),
        ),
      ],
    );
  }
}

class _ImportTab extends StatefulWidget {
  const _ImportTab();

  @override
  State<_ImportTab> createState() => _ImportTabState();
}

class _ImportTabState extends State<_ImportTab> {
  final _name = TextEditingController();
  final _pem = TextEditingController();
  KeyPreview? _preview;
  String? _previewError;
  String? _pendingEndpoint;
  late Future<List<ContactInfo>> _contacts = KeysService.listContacts();

  @override
  void dispose() {
    _name.dispose();
    _pem.dispose();
    super.dispose();
  }

  Future<void> _scan() async {
    final raw = await Navigator.of(
      context,
    ).push<String>(MaterialPageRoute(builder: (_) => const ScanQrPage()));
    if (raw != null) {
      _pem.text = raw;
      _inspect();
    }
  }

  void _inspect() {
    // نص QR يحمل عنوان الاتصال مع المفتاح.
    final qr = KeysService.parseQr(_pem.text);
    if (qr != null) {
      _pendingEndpoint = qr.$1;
      _pem.text = qr.$2;
    }
    final text = _pem.text.trim();
    setState(() {
      _preview = null;
      _previewError = null;
      if (text.isEmpty) return;
      try {
        _preview = KeysService.inspect(text);
      } catch (e) {
        _previewError = errorText(e);
      }
    });
  }

  Future<void> _pickFile() async {
    final file = await pickOneFile();
    if (file == null) return;
    try {
      _pem.text = await File(file.path).readAsString();
      _inspect();
    } catch (e) {
      if (mounted) showError(context, 'تعذّرت قراءة الملف');
    }
  }

  Future<void> _save() async {
    if (_name.text.trim().isEmpty) {
      showError(context, 'أدخل اسم جهة الاتصال');
      return;
    }
    try {
      final contact = await KeysService.importContact(
        _name.text.trim(),
        _pem.text,
      );
      final endpoint = _pendingEndpoint;
      if (endpoint != null && ChatService.instance.isValidEndpoint(endpoint)) {
        await ChatService.instance.setEndpoint(contact.contactId, endpoint);
      }
      _pendingEndpoint = null;
      _name.clear();
      _pem.clear();
      if (!mounted) return;
      setState(() {
        _preview = null;
        _contacts = KeysService.listContacts();
      });
      showInfo(context, 'تم الاستيراد');
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _contactAction(Future<void> Function() action) async {
    try {
      await action();
      setState(() => _contacts = KeysService.listContacts());
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        TextField(
          controller: _name,
          decoration: const InputDecoration(
            labelText: 'اسم جهة الاتصال',
            border: OutlineInputBorder(),
          ),
        ),
        const SizedBox(height: 12),
        Directionality(
          textDirection: TextDirection.ltr,
          child: TextField(
            controller: _pem,
            minLines: 4,
            maxLines: 8,
            onChanged: (_) => _inspect(),
            style: const TextStyle(fontFamily: 'monospace', fontSize: 12),
            decoration: InputDecoration(
              hintText: '-----BEGIN PUBLIC KEY-----',
              border: const OutlineInputBorder(),
              errorText: _previewError,
              errorMaxLines: 2,
            ),
          ),
        ),
        const SizedBox(height: 8),
        if (_preview != null) ...[
          Text('الطول: ${_preview!.bits} بت — البصمة:'),
          FingerprintText(_preview!.fingerprintDisplay),
          const SizedBox(height: 8),
        ],
        Row(
          children: [
            OutlinedButton.icon(
              onPressed: _pickFile,
              icon: const Icon(Icons.file_open_outlined),
              label: const Text('اختيار ملف'),
            ),
            if (Platform.isAndroid) ...[
              const SizedBox(width: 8),
              OutlinedButton.icon(
                onPressed: _scan,
                icon: const Icon(Icons.qr_code_scanner),
                label: const Text('مسح QR'),
              ),
            ],
            const SizedBox(width: 8),
            Expanded(
              child: FilledButton(
                onPressed: _preview == null ? null : _save,
                child: const Text('حفظ'),
              ),
            ),
          ],
        ),
        const Divider(height: 32),
        Text('جهات الاتصال', style: Theme.of(context).textTheme.titleMedium),
        FutureBuilder(
          future: _contacts,
          builder: (context, snap) {
            if (!snap.hasData) return const SizedBox.shrink();
            if (snap.data!.isEmpty) {
              return const Padding(
                padding: EdgeInsets.all(12),
                child: Text('لا توجد جهات اتصال'),
              );
            }
            return Column(
              children: [for (final c in snap.data!) _contactTile(c)],
            );
          },
        ),
      ],
    );
  }

  Future<void> _editEndpoint(ContactInfo c) async {
    final controller = TextEditingController(text: c.endpointId ?? '');
    final value = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('عنوان اتصال الجهة'),
        content: Directionality(
          textDirection: TextDirection.ltr,
          child: TextField(controller: controller, maxLines: 2),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('إلغاء'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, controller.text.trim()),
            child: const Text('حفظ'),
          ),
        ],
      ),
    );
    controller.dispose();
    if (value == null) return;
    if (!ChatService.instance.isValidEndpoint(value)) {
      if (mounted) showError(context, 'عنوان الاتصال غير صالح');
      return;
    }
    await _contactAction(
      () => ChatService.instance.setEndpoint(c.contactId, value),
    );
  }

  Widget _contactTile(ContactInfo c) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(child: Text(c.displayName)),
                Chip(label: Text(c.verified ? 'موثَّق' : 'غير موثَّق')),
              ],
            ),
            FingerprintText(c.fingerprint),
            Wrap(
              spacing: 4,
              children: [
                TextButton(
                  onPressed: () => _editEndpoint(c),
                  child: Text(
                    c.endpointId == null
                        ? 'إضافة عنوان اتصال'
                        : 'تعديل العنوان',
                  ),
                ),
                if (!c.verified)
                  TextButton(
                    onPressed: () => _contactAction(
                      () => KeysService.markVerified(c.contactId),
                    ),
                    child: const Text('طابقت البصمة'),
                  ),
                TextButton(
                  onPressed: () async {
                    final ok = await confirm(
                      context,
                      'حذف جهة الاتصال',
                      'ستُحذف محادثاتها أيضًا. هل تريد المتابعة؟',
                    );
                    if (ok) {
                      await _contactAction(
                        () => KeysService.deleteContact(c.contactId),
                      );
                    }
                  },
                  child: const Text('حذف'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
