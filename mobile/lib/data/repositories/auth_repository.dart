import '../models/auth_models.dart';
import '../models/dashboard_snapshot.dart';

abstract class AuthRepository {
  void setAuthToken(String? token);

  Future<GoogleStatus> getGoogleStatus();

  Future<StaffStatus> getStaffStatus();

  Future<AuthSession> claimStaffPasscode(String passcode, UserRole role);

  Future<AuthSession> staffLogin(String passcode, UserRole role);

  Future<AuthSession> demoPatientLogin();

  Future<Map<String, dynamic>> register({
    required String fullName,
    required String email,
    required String phone,
    required String birthDate,
    required String gender,
    required String address,
    required String password,
    String? avatarUrl,
  });

  Future<Map<String, dynamic>> verifyOtp(
    String email,
    String code,
    String purpose,
  );

  Future<Map<String, dynamic>> resendOtp(String email, String purpose);

  Future<AuthSession> login(String email, String password);

  Future<Map<String, dynamic>> forgotPassword(String email);

  Future<Map<String, dynamic>> resetPassword(
    String email,
    String code,
    String newPassword,
  );

  Future<DashboardSnapshot> getBootstrapSnapshot();

  Future<void> logout();
}
