import 'dart:async';

import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/utils/ui_helpers.dart';
import '../../../core/widgets/ui_kit.dart';
import '../../keys/data/keys_service.dart' show KeysService;
import '../data/chat_service.dart';
import 'chat_thread_page.dart';

/// قائمة المحادثات مع بحث وفلتر "الموثّقون" (Fig. 3-15).
class ChatPage extends StatefulWidget {
  const ChatPage({super.key});

  @override
  State<ChatPage> createState() => _ChatPageState();
}

class _ChatPageState extends State<ChatPage> {
  final _service = ChatService.instance;
  final _search = TextEditingController();
  StreamSubscription<ChatEvent>? _sub;
  List<ChatContact> _contacts = [];
  bool _verifiedOnly = false;
  String? _address;
  String? _startError;

  @override
  void initState() {
    super.initState();
    _sub = _service.events.listen(_onEvent);
    _load();
    _start();
  }

  @override
  void dispose() {
    _sub?.cancel();
    _search.dispose();
    super.dispose();
  }

  Future<void> _start() async {
    try {
      final address = await _service.start();
      if (mounted) setState(() => _address = address);
    } catch (e) {
      if (mounted) setState(() => _startError = errorText(e));
    }
  }

  Future<void> _load() async {
    final list = await _service.contacts();
    if (mounted) {
      setState(() {
        _contacts = list;
      });
    }
  }

  void _onEvent(ChatEvent event) {
    if (!mounted) return;
    if (event.kind == ChatEventKind.rejected && event.contactId == null) {
      showError(context, event.text ?? 'رُفض اتصال');
    }
    _load();
  }

  /// لا تبدأ محادثة مع جهة غير موثّقة دون رؤية بصمتها والاختيار صراحة (FR-26).
  /// الجلسة القائمة (الواردة مثلًا) تُفتح مباشرة وتحمل شريط التحذير نفسه.
  Future<void> _open(ChatContact contact) async {
    var verified = contact.verified;
    if (!verified && _service.connOf(contact.contactId) == null) {
      final choice = await showDialog<_VerifyChoice>(
        context: context,
        builder: (_) => _VerifyDialog(contact: contact),
      );
      if (choice == null || !mounted) return;
      if (choice == _VerifyChoice.matched) {
        try {
          await KeysService.markVerified(contact.contactId);
          verified = true;
        } catch (e) {
          if (mounted) showError(context, e);
          return;
        }
      }
      if (!mounted) return;
    }
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => ChatThreadPage(contact: contact, verified: verified),
      ),
    );
    _load();
  }

  String _statusOf(ChatContact c) {
    if (_service.connOf(c.contactId) != null) return 'متصل الآن';
    if (c.endpointId == null) return 'لا يوجد عنوان اتصال';
    final last = c.lastMessageAt;
    return last == null ? 'لا رسائل بعد' : 'آخر رسالة ${formatTime(last)}';
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final query = _search.text.trim();
    final shown = _contacts.where((c) {
      if (_verifiedOnly && !c.verified) return false;
      return query.isEmpty || c.displayName.contains(query);
    }).toList();
    final address = _address;
    return Scaffold(
      appBar: AppBar(title: const Text('المحادثة')),
      body: PageList(
        children: [
          if (_startError != null)
            ResultPanel.rejected(
              title: 'لم تبدأ المحادثة',
              subtitle: _startError,
              children: [
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: TextButton(
                    onPressed: () {
                      setState(() => _startError = null);
                      _start();
                    },
                    child: const Text('إعادة المحاولة'),
                  ),
                ),
              ],
            ),
          if (address != null)
            Card(
              child: Padding(
                padding: const EdgeInsetsDirectional.fromSTEB(16, 8, 4, 8),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'عنوان اتصالي',
                            style: theme.textTheme.titleSmall,
                          ),
                          SizedBox(
                            width: double.infinity,
                            child: Text(
                              address,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              textDirection: TextDirection.ltr,
                              style: AppTheme.mono.copyWith(fontSize: 12),
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: 'نسخ العنوان',
                      icon: const Icon(Icons.copy),
                      onPressed: () => copyText(context, address, 'العنوان'),
                    ),
                  ],
                ),
              ),
            ),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _search,
                  onChanged: (_) => setState(() {}),
                  decoration: const InputDecoration(
                    hintText: 'بحث بالاسم',
                    prefixIcon: Icon(Icons.search),
                    isDense: true,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              FilterChip(
                label: const Text('الموثّقون'),
                selected: _verifiedOnly,
                onSelected: (v) => setState(() => _verifiedOnly = v),
              ),
            ],
          ),
          const SizedBox(height: 8),
          if (shown.isEmpty)
            EmptyHint(
              icon: Icons.chat_bubble_outline,
              text: _contacts.isEmpty
                  ? 'لا توجد جهات اتصال. استورد مفتاحًا من صفحة المفاتيح ثم عد إلى هنا.'
                  : 'لا نتائج مطابقة.',
            ),
          for (final c in shown)
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: CircleAvatar(
                child: Text(c.displayName.characters.first),
              ),
              title: Text(c.displayName),
              subtitle: Text(_statusOf(c), maxLines: 1),
              trailing: TrustBadge(verified: c.verified),
              onTap: () => _open(c),
            ),
        ],
      ),
    );
  }
}

enum _VerifyChoice { matched, continueUnverified }

/// عرض بصمة الجهة قبل بدء المحادثة (UC-09 خطوة 1).
class _VerifyDialog extends StatelessWidget {
  const _VerifyDialog({required this.contact});

  final ChatContact contact;

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text('${contact.displayName} غير موثَّقة'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('طابق هذه البصمة مع صاحبها عبر قناة أخرى قبل أن تثق به.'),
          const SizedBox(height: 12),
          FingerprintPlate(contact.fingerprint),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('إلغاء'),
        ),
        TextButton(
          onPressed: () =>
              Navigator.pop(context, _VerifyChoice.continueUnverified),
          child: const Text('متابعة دون تحقق'),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(context, _VerifyChoice.matched),
          child: const Text('طابقت البصمة'),
        ),
      ],
    );
  }
}
