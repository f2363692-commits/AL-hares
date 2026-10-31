import 'package:flutter/material.dart';

import '../../../core/utils/files.dart';
import '../../../core/utils/ui_helpers.dart';
import '../../../core/widgets/ui_kit.dart';
import '../data/audit_service.dart';

/// السجل: قائمة زمنية مع فلتر وتصدير CSV (UC-10, FR-31).
class AuditPage extends StatefulWidget {
  const AuditPage({super.key});

  @override
  State<AuditPage> createState() => _AuditPageState();
}

class _AuditPageState extends State<AuditPage> {
  String? _op;
  DateTimeRange? _range;
  late Future<List<AuditEntry>> _entries = _query();

  Future<List<AuditEntry>> _query() =>
      AuditService.list(op: _op, from: _range?.start, to: _range?.end);

  void _reload() => setState(() {
    _entries = _query();
  });

  Future<void> _pickRange() async {
    final now = DateTime.now();
    final range = await showDateRangePicker(
      context: context,
      firstDate: DateTime(2024),
      lastDate: now,
      initialDateRange: _range,
    );
    if (range != null) {
      _range = range;
      _reload();
    }
  }

  Future<void> _export() async {
    try {
      final csv = await AuditService.csv(
        op: _op,
        from: _range?.start,
        to: _range?.end,
      );
      await exportText(csv, 'alharis_audit.csv');
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  String _date(DateTime d) => '${d.year}/${d.month}/${d.day}';

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('السجل'),
        actions: [
          IconButton(
            tooltip: 'تصدير CSV',
            icon: const Icon(Icons.file_download_outlined),
            onPressed: _export,
          ),
        ],
      ),
      body: FutureBuilder(
        future: _entries,
        builder: (context, snap) {
          return PageList(
            children: [
              DropdownButtonFormField<String?>(
                initialValue: _op,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'نوع العملية'),
                items: [
                  const DropdownMenuItem(
                    value: null,
                    child: Text('كل العمليات'),
                  ),
                  for (final e in AuditService.operations.entries)
                    DropdownMenuItem(value: e.key, child: Text(e.value)),
                ],
                onChanged: (v) {
                  _op = v;
                  _reload();
                },
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: _pickRange,
                      icon: const Icon(Icons.date_range),
                      label: Text(
                        _range == null
                            ? 'كل التواريخ'
                            : '${_date(_range!.start)} إلى ${_date(_range!.end)}',
                      ),
                    ),
                  ),
                  if (_range != null)
                    IconButton(
                      tooltip: 'إزالة فلتر التاريخ',
                      icon: const Icon(Icons.close),
                      onPressed: () {
                        _range = null;
                        _reload();
                      },
                    ),
                ],
              ),
              const SizedBox(height: 8),
              if (snap.hasError)
                ResultPanel.rejected(
                  title: 'تعذّرت قراءة السجل',
                  subtitle: errorText(snap.error!),
                )
              else if (!snap.hasData)
                const Padding(
                  padding: EdgeInsets.all(24),
                  child: Center(child: CircularProgressIndicator()),
                )
              else if (snap.data!.isEmpty)
                const EmptyHint(icon: Icons.history, text: 'لا توجد عمليات')
              else
                for (final entry in snap.data!) AuditTile(entry),
            ],
          );
        },
      ),
    );
  }
}

/// سطر عملية واحدة، يُستخدم أيضًا في الرئيسية.
class AuditTile extends StatelessWidget {
  const AuditTile(this.entry, {super.key});

  final AuditEntry entry;

  @override
  Widget build(BuildContext context) {
    final ok = entry.status == 'success';
    final colors = Theme.of(context).colorScheme;
    final sha = entry.fileSha256;
    return ListTile(
      dense: true,
      contentPadding: EdgeInsets.zero,
      leading: Icon(
        ok ? Icons.check_circle_outline : Icons.error_outline,
        color: ok ? colors.tertiary : colors.error,
      ),
      title: Text(
        ok
            ? AuditService.label(entry.operationType)
            : '${AuditService.label(entry.operationType)} (فشلت)',
      ),
      subtitle: Text(
        sha == null
            ? formatTime(entry.occurredAt)
            : '${formatTime(entry.occurredAt)}\nSHA-256: $sha',
        style: const TextStyle(fontSize: 11),
      ),
    );
  }
}
