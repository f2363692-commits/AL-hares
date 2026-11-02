import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';

import '../../../core/utils/files.dart';
import '../../../core/utils/ui_helpers.dart';
import '../../../core/widgets/protection_picker.dart';
import '../../../core/widgets/ui_kit.dart';
import '../../keys/ui/key_unlock.dart';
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
          Expanded(
            child: TabBarView(
              children: [
                KeepAliveTab(child: _CreateTab()),
                KeepAliveTab(child: _OpenTab()),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// مؤشر تقدم عملية الحاوية الجارية؛ الملفات الكبيرة تستغرق دقائق.
class _OperationProgress extends StatefulWidget {
  const _OperationProgress();

  @override
  State<_OperationProgress> createState() => _OperationProgressState();
}

class _OperationProgressState extends State<_OperationProgress> {
  double _value = 0;
  late final Timer _timer;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(milliseconds: 200), (_) {
      setState(() => _value = ContainersService.progress());
    });
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final String label;
    if (_value == 0) {
      label = 'جارٍ التحضير…';
    } else if (_value >= 1) {
      label = 'جارٍ الإنهاء…';
    } else {
      label = '${(_value * 100).floor()}%';
    }
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        LinearProgressIndicator(value: _value == 0 ? null : _value),
        const SizedBox(height: 4),
        Text(label, style: Theme.of(context).textTheme.bodySmall),
      ],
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
  bool _working = false;
  String? _output;

  @override
  void dispose() {
    _protection.dispose();
    _name.dispose();
    super.dispose();
  }

  String _lastSegment(String path) {
    final parts = path.split(RegExp(r'[\\/]'));
    return parts.lastWhere((p) => p.isNotEmpty, orElse: () => 'container');
  }

  String _baseName(String path) {
    final last = _lastSegment(path);
    final dot = last.lastIndexOf('.');
    return dot > 0 ? last.substring(0, dot) : last;
  }

  void _addSources(List<String> paths) {
    if (paths.isEmpty || !mounted) return;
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
      if (!mounted) return;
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
      if (mounted) setState(() => _output = out);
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

  /// متاح لوضع كلمة المرور على Windows فقط: على Android المسارات نسخ مؤقتة،
  /// ووضع المستلم لا يملك مفتاحًا يتحقق به من فتح الحاوية.
  bool get _canDeleteSources => !Platform.isAndroid && _protection.usePassword;

  Future<void> _deleteSources() async {
    final ok = await confirm(
      context,
      'حذف الأصل',
      'سنتحقق أولًا من أن الحاوية تُفتح، ثم نحذف الملفات الأصلية. '
          'الحذف عادي وليس آمنًا: قد تبقى البيانات قابلة للاسترجاع على SSD '
          'وذاكرة flash.',
      action: 'تحقق واحذف الأصل',
    );
    if (!ok) return;
    setState(() => _working = true);
    try {
      await ContainersService.deleteSources(
        _output!,
        _protection.password.text,
        _sources,
      );
      if (!mounted) return;
      showInfo(context, 'حُذف الأصل بعد التحقق من الحاوية');
      setState(_sources.clear);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _working = false);
    }
  }

  Future<void> _export(String name) async {
    setState(() => _working = true);
    try {
      final saved = await shareOrSaveFile(_output!, name);
      if (saved != null && mounted) showInfo(context, 'حُفظت نسخة في: $saved');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _working = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_output != null) return _result();
    return GuidedStepper(
      currentStep: _step,
      controlsBuilder: (context, details) => Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_busy) ...[
            const SizedBox(height: 16),
            const _OperationProgress(),
          ],
          StepActions(
            label: _step == 2 ? 'إنشاء الحاوية' : 'التالي',
            onNext: _next,
            onBack: _step > 0 ? () => setState(() => _step--) : null,
            busy: _busy,
          ),
        ],
      ),
      steps: [
        guidedStep(
          title: const Text('ماذا تريد حمايته؟'),
          isActive: true,
          content: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  OutlinedButton.icon(
                    onPressed: _pickFiles,
                    icon: const Icon(Icons.description_outlined),
                    label: const Text('اختيار ملفات'),
                  ),
                  // الوصول للمجلدات مقيّد على Android.
                  if (!Platform.isAndroid)
                    OutlinedButton.icon(
                      onPressed: _pickFolder,
                      icon: const Icon(Icons.folder_outlined),
                      label: const Text('اختيار مجلد'),
                    ),
                ],
              ),
              for (final s in _sources)
                ListTile(
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.insert_drive_file_outlined),
                  title: Text(
                    _lastSegment(s),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  trailing: IconButton(
                    tooltip: 'إزالة',
                    icon: const Icon(Icons.close),
                    onPressed: () => setState(() => _sources.remove(s)),
                  ),
                ),
              const SizedBox(height: 8),
              const NoteLine('الحد الأقصى 5 جيجابايت.'),
            ],
          ),
        ),
        guidedStep(
          title: const Text('الحماية'),
          isActive: _step >= 1,
          content: ProtectionPicker(
            controller: _protection,
            contacts: _contacts,
          ),
        ),
        guidedStep(
          title: const Text('اسم الحاوية'),
          isActive: _step >= 2,
          content: TextField(
            controller: _name,
            decoration: const InputDecoration(
              labelText: 'اسم الحاوية',
              suffix: Text('.alh', textDirection: TextDirection.ltr),
            ),
          ),
        ),
      ],
    );
  }

  Widget _result() {
    final name = _output!.split(Platform.pathSeparator).last;
    return PageList(
      children: [
        ResultPanel.sealed(
          title: 'أُنشئت الحاوية',
          subtitle: ltrIsolate(name),
          children: [PathText(_output!)],
        ),
        if (_working) ...[
          const LinearProgressIndicator(),
          const SizedBox(height: 8),
        ],
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            FilledButton.icon(
              onPressed: _working ? null : () => _export(name),
              icon: const Icon(Icons.ios_share),
              label: Text(exportLabel),
            ),
            if (_canDeleteSources && _sources.isNotEmpty)
              OutlinedButton.icon(
                onPressed: _working ? null : _deleteSources,
                icon: const Icon(Icons.delete_outline),
                label: const Text('حذف الأصل بعد التحقق'),
              ),
            TextButton(onPressed: _restart, child: const Text('حاوية جديدة')),
          ],
        ),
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
  bool _exporting = false;
  String? _target;
  String? _error;
  List<String> _restored = [];

  /// مجلد الاستعادة؛ null يعني الافتراضي. الاختيار على Windows فقط،
  /// لأن الكتابة المباشرة في مجلدات المستخدم مقيّدة على Android.
  String? _chosenDir;
  late final Future<String> _defaultDir = ContainersService.defaultRestoreDir();
  final _keyChooser = MyKeyChooser();

  @override
  void dispose() {
    _password.dispose();
    _keyChooser.dispose();
    super.dispose();
  }

  Future<void> _pick() async {
    final file = await pickOneFile();
    if (file != null && mounted) {
      setState(() {
        _file = file;
        _target = null;
        _error = null;
      });
      _keyChooser.forgetChoice();
      await _syncKeys();
    }
  }

  /// يحدّث القائمة، ويحدد مسبقًا المفتاح الموجهة إليه الحاوية.
  Future<void> _syncKeys() {
    final path = _file?.path;
    return _keyChooser.refresh(
      path == null ? null : () => ContainersService.myKeyFor(path),
    );
  }

  Future<void> _pickRestoreDir() async {
    final dir = await pickDirectory();
    if (dir != null && mounted) setState(() => _chosenDir = dir);
  }

  String _restoredPath(String relative) {
    final sep = Platform.pathSeparator;
    return '$_target$sep${relative.replaceAll('/', sep)}';
  }

  Future<void> _shareRestored() async {
    try {
      await shareFiles([for (final f in _restored) _restoredPath(f)]);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _open() async {
    setState(() {
      _busy = true;
      _target = null;
      _error = null;
    });
    try {
      final path = _file!.path;
      final (String, List<String>)? opened;
      if (!_usePassword) await _syncKeys();
      final keyId = _keyChooser.selected;
      if (_usePassword) {
        opened = await ContainersService.open(
          path,
          password: _password.text,
          targetDir: _chosenDir,
        );
      } else if (keyId == null) {
        opened = await ContainersService.open(path, targetDir: _chosenDir);
      } else {
        if (!mounted) return;
        opened = await runWithMyKey<(String, List<String>)>(
          context,
          keyId: keyId,
          prompt: (owner) => keyId == _keyChooser.detected
              ? 'هذه الحاوية موجهة لمفتاحك «$owner»، أدخل كلمة مروره.'
              : 'أدخل كلمة مرور مفتاحك «$owner».',
          action: (key) =>
              ContainersService.open(path, key: key, targetDir: _chosenDir),
        );
      }
      _password.clear();
      if (!mounted || opened == null) return;
      final (target, files) = opened;
      setState(() {
        _target = target;
        _restored = files;
      });
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// الملفات المستعادة في مجلد خاص بالتطبيق على Android، فلا طريق إليها إلا هذا.
  Future<void> _export(String relative) async {
    setState(() => _exporting = true);
    try {
      final saved = await shareOrSaveFile(
        _restoredPath(relative),
        relative.split('/').last,
      );
      if (saved != null && mounted) showInfo(context, 'حُفظت نسخة في: $saved');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _exporting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return PageList(
      children: [
        OutlinedButton.icon(
          onPressed: _pick,
          icon: const Icon(Icons.file_open_outlined),
          label: Text(_file?.name ?? 'اختيار ملف الحاوية'),
        ),
        const SizedBox(height: 16),
        OpenMethodPicker(
          usePassword: _usePassword,
          onChanged: (v) {
            setState(() => _usePassword = v);
            if (!v) _syncKeys();
          },
          password: _password,
          keyPicker: MyKeyDropdown(chooser: _keyChooser),
        ),
        const SizedBox(height: 16),
        FutureBuilder(
          future: _defaultDir,
          builder: (context, snap) {
            final dir = _chosenDir ?? snap.data ?? '';
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'مجلد الاستعادة',
                  style: Theme.of(context).textTheme.titleSmall,
                ),
                const SizedBox(height: 4),
                PathText(dir),
                if (!Platform.isAndroid)
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: TextButton.icon(
                      onPressed: _pickRestoreDir,
                      icon: const Icon(Icons.folder_open_outlined),
                      label: const Text('اختيار مجلد الاستعادة'),
                    ),
                  ),
              ],
            );
          },
        ),
        const SizedBox(height: 12),
        BusyButton(
          label: 'فتح الحاوية',
          onPressed: _file == null ? null : _open,
          busy: _busy,
        ),
        if (_busy) ...[const SizedBox(height: 12), const _OperationProgress()],
        if (_exporting) ...[
          const SizedBox(height: 12),
          const LinearProgressIndicator(),
        ],
        const SizedBox(height: 16),
        if (_error != null)
          ResultPanel.rejected(title: 'لم تُفتح الحاوية', subtitle: _error),
        if (_target != null)
          ResultPanel.sealed(
            title: 'استُعيدت الملفات (${_restored.length})',
            children: [
              PathText(_target!),
              const SizedBox(height: 8),
              for (final f in _restored)
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        f,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        textDirection: TextDirection.ltr,
                        textAlign: TextAlign.start,
                      ),
                    ),
                    IconButton(
                      tooltip: exportLabel,
                      icon: const Icon(Icons.ios_share),
                      onPressed: _exporting ? null : () => _export(f),
                    ),
                  ],
                ),
              if (Platform.isAndroid)
                Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: TextButton.icon(
                    onPressed: _shareRestored,
                    icon: const Icon(Icons.share),
                    label: const Text('مشاركة الملفات المستعادة'),
                  ),
                ),
            ],
          ),
      ],
    );
  }
}
