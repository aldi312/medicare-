import 'dart:async';
import 'dart:convert';
import 'dart:io';

class ApiException implements Exception {
  const ApiException(this.message, this.statusCode, this.data);

  final String message;
  final int statusCode;
  final Map<String, dynamic> data;

  @override
  String toString() => message;
}

class ApiResponse {
  const ApiResponse({required this.statusCode, required this.body});

  final int statusCode;
  final String body;
}

abstract interface class ApiTransport {
  Future<ApiResponse> send({
    required Uri uri,
    required String method,
    required Map<String, String> headers,
    String? body,
  });
}

class IoApiTransport implements ApiTransport {
  IoApiTransport() : _client = HttpClient() {
    _client.connectionTimeout = const Duration(seconds: 15);
  }

  static const _responseTimeout = Duration(seconds: 30);
  final HttpClient _client;

  @override
  Future<ApiResponse> send({
    required Uri uri,
    required String method,
    required Map<String, String> headers,
    String? body,
  }) async {
    HttpClientRequest? request;
    try {
      request = await _client.openUrl(method, uri);
      headers.forEach((name, value) => request!.headers.set(name, value));
      if (body != null) request.write(body);

      final response = await request.close().timeout(_responseTimeout);
      final responseBody = await utf8.decoder
          .bind(response)
          .join()
          .timeout(_responseTimeout);
      return ApiResponse(statusCode: response.statusCode, body: responseBody);
    } on TimeoutException {
      request?.abort();
      throw TimeoutException(
        'Waktu tunggu server MediCare+ habis. Periksa koneksi lalu coba lagi.',
      );
    }
  }

  void close() {
    _client.close();
  }
}

class ApiClient {
  ApiClient({String? baseUrl, ApiTransport? transport})
    : _baseUrl = (baseUrl ?? _apiBaseUrl).replaceFirst(RegExp(r'/+$'), ''),
      _transport = transport ?? IoApiTransport();

  static const _apiBaseUrl = String.fromEnvironment('API_BASE_URL');

  final String _baseUrl;
  final ApiTransport _transport;
  String? _authToken;

  void setAuthToken(String? token) {
    _authToken = token;
  }

  void close() {
    final transport = _transport;
    if (transport is IoApiTransport) transport.close();
  }

  Future<Map<String, dynamic>> request(
    String path, {
    String method = 'GET',
    Map<String, Object?>? body,
  }) async {
    final response = await _send(path, method: method, body: body);
    final data = _decodeJsonMap(response.body);

    if (response.statusCode < 200 || response.statusCode >= 300) {
      _throwForError(response, data);
    }

    return data;
  }

  Future<String> requestText(String path, {String method = 'GET'}) async {
    final response = await _send(path, method: method);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      _throwForError(response, _decodeJsonMap(response.body));
    }
    return response.body;
  }

  Future<ApiResponse> _send(
    String path, {
    required String method,
    Map<String, Object?>? body,
  }) async {
    final uri = _resolveUri(path);
    final headers = <String, String>{'Content-Type': 'application/json'};
    final token = _authToken;
    if (token != null) headers['Authorization'] = 'Bearer $token';

    return _transport.send(
      uri: uri,
      method: method,
      headers: headers,
      body: body == null ? null : jsonEncode(body),
    );
  }

  Map<String, dynamic> _decodeJsonMap(String body) {
    Map<String, dynamic> data = {};
    if (body.isNotEmpty) {
      try {
        final decoded = jsonDecode(body);
        if (decoded is Map<String, dynamic>) data = decoded;
      } on FormatException {
        data = {};
      }
    }
    return data;
  }

  Never _throwForError(ApiResponse response, Map<String, dynamic> data) {
    final error = data['error'];
    throw ApiException(
      error is String ? error : 'Terjadi kesalahan (${response.statusCode}).',
      response.statusCode,
      data,
    );
  }

  Uri _resolveUri(String path) {
    if (_baseUrl.isEmpty) {
      throw const ApiException(
        'API_BASE_URL belum diatur. Jalankan dengan --dart-define=API_BASE_URL=https://alamat-server.',
        0,
        {},
      );
    }

    final uri = Uri.tryParse('$_baseUrl$path');
    if (uri == null ||
        !uri.hasAuthority ||
        (uri.scheme != 'http' && uri.scheme != 'https')) {
      throw const ApiException(
        'API_BASE_URL harus berupa alamat server HTTP atau HTTPS yang valid.',
        0,
        {},
      );
    }
    return uri;
  }
}
