import 'package:flutter/services.dart';

abstract interface class AdminCsvExporter {
  Future<String?> saveCsv({required String filename, required String contents});
}

class AndroidAdminCsvExporter implements AdminCsvExporter {
  const AndroidAdminCsvExporter();

  static const _channel = MethodChannel('com.medicare.mobile/admin_csv');

  @override
  Future<String?> saveCsv({
    required String filename,
    required String contents,
  }) async {
    final result = await _channel.invokeMethod<String>('saveCsv', {
      'filename': filename,
      'contents': contents,
    });
    if (result != null && result.isEmpty) {
      throw const FormatException('Lokasi file CSV yang disimpan tidak valid.');
    }
    return result;
  }
}
