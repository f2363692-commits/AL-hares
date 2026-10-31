import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../core/utils/files.dart';
import '../../../core/utils/ui_helpers.dart';
import '../../keys/ui/keys_page.dart' show FingerprintText;
import '../data/messaging_service.dart';

/// صفحة الرسائل بتبويبي التشفير والفك (Fig. 3-9, 3-10).
class MessagingPage extends StatelessWidget {
  const MessagingPage({super.key});

  @override
  Widget build(BuildContext context) {
    return const DefaultTabController(
      length: 2,
      child: Column(
        children: [
          TabBar(
            tabs: [
              Tab(text: 'تشفير'),
              Tab(text: 'فك'),
            ],
          ),
          Expanded(child: TabBarView(children: [_EncryptTab(), _DecryptTab()])),
        ],
      ),
    );
  }
}

/// ثلاث خطوات موجّهة: النص ← المستلمون ← التشفير (NFR-08).
class _EncryptTab extends StatefulWidget {
  const _EncryptTab();

  @override
  State<_EncryptTab> createState() => _EncryptTabState();
}

class _EncryptTabState extends State<_EncryptTab> {
  final _text = TextEditingController();
  final Set<int> _selected = {};
  List<ContactInfo> _contacts = [];
  int _step = 0;
  bool _busy = false;
  String? _result;

