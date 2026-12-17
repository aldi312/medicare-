abstract interface class DoctorFeatureService {
  Future<Map<String, dynamic>> respondDoctorAppointment(
    String id,
    String action, {
    String? reason,
  });
  Future<Map<String, dynamic>> completeDoctorConsultation(
    String id,
    Map<String, Object?> payload,
  );
  Future<Map<String, dynamic>> createDoctorPrescription(
    Map<String, Object?> payload,
  );
  Future<Map<String, dynamic>> createDoctorReferral(
    Map<String, Object?> payload,
  );
  Future<Map<String, dynamic>> createDoctorLabRequest(
    Map<String, Object?> payload,
  );
  Future<Map<String, dynamic>> updateDoctorProfileStatus(
    Map<String, Object?> payload,
  );
}
