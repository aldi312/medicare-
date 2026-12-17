enum UserRole {
  patient,
  doctor,
  pharmacist,
  admin;

  static UserRole fromJson(Object? value) {
    return switch (value) {
      'patient' => UserRole.patient,
      'doctor' => UserRole.doctor,
      'pharmacist' => UserRole.pharmacist,
      'admin' => UserRole.admin,
      _ => throw FormatException('Peran pengguna tidak valid: $value'),
    };
  }
}

class AuthUser {
  const AuthUser({
    required this.id,
    required this.fullName,
    required this.email,
    required this.role,
  });

  final String id;
  final String fullName;
  final String email;
  final UserRole role;

  factory AuthUser.fromJson(Map<String, dynamic> json) {
    return AuthUser(
      id: _requiredString(json, 'id'),
      fullName: _requiredString(json, 'fullName'),
      email: _requiredString(json, 'email'),
      role: UserRole.fromJson(json['role']),
    );
  }
}

class AuthSession {
  const AuthSession({required this.token, required this.user});

  final String token;
  final AuthUser user;

  factory AuthSession.fromJson(Map<String, dynamic> json) {
    final userJson = json['user'];
    if (userJson is! Map<String, dynamic>) {
      throw const FormatException('Respons sesi tidak berisi data pengguna.');
    }

    return AuthSession(
      token: _requiredString(json, 'token'),
      user: AuthUser.fromJson(userJson),
    );
  }
}

class GoogleStatus {
  const GoogleStatus({required this.configured, required this.message});

  final bool configured;
  final String message;

  factory GoogleStatus.fromJson(Map<String, dynamic> json) {
    return GoogleStatus(
      configured: json['configured'] == true,
      message: _requiredString(json, 'message'),
    );
  }
}

class StaffStatus {
  const StaffStatus({
    required this.envConfigured,
    required this.claimed,
    required this.requiresClaim,
  });

  final bool envConfigured;
  final bool claimed;
  final bool requiresClaim;

  factory StaffStatus.fromJson(Map<String, dynamic> json) {
    return StaffStatus(
      envConfigured: json['envConfigured'] == true,
      claimed: json['claimed'] == true,
      requiresClaim: json['requiresClaim'] == true,
    );
  }
}

String _requiredString(Map<String, dynamic> json, String key) {
  final value = json[key];
  if (value is! String || value.isEmpty) {
    throw FormatException('Respons tidak berisi $key yang valid.');
  }
  return value;
}
