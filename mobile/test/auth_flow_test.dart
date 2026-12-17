import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/app.dart';
import 'package:mobile/core/navigation/app_navigation.dart';
import 'package:mobile/core/navigation/app_route.dart';
import 'package:mobile/core/navigation/role_navigation.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/widgets/medicare_app_shell.dart';
import 'package:mobile/core/widgets/medicare_components.dart';
import 'package:mobile/data/models/auth_models.dart';
import 'package:mobile/data/models/dashboard_snapshot.dart';
import 'package:mobile/data/repositories/auth_repository.dart';
import 'package:mobile/data/services/api_client.dart';
import 'package:mobile/data/services/connectivity_monitor.dart';
import 'package:mobile/data/services/profile_image_picker.dart';
import 'package:mobile/data/state/cart_controller.dart';
import 'package:mobile/features/auth/auth_controller.dart';

void main() {
  test('bootstrap selects the original initial route for every role', () async {
    final routes = {
      UserRole.patient: AppRoute.beranda,
      UserRole.doctor: AppRoute.dokterPortal,
      UserRole.pharmacist: AppRoute.apotekerPortal,
      UserRole.admin: AppRoute.adminPortal,
    };

    for (final entry in routes.entries) {
      final controller = AuthController(_FakeAuthRepository());
      await controller.completeAuthentication('${entry.key.name}-token');
      expect(controller.initialRoute, entry.value);
      expect(controller.isAuthenticated, isTrue);
      expect(controller.user?.role, entry.key);
      controller.dispose();
    }
  });

  testWidgets('onboarding advances through all slides and skips to login', (
    tester,
  ) async {
    final repository = _FakeAuthRepository();
    await _openOnboarding(tester, repository);

    expect(find.text('Konsultasi Dokter Online 24/7'), findsOneWidget);
    for (final title in [
      'AI Health Assistant & Rekam Medis',
      'Apotek Resmi & Antrean Rumah Sakit',
    ]) {
      await tester.tap(find.text('Berikutnya'));
      await tester.pumpAndSettle();
      expect(find.text(title), findsOneWidget);
    }

    await tester.tap(find.text('Lewati'));
    await tester.pumpAndSettle();
    expect(find.text('Masuk ke MediCare+'), findsOneWidget);
  });

  testWidgets(
    'patient login bootstraps the role and logout clears the session',
    (tester) async {
      final repository = _FakeAuthRepository();
      final cartController = CartController()
        ..addToCart(const {
          'id': 'cart-medicine',
          'name': 'Test medicine',
          'stock': 3,
        }, 2);
      addTearDown(cartController.dispose);
      await _openLogin(tester, repository, cartController: cartController);

      await tester.enterText(
        find.byKey(const ValueKey('login-email')),
        'ayu@example.test',
      );
      await tester.enterText(
        find.byKey(const ValueKey('login-password')),
        'pass123',
      );
      await tester.tap(find.text('Masuk dengan Email'));
      await tester.pumpAndSettle();

      expect(repository.lastLoginEmail, 'ayu@example.test');
      expect(repository.lastLoginPassword, 'pass123');
      expect(repository.authToken, 'patient-token');
      expect(repository.bootstrapCalls, 1);
      expect(find.text('Layanan Kesehatan Utama'), findsOneWidget);
      expect(find.text('Ayu Sehat'), findsOneWidget);
      expect(
        find.text(
          'Halaman fitur dashboard ini belum tersedia di aplikasi Flutter.',
        ),
        findsNothing,
      );
      expect(find.byTooltip('Keluar'), findsOneWidget);
      await tester.scrollUntilVisible(
        find.byKey(const ValueKey('home-service-ai-assistant')),
        240,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.byKey(const ValueKey('home-service-ai-assistant')));
      await tester.pumpAndSettle();
      expect(AppNavigation.routeState.value.route, AppRoute.aiAssistant);
      expect(
        find.textContaining('Layanan fitur pasien belum tersedia'),
        findsOneWidget,
      );
      expect(
        find.byKey(const ValueKey('home-service-ai-assistant')),
        findsNothing,
      );

      await tester.tap(find.byKey(const ValueKey('shell-home-button')));
      await tester.pumpAndSettle();
      expect(
        find.byKey(const ValueKey('home-service-ai-assistant')),
        findsOneWidget,
      );
      await tester.pump(const Duration(milliseconds: 4200));
      await tester.tap(find.byTooltip('Keluar'));
      await tester.pumpAndSettle();
      expect(repository.logoutCalls, 1);
      expect(repository.authToken, isNull);
      expect(cartController.itemCount, 0);
      await tester.pump(const Duration(milliseconds: 1300));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Lewati'));
      await tester.pumpAndSettle();
      expect(find.text('Masuk ke MediCare+'), findsOneWidget);
    },
  );

  testWidgets('shows only the authenticated role navigation', (tester) async {
    const roleTitles = {
      UserRole.patient: 'Layanan Kesehatan Utama',
      UserRole.doctor: 'Dashboard Dokter',
      UserRole.pharmacist: 'Dashboard Apoteker',
      UserRole.admin: 'Dashboard Admin',
    };
    const bottomRoutes = {
      UserRole.patient: [
        AppRoute.beranda,
        AppRoute.konsultasi,
        AppRoute.aktivitas,
        AppRoute.rekamMedis,
        AppRoute.profil,
      ],
      UserRole.doctor: [
        AppRoute.doctorSchedule,
        AppRoute.doctorQueue,
        AppRoute.doctorConsultations,
        AppRoute.doctorHistory,
        AppRoute.doctorProfile,
      ],
      UserRole.pharmacist: [
        AppRoute.pharmacistPrescriptionQueue,
        AppRoute.pharmacistOrders,
        AppRoute.pharmacistCatalog,
        AppRoute.pharmacistProfile,
      ],
      UserRole.admin: [
        AppRoute.adminPortal,
        AppRoute.adminUsers,
        AppRoute.adminDoctors,
        AppRoute.adminFacilities,
        AppRoute.adminAuditLog,
      ],
    };

    for (final entry in roleTitles.entries) {
      final repository = _FakeAuthRepository()..bootstrapRole = entry.key;
      await _openLogin(tester, repository);

      await tester.enterText(
        find.byKey(const ValueKey('login-email')),
        'ayu@example.test',
      );
      await tester.enterText(
        find.byKey(const ValueKey('login-password')),
        'password',
      );
      await tester.tap(find.text('Masuk dengan Email'));
      await tester.pumpAndSettle();

      expect(repository.bootstrapCalls, 1);
      expect(find.text(entry.value), findsWidgets);
      if (entry.key == UserRole.patient) {
        expect(find.text('Ayu Sehat'), findsOneWidget);
      } else {
        expect(find.text('Halo, Ayu Sehat'), findsOneWidget);
      }
      expect(find.byType(MediCareBottomNavigationBar), findsOneWidget);
      for (final route in bottomRoutes[entry.key]!) {
        expect(find.byKey(ValueKey('shell-nav-${route.name}')), findsOneWidget);
      }
      for (final role in UserRole.values.where((role) => role != entry.key)) {
        for (final item in RoleNavigation.primaryItems(role)) {
          expect(
            find.byKey(ValueKey('shell-nav-${item.route.name}')),
            findsNothing,
          );
        }
      }
      switch (entry.key) {
        case UserRole.patient:
          expect(find.text('Dokter Contoh'), findsOneWidget);
          break;
        case UserRole.doctor:
          expect(find.text('Pasien Contoh'), findsOneWidget);
          break;
        case UserRole.pharmacist:
          expect(find.text('Obat Contoh'), findsOneWidget);
          expect(
            find.text('Belum ada resep pada data layanan.'),
            findsOneWidget,
          );
          break;
        case UserRole.admin:
          expect(find.text('Klinik Contoh'), findsOneWidget);
          expect(
            find.textContaining('belum menyediakan metrik kesehatan server'),
            findsOneWidget,
          );
          break;
      }
      expect(find.byTooltip('Keluar'), findsOneWidget);

      await tester.pumpWidget(const SizedBox.shrink());
    }
  });

  testWidgets('staff stays inside its workspace and system back returns home', (
    tester,
  ) async {
    final repository = _FakeAuthRepository()..bootstrapRole = UserRole.doctor;
    await _openLogin(tester, repository);
    await tester.enterText(
      find.byKey(const ValueKey('login-email')),
      'ayu@example.test',
    );
    await tester.enterText(
      find.byKey(const ValueKey('login-password')),
      'password',
    );
    await tester.tap(find.text('Masuk dengan Email'));
    await tester.pumpAndSettle();

    expect(find.text('Dashboard Dokter'), findsWidgets);
    expect(find.text('Mode Pasien'), findsNothing);
    expect(find.byKey(const ValueKey('shell-nav-beranda')), findsNothing);
    await tester.tap(find.byKey(const ValueKey('shell-more-menu')));
    await tester.pumpAndSettle();
    expect(find.text('Profil Profesional'), findsOneWidget);
    expect(find.text('Manajemen Pengguna'), findsNothing);
    await tester.tap(find.text('Pengaturan'));
    await tester.pumpAndSettle();
    expect(
      find.textContaining('Layanan dokter belum tersedia'),
      findsOneWidget,
    );
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('Dashboard Dokter'), findsWidgets);
  });

  testWidgets('every mapped destination is rendered or marked unavailable', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1280, 1100);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    for (final role in UserRole.values) {
      final repository = _FakeAuthRepository()..bootstrapRole = role;
      final controller = AuthController(repository);
      await controller.completeAuthentication('${role.name}-token');
      final cartController = CartController();
      final connectivityMonitor = _FakeConnectivityMonitor(
        ConnectivityStatus.online,
      );
      final connectivityController = ConnectivityStatusController(
        connectivityMonitor,
      );
      await connectivityController.start();
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: MediCareAuthenticatedShell(
            controller: controller,
            snapshot: controller.dashboardSnapshot!,
            cartController: cartController,
            connectivityController: connectivityController,
          ),
        ),
      );
      await tester.pumpAndSettle();

      for (final item in RoleNavigation.items(role)) {
        final menuItem = find.byKey(ValueKey('shell-nav-${item.route.name}'));
        await tester.ensureVisible(menuItem);
        await tester.tap(menuItem);
        await tester.pumpAndSettle();

        if (item.route == AppRoute.beranda) {
          expect(find.byKey(const ValueKey('home-user-name')), findsOneWidget);
        } else if (item.route == AppRoute.konsultasi) {
          expect(find.text('Cari Dokter'), findsOneWidget);
        } else if (item.route == AppRoute.dokterPortal) {
          expect(find.text('Dashboard Dokter'), findsWidgets);
        } else if (item.route == AppRoute.apotekerPortal) {
          expect(find.text('Dashboard Apoteker'), findsWidgets);
        } else if (item.route == AppRoute.adminPortal) {
          expect(find.text('Dashboard Admin'), findsWidgets);
        } else if (role == UserRole.admin &&
            item.route != AppRoute.adminPortal) {
          expect(
            find.text('Layanan administrasi belum tersedia pada koneksi ini.'),
            findsOneWidget,
          );
          await tester.binding.handlePopRoute();
          await tester.pumpAndSettle();
        } else if (role == UserRole.doctor &&
            item.route != AppRoute.dokterPortal) {
          expect(
            find.textContaining('Layanan dokter belum tersedia'),
            findsOneWidget,
          );
          await tester.binding.handlePopRoute();
          await tester.pumpAndSettle();
        } else if (role == UserRole.pharmacist &&
            item.route != AppRoute.apotekerPortal) {
          expect(
            find.textContaining('Layanan apoteker belum tersedia'),
            findsOneWidget,
          );
          await tester.binding.handlePopRoute();
          await tester.pumpAndSettle();
        } else if (item.route == AppRoute.aiAssistant ||
            item.route == AppRoute.apotek ||
            item.route == AppRoute.aktivitas ||
            item.route == AppRoute.rekamMedis ||
            item.route == AppRoute.profil ||
            item.route == AppRoute.tracker ||
            item.route == AppRoute.faskes ||
            item.route == AppRoute.artikel ||
            item.route == AppRoute.notifikasi) {
          expect(
            find.textContaining('Layanan fitur pasien belum tersedia'),
            findsOneWidget,
          );
          await tester.binding.handlePopRoute();
          await tester.pumpAndSettle();
        } else {
          expect(
            find.byKey(ValueKey('route-page-${item.route.name}')),
            findsOneWidget,
          );
          expect(
            find.textContaining('belum tersedia di aplikasi Flutter'),
            findsOneWidget,
          );
          await tester.binding.handlePopRoute();
          await tester.pumpAndSettle();
        }
        expect(tester.takeException(), isNull);
      }

      await tester.pumpWidget(const SizedBox.shrink());
      connectivityController.dispose();
      await connectivityMonitor.dispose();
      cartController.dispose();
      controller.dispose();
    }
  });

  testWidgets(
    'expired backend session clears auth and removes protected shell',
    (tester) async {
      final repository = _FakeAuthRepository();
      await _openLogin(tester, repository);
      await tester.enterText(
        find.byKey(const ValueKey('login-email')),
        'ayu@example.test',
      );
      await tester.enterText(
        find.byKey(const ValueKey('login-password')),
        'password',
      );
      await tester.tap(find.text('Masuk dengan Email'));
      await tester.pumpAndSettle();

      repository.bootstrapError = const ApiException(
        'Sesi kedaluwarsa.',
        401,
        {},
      );
      await tester.tap(find.byTooltip('Segarkan Data'));
      await tester.pumpAndSettle();

      expect(repository.authToken, isNull);
      await tester.pump(const Duration(milliseconds: 1300));
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('shell-mobile-header')), findsNothing);
      expect(find.byKey(const ValueKey('home-user-name')), findsNothing);
    },
  );

  testWidgets('shell preserves context while routing from home search', (
    tester,
  ) async {
    final repository = _FakeAuthRepository();
    await _openLogin(tester, repository);
    await tester.enterText(
      find.byKey(const ValueKey('login-email')),
      'ayu@example.test',
    );
    await tester.enterText(
      find.byKey(const ValueKey('login-password')),
      'password',
    );
    await tester.tap(find.text('Masuk dengan Email'));
    await tester.pumpAndSettle();

    await tester.enterText(
      find.byKey(const ValueKey('home-search')),
      'Dokter Contoh',
    );
    await tester.pumpAndSettle();
    final doctorResult = find.byKey(
      const ValueKey('home-search-doctor-doctor-1'),
    );
    await tester.ensureVisible(doctorResult);
    await tester.tap(doctorResult);
    await tester.pumpAndSettle();

    expect(AppNavigation.routeState.value.route, AppRoute.konsultasi);
    expect(AppNavigation.routeState.value.selectedDoctorId, 'doctor-1');
    expect(AppNavigation.routeState.value.consultationSpecialtyFilter, 'Umum');
  });

  testWidgets('desktop sidebar follows role access and shows live badges', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1280, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    for (final role in UserRole.values) {
      final repository = _FakeAuthRepository()
        ..bootstrapRole = role
        ..bootstrapNotificationCount = 12;
      final controller = AuthController(repository);
      await controller.completeAuthentication('${role.name}-token');
      final cartController = CartController()
        ..addToCart(controller.dashboardSnapshot!.medicines.first, 2);
      final connectivityMonitor = _FakeConnectivityMonitor(
        ConnectivityStatus.online,
      );
      final connectivityController = ConnectivityStatusController(
        connectivityMonitor,
      );
      await connectivityController.start();
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: MediCareAuthenticatedShell(
            controller: controller,
            snapshot: controller.dashboardSnapshot!,
            cartController: cartController,
            connectivityController: connectivityController,
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byKey(const ValueKey('shell-sidebar')), findsOneWidget);
      expect(find.byType(MediCareBottomNavigationBar), findsNothing);
      expect(
        find.text(switch (role) {
          UserRole.patient => 'Menu Pasien',
          UserRole.doctor => 'Workspace Dokter',
          UserRole.pharmacist => 'Workspace Apoteker',
          UserRole.admin => 'Workspace Admin',
        }),
        findsOneWidget,
      );
      for (final otherRole in UserRole.values.where((value) => value != role)) {
        for (final item in RoleNavigation.items(otherRole)) {
          expect(
            find.byKey(ValueKey('shell-nav-${item.route.name}')),
            findsNothing,
          );
        }
      }
      for (final item in RoleNavigation.items(role)) {
        expect(
          find.byKey(ValueKey('shell-nav-${item.route.name}')),
          findsOneWidget,
        );
      }

      if (role == UserRole.patient) {
        expect(
          tester
              .widget<Text>(
                find.byKey(const ValueKey('shell-badge-notifikasi')),
              )
              .data,
          '12',
        );
        expect(
          tester
              .widget<Text>(find.byKey(const ValueKey('shell-badge-apotek')))
              .data,
          '2',
        );
        cartController.updateCartQty('medicine-1', 4);
        await tester.pump();
        expect(
          tester
              .widget<Text>(find.byKey(const ValueKey('shell-badge-apotek')))
              .data,
          '4',
        );
        await tester.tap(find.byKey(const ValueKey('shell-nav-konsultasi')));
        await tester.pumpAndSettle();
        expect(
          tester
              .widget<Semantics>(
                find.byKey(const ValueKey('shell-nav-konsultasi')),
              )
              .properties
              .selected,
          isTrue,
        );
      }
      if (role == UserRole.admin) {
        expect(
          tester
              .widget<Text>(
                find.byKey(const ValueKey('shell-badge-adminNotifications')),
              )
              .data,
          '12',
        );
        expect(
          find.byKey(const ValueKey('shell-nav-apotekerPortal')),
          findsNothing,
        );
      }

      await tester.pumpWidget(const SizedBox.shrink());
      connectivityController.dispose();
      await connectivityMonitor.dispose();
      cartController.dispose();
      controller.dispose();
    }
  });

  testWidgets('shell changes navigation at the desktop breakpoint', (
    tester,
  ) async {
    final repository = _FakeAuthRepository()..bootstrapNotificationCount = 12;
    final controller = AuthController(repository);
    await controller.completeAuthentication('doctor-token');
    final cartController = CartController();
    final connectivityMonitor = _FakeConnectivityMonitor(
      ConnectivityStatus.online,
    );
    final connectivityController = ConnectivityStatusController(
      connectivityMonitor,
    );
    await connectivityController.start();

    tester.view.physicalSize = const Size(800, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: MediCareAuthenticatedShell(
          controller: controller,
          snapshot: controller.dashboardSnapshot!,
          cartController: cartController,
          connectivityController: connectivityController,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('shell-mobile-header')), findsOneWidget);
    expect(find.byType(MediCareBottomNavigationBar), findsOneWidget);
    expect(find.text('9+'), findsNothing);
    expect(tester.takeException(), isNull);

    tester.view.physicalSize = const Size(320, 800);
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('shell-more-menu')), findsOneWidget);
    expect(tester.takeException(), isNull);

    tester.view.physicalSize = const Size(768, 1000);
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('shell-mobile-header')), findsOneWidget);
    expect(find.byType(MediCareBottomNavigationBar), findsOneWidget);
    expect(tester.takeException(), isNull);

    tester.view.physicalSize = const Size(1024, 1000);
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('shell-sidebar')), findsOneWidget);
    expect(
      tester
          .widget<SizedBox>(find.byKey(const ValueKey('shell-sidebar')))
          .width,
      256,
    );
    expect(find.byType(MediCareBottomNavigationBar), findsNothing);
    expect(tester.takeException(), isNull);

    tester.view.physicalSize = const Size(1280, 1000);
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('shell-sidebar')), findsOneWidget);
    expect(find.byKey(const ValueKey('shell-mobile-header')), findsNothing);
    expect(find.byType(MediCareBottomNavigationBar), findsNothing);
    expect(
      tester
          .widget<SizedBox>(find.byKey(const ValueKey('shell-sidebar')))
          .width,
      288,
    );
    expect(tester.takeException(), isNull);

    await tester.pumpWidget(const SizedBox.shrink());
    connectivityController.dispose();
    await connectivityMonitor.dispose();
    cartController.dispose();
    controller.dispose();
  });

  testWidgets('dashboard refresh shows retry error and recovers', (
    tester,
  ) async {
    final repository = _FakeAuthRepository();
    await _openLogin(tester, repository);

    await tester.enterText(
      find.byKey(const ValueKey('login-email')),
      'ayu@example.test',
    );
    await tester.enterText(
      find.byKey(const ValueKey('login-password')),
      'password',
    );
    await tester.tap(find.text('Masuk dengan Email'));
    await tester.pumpAndSettle();

    repository.bootstrapShouldFail = true;
    await tester.tap(find.byTooltip('Segarkan Data'));
    await tester.pumpAndSettle();
    expect(repository.bootstrapCalls, 2);
    expect(find.textContaining('Bootstrap tidak tersedia.'), findsOneWidget);

    repository.bootstrapShouldFail = false;
    await tester.tap(find.text('Muat Ulang'));
    await tester.pumpAndSettle();
    expect(repository.bootstrapCalls, 3);
    expect(find.byKey(const ValueKey('home-user-name')), findsOneWidget);
  });

  testWidgets(
    'connection state distinguishes offline, server, and API failures',
    (tester) async {
      tester.view.physicalSize = const Size(800, 1000);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final repository = _FakeAuthRepository()..bootstrapRole = UserRole.doctor;
      final controller = AuthController(repository);
      await controller.completeAuthentication('doctor-token');
      final cartController = CartController();
      final connectivityMonitor = _FakeConnectivityMonitor(
        ConnectivityStatus.online,
      );
      final connectivityController = ConnectivityStatusController(
        connectivityMonitor,
      );
      await connectivityController.start();
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: MediCareAuthenticatedShell(
            controller: controller,
            snapshot: controller.dashboardSnapshot!,
            cartController: cartController,
            connectivityController: connectivityController,
          ),
        ),
      );
      await tester.pumpAndSettle();

      connectivityMonitor.emit(ConnectivityStatus.offline);
      await tester.pumpAndSettle();
      expect(
        find.byKey(const ValueKey('shell-offline-indicator')),
        findsOneWidget,
      );
      expect(
        find.byKey(const ValueKey('shell-server-unavailable')),
        findsNothing,
      );

      connectivityMonitor.emit(ConnectivityStatus.online);
      await tester.pumpAndSettle();
      expect(
        find.byKey(const ValueKey('shell-offline-indicator')),
        findsNothing,
      );

      repository.bootstrapError = const SocketException(
        'Server connection refused.',
      );
      await tester.tap(find.byTooltip('Segarkan Data'));
      await tester.pumpAndSettle();
      expect(
        find.byKey(const ValueKey('shell-server-unavailable')),
        findsOneWidget,
      );
      expect(
        find.byKey(const ValueKey('shell-offline-indicator')),
        findsNothing,
      );

      repository.bootstrapError = const ApiException(
        'Permintaan tidak valid.',
        422,
        {},
      );
      await tester.tap(find.text('Coba Lagi'));
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('shell-refresh-error')), findsOneWidget);
      expect(
        find.byKey(const ValueKey('shell-server-unavailable')),
        findsNothing,
      );

      repository.bootstrapError = null;
      await tester.tap(find.text('Coba Lagi'));
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('shell-refresh-error')), findsNothing);

      repository.bootstrapError = const ApiException(
        'Sesi tidak valid.',
        401,
        {},
      );
      await tester.tap(find.byTooltip('Segarkan Data'));
      await tester.pumpAndSettle();
      expect(controller.isAuthenticated, isFalse);
      expect(repository.authToken, isNull);
      expect(
        find.text('Sesi autentikasi diperlukan untuk membuka area ini.'),
        findsOneWidget,
      );

      await tester.pumpWidget(const SizedBox.shrink());
      connectivityController.dispose();
      await connectivityMonitor.dispose();
      cartController.dispose();
      controller.dispose();
    },
  );

  testWidgets(
    'keeps the login screen and shows an error when bootstrap fails',
    (tester) async {
      final repository = _FakeAuthRepository()..bootstrapShouldFail = true;
      await _openLogin(tester, repository);

      await tester.enterText(
        find.byKey(const ValueKey('login-email')),
        'ayu@example.test',
      );
      await tester.enterText(
        find.byKey(const ValueKey('login-password')),
        'password',
      );
      await tester.tap(find.text('Masuk dengan Email'));
      await tester.pumpAndSettle();

      expect(repository.authToken, isNull);
      expect(find.text('Masuk ke MediCare+'), findsOneWidget);
      expect(find.textContaining('Bootstrap tidak tersedia.'), findsOneWidget);
    },
  );

  testWidgets('registration picks an avatar and verifies the development OTP', (
    tester,
  ) async {
    final repository = _FakeAuthRepository();
    final picker = _FakeProfileImagePicker();
    await _openOnboarding(tester, repository, imagePicker: picker);

    await tester.tap(find.text('Lewati'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Daftar Akun'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Foto Profil'));
    await tester.pumpAndSettle();
    expect(find.text('Foto Siap'), findsOneWidget);

    await tester.enterText(
      find.byKey(const ValueKey('register-name')),
      'Ayu Sehat',
    );
    await tester.enterText(
      find.byKey(const ValueKey('register-phone')),
      '08123456789',
    );
    await tester.enterText(
      find.byKey(const ValueKey('register-email')),
      'ayu@example.test',
    );
    await tester.enterText(
      find.byKey(const ValueKey('register-password')),
      'pass123',
    );
    await tester.enterText(
      find.byKey(const ValueKey('register-address')),
      'Jakarta',
    );
    await tester.ensureVisible(find.text('Daftar & Kirim Kode OTP'));
    await tester.tap(find.text('Daftar & Kirim Kode OTP'));
    await tester.pumpAndSettle();

    expect(find.text('Password minimal 8 karakter.'), findsOneWidget);
    expect(repository.registerPayload, isNull);

    await tester.enterText(
      find.byKey(const ValueKey('register-password')),
      'password',
    );
    await tester.tap(find.text('Daftar & Kirim Kode OTP'));
    await tester.pumpAndSettle();

    expect(repository.registerPayload, isNotNull);
    expect(
      repository.registerPayload!['avatarUrl'],
      startsWith('data:image/png;base64,'),
    );
    expect(find.text('Verifikasi Kode OTP'), findsOneWidget);
    expect(find.textContaining('Kode OTP:'), findsOneWidget);

    await tester.enterText(find.byKey(const ValueKey('otp-code')), '123456');
    await tester.pump();
    await tester.tap(find.text('Verifikasi OTP'));
    await tester.pumpAndSettle();

    expect(repository.lastVerifiedPurpose, 'register');
    expect(repository.bootstrapCalls, 1);
    expect(find.byTooltip('Keluar'), findsOneWidget);
  });

  testWidgets('an unverified patient login continues through OTP', (
    tester,
  ) async {
    final repository = _FakeAuthRepository()..loginRequiresOtp = true;
    await _openLogin(tester, repository);

    await tester.enterText(
      find.byKey(const ValueKey('login-email')),
      'ayu@example.test',
    );
    await tester.enterText(
      find.byKey(const ValueKey('login-password')),
      'password',
    );
    await tester.tap(find.text('Masuk dengan Email'));
    await tester.pumpAndSettle();
    expect(find.text('Verifikasi Kode OTP'), findsOneWidget);
    expect(find.text('Kode OTP: 123456'), findsOneWidget);

    await tester.enterText(find.byKey(const ValueKey('otp-code')), '123456');
    await tester.pump();
    await tester.tap(find.text('Verifikasi OTP'));
    await tester.pumpAndSettle();
    expect(repository.lastVerifiedPurpose, 'register');
    expect(find.byTooltip('Keluar'), findsOneWidget);
  });

  testWidgets('forgot password verifies OTP then resets the password', (
    tester,
  ) async {
    final repository = _FakeAuthRepository();
    await _openLogin(tester, repository);
    await tester.tap(find.text('Lupa Password?'));
    await tester.pumpAndSettle();

    await tester.enterText(
      find.byKey(const ValueKey('forgot-email')),
      'ayu@example.test',
    );
    await tester.tap(find.text('Kirim Kode Pemulihan'));
    await tester.pumpAndSettle();
    expect(find.text('Verifikasi Kode OTP'), findsOneWidget);

    await tester.pump(const Duration(seconds: 30));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Kirim Ulang OTP'));
    await tester.pumpAndSettle();
    expect(repository.resendCalls, 1);
    expect(find.text('Kode OTP: 654321'), findsOneWidget);

    await tester.enterText(find.byKey(const ValueKey('otp-code')), '123456');
    await tester.pump();
    await tester.tap(find.text('Verifikasi OTP'));
    await tester.pumpAndSettle();
    expect(find.text('Buat Kata Sandi Baru'), findsOneWidget);

    await tester.enterText(
      find.byKey(const ValueKey('reset-password')),
      'newpass',
    );
    await tester.tap(find.text('Simpan Kata Sandi Baru'));
    await tester.pumpAndSettle();

    expect(find.text('Password minimal 8 karakter.'), findsOneWidget);
    expect(repository.lastResetPassword, isNull);

    await tester.enterText(
      find.byKey(const ValueKey('reset-password')),
      'newpass8',
    );
    await tester.tap(find.text('Simpan Kata Sandi Baru'));
    await tester.pumpAndSettle();

    expect(repository.lastVerifiedPurpose, 'reset');
    expect(repository.lastResetPassword, 'newpass8');
    expect(find.text('Kata sandi berhasil diperbarui.'), findsOneWidget);
    expect(find.text('Masuk ke MediCare+'), findsOneWidget);
  });

  testWidgets('staff claim chooses role and bootstraps the doctor portal', (
    tester,
  ) async {
    final repository = _FakeAuthRepository(
      staffStatus: const StaffStatus(
        envConfigured: false,
        claimed: false,
        requiresClaim: true,
      ),
    );
    await _openLogin(tester, repository);
    await tester.tap(find.text('Portal Dokter / Apoteker / Admin'));
    await tester.pumpAndSettle();
    expect(find.text('Aktivasi Awal Passcode Portal Staf'), findsOneWidget);

    await tester.tap(find.text('Dokter'));
    await tester.enterText(
      find.byKey(const ValueKey('staff-passcode')),
      'doctor7',
    );
    await tester.ensureVisible(
      find.text('Simpan Passcode & Masuk sebagai DOCTOR'),
    );
    await tester.tap(find.text('Simpan Passcode & Masuk sebagai DOCTOR'));
    await tester.pumpAndSettle();

    expect(find.text('Password minimal 8 karakter.'), findsOneWidget);
    expect(repository.staffClaimCalls, 0);

    await tester.enterText(
      find.byKey(const ValueKey('staff-passcode')),
      'doctor-pass',
    );
    await tester.tap(find.text('Simpan Passcode & Masuk sebagai DOCTOR'));
    await tester.pumpAndSettle();

    expect(repository.staffClaimCalls, 1);
    expect(repository.staffLoginCalls, 0);
    expect(repository.lastStaffRole, UserRole.doctor);
    expect(repository.authToken, 'doctor-token');
    expect(find.byTooltip('Keluar'), findsOneWidget);
  });

  testWidgets('claimed staff uses staff login rather than account claim', (
    tester,
  ) async {
    final repository = _FakeAuthRepository(
      staffStatus: const StaffStatus(
        envConfigured: true,
        claimed: true,
        requiresClaim: false,
      ),
    );
    await _openLogin(tester, repository);
    await tester.tap(find.text('Portal Dokter / Apoteker / Admin'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('staff-passcode')),
      'admin-pass',
    );
    await tester.ensureVisible(find.text('Masuk Portal ADMIN'));
    await tester.tap(find.text('Masuk Portal ADMIN'));
    await tester.pumpAndSettle();

    expect(repository.staffClaimCalls, 0);
    expect(repository.staffLoginCalls, 1);
    expect(repository.lastStaffRole, UserRole.admin);
    expect(find.byTooltip('Keluar'), findsOneWidget);
  });
}

