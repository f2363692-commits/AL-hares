import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../data/keys_service.dart';

/// عرض QR للمفتاح العام مع عنوان الاتصال (FR-06).
class ShowQrPage extends StatelessWidget {
  const ShowQrPage({super.key, required this.payload, required this.owner});

  final String payload;
  final String owner;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('مفتاح $owner')),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Column(
            children: [
              // خلفية بيضاء ثابتة حتى يُمسح الرمز في الثيم الداكن أيضًا.
              ColoredBox(
                color: Colors.white,
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: QrImageView(
                    data: payload,
                    size: 340,
                    errorCorrectionLevel: QrErrorCorrectLevel.L,
                  ),
                ),
              ),
              const SizedBox(height: 12),
              const Text('امسحه من تبويب الاستيراد على الجهاز الآخر'),
            ],
          ),
        ),
      ),
    );
  }
}

/// مسح QR على Android؛ يعيد النص الممسوح إن كان بصيغة الحارس.
class ScanQrPage extends StatefulWidget {
  const ScanQrPage({super.key});

  @override
  State<ScanQrPage> createState() => _ScanQrPageState();
}

class _ScanQrPageState extends State<ScanQrPage> {
  bool _done = false;

  void _onDetect(BarcodeCapture capture) {
    if (_done) return;
    for (final code in capture.barcodes) {
      final raw = code.rawValue;
      if (raw != null && raw.startsWith(KeysService.qrPrefix)) {
        _done = true;
        Navigator.of(context).pop(raw);
        return;
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('مسح QR')),
      body: MobileScanner(onDetect: _onDetect),
    );
  }
}
