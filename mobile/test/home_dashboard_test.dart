import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/navigation/app_route.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/data/models/auth_models.dart';
import 'package:mobile/data/models/dashboard_snapshot.dart';
import 'package:mobile/features/dashboard/dashboard_pages.dart';
import 'package:mobile/features/patient/home_dashboard_page.dart';

void main() {
  testWidgets('patient home renders bootstrap content and source sections', (
    tester,
  ) async {
    await _setPhoneSize(tester);
    final snapshot = _patientSnapshot();

    await tester.pumpWidget(_homeApp(snapshot));

    expect(find.text('Ayu Sehat'), findsOneWidget);
    await _scrollToText(tester, 'Jadwal Konsultasi Berikutnya');
    expect(find.text('Jadwal Konsultasi Berikutnya'), findsOneWidget);
    expect(find.text('Dokter Sumber'), findsOneWidget);
    expect(find.textContaining('09:00 WIB'), findsOneWidget);
    expect(find.text('Keluhan: Pusing sejak pagi'), findsOneWidget);
    expect(find.text('121/80'), findsOneWidget);
    expect(find.text('75 bpm'), findsOneWidget);
    expect(find.text('22.1'), findsOneWidget);
    await _scrollToText(tester, 'Layanan Kesehatan Utama');
    expect(find.text('Layanan Kesehatan Utama'), findsOneWidget);
    await _scrollToText(tester, 'Grafik Kondisi Kesehatan 7 Hari');
    expect(find.text('Grafik Kondisi Kesehatan 7 Hari'), findsOneWidget);
    expect(find.text('98%'), findsOneWidget);
    expect(find.text('7.5 jam'), findsOneWidget);
    expect(find.text('2000 ml'), findsOneWidget);
    await _scrollToText(tester, 'Konsultasi Dokter Sumber');
    expect(find.text('Riwayat Aktivitas Terkini'), findsOneWidget);
    expect(find.text('Pesanan Apotek (1 item)'), findsOneWidget);
    await _scrollToText(tester, 'Rekomendasi Dokter Siap Konsultasi');
    expect(find.text('Rekomendasi Dokter Siap Konsultasi'), findsOneWidget);
    expect(find.text('4.9'), findsOneWidget);
    expect(find.text('8 thn pengalaman'), findsOneWidget);
    expect(find.text('Rp\u00a0150.000'), findsOneWidget);
    await _scrollToText(tester, 'Artikel & Edukasi Kesehatan');
    expect(find.text('Artikel & Edukasi Kesehatan'), findsOneWidget);
    expect(find.text('Menjaga Kesehatan Jantung'), findsOneWidget);
    expect(find.text('Tim MediCare+'), findsOneWidget);
    expect(find.text('Dashboard Pasien'), findsNothing);
  });

  testWidgets(
    'search filters bootstrap entities and carries selected context',
    (tester) async {
      await _setPhoneSize(tester);
      final navigations = <HomeDashboardNavigation>[];

      await tester.pumpWidget(
        _homeApp(_patientSnapshot(), onNavigate: navigations.add),
      );

      await tester.enterText(
        find.byKey(const ValueKey('home-search')),
        'Dokter',
      );
      await tester.pumpAndSettle();
      expect(
        find.byKey(const ValueKey('home-search-doctor-doctor-1')),
        findsOneWidget,
      );

      await tester.tap(
        find.byKey(const ValueKey('home-search-doctor-doctor-1')),
      );
      expect(navigations.single.route, AppRoute.konsultasi);
      expect(navigations.single.selectedDoctorId, 'doctor-1');
      expect(navigations.single.consultationSpecialtyFilter, 'Umum');

      await tester.tap(find.byKey(const ValueKey('home-search-close')));
      await tester.pumpAndSettle();
      expect(
        find.byKey(const ValueKey('home-search-doctor-doctor-1')),
        findsNothing,
      );

      Future<void> searchAndTap(String query, Key resultKey) async {
        await tester.enterText(
          find.byKey(const ValueKey('home-search')),
          query,
        );
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(resultKey));
        await tester.pumpAndSettle();
      }

      await searchAndTap(
        'Vitamin',
        const ValueKey('home-search-medicine-medicine-1'),
      );
      expect(navigations.last.route, AppRoute.apotek);

      await searchAndTap(
        'Jakarta',
        const ValueKey('home-search-facility-facility-1'),
      );
      expect(navigations.last.route, AppRoute.faskes);

      await searchAndTap(
        'Menjaga',
        const ValueKey('home-search-article-article-1'),
      );
      expect(navigations.last.route, AppRoute.artikel);
      expect(navigations.last.selectedArticleId, 'article-1');
    },
  );

  testWidgets('home actions keep their React destinations and context', (
    tester,
  ) async {
    await _setPhoneSize(tester);
    final navigations = <HomeDashboardNavigation>[];

    await tester.pumpWidget(
      _homeApp(_patientSnapshot(), onNavigate: navigations.add),
    );

    Future<void> tapAction(Key key) async {
      final finder = find.byKey(key);
      await tester.scrollUntilVisible(
        finder,
        240,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(finder);
      await tester.pumpAndSettle();
    }

    await tapAction(const ValueKey('home-profile-action'));
    expect(navigations.last.route, AppRoute.profil);

    await tapAction(const ValueKey('home-hero-consultation'));
    expect(navigations.last.route, AppRoute.konsultasi);
    expect(navigations.last.consultationSpecialtyFilter, 'Semua');

    await tapAction(const ValueKey('home-hero-ai'));
    expect(navigations.last.route, AppRoute.aiAssistant);

    await tapAction(const ValueKey('home-next-consultation'));
    expect(navigations.last.route, AppRoute.konsultasi);

    const serviceDestinations = <String, AppRoute>{
      'home-service-konsultasi': AppRoute.konsultasi,
      'home-service-ai-assistant': AppRoute.aiAssistant,
      'home-service-faskes': AppRoute.faskes,
      'home-service-apotek': AppRoute.apotek,
      'home-service-rekam-medis': AppRoute.rekamMedis,
      'home-service-tracker': AppRoute.tracker,
    };
    for (final entry in serviceDestinations.entries) {
      await tapAction(ValueKey(entry.key));
      expect(navigations.last.route, entry.value);
    }

    await tapAction(const ValueKey('home-health-tracker-action'));
    expect(navigations.last.route, AppRoute.tracker);

    await tapAction(const ValueKey('home-activity-action'));
    expect(navigations.last.route, AppRoute.aktivitas);

    await tapAction(const ValueKey('home-activity-appointment-1'));
    expect(navigations.last.route, AppRoute.konsultasi);

    await tapAction(const ValueKey('home-doctors-action'));
    expect(navigations.last.route, AppRoute.konsultasi);
    expect(navigations.last.consultationSpecialtyFilter, 'Semua');

    await tapAction(const ValueKey('home-doctor-consult-doctor-1'));
    expect(navigations.last.route, AppRoute.konsultasi);
    expect(navigations.last.selectedDoctorId, 'doctor-1');

    await tapAction(const ValueKey('home-articles-action'));
    expect(navigations.last.route, AppRoute.artikel);

    await tapAction(const ValueKey('home-article-article-1'));
    expect(navigations.last.route, AppRoute.artikel);
    expect(navigations.last.selectedArticleId, 'article-1');
  });

  testWidgets('empty data shows source empty states and retry action', (
    tester,
  ) async {
    await _setPhoneSize(tester);
    var retries = 0;
    final navigations = <HomeDashboardNavigation>[];
    final snapshot = _patientSnapshot(
      appointments: const [],
      healthMetrics: const [],
      doctors: const [],
      articles: const [],
      orders: const [],
      facilityBookings: const [],
    );
    await tester.pumpWidget(
      _homeApp(
        snapshot,
        onNavigate: navigations.add,
        onRetry: () async => retries++,
      ),
    );

    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('home-find-doctor')),
      240,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.byKey(const ValueKey('home-find-doctor')));
    expect(navigations.last.route, AppRoute.konsultasi);
    expect(navigations.last.consultationSpecialtyFilter, 'Semua');

    await _scrollToText(tester, 'Belum ada jadwal konsultasi aktif.');
    expect(
      find.textContaining('Belum ada jadwal konsultasi aktif.'),
      findsOneWidget,
    );
    await _scrollToText(
      tester,
      'Tambahkan minimal 2 catatan di Health Tracker untuk menampilkan grafik tren.',
    );
    expect(
      find.text(
        'Tambahkan minimal 2 catatan di Health Tracker untuk menampilkan grafik tren.',
      ),
      findsOneWidget,
    );
    await _scrollToText(tester, 'Riwayat Aktivitas Terkini');
    expect(find.text('Belum ada aktivitas tercatat.'), findsOneWidget);

    await _scrollToText(tester, 'Daftar Dokter Belum Tersedia');
    expect(find.text('Daftar Dokter Belum Tersedia'), findsOneWidget);
    await tester.tap(find.text('Muat Ulang'));
    await tester.pumpAndSettle();
    expect(retries, 1);

    await _scrollToText(tester, 'Artikel Kesehatan Belum Tersedia');
    expect(find.text('Artikel Kesehatan Belum Tersedia'), findsOneWidget);
  });

  testWidgets('null home collections use the React empty-data defaults', (
    tester,
  ) async {
    await _setPhoneSize(tester);
    await tester.pumpWidget(
      _homeApp(_patientSnapshot(nullHomeCollections: true)),
    );

    await _scrollToText(tester, 'Belum ada jadwal konsultasi aktif.');
    await _scrollToText(
      tester,
      'Tambahkan minimal 2 catatan di Health Tracker untuk menampilkan grafik tren.',
    );
    await _scrollToText(tester, 'Belum ada aktivitas tercatat.');
    await _scrollToText(tester, 'Daftar Dokter Belum Tersedia');
    await _scrollToText(tester, 'Artikel Kesehatan Belum Tersedia');
    expect(tester.takeException(), isNull);
  });

  testWidgets('tablet and wide layouts stay within their responsive bounds', (
    tester,
  ) async {
    await _setViewport(tester, const Size(800, 900));
    await tester.pumpWidget(_homeApp(_patientSnapshot()));
    await _scrollToText(tester, 'Artikel & Edukasi Kesehatan');
    expect(tester.takeException(), isNull);
  });

  testWidgets('wide layout shows the React notification action', (
    tester,
  ) async {
    await _setViewport(tester, const Size(1280, 900));
    final navigations = <HomeDashboardNavigation>[];
    await tester.pumpWidget(
      _homeApp(_patientSnapshot(), onNavigate: navigations.add),
    );
    expect(
      find.byKey(const ValueKey('home-notification-action')),
      findsOneWidget,
    );
    await tester.tap(find.byKey(const ValueKey('home-notification-action')));
    expect(navigations.single.route, AppRoute.notifikasi);

    await _scrollToText(tester, 'Artikel & Edukasi Kesehatan');
    expect(tester.takeException(), isNull);
  });

  testWidgets('loading and error states render with retry', (tester) async {
    var retries = 0;

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: const Scaffold(
          body: PatientHomeDashboardPage(snapshot: null, isLoading: true),
        ),
      ),
    );
    expect(find.text('Memuat ringkasan kesehatan Anda...'), findsOneWidget);

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: Scaffold(
          body: PatientHomeDashboardPage(
            snapshot: null,
            error: 'Gagal memuat data.',
            onRetry: () async => retries++,
          ),
        ),
      ),
    );
    expect(find.text('Gagal memuat data.'), findsOneWidget);
    await tester.tap(find.text('Muat Ulang'));
    await tester.pumpAndSettle();
    expect(retries, 1);
  });

  testWidgets('role routing does not expose patient home to doctor', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: Scaffold(
          body: RoleDashboardPage(
            snapshot: _patientSnapshot(role: UserRole.doctor),
          ),
        ),
      ),
    );

    expect(find.text('Dashboard Dokter'), findsOneWidget);
    expect(find.text('Layanan Kesehatan Utama'), findsNothing);
  });
}

