import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/navigation/app_navigation.dart';
import 'package:mobile/core/navigation/app_route.dart';
import 'package:mobile/data/models/dashboard_snapshot.dart';
import 'package:mobile/data/services/api_client.dart';
import 'package:mobile/data/services/auth_api_service.dart';
import 'package:mobile/data/services/consultation_attachment_picker.dart';
import 'package:mobile/features/auth/auth_controller.dart';
import 'package:mobile/features/consultation/consultation_page.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late _FakeTransport transport;
  late AuthApiService repository;
  late AuthController authController;

  setUp(() {
    transport = _FakeTransport();
    repository = AuthApiService(
      ApiClient(baseUrl: 'https://medicare.test', transport: transport),
    );
    authController = AuthController(repository);
    AppNavigation.reset(AppRoute.konsultasi);
  });

  tearDown(() {
    authController.dispose();
    repository.close();
  });

  testWidgets('doctor filters and deep-linked doctor booking work', (
    tester,
  ) async {
    AppNavigation.selectRoute(
      AppRoute.konsultasi,
      selectedDoctorId: 'doctor-1',
      consultationSpecialtyFilter: 'Dokter Umum',
    );
    await _pumpPage(tester, authController);

    expect(find.byKey(const ValueKey('consultation-booking-dialog')), findsOne);
    expect(find.text('Dokter Contoh'), findsWidgets);

    await tester.tap(find.byKey(const ValueKey('consultation-booking-close')));
    await tester.pumpAndSettle();
    await tester.ensureVisible(
      find.byKey(const ValueKey('consultation-online-only')),
    );
    await tester.tap(find.byKey(const ValueKey('consultation-online-only')));
    await tester.pumpAndSettle();

    expect(find.text('Dokter Tidak Ditemukan'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('consultation-empty-action')));
    await tester.pumpAndSettle();
    expect(find.text('Dokter Contoh'), findsOneWidget);
  });

  testWidgets('booking posts React-compatible fields and enters room tab', (
    tester,
  ) async {
    await _pumpPage(tester, authController);
    await tester.ensureVisible(
      find.byKey(const ValueKey('consultation-book-doctor-1')),
    );
    await tester.tap(find.byKey(const ValueKey('consultation-book-doctor-1')));
    await tester.pumpAndSettle();
    await tester.ensureVisible(
      find.byKey(const ValueKey('consultation-complaint')),
    );
    await tester.enterText(
      find.byKey(const ValueKey('consultation-complaint')),
      'Demam sejak kemarin',
    );
    await tester.tap(
      find.byKey(const ValueKey('consultation-confirm-booking')),
    );
    await tester.pumpAndSettle();

    final request = transport.requests.singleWhere(
      (item) => item.path == '/api/appointments',
    );
    expect(request.method, 'POST');
    expect(jsonDecode(request.body!), {
      'doctorId': 'doctor-1',
      'channel': 'video',
      'scheduledDate': isA<String>(),
      'scheduledTime': '14:00',
      'complaint': 'Demam sejak kemarin',
      'paymentMethod': 'QRIS',
      'requestApproval': false,
    });
    expect(find.text('Jadwal Aktif Anda'), findsOneWidget);
  });

  testWidgets('chat message, cancellation, and review call their APIs', (
    tester,
  ) async {
    await _pumpPage(tester, authController);
    await tester.tap(find.byKey(const ValueKey('consultation-tab-ruang')));
    await tester.pumpAndSettle();
    await tester.ensureVisible(
      find.byKey(const ValueKey('consultation-chat-input')),
    );
    await tester.enterText(
      find.byKey(const ValueKey('consultation-chat-input')),
      'Selamat pagi, Dokter.',
    );
    await tester.pump();
    await tester.ensureVisible(
      find.byKey(const ValueKey('consultation-send-message')),
    );
    expect(
      tester
          .widget<FilledButton>(
            find.byKey(const ValueKey('consultation-send-message')),
          )
          .onPressed,
      isNotNull,
    );
    await tester.tap(find.byKey(const ValueKey('consultation-send-message')));
    await tester.pumpAndSettle();

    final message = transport.requests.singleWhere(
      (item) => item.path == '/api/consultations/consultation-1/messages',
    );
    expect(message.method, 'POST');
    expect(jsonDecode(message.body!), {'text': 'Selamat pagi, Dokter.'});

    await tester.ensureVisible(
      find.byKey(const ValueKey('consultation-cancel-apt-1')),
    );
    await tester.tap(find.byKey(const ValueKey('consultation-cancel-apt-1')));
    await tester.pumpAndSettle();
    final cancellation = transport.requests.singleWhere(
      (item) => item.path == '/api/appointments/apt-1',
    );
    expect(cancellation.method, 'PATCH');
    expect(jsonDecode(cancellation.body!), {
      'status': 'Dibatalkan',
      'cancelReason': 'Dibatalkan oleh pasien',
    });

    await tester.tap(find.byKey(const ValueKey('consultation-tab-riwayat')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('consultation-review-apt-2')));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('consultation-review-comment')),
      'Penjelasan dokter sangat membantu.',
    );
    await tester.tap(find.byKey(const ValueKey('consultation-submit-review')));
    await tester.pumpAndSettle();

    final review = transport.requests.singleWhere(
      (item) => item.path == '/api/reviews',
    );
    expect(review.method, 'POST');
    expect(jsonDecode(review.body!), {
      'appointmentId': 'apt-2',
      'rating': 5,
      'comment': 'Penjelasan dokter sangat membantu.',
    });
  });

  testWidgets(
    'audio and video actions open a room that leaves its RTC session',
    (tester) async {
      await _pumpPage(tester, authController);
      await tester.tap(find.byKey(const ValueKey('consultation-tab-ruang')));
      await tester.pumpAndSettle();
      await tester.ensureVisible(
        find.byKey(const ValueKey('consultation-call-video-call')),
      );
      expect(
        tester
            .widget<OutlinedButton>(
              find.byKey(const ValueKey('consultation-call-audio-call')),
            )
            .onPressed,
        isNotNull,
      );

      await tester.tap(
        find.byKey(const ValueKey('consultation-call-video-call')),
      );
      await tester.pumpAndSettle();
      expect(find.text('Ruang Konsultasi Video MediCare+'), findsOneWidget);

      await tester.tap(find.text('Akhiri Panggilan'));
      await tester.pumpAndSettle();
      expect(find.text('Jadwal Aktif Anda'), findsOneWidget);
      expect(
        transport.requests.any(
          (request) =>
              request.path == '/api/rtc/consultation-1/session' &&
              request.method == 'DELETE',
        ),
        isTrue,
      );
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('chat attachment posts its data URL and React size limit', (
    tester,
  ) async {
    final picker = _FakeAttachmentPicker(
      ConsultationAttachment(
        name: 'hasil-lab.pdf',
        mimeType: 'application/pdf',
        bytes: Uint8List.fromList([1, 2, 3]),
      ),
    );
    await _pumpPage(tester, authController, attachmentPicker: picker);
    await tester.tap(find.byKey(const ValueKey('consultation-tab-ruang')));
    await tester.pumpAndSettle();
    await tester.ensureVisible(
      find.byKey(const ValueKey('consultation-attach-document')),
    );
    await tester.tap(
      find.byKey(const ValueKey('consultation-attach-document')),
    );
    await tester.pumpAndSettle();

    expect(picker.receivedMaxBytes, 450000);
    final request = transport.requests.singleWhere(
      (item) => item.path == '/api/consultations/consultation-1/messages',
    );
    expect(jsonDecode(request.body!), {
      'text': 'Mengunggah dokumen medis: hasil-lab.pdf',
      'attachmentName': 'hasil-lab.pdf',
      'attachmentType': 'document',
      'attachmentUrl': 'data:application/pdf;base64,AQID',
    });
  });

  test('RTC signaling uses the existing React API contract', () async {
    await repository.sendRtcSignal('consultation-1', 'peer-join', {
      'role': 'patient',
      'mode': 'audio',
    });
    await repository.getRtcSignals('consultation-1', since: 1729);
    await repository.leaveRtcSession('consultation-1');

    expect(transport.requests, hasLength(3));
    expect(transport.requests[0].path, '/api/rtc/consultation-1/signal');
    expect(transport.requests[0].method, 'POST');
    expect(jsonDecode(transport.requests[0].body!), {
      'type': 'peer-join',
      'payload': {'role': 'patient', 'mode': 'audio'},
    });
    expect(transport.requests[1].path, '/api/rtc/consultation-1/signals');
    expect(transport.requests[1].query, 'since=1729');
    expect(transport.requests[1].method, 'GET');
    expect(transport.requests[2].path, '/api/rtc/consultation-1/session');
    expect(transport.requests[2].method, 'DELETE');
  });

  testWidgets('consultation search layout fits a narrow mobile viewport', (
    tester,
  ) async {
    await _pumpPage(tester, authController, size: const Size(360, 800));
    expect(tester.takeException(), isNull);
    expect(find.byKey(const ValueKey('consultation-doctor-search')), findsOne);
  });
}

Future<void> _pumpPage(
  WidgetTester tester,
  AuthController authController, {
  Size size = const Size(800, 1400),
  ConsultationAttachmentPicker attachmentPicker =
      const _UnusedAttachmentPicker(),
}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      home: Scaffold(
        body: ConsultationPage(
          snapshot: DashboardSnapshot.fromJson(_snapshotJson),
          authController: authController,
          attachmentPicker: attachmentPicker,
          onRefresh: () async {},
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

final Map<String, dynamic> _snapshotJson = {
  'user': {
    'id': 'patient-1',
    'fullName': 'Pasien Contoh',
    'email': 'pasien@example.test',
    'role': 'patient',
  },
  'specialties': [
    {'id': 'specialty-1', 'name': 'Dokter Umum'},
  ],
  'doctors': [
    {
      'id': 'doctor-1',
      'fullName': 'Dokter Contoh',
      'title': 'dr.',
      'specialtyName': 'Dokter Umum',
      'experienceYears': 8,
      'hospitalName': 'Klinik Sehat',
      'city': 'Jakarta',
      'fee': 120000,
      'rating': 4.9,
      'reviewCount': 12,
      'isOnline': false,
      'status': 'Offline',
      'bio': 'Dokter umum berpengalaman.',
      'education': 'Universitas Kesehatan',
      'strNumber': 'STR123',
      'photoUrl': '',
      'schedules': [
        {
          'day': 'Senin',
          'times': ['09:00', '14:00'],
        },
      ],
    },
  ],
  'appointments': [
    {
      'id': 'apt-1',
      'patientId': 'patient-1',
      'doctorId': 'doctor-1',
      'doctorName': 'Dokter Contoh',
      'specialtyName': 'Dokter Umum',
      'channel': 'chat',
      'scheduledDate': '2026-12-20',
      'scheduledTime': '09:00',
      'complaint': 'Pusing',
      'fee': 120000,
      'status': 'Terkonfirmasi',
    },
    {
      'id': 'apt-2',
      'patientId': 'patient-1',
      'doctorId': 'doctor-1',
      'doctorName': 'Dokter Contoh',
      'specialtyName': 'Dokter Umum',
      'channel': 'video',
      'scheduledDate': '2026-12-10',
      'scheduledTime': '14:00',
      'complaint': 'Batuk',
      'fee': 120000,
      'status': 'Selesai',
    },
  ],
  'consultations': [
    {
      'id': 'consultation-1',
      'appointmentId': 'apt-1',
      'patientId': 'patient-1',
      'doctorId': 'doctor-1',
      'status': 'active',
    },
  ],
  'chatMessages': [],
  'reviews': [],
  'familyMembers': [],
  'medicalRecords': [],
  'prescriptions': [],
};

class _FakeTransport implements ApiTransport {
  final requests = <_Request>[];

  @override
  Future<ApiResponse> send({
    required Uri uri,
    required String method,
    required Map<String, String> headers,
    String? body,
  }) async {
    requests.add(
      _Request(path: uri.path, query: uri.query, method: method, body: body),
    );
    final response = switch (uri.path) {
      '/api/appointments' => {
        'appointment': {'id': 'apt-new', 'status': 'Terkonfirmasi'},
      },
      '/api/appointments/apt-1' => {
        'appointment': {'id': 'apt-1', 'status': 'Dibatalkan'},
      },
      '/api/consultations/consultation-1/messages' => {
        'message': {'id': 'message-new'},
      },
      '/api/reviews' => {
        'review': {'id': 'review-new'},
      },
      _ => <String, Object?>{},
    };
    return ApiResponse(statusCode: 200, body: jsonEncode(response));
  }
}

class _Request {
  const _Request({
    required this.path,
    required this.method,
    this.query = '',
    this.body,
  });

  final String path;
  final String query;
  final String method;
  final String? body;
}

class _UnusedAttachmentPicker implements ConsultationAttachmentPicker {
  const _UnusedAttachmentPicker();

  @override
  Future<ConsultationAttachment?> pick({required int maxBytes}) async => null;
}

class _FakeAttachmentPicker implements ConsultationAttachmentPicker {
  _FakeAttachmentPicker(this.attachment);

  final ConsultationAttachment attachment;
  int? receivedMaxBytes;

  @override
  Future<ConsultationAttachment?> pick({required int maxBytes}) async {
    receivedMaxBytes = maxBytes;
    return attachment;
  }
}
