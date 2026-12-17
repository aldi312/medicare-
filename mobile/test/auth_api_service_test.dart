import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/data/models/auth_models.dart';
import 'package:mobile/data/services/api_client.dart';
import 'package:mobile/data/services/auth_api_service.dart';

void main() {
  group('AuthApiService', () {
    test(
      'pharmacist operations use existing order and medicine contracts',
      () async {
        final transport = _RecordingTransport();
        final service = AuthApiService(
          ApiClient(baseUrl: 'https://api.example.test', transport: transport),
        );
        await service.updatePharmacistOrder('order-1', 'Diproses Apotek');
        await service.createPharmacyMedicine({
          'name': 'Paracetamol',
          'stock': 10,
          'price': 12000,
        });
        expect(
          transport.requests.map((r) => '${r.method} ${r.path}').toList(),
          ['PATCH /api/orders/order-1', 'POST /api/admin/medicines'],
        );
        expect(transport.requests.first.body, {'status': 'Diproses Apotek'});
        expect(transport.requests.last.body, {
          'name': 'Paracetamol',
          'stock': 10,
          'price': 12000,
        });
      },
    );
    test('doctor actions use the existing doctor API contracts', () async {
      final transport = _RecordingTransport();
      final service = AuthApiService(
        ApiClient(baseUrl: 'https://api.example.test', transport: transport),
      );
      await service.respondDoctorAppointment('apt-1', 'accept');
      await service.completeDoctorConsultation('cons-1', {
        'diagnosis': 'Flu',
        'doctorNotes': 'Istirahat',
      });
      await service.createDoctorPrescription({
        'patientId': 'patient-1',
        'consultationId': 'cons-1',
        'diagnosis': 'Flu',
        'validDays': 30,
        'items': [
          {
            'medicineId': 'medicine-1',
            'medicineName': 'Obat A',
            'dosage': '1 tablet',
            'frequency': '3x sehari',
            'duration': '5 hari',
            'notes': 'Sesudah makan',
          },
          {
            'medicineId': 'medicine-2',
            'medicineName': 'Obat B',
            'dosage': '10 ml',
            'frequency': '2x sehari',
            'duration': '3 hari',
          },
        ],
      });
      await service.createDoctorReferral({
        'patientId': 'patient-1',
        'targetFacility': 'RS A',
      });
      await service.createDoctorLabRequest({
        'patientId': 'patient-1',
        'tests': ['Darah'],
      });
      await service.updateDoctorProfileStatus({
        'status': 'Busy',
        'schedules': [],
      });
      expect(transport.requests.map((r) => '${r.method} ${r.path}').toList(), [
        'POST /api/doctor/appointments/apt-1/respond',
        'POST /api/doctor/consultations/cons-1/complete',
        'POST /api/doctor/prescriptions',
        'POST /api/doctor/referrals',
        'POST /api/doctor/lab-requests',
        'PATCH /api/doctor/profile-status',
      ]);
      expect(transport.requests.first.body, {'action': 'accept'});
      expect(transport.requests[2].body, {
        'patientId': 'patient-1',
        'consultationId': 'cons-1',
        'diagnosis': 'Flu',
        'validDays': 30,
        'items': [
          {
            'medicineId': 'medicine-1',
            'medicineName': 'Obat A',
            'dosage': '1 tablet',
            'frequency': '3x sehari',
            'duration': '5 hari',
            'notes': 'Sesudah makan',
          },
          {
            'medicineId': 'medicine-2',
            'medicineName': 'Obat B',
            'dosage': '10 ml',
            'frequency': '2x sehari',
            'duration': '3 hari',
          },
        ],
      });
      expect(transport.requests.last.body, {'status': 'Busy', 'schedules': []});
    });
    test(
      'notification cleanup uses the existing read-notification contract',
      () async {
        final transport = _RecordingTransport();
        final service = AuthApiService(
          ApiClient(baseUrl: 'https://api.example.test', transport: transport),
        );

        await service.markAllNotificationsRead();
        await service.clearReadNotifications();
        await service.deleteNotification('notif-1');

        expect(
          transport.requests.map(
            (request) => '${request.method} ${request.path}',
          ),
          [
            'PATCH /api/notifications/read-all',
            'DELETE /api/notifications/read',
            'DELETE /api/notifications/notif-1',
          ],
        );
      },
    );
    test('admin actions use the existing server API contracts', () async {
      final transport = _RecordingTransport();
      final service = AuthApiService(
        ApiClient(baseUrl: 'https://api.example.test', transport: transport),
      );
      await service.updateAdminUserRole('user-1', 'doctor', isVerified: true);
      await service.createAdminDoctor({'fullName': 'Dokter'});
      await service.createAdminSpecialty('Umum', 'Spesialis umum');
      await service.createAdminFacility({'name': 'Klinik'});
      await service.createAdminMedicine({'name': 'Obat'});
      await service.createAdminArticle({'title': 'Artikel'});
      await service.broadcastAdminNotification({'title': 'Info'});
      expect(transport.requests.map((r) => '${r.method} ${r.path}').toList(), [
        'PATCH /api/admin/users/user-1/role',
        'POST /api/admin/doctors',
        'POST /api/admin/specialties',
        'POST /api/admin/facilities',
        'POST /api/admin/medicines',
        'POST /api/admin/articles',
        'POST /api/admin/notifications/broadcast',
      ]);
      expect(transport.requests.first.body, {
        'role': 'doctor',
        'isVerified': true,
      });
    });
    test(
      'admin status updates and CSV export use existing contracts',
      () async {
        const csv = '\uFEFFBagian,ID,Nama\r\nRingkasan,KPI-1,Total';
        final transport = _RecordingTransport(responseBody: csv);
        final service = AuthApiService(
          ApiClient(baseUrl: 'https://api.example.test', transport: transport),
        );
        service.setAuthToken('session-token');

        await service.updateAppointmentStatus('appointment-1', 'Berlangsung');
        final result = await service.exportAdminCsv();

        expect(result, csv);
        expect(
          transport.requests.map(
            (request) => '${request.method} ${request.path}',
          ),
          ['PATCH /api/appointments/appointment-1', 'GET /api/admin/export'],
        );
        expect(transport.requests.first.body, {'status': 'Berlangsung'});
        expect(
          transport.requests.every(
            (request) =>
                request.headers['Authorization'] == 'Bearer session-token',
          ),
          isTrue,
        );
      },
    );
    test(
      'uses the original auth endpoints, methods, headers, and payloads',
      () async {
        final transport = _RecordingTransport();
        final service = AuthApiService(
          ApiClient(baseUrl: 'https://api.example.test', transport: transport),
        );

        await service.getGoogleStatus();
        await service.getStaffStatus();
        await service.claimStaffPasscode('123456', UserRole.doctor);
        await service.staffLogin('654321', UserRole.pharmacist);
        await service.demoPatientLogin();
        await service.register(
          fullName: 'Ayu',
          email: 'ayu@example.test',
          phone: '08123456789',
          birthDate: '1995-01-15',
          gender: 'Perempuan',
          address: 'Jakarta',
          password: 'password',
        );
        await service.verifyOtp('ayu@example.test', '123456', 'register');
        await service.resendOtp('ayu@example.test', 'reset');
        await service.login('ayu@example.test', 'password');
        await service.forgotPassword('ayu@example.test');
        await service.resetPassword('ayu@example.test', '123456', 'newpass');
        service.setAuthToken('session-token');
        final bootstrap = await service.getBootstrapSnapshot();
        expect(bootstrap.user.fullName, 'Ayu');
        expect(bootstrap.appointments, isEmpty);
        await service.logout();

        expect(
          transport.requests.map(
            (request) => '${request.method} ${request.path}',
          ),
          [
            'GET /api/auth/google/status',
            'GET /api/auth/staff-status',
            'POST /api/auth/staff-claim',
            'POST /api/auth/staff-login',
            'POST /api/auth/demo-patient',
            'POST /api/auth/register',
            'POST /api/auth/verify-otp',
            'POST /api/auth/resend-otp',
            'POST /api/auth/login',
            'POST /api/auth/forgot-password',
            'POST /api/auth/reset-password',
            'GET /api/bootstrap',
            'POST /api/auth/logout',
          ],
        );
        expect(transport.requests[2].body, {
          'passcode': '123456',
          'role': 'doctor',
        });
        expect(transport.requests[3].body, {
          'passcode': '654321',
          'role': 'pharmacist',
        });
        expect(transport.requests[4].body, isNull);
        expect(transport.requests[5].body, {
          'fullName': 'Ayu',
          'email': 'ayu@example.test',
          'phone': '08123456789',
          'birthDate': '1995-01-15',
          'gender': 'Perempuan',
          'address': 'Jakarta',
          'password': 'password',
          'avatarUrl': '',
        });
        expect(transport.requests[6].body, {
          'email': 'ayu@example.test',
          'code': '123456',
          'purpose': 'register',
        });
        expect(transport.requests[7].body, {
          'email': 'ayu@example.test',
          'purpose': 'reset',
        });
        expect(transport.requests[8].body, {
          'email': 'ayu@example.test',
          'password': 'password',
        });
        expect(transport.requests[9].body, {'email': 'ayu@example.test'});
        expect(transport.requests[10].body, {
          'email': 'ayu@example.test',
          'code': '123456',
          'newPassword': 'newpass',
        });
        expect(
          transport.requests[11].headers['Authorization'],
          'Bearer session-token',
        );
        expect(
          transport.requests[12].headers['Authorization'],
          'Bearer session-token',
        );
      },
    );

    test('preserves server error status and response data', () async {
      final client = ApiClient(
        baseUrl: 'https://api.example.test',
        transport: _RecordingTransport(
          responseStatus: 403,
          responseBody: jsonEncode({
            'error': 'Verifikasi OTP diperlukan.',
            'requiresOtp': true,
          }),
        ),
      );

      await expectLater(
        client.request('/api/auth/login', method: 'POST'),
        throwsA(
          isA<ApiException>()
              .having((error) => error.statusCode, 'statusCode', 403)
              .having(
                (error) => error.data['requiresOtp'],
                'requiresOtp',
                true,
              ),
        ),
      );
    });

    test('raw responses still surface structured API errors', () async {
      final client = ApiClient(
        baseUrl: 'https://api.example.test',
        transport: _RecordingTransport(
          responseStatus: 403,
          responseBody: jsonEncode({'error': 'Ekspor hanya untuk Admin.'}),
        ),
      );

      await expectLater(
        client.requestText('/api/admin/export'),
        throwsA(
          isA<ApiException>()
              .having((error) => error.statusCode, 'statusCode', 403)
              .having(
                (error) => error.message,
                'message',
                'Ekspor hanya untuk Admin.',
              ),
        ),
      );
    });

    test('doctor-only endpoints preserve clear 403 responses for Admin', () async {
      final client = ApiClient(
        baseUrl: 'https://api.example.test',
        transport: _RecordingTransport(
          responseStatus: 403,
          responseBody: jsonEncode({
            'error':
                'Akses ditolak. Fitur ini hanya tersedia untuk peran: doctor.',
          }),
        ),
      );
      final service = AuthApiService(client);

      final calls = <Future<Object>>[
        service.completeDoctorConsultation('cons-1', {}),
        service.createDoctorPrescription({
          'patientId': 'patient-1',
          'diagnosis': 'Flu',
          'items': [],
        }),
        service.createDoctorReferral({
          'patientId': 'patient-1',
          'targetFacility': 'RS A',
        }),
        service.createDoctorLabRequest({
          'patientId': 'patient-1',
          'tests': ['Darah'],
        }),
        service.respondDoctorAppointment('apt-1', 'accept'),
        service.updateDoctorProfileStatus({'status': 'Busy'}),
      ];

      for (final call in calls) {
        await expectLater(
          call,
          throwsA(
            isA<ApiException>()
                .having((error) => error.statusCode, 'statusCode', 403)
                .having(
                  (error) => error.message,
                  'message',
                  contains('peran: doctor'),
                ),
          ),
        );
      }
    });

    test(
      'requires an explicit base URL instead of assuming localhost',
      () async {
        final transport = _RecordingTransport();
        final client = ApiClient(transport: transport);

        await expectLater(
          client.request('/api/bootstrap'),
          throwsA(
            isA<ApiException>().having(
              (error) => error.message,
              'message',
              contains('--dart-define=API_BASE_URL='),
            ),
          ),
        );
        expect(transport.requests, isEmpty);
      },
    );
  });
}

