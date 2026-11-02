import 'dart:io';

import 'package:al_haris/core/utils/files.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  late Directory root;

  setUp(() async => root = await Directory.systemTemp.createTemp('alh_files'));
  tearDown(() => root.delete(recursive: true));

  test(
    'copyIntoFolder لا يستبدل ملفًا موجودًا ولا يترك ملفًا مؤقتًا',
    () async {
      final sep = Platform.pathSeparator;
      final source = File('${root.path}${sep}a.alh')..writeAsStringSync('جديد');
      final folder = await Directory('${root.path}${sep}out').create();
      final existing = File('${folder.path}${sep}a.alh')
        ..writeAsStringSync('قديم');

      final first = await copyIntoFolder(source.path, folder.path, 'a.alh');
      expect(first, '${folder.path}${sep}a (2).alh');
      expect(File(first).readAsStringSync(), 'جديد');
      expect(existing.readAsStringSync(), 'قديم');

      final second = await copyIntoFolder(source.path, folder.path, 'a.alh');
      expect(second, '${folder.path}${sep}a (3).alh');
      expect(folder.listSync().length, 3);
    },
  );

  test('ensureWithinLimit يطبق الحد المحدد برسالته', () async {
    final file = File('${root.path}${Platform.pathSeparator}f')
      ..writeAsBytesSync(List.filled(10, 0));
    await ensureWithinLimit([file.path], limit: 10, limitLabel: 'x');
    await expectLater(
      ensureWithinLimit([file.path], limit: 9, limitLabel: '5 جيجابايت'),
      throwsA('الحجم يتجاوز الحد المسموح (5 جيجابايت)'),
    );
  });

  test('الحد الافتراضي 200 MB وحد الحاويات 5 GiB', () {
    expect(maxInputBytes, 200 * 1024 * 1024);
    expect(maxContainerBytes, 5368709120);
  });
}
