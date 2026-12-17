abstract interface class AdminFeatureService {
  Future<Map<String, dynamic>> updateAdminUserRole(
    String id,
    String role, {
    bool? isVerified,
  });
  Future<Map<String, dynamic>> createAdminDoctor(Map<String, Object?> payload);
  Future<Map<String, dynamic>> createAdminSpecialty(
    String name,
    String description,
  );
  Future<Map<String, dynamic>> createAdminFacility(
    Map<String, Object?> payload,
  );
  Future<Map<String, dynamic>> createAdminMedicine(
    Map<String, Object?> payload,
  );
  Future<Map<String, dynamic>> createAdminArticle(Map<String, Object?> payload);
  Future<Map<String, dynamic>> broadcastAdminNotification(
    Map<String, Object?> payload,
  );
  Future<Map<String, dynamic>> updateAppointmentStatus(
    String appointmentId,
    String status,
  );
  Future<String> exportAdminCsv();
}
