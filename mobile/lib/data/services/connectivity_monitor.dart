import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

enum ConnectivityStatus { unknown, online, offline }

abstract interface class ConnectivityMonitor {
  Future<ConnectivityStatus> currentStatus();
  Stream<ConnectivityStatus> get statusChanges;
}

class PlatformConnectivityMonitor implements ConnectivityMonitor {
  static const _methodChannel = MethodChannel(
    'com.medicare.mobile/connectivity',
  );
  static const _eventChannel = EventChannel(
    'com.medicare.mobile/connectivity_events',
  );

  bool get _isAndroid =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  @override
  Future<ConnectivityStatus> currentStatus() async {
    if (!_isAndroid) return ConnectivityStatus.unknown;
    return _parseStatus(
      await _methodChannel.invokeMethod<String>('getConnectivityStatus'),
    );
  }

  @override
  Stream<ConnectivityStatus> get statusChanges {
    if (!_isAndroid) return const Stream<ConnectivityStatus>.empty();
    return _eventChannel.receiveBroadcastStream().map(_parseStatus);
  }

  ConnectivityStatus _parseStatus(Object? value) => switch (value) {
    'online' => ConnectivityStatus.online,
    'offline' => ConnectivityStatus.offline,
    _ => throw FormatException('Status koneksi Android tidak valid: $value'),
  };
}

class ConnectivityStatusController extends ChangeNotifier {
  ConnectivityStatusController(this._monitor);

  final ConnectivityMonitor _monitor;
  StreamSubscription<ConnectivityStatus>? _subscription;
  ConnectivityStatus _status = ConnectivityStatus.unknown;
  Object? _error;
  bool _started = false;
  bool _monitorUnavailable = false;

  ConnectivityStatus get status => _status;
  Object? get error => _error;

  Future<void> start() async {
    if (_started) return;
    _started = true;
    _subscription = _monitor.statusChanges.listen(
      _updateStatus,
      onError: _handleMonitorError,
    );
    await refresh();
  }

  Future<void> refresh() async {
    if (_monitorUnavailable) return;
    try {
      _updateStatus(await _monitor.currentStatus());
    } on MissingPluginException {
      _monitorUnavailable = true;
      _updateStatus(ConnectivityStatus.unknown);
    } on PlatformException catch (error) {
      _setError(error);
    } on FormatException catch (error) {
      _setError(error);
    }
  }

  void _updateStatus(ConnectivityStatus value) {
    if (_status == value && _error == null) return;
    _status = value;
    _error = null;
    notifyListeners();
  }

  void _handleMonitorError(Object error, StackTrace stackTrace) {
    if (error is MissingPluginException) {
      _monitorUnavailable = true;
      _updateStatus(ConnectivityStatus.unknown);
    } else {
      _setError(error);
    }
  }

  void _setError(Object error) {
    _error = error;
    notifyListeners();
  }

  @override
  void dispose() {
    final subscription = _subscription;
    if (subscription != null) unawaited(subscription.cancel());
    super.dispose();
  }
}
