import 'package:flutter/material.dart';

import '../../../core/widgets/ui_kit.dart';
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
    final colors = theme.colorScheme;
    return PageList(
      children: [
        Row(
          children: [
            const SealMark(size: 56),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'الحارس',
                    style: theme.textTheme.headlineSmall?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  Row(
                    children: [
                      Icon(Icons.wifi_off, size: 14, color: colors.tertiary),
                      const SizedBox(width: 4),
                      Text(
                        'محلي ومعزول',
                        style: TextStyle(color: colors.tertiary, fontSize: 13),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 20),
        LayoutBuilder(
          builder: (context, box) {
            final columns = box.maxWidth >= 560 ? 4 : 2;
            const gap = 10.0;
            final width = (box.maxWidth - gap * (columns - 1)) / columns;
            return Wrap(
              spacing: gap,
              runSpacing: gap,
              children: [
                _task(
                  width,
                  Icons.mail_lock_outlined,
                  'شفّر رسالة',
                  'نص موقّع يُرسل عبر أي تطبيق',
                  () => widget.onNavigate(2),
                ),
                _task(
                  width,
                  Icons.image_outlined,
                  'أخفِ بيانات',
                  'داخل صورة أو صوت أو نص',
                  () => widget.onNavigate(3),
                ),
                _task(
                  width,
                  Icons.folder_zip_outlined,
                  'احمِ ملفات',
                  'في حاوية مشفّرة واحدة',
                  () => widget.onNavigate(4),
                ),
                _task(
                  width,
                  Icons.chat_outlined,
                  'ابدأ محادثة',
                  'مباشرة بين جهازين بلا خادم',
                  widget.onOpenChat,
                ),
              ],
            );
          },
        ),
        const SizedBox(height: 20),
        FutureBuilder(
          future: _stats,
          builder: (context, snap) {
            final stats = snap.data;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    _counter('مفاتيح', stats?.keyCount),
                    const SizedBox(width: 24),
                    _counter('عمليات مسجّلة', stats?.operationCount),
                  ],
                ),
                const SizedBox(height: 16),
                Text('آخر العمليات', style: theme.textTheme.titleMedium),
                if (stats != null && stats.recent.isEmpty)
                  const EmptyHint(icon: Icons.history, text: 'لا توجد عمليات'),
                if (stats != null)
                  for (final entry in stats.recent) AuditTile(entry),
              ],
            );
          },
        ),
        const Divider(),
        Text('الخوارزميات المستخدمة', style: theme.textTheme.titleMedium),
        const SizedBox(height: 4),
        Text(
          'AES-256-GCM و RSA-OAEP و RSA-PSS و LSB. '
          'كل العمليات تتم على هذا الجهاز. الإصدار ${HomeService.coreVersion()}.',
          style: theme.textTheme.bodySmall,
        ),
      ],
    );
  }

  Widget _task(
    double width,
    IconData icon,
    String title,
    String note,
    VoidCallback onTap,
  ) {
    final theme = Theme.of(context);
    return SizedBox(
      width: width,
      child: Material(
        color: theme.colorScheme.surfaceContainerLow,
        borderRadius: BorderRadius.circular(14),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(14),
            // حد أدنى لا ثابت: خط النظام قد يكون مكبَّرًا.
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 92),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(icon, color: theme.colorScheme.primary),
                  const SizedBox(height: 8),
                  Text(
                    title,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    note,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.bodySmall,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _counter(String label, int? value) {
    final theme = Theme.of(context);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.baseline,
      textBaseline: TextBaseline.alphabetic,
      children: [
        Text(value?.toString() ?? '–', style: theme.textTheme.titleLarge),
        const SizedBox(width: 6),
        Text(label, style: theme.textTheme.bodyMedium),
      ],
    );
  }
}
