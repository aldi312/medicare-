import 'package:flutter/foundation.dart';

import '../../core/navigation/app_route.dart';
import '../../core/navigation/role_navigation.dart';
import '../../data/models/auth_models.dart';
import '../../data/models/dashboard_snapshot.dart';
import '../../data/repositories/auth_repository.dart';
import '../../data/repositories/consultation_service.dart';
import '../../data/repositories/patient_feature_service.dart';
import '../../data/repositories/doctor_feature_service.dart';
import '../../data/repositories/pharmacist_feature_service.dart';
import '../../data/repositories/admin_feature_service.dart';
import '../../data/services/api_client.dart';

class AuthController extends ChangeNotifier {
  AuthController(this._repository);

  final AuthRepository _repository;

  String? _token;
  AuthUser? _user;
  DashboardSnapshot? _dashboardSnapshot;
  AppRoute? _initialRoute;

  bool get isAuthenticated => _user != null && _token != null;
  AuthUser? get user => _user;
  DashboardSnapshot? get dashboardSnapshot => _dashboardSnapshot;
  AppRoute? get initialRoute => _initialRoute;
  ConsultationService? get consultationService => switch (_repository) {
    ConsultationService service => service,
    _ => null,
  };
  PatientFeatureService? get patientFeatureService => switch (_repository) {
    PatientFeatureService service => service,
    _ => null,
  };
  DoctorFeatureService? get doctorFeatureService => switch (_repository) {
    DoctorFeatureService service => service,
    _ => null,
  };
  PharmacistFeatureService? get pharmacistFeatureService =>
      switch (_repository) {
        PharmacistFeatureService service => service,
        _ => null,
      };
  AdminFeatureService? get adminFeatureService => switch (_repository) {
    AdminFeatureService service => service,
    _ => null,
  };

  Future<GoogleStatus> getGoogleStatus() => _repository.getGoogleStatus();

  Future<StaffStatus> getStaffStatus() => _repository.getStaffStatus();

  Future<AuthSession> claimStaffPasscode(String passcode, UserRole role) =>
      _repository.claimStaffPasscode(passcode, role);

  Future<AuthSession> staffLogin(String passcode, UserRole role) =>
      _repository.staffLogin(passcode, role);

  Future<AuthSession> demoPatientLogin() => _repository.demoPatientLogin();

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
    return _repository.register(
      fullName: fullName,
      email: email,
      phone: phone,
      birthDate: birthDate,
      gender: gender,
      address: address,
      password: password,
      avatarUrl: avatarUrl,
    );
  }

  Future<Map<String, dynamic>> verifyOtp(
    String email,
    String code,
    String purpose,
  ) => _repository.verifyOtp(email, code, purpose);

  Future<Map<String, dynamic>> resendOtp(String email, String purpose) =>
      _repository.resendOtp(email, purpose);

  Future<AuthSession> login(String email, String password) =>
      _repository.login(email, password);

  Future<Map<String, dynamic>> forgotPassword(String email) =>
      _repository.forgotPassword(email);

  Future<Map<String, dynamic>> resetPassword(
    String email,
    String code,
    String newPassword,
  ) => _repository.resetPassword(email, code, newPassword);

  Future<void> completeAuthentication(String token) async {
    _token = token;
    _repository.setAuthToken(token);
    try {
      final snapshot = await _repository.getBootstrapSnapshot();
      _dashboardSnapshot = snapshot;
      _user = snapshot.user;
      _initialRoute = RoleNavigation.homeRoute(snapshot.user.role);
    } catch (_) {
      _token = null;
      _user = null;
      _dashboardSnapshot = null;
      _initialRoute = null;
      _repository.setAuthToken(null);
      rethrow;
    } finally {
      notifyListeners();
    }
  }

  Future<void> refreshDashboardSnapshot() async {
    if (!isAuthenticated) return;
    try {
      final snapshot = await _repository.getBootstrapSnapshot();
      _dashboardSnapshot = snapshot;
      _user = snapshot.user;
      _initialRoute = RoleNavigation.homeRoute(snapshot.user.role);
      notifyListeners();
    } on ApiException catch (error) {
      if (error.statusCode == 401) {
        _clearLocalSession();
      }
      rethrow;
    }
  }

  Future<void> logout() async {
    if (_token != null) {
      try {
        await _repository.logout();
      } catch (_) {
        // The React implementation clears local auth state even if logout fails.
      }
    }
    _clearLocalSession();
  }

  void _clearLocalSession() {
    _token = null;
    _user = null;
    _dashboardSnapshot = null;
    _initialRoute = null;
    _repository.setAuthToken(null);
    notifyListeners();
  }
}
