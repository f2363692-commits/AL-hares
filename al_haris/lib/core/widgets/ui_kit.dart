import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../theme/app_theme.dart';
import '../utils/ui_helpers.dart';

/// قائمة صفحة بعرض قراءة ثابت، حتى لا تتمدد الحقول على الشاشات العريضة.
class PageList extends StatelessWidget {
  const PageList({super.key, required this.children, this.maxWidth = 720});

  final List<Widget> children;
  final double maxWidth;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, box) {
        final side = math.max(16.0, (box.maxWidth - maxWidth) / 2);
        return ListView(
          padding: EdgeInsets.symmetric(horizontal: side, vertical: 16),
          children: children,
        );
      },
    );
  }
}

/// يحفظ حالة التبويب عند الانتقال لغيره، فلا تضيع المدخلات والنتائج.
class KeepAliveTab extends StatefulWidget {
  const KeepAliveTab({super.key, required this.child});

  final Widget child;

  @override
  State<KeepAliveTab> createState() => _KeepAliveTabState();
}

class _KeepAliveTabState extends State<KeepAliveTab>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return widget.child;
  }
}

/// علامة الختم: هوية التطبيق، وتظهر عند الفتح وعند نجاح كل عملية.
class SealMark extends StatelessWidget {
  const SealMark({
    super.key,
    this.size = 72,
    this.icon = Icons.shield_outlined,
  });

  final double size;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      width: size,
      height: size,
      padding: EdgeInsets.all(size * 0.07),
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(color: colors.tertiary, width: size * 0.035),
      ),
      child: Container(
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: colors.primary,
        ),
        child: Icon(icon, color: colors.onPrimary, size: size * 0.5),
      ),
    );
  }
}

/// نتيجة العملية: مختوم بنجاح أو مرفوض مع السبب.
class ResultPanel extends StatelessWidget {
  const ResultPanel.sealed({
    super.key,
    required this.title,
    this.subtitle,
    this.children = const [],
  }) : rejected = false;

  const ResultPanel.rejected({
    super.key,
    required this.title,
    this.subtitle,
    this.children = const [],
  }) : rejected = true;

  final String title;
  final String? subtitle;
  final List<Widget> children;
  final bool rejected;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final background = rejected
        ? colors.errorContainer
        : colors.tertiaryContainer;
    final foreground = rejected
        ? colors.onErrorContainer
        : colors.onTertiaryContainer;
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (rejected)
                Icon(Icons.gpp_bad_outlined, color: foreground, size: 36)
              else
                const SealMark(size: 40, icon: Icons.check),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: theme.textTheme.titleMedium?.copyWith(
                        color: foreground,
                      ),
                    ),
                    if (subtitle != null)
                      Text(subtitle!, style: TextStyle(color: foreground)),
                  ],
                ),
              ),
            ],
          ),
          if (children.isNotEmpty) ...[
            const SizedBox(height: 12),
            DefaultTextStyle.merge(
              style: TextStyle(color: foreground),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: children,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// البصمة شبكة 4×4 لتسهيل مطابقتها بالعين بين جهازين (FR-04).
class FingerprintPlate extends StatelessWidget {
  const FingerprintPlate(this.fingerprint, {super.key, this.label = 'البصمة'});

  final String fingerprint;
  final String label;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final groups = fingerprint.split(' ');
    final rows = <List<String>>[];
    for (var i = 0; i < groups.length; i += 4) {
      rows.add(groups.sublist(i, math.min(i + 4, groups.length)));
    }
    return Semantics(
      label: label,
      child: Align(
        alignment: AlignmentDirectional.centerStart,
        child: ConstrainedBox(
          // عرض ثابت حتى تبقى الأعمدة متقاربة فتسهل المقارنة بالعين.
          constraints: const BoxConstraints(maxWidth: 340),
          child: Material(
            color: colors.surfaceContainerHighest,
            borderRadius: BorderRadius.circular(10),
            child: InkWell(
              borderRadius: BorderRadius.circular(10),
              onTap: () => copyText(context, fingerprint, label),
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 10,
                ),
                child: Directionality(
                  textDirection: TextDirection.ltr,
                  child: Column(
                    children: [
                      for (final row in rows)
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            for (final group in row)
                              Text(
                                group,
                                style: AppTheme.mono.copyWith(
                                  fontSize: 14,
                                  letterSpacing: 1,
                                  color: colors.onSurface,
                                ),
                              ),
                          ],
                        ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// مسار ملف: من اليسار لليمين دائمًا حتى لا يتبعثر داخل النص العربي.
class PathText extends StatelessWidget {
  const PathText(this.path, {super.key});

  final String path;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      child: SelectableText(
        path,
        textDirection: TextDirection.ltr,
        textAlign: TextAlign.left,
        style: const TextStyle(fontSize: 12),
      ),
    );
  }
}

/// خطوات موجّهة (NFR-08) بعرض قراءة ثابت على الشاشات العريضة.
class GuidedStepper extends StatelessWidget {
  const GuidedStepper({
    super.key,
    required this.currentStep,
    required this.controlsBuilder,
    required this.steps,
    this.onStepTapped,
  });

  final int currentStep;
  final ControlsWidgetBuilder controlsBuilder;
  final List<Step> steps;
  final ValueChanged<int>? onStepTapped;

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.topCenter,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 720),
        child: Stepper(
          currentStep: currentStep,
          onStepTapped: onStepTapped,
          controlsBuilder: controlsBuilder,
          steps: steps,
        ),
      ),
    );
  }
}

/// خطوة بهامش علوي، فلا يُقص العنوان العائم لأول حقل فيها.
Step guidedStep({
  required Widget title,
  Widget? subtitle,
  required bool isActive,
  required Widget content,
}) {
  return Step(
    title: title,
    subtitle: subtitle,
    isActive: isActive,
    content: Padding(padding: const EdgeInsets.only(top: 8), child: content),
  );
}

/// شارة الثقة بجهة الاتصال.
class TrustBadge extends StatelessWidget {
  const TrustBadge({super.key, required this.verified});

  final bool verified;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final color = verified ? colors.tertiary : colors.onSurfaceVariant;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(
          verified ? Icons.verified_outlined : Icons.help_outline,
          size: 16,
          color: color,
        ),
        const SizedBox(width: 4),
        Text(
          verified ? 'موثَّق' : 'غير موثَّق',
          style: TextStyle(color: color, fontSize: 12),
        ),
      ],
    );
  }
}

