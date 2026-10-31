import 'package:flutter/material.dart';

import '../../../core/utils/files.dart';
import '../../../core/utils/ui_helpers.dart';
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

  void _reload() => setState(() => _entries = _query());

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
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                Expanded(
                  child: DropdownButtonFormField<String?>(
                    initialValue: _op,
                    isExpanded: true,
                    decoration: const InputDecoration(
                      labelText: 'النوع',
                      isDense: true,
                      border: OutlineInputBorder(),
                    ),
                    items: [
                      const DropdownMenuItem(value: null, child: Text('الكل')),
                      for (final e in AuditService.operations.entries)
                        DropdownMenuItem(value: e.key, child: Text(e.value)),
                    ],
                    onChanged: (v) {
                      _op = v;
                      _reload();
                    },
                  ),
                ),
                const SizedBox(width: 8),
                OutlinedButton.icon(
                  onPressed: _pickRange,
                  icon: const Icon(Icons.date_range),
                  label: Text(
                    _range == null
                        ? 'التاريخ'
                        : '${_date(_range!.start)} – ${_date(_range!.end)}',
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
          ),
          Expanded(
            child: FutureBuilder(
              future: _entries,
              builder: (context, snap) {
                if (snap.hasError) {
                  return Center(child: Text(errorText(snap.error!)));
                }
                if (!snap.hasData) {
                  return const Center(child: CircularProgressIndicator());
                }
                final entries = snap.data!;
                if (entries.isEmpty) {
                  return const Center(child: Text('لا توجد عمليات'));
                }
                return ListView.builder(
                  itemCount: entries.length,
                  itemBuilder: (context, i) => AuditTile(entries[i]),
                );
              },
            ),
          ),
        ],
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
    final local = DateTime.tryParse(entry.occurredAt)?.toLocal();
    final time = local == null
        ? entry.occurredAt
        : '${local.year}/${local.month}/${local.day} '
              '${local.hour.toString().padLeft(2, '0')}:'
              '${local.minute.toString().padLeft(2, '0')}';
    return ListTile(
      dense: true,
      leading: Icon(
        ok ? Icons.check_circle_outline : Icons.error_outline,
        color: ok ? colors.primary : colors.error,
      ),
      title: Text(AuditService.label(entry.operationType)),
      subtitle: Text(
        entry.fileSha256 == null ? time : '$time\n${entry.fileSha256}',
        style: const TextStyle(fontSize: 11),
      ),
    );
  }
}
