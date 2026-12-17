import 'package:flutter/material.dart';

import '../../data/models/auth_models.dart';
import 'app_route.dart';

class AppMenuItem {
  const AppMenuItem({
    required this.route,
    required this.label,
    required this.icon,
    this.primary = false,
  });

  final AppRoute route;
  final String label;
  final IconData icon;
  final bool primary;
}

abstract final class RoleNavigation {
  static const _patient = <AppMenuItem>[
    AppMenuItem(
      route: AppRoute.beranda,
      label: 'Beranda',
      icon: Icons.home_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.konsultasi,
      label: 'Konsultasi Dokter',
      icon: Icons.medical_services_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.aktivitas,
      label: 'Aktivitas',
      icon: Icons.assignment_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.rekamMedis,
      label: 'Rekam Medis',
      icon: Icons.folder_shared_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.profil,
      label: 'Profil',
      icon: Icons.person_outline,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.aiAssistant,
      label: 'AI Assistant',
      icon: Icons.auto_awesome_outlined,
    ),
    AppMenuItem(
      route: AppRoute.apotek,
      label: 'Apotek',
      icon: Icons.local_pharmacy_outlined,
    ),
    AppMenuItem(
      route: AppRoute.tracker,
      label: 'Health Tracker',
      icon: Icons.monitor_heart_outlined,
    ),
    AppMenuItem(
      route: AppRoute.faskes,
      label: 'Booking Fasilitas Kesehatan',
      icon: Icons.local_hospital_outlined,
    ),
    AppMenuItem(
      route: AppRoute.notifikasi,
      label: 'Notifikasi',
      icon: Icons.notifications_none_outlined,
    ),
    AppMenuItem(
      route: AppRoute.artikel,
      label: 'Artikel Kesehatan',
      icon: Icons.article_outlined,
    ),
  ];

  static const _doctor = <AppMenuItem>[
    AppMenuItem(
      route: AppRoute.dokterPortal,
      label: 'Dashboard Dokter',
      icon: Icons.dashboard_outlined,
    ),
    AppMenuItem(
      route: AppRoute.doctorSchedule,
      label: 'Jadwal Praktik',
      icon: Icons.calendar_month_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.doctorQueue,
      label: 'Antrean Konsultasi',
      icon: Icons.pending_actions_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.doctorConsultations,
      label: 'Konsultasi Pasien',
      icon: Icons.forum_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.doctorRecords,
      label: 'Rekam Medis Pasien',
      icon: Icons.description_outlined,
    ),
    AppMenuItem(
      route: AppRoute.doctorPrescriptions,
      label: 'Resep',
      icon: Icons.receipt_long_outlined,
    ),
    AppMenuItem(
      route: AppRoute.doctorReferrals,
      label: 'Rujukan',
      icon: Icons.assignment_return_outlined,
    ),
    AppMenuItem(
      route: AppRoute.doctorLabs,
      label: 'Permintaan Pemeriksaan Lab',
      icon: Icons.biotech_outlined,
    ),
    AppMenuItem(
      route: AppRoute.doctorHistory,
      label: 'Riwayat Pelayanan',
      icon: Icons.history_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.doctorProfile,
      label: 'Profil Profesional',
      icon: Icons.medical_information_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.doctorSettings,
      label: 'Pengaturan',
      icon: Icons.settings_outlined,
    ),
  ];

