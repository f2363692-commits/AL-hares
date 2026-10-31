import 'dart:async';

import 'package:flutter/material.dart';

import '../../../core/utils/ui_helpers.dart';
import '../../keys/ui/keys_page.dart' show FingerprintText;
import '../data/chat_service.dart';

/// شاشة المحادثة: شريط التشفير وشارة المسار وشارة تحقق لكل رسالة (Fig. 3-15).
class ChatThreadPage extends StatefulWidget {
  const ChatThreadPage({super.key, required this.contact});

  final ChatContact contact;

  @override
  State<ChatThreadPage> createState() => _ChatThreadPageState();
}

class _ChatThreadPageState extends State<ChatThreadPage> {
  final _service = ChatService.instance;
  final _input = TextEditingController();
  final _scroll = ScrollController();
  StreamSubscription<ChatEvent>? _sub;
  Timer? _pathTimer;
  List<ChatMessage> _messages = [];
  bool _connecting = false;
  String? _failure;
  late String? _endpoint = widget.contact.endpointId;

  int get _contactId => widget.contact.contactId;

  @override
  void initState() {
    super.initState();
    _sub = _service.events.listen(_onEvent);
    _pathTimer = Timer.periodic(const Duration(seconds: 3), (_) => _pollPath());
    _load();
    _connect();
  }

  @override
  void dispose() {
    _sub?.cancel();
    _pathTimer?.cancel();
    _input.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final list = await _service.messages(_contactId);
    if (!mounted) return;
    setState(() => _messages = list);
    _toBottom();
  }

  void _toBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) _scroll.jumpTo(_scroll.position.maxScrollExtent);
    });
  }

  Future<void> _pollPath() async {
    await _service.refreshPath(_contactId);
    if (mounted) setState(() {});
  }

  void _onEvent(ChatEvent event) {
    if (!mounted) return;
    final mine =
        event.contactId == _contactId ||
        event.connId.toInt() == _service.connOf(_contactId);
    switch (event.kind) {
      case ChatEventKind.message when event.contactId == _contactId:
        setState(() => _messages = [..._messages, event.message!]);
        _toBottom();
      case ChatEventKind.rejected when mine:
        showError(context, event.text ?? 'رُفضت رسالة');
      case ChatEventKind.connected when event.contactId == _contactId:
        setState(() => _failure = null);
      case _:
        setState(() {});
    }
  }

  Future<void> _connect() async {
    if (_service.connOf(_contactId) != null) return;
    if (_endpoint == null) {
      setState(() => _failure = 'أضف عنوان اتصال لهذه الجهة أولًا');
      return;
    }
    setState(() {
      _connecting = true;
      _failure = null;
    });
    try {
      await _service.start();
      await _service.connect(_contactId);
    } catch (e) {
      // الطرف غير متصل: اقتراح الظرف عبر قناة خارجية (UC-09 2a).
      if (mounted) {
        setState(
          () => _failure =
              '${errorText(e)}. يمكنك إرسال ظرف ALHARIS1. عبر أي قناة من صفحة الرسائل.',
        );
      }
    } finally {
      if (mounted) setState(() => _connecting = false);
    }
  }

  Future<void> _send() async {
    final body = _input.text.trim();
    if (body.isEmpty) return;
    try {
      final message = await _service.send(_contactId, body);
      _input.clear();
      if (!mounted) return;
      setState(() => _messages = [..._messages, message]);
      _toBottom();
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _editEndpoint() async {
    final controller = TextEditingController(text: _endpoint ?? '');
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
    if (!_service.isValidEndpoint(value)) {
      if (mounted) showError(context, 'عنوان الاتصال غير صالح');
      return;
    }
    await _service.setEndpoint(_contactId, value);
    setState(() => _endpoint = value);
    await _connect();
  }

  Future<void> _delete() async {
    final ok = await confirm(
      context,
      'حذف المحادثة',
      'ستُحذف كل الرسائل المحفوظة مع هذه الجهة.',
    );
    if (!ok) return;
    await _service.deleteConversation(_contactId);
    await _load();
  }

  void _info() {
    showModalBottomSheet<void>(
      context: context,
      builder: (context) => Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              widget.contact.displayName,
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 8),
            Text(widget.contact.verified ? 'موثَّق' : 'غير موثَّق'),
            const SizedBox(height: 8),
            FingerprintText(widget.contact.fingerprint),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final connected = _service.connOf(_contactId) != null;
    final direct = _service.directOf(_contactId);
    final pathLabel = !connected
        ? 'غير متصل'
        : direct == null
        ? 'جارٍ تحديد المسار'
        : direct
        ? 'مباشر'
        : 'عبر مُرحّل';
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.contact.displayName),
        actions: [
          IconButton(
            tooltip: 'عنوان الاتصال',
            icon: const Icon(Icons.link),
            onPressed: _editEndpoint,
          ),
          IconButton(
            tooltip: 'معلومات',
            icon: const Icon(Icons.info_outline),
            onPressed: _info,
          ),
          IconButton(
            tooltip: 'حذف المحادثة',
            icon: const Icon(Icons.delete_outline),
            onPressed: _delete,
          ),
        ],
      ),
      body: Column(
        children: [
          Container(
            width: double.infinity,
            color: colors.secondaryContainer,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            child: Row(
              children: [
                const Icon(Icons.lock, size: 16),
                const SizedBox(width: 6),
                const Expanded(
                  child: Text(
                    'الجلسة مشفّرة AES-256-GCM · RSA-PSS',
                    style: TextStyle(fontSize: 12),
                  ),
                ),
                Chip(
                  visualDensity: VisualDensity.compact,
                  label: Text(pathLabel, style: const TextStyle(fontSize: 12)),
                ),
              ],
            ),
          ),
          if (_connecting) const LinearProgressIndicator(),
          if (_failure != null)
            MaterialBanner(
              content: Text(_failure!),
              actions: [
                TextButton(
                  onPressed: _connecting ? null : _connect,
                  child: const Text('إعادة المحاولة'),
                ),
              ],
            ),
          Expanded(
            child: ListView.builder(
              controller: _scroll,
              padding: const EdgeInsets.all(12),
              itemCount: _messages.length,
              itemBuilder: (context, i) => _bubble(_messages[i], colors),
            ),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.all(8),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _input,
                      minLines: 1,
                      maxLines: 4,
                      enabled: connected,
                      decoration: InputDecoration(
                        hintText: connected ? 'اكتب رسالة' : 'غير متصل',
                        border: const OutlineInputBorder(),
                        isDense: true,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    tooltip: 'إرسال',
                    onPressed: connected ? _send : null,
                    icon: const Icon(Icons.send),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _bubble(ChatMessage message, ColorScheme colors) {
    final mine = message.direction == 'sent';
    return Align(
      alignment: mine
          ? AlignmentDirectional.centerStart
          : AlignmentDirectional.centerEnd,
      child: Container(
        constraints: const BoxConstraints(maxWidth: 420),
        margin: const EdgeInsets.symmetric(vertical: 4),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: mine
              ? colors.primaryContainer
              : colors.surfaceContainerHighest,
          borderRadius: BorderRadius.circular(12),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SelectableText(message.body),
            const SizedBox(height: 4),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  message.verified ? Icons.verified : Icons.help_outline,
                  size: 14,
                ),
                const SizedBox(width: 4),
                Text(
                  message.verified ? 'موثَّق' : 'غير موثَّق',
                  style: const TextStyle(fontSize: 11),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
