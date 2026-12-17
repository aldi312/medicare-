import 'package:flutter/widgets.dart';

import 'app_route.dart';

class AppRouteState {
  const AppRouteState({
    required this.route,
    this.selectedDoctorId,
    this.consultationSpecialtyFilter,
    this.selectedArticleId,
  });

  final AppRoute route;
  final String? selectedDoctorId;
  final String? consultationSpecialtyFilter;
  final String? selectedArticleId;
}

abstract final class AppNavigation {
  static final navigatorKey = GlobalKey<NavigatorState>();
  static final routeState = ValueNotifier(
    const AppRouteState(route: AppRoute.beranda),
  );
  static int _routeRevision = 0;
  static int _consumedConsultationRevision = -1;

  static void selectRoute(
    AppRoute route, {
    String? selectedDoctorId,
    String? consultationSpecialtyFilter,
    String? selectedArticleId,
  }) {
    final current = routeState.value;
    final enteringConsultation =
        route == AppRoute.konsultasi && current.route != AppRoute.konsultasi;
    routeState.value = AppRouteState(
      route: route,
      selectedDoctorId: route == AppRoute.konsultasi
          ? selectedDoctorId ??
                (enteringConsultation ? current.selectedDoctorId : null)
          : null,
      consultationSpecialtyFilter: route == AppRoute.konsultasi
          ? consultationSpecialtyFilter ??
                (enteringConsultation
                    ? current.consultationSpecialtyFilter
                    : null)
          : null,
      selectedArticleId: route == AppRoute.artikel
          ? selectedArticleId ?? current.selectedArticleId
          : null,
    );
    _routeRevision++;
  }

  static void reset(AppRoute route) {
    routeState.value = AppRouteState(route: route);
    _routeRevision++;
  }

  static AppRouteState consumeConsultationContext() {
    final current = routeState.value;
    if (_consumedConsultationRevision == _routeRevision) {
      return AppRouteState(route: current.route);
    }
    _consumedConsultationRevision = _routeRevision;
    return current;
  }
}
