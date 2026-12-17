import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/app.dart';
import 'package:mobile/core/constants/app_colors.dart';
import 'package:mobile/core/widgets/medicare_components.dart';
import 'package:mobile/features/dashboard/feature_status_page.dart';
import 'package:mobile/core/navigation/app_route.dart';

void main() {
  testWidgets('MediCare+ foundation uses the source color palette', (
    WidgetTester tester,
  ) async {
    await tester.pumpWidget(const MediCareApp());

    final app = tester.widget<MaterialApp>(find.byType(MaterialApp));
    expect(app.title, 'MediCare+');
    expect(app.theme?.colorScheme.primary, AppColors.primary);
    expect(app.theme?.scaffoldBackgroundColor, AppColors.background);
    expect(find.text('Flutter Demo'), findsNothing);
  });

  testWidgets('shared empty and error states render and retry works', (
    tester,
  ) async {
    var retries = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Column(
            children: [
              const MediCareEmptyState(
                title: 'Kosong',
                description: 'Belum ada data.',
              ),
              MediCareErrorState(
                message: 'Gagal memuat.',
                onRetry: () => retries += 1,
              ),
            ],
          ),
        ),
      ),
    );

    expect(find.text('Belum ada data.'), findsOneWidget);
    expect(find.text('Gagal memuat.'), findsOneWidget);
    await tester.tap(find.text('Coba Lagi'));
    expect(retries, 1);
  });

  testWidgets('loading skeleton renders requested cards', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(body: MediCareLoadingSkeleton(itemCount: 2)),
      ),
    );

    expect(find.byType(MediCareDashboardCard), findsNWidgets(2));
  });

  testWidgets('shared search, form, status and notification widgets work', (
    tester,
  ) async {
    var query = '';
    var notificationsOpened = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Column(
            children: [
              MediCareSearchField(
                hintText: 'Cari',
                onChanged: (value) => query = value,
              ),
              const MediCareFormField(label: 'Nama'),
              const MediCareStatusBadge(
                label: 'Aktif',
                backgroundColor: AppColors.ice,
                foregroundColor: AppColors.primary,
              ),
              MediCareNotificationIndicator(
                count: 2,
                onPressed: () => notificationsOpened += 1,
              ),
            ],
          ),
        ),
      ),
    );

    await tester.enterText(
      find.byKey(const ValueKey('medicare-search-field')),
      'dokter',
    );
    expect(query, 'dokter');
    expect(find.text('Aktif'), findsOneWidget);
    await tester.tap(find.byTooltip('Notifikasi (2)'));
    expect(notificationsOpened, 1);
  });

  testWidgets('shared confirmation dialog returns the chosen action', (
    tester,
  ) async {
    bool? confirmed;
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () async {
                confirmed = await showMediCareConfirmDialog(
                  context: context,
                  title: 'Konfirmasi',
                  message: 'Lanjutkan?',
                );
              },
              child: const Text('Buka dialog'),
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('Buka dialog'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Konfirmasi'));
    await tester.pumpAndSettle();

    expect(confirmed, isTrue);
  });

  testWidgets('unimplemented route explains its status and returns home', (
    tester,
  ) async {
    var returned = false;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: FeatureStatusPage(
            route: AppRoute.doctorSchedule,
            title: 'Jadwal Praktik',
            onBack: () => returned = true,
          ),
        ),
      ),
    );

    expect(
      find.byKey(const ValueKey('route-page-doctorSchedule')),
      findsOneWidget,
    );
    expect(
      find.textContaining('belum tersedia di aplikasi Flutter'),
      findsOneWidget,
    );
    expect(find.textContaining('batch berikutnya'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('route-back-to-dashboard')));
    expect(returned, isTrue);
  });
}