  static const _pharmacist = <AppMenuItem>[
    AppMenuItem(
      route: AppRoute.apotekerPortal,
      label: 'Dashboard Apoteker',
      icon: Icons.dashboard_outlined,
    ),
    AppMenuItem(
      route: AppRoute.pharmacistPrescriptionQueue,
      label: 'Antrean Resep',
      icon: Icons.receipt_long_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.pharmacistPrescriptionVerification,
      label: 'Verifikasi Resep',
      icon: Icons.fact_check_outlined,
    ),
    AppMenuItem(
      route: AppRoute.pharmacistOrders,
      label: 'Pesanan Obat',
      icon: Icons.local_shipping_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.pharmacistCatalog,
      label: 'Katalog Obat',
      icon: Icons.medication_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.pharmacistStock,
      label: 'Stok Obat',
      icon: Icons.inventory_2_outlined,
    ),
    AppMenuItem(
      route: AppRoute.pharmacistTransactions,
      label: 'Riwayat Transaksi',
      icon: Icons.point_of_sale_outlined,
    ),
    AppMenuItem(
      route: AppRoute.pharmacistProfile,
      label: 'Profil',
      icon: Icons.person_outline,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.pharmacistSettings,
      label: 'Pengaturan',
      icon: Icons.settings_outlined,
    ),
  ];

  static const _admin = <AppMenuItem>[
    AppMenuItem(
      route: AppRoute.adminPortal,
      label: 'Dashboard Admin',
      icon: Icons.dashboard_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.adminUsers,
      label: 'Manajemen Pengguna',
      icon: Icons.people_outline,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.adminDoctors,
      label: 'Manajemen Dokter',
      icon: Icons.medical_services_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.adminSpecialtiesSchedule,
      label: 'Spesialisasi dan Jadwal',
      icon: Icons.calendar_month_outlined,
    ),
    AppMenuItem(
      route: AppRoute.adminConsultations,
      label: 'Manajemen Konsultasi',
      icon: Icons.forum_outlined,
    ),
    AppMenuItem(
      route: AppRoute.adminFacilities,
      label: 'Fasilitas Kesehatan',
      icon: Icons.local_hospital_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.adminPharmacy,
      label: 'Manajemen Apotek',
      icon: Icons.local_pharmacy_outlined,
    ),
    AppMenuItem(
      route: AppRoute.adminArticles,
      label: 'Artikel Kesehatan',
      icon: Icons.article_outlined,
    ),
    AppMenuItem(
      route: AppRoute.adminTransactions,
      label: 'Transaksi',
      icon: Icons.payments_outlined,
    ),
    AppMenuItem(
      route: AppRoute.adminNotifications,
      label: 'Notifikasi',
      icon: Icons.notifications_none_outlined,
    ),
    AppMenuItem(
      route: AppRoute.adminAuditLog,
      label: 'Audit Log',
      icon: Icons.history_outlined,
      primary: true,
    ),
    AppMenuItem(
      route: AppRoute.adminRolesPermissions,
      label: 'Role dan Permission',
      icon: Icons.admin_panel_settings_outlined,
    ),
    AppMenuItem(
      route: AppRoute.adminProfileSettings,
      label: 'Profil dan Pengaturan',
      icon: Icons.settings_outlined,
    ),
  ];

  static List<AppMenuItem> items(UserRole role) => switch (role) {
    UserRole.patient => _patient,
    UserRole.doctor => _doctor,
    UserRole.pharmacist => _pharmacist,
    UserRole.admin => _admin,
  };

  static List<AppMenuItem> primaryItems(UserRole role) =>
      items(role).where((item) => item.primary).toList(growable: false);

  static List<AppMenuItem> secondaryItems(UserRole role) =>
      items(role).where((item) => !item.primary).toList(growable: false);

  static AppRoute homeRoute(UserRole role) => items(role).first.route;

  static bool canAccess(UserRole role, AppRoute route) =>
      items(role).any((item) => item.route == route);

  static AppRoute? resolve(UserRole? role, String? routeId) {
    if (role == null) return null;
    final route = AppRoute.fromId(routeId);
    if (route == null || !canAccess(role, route)) return null;
    return route;
  }

  static AppRoute? notificationRoute(UserRole role) => switch (role) {
    UserRole.patient => AppRoute.notifikasi,
    UserRole.admin => AppRoute.adminNotifications,
    UserRole.doctor || UserRole.pharmacist => null,
  };
}
