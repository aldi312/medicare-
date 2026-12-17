import '../models/dashboard_snapshot.dart';

abstract interface class PatientFeatureService {
  Future<Map<String, dynamic>> sendAiMessage(Map<String, Object?> payload);
  Future<void> clearAiHistory();

  Future<Map<String, dynamic>> createOrder(Map<String, Object?> payload);

  Future<Map<String, dynamic>> logHealthMetric(Map<String, Object?> payload);
  Future<Map<String, dynamic>> updateHealthGoals(Map<String, Object?> payload);

  Future<Map<String, dynamic>> bookFacility(Map<String, Object?> payload);

  Future<Map<String, dynamic>> markNotificationRead(String id);
  Future<void> markAllNotificationsRead();
  Future<void> deleteNotification(String id);
  Future<void> clearReadNotifications();

  Future<Map<String, dynamic>> toggleArticleBookmark(String id);

  Future<Map<String, dynamic>> updateProfile(Map<String, Object?> payload);
  Future<Map<String, dynamic>> updatePrivacySettings(
    Map<String, Object?> payload,
  );
  Future<List<DashboardJson>> getSessions();
  Future<void> revokeSession(String id);
  Future<Map<String, dynamic>> changePassword(
    String currentPassword,
    String newPassword,
  );
  Future<Map<String, dynamic>> deleteAccount(String currentPassword);

  Future<Map<String, dynamic>> addFamilyMember(Map<String, Object?> payload);
  Future<Map<String, dynamic>> updateFamilyMember(
    String id,
    Map<String, Object?> payload,
  );
  Future<Map<String, dynamic>> getFamilyMemberRecords(String id);
  Future<void> deleteFamilyMember(String id);
}
