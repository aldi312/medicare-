abstract interface class PharmacistFeatureService {
  Future<Map<String, dynamic>> updatePharmacistOrder(String id, String status);
  Future<Map<String, dynamic>> createPharmacyMedicine(
    Map<String, Object?> payload,
  );
}