Future<void> _openOnboarding(
  WidgetTester tester,
  _FakeAuthRepository repository, {
  ProfileImagePicker? imagePicker,
  CartController? cartController,
}) async {
  tester.view.physicalSize = const Size(800, 1600);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MediCareApp(
      authRepository: repository,
      profileImagePicker: imagePicker ?? _FakeProfileImagePicker(),
      cartController: cartController,
    ),
  );
  await tester.pump(const Duration(milliseconds: 1300));
  await tester.pumpAndSettle();
}

Future<void> _openLogin(
  WidgetTester tester,
  _FakeAuthRepository repository, {
  CartController? cartController,
}) async {
  await _openOnboarding(tester, repository, cartController: cartController);
  await tester.tap(find.text('Lewati'));
  await tester.pumpAndSettle();
}

class _FakeProfileImagePicker implements ProfileImagePicker {
  @override
  Future<PickedProfileImage?> pickImage() async {
    return PickedProfileImage(
      bytes: Uint8List.fromList([1, 2, 3]),
      mimeType: 'image/png',
    );
  }
}

class _FakeConnectivityMonitor implements ConnectivityMonitor {
  _FakeConnectivityMonitor(this._status);

  final StreamController<ConnectivityStatus> _changes =
      StreamController<ConnectivityStatus>.broadcast();
  ConnectivityStatus _status;

