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
/// شريط سفلي على الجوال، وشريط جانبي على الشاشات العريضة.
class ShellPage extends StatefulWidget {
  const ShellPage({super.key});

  @override
  State<ShellPage> createState() => _ShellPageState();
}

class _Section {
  const _Section(this.label, this.icon, this.selected);
  final String label;
  final IconData icon;
  final IconData selected;
}

class _ShellPageState extends State<ShellPage> {
  static const _railBreakpoint = 840.0;
  static const _sections = [
    _Section('الرئيسية', Icons.home_outlined, Icons.home),
    _Section('المفاتيح', Icons.key_outlined, Icons.key),
    _Section('الرسائل', Icons.mail_lock_outlined, Icons.mail_lock),
    _Section('الإخفاء', Icons.image_outlined, Icons.image),
    _Section('الحاويات', Icons.folder_zip_outlined, Icons.folder_zip),
  ];

  int _index = 0;

  void _select(int i) => setState(() => _index = i);

  void _push(Widget page) {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => page));
  }

  @override
  Widget build(BuildContext context) {
    final wide = MediaQuery.sizeOf(context).width >= _railBreakpoint;
    final body = IndexedStack(
      index: _index,
      children: [
        HomePage(
          visible: _index == 0,
          onNavigate: _select,
          onOpenChat: () => _push(const ChatPage()),
        ),
        const KeysPage(),
        const MessagingPage(),
        const StegoPage(),
        const ContainersPage(),
      ],
    );
    return Scaffold(
      appBar: AppBar(
        title: Text(_sections[_index].label),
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
          const SizedBox(width: 4),
        ],
      ),
      body: wide
          ? Row(
              children: [
                NavigationRail(
                  selectedIndex: _index,
                  onDestinationSelected: _select,
                  labelType: NavigationRailLabelType.all,
                  destinations: [
                    for (final s in _sections)
                      NavigationRailDestination(
                        icon: Icon(s.icon),
                        selectedIcon: Icon(s.selected),
                        label: Text(s.label),
                      ),
                  ],
                ),
                const VerticalDivider(width: 1),
                Expanded(child: body),
              ],
            )
          : body,
      bottomNavigationBar: wide
          ? null
          : NavigationBar(
              selectedIndex: _index,
              onDestinationSelected: _select,
              destinations: [
                for (final s in _sections)
                  NavigationDestination(
                    icon: Icon(s.icon),
                    selectedIcon: Icon(s.selected),
                    label: s.label,
                  ),
              ],
            ),
    );
  }
}
