import 'auth_models.dart';

typedef DashboardJson = Map<String, dynamic>;

class DashboardSnapshot {
  const DashboardSnapshot({
    required this.user,
    required this.profile,
    required this.appointments,
    required this.consultations,
    required this.chatMessages,
    required this.reviews,
    required this.familyMembers,
    required this.medicalRecords,
    required this.prescriptions,
    required this.referralLetters,
    required this.labRequests,
    required this.orders,
    required this.payments,
    required this.healthMetrics,
    required this.healthGoals,
    required this.medicines,
    required this.facilityBookings,
    required this.doctors,
    required this.facilities,
    required this.articles,
    required this.notifications,
    required this.aiHistory,
    required this.bookmarkedArticleIds,
    required this.userActivityLogs,
    required this.specialties,
    required this.doctorPatients,
    required this.adminData,
    required this.adminUsers,
    required this.adminActivityLogs,
    required this.adminAnalytics,
  });

  final AuthUser user;
  final DashboardJson profile;
  final List<DashboardJson> appointments;
  final List<DashboardJson> consultations;
  final List<DashboardJson> chatMessages;
  final List<DashboardJson> reviews;
  final List<DashboardJson> familyMembers;
  final List<DashboardJson> medicalRecords;
  final List<DashboardJson> prescriptions;
  final List<DashboardJson> referralLetters;
  final List<DashboardJson> labRequests;
  final List<DashboardJson> orders;
  final List<DashboardJson> payments;
  final List<DashboardJson> healthMetrics;
  final DashboardJson? healthGoals;
  final List<DashboardJson> medicines;
  final List<DashboardJson> facilityBookings;
  final List<DashboardJson> doctors;
  final List<DashboardJson> facilities;
  final List<DashboardJson> articles;
  final List<DashboardJson> notifications;
  final List<DashboardJson> aiHistory;
  final List<String> bookmarkedArticleIds;
  final List<DashboardJson> userActivityLogs;
  final List<DashboardJson> specialties;
  final List<DashboardJson> doctorPatients;
  final DashboardJson? adminData;
  final List<DashboardJson> adminUsers;
  final List<DashboardJson> adminActivityLogs;
  final DashboardJson? adminAnalytics;

  factory DashboardSnapshot.fromJson(DashboardJson json) {
    final profile = _readObject(json, 'user');
    final doctorPatients = json['doctorPatients'];
    final adminData = json['adminData'];
    final user = AuthUser.fromJson(profile);
    final adminObject = adminData == null
        ? null
        : _readObjectValue(adminData, 'adminData');
    final adminUsers = adminObject == null
        ? const <DashboardJson>[]
        : _readObjects(adminObject, 'users');
    final adminActivityLogs = adminObject == null
        ? const <DashboardJson>[]
        : _readObjects(adminObject, 'activityLogs');
    final adminAnalytics = adminObject == null
        ? null
        : _readObject(adminObject, 'analytics');

    if (user.role == UserRole.admin && adminObject == null) {
      throw const FormatException(
        'Respons bootstrap admin tidak berisi data administrator.',
      );
    }

    return DashboardSnapshot(
      user: user,
      profile: profile,
      appointments: _readOptionalObjects(json, 'appointments'),
      consultations: _readObjects(json, 'consultations'),
      chatMessages: _readOptionalObjects(json, 'chatMessages'),
      reviews: _readOptionalObjects(json, 'reviews'),
      familyMembers: _readOptionalObjects(json, 'familyMembers'),
      medicalRecords: _readObjects(json, 'medicalRecords'),
      prescriptions: _readObjects(json, 'prescriptions'),
      referralLetters: _readOptionalObjects(json, 'referralLetters'),
      labRequests: _readOptionalObjects(json, 'labRequests'),
      orders: _readOptionalObjects(json, 'orders'),
      payments: _readOptionalObjects(json, 'payments'),
      healthMetrics: _readOptionalObjects(json, 'healthMetrics'),
      healthGoals: json['healthGoals'] == null
          ? null
          : _readObject(json, 'healthGoals'),
      medicines: _readOptionalObjects(json, 'medicines'),
      facilityBookings: _readOptionalObjects(json, 'facilityBookings'),
      doctors: _readOptionalObjects(json, 'doctors'),
      facilities: _readOptionalObjects(json, 'facilities'),
      articles: _readOptionalObjects(json, 'articles'),
      notifications: _readOptionalObjects(json, 'notifications'),
      aiHistory: _readOptionalObjects(json, 'aiHistory'),
      bookmarkedArticleIds: _readOptionalStrings(json, 'bookmarkedArticleIds'),
      userActivityLogs: _readOptionalObjects(json, 'userActivityLogs'),
      specialties: _readObjects(json, 'specialties'),
      doctorPatients: doctorPatients == null
          ? const []
          : _readObjectList(doctorPatients, 'doctorPatients'),
      adminData: adminObject,
      adminUsers: adminUsers,
      adminActivityLogs: adminActivityLogs,
      adminAnalytics: adminAnalytics,
    );
  }
}

DashboardJson _readObject(DashboardJson json, String key) {
  return _readObjectValue(json[key], key);
}

DashboardJson _readObjectValue(Object? value, String key) {
  if (value is! Map<String, dynamic>) {
    throw FormatException('Respons bootstrap tidak berisi $key yang valid.');
  }
  return value;
}

List<DashboardJson> _readObjects(DashboardJson json, String key) {
  return _readObjectList(json[key], key);
}

List<DashboardJson> _readOptionalObjects(DashboardJson json, String key) {
  final value = json[key];
  if (value == null) return const [];
  return _readObjectList(value, key);
}

List<String> _readOptionalStrings(DashboardJson json, String key) {
  final value = json[key];
  if (value == null) return const [];
  if (value is! List || value.any((item) => item is! String)) {
    throw FormatException('Respons bootstrap tidak berisi $key yang valid.');
  }
  return value.cast<String>().toList(growable: false);
}

List<DashboardJson> _readObjectList(Object? value, String key) {
  if (value is! List) {
    throw FormatException('Respons bootstrap tidak berisi $key yang valid.');
  }
  return value
      .map((item) => _readObjectValue(item, '$key item'))
      .toList(growable: false);
}