Future<void> _setPhoneSize(WidgetTester tester) async {
  await _setViewport(tester, const Size(390, 844));
}

Future<void> _setViewport(WidgetTester tester, Size size) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

Future<void> _scrollToText(WidgetTester tester, String text) async {
  await tester.scrollUntilVisible(
    find.textContaining(text),
    240,
    scrollable: find.byType(Scrollable).first,
  );
}

Widget _homeApp(
  DashboardSnapshot snapshot, {
  HomeDashboardNavigationHandler? onNavigate,
  Future<void> Function()? onRetry,
}) {
  return MaterialApp(
    theme: AppTheme.light,
    home: Scaffold(
      body: PatientHomeDashboardPage(
        snapshot: snapshot,
        onNavigate: onNavigate,
        onRetry: onRetry,
      ),
    ),
  );
}

DashboardSnapshot _patientSnapshot({
  UserRole role = UserRole.patient,
  bool nullHomeCollections = false,
  List<Map<String, dynamic>> appointments = const [
    {
      'id': 'appointment-1',
      'doctorName': 'Dokter Sumber',
      'specialtyName': 'Umum',
      'scheduledDate': '2026-12-20',
      'scheduledTime': '09:00',
      'complaint': 'Pusing sejak pagi',
      'channel': 'video',
      'status': 'Terkonfirmasi',
    },
  ],
  List<Map<String, dynamic>> healthMetrics = const [
    {
      'id': 'metric-1',
      'systolic': 118,
      'diastolic': 78,
      'heartRate': 74,
      'bmi': 22.1,
      'spo2Percent': 98,
      'sleepHours': 7.5,
      'waterMl': 1800,
    },
    {
      'id': 'metric-2',
      'systolic': 121,
      'diastolic': 80,
      'heartRate': 75,
      'bmi': 22.1,
      'spo2Percent': 98,
      'sleepHours': 7.5,
      'waterMl': 2000,
    },
  ],
  List<Map<String, dynamic>> doctors = const [
    {
      'id': 'doctor-1',
      'fullName': 'Dokter Sumber',
      'specialtyName': 'Umum',
      'rating': 4.9,
      'experienceYears': 8,
      'isOnline': true,
      'fee': 150000,
      'photoUrl': '',
    },
  ],
  List<Map<String, dynamic>> articles = const [
    {
      'id': 'article-1',
      'title': 'Menjaga Kesehatan Jantung',
      'category': 'Tips Kesehatan',
      'readMinutes': 5,
      'publishedAt': '2026-12-10T00:00:00.000Z',
      'summary': 'Informasi kesehatan jantung.',
      'authorName': 'Tim MediCare+',
      'imageUrl': '',
    },
  ],
  List<Map<String, dynamic>> orders = const [
    {
      'id': 'order-1',
      'items': [
        {'medicineId': 'medicine-1'},
      ],
      'totalAmount': 25000,
      'status': 'Selesai',
    },
  ],
  List<Map<String, dynamic>> facilityBookings = const [],
}) {
  return DashboardSnapshot.fromJson({
    'user': {
      'id': 'patient-1',
      'fullName': 'Ayu Sehat',
      'email': 'ayu@example.test',
      'role': role.name,
      'avatarUrl': '',
    },
    'appointments': nullHomeCollections ? null : appointments,
    'consultations': const [],
    'medicalRecords': const [],
    'prescriptions': const [],
    'orders': nullHomeCollections ? null : orders,
    'healthMetrics': nullHomeCollections ? null : healthMetrics,
    'medicines': nullHomeCollections
        ? null
        : const [
            {
              'id': 'medicine-1',
              'name': 'Vitamin C',
              'category': 'Vitamin & Imun',
              'price': 25000,
            },
          ],
    'facilityBookings': nullHomeCollections ? null : facilityBookings,
    'doctors': nullHomeCollections ? null : doctors,
    'facilities': nullHomeCollections
        ? null
        : const [
            {
              'id': 'facility-1',
              'name': 'Rumah Sakit Sumber',
              'type': 'Rumah Sakit',
              'city': 'Jakarta',
            },
          ],
    'articles': nullHomeCollections ? null : articles,
    'notifications': nullHomeCollections
        ? null
        : const [
            {'id': 'notification-1', 'isRead': false},
          ],
    'specialties': const [],
  });
}
