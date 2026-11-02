import 'dart:io';

import '../../../core/session/app_session.dart';
import '../../../core/utils/files.dart';
import '../../../core/widgets/protection_picker.dart';
import '../../../src/rust/api/contacts.dart' as contacts;
import '../../../src/rust/api/containers.dart' as api;
import '../../../src/rust/api/session.dart' show UnlockedKey;

/// وصول صفحة الحاويات إلى النواة.
class ContainersService {
  static Future<List<ProtectionContact>> listContacts() async => [
    for (final c in await contacts.listContacts())
      ProtectionContact(c.contactId, c.displayName),
  ];

  /// نسبة إنجاز العملية الجارية من 0 إلى 1؛ 0 قبل أن تُعرف.
  static double progress() => api.containerProgress();

  /// ينشئ الحاوية في Documents/AlHaris ويعيد مسارها.
  static Future<String> create(
    List<String> paths,
    String name,
    ProtectionController protection,
  ) async {
    await ensureWithinLimit(
      paths,
      limit: maxContainerBytes,
      limitLabel: '5 جيجابايت',
    );
    final dir = await outputDirectory();
    // الاسم يكتبه المستخدم؛ لا يُسمح بمحارف المسارات.
    final safe = name.replaceAll(RegExp(r'[\\/:*?"<>|]'), '_');
    final out = await _freePath(dir, safe);
    if (protection.usePassword) {
      await api.createContainerPassword(
        paths: paths,
        password: protection.password.text,
        outPath: out,
      );
    } else {
      await api.createContainerRecipient(
        paths: paths,
        contactId: protection.contactId!,
        outPath: out,
      );
    }
    return out;
  }

  /// يحذف الأصل بعد التحقق من فتح الحاوية (FR-25).
  static Future<void> deleteSources(
    String container,
    String password,
    List<String> sources,
  ) => api.verifyAndDeleteSources(
    containerPath: container,
    password: password,
    sources: sources,
  );

  /// لا تُستبدل حاوية موجودة (الأصل لا يُلمس — NFR-10).
  static Future<String> _freePath(Directory dir, String name) async {
    final sep = Platform.pathSeparator;
    var candidate = '${dir.path}$sep$name.alh';
    var n = 2;
    while (await File(candidate).exists()) {
      candidate = '${dir.path}$sep$name ($n).alh';
      n++;
    }
    return candidate;
  }

  /// رقم مفتاحي الموجهة إليه الحاوية، إن كانت بوضع المستلم.
  static Future<int?> myKeyFor(String path) async {
    final id = await api.myKeyForContainer(path: path);
    return id?.toInt();
  }

  /// مجلد الاستعادة الافتراضي: Documents/AlHaris/restored.
  static Future<String> defaultRestoreDir() async =>
      (await outputDirectory('restored')).path;

  /// يستعيد الحاوية إلى المجلد المحدد أو الافتراضي، ويعيد المجلد والملفات (UC-08).
  static Future<(String, List<String>)> open(
    String path, {
    String? password,
    UnlockedKey? key,
    String? targetDir,
  }) async {
    final target = targetDir ?? await defaultRestoreDir();
    final files = password != null
        ? await api.openContainerPassword(
            path: path,
            password: password,
            targetDir: target,
          )
        : await api.openContainerKey(
            key: key ?? AppSession.instance.requireKey,
            path: path,
            targetDir: target,
          );
    return (target, files);
  }
}
