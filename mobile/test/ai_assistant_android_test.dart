import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/data/models/dashboard_snapshot.dart';
import 'package:mobile/data/repositories/patient_feature_service.dart';
import 'package:mobile/data/services/ai_audio_recorder.dart';
import 'package:mobile/data/services/consultation_attachment_picker.dart';
import 'package:mobile/features/patient/ai_assistant_page.dart';

void main() {
  testWidgets('AI action controls wrap on a narrow phone viewport', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(360, 780);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: AiAssistantPage(
            snapshot: _snapshot(),
            service: _FakePatientService(),
            attachmentPicker: _FakePicker(),
            audioRecorder: _FakeRecorder(),
            onRefresh: () async {},
          ),
        ),
      ),
    );
    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('ai-toggle-audio')),
      220,
      scrollable: find.byType(Scrollable).first,
    );
    expect(tester.takeException(), isNull);
  });

  testWidgets('AI voice recording sends server-supported base64 audio', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final service = _FakePatientService();
    final recorder = _FakeRecorder();
    service.failure = StateError('upload gagal');
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: AiAssistantPage(
            snapshot: _snapshot(),
            service: service,
            attachmentPicker: _FakePicker(),
            audioRecorder: recorder,
            onRefresh: () async {},
          ),
        ),
      ),
    );

    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('ai-toggle-audio')),
      260,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.byKey(const ValueKey('ai-toggle-audio')));
    await tester.pumpAndSettle();
    expect(recorder.started, isTrue);
    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('ai-toggle-audio')),
      260,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.byKey(const ValueKey('ai-toggle-audio')));
    await tester.pumpAndSettle();
    expect(find.text('Rekaman suara siap dikirim'), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('ai-send')));
    await tester.pumpAndSettle();
    expect(service.payload?['audioBase64'], 'AQID');
    expect(service.payload?['audioMimeType'], 'audio/mp4');
    expect(find.text('Rekaman suara siap dikirim'), findsNothing);
  });

  testWidgets('denied microphone and background lifecycle stop recording', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final recorder = _FakeRecorder()..startError = StateError('izin ditolak');
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: AiAssistantPage(
            snapshot: _snapshot(),
            service: _FakePatientService(),
            attachmentPicker: _FakePicker(),
            audioRecorder: recorder,
            onRefresh: () async {},
          ),
        ),
      ),
    );
    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('ai-toggle-audio')),
      260,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.byKey(const ValueKey('ai-toggle-audio')));
    await tester.pumpAndSettle();
    expect(find.textContaining('izin ditolak'), findsOneWidget);
    expect(recorder.started, isFalse);

    recorder.startError = null;
    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('ai-toggle-audio')),
      260,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.byKey(const ValueKey('ai-toggle-audio')));
    await tester.pumpAndSettle();
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    await tester.pumpAndSettle();
    expect(recorder.cancelled, isTrue);
  });
}

class _FakeRecorder implements AiAudioRecorder {
  bool started = false;
  bool cancelled = false;
  Object? startError;

  @override
  Future<void> start() async {
    if (startError case final error?) throw error;
    started = true;
  }

  @override
  Future<RecordedAiAudio> stop() async {
    started = false;
    return RecordedAiAudio(
      bytes: Uint8List.fromList([1, 2, 3]),
      mimeType: 'audio/mp4',
    );
  }

  @override
  Future<void> cancel() async {
    started = false;
    cancelled = true;
  }
}

class _FakePicker implements ConsultationAttachmentPicker {
  @override
  Future<ConsultationAttachment?> pick({required int maxBytes}) async => null;
}

class _FakePatientService implements PatientFeatureService {
  Map<String, Object?>? payload;
  Object? failure;
  int sendCount = 0;

  @override
  Future<Map<String, dynamic>> sendAiMessage(Map<String, Object?> value) async {
    payload = value;
    return {};
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

DashboardSnapshot _snapshot() => DashboardSnapshot.fromJson({
  'user': {
    'id': 'p1',
    'fullName': 'Ayu',
    'email': 'ayu@example.test',
    'role': 'patient',
  },
  'consultations': <Map<String, dynamic>>[],
  'medicalRecords': <Map<String, dynamic>>[],
  'prescriptions': <Map<String, dynamic>>[],
  'specialties': <Map<String, dynamic>>[],
});
