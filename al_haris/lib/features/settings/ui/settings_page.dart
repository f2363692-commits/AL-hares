import 'package:flutter/material.dart';

import '../../../core/session/app_session.dart';
import '../../../core/widgets/ui_kit.dart';
import '../data/settings_service.dart';

/// الإعدادات: مدة القفل والقفل الفوري واللغة والثيم (FR-32, FR-33).
class SettingsPage extends StatefulWidget {
  const SettingsPage({super.key});

  @override
  State<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends State<SettingsPage> {
  final _session = AppSession.instance;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('الإعدادات')),
      body: PageList(
        maxWidth: 480,
        children: [
          DropdownButtonFormField<int>(
            isExpanded: true,
            initialValue: _session.lockMinutes,
            decoration: const InputDecoration(
              labelText: 'القفل التلقائي بعد الخمول',
            ),
            items: const [
              DropdownMenuItem(value: 1, child: Text('دقيقة واحدة')),
              DropdownMenuItem(value: 5, child: Text('5 دقائق')),
              DropdownMenuItem(value: 15, child: Text('15 دقيقة')),
              DropdownMenuItem(value: 30, child: Text('30 دقيقة')),
            ],
            onChanged: (v) => setState(() => _session.setLockMinutes(v!)),
          ),
          const SizedBox(height: 16),
          DropdownButtonFormField<ThemeMode>(
            isExpanded: true,
            initialValue: _session.themeMode.value,
            decoration: const InputDecoration(labelText: 'المظهر'),
            items: const [
              DropdownMenuItem(
                value: ThemeMode.system,
                child: Text('حسب النظام'),
              ),
              DropdownMenuItem(value: ThemeMode.light, child: Text('فاتح')),
              DropdownMenuItem(value: ThemeMode.dark, child: Text('داكن')),
            ],
            onChanged: (v) => setState(() => _session.setThemeMode(v!)),
          ),
          const SizedBox(height: 16),
          // الـ MVP بالعربية فقط، والمفتاح محفوظ جاهزًا للإنجليزية (FR-33).
          DropdownButtonFormField<String>(
            isExpanded: true,
            initialValue: SettingsService.language(),
            decoration: const InputDecoration(labelText: 'اللغة'),
            items: const [
              DropdownMenuItem(value: 'ar', child: Text('العربية')),
            ],
            onChanged: (v) => SettingsService.setLanguage(v!),
          ),
          const SizedBox(height: 24),
          FilledButton.icon(
            onPressed: _session.lock,
            icon: const Icon(Icons.lock_outline),
            label: const Text('قفل الآن'),
          ),
        ],
      ),
    );
  }
}
