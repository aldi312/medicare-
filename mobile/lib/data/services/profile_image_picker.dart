import 'dart:convert';

import 'package:flutter/services.dart';

class PickedProfileImage {
  const PickedProfileImage({
    required this.bytes,
    required this.mimeType,
    this.isTooLarge = false,
  });

  final Uint8List bytes;
  final String mimeType;
  final bool isTooLarge;

  String get dataUrl => 'data:$mimeType;base64,${base64Encode(bytes)}';
}

abstract interface class ProfileImagePicker {
  Future<PickedProfileImage?> pickImage();
}

class AndroidProfileImagePicker implements ProfileImagePicker {
  static const _channel = MethodChannel('com.medicare.mobile/profile_image');

  @override
  Future<PickedProfileImage?> pickImage() async {
    final result = await _channel.invokeMapMethod<String, Object?>(
      'pickProfileImage',
    );
    if (result == null) return null;

    final bytes = result['bytes'];
    final mimeType = result['mimeType'];
    final isTooLarge = result['isTooLarge'] == true;
    if (isTooLarge && mimeType is String) {
      return PickedProfileImage(
        bytes: Uint8List(0),
        mimeType: mimeType,
        isTooLarge: true,
      );
    }
    if (bytes is! Uint8List || mimeType is! String) {
      throw const FormatException('Data foto profil dari Android tidak valid.');
    }
    return PickedProfileImage(bytes: bytes, mimeType: mimeType);
  }
}
