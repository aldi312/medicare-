import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';

import '../../core/constants/app_colors.dart';
import '../../data/models/dashboard_snapshot.dart';
import '../../data/repositories/consultation_service.dart';
import '../../data/services/consultation_attachment_picker.dart';

class ConsultationCallRoom extends StatefulWidget {
  const ConsultationCallRoom({
    super.key,
    required this.consultationId,
    required this.currentUserId,
    required this.currentUserRole,
    required this.localName,
    required this.remoteName,
    required this.remoteRoleLabel,
    required this.initialMode,
    required this.messagesProvider,
    required this.service,
    required this.attachmentPicker,
    required this.onRefreshMessages,
    this.remotePhotoUrl,
  });

  final String consultationId;
  final String currentUserId;
  final String currentUserRole;
  final String localName;
  final String remoteName;
  final String remoteRoleLabel;
  final String initialMode;
  final List<DashboardJson> Function() messagesProvider;
  final ConsultationService service;
  final ConsultationAttachmentPicker attachmentPicker;
  final Future<void> Function() onRefreshMessages;
  final String? remotePhotoUrl;

  @override
  State<ConsultationCallRoom> createState() => _ConsultationCallRoomState();
}

class _ConsultationCallRoomState extends State<ConsultationCallRoom> {
  final RTCVideoRenderer _localRenderer = RTCVideoRenderer();
  final RTCVideoRenderer _remoteRenderer = RTCVideoRenderer();
  final TextEditingController _messageController = TextEditingController();
  final ScrollController _messageScrollController = ScrollController();
  RTCPeerConnection? _peerConnection;
  MediaStream? _localStream;
  Timer? _signalTimer;
  Timer? _durationTimer;
  int _lastSignalTimestamp = 0;
  int _seconds = 0;
  bool _isPolling = false;
  bool _hasSignalStatus = false;
  bool _localRendererInitialized = false;
  bool _remoteRendererInitialized = false;
  bool _hasLocalMedia = false;
  bool _hasRemoteStream = false;
  bool _remotePeerActive = false;
  bool _turnConfigured = false;
  bool _micOn = true;
  bool _cameraOn = true;
  bool _speakerOn = true;
  bool _showChat = true;
  bool _sendingMessage = false;
  bool _sendingAttachment = false;
  bool _leaving = false;
  bool _connected = false;
  String? _mediaError;
  String? _signalError;
  final List<RTCIceCandidate> _pendingCandidates = [];

