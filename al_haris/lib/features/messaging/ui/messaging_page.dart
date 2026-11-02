import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/utils/files.dart';
import '../../../core/utils/ui_helpers.dart';
import '../../../core/widgets/ui_kit.dart';
import '../../keys/data/keys_service.dart' show KeyInfo, KeysService;
import '../../keys/ui/key_unlock.dart';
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
          Expanded(
            child: TabBarView(
              children: [
                KeepAliveTab(child: _EncryptTab()),
                KeepAliveTab(child: _DecryptTab()),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// ثلاث خطوات موجّهة: النص ← المستلمون ← النتيجة (NFR-08).
class _EncryptTab extends StatefulWidget {
  const _EncryptTab();

  @override
  State<_EncryptTab> createState() => _EncryptTabState();
}

class _EncryptTabState extends State<_EncryptTab> {
  final _text = TextEditingController();
  final Set<int> _selected = {};
  List<ContactInfo> _contacts = [];
  List<KeyInfo> _myKeys = [];
  int? _signingKey;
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
    final keys = await KeysService.listKeys();
    if (mounted) {
      setState(() {
        _contacts = list;
        _myKeys = keys;
        if (!keys.any((k) => k.keyId == _signingKey)) {
          // قد تُقفل الجلسة أثناء التحميل، فلا يُفترض وجود مفتاح مفتوح.
          _signingKey = keys
              .where((k) => KeysService.isSessionKey(k.keyId))
              .map((k) => k.keyId)
              .firstOrNull;
        }
      });
    }
  }

  Future<void> _encrypt() async {
    setState(() => _busy = true);
    try {
      // مفتاح غير مفتاح الجلسة يُفتح بكلمة مروره لهذه العملية فقط (UC-03).
      final armored = await runWithMyKey<String>(
        context,
        keyId: _signingKey ?? KeysService.sessionKeyId(),
        prompt: (owner) => 'أدخل كلمة مرور مفتاح التوقيع «$owner».',
        action: (key) =>
            MessagingService.encrypt(_text.text, _selected.toList(), key: key),
      );
      if (!mounted) return;
      setState(() {
        _result = armored;
        if (armored == null) _step = 1;
      });
    } catch (e) {
      if (mounted) {
        setState(() => _step = 1);
        showError(context, e);
      }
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

  void _toggle(ContactInfo c, bool on) {
    setState(() {
      if (!on) {
        _selected.remove(c.contactId);
      } else if (_selected.length < 10) {
        _selected.add(c.contactId);
      } else {
        showError(context, 'الحد الأقصى عشرة مستلمين');
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final result = _result;
    if (result != null) {
      return PageList(
        children: [
          ResultPanel.sealed(
            title: 'شُفّرت الرسالة ووُقّعت',
            subtitle:
                'عدد المستلمين: ${_selected.length}. أرسلها عبر أي تطبيق.',
            children: [MonoBlock(result)],
          ),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              FilledButton.icon(
                onPressed: () => copyText(context, result, 'الرسالة المشفّرة'),
                icon: const Icon(Icons.copy),
                label: const Text('نسخ الرسالة'),
              ),
              if (canShareText)
                OutlinedButton.icon(
                  onPressed: () => shareText(result),
                  icon: const Icon(Icons.share),
                  label: const Text('مشاركة'),
                ),
              TextButton(onPressed: _restart, child: const Text('رسالة جديدة')),
            ],
          ),
        ],
      );
    }
    return GuidedStepper(
      currentStep: _step,
      onStepTapped: _busy
          ? null
          : (i) {
              if (i < _step) setState(() => _step = i);
            },
      controlsBuilder: (context, details) {
        if (_step == 2) return const SizedBox.shrink();
        return StepActions(
          label: _step == 1 ? 'تشفير الرسالة' : 'التالي',
          onNext: _next,
          onBack: _step > 0 ? () => setState(() => _step--) : null,
        );
      },
      steps: [
        guidedStep(
          title: const Text('نص الرسالة'),
          isActive: true,
          content: TextField(
            controller: _text,
            minLines: 3,
            maxLines: 8,
            decoration: const InputDecoration(hintText: 'اكتب ما تريد حمايته'),
          ),
        ),
        guidedStep(
          title: const Text('المستلمون'),
          subtitle: _selected.isEmpty ? null : Text('${_selected.length} محدد'),
          isActive: _step >= 1,
          content: _contacts.isEmpty
              ? const EmptyHint(
                  icon: Icons.group_outlined,
                  text: 'لا توجد جهات اتصال. استورد مفتاحًا من صفحة المفاتيح.',
                )
              : Column(
                  children: [
                    if (_myKeys.length > 1) ...[
                      DropdownButtonFormField<int>(
                        key: ValueKey(_myKeys.length),
                        isExpanded: true,
                        initialValue: _signingKey,
                        decoration: const InputDecoration(
                          labelText: 'مفتاح التوقيع',
                        ),
                        items: [
                          for (final k in _myKeys)
                            DropdownMenuItem(
                              value: k.keyId,
                              child: Text(
                                KeysService.isSessionKey(k.keyId)
                                    ? '${k.ownerName} (المفتوح الآن)'
                                    : k.ownerName,
                              ),
                            ),
                        ],
                        onChanged: (v) => setState(() => _signingKey = v),
                      ),
                      const SizedBox(height: 8),
                    ],
                    for (final c in _contacts)
                      CheckboxListTile(
                        contentPadding: EdgeInsets.zero,
                        value: _selected.contains(c.contactId),
                        onChanged: (v) => _toggle(c, v == true),
                        title: Text(c.displayName),
                        subtitle: Align(
                          alignment: AlignmentDirectional.centerStart,
                          child: TrustBadge(verified: c.verified),
                        ),
                      ),
                  ],
                ),
        ),
        guidedStep(
          title: const Text('التشفير'),
          isActive: _step >= 2,
          content: const Center(
            child: Padding(
              padding: EdgeInsets.all(12),
              child: CircularProgressIndicator(),
            ),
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
  MessageSender? _sender;
  String? _error;
  final _keyChooser = MyKeyChooser();
  final _resultKey = GlobalKey();
  List<ContactInfo> _contacts = [];

  /// جهة الاتصال المختارة مفتاحًا عامًا للمرسل.
  int? _senderContact;

  @override
  void initState() {
    super.initState();
    _syncKeys();
    _loadContacts();
  }

  Future<void> _loadContacts() async {
    final list = await MessagingService.listContacts();
    if (mounted) setState(() => _contacts = list);
  }

  /// جهة الاتصال التي تذكرها الرسالة مرسلًا لها.
  int? get _declaredSender => _sender?.contactId?.toInt();

  /// تنقل الصفحة إلى النتيجة حتى تظهر الرسالة دون تمرير.
  void _revealResult() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final target = _resultKey.currentContext;
      if (target != null && target.mounted) {
        Scrollable.ensureVisible(
          target,
          duration: const Duration(milliseconds: 250),
        );
      }
    });
  }

  @override
  void dispose() {
    _input.dispose();
    _keyChooser.dispose();
    super.dispose();
  }

  /// يحدّث القائمة، ويحدد مسبقًا مفتاحي الموجهة إليه الرسالة (Fig. 3-10).
  Future<void> _syncKeys() {
    final armored = _input.text;
    return _keyChooser.refresh(() async {
      final mine = MessagingService.myRecipientKeys(armored);
      if (mine == null || mine.isEmpty) return null;
      return mine.firstWhere(
        KeysService.isSessionKey,
        orElse: () => mine.first,
      );
    });
  }

  /// رسالة جديدة: يعود التحديد المسبق بدل الاختيار السابق.
  void _onInputChanged() {
    // نتيجة الرسالة السابقة لا تبقى ظاهرة مع نص جديد.
    setState(() {
      _message = null;
      _error = null;
      _sender = MessagingService.senderOf(_input.text);
      // رسالة جديدة: يعود التحديد المسبق لمرسلها.
      _senderContact = _declaredSender;
    });
    _loadContacts();
    _keyChooser.forgetChoice();
    _syncKeys();
  }

  Future<void> _paste() async {
    final data = await Clipboard.getData(Clipboard.kTextPlain);
    if (data?.text != null) {
      _input.text = data!.text!;
      _onInputChanged();
    }
  }

  /// يمسح الرسالة المشفّرة ومعها أي نتيجة ظاهرة، فلا يبقى النص الصريح على الشاشة.
  void _clear() {
    _input.clear();
    _onInputChanged();
  }

  Future<void> _decrypt() async {
    setState(() {
      _busy = true;
      _message = null;
      _error = null;
    });
    try {
      final armored = _input.text;
      final mine = MessagingService.myRecipientKeys(armored);
      // صيغة غير صالحة: الفك نفسه يرفض بسببها ويسجل العملية.
      if (mine == null) {
        await MessagingService.decrypt(armored);
        return;
      }
      // المفتاح المختار يجب أن يكون مفتاح المرسل نفسه (FR-11).
      if (_senderContact != null && _senderContact != _declaredSender) {
        await MessagingService.rejectWrongSender();
        return;
      }
      await _syncKeys();
      final keyId = _keyChooser.selected;
      // المفتاح المختار ليس بين المستلمين: رفض مسجَّل دون طلب كلمة مرور.
      if (keyId == null || !mine.contains(keyId)) {
        await MessagingService.rejectNotForMe();
        return;
      }
      if (!mounted) return;
      final message = await runWithMyKey<DecryptedMessage>(
        context,
        keyId: keyId,
        prompt: (owner) =>
            'هذه الرسالة موجهة لمفتاحك «$owner»، أدخل كلمة مروره.',
        action: (key) => MessagingService.decrypt(armored, key: key),
      );
      if (mounted) setState(() => _message = message);
    } catch (e) {
      // سبب الرفض واضح ولا يُعرض أي جزء من المحتوى (NFR-03, FR-11).
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) {
        setState(() => _busy = false);
        _revealResult();
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final message = _message;
    return PageList(
      children: [
        TextField(
          controller: _input,
          minLines: 4,
          maxLines: 8,
          textDirection: TextDirection.ltr,
          style: AppTheme.mono.copyWith(fontSize: 12),
          onChanged: (_) => _onInputChanged(),
          decoration: const InputDecoration(
            labelText: 'الرسالة المشفّرة',
            alignLabelWithHint: true,
            hintText: 'ALHARIS1.',
            hintTextDirection: TextDirection.ltr,
          ),
        ),
        const SizedBox(height: 12),
        MyKeyDropdown(chooser: _keyChooser, subject: 'الرسالة موجّهة'),
        const SizedBox(height: 12),
        _SenderKeyPicker(
          contacts: _contacts,
          selected: _senderContact,
          sender: _sender,
          hasText: _input.text.trim().isNotEmpty,
          showFingerprint: message == null,
          onChanged: (id) => setState(() {
            _senderContact = id;
            _message = null;
            _error = null;
          }),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            OutlinedButton.icon(
              onPressed: _paste,
              icon: const Icon(Icons.paste),
              label: const Text('لصق'),
            ),
            const SizedBox(width: 8),
            OutlinedButton.icon(
              onPressed: _busy || _input.text.isEmpty ? null : _clear,
              icon: const Icon(Icons.delete_outline),
              label: const Text('مسح'),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: BusyButton(
                label: 'فك الرسالة',
                onPressed: _decrypt,
                busy: _busy,
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        KeyedSubtree(
          key: _resultKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_error != null)
                ResultPanel.rejected(title: 'رُفضت الرسالة', subtitle: _error),
              if (message != null) _DecryptedResult(message),
            ],
          ),
        ),
      ],
    );
  }
}

/// نتيجة الفك: الرسالة أولًا، ثم ما يثبت مصدرها (FR-11).
class _DecryptedResult extends StatelessWidget {
  const _DecryptedResult(this.message);

  final DecryptedMessage message;

  @override
  Widget build(BuildContext context) {
    return ResultPanel.sealed(
      title: 'نص الرسالة',
      children: [
        SelectableText(
          message.text,
          style: const TextStyle(fontSize: 20, height: 1.5),
        ),
        Align(
          alignment: AlignmentDirectional.centerStart,
          child: TextButton.icon(
            onPressed: () => copyText(context, message.text, 'نص الرسالة'),
            icon: const Icon(Icons.copy),
            label: const Text('نسخ'),
          ),
        ),
        const Divider(),
        const SizedBox(height: 4),
        Wrap(
          spacing: 8,
          runSpacing: 4,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            const Text('التوقيع سليم'),
            Text('من ${message.senderName}'),
            TrustBadge(verified: message.senderVerified),
          ],
        ),
        const SizedBox(height: 8),
        FingerprintPlate(message.senderFingerprint),
      ],
    );
  }
}

/// اختيار مفتاح المرسل العام الذي يُتحقق به من التوقيع. يُحدَّد مسبقًا من بصمة
/// المرسل في الظرف، وأي مفتاح آخر يُرفض لأنه لا يطابق توقيع الرسالة (FR-11).
class _SenderKeyPicker extends StatelessWidget {
  const _SenderKeyPicker({
    required this.contacts,
    required this.selected,
    required this.sender,
    required this.hasText,
    required this.showFingerprint,
    required this.onChanged,
  });

  final List<ContactInfo> contacts;
  final int? selected;
  final MessageSender? sender;
  final bool hasText;
  final bool showFingerprint;
  final ValueChanged<int?> onChanged;

  @override
  Widget build(BuildContext context) {
    final sender = this.sender;
    final declared = sender?.contactId?.toInt();
    // قائمة جهات الاتصال تُحمَّل لاحقًا، فقد لا تضم المختار بعد.
    final value = contacts.any((c) => c.contactId.toInt() == selected)
        ? selected
        : null;
    final String? note;
    if (hasText && sender == null) {
      note = 'تعذرت قراءة المرسل من هذا النص.';
    } else if (sender != null && declared == null) {
      note =
          'هذا المرسل ليس في جهات اتصالك. أضف مفتاحه العام أولًا ثم فك الرسالة.';
    } else if (sender != null && value != declared) {
      note = 'المفتاح المختار ليس مفتاح مرسل هذه الرسالة.';
    } else {
      note = null;
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        DropdownButtonFormField<int>(
          key: ValueKey('$value/${contacts.length}'),
          isExpanded: true,
          initialValue: value,
          decoration: const InputDecoration(
            labelText: 'مفتاح المرسل العام الذي يتحقق من التوقيع',
          ),
          hint: const Text('يُحدَّد تلقائيًا من الرسالة بعد لصقها.'),
          items: [
            for (final c in contacts)
              DropdownMenuItem(
                value: c.contactId.toInt(),
                child: Text(c.displayName, overflow: TextOverflow.ellipsis),
              ),
          ],
          onChanged: onChanged,
        ),
        if (note != null) ...[const SizedBox(height: 8), NoteLine(note)],
        if (sender != null && showFingerprint) ...[
          const SizedBox(height: 8),
          FingerprintPlate(sender.fingerprint, label: 'بصمة المرسل'),
        ],
      ],
    );
  }
}
