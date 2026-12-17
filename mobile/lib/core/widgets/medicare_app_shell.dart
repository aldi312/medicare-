import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';

import '../../data/models/auth_models.dart';
import '../../data/models/dashboard_snapshot.dart';
import '../../data/repositories/patient_feature_service.dart';
import '../../data/services/connectivity_monitor.dart';
import '../../data/services/admin_csv_exporter.dart';
import '../../data/services/consultation_attachment_picker.dart';
import '../../data/state/cart_controller.dart';
import '../../features/auth/auth_controller.dart';
import '../../features/consultation/consultation_page.dart';
import '../../features/dashboard/dashboard_pages.dart';
import '../../features/doctor/doctor_feature_page.dart';
import '../../features/admin/admin_feature_page.dart';
import '../../features/patient/home_dashboard_page.dart';
import '../../features/patient/ai_assistant_page.dart';
import '../../features/patient/facility_booking_page.dart';
import '../../features/patient/health_tracker_page.dart';
import '../../features/patient/medical_records_page.dart';
import '../../features/patient/pharmacy_page.dart';
import '../../features/patient/patient_hub_pages.dart';
import '../../features/pharmacist/pharmacist_feature_page.dart';
import '../constants/app_colors.dart';
import '../constants/app_fonts.dart';
import '../navigation/app_navigation.dart';
import '../navigation/app_route.dart';
import '../navigation/role_navigation.dart';
import 'medicare_components.dart';

class MediCareAuthenticatedShell extends StatefulWidget {
  const MediCareAuthenticatedShell({
    super.key,
    required this.controller,
    required this.snapshot,
    required this.cartController,
    required this.connectivityController,
    this.consultationAttachmentPicker =
        const AndroidConsultationAttachmentPicker(),
  });

  final AuthController controller;
  final DashboardSnapshot snapshot;
  final CartController cartController;
  final ConnectivityStatusController connectivityController;
  final ConsultationAttachmentPicker consultationAttachmentPicker;

  @override
  State<MediCareAuthenticatedShell> createState() =>
      _MediCareAuthenticatedShellState();
}

