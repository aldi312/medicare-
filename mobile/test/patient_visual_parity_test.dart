import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/data/models/dashboard_snapshot.dart';
import 'package:mobile/data/repositories/patient_feature_service.dart';
import 'package:mobile/features/patient/facility_booking_page.dart';
import 'package:mobile/features/patient/patient_hub_pages.dart';

void main() {
  testWidgets('facility vector map selects a server-provided location', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(400, 850);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final snapshot = _snapshot(
      facilities: [
        {
          'id': 'f1',
          'name': 'Klinik Contoh',
          'type': 'Klinik',
          'city': 'Jakarta',
          'address': 'Jalan Contoh',
          'phone': '021000',
          'operatingHours': '08:00-20:00',
          'services': ['Konsultasi Umum'],
          'distanceKm': 2.4,
          'coordinates': {'mapX': 54, 'mapY': 42},
        },
      ],
    );
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: FacilityBookingPage(
            snapshot: snapshot,
            service: _FakePatientService(),
            onRefresh: () async {},
          ),
        ),
      ),
    );
    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('facility-map-f1')),
      180,
      scrollable: find.byType(Scrollable).first,
    );
    expect(tester.takeException(), isNull);
    await tester.tap(find.byKey(const ValueKey('facility-map-f1')));
    await tester.pumpAndSettle();
    expect(find.text('Klinik Contoh'), findsWidgets);
  });

  testWidgets('profile can add a family member through the existing API', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 850);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final service = _FakePatientService();
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: PatientProfilePage(
            snapshot: _snapshot(),
            service: service,
            onRefresh: () async {},
            onLogout: () async {},
          ),
        ),
      ),
    );
    await tester.scrollUntilVisible(
      find.text('Tambah anggota keluarga'),
      220,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.text('Tambah anggota keluarga'));
    await tester.pumpAndSettle();
    final fields = find.descendant(
      of: find.byType(AlertDialog),
      matching: find.byType(TextField),
    );
    await tester.enterText(fields.at(0), 'Nia Sehat');
    await tester.enterText(fields.at(1), '2012-04-15');
    await tester.tap(find.text('Tambah').last);
    await tester.pumpAndSettle();
    expect(service.addedFamilyMember?['fullName'], 'Nia Sehat');
    expect(service.addedFamilyMember?['birthDate'], '2012-04-15');
    expect(service.addedFamilyMember?['consentGranted'], isFalse);
  });
  testWidgets('article reader shows paragraph content from the API', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 850);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final snapshot = _snapshot(
      articles: [
        {
          'id': 'a1',
          'title': 'Artikel Contoh',
          'category': 'Nutrisi',
          'authorName': 'Tim MediCare+',
          'readMinutes': 3,
          'publishedAt': '2026-12-01T00:00:00.000Z',
          'summary': 'Ringkasan artikel',
          'content': ['Paragraf pertama.', 'Paragraf kedua.'],
        },
      ],
    );
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: PatientArticlesPage(
            snapshot: snapshot,
            service: _FakePatientService(),
            onRefresh: () async {},
          ),
        ),
      ),
    );
    await tester.tap(find.text('Artikel Contoh'));
    await tester.pumpAndSettle();
    expect(find.text('Paragraf pertama.'), findsOneWidget);
    expect(find.text('Paragraf kedua.'), findsOneWidget);
  });
}

class _FakePatientService implements PatientFeatureService {
  Map<String, Object?>? addedFamilyMember;

  @override
  Future<List<Map<String, dynamic>>> getSessions() async => [];

  @override
  Future<Map<String, dynamic>> addFamilyMember(
    Map<String, Object?> payload,
  ) async {
    addedFamilyMember = payload;
    return {};
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

DashboardSnapshot _snapshot({
  List<Map<String, dynamic>> facilities = const [],
  List<Map<String, dynamic>> articles = const [],
}) => DashboardSnapshot.fromJson({
  'user': {
    'id': 'p1',
    'fullName': 'Ayu',
    'email': 'ayu@example.test',
    'role': 'patient',
  },
  'consultations': <Map<String, dynamic>>[],
  'medicalRecords': <Map<String, dynamic>>[],
  'prescriptions': <Map<String, dynamic>>[],
  'specialties': <Map<String, dynamic>>[],
  'facilities': facilities,
  'articles': articles,
});
