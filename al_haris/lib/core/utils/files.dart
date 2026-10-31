import 'dart:io';
import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

/// حد حجم الملف/المجلد في الـ MVP: 200 MB.
const maxInputBytes = 200 * 1024 * 1024;

/// ملف مختار له مسار محلي تقرأه النواة.
class PickedFile {
  PickedFile(this.name, this.path);
  final String name;
  final String path;
}

Future<PickedFile> _toLocal(PlatformFile file) async {
  final path = file.path;
  if (path != null) return PickedFile(file.name, path);
  // على Android قد يصل الملف كـ content:// فننسخه إلى المجلد المؤقت.
  final dir = await getTemporaryDirectory();
  final copy = File('${dir.path}${Platform.pathSeparator}${file.name}');
  await copy.writeAsBytes(await file.readAsBytes());
  return PickedFile(file.name, copy.path);
}

Future<PickedFile?> pickOneFile() async {
  final file = await FilePicker.pickFile();
  return file == null ? null : _toLocal(file);
}

Future<List<PickedFile>> pickManyFiles() async {
  final files = await FilePicker.pickFiles();
  return Future.wait(files.map(_toLocal));
}

Future<String?> pickDirectory() => FilePicker.getDirectoryPath();

/// حجم ملف أو مجلد بكل محتوياته.
Future<int> pathSize(String path) async {
  if (await FileSystemEntity.isDirectory(path)) {
    var total = 0;
    await for (final e in Directory(path).list(recursive: true)) {
      if (e is File) total += await e.length();
    }
    return total;
  }
  return File(path).length();
}

/// يرفض ما يتجاوز حد 200 MB قبل الإرسال إلى النواة.
Future<void> ensureWithinLimit(List<String> paths) async {
  var total = 0;
  for (final path in paths) {
    total += await pathSize(path);
  }
  if (total > maxInputBytes) {
    throw 'الحجم يتجاوز الحد المسموح (200 MB)';
  }
}

/// مجلد مخرجات التطبيق: Documents/AlHaris.
Future<Directory> outputDirectory([String? child]) async {
  final docs = await getApplicationDocumentsDirectory();
  final sep = Platform.pathSeparator;
  final dir = Directory(
    '${docs.path}${sep}AlHaris${child == null ? '' : '$sep$child'}',
  );
  await dir.create(recursive: true);
  return dir;
}

/// مشاركة ملف على Android، وحفظه باسم على Windows (مشاركة الملفات غير متاحة دائمًا).
Future<void> shareOrSaveFile(String path, String name) async {
  if (Platform.isAndroid) {
    await SharePlus.instance.share(ShareParams(files: [XFile(path)]));
    return;
  }
  await FilePicker.saveFile(
    fileName: name,
    bytes: await File(path).readAsBytes(),
  );
}

/// تصدير نص كملف باسم محدد.
Future<void> exportText(String text, String name) async {
  final dir = await getTemporaryDirectory();
  final file = File('${dir.path}${Platform.pathSeparator}$name');
  await file.writeAsBytes(Uint8List.fromList(text.codeUnits));
  await shareOrSaveFile(file.path, name);
}

/// مشاركة نص (Android فقط؛ على Windows يكفي النسخ).
Future<void> shareText(String text) async {
  await SharePlus.instance.share(ShareParams(text: text));
}

bool get canShareText => Platform.isAndroid;
