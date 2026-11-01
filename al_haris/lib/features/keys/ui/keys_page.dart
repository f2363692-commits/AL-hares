import 'dart:io';

import 'package:flutter/material.dart';

import '../../../core/session/app_session.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/files.dart';
import '../../../core/utils/ui_helpers.dart';
import '../../../core/widgets/ui_kit.dart';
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
                KeepAliveTab(
                  child: PageList(
                    maxWidth: 480,
                    children: [CreateKeyForm(onCreated: _refresh)],
                  ),
                ),
                KeepAliveTab(
                  child: _MyKeysTab(
                    key: ValueKey(_revision),
                    onChanged: _refresh,
                  ),
                ),
                const KeepAliveTab(child: _ImportTab()),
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

enum _KeyAction { exportPem, changePassword, setPrimary, delete }

class _MyKeysTabState extends State<_MyKeysTab> {
  late Future<List<KeyInfo>> _keys = KeysService.listKeys();
  late final Future<String> _address = ChatService.instance.myAddress();

  Future<void> _run(Future<void> Function() action, [String? done]) async {
    try {
      await action();
      if (!mounted) return;
      if (done != null) showInfo(context, done);
      setState(() {
        _keys = KeysService.listKeys();
      });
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
      'غُيّرت كلمة المرور',
    );
  }

  Future<void> _delete(KeyInfo key) async {
    final isSession = KeysService.isSessionKey(key.keyId);
    final ok = await confirm(
      context,
      'حذف المفتاح',
      isSession
          ? 'لن تتمكن من فتح ما شُفّر لهذا المفتاح. وهو المفتاح المفتوح الآن، '
                'فستُقفل الجلسة بعد حذفه.'
          : 'لن تتمكن من فتح ما شُفّر لهذا المفتاح.',
      action: 'حذف المفتاح',
    );
    if (!ok) return;
    await _run(() => KeysService.deleteKey(key.keyId), 'حُذف المفتاح');
    // لا تبقى الجلسة مفتوحة بمفتاح لم يعد موجودًا.
    if (isSession) AppSession.instance.lock();
  }