/// زر الإجراء الرئيسي مع حالة انشغال.
class BusyButton extends StatelessWidget {
  const BusyButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.busy = false,
    this.icon,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool busy;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final spinner = SizedBox.square(
      dimension: 20,
      child: CircularProgressIndicator(
        strokeWidth: 2,
        color: Theme.of(context).colorScheme.onSurfaceVariant,
      ),
    );
    return FilledButton.icon(
      onPressed: busy ? null : onPressed,
      icon: busy ? spinner : (icon == null ? null : Icon(icon)),
      label: Text(label),
    );
  }
}

/// حقل كلمة مرور مع زر إظهار.
class PasswordField extends StatefulWidget {
  const PasswordField({
    super.key,
    required this.controller,
    required this.label,
    this.errorText,
    this.validator,
    this.onSubmitted,
    this.autofocus = false,
    this.readOnly = false,
  });

  final TextEditingController controller;
  final String label;
  final String? errorText;
  final FormFieldValidator<String>? validator;
  final ValueChanged<String>? onSubmitted;
  final bool autofocus;
  final bool readOnly;

  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  bool _visible = false;

  @override
  Widget build(BuildContext context) {
    return TextFormField(
      controller: widget.controller,
      obscureText: !_visible,
      autofocus: widget.autofocus,
      readOnly: widget.readOnly,
      autocorrect: false,
      enableSuggestions: false,
      validator: widget.validator,
      onFieldSubmitted: widget.onSubmitted,
      decoration: InputDecoration(
        labelText: widget.label,
        errorText: widget.errorText,
        errorMaxLines: 2,
        suffixIcon: IconButton(
          tooltip: _visible ? 'إخفاء' : 'إظهار',
          icon: Icon(
            _visible
                ? Icons.visibility_off_outlined
                : Icons.visibility_outlined,
          ),
          onPressed: () => setState(() => _visible = !_visible),
        ),
      ),
    );
  }
}

/// حالة فارغة توجّه المستخدم إلى الخطوة التالية.
class EmptyHint extends StatelessWidget {
  const EmptyHint({
    super.key,
    required this.icon,
    required this.text,
    this.action,
  });

  final IconData icon;
  final String text;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 32, horizontal: 16),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 36, color: colors.onSurfaceVariant),
          const SizedBox(height: 8),
          Text(
            text,
            textAlign: TextAlign.center,
            style: TextStyle(color: colors.onSurfaceVariant),
          ),
          if (action != null) ...[const SizedBox(height: 12), action!],
        ],
      ),
    );
  }
}

/// نص ثابت الخط من اليسار لليمين مع إمكانية تحديده (مفاتيح وعناوين).
class MonoBlock extends StatelessWidget {
  const MonoBlock(this.text, {super.key, this.maxHeight = 180});

  final String text;
  final double maxHeight;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      constraints: BoxConstraints(maxHeight: maxHeight),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: colors.surfaceContainerHighest,
        borderRadius: BorderRadius.circular(10),
      ),
      child: SingleChildScrollView(
        child: SelectableText(
          text,
          textDirection: TextDirection.ltr,
          style: AppTheme.mono.copyWith(fontSize: 12, color: colors.onSurface),
        ),
      ),
    );
  }
}

/// أزرار الخطوة داخل Stepper.
class StepActions extends StatelessWidget {
  const StepActions({
    super.key,
    required this.label,
    required this.onNext,
    this.onBack,
    this.busy = false,
    this.icon,
  });

  final String label;
  final VoidCallback? onNext;
  final VoidCallback? onBack;
  final bool busy;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 16),
      child: Row(
        children: [
          BusyButton(label: label, onPressed: onNext, busy: busy, icon: icon),
          if (onBack != null) ...[
            const SizedBox(width: 8),
            TextButton(
              onPressed: busy ? null : onBack,
              child: const Text('رجوع'),
            ),
          ],
        ],
      ),
    );
  }
}

/// تنبيه هادئ بسطر واحد.
class NoteLine extends StatelessWidget {
  const NoteLine(this.text, {super.key, this.icon = Icons.info_outline});

  final String text;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 18, color: colors.onSurfaceVariant),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            text,
            style: Theme.of(
              context,
            ).textTheme.bodySmall?.copyWith(color: colors.onSurfaceVariant),
          ),
        ),
      ],
    );
  }
}
