import 'package:flutter/material.dart';

import '../../../core/session/app_session.dart';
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
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          DropdownButtonFormField<int>(
            initialValue: _session.lockMinutes,
            decoration: const InputDecoration(
              labelText: 'القفل التلقائي بعد الخمول',
              border: OutlineInputBorder(),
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
            initialValue: _session.themeMode.value,
            decoration: const InputDecoration(
              labelText: 'المظهر',
              border: OutlineInputBorder(),
            ),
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
            initialValue: SettingsService.language(),
            decoration: const InputDecoration(
              labelText: 'اللغة',
              border: OutlineInputBorder(),
            ),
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