  void _onAction(_KeyAction action, KeyInfo key) {
    switch (action) {
      case _KeyAction.exportPem:
        _run(() async {
          final pem = await KeysService.exportPublic(key.keyId);
          await exportText(pem, 'alharis_${key.keyId}.pem');
        });
      case _KeyAction.changePassword:
        _changePassword(key);
      case _KeyAction.setPrimary:
        _run(
          () => KeysService.setPrimary(key.keyId),
          'صار أساسيًا، ويُستخدم عند الفتح التالي',
        );
      case _KeyAction.delete:
        _delete(key);
    }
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
        return PageList(
          children: [
            _addressCard(),
            for (final key in keys) _keyCard(key),
            if (keys.isEmpty)
              const EmptyHint(
                icon: Icons.key_off_outlined,
                text: 'لا توجد مفاتيح. أنشئ مفتاحًا من تبويب إنشاء مفتاح.',
              ),
          ],
        );
      },
    );
  }

  Widget _addressCard() {
    return FutureBuilder(
      future: _address,
      builder: (context, snap) {
        if (!snap.hasData) return const SizedBox.shrink();
        final address = snap.data!;
        return Card(
          child: Padding(
            padding: const EdgeInsetsDirectional.fromSTEB(16, 12, 8, 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'عنوان اتصالي',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 2),
                Text(
                  'أعطه لجهات اتصالك لتصل إليك في المحادثة المباشرة.',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                const SizedBox(height: 8),
                SizedBox(
                  width: double.infinity,
                  child: SelectableText(
                    address,
                    textDirection: TextDirection.ltr,
                    style: AppTheme.mono.copyWith(fontSize: 12),
                  ),
                ),
                Wrap(
                  children: [
                    TextButton.icon(
                      onPressed: () => copyText(context, address, 'العنوان'),
                      icon: const Icon(Icons.copy, size: 18),
                      label: const Text('نسخ العنوان'),
                    ),
                    if (canShareText)
                      TextButton.icon(
                        onPressed: () => shareText(address),
                        icon: const Icon(Icons.share, size: 18),
                        label: const Text('مشاركة'),
                      ),
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _keyCard(KeyInfo key) {
    final theme = Theme.of(context);
    final isSession = KeysService.isSessionKey(key.keyId);
    return Card(
      child: Padding(
        padding: const EdgeInsetsDirectional.fromSTEB(16, 8, 8, 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(key.ownerName, style: theme.textTheme.titleMedium),
                      Text(
                        '${key.bits} بت${isSession ? '، مفتوح الآن' : ''}',
                        style: theme.textTheme.bodySmall,
                      ),
                    ],
                  ),
                ),
                if (key.isPrimary)
                  Text(
                    'أساسي',
                    style: TextStyle(
                      color: theme.colorScheme.tertiary,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                PopupMenuButton<_KeyAction>(
                  tooltip: 'المزيد',
                  onSelected: (a) => _onAction(a, key),
                  itemBuilder: (context) => [
                    const PopupMenuItem(
                      value: _KeyAction.exportPem,
                      child: Text('تصدير ملف .pem'),
                    ),
                    const PopupMenuItem(
                      value: _KeyAction.changePassword,
                      child: Text('تغيير كلمة المرور'),
                    ),
                    if (!key.isPrimary)
                      const PopupMenuItem(
                        value: _KeyAction.setPrimary,
                        child: Text('جعله أساسيًا'),
                      ),
                    const PopupMenuItem(
                      value: _KeyAction.delete,
                      child: Text('حذف المفتاح'),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 8),
            Padding(
              padding: const EdgeInsetsDirectional.only(end: 8),
              child: FingerprintPlate(key.fingerprint),
            ),
            const SizedBox(height: 4),
            Wrap(
              children: [
                TextButton.icon(
                  onPressed: () async {
                    final pem = await KeysService.exportPublic(key.keyId);
                    if (mounted) await copyText(context, pem, 'المفتاح العام');
                  },
                  icon: const Icon(Icons.copy, size: 18),
                  label: const Text('نسخ المفتاح العام'),
                ),
                // عنوان الاتصال يخص المفتاح المفتوح في الجلسة فقط.
                if (isSession)
                  TextButton.icon(
                    onPressed: () => _showQr(key),
                    icon: const Icon(Icons.qr_code_2, size: 18),
                    label: const Text('عرض QR'),
                  ),
              ],
            ),
          ],
        ),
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
            PasswordField(controller: _old, label: 'كلمة المرور الحالية'),
            const SizedBox(height: 12),
            PasswordField(
              controller: _new,
              label: 'كلمة المرور الجديدة',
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
          child: const Text('تغيير كلمة المرور'),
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
      if (mounted) showError(context, 'تعذّرت قراءة الملف كنص');
    }
  }

  Future<void> _save() async {
    if (_name.text.trim().isEmpty) {
      showError(context, 'أدخل اسم جهة الاتصال');
      return;
    }
    try {
      final name = _name.text.trim();
      var result = await KeysService.importContact(name, _pem.text);
      // بصمة مكررة: لا يتغير شيء إلا بتأكيد صريح (UC-02 4b).
      final duplicate = result.duplicateOf;
      if (duplicate != null) {
        if (!mounted) return;
        final rename = await confirm(
          context,
          'المفتاح موجود مسبقًا',
          'هذا المفتاح موجود باسم ${duplicate.displayName}. '
              'هل تريد تغيير اسمه إلى $name؟',
          action: 'تغيير الاسم',
        );
        if (!rename) return;
        result = await KeysService.importContact(
          name,
          _pem.text,
          renameExisting: true,
        );
      }
      final contact = result.contact!;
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
      showInfo(context, 'حُفظت جهة الاتصال');
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _contactAction(Future<void> Function() action) async {
    try {
      await action();
      if (mounted) {
        setState(() {
          _contacts = KeysService.listContacts();
        });
      }
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _editEndpoint(ContactInfo c) async {
    final value = await askEndpoint(context, c.endpointId);
    if (value == null) return;
    if (!ChatService.instance.isValidEndpoint(value)) {
      if (mounted) showError(context, 'عنوان الاتصال غير صالح');
      return;
    }
    await _contactAction(
      () => ChatService.instance.setEndpoint(c.contactId, value),
    );
  }

  @override
  Widget build(BuildContext context) {
    final preview = _preview;
    return PageList(
      children: [
        TextField(
          controller: _name,
          decoration: const InputDecoration(labelText: 'اسم جهة الاتصال'),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _pem,
          minLines: 4,
          maxLines: 8,
          textDirection: TextDirection.ltr,
          onChanged: (_) => _inspect(),
          style: AppTheme.mono.copyWith(fontSize: 12),
          decoration: InputDecoration(
            labelText: 'المفتاح العام',
            alignLabelWithHint: true,
            hintText: '-----BEGIN PUBLIC KEY-----',
            hintTextDirection: TextDirection.ltr,
            errorText: _previewError,
            errorMaxLines: 2,
          ),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            OutlinedButton.icon(
              onPressed: _pickFile,
              icon: const Icon(Icons.file_open_outlined),
              label: const Text('اختيار ملف'),
            ),
            if (Platform.isAndroid)
              OutlinedButton.icon(
                onPressed: _scan,
                icon: const Icon(Icons.qr_code_scanner),
                label: const Text('مسح QR'),
              ),
          ],
        ),
        if (preview != null) ...[
          const SizedBox(height: 12),
          Text(
            'طابق هذه البصمة مع صاحب المفتاح عبر قناة أخرى (${preview.bits} بت):',
          ),
          const SizedBox(height: 6),
          FingerprintPlate(preview.fingerprintDisplay),
          const SizedBox(height: 12),
          FilledButton(onPressed: _save, child: const Text('حفظ جهة الاتصال')),
        ],
        const Divider(),
        Text('جهات الاتصال', style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 8),
        FutureBuilder(
          future: _contacts,
          builder: (context, snap) {
            if (!snap.hasData) return const SizedBox.shrink();
            if (snap.data!.isEmpty) {
              return const EmptyHint(
                icon: Icons.group_outlined,
                text: 'لا توجد جهات اتصال. استورد مفتاحًا عامًا لتبدأ.',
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

  Widget _contactTile(ContactInfo c) {
    return Card(
      clipBehavior: Clip.antiAlias,
      child: ExpansionTile(
        shape: const Border(),
        title: Text(c.displayName),
        subtitle: Align(
          alignment: AlignmentDirectional.centerStart,
          child: TrustBadge(verified: c.verified),
        ),
        childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
        expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          FingerprintPlate(c.fingerprint),
          Wrap(
            children: [
              if (!c.verified)
                TextButton(
                  onPressed: () => _contactAction(
                    () => KeysService.markVerified(c.contactId),
                  ),
                  child: const Text('طابقت البصمة'),
                ),
              TextButton(
                onPressed: () => _editEndpoint(c),
                child: Text(
                  c.endpointId == null ? 'إضافة عنوان اتصال' : 'تعديل العنوان',
                ),
              ),
              TextButton(
                onPressed: () async {
                  final ok = await confirm(
                    context,
                    'حذف جهة الاتصال',
                    'ستُحذف محادثاتها أيضًا.',
                    action: 'حذف جهة الاتصال',
                  );
                  if (ok) {
                    await _contactAction(
                      () => KeysService.deleteContact(c.contactId),
                    );
                  }
                },
                child: const Text('حذف جهة الاتصال'),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
