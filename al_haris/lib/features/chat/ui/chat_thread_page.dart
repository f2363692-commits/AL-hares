import 'dart:async';

import 'package:flutter/material.dart';

import '../../../core/utils/ui_helpers.dart';
import '../../../core/widgets/ui_kit.dart';
import '../data/chat_service.dart';

/// شاشة المحادثة: شريط التشفير وشارة المسار وشارة تحقق لكل رسالة (Fig. 3-15).
class ChatThreadPage extends StatefulWidget {
  const ChatThreadPage({
    super.key,
    required this.contact,
    required this.verified,
  });

  final ChatContact contact;

  /// حالة التوثيق عند فتح الشاشة، بعد نافذة مطابقة البصمة إن ظهرت.
  final bool verified;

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
  bool _sending = false;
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
    try {
      await _service.refreshPath(_contactId);
      if (mounted) setState(() {});
    } catch (_) {
      // أُغلق الاتصال بين دورتين؛ سيصل حدث الإغلاق.
    }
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
    if (_endpoint == null) return;
    setState(() {
      _connecting = true;
      _failure = null;
    });
    try {
      await _service.start();
      await _service.connect(_contactId);
    } catch (e) {
      if (mounted) setState(() => _failure = errorText(e));
    } finally {
      if (mounted) setState(() => _connecting = false);
    }
  }

  Future<void> _send() async {
    final body = _input.text.trim();
    if (body.isEmpty || _sending) return;
    setState(() => _sending = true);
    try {
      final message = await _service.send(_contactId, body);
      _input.clear();
      if (!mounted) return;
      setState(() => _messages = [..._messages, message]);
      _toBottom();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _editEndpoint() async {
    final value = await askEndpoint(context, _endpoint);
    if (value == null) return;
    if (!_service.isValidEndpoint(value)) {
      if (mounted) showError(context, 'عنوان الاتصال غير صالح');
      return;
    }
    await _service.setEndpoint(_contactId, value);
    if (!mounted) return;
    setState(() => _endpoint = value);
    await _connect();
  }

  Future<void> _delete() async {
    final ok = await confirm(
      context,
      'حذف المحادثة',
      'ستُحذف كل الرسائل المحفوظة مع هذه الجهة.',
      action: 'حذف المحادثة',
    );
    if (!ok) return;
    await _service.deleteConversation(_contactId);
    await _load();
  }

  void _info() {
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (context) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              widget.contact.displayName,
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: 4),
            TrustBadge(verified: widget.verified),
            const SizedBox(height: 12),
            FingerprintPlate(widget.contact.fingerprint),
          ],
        ),
      ),
    );
  }

  /// لافتة الحالة تحت الشريط العلوي؛ توجّه إلى الخطوة التالية.
  Widget? _statusBanner() {
    if (_endpoint == null) {
      return _Banner(
        text: 'أضف عنوان اتصال هذه الجهة لتبدأ المحادثة.',
        action: 'إضافة العنوان',
        onAction: _editEndpoint,
      );
    }
    if (_failure != null) {
      // الطرف غير متصل: اقتراح الظرف عبر قناة خارجية (UC-09 2a).
      return _Banner(
        text:
            '$_failure. يجب أن يفتح الطرف الآخر المحادثة أيضًا. '
            'أو أرسل رسالة مشفّرة عبر أي تطبيق من قسم الرسائل.',
        action: 'إعادة الاتصال',
        onAction: _connecting ? null : _connect,
      );
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final connected = _service.connOf(_contactId) != null;
    final direct = _service.directOf(_contactId);
    final (pathLabel, pathIcon) = !connected
        ? ('غير متصل', Icons.link_off)
        : direct == null
        ? ('جارٍ تحديد المسار', Icons.more_horiz)
        : direct
        ? ('مباشر', Icons.bolt)
        : ('عبر مُرحّل', Icons.alt_route);
    final banner = _statusBanner();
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
            tooltip: 'معلومات الجهة',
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
            color: colors.surfaceContainer,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            child: Row(
              children: [
                const Icon(Icons.lock, size: 16),
                const SizedBox(width: 6),
                const Expanded(
                  child: Text(
                    'الجلسة مشفّرة AES-256-GCM و RSA-PSS',
                    style: TextStyle(fontSize: 12),
                  ),
                ),
                Icon(pathIcon, size: 16, color: colors.tertiary),
                const SizedBox(width: 4),
                Text(
                  pathLabel,
                  style: TextStyle(
                    fontSize: 12,
                    color: colors.tertiary,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ],
            ),
          ),
          // شريط ثابت: رسائل هذه الجهة تبقى "غير موثّقة" (FR-28).
          if (!widget.verified)
            Container(
              width: double.infinity,
              color: colors.errorContainer,
              padding: const EdgeInsetsDirectional.fromSTEB(16, 4, 4, 4),
              child: Row(
                children: [
                  Icon(
                    Icons.warning_amber_rounded,
                    size: 18,
                    color: colors.onErrorContainer,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'جهة غير موثّقة: لم تطابق بصمتها بعد.',
                      style: TextStyle(color: colors.onErrorContainer),
                    ),
                  ),
                  TextButton(onPressed: _info, child: const Text('عرض البصمة')),
                ],
              ),
            ),
          if (_connecting) const LinearProgressIndicator(),
          ?banner,
          Expanded(
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 760),
                child: _messages.isEmpty
                    ? const Center(
                        child: EmptyHint(
                          icon: Icons.forum_outlined,
                          text: 'لا رسائل بعد.',
                        ),
                      )
                    : ListView.builder(
                        controller: _scroll,
                        padding: const EdgeInsets.all(12),
                        itemCount: _messages.length,
                        itemBuilder: (context, i) =>
                            _bubble(_messages[i], colors),
                      ),
              ),
            ),
          ),
          SafeArea(
            top: false,
            child: Center(
              heightFactor: 1,
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 760),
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
                            isDense: true,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      IconButton.filled(
                        tooltip: 'إرسال',
                        onPressed: connected && !_sending ? _send : null,
                        icon: const Icon(Icons.send),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _bubble(ChatMessage message, ColorScheme colors) {
    final mine = message.direction == 'sent';
    final foreground = mine ? colors.onPrimaryContainer : colors.onSurface;
    return Align(
      // رسائلي في بداية السطر (يمين العربية)، ورسائل الطرف في نهايته.
      alignment: mine
          ? AlignmentDirectional.centerStart
          : AlignmentDirectional.centerEnd,
      child: Container(
        constraints: const BoxConstraints(maxWidth: 420),
        margin: const EdgeInsets.symmetric(vertical: 4),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: mine ? colors.primaryContainer : colors.surfaceContainerHigh,
          borderRadius: BorderRadius.circular(14),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SelectableText(message.body, style: TextStyle(color: foreground)),
            const SizedBox(height: 4),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                TrustBadge(verified: message.verified),
                const SizedBox(width: 8),
                Text(
                  formatTime(message.sentAt),
                  style: TextStyle(fontSize: 11, color: foreground),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _Banner extends StatelessWidget {
  const _Banner({
    required this.text,
    required this.action,
    required this.onAction,
  });

  final String text;
  final String action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      width: double.infinity,
      color: colors.tertiaryContainer,
      padding: const EdgeInsets.fromLTRB(16, 10, 16, 6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(text, style: TextStyle(color: colors.onTertiaryContainer)),
          Align(
            alignment: AlignmentDirectional.centerEnd,
            child: TextButton(onPressed: onAction, child: Text(action)),
          ),
        ],
      ),
    );
  }
}