class _MediCareAuthenticatedShellState
    extends State<MediCareAuthenticatedShell> {
  AppRoute _selectedRoute = AppRoute.beranda;
  String? _refreshError;
  bool _isRefreshing = false;
  bool _serverUnavailable = false;

  @override
  void initState() {
    super.initState();
    final role = widget.controller.user?.role ?? widget.snapshot.user.role;
    _selectedRoute =
        RoleNavigation.resolve(role, widget.controller.initialRoute?.id) ??
        RoleNavigation.homeRoute(role);
    AppNavigation.reset(_selectedRoute);
    widget.cartController.addListener(_handleDependencyChange);
    widget.connectivityController.addListener(_handleDependencyChange);
  }

  @override
  void didUpdateWidget(covariant MediCareAuthenticatedShell oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.cartController != widget.cartController) {
      oldWidget.cartController.removeListener(_handleDependencyChange);
      widget.cartController.addListener(_handleDependencyChange);
    }
    if (oldWidget.connectivityController != widget.connectivityController) {
      oldWidget.connectivityController.removeListener(_handleDependencyChange);
      widget.connectivityController.addListener(_handleDependencyChange);
    }
    final role = widget.controller.user?.role ?? widget.snapshot.user.role;
    if (!RoleNavigation.canAccess(role, _selectedRoute)) {
      _selectedRoute = RoleNavigation.homeRoute(role);
      AppNavigation.reset(_selectedRoute);
    }
  }

  @override
  void dispose() {
    widget.cartController.removeListener(_handleDependencyChange);
    widget.connectivityController.removeListener(_handleDependencyChange);
    super.dispose();
  }

  void _handleDependencyChange() {
    if (!mounted) return;
    setState(() {
      if (widget.connectivityController.status != ConnectivityStatus.online) {
        _serverUnavailable = false;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final authUser = widget.controller.user;
    if (!widget.controller.isAuthenticated ||
        authUser == null ||
        authUser.id != widget.snapshot.user.id ||
        authUser.role != widget.snapshot.user.role) {
      return const _ProtectedSessionRequiredPage();
    }
    final role = authUser.role;
    final menuItems = RoleNavigation.items(role);
    final notificationRoute = RoleNavigation.notificationRoute(role);
    final isDesktop = MediaQuery.sizeOf(context).width >= 1024;
    final unreadCount = notificationRoute == null
        ? 0
        : widget.snapshot.notifications
              .where((item) => item['isRead'] != true)
              .length;

    return Scaffold(
      backgroundColor: AppColors.background,
      body: PopScope<Object?>(
        canPop: _selectedRoute == RoleNavigation.homeRoute(role),
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) _navigateBackToHome();
        },
        child: SafeArea(
          bottom: false,
          child: Row(
            children: [
              if (isDesktop)
                _buildDesktopSidebar(role, menuItems, unreadCount, context),
              Expanded(
                child: Column(
                  children: [
                    if (!isDesktop)
                      _MobileShellHeader(
                        menuItems: menuItems,
                        unreadCount: unreadCount,
                        isRefreshing: _isRefreshing,
                        onHome: () =>
                            _selectRoute(RoleNavigation.homeRoute(role)),
                        onRefresh: _refreshDashboard,
                        onSelectRoute: _selectRoute,
                        onNotifications: notificationRoute == null
                            ? null
                            : () => _selectRoute(notificationRoute),
                        onLogout: () => unawaited(_logout()),
                      ),
                    if (widget.connectivityController.status ==
                        ConnectivityStatus.offline)
                      const _OfflineBanner(),
                    if (widget.connectivityController.error != null)
                      _ConnectivityStatusErrorBanner(
                        message: widget.connectivityController.error.toString(),
                      ),
                    if (_serverUnavailable)
                      _ServerUnavailableBanner(onRetry: _refreshDashboard),
                    if (_refreshError != null &&
                        !_serverUnavailable &&
                        !(_selectedRoute == AppRoute.beranda &&
                            role == UserRole.patient))
                      _RefreshErrorBanner(
                        message: _refreshError!,
                        onRetry: _refreshDashboard,
                      ),
                    Expanded(
                      child: RefreshIndicator(
                        color: AppColors.primary,
                        backgroundColor: Colors.white,
                        onRefresh: _refreshDashboard,
                        child: _buildSelectedPage(role),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
      bottomNavigationBar: isDesktop
          ? null
          : MediCareBottomNavigationBar(
              items: RoleNavigation.primaryItems(role)
                  .map(
                    (item) => MediCareNavigationItem(
                      route: item.route,
                      label: item.label,
                      icon: item.icon,
                      isSelected: _selectedRoute == item.route,
                      onSelected: () => _selectRoute(item.route),
                    ),
                  )
                  .toList(growable: false),
            ),
    );
  }

  Widget _buildDesktopSidebar(
    UserRole role,
    List<AppMenuItem> menuItems,
    int unreadCount,
    BuildContext context,
  ) {
    final width = MediaQuery.sizeOf(context).width >= 1280 ? 288.0 : 256.0;
    final notificationRoute = RoleNavigation.notificationRoute(role);

    return SizedBox(
      key: const ValueKey('shell-sidebar'),
      width: width,
      child: DecoratedBox(
        decoration: const BoxDecoration(
          color: Colors.white,
          border: Border(right: BorderSide(color: Color(0xCCE2E8F0))),
        ),
        child: Column(
          children: [
            _SidebarBrand(
              isRefreshing: _isRefreshing,
              onRefresh: _refreshDashboard,
            ),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(12, 16, 12, 20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _SidebarSectionLabel(_workspaceLabel(role)),
                    const SizedBox(height: 8),
                    for (final item in menuItems)
                      _SidebarNavigationButton(
                        item: _ShellNavigationItem(
                          item.route,
                          item.label,
                          item.icon,
                        ),
                        selected: _selectedRoute == item.route,
                        staffPortal:
                            item.route == RoleNavigation.homeRoute(role) &&
                            role != UserRole.patient,
                        badgeCount: item.route == notificationRoute
                            ? unreadCount
                            : 0,
                        badgeText:
                            role == UserRole.patient &&
                                item.route == AppRoute.apotek &&
                                widget.cartController.itemCount > 0
                            ? widget.cartController.itemCount.toString()
                            : null,
                        onTap: () => _selectRoute(item.route),
                      ),
                  ],
                ),
              ),
            ),
            _SidebarUserFooter(
              user: widget.snapshot.user,
              profile: widget.snapshot.profile,
              onLogout: () => unawaited(_logout()),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSelectedPage(UserRole role) {
    if (!RoleNavigation.canAccess(role, _selectedRoute)) {
      return _ProtectedRouteDeniedPage(onBack: _navigateBackToHome);
    }
    if (role == UserRole.patient &&
        !{AppRoute.beranda, AppRoute.konsultasi}.contains(_selectedRoute) &&
        widget.controller.patientFeatureService == null) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text('Layanan fitur pasien belum tersedia pada koneksi ini.'),
        ),
      );
    }
    if (role == UserRole.doctor &&
        _selectedRoute != AppRoute.dokterPortal &&
        widget.controller.doctorFeatureService == null) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text('Layanan dokter belum tersedia pada koneksi ini.'),
        ),
      );
    }
    if (role == UserRole.pharmacist &&
        _selectedRoute != AppRoute.apotekerPortal &&
        widget.controller.pharmacistFeatureService == null) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text('Layanan apoteker belum tersedia pada koneksi ini.'),
        ),
      );
    }
    if (role == UserRole.admin &&
        _selectedRoute != AppRoute.adminPortal &&
        widget.controller.adminFeatureService == null) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text('Layanan administrasi belum tersedia pada koneksi ini.'),
        ),
      );
    }
    final Widget page;
    switch (_selectedRoute) {
      case AppRoute.beranda:
        page = PatientHomeDashboardPage(
          snapshot: widget.snapshot,
          error: _serverUnavailable ? null : _refreshError,
          onRetry: _refreshDashboard,
          onNavigate: _handleHomeNavigation,
        );
      case AppRoute.konsultasi:
        page = ConsultationPage(
          snapshot: widget.snapshot,
          authController: widget.controller,
          attachmentPicker: widget.consultationAttachmentPicker,
          onRefresh: _refreshDashboard,
        );
      case AppRoute.aiAssistant:
        page = AiAssistantPage(
          snapshot: widget.snapshot,
          service: _patientService,
          attachmentPicker: widget.consultationAttachmentPicker,
          onRefresh: _refreshDashboard,
        );
      case AppRoute.apotek:
        page = PharmacyPage(
          snapshot: widget.snapshot,
          cartController: widget.cartController,
          service: _patientService,
          onRefresh: _refreshDashboard,
        );
      case AppRoute.rekamMedis:
        page = MedicalRecordsPage(
          snapshot: widget.snapshot,
          service: _patientService,
          cartController: widget.cartController,
          onOpenPharmacy: () => _selectRoute(AppRoute.apotek),
        );
      case AppRoute.tracker:
        page = HealthTrackerPage(
          snapshot: widget.snapshot,
          service: _patientService,
          onRefresh: _refreshDashboard,
        );
      case AppRoute.faskes:
        page = FacilityBookingPage(
          snapshot: widget.snapshot,
          service: _patientService,
          onRefresh: _refreshDashboard,
        );
      case AppRoute.aktivitas:
        page = PatientActivityPage(
          snapshot: widget.snapshot,
          onNavigate: _selectRoute,
        );
      case AppRoute.notifikasi:
        page = PatientNotificationsPage(
          snapshot: widget.snapshot,
          service: _patientService,
          onRefresh: _refreshDashboard,
          onNavigate: _selectRoute,
        );
      case AppRoute.artikel:
        page = PatientArticlesPage(
          snapshot: widget.snapshot,
          service: _patientService,
          onRefresh: _refreshDashboard,
          selectedArticleId: AppNavigation.routeState.value.selectedArticleId,
        );
      case AppRoute.profil:
        page = PatientProfilePage(
          snapshot: widget.snapshot,
          service: _patientService,
          onRefresh: _refreshDashboard,
          onLogout: _logout,
        );
      case AppRoute.apotekerPortal:
        page = widget.controller.pharmacistFeatureService == null
            ? PharmacistDashboardPage(snapshot: widget.snapshot)
            : PharmacistFeaturePage(
                route: _selectedRoute,
                snapshot: widget.snapshot,
                service: widget.controller.pharmacistFeatureService!,
                accountService: _patientService,
                onRefresh: _refreshDashboard,
                onNavigate: _selectRoute,
                onLogout: _logout,
              );
      case AppRoute.pharmacistPrescriptionQueue:
      case AppRoute.pharmacistPrescriptionVerification:
      case AppRoute.pharmacistOrders:
      case AppRoute.pharmacistCatalog:
      case AppRoute.pharmacistStock:
      case AppRoute.pharmacistTransactions:
      case AppRoute.pharmacistProfile:
      case AppRoute.pharmacistSettings:
        page = PharmacistFeaturePage(
          route: _selectedRoute,
          snapshot: widget.snapshot,
          service: widget.controller.pharmacistFeatureService!,
          accountService: _patientService,
          onRefresh: _refreshDashboard,
          onNavigate: _selectRoute,
          onLogout: _logout,
        );
      case AppRoute.adminPortal:
        page = widget.controller.adminFeatureService == null
            ? AdminDashboardPage(snapshot: widget.snapshot)
            : AdminFeaturePage(
                route: _selectedRoute,
                snapshot: widget.snapshot,
                service: widget.controller.adminFeatureService!,
                csvExporter: const AndroidAdminCsvExporter(),
                accountService: _patientService,
                onRefresh: _refreshDashboard,
                onNavigate: _selectRoute,
                onLogout: _logout,
              );
      case AppRoute.adminUsers:
      case AppRoute.adminDoctors:
      case AppRoute.adminSpecialtiesSchedule:
      case AppRoute.adminConsultations:
      case AppRoute.adminFacilities:
      case AppRoute.adminPharmacy:
      case AppRoute.adminArticles:
      case AppRoute.adminTransactions:
      case AppRoute.adminNotifications:
      case AppRoute.adminAuditLog:
      case AppRoute.adminRolesPermissions:
      case AppRoute.adminProfileSettings:
        page = AdminFeaturePage(
          route: _selectedRoute,
          snapshot: widget.snapshot,
          service: widget.controller.adminFeatureService!,
          csvExporter: const AndroidAdminCsvExporter(),
          accountService: _patientService,
          onRefresh: _refreshDashboard,
          onNavigate: _selectRoute,
          onLogout: _logout,
        );
      case AppRoute.dokterPortal:
        page = RoleDashboardPage(snapshot: widget.snapshot);
      case AppRoute.doctorSchedule:
      case AppRoute.doctorQueue:
      case AppRoute.doctorConsultations:
      case AppRoute.doctorRecords:
      case AppRoute.doctorPrescriptions:
      case AppRoute.doctorReferrals:
      case AppRoute.doctorLabs:
      case AppRoute.doctorHistory:
      case AppRoute.doctorProfile:
      case AppRoute.doctorSettings:
        page = DoctorFeaturePage(
          route: _selectedRoute,
          snapshot: widget.snapshot,
          service: widget.controller.doctorFeatureService!,
          patientService: widget.controller.patientFeatureService!,
          consultationService: widget.controller.consultationService!,
          attachmentPicker: widget.consultationAttachmentPicker,
          onRefresh: _refreshDashboard,
          onLogout: _logout,
          onNavigate: _selectRoute,
        );
    }

    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 1280),
        child: page,
      ),
    );
  }

  PatientFeatureService get _patientService =>
      widget.controller.patientFeatureService!;

  Future<void> _refreshDashboard() async {
    if (_isRefreshing) return;
    setState(() {
      _isRefreshing = true;
      _refreshError = null;
      _serverUnavailable = false;
    });

    try {
      await widget.controller.refreshDashboardSnapshot();
    } catch (error) {
      if (mounted) {
        setState(() {
          _refreshError = error.toString();
          _serverUnavailable =
              widget.connectivityController.status ==
                  ConnectivityStatus.online &&
              _isTransportFailure(error);
        });
      }
    } finally {
      if (mounted) {
        setState(() => _isRefreshing = false);
      }
    }
  }

  bool _isTransportFailure(Object error) =>
      error is SocketException ||
      error is HandshakeException ||
      error is HttpException ||
      error is TimeoutException;

  void _selectRoute(AppRoute route, {HomeDashboardNavigation? navigation}) {
    final role = widget.controller.user?.role;
    if (!widget.controller.isAuthenticated ||
        role == null ||
        !RoleNavigation.canAccess(role, route)) {
      return;
    }
    AppNavigation.selectRoute(
      route,
      selectedDoctorId: navigation?.selectedDoctorId,
      consultationSpecialtyFilter: navigation?.consultationSpecialtyFilter,
      selectedArticleId: navigation?.selectedArticleId,
    );
    if (route == _selectedRoute) return;
    setState(() {
      _selectedRoute = route;
      _refreshError = null;
    });
  }

  void _handleHomeNavigation(HomeDashboardNavigation navigation) {
    _selectRoute(navigation.route, navigation: navigation);
  }

  Future<void> _logout() async {
    AppNavigation.reset(AppRoute.beranda);
    widget.cartController.reset();
    await widget.controller.logout();
  }

  void _navigateBackToHome() {
    final role = widget.controller.user?.role;
    if (role != null) _selectRoute(RoleNavigation.homeRoute(role));
  }

  String _workspaceLabel(UserRole role) => switch (role) {
    UserRole.patient => 'Menu Pasien',
    UserRole.doctor => 'Workspace Dokter',
    UserRole.pharmacist => 'Workspace Apoteker',
    UserRole.admin => 'Workspace Admin',
  };
}

