import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../core/utils/files.dart';
import '../../../core/utils/ui_helpers.dart';
import '../../../core/widgets/protection_picker.dart';
import '../../../core/widgets/ui_kit.dart';
import '../../keys/data/keys_service.dart' show UnlockedKey;
import '../../keys/ui/key_unlock.dart';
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
          Expanded(
            child: TabBarView(
              children: [
                KeepAliveTab(child: _HideTab()),
                KeepAliveTab(child: _ExtractTab()),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// تنبيه ثابت: الضغط يمحو البيانات المخفية.
const _notice = NoteLine(
  'أرسل الملف كمستند لا كصورة أو مقطع، فالضغط يمحو البيانات. '
  'وبعض التطبيقات تحذف المحارف الخفية.',
);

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
      if (!mounted) return;
      setState(() {
        _carrier = file;
        _capacity = capacity;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _carrier = null;
        _capacity = null;
      });
      showError(context, e);
    }
  }

  String? _validateStep() {
    if (_step == 0) {
      if (_payloadIsText && _secret.text.isEmpty) return 'اكتب النص السري';
      if (!_payloadIsText && _payloadFile == null) return 'اختر الملف';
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
      if (!mounted) return;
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
        if (mounted) setState(() => _outText = out);
      } else {
        final (path, metrics) = await StegoService.hide(
          carrierPath: _carrier!.path,
          kind: _kind,
          text: _payloadIsText ? _secret.text : null,
          filePath: _payloadIsText ? null : _payloadFile!.path,
          protection: _protection,
        );
        if (mounted) {
          setState(() {
            _outPath = path;
            _metrics = metrics;
          });
        }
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
    return GuidedStepper(
      currentStep: _step,
      controlsBuilder: (context, details) => StepActions(
        label: _step == 2 ? 'إخفاء البيانات' : 'التالي',
        onNext: _next,
        onBack: _step > 0 ? () => setState(() => _step--) : null,
        busy: _busy,
      ),
      steps: [
        guidedStep(
          title: const Text('ماذا تُخفي؟'),
          isActive: true,
          content: _payloadStep(),
        ),
        guidedStep(
          title: const Text('أين تُخفيه؟'),
          isActive: _step >= 1,
          content: _carrierStep(),
        ),
        guidedStep(
          title: const Text('الحماية'),
          subtitle: const Text('التشفير إلزامي قبل الإخفاء'),
          isActive: _step >= 2,
          content: ProtectionPicker(
            controller: _protection,
            contacts: _contacts,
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
            decoration: const InputDecoration(labelText: 'النص السري'),
          )
        else
          OutlinedButton.icon(
            onPressed: () async {
              final file = await pickOneFile();
              if (file != null && mounted) {
                setState(() => _payloadFile = file);
              }
            },
            icon: const Icon(Icons.attach_file),
            label: Text(_payloadFile?.name ?? 'اختيار ملف'),
          ),
      ],
    );
  }

  Widget _carrierStep() {
    final capacity = _capacity;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        DropdownButtonFormField<_Media>(
          isExpanded: true,
          initialValue: _media,
          decoration: const InputDecoration(labelText: 'نوع الوسيط'),
          items: const [
            DropdownMenuItem(value: _Media.png, child: Text('صورة PNG')),
            DropdownMenuItem(value: _Media.wav, child: Text('صوت WAV')),
            DropdownMenuItem(
              value: _Media.avi,
              child: Text('فيديو AVI غير مضغوط'),
            ),
            DropdownMenuItem(value: _Media.text, child: Text('نص')),
            DropdownMenuItem(
              value: _Media.polyglot,
              child: Text('Polyglot (إلحاق بصورة PNG)'),
            ),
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
              hintText: 'نص عادي يظهر للجميع',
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
                capacity == null
                    ? 'لا حد للحجم من الوسيط'
                    : 'السعة المتاحة: ${_formatBytes(capacity)}',
              ),
            ),
        ],
        const SizedBox(height: 12),
        _notice,
      ],
    );
  }

  String _formatBytes(int bytes) {
    if (bytes < 1024) return '$bytes بايت';
    if (bytes < 1024 * 1024) {
      return '${(bytes / 1024).toStringAsFixed(1)} كيلوبايت';
    }
    return '${(bytes / (1024 * 1024)).toStringAsFixed(1)} ميغابايت';
  }

  String _number(double? value) {
    if (value == null) return 'لا ينطبق';
    if (value.isInfinite) return 'لا نهائي';
    return value.toStringAsFixed(4);
  }

  Widget _metricRow(String name, double? value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        children: [
          Expanded(child: Text(name)),
          Text(_number(value), textDirection: TextDirection.ltr),
        ],
      ),
    );
  }

  Widget _result() {
    final path = _outPath;
    final outText = _outText;
    final metrics = _metrics;
    return PageList(
      children: [
        ResultPanel.sealed(
          title: 'أُخفيت البيانات بعد تشفيرها',
          subtitle: outText != null
              ? 'النص يبدو كالغطاء تمامًا. انسخه كاملًا.'
              : ltrIsolate(path!.split(Platform.pathSeparator).last),
          children: [
            if (outText != null) SelectableText(outText),
            if (metrics != null) ...[
              _metricRow('MSE', metrics.mse),
              _metricRow('PSNR (dB)', metrics.psnr),
              _metricRow('SSIM', metrics.ssim),
              _metricRow('BER', metrics.ber),
            ],
          ],
        ),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            if (outText != null) ...[
              FilledButton.icon(
                onPressed: () => copyText(context, outText, 'النص'),
                icon: const Icon(Icons.copy),
                label: const Text('نسخ النص'),
              ),
              if (canShareText)
                OutlinedButton.icon(
                  onPressed: () => shareText(outText),
                  icon: const Icon(Icons.share),
                  label: const Text('مشاركة'),
                ),
            ],
            if (path != null)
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
                icon: const Icon(Icons.ios_share),
                label: Text(exportLabel),
              ),
            TextButton(onPressed: _restart, child: const Text('إخفاء جديد')),
          ],
        ),
        const SizedBox(height: 12),
        _notice,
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
  String? _error;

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
      _error = null;
    });
    final password = _usePassword ? _password.text : null;
    try {
      final source = _fromFile ? _file!.path : _text.text;
      final fromFile = _fromFile;
      final keyId = password == null
          ? await StegoService.myKeyFor(source)
          : null;
      Future<ExtractedPayload> run(UnlockedKey? key) => fromFile
          ? StegoService.extractFile(source, password: password, key: key)
          : StegoService.extractText(source, password: password, key: key);
      final ExtractedPayload? result;
      if (keyId == null) {
        // كلمة مرور، أو ليست لأي من مفاتيحي: النواة تشرح السبب.
        result = await run(null);
      } else {
        if (!mounted) return;
        result = await runWithMyKey<ExtractedPayload>(
          context,
          keyId: keyId,
          prompt: (owner) =>
              'هذه البيانات موجهة لمفتاحك «$owner»، أدخل كلمة مروره.',
          action: run,
        );
      }
      _password.clear();
      if (mounted) setState(() => _result = result);
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final result = _result;
    return PageList(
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
              if (file != null && mounted) setState(() => _file = file);
            },
            icon: const Icon(Icons.file_open_outlined),
            label: Text(_file?.name ?? 'اختيار ملف'),
          )
        else ...[
          TextField(
            controller: _text,
            minLines: 3,
            maxLines: 6,
            decoration: const InputDecoration(
              labelText: 'النص',
              alignLabelWithHint: true,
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
        const SizedBox(height: 16),
        OpenMethodPicker(
          usePassword: _usePassword,
          onChanged: (v) => setState(() => _usePassword = v),
          password: _password,
        ),
        const SizedBox(height: 16),
        BusyButton(label: 'استخراج البيانات', onPressed: _run, busy: _busy),
        const SizedBox(height: 16),
        if (_error != null)
          ResultPanel.rejected(title: 'لم تُستخرج البيانات', subtitle: _error),
        if (result != null && result.text != null)
          ResultPanel.sealed(
            title: 'استُخرج النص المخفي',
            children: [
              SelectableText(result.text!),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: TextButton.icon(
                  onPressed: () => copyText(context, result.text!, 'النص'),
                  icon: const Icon(Icons.copy),
                  label: const Text('نسخ النص'),
                ),
              ),
            ],
          ),
        if (result != null && result.savedPath != null)
          ResultPanel.sealed(
            title: 'استُخرج الملف',
            subtitle: ltrIsolate(result.name),
            children: [
              PathText(result.savedPath!),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: TextButton.icon(
                  onPressed: () async {
                    try {
                      await shareOrSaveFile(result.savedPath!, result.name);
                    } catch (e) {
                      if (context.mounted) showError(context, e);
                    }
                  },
                  icon: const Icon(Icons.ios_share),
                  label: Text(exportLabel),
                ),
              ),
            ],
          ),
      ],
    );
  }
}
