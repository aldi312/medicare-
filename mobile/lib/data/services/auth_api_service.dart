import '../models/auth_models.dart';
import '../models/dashboard_snapshot.dart';
import '../repositories/auth_repository.dart';
import '../repositories/patient_feature_service.dart';
import '../repositories/doctor_feature_service.dart';
import '../repositories/pharmacist_feature_service.dart';
import '../repositories/admin_feature_service.dart';
import '../repositories/consultation_service.dart';
import 'api_client.dart';

class AuthApiService extends AuthRepository
    implements
        ConsultationService,
        PatientFeatureService,
        DoctorFeatureService,
        PharmacistFeatureService,
        AdminFeatureService {
  AuthApiService(this._client);

  final ApiClient _client;

  void close() => _client.close();

  @override
  void setAuthToken(String? token) => _client.setAuthToken(token);

  @override
  Future<GoogleStatus> getGoogleStatus() async {
    return GoogleStatus.fromJson(
      await _client.request('/api/auth/google/status'),
    );
  }

  @override
  Future<StaffStatus> getStaffStatus() async {
    return StaffStatus.fromJson(
      await _client.request('/api/auth/staff-status'),
    );
  }

  @override
  Future<AuthSession> claimStaffPasscode(String passcode, UserRole role) async {
    return AuthSession.fromJson(
      await _client.request(
        '/api/auth/staff-claim',
        method: 'POST',
        body: {'passcode': passcode, 'role': role.name},
      ),
    );
  }

  @override
  Future<AuthSession> staffLogin(String passcode, UserRole role) async {
    return AuthSession.fromJson(
      await _client.request(
        '/api/auth/staff-login',
        method: 'POST',
        body: {'passcode': passcode, 'role': role.name},
      ),
    );
  }

  @override
  Future<AuthSession> demoPatientLogin() async {
    return AuthSession.fromJson(
      await _client.request('/api/auth/demo-patient', method: 'POST'),
    );
  }

  @override
  Future<Map<String, dynamic>> register({
    required String fullName,
    required String email,
    required String phone,
    required String birthDate,
    required String gender,
    required String address,
    required String password,
    String? avatarUrl,
  }) {
    return _client.request(
      '/api/auth/register',
      method: 'POST',
      body: {
        'fullName': fullName,
        'email': email,
        'phone': phone,
        'birthDate': birthDate,
        'gender': gender,
        'address': address,
        'password': password,
        'avatarUrl': avatarUrl ?? '',
      },
    );
  }

  @override
  Future<Map<String, dynamic>> verifyOtp(
    String email,
    String code,
    String purpose,
  ) {
    return _client.request(
      '/api/auth/verify-otp',
      method: 'POST',
      body: {'email': email, 'code': code, 'purpose': purpose},
    );
  }

  @override
  Future<Map<String, dynamic>> resendOtp(String email, String purpose) {
    return _client.request(
      '/api/auth/resend-otp',
      method: 'POST',
      body: {'email': email, 'purpose': purpose},
    );
  }

  @override
  Future<AuthSession> login(String email, String password) async {
    return AuthSession.fromJson(
      await _client.request(
        '/api/auth/login',
        method: 'POST',
        body: {'email': email, 'password': password},
      ),
    );
  }

  @override
  Future<Map<String, dynamic>> forgotPassword(String email) {
    return _client.request(
      '/api/auth/forgot-password',
      method: 'POST',
      body: {'email': email},
    );
  }

  @override
  Future<Map<String, dynamic>> resetPassword(
    String email,
    String code,
    String newPassword,
  ) {
    return _client.request(
      '/api/auth/reset-password',
      method: 'POST',
      body: {'email': email, 'code': code, 'newPassword': newPassword},
    );
  }

  @override
  Future<DashboardSnapshot> getBootstrapSnapshot() async =>
      DashboardSnapshot.fromJson(await _client.request('/api/bootstrap'));

  @override
  Future<Map<String, dynamic>> sendAiMessage(Map<String, Object?> payload) =>
      _client.request('/api/ai/chat', method: 'POST', body: payload);

  @override
  Future<void> clearAiHistory() async {
    await _client.request('/api/ai/history', method: 'DELETE');
  }

  @override
  Future<Map<String, dynamic>> createOrder(Map<String, Object?> payload) =>
      _client.request('/api/orders', method: 'POST', body: payload);

  @override
  Future<Map<String, dynamic>> logHealthMetric(Map<String, Object?> payload) =>
      _client.request('/api/health-metrics', method: 'POST', body: payload);

  @override
  Future<Map<String, dynamic>> updateHealthGoals(
    Map<String, Object?> payload,
  ) => _client.request('/api/health-goals', method: 'PUT', body: payload);

  @override
  Future<Map<String, dynamic>> bookFacility(Map<String, Object?> payload) =>
      _client.request('/api/facility-bookings', method: 'POST', body: payload);

  @override
  Future<Map<String, dynamic>> markNotificationRead(String id) =>
      _client.request(
        '/api/notifications/${Uri.encodeComponent(id)}/read',
        method: 'PATCH',
      );

  @override
  Future<void> markAllNotificationsRead() async {
    await _client.request('/api/notifications/read-all', method: 'PATCH');
  }

  @override
  Future<void> deleteNotification(String id) async {
    await _client.request(
      '/api/notifications/${Uri.encodeComponent(id)}',
      method: 'DELETE',
    );
  }

  @override
  Future<void> clearReadNotifications() async {
    await _client.request('/api/notifications/read', method: 'DELETE');
  }

  @override
  Future<Map<String, dynamic>> toggleArticleBookmark(String id) =>
      _client.request(
        '/api/articles/${Uri.encodeComponent(id)}/bookmark',
        method: 'POST',
      );

  @override
  Future<Map<String, dynamic>> updateProfile(Map<String, Object?> payload) =>
      _client.request('/api/auth/profile', method: 'PATCH', body: payload);

  @override
  Future<Map<String, dynamic>> updatePrivacySettings(
    Map<String, Object?> payload,
  ) => _client.request('/api/auth/privacy', method: 'PATCH', body: payload);

  @override
  Future<List<Map<String, dynamic>>> getSessions() async {
    final response = await _client.request('/api/auth/sessions');
    final sessions = response['sessions'];
    if (sessions is! List) {
      throw const FormatException('Respons sesi tidak berisi daftar sesi.');
    }
    return sessions.whereType<Map<String, dynamic>>().toList(growable: false);
  }

  @override
  Future<void> revokeSession(String id) async {
    await _client.request(
      '/api/auth/sessions/${Uri.encodeComponent(id)}',
      method: 'DELETE',
    );
  }

  @override
  Future<Map<String, dynamic>> changePassword(
    String currentPassword,
    String newPassword,
  ) => _client.request(
    '/api/auth/change-password',
    method: 'POST',
    body: {'currentPassword': currentPassword, 'newPassword': newPassword},
  );

  @override
  Future<Map<String, dynamic>> deleteAccount(String currentPassword) =>
      _client.request(
        '/api/auth/account',
        method: 'DELETE',
        body: {'currentPassword': currentPassword},
      );

  @override
  Future<Map<String, dynamic>> addFamilyMember(Map<String, Object?> payload) =>
      _client.request('/api/family-members', method: 'POST', body: payload);

  @override
  Future<Map<String, dynamic>> updateFamilyMember(
    String id,
    Map<String, Object?> payload,
  ) => _client.request(
    '/api/family-members/${Uri.encodeComponent(id)}',
    method: 'PATCH',
    body: payload,
  );

  @override
  Future<Map<String, dynamic>> getFamilyMemberRecords(String id) =>
      _client.request('/api/family-members/${Uri.encodeComponent(id)}/records');

  @override
  Future<void> deleteFamilyMember(String id) async {
    await _client.request(
      '/api/family-members/${Uri.encodeComponent(id)}',
      method: 'DELETE',
    );
  }

  @override
  Future<Map<String, dynamic>> createAppointment(
    Map<String, Object?> payload,
  ) => _client.request('/api/appointments', method: 'POST', body: payload);

  @override
  Future<Map<String, dynamic>> updateAppointmentStatus(
    String appointmentId,
    String status, {
    String? cancelReason,
  }) => _client.request(
    '/api/appointments/${Uri.encodeComponent(appointmentId)}',
    method: 'PATCH',
    body: {'status': status, 'cancelReason': ?cancelReason},
  );

  @override
  Future<Map<String, dynamic>> sendConsultationMessage(
    String consultationId,
    Map<String, Object?> payload,
  ) => _client.request(
    '/api/consultations/${Uri.encodeComponent(consultationId)}/messages',
    method: 'POST',
    body: payload,
  );

  @override
  Future<Map<String, dynamic>> submitReview(Map<String, Object?> payload) =>
      _client.request('/api/reviews', method: 'POST', body: payload);

  @override
  Future<Map<String, dynamic>> respondDoctorAppointment(
    String id,
    String action, {
    String? reason,
  }) => _client.request(
    '/api/doctor/appointments/${Uri.encodeComponent(id)}/respond',
    method: 'POST',
    body: {'action': action, 'reason': ?reason},
  );

  @override
  Future<Map<String, dynamic>> completeDoctorConsultation(
    String id,
    Map<String, Object?> payload,
  ) => _client.request(
    '/api/doctor/consultations/${Uri.encodeComponent(id)}/complete',
    method: 'POST',
    body: payload,
  );

  @override
  Future<Map<String, dynamic>> createDoctorPrescription(
    Map<String, Object?> payload,
  ) => _client.request(
    '/api/doctor/prescriptions',
    method: 'POST',
    body: payload,
  );

  @override
  Future<Map<String, dynamic>> createDoctorReferral(
    Map<String, Object?> payload,
  ) => _client.request('/api/doctor/referrals', method: 'POST', body: payload);

  @override
  Future<Map<String, dynamic>> createDoctorLabRequest(
    Map<String, Object?> payload,
  ) => _client.request(
    '/api/doctor/lab-requests',
    method: 'POST',
    body: payload,
  );

  @override
  Future<Map<String, dynamic>> updateDoctorProfileStatus(
    Map<String, Object?> payload,
  ) => _client.request(
    '/api/doctor/profile-status',
    method: 'PATCH',
    body: payload,
  );

  @override
  Future<Map<String, dynamic>> updatePharmacistOrder(
    String id,
    String status,
  ) => _client.request(
    '/api/orders/${Uri.encodeComponent(id)}',
    method: 'PATCH',
    body: {'status': status},
  );

  @override
  Future<Map<String, dynamic>> createPharmacyMedicine(
    Map<String, Object?> payload,
  ) => _client.request('/api/admin/medicines', method: 'POST', body: payload);

  @override
  Future<Map<String, dynamic>> updateAdminUserRole(
    String id,
    String role, {
    bool? isVerified,
  }) => _client.request(
    '/api/admin/users/${Uri.encodeComponent(id)}/role',
    method: 'PATCH',
    body: {'role': role, 'isVerified': ?isVerified},
  );

  @override
  Future<Map<String, dynamic>> createAdminDoctor(
    Map<String, Object?> payload,
  ) => _client.request('/api/admin/doctors', method: 'POST', body: payload);

  @override
  Future<Map<String, dynamic>> createAdminSpecialty(
    String name,
    String description,
  ) => _client.request(
    '/api/admin/specialties',
    method: 'POST',
    body: {'name': name, 'description': description},
  );

  @override
  Future<Map<String, dynamic>> createAdminFacility(
    Map<String, Object?> payload,
  ) => _client.request('/api/admin/facilities', method: 'POST', body: payload);

  @override
  Future<Map<String, dynamic>> createAdminMedicine(
    Map<String, Object?> payload,
  ) => _client.request('/api/admin/medicines', method: 'POST', body: payload);

  @override
  Future<Map<String, dynamic>> createAdminArticle(
    Map<String, Object?> payload,
  ) => _client.request('/api/admin/articles', method: 'POST', body: payload);

  @override
  Future<Map<String, dynamic>> broadcastAdminNotification(
    Map<String, Object?> payload,
  ) => _client.request(
    '/api/admin/notifications/broadcast',
    method: 'POST',
    body: payload,
  );

  @override
  Future<String> exportAdminCsv() => _client.requestText('/api/admin/export');

  @override
  Future<Map<String, dynamic>> sendRtcSignal(
    String consultationId,
    String type, [
    Map<String, Object?> payload = const {},
  ]) => _client.request(
    '/api/rtc/${Uri.encodeComponent(consultationId)}/signal',
    method: 'POST',
    body: {'type': type, 'payload': payload},
  );

  @override
  Future<Map<String, dynamic>> getRtcSignals(
    String consultationId, {
    int since = 0,
  }) => _client.request(
    '/api/rtc/${Uri.encodeComponent(consultationId)}/signals?since=$since',
  );

  @override
  Future<Map<String, dynamic>> leaveRtcSession(String consultationId) =>
      _client.request(
        '/api/rtc/${Uri.encodeComponent(consultationId)}/session',
        method: 'DELETE',
      );

  @override
  Future<void> logout() async {
    await _client.request('/api/auth/logout', method: 'POST');
  }
}