class _SidebarBrand extends StatelessWidget {
  const _SidebarBrand({required this.isRefreshing, required this.onRefresh});

  final bool isRefreshing;
  final Future<void> Function() onRefresh;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 72,
      padding: const EdgeInsets.symmetric(horizontal: 24),
      decoration: const BoxDecoration(
        border: Border(bottom: BorderSide(color: Color(0xCCE2E8F0))),
      ),
      child: Row(
        children: [
          const _AppLogo(size: 36, iconSize: 19),
          const SizedBox(width: 10),
          const Expanded(
            child: Text(
              'MediCare+',
              style: TextStyle(
                color: AppColors.navy,
                fontSize: 18,
                fontWeight: FontWeight.w700,
                letterSpacing: -0.5,
              ),
            ),
          ),
          IconButton(
            tooltip: 'Segarkan Data',
            onPressed: isRefreshing ? null : () => unawaited(onRefresh()),
            icon: isRefreshing
                ? const SizedBox(
                    width: 17,
                    height: 17,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.refresh, size: 19),
          ),
        ],
      ),
    );
  }
}

class _SidebarUserFooter extends StatelessWidget {
  const _SidebarUserFooter({
    required this.user,
    required this.profile,
    required this.onLogout,
  });

  final AuthUser user;
  final DashboardJson profile;
  final VoidCallback onLogout;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 16),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: Color(0xCCE2E8F0))),
      ),
      child: Column(
        children: [
          Row(
            children: [
              _UserAvatar(
                user: user,
                avatarUrl: profile['avatarUrl'] is String
                    ? profile['avatarUrl'] as String
                    : null,
                size: 36,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      user.fullName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: AppColors.navy,
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      _capitalize(user.role.name),
                      style: const TextStyle(
                        color: AppColors.muted,
                        fontSize: 11,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            height: 40,
            child: OutlinedButton.icon(
              key: const ValueKey('shell-logout'),
              onPressed: onLogout,
              icon: const Icon(Icons.logout, size: 16),
              label: const Text('Keluar Sesi'),
              style: OutlinedButton.styleFrom(
                alignment: Alignment.centerLeft,
                foregroundColor: AppColors.muted,
                side: const BorderSide(color: AppColors.border),
                padding: const EdgeInsets.symmetric(horizontal: 12),
                textStyle: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SidebarSectionLabel extends StatelessWidget {
  const _SidebarSectionLabel(this.label);

  final String label;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 12),
    child: Text(
      label,
      style: const TextStyle(
        color: AppColors.muted,
        fontSize: 12,
        fontWeight: FontWeight.w600,
      ),
    ),
  );
}

class _SidebarNavigationButton extends StatelessWidget {
  const _SidebarNavigationButton({
    required this.item,
    required this.selected,
    required this.onTap,
    this.staffPortal = false,
    this.badgeCount = 0,
    this.badgeText,
  });

  final _ShellNavigationItem item;
  final bool selected;
  final VoidCallback onTap;
  final bool staffPortal;
  final int badgeCount;
  final String? badgeText;

  @override
  Widget build(BuildContext context) {
    final activeColor = staffPortal ? AppColors.navy : AppColors.primary;
    final foreground = selected
        ? (staffPortal ? Colors.white : AppColors.primary)
        : AppColors.muted;
    final shownBadge =
        badgeText ?? (badgeCount > 0 ? badgeCount.toString() : null);

    return Padding(
      padding: const EdgeInsets.only(bottom: 2),
      child: Semantics(
        key: ValueKey('shell-nav-${item.route.name}'),
        button: true,
        selected: selected,
        label: item.label,
        child: Material(
          color: selected
              ? (staffPortal ? activeColor : AppColors.ice)
              : Colors.transparent,
          borderRadius: BorderRadius.circular(12),
          child: InkWell(
            onTap: onTap,
            borderRadius: BorderRadius.circular(12),
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 44),
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 10,
                ),
                child: Row(
                  children: [
                    Icon(item.icon, size: 16, color: foreground),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        item.label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: selected ? foreground : AppColors.navy,
                          fontSize: 14,
                          fontWeight: selected
                              ? FontWeight.w600
                              : FontWeight.w500,
                        ),
                      ),
                    ),
                    if (shownBadge != null)
                      Text(
                        key: ValueKey('shell-badge-${item.route.name}'),
                        shownBadge,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          color: AppColors.primary,
                          fontFamily: AppFonts.monospace,
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _MobileShellHeader extends StatelessWidget {
  const _MobileShellHeader({
    required this.menuItems,
    required this.unreadCount,
    required this.isRefreshing,
    required this.onHome,
    required this.onRefresh,
    required this.onSelectRoute,
    required this.onNotifications,
    required this.onLogout,
  });

  final List<AppMenuItem> menuItems;
  final int unreadCount;
  final bool isRefreshing;
  final VoidCallback onHome;
  final Future<void> Function() onRefresh;
  final ValueChanged<AppRoute> onSelectRoute;
  final VoidCallback? onNotifications;
  final VoidCallback onLogout;

  @override
  Widget build(BuildContext context) {
    final secondaryItems = menuItems.where((item) => !item.primary).toList();
    return Container(
      key: const ValueKey('shell-mobile-header'),
      height: 56,
      padding: const EdgeInsets.symmetric(horizontal: 8),
      decoration: const BoxDecoration(
        color: Color(0xE6FFFFFF),
        border: Border(bottom: BorderSide(color: Color(0xCCE2E8F0))),
      ),
      child: Row(
        children: [
          Expanded(
            child: InkWell(
              key: const ValueKey('shell-home-button'),
              onTap: onHome,
              borderRadius: BorderRadius.circular(8),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const _AppLogo(size: 32, iconSize: 16),
                  const SizedBox(width: 8),
                  Flexible(
                    child: Text(
                      'MediCare+',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: AppColors.navy,
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                        letterSpacing: -0.4,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          PopupMenuButton<AppRoute>(
            key: const ValueKey('shell-more-menu'),
            tooltip: 'Menu lainnya',
            onSelected: onSelectRoute,
            itemBuilder: (context) => [
              for (final item in secondaryItems)
                PopupMenuItem<AppRoute>(
                  value: item.route,
                  child: Row(
                    children: [
                      Icon(item.icon, size: 18),
                      const SizedBox(width: 12),
                      Flexible(child: Text(item.label)),
                    ],
                  ),
                ),
            ],
            child: const SizedBox(
              width: 40,
              height: 40,
              child: Icon(Icons.apps_outlined, color: AppColors.navy),
            ),
          ),
          _CompactIconButton(
            tooltip: 'Segarkan Data',
            icon: isRefreshing ? Icons.sync : Icons.refresh,
            spinning: isRefreshing,
            onPressed: isRefreshing ? null : () => unawaited(onRefresh()),
          ),
          if (onNotifications != null)
            _NotificationButton(
              unreadCount: unreadCount,
              onPressed: onNotifications!,
            ),
          _CompactIconButton(
            tooltip: 'Keluar',
            icon: Icons.logout,
            onPressed: onLogout,
          ),
        ],
      ),
    );
  }
}

class _NotificationButton extends StatelessWidget {
  const _NotificationButton({
    required this.unreadCount,
    required this.onPressed,
  });

  final int unreadCount;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final label = unreadCount > 9 ? '9+' : unreadCount.toString();
    return IconButton(
      key: const ValueKey('shell-notifications'),
      tooltip: 'Notifikasi',
      onPressed: onPressed,
      icon: SizedBox(
        width: 24,
        height: 24,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            const Align(
              alignment: Alignment.center,
              child: Icon(
                Icons.notifications_none_outlined,
                size: 21,
                color: AppColors.navy,
              ),
            ),
            if (unreadCount > 0)
              Positioned(
                top: -3,
                right: -5,
                child: Container(
                  width: 16,
                  height: 16,
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(
                    color: AppColors.primary,
                    shape: BoxShape.circle,
                  ),
                  child: Text(
                    label,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 8,
                      fontWeight: FontWeight.w700,
                      height: 1,
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _CompactIconButton extends StatelessWidget {
  const _CompactIconButton({
    required this.tooltip,
    required this.icon,
    required this.onPressed,
    this.spinning = false,
  });

  final String tooltip;
  final IconData icon;
  final VoidCallback? onPressed;
  final bool spinning;

  @override
  Widget build(BuildContext context) => IconButton(
    tooltip: tooltip,
    onPressed: onPressed,
    visualDensity: VisualDensity.compact,
    constraints: const BoxConstraints.tightFor(width: 38, height: 40),
    padding: EdgeInsets.zero,
    icon: spinning
        ? const SizedBox(
            width: 17,
            height: 17,
            child: CircularProgressIndicator(strokeWidth: 2),
          )
        : Icon(icon, size: 19, color: AppColors.navy),
  );
}

class _OfflineBanner extends StatelessWidget {
  const _OfflineBanner();

  @override
  Widget build(BuildContext context) => Container(
    key: const ValueKey('shell-offline-indicator'),
    width: double.infinity,
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9),
    decoration: const BoxDecoration(
      color: Color(0xFFFFF7E6),
      border: Border(bottom: BorderSide(color: Color(0xFFFDE68A))),
    ),
    child: const Row(
      children: [
        Icon(Icons.wifi_off, size: 16, color: Color(0xFF9A6700)),
        SizedBox(width: 8),
        Expanded(
          child: Text(
            'Koneksi internet terputus (Offline State). Menampilkan data tersimpan; beberapa aksi membutuhkan koneksi.',
            style: TextStyle(
              color: Color(0xFF7A5200),
              fontSize: 12,
              fontWeight: FontWeight.w500,
            ),
          ),
        ),
      ],
    ),
  );
}

class _ServerUnavailableBanner extends StatelessWidget {
  const _ServerUnavailableBanner({required this.onRetry});

  final Future<void> Function() onRetry;

  @override
  Widget build(BuildContext context) => Container(
    key: const ValueKey('shell-server-unavailable'),
    width: double.infinity,
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9),
    color: const Color(0xFFFFF1F2),
    child: Row(
      children: [
        const Icon(Icons.cloud_off_outlined, size: 16, color: AppColors.error),
        const SizedBox(width: 8),
        const Expanded(
          child: Text(
            'Server tidak dapat dijangkau. Periksa kembali koneksi ke server.',
            style: TextStyle(
              color: AppColors.error,
              fontSize: 12,
              fontWeight: FontWeight.w500,
            ),
          ),
        ),
        TextButton(
          onPressed: () => unawaited(onRetry()),
          child: const Text('Coba Lagi'),
        ),
      ],
    ),
  );
}

class _ConnectivityStatusErrorBanner extends StatelessWidget {
  const _ConnectivityStatusErrorBanner({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) => Container(
    key: const ValueKey('shell-connectivity-status-error'),
    width: double.infinity,
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9),
    color: const Color(0xFFFFF7E6),
    child: Text(
      'Status koneksi perangkat tidak dapat dibaca: $message',
      style: const TextStyle(
        color: Color(0xFF7A5200),
        fontSize: 12,
        fontWeight: FontWeight.w500,
      ),
    ),
  );
}

class _RefreshErrorBanner extends StatelessWidget {
  const _RefreshErrorBanner({required this.message, required this.onRetry});

  final String message;
  final Future<void> Function() onRetry;

  @override
  Widget build(BuildContext context) => Container(
    key: const ValueKey('shell-refresh-error'),
    width: double.infinity,
    margin: const EdgeInsets.all(12),
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
    decoration: BoxDecoration(
      color: AppColors.error.withValues(alpha: 0.08),
      borderRadius: BorderRadius.circular(10),
    ),
    child: Row(
      children: [
        const Icon(Icons.error_outline, color: AppColors.error, size: 18),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            message,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(color: AppColors.error, fontSize: 12),
          ),
        ),
        TextButton(
          onPressed: () => unawaited(onRetry()),
          child: const Text('Coba Lagi'),
        ),
      ],
    ),
  );
}

class _ProtectedSessionRequiredPage extends StatelessWidget {
  const _ProtectedSessionRequiredPage();

  @override
  Widget build(BuildContext context) => const Scaffold(
    body: Center(
      child: Padding(
        padding: EdgeInsets.all(24),
        child: Text(
          'Sesi autentikasi diperlukan untuk membuka area ini.',
          textAlign: TextAlign.center,
        ),
      ),
    ),
  );
}

class _ProtectedRouteDeniedPage extends StatelessWidget {
  const _ProtectedRouteDeniedPage({required this.onBack});

  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.lock_outline, size: 36, color: AppColors.muted),
          const SizedBox(height: 12),
          const Text(
            'Akses menu ini tidak tersedia untuk peran akun Anda.',
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 12),
          TextButton.icon(
            onPressed: onBack,
            icon: const Icon(Icons.arrow_back),
            label: const Text('Kembali ke dashboard'),
          ),
        ],
      ),
    ),
  );
}

class _AppLogo extends StatelessWidget {
  const _AppLogo({required this.size, required this.iconSize});

  final double size;
  final double iconSize;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(
      color: AppColors.primary,
      borderRadius: BorderRadius.circular(size * 0.32),
    ),
    child: Icon(
      Icons.monitor_heart_outlined,
      size: iconSize,
      color: Colors.white,
    ),
  );
}

class _UserAvatar extends StatelessWidget {
  const _UserAvatar({
    required this.user,
    required this.avatarUrl,
    required this.size,
  });

  final AuthUser user;
  final String? avatarUrl;
  final double size;

  @override
  Widget build(BuildContext context) {
    final image = avatarUrl;
    if (image != null && image.isNotEmpty) {
      return ClipOval(
        child: Image.network(
          image,
          width: size,
          height: size,
          fit: BoxFit.cover,
          errorBuilder: (context, error, stackTrace) => _initialsAvatar(),
        ),
      );
    }
    return _initialsAvatar();
  }

  Widget _initialsAvatar() => Container(
    width: size,
    height: size,
    alignment: Alignment.center,
    decoration: const BoxDecoration(
      color: Color(0xFFEAF7F8),
      shape: BoxShape.circle,
    ),
    child: Text(
      _initials(user.fullName),
      style: TextStyle(
        color: AppColors.navy,
        fontSize: size * 0.34,
        fontWeight: FontWeight.w700,
      ),
    ),
  );
}

class _ShellNavigationItem {
  const _ShellNavigationItem(this.route, this.label, this.icon);

  final AppRoute route;
  final String label;
  final IconData icon;
}

String _capitalize(String value) =>
    value.isEmpty ? value : '${value[0].toUpperCase()}${value.substring(1)}';

String _initials(String value) {
  final parts = value.trim().split(RegExp(r'\s+'));
  if (parts.isEmpty || parts.first.isEmpty) return 'M';
  return parts.take(2).map((part) => part[0].toUpperCase()).join();
}
