import 'dart:convert';

import 'package:flutter/services.dart';

class ConsultationAttachment {
  const ConsultationAttachment({
    required this.name,
    required this.mimeType,
    required this.bytes,
  });

  final String name;
  final String mimeType;
  final Uint8List bytes;

  String get dataUrl => 'data:$mimeType;base64,${base64Encode(bytes)}';
}

abstract interface class ConsultationAttachmentPicker {
  Future<ConsultationAttachment?> pick({required int maxBytes});
}

class AndroidConsultationAttachmentPicker
    implements ConsultationAttachmentPicker {
  const AndroidConsultationAttachmentPicker();

  static const _channel = MethodChannel('com.medicare.mobile/attachments');

  @override
  Future<ConsultationAttachment?> pick({required int maxBytes}) async {
    final result = await _channel.invokeMapMethod<String, Object?>(
      'pickConsultationAttachment',
      {'maxBytes': maxBytes},
    );
    if (result == null) return null;
    if (result['isTooLarge'] == true) {
      throw const FormatException('Ukuran lampiran melebihi batas.');
    }

    final name = result['name'];
    final mimeType = result['mimeType'];
    final bytes = result['bytes'];
    if (name is! String || mimeType is! String || bytes is! Uint8List) {
      throw const FormatException('Data lampiran Android tidak valid.');
    }
    if (!{
      'image/png',
      'image/jpeg',
      'image/webp',
      'application/pdf',
    }.contains(mimeType)) {
      throw const FormatException('Format lampiran tidak didukung.');
    }
    if (bytes.isEmpty || bytes.length > maxBytes) {
      throw const FormatException('Ukuran atau isi lampiran tidak valid.');
    }
    return ConsultationAttachment(name: name, mimeType: mimeType, bytes: bytes);
  }
}
