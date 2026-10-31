import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../core/utils/files.dart';
import '../../../core/utils/ui_helpers.dart';
import '../../../core/widgets/protection_picker.dart';
import '../data/stego_service.dart';

/// صفحة الإخفاء بتبويبي الإخفاء والاستخراج (Fig. 3-11, 3-12).
class StegoPage extends StatelessWidget {
  const StegoPage({super.key});

  @override
  Widget build(BuildContext context) {
    return const DefaultTabController(
      length: 2,
      child: Column(
        children: [
          TabBar(
            tabs: [
              Tab(text: 'إخفاء جديد'),
              Tab(text: 'استخراج'),
            ],
          ),
          Expanded(child: TabBarView(children: [_HideTab(), _ExtractTab()])),
        ],
      ),
    );
  }
}

/// تنبيه ثابت: الضغط يمحو البيانات المخفية.
class _Notice extends StatelessWidget {
  const _Notice();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(12),
      child: Row(
        children: [
          const Icon(Icons.info_outline, size: 18),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              'أرسل الملف كمستند لا كصورة/مقطع — الضغط يمحو البيانات. '
              'وبعض التطبيقات تحذف المحارف الخفية.',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ),
        ],
      ),
    );
  }
}

enum _Media { png, wav, avi, text, polyglot }

/// ثلاث خطوات: الحمولة ← الوسيط ← الحماية (NFR-08).
class _HideTab extends StatefulWidget {
  const _HideTab();

  @override
  State<_HideTab> createState() => _HideTabState();
}

class _HideTabState extends State<_HideTab> {
  final _secret = TextEditingController();
  final _cover = TextEditingController();
  final _protection = ProtectionController();
  List<ProtectionContact> _contacts = [];

  int _step = 0;
  bool _busy = false;
  bool _payloadIsText = true;
  PickedFile? _payloadFile;
  _Media _media = _Media.png;
  PickedFile? _carrier;
  int? _capacity;

  String? _outPath;
  String? _outText;
  StegoMetrics? _metrics;

  @override
  void dispose() {
    _secret.dispose();
    _cover.dispose();
    _protection.dispose();
    super.dispose();
  }

  CarrierKind get _kind => switch (_media) {
    _Media.wav => CarrierKind.wav,
    _Media.avi => CarrierKind.avi,
    _Media.polyglot => CarrierKind.polyglot,
    _ => CarrierKind.png,
  };

  Future<void> _pickCarrier() async {
    final file = await pickOneFile();
    if (file == null) return;
    try {
      final capacity = await StegoService.capacity(file.path, _kind);
      setState(() {
        _carrier = file;
        _capacity = capacity;
      });
    } catch (e) {
      setState(() {
        _carrier = null;
        _capacity = null;
      });
      if (mounted) showError(context, e);
    }
  }

  String? _validateStep() {
    if (_step == 0) {
      if (_payloadIsText && _secret.text.isEmpty) return 'اكتب النص السري';
      if (!_payloadIsText && _payloadFile == null) return 'اختر الملف';
      if (_media == _Media.text && !_payloadIsText) {
        return 'وسيط النص يخفي نصًا فقط';
      }
    } else if (_step == 1) {
      if (_media == _Media.text) {
        if (!_payloadIsText) return 'وسيط النص يخفي نصًا فقط';
        if (_cover.text.isEmpty) return 'اكتب نص الغطاء';
      } else if (_carrier == null) {
        return 'اختر ملف الوسيط';
      }
    }
    return null;
  }

  Future<void> _next() async {
    final problem = _validateStep();
    if (problem != null) {
      showError(context, problem);
      return;
    }
    if (_step == 0) {
      final list = await StegoService.listContacts();
      setState(() {
        _contacts = list;
        _step = 1;
      });
    } else if (_step == 1) {
      setState(() => _step = 2);
    } else {
      await _run();
    }
  }

