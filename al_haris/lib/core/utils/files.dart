import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/foundation.dart';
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

/// نوافذ النظام لا تُدار من اختبار التكامل، فيحل هذان مكانها فيه فقط.
@visibleForTesting
Future<List<PickedFile>> Function()? debugPickFiles;
@visibleForTesting
void Function(String path, String name)? debugExport;
@visibleForTesting
Future<String?> Function()? debugPickDirectory;

/// نسخ مؤقتة كتبها التطبيق، تُمحى عند قفل الجلسة.
final List<String> _temporaryCopies = [];

Future<PickedFile> _toLocal(PlatformFile file) async {
  final path = file.path;
  if (path != null) return PickedFile(file.name, path);
  // على Android قد يصل الملف كـ content:// فننسخه إلى المجلد المؤقت.
  final dir = await getTemporaryDirectory();
  final copy = File('${dir.path}${Platform.pathSeparator}${file.name}');
  await copy.writeAsBytes(await file.readAsBytes());
  _temporaryCopies.add(copy.path);
  return PickedFile(file.name, copy.path);
}

Future<PickedFile?> pickOneFile() async {
  final hook = debugPickFiles;
  if (hook != null) {
    final files = await hook();
    return files.isEmpty ? null : files.first;
  }
  final file = await FilePicker.pickFile();
  return file == null ? null : _toLocal(file);
}

Future<List<PickedFile>> pickManyFiles() async {
  final hook = debugPickFiles;
  if (hook != null) return hook();
  final files = await FilePicker.pickFiles();
  return Future.wait(files.map(_toLocal));
}

Future<String?> pickDirectory() =>
    debugPickDirectory?.call() ?? FilePicker.getDirectoryPath();

/// يجمع ملفات متعددة في مجلد مؤقت؛ بديل اختيار المجلد على Android.
Future<String> gatherIntoFolder(List<PickedFile> files) async {
  final temp = await getTemporaryDirectory();
  final sep = Platform.pathSeparator;
  final stamp = DateTime.now().millisecondsSinceEpoch;
  final dir = Directory('${temp.path}${sep}hidden_files_$stamp');
  await dir.create();
  _temporaryCopies.add(dir.path);
  for (final file in files) {
    await File(file.path).copy('${dir.path}$sep${file.name}');
  }
  return dir.path;
}

/// يمحو ما تركه التطبيق ومنتقي الملفات من نسخ صريحة في المجلد المؤقت.
Future<void> clearTemporaryCopies() async {
  for (final path in List.of(_temporaryCopies)) {
    try {
      if (await FileSystemEntity.isDirectory(path)) {
        await Directory(path).delete(recursive: true);
      } else {
        await File(path).delete();
      }
    } on FileSystemException {
      // قد يكون الملف حُذف مسبقًا.
    }
  }
  _temporaryCopies.clear();
  try {
    await FilePicker.clearTemporaryFiles();
  } catch (_) {
    // غير مدعوم على كل المنصات.
  }
}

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
  final hook = debugExport;
  if (hook != null) {
    hook(path, name);
    return;
  }
  if (Platform.isAndroid) {
    await SharePlus.instance.share(ShareParams(files: [XFile(path)]));
    return;
  }
  await FilePicker.saveFile(
    fileName: name,
    bytes: await File(path).readAsBytes(),
  );
}

/// مشاركة عدة ملفات معًا على Android (الملفات المستعادة داخل مجلد التطبيق).
Future<void> shareFiles(List<String> paths) async {
  final hook = debugExport;
  if (hook != null) {
    for (final path in paths) {
      hook(path, path.split(Platform.pathSeparator).last);
    }
    return;
  }
  await SharePlus.instance.share(
    ShareParams(files: [for (final path in paths) XFile(path)]),
  );
}

/// تسمية زر إخراج الملف حسب المنصة.
String get exportLabel => Platform.isAndroid ? 'مشاركة' : 'حفظ نسخة باسم';

/// تصدير نص كملف باسم محدد.
Future<void> exportText(String text, String name) async {
  final dir = await getTemporaryDirectory();
  final file = File('${dir.path}${Platform.pathSeparator}$name');
  await file.writeAsString(text);
  _temporaryCopies.add(file.path);
  await shareOrSaveFile(file.path, name);
}

/// مشاركة نص (Android فقط؛ على Windows يكفي النسخ).
Future<void> shareText(String text) async {
  await SharePlus.instance.share(ShareParams(text: text));
}

bool get canShareText => Platform.isAndroid;