  @override
  Future<ConnectivityStatus> currentStatus() async => _status;

  @override
  Stream<ConnectivityStatus> get statusChanges => _changes.stream;

  void emit(ConnectivityStatus status) {
    _status = status;
    _changes.add(status);
  }

  Future<void> dispose() => _changes.close();
}

class _FakeAuthRepository extends AuthRepository {
  _FakeAuthRepository({
    this.staffStatus = const StaffStatus(
      envConfigured: false,
      claimed: true,
      requiresClaim: false,
    ),
  });

  final StaffStatus staffStatus;
  String? authToken;
  String? lastLoginEmail;
  String? lastLoginPassword;
  String? lastVerifiedPurpose;
  String? lastResetPassword;
  UserRole lastStaffRole = UserRole.patient;
  int bootstrapCalls = 0;
  int logoutCalls = 0;
  int staffClaimCalls = 0;
  int staffLoginCalls = 0;
  int resendCalls = 0;
  bool loginRequiresOtp = false;
  bool bootstrapShouldFail = false;
  Object? bootstrapError;
  int bootstrapNotificationCount = 0;
  UserRole? bootstrapRole;
  Map<String, Object?>? registerPayload;

  AuthSession _session(UserRole role) => AuthSession(
    token: '${role.name}-token',
    user: AuthUser(
      id: 'user-1',
      fullName: 'Ayu Sehat',
      email: 'ayu@example.test',
      role: role,
    ),
  );

