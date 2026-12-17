import 'dart:io';
import 'dart:typed_data';

import 'package:flutter_webrtc/flutter_webrtc.dart';

class RecordedAiAudio {
  const RecordedAiAudio({required this.bytes, required this.mimeType});

  final Uint8List bytes;
  final String mimeType;
}

abstract interface class AiAudioRecorder {
  Future<void> start();
  Future<RecordedAiAudio> stop();
  Future<void> cancel();
}

class AndroidAiAudioRecorder implements AiAudioRecorder {
  MediaStream? _stream;
  MediaRecorder? _recorder;
  File? _file;

  @override
  Future<void> start() async {
    if (_recorder != null) throw StateError('Perekaman sedang berjalan.');
    final file = File(
      '${Directory.systemTemp.path}${Platform.pathSeparator}medicare-ai-${DateTime.now().microsecondsSinceEpoch}.m4a',
    );
    MediaStream? stream;
    final recorder = MediaRecorder();
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        'audio': true,
        'video': false,
      });
      final audioTrack = stream.getAudioTracks().firstOrNull;
      if (audioTrack == null) throw StateError('Mikrofon tidak tersedia.');
      await recorder.start(file.path, audioChannel: RecorderAudioChannel.INPUT);
      _stream = stream;
      _recorder = recorder;
      _file = file;
    } catch (_) {
      for (final track in stream?.getTracks() ?? const <MediaStreamTrack>[]) {
        await track.stop();
      }
      await stream?.dispose();
      await file.delete().catchError((_) => file);
      rethrow;
    }
  }

  @override
  Future<RecordedAiAudio> stop() async {
    final recorder = _recorder;
    final file = _file;
    if (recorder == null || file == null) {
      throw StateError('Tidak ada rekaman aktif.');
    }
    try {
      await recorder.stop();
      final bytes = await file.readAsBytes();
      if (bytes.isEmpty) throw StateError('Rekaman suara kosong.');
      return RecordedAiAudio(bytes: bytes, mimeType: 'audio/mp4');
    } finally {
      await _releaseStream();
      await file.delete().catchError((_) => file);
      _recorder = null;
      _file = null;
    }
  }

  @override
  Future<void> cancel() async {
    final recorder = _recorder;
    final file = _file;
    if (recorder != null) {
      try {
        await recorder.stop();
      } catch (_) {
        // Permission or lifecycle loss can stop the native recorder first.
      }
    }
    await _releaseStream();
    if (file != null) await file.delete().catchError((_) => file);
    _recorder = null;
    _file = null;
  }

  Future<void> _releaseStream() async {
    final stream = _stream;
    _stream = null;
    if (stream == null) return;
    for (final track in stream.getTracks()) {
      await track.stop();
    }
    await stream.dispose();
  }
}
