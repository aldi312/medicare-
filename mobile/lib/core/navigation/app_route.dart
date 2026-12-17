enum AppRoute {
  beranda('beranda'),
  konsultasi('konsultasi'),
  aktivitas('aktivitas'),
  rekamMedis('rekam-medis'),
  profil('profil'),
  aiAssistant('ai-assistant'),
  apotek('apotek'),
  tracker('tracker'),
  faskes('faskes'),
  artikel('artikel'),
  notifikasi('notifikasi'),
  dokterPortal('dokter-portal'),
  apotekerPortal('apoteker-portal'),
  adminPortal('admin-portal'),
  doctorSchedule('doctor-schedule'),
  doctorQueue('doctor-queue'),
  doctorConsultations('doctor-consultations'),
  doctorRecords('doctor-records'),
  doctorPrescriptions('doctor-prescriptions'),
  doctorReferrals('doctor-referrals'),
  doctorLabs('doctor-labs'),
  doctorHistory('doctor-history'),
  doctorProfile('doctor-profile'),
  doctorSettings('doctor-settings'),
  pharmacistPrescriptionQueue('pharmacist-prescription-queue'),
  pharmacistPrescriptionVerification('pharmacist-prescription-verification'),
  pharmacistOrders('pharmacist-orders'),
  pharmacistCatalog('pharmacist-catalog'),
  pharmacistStock('pharmacist-stock'),
  pharmacistTransactions('pharmacist-transactions'),
  pharmacistProfile('pharmacist-profile'),
  pharmacistSettings('pharmacist-settings'),
  adminUsers('admin-users'),
  adminDoctors('admin-doctors'),
  adminSpecialtiesSchedule('admin-specialties-schedule'),
  adminConsultations('admin-consultations'),
  adminFacilities('admin-facilities'),
  adminPharmacy('admin-pharmacy'),
  adminArticles('admin-articles'),
  adminTransactions('admin-transactions'),
  adminNotifications('admin-notifications'),
  adminAuditLog('admin-audit-log'),
  adminRolesPermissions('admin-roles-permissions'),
  adminProfileSettings('admin-profile-settings');

  const AppRoute(this.id);

  final String id;

  static AppRoute? fromId(String? id) {
    for (final route in AppRoute.values) {
      if (route.id == id) return route;
    }
    return null;
  }
}
