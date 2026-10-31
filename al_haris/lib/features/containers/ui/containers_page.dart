import 'dart:io';

import 'package:flutter/material.dart';

import '../../../core/utils/files.dart';
import '../../../core/utils/ui_helpers.dart';
import '../../../core/widgets/protection_picker.dart';
import '../data/containers_service.dart';

/// صفحة الحاويات بتبويبي الإنشاء والفتح (Fig. 3-13, 3-14).
class ContainersPage extends StatelessWidget {
  const ContainersPage({super.key});

  @override
  Widget build(BuildContext context) {
    return const DefaultTabController(
      length: 2,
      child: Column(
        children: [
          TabBar(
            tabs: [
              Tab(text: 'إنشاء'),
              Tab(text: 'فتح'),
            ],
          ),
          Expanded(child: TabBarView(children: [_CreateTab(), _OpenTab()])),
        ],
      ),
    );
  }
}

/// ثلاث خطوات: المصدر ← الحماية ← الحفظ (NFR-08).
class _CreateTab extends StatefulWidget {
  const _CreateTab();

  @override
  State<_CreateTab> createState() => _CreateTabState();
}

class _CreateTabState extends State<_CreateTab> {
  final _protection = ProtectionController();
  final _name = TextEditingController();
  final List<String> _sources = [];
  List<ProtectionContact> _contacts = [];
  int _step = 0;
  bool _busy = false;
  String? _output;

  @override
  void dispose() {
    _protection.dispose();
    _name.dispose();
    super.dispose();
  }

  String _baseName(String path) {
    final parts = path.split(RegExp(r'[\\/]'));
    final last = parts.lastWhere(
      (p) => p.isNotEmpty,
      orElse: () => 'container',
    );
    final dot = last.lastIndexOf('.');
    return dot > 0 ? last.substring(0, dot) : last;
  }

  void _addSources(List<String> paths) {
    if (paths.isEmpty) return;
    setState(() {
      _sources.addAll(paths.where((p) => !_sources.contains(p)));
      if (_name.text.isEmpty) _name.text = _baseName(_sources.first);
    });
  }

  Future<void> _pickFiles() async {
    final files = await pickManyFiles();
    _addSources([for (final f in files) f.path]);
  }

  Future<void> _pickFolder() async {
    final dir = await pickDirectory();
    if (dir != null) _addSources([dir]);
  }

  Future<void> _next() async {
    if (_step == 0) {
      if (_sources.isEmpty) {
        showError(context, 'اختر ملفًا أو مجلدًا');
        return;
      }
      final list = await ContainersService.listContacts();
      setState(() {
        _contacts = list;
        _step = 1;
      });
    } else if (_step == 1) {
      final problem = _protection.validate();
      if (problem != null) {
        showError(context, problem);
        return;
      }
      setState(() => _step = 2);
    } else {
      await _create();
    }
  }

