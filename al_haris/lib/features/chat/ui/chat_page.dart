import 'dart:async';

import 'package:flutter/material.dart';

import '../../../core/utils/ui_helpers.dart';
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
    if (mounted) setState(() => _contacts = list);
  }

  void _onEvent(ChatEvent event) {
    if (!mounted) return;
    if (event.kind == ChatEventKind.rejected && event.contactId == null) {
      showError(context, event.text ?? 'رُفض اتصال');
    }
    _load();
  }

  Future<void> _open(ChatContact contact) async {
    await Navigator.of(
      context,
    ).push(MaterialPageRoute(builder: (_) => ChatThreadPage(contact: contact)));
    _load();
  }

  @override
  Widget build(BuildContext context) {
    final query = _search.text.trim();
    final shown = _contacts.where((c) {
      if (_verifiedOnly && !c.verified) return false;
      return query.isEmpty || c.displayName.contains(query);
    }).toList();
    return Scaffold(
      appBar: AppBar(title: const Text('المحادثة')),
      body: Column(
        children: [
          if (_startError != null)
            MaterialBanner(
              content: Text(_startError!),
              actions: [
                TextButton(
                  onPressed: () {
                    setState(() => _startError = null);
                    _start();
                  },
                  child: const Text('إعادة المحاولة'),
                ),
              ],
            ),
          if (_address != null)
            ListTile(
              dense: true,
              leading: const Icon(Icons.wifi_tethering),
              title: const Text('عنوان اتصالي'),
              subtitle: Text(
                _address!,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                textDirection: TextDirection.ltr,
              ),
              trailing: IconButton(
                tooltip: 'نسخ',
                icon: const Icon(Icons.copy),
                onPressed: () => copyText(context, _address!, 'العنوان'),
              ),
            ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _search,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(
                      hintText: 'بحث',
                      prefixIcon: Icon(Icons.search),
                      isDense: true,
                      border: OutlineInputBorder(),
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
          ),
          Expanded(
            child: shown.isEmpty
                ? const Center(child: Text('لا توجد جهات اتصال'))
                : ListView(
                    children: [
                      for (final c in shown)
                        ListTile(
                          leading: CircleAvatar(
                            child: Text(c.displayName.characters.first),
                          ),
                          title: Text(c.displayName),
                          subtitle: Text(
                            c.endpointId == null
                                ? 'لا يوجد عنوان اتصال'
                                : (c.lastMessageAt ?? 'لا رسائل بعد'),
                            maxLines: 1,
                          ),
                          trailing: Icon(
                            c.verified ? Icons.verified : Icons.help_outline,
                            size: 18,
                          ),
                          onTap: () => _open(c),
                        ),
                    ],
                  ),
          ),
        ],
      ),
    );
  }
}