class _RecordingTransport implements ApiTransport {
  _RecordingTransport({this.responseStatus = 200, String? responseBody})
    : responseBody = responseBody ?? _validResponse;

  static const _validResponse = '''
    {
      "configured": false,
      "message": "Google Login belum dikonfigurasi.",
      "envConfigured": true,
      "claimed": true,
      "requiresClaim": false,
      "token": "token",
      "user": {
        "id": "user-1",
        "fullName": "Ayu",
        "email": "ayu@example.test",
        "role": "patient"
      },
      "email": "ayu@example.test",
      "devOtpNotice": "Kode OTP: 123456",
      "message": "Berhasil.",
      "appointments": [],
      "consultations": [],
      "medicalRecords": [],
      "prescriptions": [],
      "orders": [],
      "healthMetrics": [],
      "medicines": [],
      "facilityBookings": [],
      "doctors": [],
      "facilities": [],
      "articles": [],
      "notifications": [],
      "specialties": []
    }
  ''';

  final int responseStatus;
  final String responseBody;
  final requests = <_RecordedRequest>[];

  @override
  Future<ApiResponse> send({
    required Uri uri,
    required String method,
    required Map<String, String> headers,
    String? body,
  }) async {
    requests.add(
      _RecordedRequest(
        method: method,
        path: uri.path,
        headers: Map.of(headers),
        body: body == null ? null : jsonDecode(body) as Map<String, dynamic>,
      ),
    );
    return ApiResponse(statusCode: responseStatus, body: responseBody);
  }
}

class _RecordedRequest {
  const _RecordedRequest({
    required this.method,
    required this.path,
    required this.headers,
    required this.body,
  });

  final String method;
  final String path;
  final Map<String, String> headers;
  final Map<String, dynamic>? body;
}
