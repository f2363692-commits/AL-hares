import 'dart:io';

import '../../../core/session/app_session.dart';
import '../../../core/utils/files.dart';
import '../../../core/widgets/protection_picker.dart';
import '../../../src/rust/api/contacts.dart' as contacts;
import '../../../src/rust/api/session.dart' show UnlockedKey;
import '../../../src/rust/api/stego.dart' as api;

export '../../../src/rust/api/stego.dart'
    show CarrierKind, ExtractedPayload, StegoMetrics;

/// وصول صفحة الإخفاء إلى النواة.
class StegoService {
  static Future<List<ProtectionContact>> listContacts() async => [
    for (final c in await contacts.listContacts())
      ProtectionContact(c.contactId, c.displayName),
  ];

  static Future<int?> capacity(String path, api.CarrierKind kind) async {
    final value = await api.capacity(carrierPath: path, kind: kind);
    return value?.toInt();
  }

  static api.ProtectionInput _input(ProtectionController c) =>
      api.ProtectionInput(
        password: c.usePassword ? c.password.text : null,
        contactId: c.usePassword ? null : c.contactId,
      );

  /// يخفي الحمولة ويحفظ الناتج في Documents/AlHaris.
  static Future<(String, api.StegoMetrics)> hide({
    required String carrierPath,
    required api.CarrierKind kind,
    String? text,
    String? filePath,
    String? folderPath,
    bool compress = false,
    required ProtectionController protection,
  }) async {
    await ensureWithinLimit([carrierPath, ?filePath, ?folderPath]);
    final dir = await outputDirectory();
    final extension = switch (kind) {
      api.CarrierKind.wav => 'wav',
      api.CarrierKind.avi => 'avi',
      _ => 'png',
    };
    final stamp = DateTime.now().millisecondsSinceEpoch;
    final out = '${dir.path}${Platform.pathSeparator}stego_$stamp.$extension';
    final metrics = await api.hidePayload(
      carrierPath: carrierPath,
      kind: kind,
      payload: api.PayloadInput(
        text: text,
        filePath: filePath,
        folderPath: folderPath,
        compress: compress,
      ),
      protection: _input(protection),
      outPath: out,
    );
    return (out, metrics);
  }

  static Future<String> hideInText(
    String cover,
    String secret,
    ProtectionController protection, {
    bool compress = false,
  }) => api.hideInText(
    cover: cover,
    secret: secret,
    compress: compress,
    protection: _input(protection),
  );

  /// الحجم الذي ستشغله البيانات في الوسيط بعد الضغط والختم.
  static Future<int> payloadSize({
    String? text,
    String? filePath,
    String? folderPath,
    bool compress = false,
  }) async {
    final size = await api.payloadSize(
      payload: api.PayloadInput(
        text: text,
        filePath: filePath,
        folderPath: folderPath,
        compress: compress,
      ),
    );
    return size.toInt();
  }

  /// رقم مفتاحي الموجهة إليه البيانات المخفية، إن كانت بوضع المستلم.
  static Future<int?> myKeyFor(String pathOrText) async {
    final id = await api.myKeyForStego(pathOrText: pathOrText);
    return id?.toInt();
  }

  static Future<api.ExtractedPayload> extractFile(
    String path, {
    String? password,
    UnlockedKey? key,
  }) async {
    final out = (await outputDirectory('restored')).path;
    return password != null
        ? api.extractFilePassword(path: path, password: password, outDir: out)
        : api.extractFileKey(
            key: key ?? AppSession.instance.requireKey,
            path: path,
            outDir: out,
          );
  }

  static Future<api.ExtractedPayload> extractText(
    String text, {
    String? password,
    UnlockedKey? key,
  }) async {
    final out = (await outputDirectory('restored')).path;
    return password != null
        ? api.extractTextPassword(text: text, password: password, outDir: out)
        : api.extractTextKey(
            key: key ?? AppSession.instance.requireKey,
            text: text,
            outDir: out,
          );
  }
}