  @override
  void setAuthToken(String? token) => authToken = token;

  @override
  Future<GoogleStatus> getGoogleStatus() async => const GoogleStatus(
    configured: false,
    message: 'Google Login belum dikonfigurasi.',
  );

  @override
  Future<StaffStatus> getStaffStatus() async => staffStatus;

  @override
  Future<AuthSession> claimStaffPasscode(String passcode, UserRole role) async {
    staffClaimCalls += 1;
    lastStaffRole = role;
    return _session(role);
  }

  @override
  Future<AuthSession> staffLogin(String passcode, UserRole role) async {
    staffLoginCalls += 1;
    lastStaffRole = role;
    return _session(role);
  }

  @override
  Future<AuthSession> demoPatientLogin() async => _session(UserRole.patient);

  @override
  Future<Map<String, dynamic>> register({
    required String fullName,
    required String email,
    required String phone,
    required String birthDate,
    required String gender,
    required String address,
    required String password,
    String? avatarUrl,
  }) async {
    registerPayload = {
      'fullName': fullName,
      'email': email,
      'phone': phone,
      'birthDate': birthDate,
      'gender': gender,
      'address': address,
      'password': password,
      'avatarUrl': avatarUrl ?? '',
    };
    return {'email': email, 'devOtpNotice': 'Kode OTP: 123456'};
  }