  Future<void> _run() async {
    final problem = _protection.validate();
    if (problem != null) {
      showError(context, problem);
      return;
    }
    setState(() => _busy = true);
    try {
      if (_media == _Media.text) {
        final out = await StegoService.hideInText(
          _cover.text,
          _secret.text,
          _protection,
        );
        setState(() => _outText = out);
      } else {
        final (path, metrics) = await StegoService.hide(
          carrierPath: _carrier!.path,
          kind: _kind,
          text: _payloadIsText ? _secret.text : null,
          filePath: _payloadIsText ? null : _payloadFile!.path,
          protection: _protection,
        );
        setState(() {
          _outPath = path;
          _metrics = metrics;
        });
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _restart() {
    setState(() {
      _secret.clear();
      _cover.clear();
      _protection.clear();
      _payloadFile = null;
      _carrier = null;
      _capacity = null;
      _outPath = null;
      _outText = null;
      _metrics = null;
      _step = 0;
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_outPath != null || _outText != null) return _result();
    return Column(
      children: [
        const _Notice(),
        Expanded(
          child: Stepper(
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
                          : Text(_step == 2 ? 'إخفاء' : 'التالي'),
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
                title: const Text('ماذا تُخفي؟'),
                isActive: true,
                content: _payloadStep(),
              ),
              Step(
                title: const Text('الوسيط'),
                isActive: _step >= 1,
                content: _carrierStep(),
              ),
              Step(
                title: const Text('الحماية'),
                isActive: _step >= 2,
                content: ProtectionPicker(
                  controller: _protection,
                  contacts: _contacts,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _payloadStep() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SegmentedButton<bool>(
          segments: const [
            ButtonSegment(value: true, label: Text('نص')),
            ButtonSegment(value: false, label: Text('ملف')),
          ],
          selected: {_payloadIsText},
          onSelectionChanged: (s) => setState(() => _payloadIsText = s.first),
        ),
        const SizedBox(height: 12),
        if (_payloadIsText)
          TextField(
            controller: _secret,
            minLines: 2,
            maxLines: 5,
            decoration: const InputDecoration(
              labelText: 'النص السري',
              border: OutlineInputBorder(),
            ),
          )
        else
          OutlinedButton.icon(
            onPressed: () async {
              final file = await pickOneFile();
              if (file != null) setState(() => _payloadFile = file);
            },
            icon: const Icon(Icons.attach_file),
            label: Text(_payloadFile?.name ?? 'اختيار ملف'),
          ),
      ],
    );
  }

  Widget _carrierStep() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        DropdownButtonFormField<_Media>(
          initialValue: _media,
          decoration: const InputDecoration(
            labelText: 'نوع الوسيط',
            border: OutlineInputBorder(),
          ),
          items: const [
            DropdownMenuItem(value: _Media.png, child: Text('صورة PNG')),
            DropdownMenuItem(value: _Media.wav, child: Text('صوت WAV')),
            DropdownMenuItem(
              value: _Media.avi,
              child: Text('فيديو AVI غير مضغوط'),
            ),
            DropdownMenuItem(value: _Media.text, child: Text('نص')),
            DropdownMenuItem(value: _Media.polyglot, child: Text('Polyglot')),
          ],
          onChanged: (v) => setState(() {
            _media = v!;
            _carrier = null;
            _capacity = null;
          }),
        ),
        const SizedBox(height: 12),
        if (_media == _Media.text)
          TextField(
            controller: _cover,
            minLines: 2,
            maxLines: 5,
            decoration: const InputDecoration(
              labelText: 'نص الغطاء',
              border: OutlineInputBorder(),
            ),
          )
        else ...[
          OutlinedButton.icon(
            onPressed: _pickCarrier,
            icon: const Icon(Icons.file_open_outlined),
            label: Text(_carrier?.name ?? 'اختيار ملف الوسيط'),
          ),
          if (_carrier != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(
                _capacity == null
                    ? 'لا حد للحجم من الوسيط'
                    : 'السعة المتاحة: $_capacity بايت',
              ),
            ),
        ],
      ],
    );
  }

  String _number(double? value) {
    if (value == null) return '—';
    if (value.isInfinite) return '∞';
    return value.toStringAsFixed(4);
  }

  Widget _result() {
    final path = _outPath;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const ListTile(
          leading: Icon(Icons.check_circle_outline),
          title: Text('تم الإخفاء'),
        ),
        if (_outText != null) ...[
          Text(
            'النص الناتج يبدو كالغطاء تمامًا. انسخه كاملًا.',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 8),
          SelectableText(_outText!),
          const SizedBox(height: 8),
          FilledButton.icon(
            onPressed: () => copyText(context, _outText!, 'النص'),
            icon: const Icon(Icons.copy),
            label: const Text('نسخ'),
          ),
          if (canShareText)
            TextButton.icon(
              onPressed: () => shareText(_outText!),
              icon: const Icon(Icons.share),
              label: const Text('مشاركة'),
            ),
        ],
        if (path != null) ...[
          SelectableText(path),
          const SizedBox(height: 8),
          FilledButton.icon(
            onPressed: () async {
              try {
                await shareOrSaveFile(
                  path,
                  path.split(Platform.pathSeparator).last,
                );
              } catch (e) {
                if (mounted) showError(context, e);
              }
            },
            icon: const Icon(Icons.share),
            label: Text(Platform.isAndroid ? 'مشاركة' : 'حفظ نسخة باسم…'),
          ),
        ],
        if (_metrics != null) ...[
          const Divider(height: 32),
          Text('مقاييس الجودة', style: Theme.of(context).textTheme.titleMedium),
          ListTile(
            dense: true,
            title: const Text('MSE'),
            trailing: Text(_number(_metrics!.mse)),
          ),
          ListTile(
            dense: true,
            title: const Text('PSNR (dB)'),
            trailing: Text(_number(_metrics!.psnr)),
          ),
          ListTile(
            dense: true,
            title: const Text('SSIM'),
            trailing: Text(_number(_metrics!.ssim)),
          ),
          ListTile(
            dense: true,
            title: const Text('BER'),
            trailing: Text(_number(_metrics!.ber)),
          ),
        ],
        const SizedBox(height: 8),
        const _Notice(),
        TextButton(onPressed: _restart, child: const Text('إخفاء جديد')),
      ],
    );
  }
}

class _ExtractTab extends StatefulWidget {
  const _ExtractTab();

  @override
  State<_ExtractTab> createState() => _ExtractTabState();
}

class _ExtractTabState extends State<_ExtractTab> {
  final _text = TextEditingController();
  final _password = TextEditingController();
  PickedFile? _file;
  bool _fromFile = true;
  bool _usePassword = true;
  bool _busy = false;
  ExtractedPayload? _result;

  @override
  void dispose() {
    _text.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _run() async {
    if (_fromFile ? _file == null : _text.text.isEmpty) {
      showError(context, _fromFile ? 'اختر الملف' : 'الصق النص');
      return;
    }
    setState(() {
      _busy = true;
      _result = null;
    });
    final password = _usePassword ? _password.text : null;
    try {
      final result = _fromFile
          ? await StegoService.extractFile(_file!.path, password: password)
          : await StegoService.extractText(_text.text, password: password);
      _password.clear();
      setState(() => _result = result);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final result = _result;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        SegmentedButton<bool>(
          segments: const [
            ButtonSegment(value: true, label: Text('من ملف')),
            ButtonSegment(value: false, label: Text('من نص')),
          ],
          selected: {_fromFile},
          onSelectionChanged: (s) => setState(() => _fromFile = s.first),
        ),
        const SizedBox(height: 12),
        if (_fromFile)
          OutlinedButton.icon(
            onPressed: () async {
              final file = await pickOneFile();
              if (file != null) setState(() => _file = file);
            },
            icon: const Icon(Icons.file_open_outlined),
            label: Text(_file?.name ?? 'اختيار ملف'),
          )
        else
          Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextField(
                controller: _text,
                minLines: 3,
                maxLines: 6,
                decoration: const InputDecoration(
                  labelText: 'النص',
                  border: OutlineInputBorder(),
                ),
              ),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: TextButton.icon(
                  onPressed: () async {
                    final data = await Clipboard.getData(Clipboard.kTextPlain);
                    if (data?.text != null) _text.text = data!.text!;
                  },
                  icon: const Icon(Icons.paste),
                  label: const Text('لصق'),
                ),
              ),
            ],
          ),
        const SizedBox(height: 16),
        OpenMethodPicker(
          usePassword: _usePassword,
          onChanged: (v) => setState(() => _usePassword = v),
          password: _password,
        ),
        const SizedBox(height: 16),
        FilledButton(
          onPressed: _busy ? null : _run,
          child: _busy
              ? const SizedBox.square(
                  dimension: 20,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Text('استخراج'),
        ),
        if (result != null) ...[
          const Divider(height: 32),
          if (result.text != null) ...[
            const Text('النص المخفي:'),
            const SizedBox(height: 8),
            SelectableText(result.text!),
            TextButton.icon(
              onPressed: () => copyText(context, result.text!, 'النص'),
              icon: const Icon(Icons.copy),
              label: const Text('نسخ'),
            ),
          ],
          if (result.savedPath != null) ...[
            Text('حُفظ الملف "${result.name}" في:'),
            SelectableText(result.savedPath!),
            TextButton.icon(
              onPressed: () async {
                try {
                  await shareOrSaveFile(result.savedPath!, result.name);
                } catch (e) {
                  if (context.mounted) showError(context, e);
                }
              },
              icon: const Icon(Icons.share),
              label: Text(Platform.isAndroid ? 'مشاركة' : 'حفظ نسخة باسم…'),
            ),
          ],
        ],
      ],
    );
  }
}
