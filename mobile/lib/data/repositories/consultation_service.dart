abstract interface class ConsultationService {
  Future<Map<String, dynamic>> createAppointment(Map<String, Object?> payload);

  Future<Map<String, dynamic>> updateAppointmentStatus(
    String appointmentId,
    String status, {
    String? cancelReason,
  });

  Future<Map<String, dynamic>> sendConsultationMessage(
    String consultationId,
    Map<String, Object?> payload,
  );

  Future<Map<String, dynamic>> submitReview(Map<String, Object?> payload);

  Future<Map<String, dynamic>> sendRtcSignal(
    String consultationId,
    String type, [
    Map<String, Object?> payload = const {},
  ]);

  Future<Map<String, dynamic>> getRtcSignals(
    String consultationId, {
    int since = 0,
  });

  Future<Map<String, dynamic>> leaveRtcSession(String consultationId);
}