  Future<void> _create() async {
    if (_name.text.trim().isEmpty) {
      showError(context, 'أدخل اسم الحاوية');
      return;
    }
    setState(() => _busy = true);
    try {
      final out = await ContainersService.create(
        _sources,
        _name.text.trim(),
        _protection,
      );
      setState(() => _output = out);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _restart() {
    setState(() {
      _sources.clear();
      _name.clear();
      _protection.clear();
      _output = null;
      _step = 0;
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_output != null) return _result();
    return Stepper(
      currentStep: _step,
      controlsBuilder: (context, details) {
        return Padding(
          padding: const EdgeInsets.only(top: 12),
          child: Row(
            children: [
              FilledButton(
                onPressed: _busy ? null : _next,
                child: _busy
                    ? const SizedBox.square(
                        dimension: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : Text(_step == 2 ? 'إنشاء الحاوية' : 'التالي'),
              ),
              if (_step > 0)
                TextButton(
                  onPressed: _busy ? null : () => setState(() => _step--),
                  child: const Text('رجوع'),
                ),
            ],
          ),
        );
      },
      steps: [
        Step(
          title: const Text('ماذا تريد حمايته؟'),
          isActive: true,
          content: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Wrap(
                spacing: 8,
                children: [
                  OutlinedButton.icon(
                    onPressed: _pickFiles,
                    icon: const Icon(Icons.description_outlined),
                    label: const Text('ملفات'),
                  ),
                  // الوصول للمجلدات مقيّد على Android.
                  if (!Platform.isAndroid)
                    OutlinedButton.icon(
                      onPressed: _pickFolder,
                      icon: const Icon(Icons.folder_outlined),
                      label: const Text('مجلد'),
                    ),
                ],
              ),
              for (final s in _sources)
                ListTile(
                  dense: true,
                  title: Text(_baseName(s)),
                  subtitle: Text(
                    s,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  trailing: IconButton(
                    icon: const Icon(Icons.close),
                    onPressed: () => setState(() => _sources.remove(s)),
                  ),
                ),
            ],
          ),
        ),
        Step(
          title: const Text('الحماية'),
          isActive: _step >= 1,
          content: ProtectionPicker(
            controller: _protection,
            contacts: _contacts,
          ),
        ),
        Step(
          title: const Text('الحفظ'),
          isActive: _step >= 2,
          content: TextField(
            controller: _name,
            decoration: const InputDecoration(
              labelText: 'اسم الحاوية',
              suffixText: '.alh',
              border: OutlineInputBorder(),
            ),
          ),
        ),
      ],
    );
  }

  /// متاح لوضع كلمة المرور على Windows فقط: على Android المسارات نسخ مؤقتة،
  /// ووضع المستلم لا يملك مفتاحًا يتحقق به من فتح الحاوية.
  bool get _canDeleteSources => !Platform.isAndroid && _protection.usePassword;

  Future<void> _deleteSources() async {
    final ok = await confirm(
      context,
      'حذف الأصل',
      'سنتحقق أولًا من أن الحاوية تُفتح، ثم نحذف الملفات الأصلية. '
          'الحذف عادي وليس آمنًا: قد تبقى البيانات قابلة للاسترجاع على SSD '
          'وذاكرة flash. هل تريد المتابعة؟',
    );
    if (!ok) return;
    try {
      await ContainersService.deleteSources(
        _output!,
        _protection.password.text,
        _sources,
      );
      if (mounted) showInfo(context, 'تم التحقق وحذف الأصل');
      setState(_sources.clear);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Widget _result() {
    final name = _output!.split(Platform.pathSeparator).last;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const ListTile(
          leading: Icon(Icons.check_circle_outline),
          title: Text('تم إنشاء الحاوية'),
        ),
        SelectableText(_output!),
        const SizedBox(height: 16),
        FilledButton.icon(
          onPressed: () async {
            try {
              await shareOrSaveFile(_output!, name);
            } catch (e) {
              if (mounted) showError(context, e);
            }
          },
          icon: const Icon(Icons.share),
          label: Text(Platform.isAndroid ? 'مشاركة' : 'حفظ نسخة باسم…'),
        ),
        if (_canDeleteSources && _sources.isNotEmpty)
          TextButton.icon(
            onPressed: _deleteSources,
            icon: const Icon(Icons.delete_outline),
            label: const Text('حذف الأصل بعد التحقق'),
          ),
        TextButton(onPressed: _restart, child: const Text('حاوية جديدة')),
      ],
    );
  }
}

class _OpenTab extends StatefulWidget {
  const _OpenTab();

  @override
  State<_OpenTab> createState() => _OpenTabState();
}

class _OpenTabState extends State<_OpenTab> {
  final _password = TextEditingController();
  PickedFile? _file;
  bool _usePassword = true;
  bool _busy = false;
  String? _target;
  List<String> _restored = [];

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  Future<void> _pick() async {
    final file = await pickOneFile();
    if (file != null) {
      setState(() {
        _file = file;
        _target = null;
      });
    }
  }

  Future<void> _open() async {
    setState(() {
      _busy = true;
      _target = null;
    });
    try {
      final (target, files) = await ContainersService.open(
        _file!.path,
        password: _usePassword ? _password.text : null,
      );
      _password.clear();
      setState(() {
        _target = target;
        _restored = files;
      });
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        OutlinedButton.icon(
          onPressed: _pick,
          icon: const Icon(Icons.file_open_outlined),
          label: Text(_file?.name ?? 'اختيار ملف .alh'),
        ),
        const SizedBox(height: 16),
        OpenMethodPicker(
          usePassword: _usePassword,
          onChanged: (v) => setState(() => _usePassword = v),
          password: _password,
        ),
        const SizedBox(height: 16),
        FilledButton(
          onPressed: _file == null || _busy ? null : _open,
          child: _busy
              ? const SizedBox.square(
                  dimension: 20,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Text('فتح الحاوية'),
        ),
        if (_target != null) ...[
          const Divider(height: 32),
          Text('استُعيدت إلى: $_target'),
          const SizedBox(height: 8),
          for (final f in _restored)
            ListTile(
              dense: true,
              leading: const Icon(Icons.insert_drive_file_outlined),
              title: Text(f),
            ),
        ],
      ],
    );
  }
}
