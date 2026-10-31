import 'package:flutter/material.dart';

import '../../../core/session/app_session.dart';
import '../../audit/ui/audit_page.dart';
import '../../chat/ui/chat_page.dart';
import '../../containers/ui/containers_page.dart';
import '../../keys/ui/keys_page.dart';
import '../../messaging/ui/messaging_page.dart';
import '../../settings/ui/settings_page.dart';
import '../../stego/ui/stego_page.dart';
import 'home_page.dart';

/// الهيكل العام: خمسة أقسام، والمحادثة والسجل والإعدادات من الشريط العلوي.
class ShellPage extends StatefulWidget {
  const ShellPage({super.key});

  @override
  State<ShellPage> createState() => _ShellPageState();
}

class _ShellPageState extends State<ShellPage> {
  int _index = 0;

  static const _titles = [
    'الرئيسية',
    'المفاتيح',
    'الرسائل',
    'الإخفاء',
    'الحاويات',
  ];

  void _push(Widget page) {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => page));
  }

  @override
  Widget build(BuildContext context) {
    final pages = [
      HomePage(
        visible: _index == 0,
        onNavigate: (i) => setState(() => _index = i),
        onOpenChat: () => _push(const ChatPage()),
      ),
      const KeysPage(),
      const MessagingPage(),
      const StegoPage(),
      const ContainersPage(),
    ];
    return Scaffold(
      appBar: AppBar(
        title: Text(_titles[_index]),
        actions: [
          IconButton(
            tooltip: 'المحادثة',
            icon: const Icon(Icons.chat_outlined),
            onPressed: () => _push(const ChatPage()),
          ),
          IconButton(
            tooltip: 'السجل',
            icon: const Icon(Icons.history),
            onPressed: () => _push(const AuditPage()),
          ),
          IconButton(
            tooltip: 'الإعدادات',
            icon: const Icon(Icons.settings_outlined),
            onPressed: () => _push(const SettingsPage()),
          ),
          IconButton(
            tooltip: 'قفل',
            icon: const Icon(Icons.lock_outline),
            onPressed: AppSession.instance.lock,
          ),
        ],
      ),
      body: IndexedStack(index: _index, children: pages),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (i) => setState(() => _index = i),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.home_outlined),
            label: 'الرئيسية',
          ),
          NavigationDestination(
            icon: Icon(Icons.key_outlined),
            label: 'المفاتيح',
          ),
          NavigationDestination(
            icon: Icon(Icons.mail_lock_outlined),
            label: 'الرسائل',
          ),
          NavigationDestination(
            icon: Icon(Icons.image_outlined),
            label: 'الإخفاء',
          ),
          NavigationDestination(
            icon: Icon(Icons.folder_zip_outlined),
            label: 'الحاويات',
          ),
        ],
      ),
    );
  }
}
