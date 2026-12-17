import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/navigation/app_route.dart';
import 'package:mobile/core/navigation/role_navigation.dart';
import 'package:mobile/data/models/auth_models.dart';

void main() {
  test('each authenticated role receives only its own mapped routes', () {
    const expectedCounts = {
      UserRole.patient: 11,
      UserRole.doctor: 11,
      UserRole.pharmacist: 9,
      UserRole.admin: 13,
    };
    final allMappedRoutes = <AppRoute>[];

    for (final role in UserRole.values) {
      final items = RoleNavigation.items(role);
      final routes = items.map((item) => item.route).toList();
      expect(items.length, expectedCounts[role]);
      expect(routes.toSet().length, routes.length);
      expect(
        RoleNavigation.canAccess(role, RoleNavigation.homeRoute(role)),
        isTrue,
      );
      expect(RoleNavigation.primaryItems(role).length, lessThanOrEqualTo(5));

      for (final otherRole in UserRole.values.where((value) => value != role)) {
        for (final item in RoleNavigation.items(otherRole)) {
          expect(
            RoleNavigation.canAccess(role, item.route),
            isFalse,
            reason: '${role.name} must not access ${item.route.id}',
          );
        }
      }
      allMappedRoutes.addAll(routes);
    }

    expect(allMappedRoutes.toSet(), AppRoute.values.toSet());
    expect(allMappedRoutes.length, AppRoute.values.length);
  });

  test(
    'deep route resolution rejects unknown, absent, and cross-role routes',
    () {
      expect(RoleNavigation.resolve(null, AppRoute.adminPortal.id), isNull);
      expect(RoleNavigation.resolve(UserRole.patient, 'no-such-route'), isNull);
      expect(
        RoleNavigation.resolve(UserRole.patient, AppRoute.doctorRecords.id),
        isNull,
      );
      expect(
        RoleNavigation.resolve(UserRole.admin, AppRoute.adminAuditLog.id),
        AppRoute.adminAuditLog,
      );
    },
  );

  test(
    'unknown backend role is rejected instead of falling back to patient',
    () {
      expect(() => UserRole.fromJson('unknown'), throwsFormatException);
    },
  );
}