  @override
  void initState() {
    super.initState();
    _cameraOn = widget.initialMode == 'video';
    _messageController.addListener(_handleMessageInputChanged);
    unawaited(_initialize());
    _durationTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() => _seconds++);
    });
  }

  Future<void> _initialize() async {
    try {
      await _localRenderer.initialize();
      _localRendererInitialized = true;
      await _remoteRenderer.initialize();
      _remoteRendererInitialized = true;
      if (_leaving) {
        await _disposeMedia();
        return;
      }
      try {
        final stream = await navigator.mediaDevices.getUserMedia({
          'audio': true,
          'video': widget.initialMode == 'video'
              ? {'facingMode': 'user'}
              : false,
        });
        if (_leaving) {
          for (final track in stream.getTracks()) {
            await track.stop();
          }
          await stream.dispose();
          return;
        }
        _localStream = stream;
        await _localRenderer.setSrcObject(stream: stream);
        if (mounted) setState(() => _hasLocalMedia = true);
      } catch (error) {
        if (mounted) {
          setState(() {
            _hasLocalMedia = false;
            _mediaError = 'Akses mikrofon/kamera gagal: $error';
          });
        }
      }

      final peer = await createPeerConnection({
        'iceServers': [
          {'urls': 'stun:stun.l.google.com:19302'},
        ],
      });
      if (_leaving) {
        await peer.close();
        await peer.dispose();
        return;
      }
      _peerConnection = peer;

      final localStream = _localStream;
      if (localStream != null) {
        for (final track in localStream.getTracks()) {
          await peer.addTrack(track, localStream);
        }
      }

      peer.onTrack = (event) {
        if (event.streams.isEmpty) return;
        unawaited(_remoteRenderer.setSrcObject(stream: event.streams.first));
        if (mounted) setState(() => _hasRemoteStream = true);
      };
      peer.onConnectionState = (state) {
        if (!mounted) return;
        setState(() {
          _connected =
              state == RTCPeerConnectionState.RTCPeerConnectionStateConnected;
          if (state == RTCPeerConnectionState.RTCPeerConnectionStateFailed) {
            _signalError = 'Koneksi media WebRTC gagal dibuat.';
          } else if (state ==
              RTCPeerConnectionState.RTCPeerConnectionStateDisconnected) {
            _signalError = 'Koneksi media WebRTC terputus.';
          }
        });
      };
      peer.onIceCandidate = (candidate) {
        final value = candidate.toMap();
        unawaited(_sendSignal('ice', {'candidate': value}));
      };

      await _sendSignal('peer-join', {
        'role': widget.currentUserRole,
        'mode': widget.initialMode,
      });
      if (widget.currentUserRole == 'doctor') {
        await _createAndSendOffer(peer);
      }
      _signalTimer = Timer.periodic(const Duration(milliseconds: 2500), (_) {
        unawaited(_pollSignals());
      });
      await _pollSignals();
    } catch (error) {
      if (mounted) {
        setState(() => _signalError = 'Gagal memulai WebRTC: $error');
      }
    }
  }

  Future<void> _createAndSendOffer(RTCPeerConnection peer) async {
    final offer = await peer.createOffer({
      'offerToReceiveAudio': true,
      'offerToReceiveVideo': true,
    });
    await peer.setLocalDescription(offer);
    await _sendSignal('offer', {'sdp': offer.sdp, 'type': offer.type});
  }

  Future<void> _sendSignal(
    String type, [
    Map<String, Object?> payload = const {},
  ]) async {
    try {
      await widget.service.sendRtcSignal(widget.consultationId, type, payload);
      if (mounted) setState(() => _signalError = null);
    } catch (error) {
      if (mounted) {
        setState(() => _signalError = 'Signaling $type gagal: $error');
      }
    }
  }

  Future<void> _pollSignals() async {
    final peer = _peerConnection;
    if (_isPolling || peer == null || !mounted) return;
    _isPolling = true;
    try {
      final response = await widget.service.getRtcSignals(
        widget.consultationId,
        since: _lastSignalTimestamp,
      );
      final signals = response['signals'];
      if (signals is! List) {
        throw const FormatException(
          'Respons signaling tidak berisi daftar sinyal.',
        );
      }
      final serverTimestamp = response['serverTimestamp'];
      if (serverTimestamp is num) {
        _lastSignalTimestamp = serverTimestamp.toInt();
      }
      if (mounted) {
        setState(() {
          _hasSignalStatus = true;
          _remotePeerActive = response['remotePeerActive'] == true;
          _turnConfigured = response['turnConfigured'] == true;
          _signalError = null;
        });
      }

      for (final rawSignal in signals) {
        if (rawSignal is! Map) {
          throw const FormatException('Data sinyal WebRTC tidak valid.');
        }
        final type = rawSignal['type'];
        final payload = rawSignal['payload'];
        if (type is! String || payload is! Map) continue;

        if (type == 'offer' && payload['sdp'] is String) {
          await peer.setRemoteDescription(
            RTCSessionDescription(payload['sdp'] as String, 'offer'),
          );
          await _applyPendingCandidates(peer);
          final answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          await _sendSignal('answer', {'sdp': answer.sdp, 'type': answer.type});
        } else if (type == 'answer' && payload['sdp'] is String) {
          final state = await peer.getSignalingState();
          if (state == RTCSignalingState.RTCSignalingStateHaveLocalOffer) {
            await peer.setRemoteDescription(
              RTCSessionDescription(payload['sdp'] as String, 'answer'),
            );
            await _applyPendingCandidates(peer);
          }
        } else if (type == 'ice' && payload['candidate'] is Map) {
          final candidate = _parseCandidate(payload['candidate'] as Map);
          if (await peer.getRemoteDescription() == null) {
            _pendingCandidates.add(candidate);
          } else {
            await peer.addCandidate(candidate);
          }
        } else if (type == 'peer-join' && widget.currentUserRole == 'doctor') {
          await _createAndSendOffer(peer);
        }
      }
      await widget.onRefreshMessages();
      if (mounted) setState(() {});
    } catch (error) {
      if (mounted) {
        setState(() => _signalError = 'Pembaruan ruang gagal: $error');
      }
    } finally {
      _isPolling = false;
    }
  }

  RTCIceCandidate _parseCandidate(Map candidate) {
    final value = candidate['candidate'];
    final mid = candidate['sdpMid'];
    final lineIndex = candidate['sdpMLineIndex'];
    if (value is! String || (lineIndex != null && lineIndex is! num)) {
      throw const FormatException('Kandidat ICE tidak valid.');
    }
    return RTCIceCandidate(
      value,
      mid is String ? mid : null,
      lineIndex is num ? lineIndex.toInt() : null,
      usernameFragment: candidate['usernameFragment'] is String
          ? candidate['usernameFragment'] as String
          : null,
    );
  }

  Future<void> _applyPendingCandidates(RTCPeerConnection peer) async {
    for (final candidate in _pendingCandidates) {
      await peer.addCandidate(candidate);
    }
    _pendingCandidates.clear();
  }

  Future<void> _toggleMic() async {
    final next = !_micOn;
    for (final track in _localStream?.getAudioTracks() ?? const []) {
      track.enabled = next;
    }
    if (mounted) setState(() => _micOn = next);
  }

  Future<void> _toggleCamera() async {
    final next = !_cameraOn;
    final tracks = _localStream?.getVideoTracks() ?? const [];
    if (tracks.isEmpty && next) {
      _showRoomMessage(
        'Tidak ada aliran kamera untuk diaktifkan.',
        error: true,
      );
      return;
    }
    for (final track in tracks) {
      track.enabled = next;
    }
    if (mounted) setState(() => _cameraOn = next);
  }

  Future<void> _toggleSpeaker() async {
    final next = !_speakerOn;
    try {
      for (final track
          in _remoteRenderer.srcObject?.getAudioTracks() ?? const []) {
        track.enabled = next;
      }
      await Helper.setSpeakerphoneOn(next);
      if (mounted) setState(() => _speakerOn = next);
    } catch (error) {
      _showRoomMessage('Kontrol speaker gagal: $error', error: true);
    }
  }

  Future<void> _switchCamera() async {
    final tracks = _localStream?.getVideoTracks() ?? const [];
    if (tracks.isEmpty) {
      _showRoomMessage('Kamera tidak tersedia pada sesi ini.', error: true);
      return;
    }
    try {
      await Helper.switchCamera(tracks.first, null, _localStream);
      if (mounted) setState(() => _cameraOn = true);
    } catch (error) {
      _showRoomMessage('Gagal mengganti kamera: $error', error: true);
    }
  }

  Future<void> _sendChatMessage() async {
    final text = _messageController.text.trim();
    if (text.isEmpty || _sendingMessage) return;
    setState(() => _sendingMessage = true);
    try {
      await widget.service.sendConsultationMessage(widget.consultationId, {
        'text': text,
      });
      _messageController.clear();
      await widget.onRefreshMessages();
      if (mounted) setState(() {});
      if (_messageScrollController.hasClients) {
        await _messageScrollController.animateTo(
          _messageScrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 180),
          curve: Curves.easeOut,
        );
      }
    } catch (error) {
      _showRoomMessage('Gagal mengirim pesan: $error', error: true);
    } finally {
      if (mounted) setState(() => _sendingMessage = false);
    }
  }

  Future<void> _sendAttachment({required bool document}) async {
    if (_sendingAttachment) return;
    setState(() => _sendingAttachment = true);
    try {
      final attachment = await widget.attachmentPicker.pick(maxBytes: 450000);
      if (attachment == null) return;
      if (attachment.mimeType == 'image/svg+xml' ||
          attachment.name.toLowerCase().endsWith('.svg')) {
        throw const FormatException(
          'Format SVG tidak diizinkan. Gunakan PNG, JPG, WEBP, atau PDF.',
        );
      }
      final isImage = attachment.mimeType.startsWith('image/');
      if ((!document && !isImage) ||
          (!isImage && attachment.mimeType != 'application/pdf')) {
        throw const FormatException('Format lampiran tidak didukung.');
      }
      await widget.service.sendConsultationMessage(widget.consultationId, {
        'text':
            '${document ? 'Dokumen medis' : 'Foto'} dikirim saat Video Call: ${attachment.name}',
        'attachmentName': attachment.name,
        'attachmentType': document ? 'document' : 'image',
        'attachmentUrl': attachment.dataUrl,
      });
      await widget.onRefreshMessages();
      if (mounted) setState(() {});
      _showRoomMessage('"${attachment.name}" terkirim ke ruang konsultasi.');
    } catch (error) {
      _showRoomMessage('Gagal mengirim lampiran: $error', error: true);
    } finally {
      if (mounted) setState(() => _sendingAttachment = false);
    }
  }

  void _showRoomMessage(String message, {bool error = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(message),
          backgroundColor: error ? AppColors.error : AppColors.navy,
        ),
      );
  }

  void _handleMessageInputChanged() {
    if (mounted) setState(() {});
  }

  Future<void> _endCall() async {
    if (_leaving) return;
    _leaving = true;
    _signalTimer?.cancel();
    try {
      await widget.service.leaveRtcSession(widget.consultationId);
    } catch (error) {
      _showRoomMessage(
        'Sesi ditutup, tetapi server gagal mencatat keluar: $error',
      );
    }
    await _disposeMedia();
    if (mounted) Navigator.of(context).pop();
  }

  Future<void> _disposeMedia() async {
    _signalTimer?.cancel();
    _durationTimer?.cancel();
    final failures = <Object>[];
    Future<void> attempt(Future<void> Function() cleanup) async {
      try {
        await cleanup();
      } catch (error) {
        failures.add(error);
      }
    }

    for (final track in _localStream?.getTracks() ?? const []) {
      await attempt(track.stop);
    }
    await attempt(() async {
      await _localStream?.dispose();
    });
    _localStream = null;
    await attempt(() async {
      await _peerConnection?.close();
    });
    await attempt(() async {
      await _peerConnection?.dispose();
    });
    _peerConnection = null;
    if (_localRendererInitialized) {
      await attempt(() => _localRenderer.setSrcObject());
      await attempt(_localRenderer.dispose);
      _localRendererInitialized = false;
    }
    if (_remoteRendererInitialized) {
      await attempt(() => _remoteRenderer.setSrcObject());
      await attempt(_remoteRenderer.dispose);
      _remoteRendererInitialized = false;
    }
    if (failures.isNotEmpty) {
      debugPrint('Pembersihan media konsultasi gagal: $failures');
    }
  }

  String _formatDateTimeId(String value) {
    final date = DateTime.tryParse(value);
    if (date == null) return value;
    final local = date.toLocal();
    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'Mei',
      'Jun',
      'Jul',
      'Agu',
      'Sep',
      'Okt',
      'Nov',
      'Des',
    ];
    final day = local.day.toString();
    final month = months[local.month - 1];
    final year = local.year.toString();
    final hour = local.hour.toString().padLeft(2, '0');
    final minute = local.minute.toString().padLeft(2, '0');
    return '$day $month $year $hour.$minute';
  }

  Future<void> _leaveOnDispose() async {
    try {
      await widget.service.leaveRtcSession(widget.consultationId);
    } catch (error) {
      debugPrint('Pencatatan keluar sesi konsultasi gagal: $error');
    }
    await _disposeMedia();
  }

  @override
  void dispose() {
    _signalTimer?.cancel();
    _durationTimer?.cancel();
    _messageController.removeListener(_handleMessageInputChanged);
    _messageController.dispose();
    _messageScrollController.dispose();
    if (!_leaving) {
      _leaving = true;
      unawaited(_leaveOnDispose());
    }
    super.dispose();
  }

  String get _statusText {
    if (_connected) return 'WebRTC Peer-to-Peer Terhubung';
    if (!_hasSignalStatus) return 'Menghubungkan ke server signaling...';
    if (_remotePeerActive) return 'Signaling aktif · Menyambungkan media';
    if (_turnConfigured) return 'Menunggu pihak lawan bergabung';
    return 'Menunggu pihak lawan · TURN eksternal belum dikonfigurasi';
  }

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    final wide = width >= 850;
    return Scaffold(
      backgroundColor: const Color(0xFF0D222E),
      body: SafeArea(
        child: Column(
          children: [
            _buildHeader(wide),
            if (_mediaError != null || _signalError != null)
              _buildErrorBanner(),
            Expanded(
              child: wide
                  ? Row(
                      children: [
                        Expanded(child: _buildVideoStage(wide: true)),
                        if (_showChat)
                          SizedBox(width: 350, child: _buildChatPanel()),
                      ],
                    )
                  : Column(
                      children: [
                        Expanded(child: _buildVideoStage(wide: false)),
                        if (_showChat)
                          SizedBox(
                            height: MediaQuery.sizeOf(context).height * .31,
                            child: _buildChatPanel(),
                          ),
                      ],
                    ),
            ),
            _buildControlDock(wide),
          ],
        ),
      ),
    );
  }

  Widget _buildHeader(bool wide) {
    return Container(
      padding: EdgeInsets.symmetric(horizontal: wide ? 24 : 14, vertical: 12),
      decoration: const BoxDecoration(
        color: Color(0xFF173B4D),
        border: Border(bottom: BorderSide(color: Color(0x33FFFFFF))),
      ),
      child: Row(
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: AppColors.primary,
              borderRadius: BorderRadius.circular(12),
            ),
            child: const Icon(Icons.videocam_outlined, color: Colors.white),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Ruang Konsultasi Video MediCare+',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: Colors.white,
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  _statusText,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: Color(0xFF13B8A6),
                    fontSize: 11,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          _timerBadge(),
          const SizedBox(width: 8),
          TextButton.icon(
            onPressed: () => setState(() => _showChat = !_showChat),
            style: TextButton.styleFrom(
              foregroundColor: Colors.white,
              backgroundColor: _showChat
                  ? AppColors.primary
                  : Colors.white.withValues(alpha: .1),
            ),
            icon: const Icon(Icons.chat_outlined, size: 17),
            label: Text(wide ? 'Chat & Dokumen' : ''),
          ),
        ],
      ),
    );
  }

  Widget _timerBadge() {
    final minutes = (_seconds ~/ 60).toString().padLeft(2, '0');
    final seconds = (_seconds % 60).toString().padLeft(2, '0');
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
      decoration: BoxDecoration(
        color: Colors.black.withValues(alpha: .3),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Text(
        '$minutes:$seconds',
        style: const TextStyle(
          color: Colors.white,
          fontSize: 12,
          fontFeatures: [FontFeature.tabularFigures()],
        ),
      ),
    );
  }

  Widget _buildErrorBanner() {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      color: const Color(0xFF7F1D1D),
      child: Text(
        [_mediaError, _signalError].whereType<String>().join('\n'),
        style: const TextStyle(color: Colors.white, fontSize: 11),
      ),
    );
  }

  Widget _buildVideoStage({required bool wide}) {
    return Padding(
      padding: EdgeInsets.all(wide ? 20 : 10),
      child: Column(
        children: [
          Expanded(
            child: wide
                ? Row(
                    children: [
                      Expanded(child: _participantPanel(remote: true)),
                      const SizedBox(width: 14),
                      Expanded(child: _participantPanel(remote: false)),
                    ],
                  )
                : Column(
                    children: [
                      Expanded(child: _participantPanel(remote: true)),
                      const SizedBox(height: 10),
                      Expanded(child: _participantPanel(remote: false)),
                    ],
                  ),
          ),
          if (!wide) const SizedBox(height: 4),
        ],
      ),
    );
  }

  Widget _participantPanel({required bool remote}) {
    final hasStream = remote ? _hasRemoteStream : _hasLocalMedia && _cameraOn;
    final name = remote ? widget.remoteName : widget.localName;
    final role = remote
        ? widget.remoteRoleLabel
        : (widget.currentUserRole == 'doctor' ? 'Dokter' : 'Pasien');
    final streamLabel = remote
        ? '$role: $name'
        : 'Anda ($role) · ${_micOn ? 'Mic Aktif' : 'Mic Dibisukan'}';
    return ClipRRect(
      borderRadius: BorderRadius.circular(24),
      child: Stack(
        fit: StackFit.expand,
        children: [
          ColoredBox(
            color: remote ? const Color(0xFF173B4D) : const Color(0xFF132F3E),
          ),
          if (hasStream)
            RTCVideoView(
              remote ? _remoteRenderer : _localRenderer,
              objectFit: RTCVideoViewObjectFit.RTCVideoViewObjectFitCover,
              mirror: !remote,
            )
          else
            Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  _avatar(remote ? widget.remotePhotoUrl : null, name),
                  const SizedBox(height: 8),
                  Text(
                    remote ? name : '$name (Anda)',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    remote
                        ? role
                        : !_cameraOn
                        ? 'Kamera dimatikan'
                        : 'Menunggu aliran kamera',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: Color(0xFFA8BBC4),
                      fontSize: 11,
                    ),
                  ),
                  if (remote && !_hasRemoteStream) ...[
                    const SizedBox(height: 6),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 14),
                      child: Text(
                        _remotePeerActive
                            ? 'Pihak lawan hadir. Menunggu aliran media...'
                            : 'Menunggu peserta lain membuka ruang panggilan.',
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          color: Color(0xFFA8BBC4),
                          fontSize: 10,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          Positioned(
            left: 10,
            bottom: 10,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(
                color: Colors.black.withValues(alpha: .55),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(
                streamLabel,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 10,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _avatar(String? photoUrl, String name) {
    final initials = name.trim().isEmpty
        ? '?'
        : name
              .trim()
              .split(RegExp(r'\s+'))
              .take(2)
              .map((part) => part.characters.first.toUpperCase())
              .join();
    return CircleAvatar(
      radius: 34,
      backgroundColor: AppColors.primary,
      backgroundImage: photoUrl == null || photoUrl.isEmpty
          ? null
          : NetworkImage(photoUrl),
      child: photoUrl == null || photoUrl.isEmpty
          ? Text(
              initials,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 24,
                fontWeight: FontWeight.w700,
              ),
            )
          : null,
    );
  }

  Widget _buildControlDock(bool wide) {
    return Padding(
      padding: EdgeInsets.fromLTRB(10, 4, 10, wide ? 14 : 8),
      child: Wrap(
        alignment: WrapAlignment.center,
        spacing: 8,
        runSpacing: 8,
        children: [
          _controlButton(
            icon: _micOn ? Icons.mic_outlined : Icons.mic_off_outlined,
            label: _micOn ? 'Mute Mic' : 'Unmute',
            active: !_micOn,
            onPressed: _toggleMic,
          ),
          _controlButton(
            icon: _cameraOn
                ? Icons.videocam_outlined
                : Icons.videocam_off_outlined,
            label: _cameraOn ? 'Kamera On' : 'Kamera Off',
            active: !_cameraOn,
            onPressed: _toggleCamera,
          ),
          _controlButton(
            icon: Icons.cameraswitch_outlined,
            label: 'Switch Kamera',
            onPressed: _switchCamera,
          ),
          _controlButton(
            icon: _speakerOn ? Icons.volume_up_outlined : Icons.volume_off,
            label: _speakerOn ? 'Speaker On' : 'Speaker Off',
            active: !_speakerOn,
            onPressed: _toggleSpeaker,
          ),
          FilledButton.icon(
            onPressed: _endCall,
            style: FilledButton.styleFrom(
              backgroundColor: const Color(0xFFDC2626),
              foregroundColor: Colors.white,
              minimumSize: const Size(0, 46),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
              ),
            ),
            icon: const Icon(Icons.call_end, size: 18),
            label: const Text('Akhiri Panggilan'),
          ),
        ],
      ),
    );
  }

  Widget _controlButton({
    required IconData icon,
    required String label,
    required Future<void> Function() onPressed,
    bool active = false,
  }) {
    return FilledButton.icon(
      onPressed: () => unawaited(onPressed()),
      style: FilledButton.styleFrom(
        backgroundColor: active
            ? const Color(0xFFDC2626)
            : Colors.white.withValues(alpha: .14),
        foregroundColor: Colors.white,
        minimumSize: const Size(0, 46),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      ),
      icon: Icon(icon, size: 17),
      label: Text(label, style: const TextStyle(fontSize: 11)),
    );
  }

  Widget _buildChatPanel() {
    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(left: BorderSide(color: Color(0xFFE2E8F0))),
      ),
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            child: Row(
              children: [
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Chat & Dokumen Selama Panggilan',
                        style: TextStyle(
                          color: Color(0xFF173B4D),
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      SizedBox(height: 3),
                      Text(
                        'Pesan langsung tersimpan ke sesi medis',
                        style: TextStyle(
                          color: Color(0xFF81909D),
                          fontSize: 10,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: 'Tutup chat',
                  onPressed: () => setState(() => _showChat = false),
                  icon: const Icon(Icons.close, size: 18),
                ),
              ],
            ),
          ),
          const Divider(height: 1),
          Expanded(
            child: ListView(
              controller: _messageScrollController,
              padding: const EdgeInsets.all(12),
              children: [
                for (final message in widget.messagesProvider())
                  _chatMessage(message),
              ],
            ),
          ),
          const Divider(height: 1),
          Padding(
            padding: const EdgeInsets.all(9),
            child: Row(
              children: [
                _attachmentButton(
                  tooltip: 'Unggah foto keluhan',
                  icon: Icons.image_outlined,
                  onPressed: _sendingAttachment
                      ? null
                      : () => _sendAttachment(document: false),
                ),
                const SizedBox(width: 5),
                _attachmentButton(
                  tooltip: 'Unggah dokumen medis (PDF/Gambar)',
                  icon: Icons.description_outlined,
                  onPressed: _sendingAttachment
                      ? null
                      : () => _sendAttachment(document: true),
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: TextField(
                    controller: _messageController,
                    onSubmitted: (_) => _sendChatMessage(),
                    decoration: const InputDecoration(
                      hintText: 'Ketik pesan...',
                      isDense: true,
                    ),
                  ),
                ),
                const SizedBox(width: 5),
                IconButton.filled(
                  tooltip: 'Kirim pesan',
                  onPressed:
                      _sendingMessage || _messageController.text.trim().isEmpty
                      ? null
                      : _sendChatMessage,
                  style: IconButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    foregroundColor: Colors.white,
                  ),
                  icon: _sendingMessage
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : const Icon(Icons.send, size: 16),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _attachmentButton({
    required String tooltip,
    required IconData icon,
    required VoidCallback? onPressed,
  }) {
    return IconButton(
      tooltip: tooltip,
      onPressed: onPressed,
      style: IconButton.styleFrom(
        backgroundColor: const Color(0xFFF5F8FC),
        foregroundColor: const Color(0xFF173B4D),
        minimumSize: const Size(36, 36),
        padding: EdgeInsets.zero,
      ),
      icon: Icon(icon, size: 17),
    );
  }

  Widget _chatMessage(DashboardJson message) {
    final isMe = message['senderId'] == widget.currentUserId;
    final attachmentUrl = message['attachmentUrl'] is String
        ? message['attachmentUrl'] as String
        : '';
    final attachmentName = message['attachmentName'] is String
        ? message['attachmentName'] as String
        : '';
    final attachmentType = message['attachmentType'];
    final text = message['text'] is String ? message['text'] as String : '';
    final senderName = message['senderName'] is String
        ? message['senderName'] as String
        : '';
    final createdAt = message['createdAt'] is String
        ? message['createdAt'] as String
        : '';
    return Align(
      alignment: isMe ? Alignment.centerRight : Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 300),
        child: Padding(
          padding: const EdgeInsets.only(bottom: 9),
          child: Column(
            crossAxisAlignment: isMe
                ? CrossAxisAlignment.end
                : CrossAxisAlignment.start,
            children: [
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: isMe ? AppColors.primary : Colors.white,
                  border: isMe
                      ? null
                      : Border.all(color: const Color(0xFFDCE3EA)),
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      senderName,
                      style: TextStyle(
                        color: isMe ? Colors.white70 : const Color(0xFF81909D),
                        fontSize: 10,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (attachmentUrl.isNotEmpty && attachmentType == 'image')
                      _attachmentImage(attachmentUrl, attachmentName),
                    if (attachmentName.isNotEmpty &&
                        attachmentType == 'document')
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 4),
                        child: Text(
                          '▤  $attachmentName',
                          style: TextStyle(
                            color: isMe ? Colors.white : AppColors.navy,
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            decoration: TextDecoration.underline,
                          ),
                        ),
                      ),
                    Text(
                      text,
                      style: TextStyle(
                        color: isMe ? Colors.white : AppColors.navy,
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 3),
              Text(
                _formatDateTimeId(createdAt),
                style: const TextStyle(color: Color(0xFF81909D), fontSize: 9),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _attachmentImage(String url, String name) {
    try {
      final commaIndex = url.indexOf(',');
      if (url.startsWith('data:') && commaIndex >= 0) {
        return Padding(
          padding: const EdgeInsets.symmetric(vertical: 5),
          child: Image.memory(
            base64Decode(url.substring(commaIndex + 1)),
            height: 120,
            width: 180,
            fit: BoxFit.cover,
            semanticLabel: name.isEmpty ? 'Lampiran' : name,
            errorBuilder: (_, _, _) => const Icon(Icons.broken_image_outlined),
          ),
        );
      }
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 5),
        child: Image.network(
          url,
          height: 120,
          width: 180,
          fit: BoxFit.cover,
          errorBuilder: (_, _, _) => const Icon(Icons.broken_image_outlined),
        ),
      );
    } catch (_) {
      return const Icon(Icons.broken_image_outlined);
    }
  }
}