  @override
  Future<Map<String, dynamic>> verifyOtp(
    String email,
    String code,
    String purpose,
  ) async {
    lastVerifiedPurpose = purpose;
    if (purpose == 'register') return {'token': 'patient-token'};
    return {'verified': true};
  }

  @override
  Future<Map<String, dynamic>> resendOtp(String email, String purpose) async {
    resendCalls += 1;
    return {'devOtpNotice': 'Kode OTP: 654321'};
  }

  @override
  Future<AuthSession> login(String email, String password) async {
    lastLoginEmail = email;
    lastLoginPassword = password;
    if (loginRequiresOtp) {
      throw const ApiException('Verifikasi OTP diperlukan.', 403, {
        'requiresOtp': true,
        'email': 'ayu@example.test',
        'devOtpNotice': 'Kode OTP: 123456',
      });
    }
    return _session(UserRole.patient);
  }

  @override
  Future<Map<String, dynamic>> forgotPassword(String email) async => {
    'devOtpNotice': 'Kode OTP: 123456',
  };

  @override
  Future<Map<String, dynamic>> resetPassword(
    String email,
    String code,
    String newPassword,
  ) async {
    lastResetPassword = newPassword;
    return {'message': 'Kata sandi berhasil diperbarui.'};
  }

  @override
  Future<DashboardSnapshot> getBootstrapSnapshot() async {
    bootstrapCalls += 1;
    final error = bootstrapError;
    if (error != null) throw error;
    if (bootstrapShouldFail) {
      throw const FormatException('Bootstrap tidak tersedia.');
    }
    final role =
        bootstrapRole ??
        switch (authToken) {
          'doctor-token' => UserRole.doctor,
          'pharmacist-token' => UserRole.pharmacist,
          'admin-token' => UserRole.admin,
          _ => UserRole.patient,
        };
    return DashboardSnapshot.fromJson({
      'user': {
        'id': 'user-1',
        'fullName': 'Ayu Sehat',
        'email': 'ayu@example.test',
        'phone': '08123456789',
        'role': role.name,
      },
      'appointments': [
        {
          'id': 'appointment-1',
          'patientName': 'Ayu Sehat',
          'doctorName': 'Dokter Contoh',
          'scheduledDate': '2026-12-20',
          'scheduledTime': '09:00',
          'status': 'Terkonfirmasi',
        },
      ],
      'consultations': [],
      'medicalRecords': [],
      'prescriptions': [],
      'orders': [],
      'healthMetrics': [],
      'medicines': [
        {
          'id': 'medicine-1',
          'name': 'Obat Contoh',
          'stock': 3,
          'unit': 'tablet',
        },
      ],
      'facilityBookings': [],
      'doctors': [
        {
          'id': 'doctor-1',
          'fullName': 'Dokter Contoh',
          'specialtyName': 'Umum',
          'status': 'Available',
        },
      ],
      'facilities': [
        {
          'id': 'facility-1',
          'name': 'Klinik Contoh',
          'type': 'Klinik',
          'services': ['Umum'],
        },
      ],
      'articles': [],
      'notifications': List.generate(
        bootstrapNotificationCount,
        (index) => {'id': 'notification-$index', 'isRead': false},
      ),
      'specialties': [],
      'doctorPatients': [
        {
          'id': 'patient-1',
          'fullName': 'Pasien Contoh',
          'email': 'pasien@example.test',
        },
      ],
      if (role == UserRole.admin)
        'adminData': {
          'users': [
            {
              'id': 'patient-1',
              'fullName': 'Pasien Contoh',
              'email': 'pasien@example.test',
              'role': 'patient',
            },
          ],
          'activityLogs': [],
          'analytics': {
            'totalUsers': 1,
            'totalDoctors': 0,
            'activeDoctors': 0,
            'totalPatients': 1,
            'totalConsultations': 0,
            'todayConsultations': 0,
            'totalTransactions': 0,
            'totalRevenue': 0,
          },
        },
    });
  }

  @override
  Future<void> logout() async {
    logoutCalls += 1;
  }
}
