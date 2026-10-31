import 'package:flutter/material.dart';

import '../../audit/data/audit_service.dart';
import '../../audit/ui/audit_page.dart';
import '../data/home_service.dart';

/// الرئيسية: الهوية والخوارزميات والعدادات والروابط وآخر العمليات (Fig. 3-7).
class HomePage extends StatefulWidget {
  const HomePage({
    super.key,
    required this.visible,
    required this.onNavigate,
    required this.onOpenChat,
  });

  /// الصفحة داخل IndexedStack؛ تُحدَّث بياناتها كلما عادت ظاهرة.
  final bool visible;

  /// الانتقال إلى قسم آخر في الهيكل العام.
  final ValueChanged<int> onNavigate;
  final VoidCallback onOpenChat;

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  late Future<HomeStats> _stats = AuditService.homeStats();

  @override
  void didUpdateWidget(HomePage old) {
    super.didUpdateWidget(old);
    if (widget.visible && !old.visible) {
      _stats = AuditService.homeStats();
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          children: [
            Icon(
              Icons.shield_outlined,
              size: 48,
              color: theme.colorScheme.primary,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('الحارس', style: theme.textTheme.headlineSmall),
                  Text(
                    'الإصدار ${HomeService.coreVersion()}',
                    style: theme.textTheme.bodySmall,
                  ),
                ],
              ),
            ),
            const Chip(
              avatar: Icon(Icons.verified_user_outlined, size: 18),
              label: Text('محلي ومعزول'),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('الخوارزميات', style: theme.textTheme.titleMedium),
                const SizedBox(height: 8),
                const Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  children: [
                    Chip(label: Text('AES-256-GCM')),
                    Chip(label: Text('RSA-OAEP')),
                    Chip(label: Text('RSA-PSS')),
                    Chip(label: Text('LSB')),
                  ],
                ),
              ],
            ),
          ),
        ),
        FutureBuilder(
          future: _stats,
          builder: (context, snap) {
            final stats = snap.data;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    _counter('المفاتيح', stats?.keyCount),
                    _counter('العمليات', stats?.operationCount),
                  ],
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  children: [
                    ActionChip(
                      avatar: const Icon(Icons.mail_lock_outlined, size: 18),
                      label: const Text('رسالة مشفّرة'),
                      onPressed: () => widget.onNavigate(2),
                    ),
                    ActionChip(
                      avatar: const Icon(Icons.image_outlined, size: 18),
                      label: const Text('إخفاء'),
                      onPressed: () => widget.onNavigate(3),
                    ),
                    ActionChip(
                      avatar: const Icon(Icons.folder_zip_outlined, size: 18),
                      label: const Text('حاوية'),
                      onPressed: () => widget.onNavigate(4),
                    ),
                    ActionChip(
                      avatar: const Icon(Icons.chat_outlined, size: 18),
                      label: const Text('محادثة'),
                      onPressed: widget.onOpenChat,
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Text('آخر العمليات', style: theme.textTheme.titleMedium),
                if (stats != null && stats.recent.isEmpty)
                  const Padding(
                    padding: EdgeInsets.all(12),
                    child: Text('لا توجد عمليات'),
                  ),
                if (stats != null)
                  for (final entry in stats.recent) AuditTile(entry),
              ],
            );
          },
        ),
      ],
    );
  }

  Widget _counter(String label, int? value) {
    return Expanded(
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            children: [
              Text(
                value?.toString() ?? '—',
                style: Theme.of(context).textTheme.headlineSmall,
              ),
              Text(label),
            ],
          ),
        ),
      ),
    );
  }
}