  @override
  void initState() {
    super.initState();
    _loadContacts();
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _loadContacts() async {
    final list = await MessagingService.listContacts();
    if (mounted) setState(() => _contacts = list);
  }

  Future<void> _encrypt() async {
    setState(() => _busy = true);
    try {
      final armored = await MessagingService.encrypt(
        _text.text,
        _selected.toList(),
      );
      setState(() => _result = armored);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _next() {
    if (_step == 0) {
      if (_text.text.isEmpty) {
        showError(context, 'اكتب نص الرسالة');
        return;
      }
      _loadContacts();
      setState(() => _step = 1);
    } else if (_step == 1) {
      if (_selected.isEmpty) {
        showError(context, 'اختر مستلمًا واحدًا على الأقل');
        return;
      }
      setState(() => _step = 2);
      _encrypt();
    }
  }

  void _restart() {
    setState(() {
      _text.clear();
      _selected.clear();
      _result = null;
      _step = 0;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Stepper(
      currentStep: _step,
      onStepTapped: _busy || _result != null
          ? null
          : (i) {
              if (i < _step) setState(() => _step = i);
            },
      controlsBuilder: (context, details) {
        if (_step == 2) return const SizedBox.shrink();
        return Padding(
          padding: const EdgeInsets.only(top: 12),
          child: Row(
            children: [
              FilledButton(
                onPressed: _next,
                child: Text(_step == 1 ? 'تشفير' : 'التالي'),
              ),
              if (_step > 0)
                TextButton(
                  onPressed: () => setState(() => _step--),
                  child: const Text('رجوع'),
                ),
            ],
          ),
        );
      },
      steps: [
        Step(
          title: const Text('نص الرسالة'),
          isActive: _step >= 0,
          content: TextField(
            controller: _text,
            minLines: 3,
            maxLines: 8,
            decoration: const InputDecoration(border: OutlineInputBorder()),
          ),
        ),
        Step(
          title: const Text('المستلمون'),
          subtitle: _selected.isEmpty ? null : Text('${_selected.length} محدد'),
          isActive: _step >= 1,
          content: _contacts.isEmpty
              ? const Text(
                  'لا توجد جهات اتصال. استورد مفتاحًا من صفحة المفاتيح.',
                )
              : Column(
                  children: [
                    for (final c in _contacts)
                      CheckboxListTile(
                        value: _selected.contains(c.contactId),
                        onChanged: (v) => setState(() {
                          if (v == true && _selected.length < 10) {
                            _selected.add(c.contactId);
                          } else {
                            _selected.remove(c.contactId);
                          }
                        }),
                        title: Text(
                          '${c.displayName}${c.verified ? ' (موثَّق)' : ''}',
                        ),
                        subtitle: FingerprintText(c.fingerprint),
                      ),
                  ],
                ),
        ),
        Step(
          title: const Text('النتيجة'),
          isActive: _step >= 2,
          content: _busy
              ? const Center(child: CircularProgressIndicator())
              : _result == null
              ? TextButton(
                  onPressed: () => setState(() => _step = 1),
                  child: const Text('رجوع'),
                )
              : Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Container(
                      constraints: const BoxConstraints(maxHeight: 180),
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        border: Border.all(
                          color: Theme.of(context).colorScheme.outline,
                        ),
                        borderRadius: BorderRadius.circular(4),
                      ),
                      child: SingleChildScrollView(
                        child: Directionality(
                          textDirection: TextDirection.ltr,
                          child: SelectableText(
                            _result!,
                            style: const TextStyle(
                              fontFamily: 'monospace',
                              fontSize: 12,
                            ),
                          ),
                        ),
                      ),
                    ),
                    Wrap(
                      spacing: 8,
                      children: [
                        TextButton.icon(
                          onPressed: () =>
                              copyText(context, _result!, 'الرسالة المشفّرة'),
                          icon: const Icon(Icons.copy),
                          label: const Text('نسخ'),
                        ),
                        if (canShareText)
                          TextButton.icon(
                            onPressed: () => shareText(_result!),
                            icon: const Icon(Icons.share),
                            label: const Text('مشاركة'),
                          ),
                        TextButton(
                          onPressed: _restart,
                          child: const Text('رسالة جديدة'),
                        ),
                      ],
                    ),
                  ],
                ),
        ),
      ],
    );
  }
}

class _DecryptTab extends StatefulWidget {
  const _DecryptTab();

  @override
  State<_DecryptTab> createState() => _DecryptTabState();
}

class _DecryptTabState extends State<_DecryptTab> {
  final _input = TextEditingController();
  bool _busy = false;
  DecryptedMessage? _message;
  String? _error;

  @override
  void dispose() {
    _input.dispose();
    super.dispose();
  }

  Future<void> _paste() async {
    final data = await Clipboard.getData(Clipboard.kTextPlain);
    if (data?.text != null) _input.text = data!.text!;
  }

  Future<void> _decrypt() async {
    setState(() {
      _busy = true;
      _message = null;
      _error = null;
    });
    try {
      final message = await MessagingService.decrypt(_input.text);
      if (mounted) setState(() => _message = message);
    } catch (e) {
      // سبب الرفض واضح ولا يُعرض أي جزء من المحتوى (NFR-03, FR-11).
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Directionality(
          textDirection: TextDirection.ltr,
          child: TextField(
            controller: _input,
            minLines: 4,
            maxLines: 8,
            style: const TextStyle(fontFamily: 'monospace', fontSize: 12),
            decoration: const InputDecoration(
              hintText: 'ALHARIS1.…',
              border: OutlineInputBorder(),
            ),
          ),
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            OutlinedButton.icon(
              onPressed: _paste,
              icon: const Icon(Icons.paste),
              label: const Text('لصق'),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: FilledButton(
                onPressed: _busy ? null : _decrypt,
                child: const Text('فك التشفير'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        if (_busy) const Center(child: CircularProgressIndicator()),
        if (_error != null)
          Card(
            color: colors.errorContainer,
            child: ListTile(
              leading: Icon(Icons.gpp_bad, color: colors.onErrorContainer),
              title: Text(
                'رُفضت الرسالة',
                style: TextStyle(color: colors.onErrorContainer),
              ),
              subtitle: Text(
                _error!,
                style: TextStyle(color: colors.onErrorContainer),
              ),
            ),
          ),
        if (_message != null)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(child: Text('من: ${_message!.senderName}')),
                      Chip(
                        avatar: Icon(
                          _message!.senderVerified
                              ? Icons.verified
                              : Icons.help_outline,
                          size: 18,
                        ),
                        label: Text(
                          _message!.senderVerified ? 'موثَّق' : 'غير موثَّق',
                        ),
                      ),
                    ],
                  ),
                  FingerprintText(_message!.senderFingerprint),
                  const Divider(),
                  SelectableText(_message!.text),
                ],
              ),
            ),
          ),
      ],
    );
  }
}
