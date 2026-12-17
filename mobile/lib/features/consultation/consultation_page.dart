import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../core/navigation/app_navigation.dart';
import '../../data/models/dashboard_snapshot.dart';
import '../../data/repositories/consultation_service.dart';
import '../../data/services/consultation_attachment_picker.dart';
import '../../features/auth/auth_controller.dart';
import 'consultation_call_room.dart';

class ConsultationPage extends StatefulWidget {
  const ConsultationPage({
    super.key,
    required this.snapshot,
    required this.authController,
    required this.attachmentPicker,
    required this.onRefresh,
  });

  final DashboardSnapshot snapshot;
  final AuthController authController;
  final ConsultationAttachmentPicker attachmentPicker;
  final Future<void> Function() onRefresh;

  @override
  State<ConsultationPage> createState() => _ConsultationPageState();
}

class _ConsultationPageState extends State<ConsultationPage> {
  static const _tabIds = ['cari', 'ruang', 'riwayat'];
  static const _tabLabels = [
    'Cari Dokter',
    'Ruang Konsultasi',
    'Riwayat & Ulasan',
  ];

  final _bookingFormKey = GlobalKey<FormState>();
  final _reviewFormKey = GlobalKey<FormState>();
  final _complaintController = TextEditingController();
  final _chatController = TextEditingController();
  final _reviewController = TextEditingController();
  final _searchController = TextEditingController();

  String _subTab = 'cari';
  String _search = '';
  String _specialty = 'Semua';
  int _maxFee = 250000;
  double _minRating = 0;
  bool _onlineOnly = false;
  DashboardJson? _selectedDoctor;
  String _channel = 'video';
  late String _scheduledDate;
  String _scheduledTime = '14:00';
  String _paymentMethod = 'QRIS';
  String _familyMemberId = '';
  String _bookingAttachmentName = '';
  bool _requestApproval = false;
  bool _bookingLoading = false;
  String _bookingError = '';
  String? _activeAppointmentId;
  bool _sendingMessage = false;
  bool _sendingAttachment = false;
  DashboardJson? _reviewTarget;
  int _reviewRating = 5;
  bool _reviewSubmitting = false;
  Timer? _pollTimer;
  bool _pollInProgress = false;

  @override
  void initState() {
    super.initState();
    _scheduledDate = DateTime.now().toUtc().toIso8601String().substring(0, 10);
    _chatController.addListener(_handleChatInputChanged);
    final context = AppNavigation.consumeConsultationContext();
    _specialty = context.consultationSpecialtyFilter ?? 'Semua';
    final doctorId = context.selectedDoctorId;
    if (doctorId != null) {
      _selectedDoctor = _findById(widget.snapshot.doctors, doctorId);
    }
    _syncPoller();
  }

  @override
  void didUpdateWidget(covariant ConsultationPage oldWidget) {
    super.didUpdateWidget(oldWidget);
    _syncPoller();
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _chatController.removeListener(_handleChatInputChanged);
    _complaintController.dispose();
    _chatController.dispose();
    _reviewController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  List<DashboardJson> get _specialties => widget.snapshot.specialties;
  List<DashboardJson> get _appointments => widget.snapshot.appointments;
  List<DashboardJson> get _activeAppointments => _appointments
      .where(
        (appointment) =>
            _string(appointment, 'status') == 'Terkonfirmasi' ||
            _string(appointment, 'status') == 'Berlangsung',
      )
      .toList(growable: false);

  DashboardJson? get _selectedAppointment {
    final appointments = _activeAppointments;
    for (final appointment in appointments) {
      if (appointment['id'] == _activeAppointmentId) return appointment;
    }
    return appointments.isEmpty ? null : appointments.first;
  }

  DashboardJson? get _activeConsultation {
    final appointmentId = _selectedAppointment?['id'];
    if (appointmentId == null) return null;
    final consultation = _findByValue(
      widget.snapshot.consultations,
      'appointmentId',
      appointmentId,
    );
    return consultation?['status'] == 'active' ? consultation : null;
  }

  DashboardJson? get _activeDoctor {
    final doctorId = _selectedAppointment?['doctorId'];
    if (doctorId == null) return null;
    return _findById(widget.snapshot.doctors, doctorId.toString());
  }

  List<DashboardJson> get _roomMessages {
    final consultationId = _activeConsultation?['id'];
    if (consultationId == null) return const [];
    return widget.snapshot.chatMessages
        .where((message) => message['consultationId'] == consultationId)
        .toList(growable: false);
  }

  List<DashboardJson> get _filteredDoctors {
    final query = _search.trim().toLowerCase();
    return widget.snapshot.doctors
        .where((doctor) {
          final doctorSpecialty = _string(doctor, 'specialtyName');
          if (_specialty != 'Semua' && doctorSpecialty != _specialty) {
            return false;
          }
          if (_number(doctor['fee']) > _maxFee) return false;
          if (_number(doctor['rating']) < _minRating) return false;
          if (_onlineOnly && doctor['isOnline'] != true) return false;
          if (query.isNotEmpty &&
              !_string(doctor, 'fullName').toLowerCase().contains(query) &&
              doctorSpecialty.toLowerCase().contains(query) == false &&
              !_string(doctor, 'hospitalName').toLowerCase().contains(query)) {
            return false;
          }
          return true;
        })
        .toList(growable: false);
  }

  void _syncPoller() {
    final shouldPoll = _subTab == 'ruang' && _activeConsultation != null;
    if (shouldPoll && _pollTimer == null) {
      _pollTimer = Timer.periodic(const Duration(seconds: 6), (_) {
        if (_pollInProgress || !mounted) return;
        _pollInProgress = true;
        widget.authController
            .refreshDashboardSnapshot()
            .catchError((Object error) {
              debugPrint('Refresh ruang konsultasi gagal: $error');
            })
            .whenComplete(() {
              _pollInProgress = false;
            });
      });
    } else if (!shouldPoll) {
      _pollTimer?.cancel();
      _pollTimer = null;
    }
  }

  ConsultationService _requireService() {
    final service = widget.authController.consultationService;
    if (service == null) {
      throw StateError('Layanan konsultasi belum tersedia pada sesi ini.');
    }
    return service;
  }

  void _notify(String message, {bool error = false}) {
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

  void _handleChatInputChanged() {
    if (mounted) setState(() {});
  }

  Future<void> _bookAppointment() async {
    if (_bookingLoading || !_bookingFormKey.currentState!.validate()) return;
    final doctor = _selectedDoctor;
    if (doctor == null) return;
    setState(() {
      _bookingLoading = true;
      _bookingError = '';
    });

    try {
      final response = await _requireService().createAppointment({
        'doctorId': _string(doctor, 'id'),
        'channel': _channel,
        'scheduledDate': _scheduledDate,
        'scheduledTime': _scheduledTime,
        'complaint': _complaintController.text,
        if (_bookingAttachmentName.isNotEmpty)
          'attachmentName': _bookingAttachmentName,
        'paymentMethod': _paymentMethod,
        if (_familyMemberId.isNotEmpty) 'familyMemberId': _familyMemberId,
        'requestApproval': _requestApproval,
      });
      final appointment = response['appointment'];
      final appointmentId = appointment is Map
          ? appointment['id']?.toString()
          : null;
      final status = appointment is Map
          ? appointment['status']?.toString()
          : null;
      if (appointmentId == null || appointmentId.isEmpty) {
        throw const FormatException(
          'Respons booking tidak berisi janji konsultasi.',
        );
      }

      await widget.onRefresh();
      if (!mounted) return;
      setState(() {
        _selectedDoctor = null;
        _complaintController.clear();
        _bookingAttachmentName = '';
        _familyMemberId = '';
        _activeAppointmentId = appointmentId;
        _subTab = status == 'Menunggu Konfirmasi' ? 'riwayat' : 'ruang';
      });
      _syncPoller();
      _notify(
        status == 'Menunggu Konfirmasi'
            ? 'Permintaan konsultasi terkirim ke ${_string(doctor, 'fullName')}. Menunggu konfirmasi dokter.'
            : 'Janji konsultasi dengan ${_string(doctor, 'fullName')} berhasil dibuat!',
      );
    } catch (error) {
      if (!mounted) return;
      setState(() => _bookingError = error.toString());
      _notify(error.toString(), error: true);
    } finally {
      if (mounted) setState(() => _bookingLoading = false);
    }
  }

  Future<void> _sendMessage() async {
    final consultation = _activeConsultation;
    final text = _chatController.text.trim();
    if (consultation == null || text.isEmpty || _sendingMessage) return;
    setState(() => _sendingMessage = true);
    try {
      await _requireService().sendConsultationMessage(
        _string(consultation, 'id'),
        {'text': text},
      );
      _chatController.clear();
      await widget.onRefresh();
    } catch (error) {
      _notify(error.toString(), error: true);
    } finally {
      if (mounted) setState(() => _sendingMessage = false);
    }
  }

  Future<void> _sendAttachment({required bool document}) async {
    final consultation = _activeConsultation;
    if (consultation == null || _sendingAttachment) return;
    setState(() => _sendingAttachment = true);
    try {
      final attachment = await widget.attachmentPicker.pick(maxBytes: 450000);
      if (attachment == null) return;
      if (attachment.name.toLowerCase().endsWith('.svg') ||
          attachment.mimeType == 'image/svg+xml') {
        _notify(
          'Format SVG tidak diizinkan demi keamanan. Gunakan PNG, JPG, WEBP, atau PDF.',
          error: true,
        );
        return;
      }
      final isImage = attachment.mimeType.startsWith('image/');
      if (!document && !isImage) {
        _notify(
          'Pilih file gambar untuk mengunggah foto keluhan.',
          error: true,
        );
        return;
      }
      if (!isImage && attachment.mimeType != 'application/pdf') {
        _notify('Format lampiran tidak didukung.', error: true);
        return;
      }
      await _requireService().sendConsultationMessage(
        _string(consultation, 'id'),
        {
          'text': document
              ? 'Mengunggah dokumen medis: ${attachment.name}'
              : 'Mengunggah foto keluhan: ${attachment.name}',
          'attachmentName': attachment.name,
          'attachmentType': document ? 'document' : 'image',
          'attachmentUrl': attachment.dataUrl,
        },
      );
      await widget.onRefresh();
      _notify('Lampiran terkirim ke dokter.');
    } catch (error) {
      _notify(error.toString(), error: true);
    } finally {
      if (mounted) setState(() => _sendingAttachment = false);
    }
  }

  Future<void> _pickBookingAttachment() async {
    try {
      final attachment = await widget.attachmentPicker.pick(maxBytes: 2000000);
      if (attachment == null || !mounted) return;
      if (attachment.mimeType == 'image/svg+xml' ||
          attachment.name.toLowerCase().endsWith('.svg')) {
        _notify('Format SVG tidak didukung demi keamanan.', error: true);
        return;
      }
      setState(() => _bookingAttachmentName = attachment.name);
    } catch (error) {
      _notify(error.toString(), error: true);
    }
  }

  Future<void> _cancelAppointment(DashboardJson appointment) async {
    try {
      await _requireService().updateAppointmentStatus(
        _string(appointment, 'id'),
        'Dibatalkan',
        cancelReason: 'Dibatalkan oleh pasien',
      );
      await widget.onRefresh();
      _notify('Jadwal konsultasi berhasil dibatalkan.');
    } catch (error) {
      _notify(error.toString(), error: true);
    }
  }

  Future<void> _submitReview() async {
    final appointment = _reviewTarget;
    if (appointment == null ||
        _reviewSubmitting ||
        !_reviewFormKey.currentState!.validate()) {
      return;
    }
    setState(() => _reviewSubmitting = true);
    try {
      await _requireService().submitReview({
        'appointmentId': _string(appointment, 'id'),
        'rating': _reviewRating,
        'comment': _reviewController.text,
      });
      if (!mounted) return;
      setState(() {
        _reviewTarget = null;
        _reviewController.clear();
      });
      await widget.onRefresh();
      _notify('Terima kasih atas ulasan Anda!');
    } catch (error) {
      _notify(error.toString(), error: true);
    } finally {
      if (mounted) setState(() => _reviewSubmitting = false);
    }
  }

  Future<void> _chooseDate() async {
    final parsed = DateTime.tryParse(_scheduledDate) ?? DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: parsed,
      firstDate: DateTime(2000),
      lastDate: DateTime(2100),
    );
    if (date != null) {
      setState(() {
        _scheduledDate =
            '${date.year.toString().padLeft(4, '0')}-'
            '${date.month.toString().padLeft(2, '0')}-'
            '${date.day.toString().padLeft(2, '0')}';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    return Stack(
      fit: StackFit.expand,
      children: [
        ListView(
          key: const ValueKey('consultation-page'),
          padding: EdgeInsets.fromLTRB(
            width < 600 ? 16 : 20,
            20,
            width < 600 ? 16 : 20,
            32,
          ),
          children: [
            _buildPageHeader(),
            const SizedBox(height: 16),
            if (_subTab == 'cari') _buildSearchTab(),
            if (_subTab == 'ruang') _buildRoomTab(),
            if (_subTab == 'riwayat') _buildHistoryTab(),
          ],
        ),
        if (_selectedDoctor != null || _reviewTarget != null)
          Positioned.fill(
            child: ColoredBox(
              color: const Color(0x80000000),
              child: Center(
                child: _selectedDoctor != null
                    ? _buildBookingDialog()
                    : _buildReviewDialog(),
              ),
            ),
          ),
      ],
    );
  }

  Widget _buildPageHeader() {
    return LayoutBuilder(
      builder: (context, constraints) {
        final compact = constraints.maxWidth < 640;
        final title = Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Konsultasi Dokter Online',
              style: TextStyle(
                color: AppColors.navy,
                fontSize: compact ? 20 : 24,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 4),
            const Text(
              'Pilih dari 11 spesialisasi medis resmi melalui Chat, Video Call, atau Audio Call',
              style: TextStyle(color: AppColors.muted, fontSize: 13),
            ),
          ],
        );
        final tabs = _buildTabs();
        if (compact) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [title, const SizedBox(height: 12), tabs],
          );
        }
        return Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            Expanded(child: title),
            const SizedBox(width: 12),
            tabs,
          ],
        );
      },
    );
  }

  Widget _buildTabs() {
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: AppColors.border),
        borderRadius: BorderRadius.circular(16),
      ),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          children: List.generate(_tabIds.length, (index) {
            final id = _tabIds[index];
            final selected = _subTab == id;
            final label = index == 1
                ? '${_tabLabels[index]} (${_activeAppointments.length})'
                : _tabLabels[index];
            return Padding(
              padding: EdgeInsets.only(
                right: index == _tabIds.length - 1 ? 0 : 4,
              ),
              child: TextButton(
                key: ValueKey('consultation-tab-$id'),
                onPressed: () {
                  setState(() => _subTab = id);
                  _syncPoller();
                },
                style: TextButton.styleFrom(
                  minimumSize: const Size(0, 38),
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  backgroundColor: selected ? AppColors.primary : Colors.white,
                  foregroundColor: selected ? Colors.white : AppColors.navy,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                  textStyle: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                child: Text(label, maxLines: 1),
              ),
            );
          }),
        ),
      ),
    );
  }

  Widget _buildSearchTab() {
    final doctors = _filteredDoctors;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _buildDoctorFilters(),
        const SizedBox(height: 16),
        if (doctors.isEmpty)
          _emptyState(
            icon: Icons.search,
            title: 'Dokter Tidak Ditemukan',
            description: 'Tidak ada dokter yang sesuai dengan filter spesialisasi, harga, atau rating saat ini.',
            actionLabel: 'Reset Semua Filter',
            onAction: () {
              _searchController.clear();
              setState(() {
                _search = '';
                _specialty = 'Semua';
                _maxFee = 250000;
                _minRating = 0;
                _onlineOnly = false;
              });
            },
          )
        else
          LayoutBuilder(
            builder: (context, constraints) {
              final columns = constraints.maxWidth >= 1024
                  ? 3
                  : constraints.maxWidth >= 640
                  ? 2
                  : 1;
              final gap = 16.0;
              final cardWidth =
                  (constraints.maxWidth - gap * (columns - 1)) / columns;
              return Wrap(
                spacing: gap,
                runSpacing: gap,
                children: [
                  for (final doctor in doctors)
                    SizedBox(width: cardWidth, child: _doctorCard(doctor)),
                ],
              );
            },
          ),
      ],
    );
  }

  Widget _buildDoctorFilters() {
    return _panel(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          LayoutBuilder(
            builder: (context, constraints) {
              final columns = constraints.maxWidth >= 1024
                  ? 4
                  : constraints.maxWidth >= 600
                  ? 2
                  : 1;
              const gap = 12.0;
              final itemWidth =
                  (constraints.maxWidth - gap * (columns - 1)) / columns;
              return Wrap(
                spacing: gap,
                runSpacing: 12,
                children: [
                  SizedBox(
                    width: itemWidth,
                    child: TextField(
                      key: const ValueKey('consultation-doctor-search'),
                      controller: _searchController,
                      onChanged: (value) => setState(() => _search = value),
                      decoration: const InputDecoration(
                        prefixIcon: Icon(Icons.search, size: 18),
                        hintText: 'Cari nama dokter atau rumah sakit...',
                        isDense: true,
                      ),
                    ),
                  ),
                  SizedBox(
                    width: itemWidth,
                    child: DropdownButtonFormField<int>(
                      key: const ValueKey('consultation-max-fee'),
                      initialValue: _maxFee,
                      decoration: const InputDecoration(isDense: true),
                      items: [
                        DropdownMenuItem(
                          value: 250000,
                          child: SizedBox(
                            width: itemWidth - 76,
                            child: Text(
                              'Semua Harga (≤ Rp250rb)',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ),
                        DropdownMenuItem(
                          value: 80000,
                          child: SizedBox(
                            width: itemWidth - 76,
                            child: Text(
                              'Hemat (≤ Rp80rb)',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ),
                        DropdownMenuItem(
                          value: 135000,
                          child: SizedBox(
                            width: itemWidth - 76,
                            child: Text(
                              'Menengah (≤ Rp135rb)',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ),
                        DropdownMenuItem(
                          value: 160000,
                          child: SizedBox(
                            width: itemWidth - 76,
                            child: Text(
                              'Spesialis (≤ Rp160rb)',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ),
                      ],
                      onChanged: (value) {
                        if (value != null) setState(() => _maxFee = value);
                      },
                    ),
                  ),
                  SizedBox(
                    width: itemWidth,
                    child: DropdownButtonFormField<double>(
                      key: const ValueKey('consultation-min-rating'),
                      initialValue: _minRating,
                      decoration: const InputDecoration(isDense: true),
                      items: const [
                        DropdownMenuItem(value: 0, child: Text('Semua Rating')),
                        DropdownMenuItem(
                          value: 4.8,
                          child: Text('Rating 4.8+'),
                        ),
                        DropdownMenuItem(
                          value: 4.9,
                          child: Text('Rating 4.9+'),
                        ),
                      ],
                      onChanged: (value) {
                        if (value != null) setState(() => _minRating = value);
                      },
                    ),
                  ),
                  SizedBox(
                    width: itemWidth,
                    child: OutlinedButton(
                      key: const ValueKey('consultation-online-only'),
                      onPressed: () =>
                          setState(() => _onlineOnly = !_onlineOnly),
                      style: OutlinedButton.styleFrom(
                        backgroundColor: _onlineOnly
                            ? const Color(0xFFECFDF5)
                            : Colors.white,
                        foregroundColor: _onlineOnly
                            ? const Color(0xFF065F46)
                            : AppColors.navy,
                        side: BorderSide(
                          color: _onlineOnly
                              ? const Color(0xFF6EE7B7)
                              : AppColors.border,
                        ),
                        minimumSize: const Size(0, 42),
                      ),
                      child: Text(
                        _onlineOnly
                            ? 'Hanya Dokter Online (Aktif)'
                            : 'Tampilkan Dokter Online Saja',
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                ],
              );
            },
          ),
          const SizedBox(height: 12),
          SizedBox(
            height: 38,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: [
                _specialtyChip('Semua', 'Semua Spesialisasi (11)'),
                for (final specialty in _specialties)
                  _specialtyChip(
                    _string(specialty, 'name'),
                    _string(specialty, 'name'),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _specialtyChip(String value, String label) {
    final selected = _specialty == value;
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: TextButton(
        key: ValueKey('consultation-specialty-$value'),
        onPressed: () => setState(() => _specialty = value),
        style: TextButton.styleFrom(
          minimumSize: const Size(0, 36),
          padding: const EdgeInsets.symmetric(horizontal: 14),
          backgroundColor: selected
              ? (value == 'Semua' ? AppColors.navy : AppColors.primary)
              : AppColors.background,
          foregroundColor: selected ? Colors.white : AppColors.navy,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
        ),
        child: Text(label),
      ),
    );
  }

  Widget _doctorCard(DashboardJson doctor) {
    final status = _string(
      doctor,
      'status',
      fallback: doctor['isOnline'] == true ? 'Available' : 'Offline',
    );
    final statusColor = switch (status) {
      'Available' => const Color(0xFF047857),
      'On Consultation' => AppColors.primary,
      'Busy' => const Color(0xFFD97706),
      _ => AppColors.muted,
    };
    return _panel(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _avatar(
                _string(doctor, 'photoUrl'),
                _string(doctor, 'fullName'),
                size: 54,
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _string(doctor, 'fullName'),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: AppColors.navy,
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      _string(doctor, 'specialtyName'),
                      style: const TextStyle(
                        color: AppColors.primary,
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    Text(
                      '${_string(doctor, 'hospitalName')} · ${_string(doctor, 'city')}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: AppColors.muted,
                        fontSize: 11,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Wrap(
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 4,
            children: [
              const Icon(Icons.star, color: Color(0xFFFBBF24), size: 14),
              Text(
                '${_string(doctor, 'rating')} (${_string(doctor, 'reviewCount')})',
                style: const TextStyle(
                  color: Color(0xFFD97706),
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const Text('·', style: TextStyle(color: AppColors.muted)),
              Text(
                '${_string(doctor, 'experienceYears')} tahun',
                style: const TextStyle(color: AppColors.muted, fontSize: 12),
              ),
              const Text('·', style: TextStyle(color: AppColors.muted)),
              Text(
                status,
                style: TextStyle(
                  color: statusColor,
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            _string(doctor, 'bio'),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              color: AppColors.navy,
              fontSize: 12,
              height: 1.55,
            ),
          ),
          const SizedBox(height: 16),
          const Divider(height: 1, color: Color(0xFFF1F5F9)),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Tarif Sesi',
                      style: TextStyle(color: AppColors.muted, fontSize: 11),
                    ),
                    Text(
                      _rupiah(_number(doctor['fee'])),
                      style: const TextStyle(
                        color: AppColors.navy,
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        fontFeatures: [FontFeature.tabularFigures()],
                      ),
                    ),
                  ],
                ),
              ),
              FilledButton(
                key: ValueKey('consultation-book-${_string(doctor, 'id')}'),
                onPressed: () => _openDoctor(doctor),
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  minimumSize: const Size(0, 42),
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                  textStyle: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                child: const Text('Profil & Booking'),
              ),
            ],
          ),
        ],
      ),
    );
  }

  void _openDoctor(DashboardJson doctor) {
    setState(() {
      _selectedDoctor = doctor;
      _bookingError = '';
    });
  }

  List<String> _doctorTimes(DashboardJson doctor) {
    final schedules = doctor['schedules'];
    if (schedules is List && schedules.isNotEmpty && schedules.first is Map) {
      final times = (schedules.first as Map)['times'];
      if (times is List) {
        final available = times.whereType<String>().toList(growable: false);
        if (available.isNotEmpty) return available;
      }
    }
    return const ['09:00', '14:00', '19:00'];
  }

  Widget _buildRoomTab() {
    final appointments = _activeAppointments;
    return LayoutBuilder(
      builder: (context, constraints) {
        final wide = constraints.maxWidth >= 1024;
        final selector = _buildActiveAppointmentSelector(appointments);
        final room = _buildChatRoom();
        if (!wide) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              selector,
              const SizedBox(height: 16),
              SizedBox(height: 560, child: room),
            ],
          );
        }
        return Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(width: constraints.maxWidth * 0.32, child: selector),
            const SizedBox(width: 20),
            Expanded(child: SizedBox(height: 560, child: room)),
          ],
        );
      },
    );
  }

  Widget _buildActiveAppointmentSelector(List<DashboardJson> appointments) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Padding(
          padding: EdgeInsets.only(bottom: 10),
          child: Text(
            'Jadwal Aktif Anda',
            style: TextStyle(
              color: AppColors.navy,
              fontSize: 14,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
        if (appointments.isEmpty)
          _panel(
            padding: const EdgeInsets.all(24),
            child: Column(
              children: [
                const Text(
                  'Belum ada sesi konsultasi aktif.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: AppColors.muted, fontSize: 13),
                ),
                const SizedBox(height: 12),
                FilledButton(
                  key: const ValueKey('consultation-room-book-doctor'),
                  onPressed: () => setState(() => _subTab = 'cari'),
                  style: _primaryButtonStyle(),
                  child: const Text('Booking Dokter'),
                ),
              ],
            ),
          )
        else
          for (final appointment in appointments)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: _activeAppointmentCard(appointment),
            ),
      ],
    );
  }

  Widget _activeAppointmentCard(DashboardJson appointment) {
    final selected = _selectedAppointment?['id'] == appointment['id'];
    return Material(
      color: selected ? AppColors.ice.withValues(alpha: 0.7) : Colors.white,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        key: ValueKey('consultation-active-${_string(appointment, 'id')}'),
        onTap: () {
          setState(() => _activeAppointmentId = _string(appointment, 'id'));
          _syncPoller();
        },
        borderRadius: BorderRadius.circular(16),
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            border: Border.all(
              color: selected ? AppColors.primary : AppColors.border,
            ),
            borderRadius: BorderRadius.circular(16),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _string(appointment, 'doctorName'),
                          style: const TextStyle(
                            color: AppColors.navy,
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        Text(
                          _string(appointment, 'specialtyName'),
                          style: const TextStyle(
                            color: AppColors.primary,
                            fontSize: 12,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Text(
                    _string(appointment, 'channel').toUpperCase(),
                    style: const TextStyle(
                      color: AppColors.primary,
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                '${_string(appointment, 'scheduledDate')} · ${_string(appointment, 'scheduledTime')} WIB',
                style: const TextStyle(
                  color: AppColors.muted,
                  fontSize: 12,
                  fontFeatures: [FontFeature.tabularFigures()],
                ),
              ),
              const SizedBox(height: 10),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    _string(appointment, 'status'),
                    style: const TextStyle(
                      color: Color(0xFF047857),
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  TextButton(
                    key: ValueKey(
                      'consultation-cancel-${_string(appointment, 'id')}',
                    ),
                    onPressed: () => _cancelAppointment(appointment),
                    style: TextButton.styleFrom(
                      foregroundColor: const Color(0xFFDC2626),
                      minimumSize: const Size(0, 32),
                    ),
                    child: const Text(
                      'Batalkan',
                      style: TextStyle(fontSize: 12),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildChatRoom() {
    final appointment = _selectedAppointment;
    final consultation = _activeConsultation;
    if (appointment == null || consultation == null) {
      return _panel(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(28),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.chat_bubble_outline,
                  color: AppColors.primary,
                  size: 40,
                ),
                const SizedBox(height: 12),
                const Text(
                  'Pilih Sesi Konsultasi',
                  style: TextStyle(
                    color: AppColors.navy,
                    fontSize: 16,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 4),
                const Text(
                  'Anda dapat memilih jadwal aktif di sebelah kiri atau melakukan booking dokter terlebih dahulu.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: AppColors.muted, fontSize: 13),
                ),
              ],
            ),
          ),
        ),
      );
    }

    final messages = _roomMessages;
    final doctor = _activeDoctor;
    return _panel(
      padding: EdgeInsets.zero,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                _avatar(
                  _string(doctor ?? const {}, 'photoUrl'),
                  _string(appointment, 'doctorName'),
                  size: 38,
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _string(appointment, 'doctorName'),
                        style: const TextStyle(
                          color: AppColors.navy,
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      Text(
                        '${_string(appointment, 'specialtyName')} · Sesi ${_string(appointment, 'channel').toUpperCase()}',
                        style: const TextStyle(
                          color: AppColors.muted,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),
                _callAction(Icons.call_outlined, 'Audio Call', mode: 'audio'),
                const SizedBox(width: 6),
                _callAction(
                  Icons.videocam_outlined,
                  'Video Call',
                  mode: 'video',
                ),
              ],
            ),
          ),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            decoration: const BoxDecoration(
              color: Color(0xB3E8F5F7),
              border: Border(
                top: BorderSide(color: Color(0xFFF1F5F9)),
                bottom: BorderSide(color: Color(0xFFF1F5F9)),
              ),
            ),
            child: Text(
              '${_string(appointment, 'familyMemberName').isEmpty ? '' : 'Pasien Keluarga: ${_string(appointment, 'familyMemberName')} · '}Pilih Audio Call atau Video Call untuk memulai konsultasi.',
              style: const TextStyle(color: AppColors.navy, fontSize: 12),
            ),
          ),
          Expanded(
            child: messages.isEmpty
                ? const Center(
                    child: Padding(
                      padding: EdgeInsets.all(24),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.forum_outlined,
                            color: AppColors.primary,
                            size: 32,
                          ),
                          SizedBox(height: 8),
                          Text(
                            'Belum Ada Pesan Konsultasi',
                            style: TextStyle(
                              color: AppColors.navy,
                              fontSize: 14,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          SizedBox(height: 4),
                          Text(
                            'Mulai sapa dokter atau lampirkan foto keluhan serta hasil lab Anda di bawah.',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              color: AppColors.muted,
                              fontSize: 12,
                            ),
                          ),
                        ],
                      ),
                    ),
                  )
                : ListView(
                    key: const ValueKey('consultation-chat-messages'),
                    padding: const EdgeInsets.all(16),
                    children: [
                      for (final message in messages) _chatBubble(message),
                    ],
                  ),
          ),
          const Divider(height: 1, color: Color(0xFFF1F5F9)),
          Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                IconButton(
                  key: const ValueKey('consultation-attach-photo'),
                  tooltip: 'Unggah foto keluhan',
                  onPressed: _sendingAttachment
                      ? null
                      : () => _sendAttachment(document: false),
                  style: IconButton.styleFrom(
                    backgroundColor: AppColors.background,
                    foregroundColor: AppColors.navy,
                    minimumSize: const Size(42, 42),
                  ),
                  icon: const Icon(Icons.image_outlined, size: 18),
                ),
                const SizedBox(width: 6),
                IconButton(
                  key: const ValueKey('consultation-attach-document'),
                  tooltip: 'Unggah dokumen medis (PDF/Gambar)',
                  onPressed: _sendingAttachment
                      ? null
                      : () => _sendAttachment(document: true),
                  style: IconButton.styleFrom(
                    backgroundColor: AppColors.background,
                    foregroundColor: AppColors.navy,
                    minimumSize: const Size(42, 42),
                  ),
                  icon: _sendingAttachment
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.description_outlined, size: 18),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    key: const ValueKey('consultation-chat-input'),
                    controller: _chatController,
                    onSubmitted: (_) => _sendMessage(),
                    decoration: const InputDecoration(
                      hintText: 'Tulis pesan untuk dokter...',
                      isDense: true,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                FilledButton.icon(
                  key: const ValueKey('consultation-send-message'),
                  onPressed:
                      _sendingMessage || _chatController.text.trim().isEmpty
                      ? null
                      : _sendMessage,
                  style: _primaryButtonStyle().copyWith(
                    minimumSize: const WidgetStatePropertyAll(Size(0, 42)),
                    padding: const WidgetStatePropertyAll(
                      EdgeInsets.symmetric(horizontal: 14),
                    ),
                  ),
                  icon: _sendingMessage
                      ? const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : const Icon(Icons.send, size: 16),
                  label: const Text('Kirim'),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _callAction(IconData icon, String label, {required String mode}) {
    return OutlinedButton.icon(
      key: ValueKey(
        'consultation-call-${label.toLowerCase().replaceAll(' ', '-')}',
      ),
      onPressed: () => _openCallRoom(mode),
      icon: Icon(icon, size: 15),
      label: Text(label),
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(0, 40),
        padding: const EdgeInsets.symmetric(horizontal: 10),
        textStyle: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    );
  }

  Future<void> _openCallRoom(String mode) async {
    final appointment = _selectedAppointment;
    final consultation = _activeConsultation;
    if (appointment == null || consultation == null) {
      _notify('Sesi konsultasi aktif tidak ditemukan.', error: true);
      return;
    }

    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (context) => ConsultationCallRoom(
          consultationId: _string(consultation, 'id'),
          currentUserId: widget.snapshot.user.id,
          currentUserRole: widget.snapshot.user.role.name,
          localName: widget.snapshot.user.fullName,
          remoteName: _string(appointment, 'doctorName'),
          remoteRoleLabel: 'Dokter',
          remotePhotoUrl: _string(_activeDoctor ?? const {}, 'photoUrl'),
          initialMode: mode,
          messagesProvider: () => _roomMessages,
          service: _requireService(),
          attachmentPicker: widget.attachmentPicker,
          onRefreshMessages: widget.onRefresh,
        ),
      ),
    );
    if (mounted) await widget.onRefresh();
  }

  Widget _chatBubble(DashboardJson message) {
    final isMe = _string(message, 'senderId') == widget.snapshot.user.id;
    final imageUrl = _string(message, 'attachmentUrl');
    final imageAttachment =
        imageUrl.isNotEmpty && _string(message, 'attachmentType') == 'image';
    final documentAttachment =
        _string(message, 'attachmentName').isNotEmpty &&
        _string(message, 'attachmentType') == 'document';
    return Align(
      alignment: isMe ? Alignment.centerRight : Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 560),
        child: Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Column(
            crossAxisAlignment: isMe
                ? CrossAxisAlignment.end
                : CrossAxisAlignment.start,
            children: [
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: isMe ? AppColors.primary : AppColors.background,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _string(message, 'senderName'),
                      style: TextStyle(
                        color: isMe ? Colors.white70 : AppColors.muted,
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (imageAttachment) ...[
                      const SizedBox(height: 8),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(12),
                        child: Image.memory(
                          _decodeDataUrl(imageUrl),
                          height: 176,
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) => const Text(
                            'Lampiran foto tidak dapat ditampilkan.',
                          ),
                        ),
                      ),
                    ],
                    if (documentAttachment) ...[
                      const SizedBox(height: 6),
                      Row(
                        children: [
                          const Icon(Icons.description_outlined, size: 16),
                          const SizedBox(width: 6),
                          Flexible(
                            child: Text(
                              _string(message, 'attachmentName'),
                              style: const TextStyle(
                                fontSize: 12,
                                decoration: TextDecoration.underline,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                    const SizedBox(height: 4),
                    Text(
                      _string(message, 'text'),
                      style: TextStyle(
                        color: isMe ? Colors.white : AppColors.navy,
                        fontSize: 13,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 3),
              Text(
                _formatDateTime(_string(message, 'createdAt')),
                style: const TextStyle(color: AppColors.muted, fontSize: 10),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildHistoryTab() {
    if (_appointments.isEmpty) {
      return _emptyState(
        icon: Icons.calendar_month_outlined,
        title: 'Belum Ada Riwayat Konsultasi',
        description:
            'Riwayat konsultasi Anda bersama dokter akan tampil di sini.',
        actionLabel: 'Cari Dokter Sekarang',
        onAction: () => setState(() => _subTab = 'cari'),
      );
    }
    return Column(
      children: [
        for (final appointment in _appointments)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: _historyCard(appointment),
          ),
      ],
    );
  }

  Widget _historyCard(DashboardJson appointment) {
    final reviewed = widget.snapshot.reviews.any(
      (review) => review['appointmentId'] == appointment['id'],
    );
    return _panel(
      padding: const EdgeInsets.all(20),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final details = Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: 8,
                children: [
                  Text(
                    _string(appointment, 'specialtyName'),
                    style: const TextStyle(
                      color: AppColors.primary,
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const Text('·', style: TextStyle(color: AppColors.muted)),
                  Text(
                    '${_string(appointment, 'scheduledDate')} ${_string(appointment, 'scheduledTime')}',
                    style: const TextStyle(
                      color: AppColors.muted,
                      fontSize: 12,
                      fontFeatures: [FontFeature.tabularFigures()],
                    ),
                  ),
                  const Text('·', style: TextStyle(color: AppColors.muted)),
                  Text(
                    _string(appointment, 'channel').toUpperCase(),
                    style: const TextStyle(
                      color: AppColors.muted,
                      fontSize: 12,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              Text(
                _string(appointment, 'doctorName'),
                style: const TextStyle(
                  color: AppColors.navy,
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                'Keluhan: ${_string(appointment, 'complaint')}',
                style: const TextStyle(color: AppColors.muted, fontSize: 12),
              ),
            ],
          );
          final actions = Wrap(
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 12,
            runSpacing: 8,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    _string(appointment, 'status'),
                    style: const TextStyle(
                      color: AppColors.navy,
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  Text(
                    _rupiah(_number(appointment['fee'])),
                    style: const TextStyle(
                      color: AppColors.muted,
                      fontSize: 12,
                      fontFeatures: [FontFeature.tabularFigures()],
                    ),
                  ),
                ],
              ),
              if (_string(appointment, 'status') == 'Selesai' && !reviewed)
                TextButton(
                  key: ValueKey(
                    'consultation-review-${_string(appointment, 'id')}',
                  ),
                  onPressed: () {
                    setState(() {
                      _reviewTarget = appointment;
                      _reviewRating = 5;
                    });
                  },
                  style: TextButton.styleFrom(
                    backgroundColor: AppColors.ice,
                    foregroundColor: AppColors.primary,
                    minimumSize: const Size(0, 40),
                  ),
                  child: const Text('Beri Ulasan'),
                ),
              if (reviewed)
                const Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      Icons.check_circle_outline,
                      color: Color(0xFF047857),
                      size: 16,
                    ),
                    SizedBox(width: 4),
                    Text(
                      'Diulas',
                      style: TextStyle(
                        color: Color(0xFF047857),
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
            ],
          );
          if (constraints.maxWidth < 600) {
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [details, const SizedBox(height: 14), actions],
            );
          }
          return Row(
            children: [
              Expanded(child: details),
              const SizedBox(width: 16),
              actions,
            ],
          );
        },
      ),
    );
  }

  Widget _buildBookingDialog() {
    final doctor = _selectedDoctor!;
    final schedules = doctor['schedules'];
    final scheduleText = schedules is List
        ? schedules
              .map((schedule) {
                if (schedule is! Map) return '';
                final times = schedule['times'];
                final timeText = times is List
                    ? times.whereType<String>().join(', ')
                    : '';
                return '${schedule['day'] ?? ''} ($timeText)';
              })
              .where((text) => text.isNotEmpty)
              .join(' | ')
        : '';
    final familyMembers = widget.snapshot.familyMembers;
    return Dialog(
      key: const ValueKey('consultation-booking-dialog'),
      insetPadding: const EdgeInsets.all(16),
      backgroundColor: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxWidth: 672,
          maxHeight: MediaQuery.sizeOf(context).height * 0.9,
        ),
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Form(
            key: _bookingFormKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _avatar(
                      _string(doctor, 'photoUrl'),
                      _string(doctor, 'fullName'),
                      size: 64,
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            _string(doctor, 'fullName'),
                            style: const TextStyle(
                              color: AppColors.navy,
                              fontSize: 18,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          Text(
                            _string(doctor, 'title'),
                            style: const TextStyle(
                              color: AppColors.primary,
                              fontSize: 14,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          const SizedBox(height: 5),
                          Text(
                            '${_string(doctor, 'education')} · STR: ${_string(doctor, 'strNumber')}',
                            style: const TextStyle(
                              color: AppColors.muted,
                              fontSize: 12,
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      key: const ValueKey('consultation-booking-close'),
                      tooltip: 'Tutup profil dokter',
                      onPressed: () => setState(() => _selectedDoctor = null),
                      icon: const Icon(Icons.close),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: AppColors.background,
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _string(doctor, 'bio'),
                        style: const TextStyle(
                          color: AppColors.navy,
                          fontSize: 12,
                          height: 1.5,
                        ),
                      ),
                      const Divider(height: 20),
                      Text(
                        'Praktik: ${_string(doctor, 'hospitalName')} (${_string(doctor, 'city')})',
                        style: const TextStyle(
                          color: AppColors.navy,
                          fontSize: 12,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Jadwal: $scheduleText',
                        style: const TextStyle(
                          color: AppColors.navy,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),
                if (_bookingError.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  _errorNotice(_bookingError),
                ],
                const SizedBox(height: 16),
                _fieldLabel('Metode Konsultasi'),
                const SizedBox(height: 6),
                Row(
                  children: [
                    _channelButton(
                      'chat',
                      'Chat Medis',
                      Icons.chat_bubble_outline,
                    ),
                    const SizedBox(width: 8),
                    _channelButton(
                      'video',
                      'Video Call',
                      Icons.videocam_outlined,
                    ),
                    const SizedBox(width: 8),
                    _channelButton('audio', 'Audio Call', Icons.call_outlined),
                  ],
                ),
                if (familyMembers.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  _fieldLabel('Pasien yang Dikonsultasikan'),
                  const SizedBox(height: 6),
                  DropdownButtonFormField<String>(
                    key: const ValueKey('consultation-family-member'),
                    initialValue: _familyMemberId,
                    isExpanded: true,
                    decoration: const InputDecoration(isDense: true),
                    items: [
                      DropdownMenuItem(
                        value: '',
                        child: Text(
                          'Diri Sendiri (${widget.snapshot.user.fullName})',
                        ),
                      ),
                      for (final member in familyMembers)
                        DropdownMenuItem(
                          value: _string(member, 'id'),
                          child: Text(
                            'Keluarga: ${_string(member, 'fullName')} (${_string(member, 'relationship')})',
                          ),
                        ),
                    ],
                    onChanged: (value) =>
                        setState(() => _familyMemberId = value ?? ''),
                  ),
                ],
                const SizedBox(height: 14),
                LayoutBuilder(
                  builder: (context, constraints) {
                    final half = constraints.maxWidth >= 520;
                    final datePicker = _dateInput();
                    final timePicker = _timeInput(doctor);
                    if (!half) {
                      return Column(
                        children: [
                          datePicker,
                          const SizedBox(height: 12),
                          timePicker,
                        ],
                      );
                    }
                    return Row(
                      children: [
                        Expanded(child: datePicker),
                        const SizedBox(width: 12),
                        Expanded(child: timePicker),
                      ],
                    );
                  },
                ),
                const SizedBox(height: 10),
                CheckboxListTile(
                  key: const ValueKey('consultation-request-approval'),
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                  controlAffinity: ListTileControlAffinity.leading,
                  value: _requestApproval,
                  onChanged: (value) =>
                      setState(() => _requestApproval = value ?? false),
                  title: const Text(
                    'Kirim sebagai Permintaan Jadwal (butuh persetujuan dokter)',
                    style: TextStyle(color: AppColors.navy, fontSize: 12),
                  ),
                ),
                const SizedBox(height: 8),
                _fieldLabel('Keluhan Utama & Riwayat Singkat'),
                const SizedBox(height: 6),
                TextFormField(
                  key: const ValueKey('consultation-complaint'),
                  controller: _complaintController,
                  minLines: 3,
                  maxLines: 3,
                  validator: (value) => value == null || value.trim().isEmpty
                      ? 'Keluhan wajib diisi.'
                      : null,
                  decoration: const InputDecoration(
                    hintText: 'Jelaskan gejala yang dirasakan, durasi, serta obat yang sudah diminum...',
                  ),
                ),
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  key: const ValueKey('consultation-booking-attachment'),
                  onPressed: _pickBookingAttachment,
                  style: OutlinedButton.styleFrom(
                    alignment: Alignment.centerLeft,
                    minimumSize: const Size(0, 42),
                    backgroundColor: AppColors.background,
                    foregroundColor: AppColors.navy,
                    side: const BorderSide(color: AppColors.border),
                  ),
                  icon: const Icon(Icons.description_outlined, size: 16),
                  label: Text(
                    _bookingAttachmentName.isEmpty
                        ? 'Lampirkan Foto Keluhan / Hasil Lab (Opsional)'
                        : 'Dokumen Terlampir: $_bookingAttachmentName',
                    overflow: TextOverflow.ellipsis,
                    maxLines: 1,
                  ),
                ),
                const SizedBox(height: 14),
                LayoutBuilder(
                  builder: (context, constraints) {
                    final method = Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _fieldLabel('Metode Pembayaran (Simulasi)'),
                        const SizedBox(height: 6),
                        DropdownButtonFormField<String>(
                          key: const ValueKey('consultation-payment-method'),
                          initialValue: _paymentMethod,
                          isExpanded: true,
                          decoration: const InputDecoration(isDense: true),
                          items: const [
                            DropdownMenuItem(
                              value: 'QRIS',
                              child: Text(
                                'QRIS Instan',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            DropdownMenuItem(
                              value: 'Virtual Account BCA',
                              child: Text(
                                'Virtual Account BCA',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            DropdownMenuItem(
                              value: 'GoPay / OVO',
                              child: Text(
                                'GoPay / OVO',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            DropdownMenuItem(
                              value: 'Kartu Debit/Kredit',
                              child: Text(
                                'Kartu Debit/Kredit',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          ],
                          onChanged: (value) =>
                              setState(() => _paymentMethod = value ?? 'QRIS'),
                        ),
                      ],
                    );
                    final fee = Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 14,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.ice,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Expanded(
                            child: Text(
                              'Total Tarif',
                              style: TextStyle(
                                color: AppColors.navy,
                                fontSize: 12,
                              ),
                            ),
                          ),
                          Flexible(
                            child: Text(
                              _rupiah(_number(doctor['fee'])),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              textAlign: TextAlign.end,
                              style: const TextStyle(
                                color: AppColors.primary,
                                fontSize: 16,
                                fontWeight: FontWeight.w700,
                                fontFeatures: [FontFeature.tabularFigures()],
                              ),
                            ),
                          ),
                        ],
                      ),
                    );
                    if (constraints.maxWidth < 520) {
                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [method, const SizedBox(height: 12), fee],
                      );
                    }
                    return Row(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Expanded(child: method),
                        const SizedBox(width: 12),
                        Expanded(child: fee),
                      ],
                    );
                  },
                ),
                const SizedBox(height: 16),
                SizedBox(
                  height: 48,
                  child: FilledButton(
                    key: const ValueKey('consultation-confirm-booking'),
                    onPressed: _bookingLoading ? null : _bookAppointment,
                    style: _primaryButtonStyle(),
                    child: _bookingLoading
                        ? const Text('Memproses Booking...')
                        : const Text('Konfirmasi & Masuk Ruang Konsultasi'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _dateInput() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _fieldLabel('Tanggal Konsultasi'),
        const SizedBox(height: 6),
        OutlinedButton.icon(
          key: const ValueKey('consultation-date-picker'),
          onPressed: _chooseDate,
          style: OutlinedButton.styleFrom(
            alignment: Alignment.centerLeft,
            minimumSize: const Size(double.infinity, 42),
            foregroundColor: AppColors.navy,
            side: const BorderSide(color: AppColors.border),
          ),
          icon: const Icon(Icons.calendar_today_outlined, size: 16),
          label: Text(_scheduledDate),
        ),
      ],
    );
  }

  Widget _timeInput(DashboardJson doctor) {
    final times = _doctorTimes(doctor);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _fieldLabel('Pilih Jam'),
        const SizedBox(height: 6),
        DropdownButtonFormField<String>(
          key: const ValueKey('consultation-time-picker'),
          initialValue: times.contains(_scheduledTime) ? _scheduledTime : null,
          isExpanded: true,
          decoration: const InputDecoration(isDense: true),
          items: [
            for (final time in times)
              DropdownMenuItem(value: time, child: Text('$time WIB')),
          ],
          onChanged: (value) =>
              setState(() => _scheduledTime = value ?? times.first),
        ),
      ],
    );
  }

  Widget _channelButton(String channel, String label, IconData icon) {
    final selected = _channel == channel;
    return Expanded(
      child: OutlinedButton.icon(
        key: ValueKey('consultation-channel-$channel'),
        onPressed: () => setState(() => _channel = channel),
        style: OutlinedButton.styleFrom(
          minimumSize: const Size(0, 44),
          padding: const EdgeInsets.symmetric(horizontal: 4),
          backgroundColor: selected ? AppColors.primary : Colors.white,
          foregroundColor: selected ? Colors.white : AppColors.navy,
          side: BorderSide(
            color: selected ? AppColors.primary : AppColors.border,
          ),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          textStyle: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
        ),
        icon: Icon(icon, size: 15),
        label: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis),
      ),
    );
  }

  Widget _buildReviewDialog() {
    final appointment = _reviewTarget!;
    return Dialog(
      key: const ValueKey('consultation-review-dialog'),
      insetPadding: const EdgeInsets.all(16),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 448),
        child: Form(
          key: _reviewFormKey,
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Ulasan untuk ${_string(appointment, 'doctorName')}',
                        style: const TextStyle(
                          color: AppColors.navy,
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    IconButton(
                      key: const ValueKey('consultation-review-close'),
                      onPressed: () => setState(() => _reviewTarget = null),
                      icon: const Icon(Icons.close),
                    ),
                  ],
                ),
                Row(
                  children: [
                    for (var star = 1; star <= 5; star++)
                      IconButton(
                        key: ValueKey('consultation-review-star-$star'),
                        onPressed: () => setState(() => _reviewRating = star),
                        icon: Icon(
                          Icons.star,
                          size: 28,
                          color: star <= _reviewRating
                              ? const Color(0xFFFBBF24)
                              : const Color(0xFFCBD5E1),
                        ),
                      ),
                  ],
                ),
                TextFormField(
                  key: const ValueKey('consultation-review-comment'),
                  controller: _reviewController,
                  minLines: 3,
                  maxLines: 3,
                  validator: (value) => value == null || value.trim().isEmpty
                      ? 'Ulasan wajib diisi.'
                      : null,
                  decoration: const InputDecoration(
                    hintText: 'Bagikan pengalaman konsultasi Anda...',
                  ),
                ),
                const SizedBox(height: 16),
                SizedBox(
                  height: 44,
                  child: FilledButton(
                    key: const ValueKey('consultation-submit-review'),
                    onPressed: _reviewSubmitting ? null : _submitReview,
                    style: _primaryButtonStyle(),
                    child: Text(
                      _reviewSubmitting ? 'Mengirim Ulasan...' : 'Kirim Ulasan',
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _emptyState({
    required IconData icon,
    required String title,
    required String description,
    String? actionLabel,
    VoidCallback? onAction,
  }) {
    return _panel(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 26),
        child: Column(
          children: [
            Icon(icon, color: AppColors.muted, size: 28),
            const SizedBox(height: 8),
            Text(
              title,
              style: const TextStyle(
                color: AppColors.navy,
                fontSize: 15,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              description,
              textAlign: TextAlign.center,
              style: const TextStyle(color: AppColors.muted, fontSize: 12),
            ),
            if (actionLabel != null && onAction != null) ...[
              const SizedBox(height: 12),
              OutlinedButton(
                key: const ValueKey('consultation-empty-action'),
                onPressed: onAction,
                child: Text(actionLabel),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _errorNotice(String message) => Container(
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: const Color(0xFFFFF1F2),
      border: Border.all(color: const Color(0xFFFECACA)),
      borderRadius: BorderRadius.circular(12),
    ),
    child: Text(
      message,
      style: const TextStyle(color: Color(0xFFB91C1C), fontSize: 12),
    ),
  );

  Widget _fieldLabel(String text) => Text(
    text,
    style: const TextStyle(
      color: AppColors.navy,
      fontSize: 12,
      fontWeight: FontWeight.w600,
    ),
  );

  Widget _panel({required Widget child, EdgeInsetsGeometry? padding}) {
    return Container(
      padding: padding ?? const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: AppColors.border),
        borderRadius: BorderRadius.circular(24),
      ),
      child: child,
    );
  }

  Widget _avatar(String url, String name, {required double size}) {
    final fallback = CircleAvatar(
      radius: size / 2,
      backgroundColor: AppColors.ice,
      child: Text(
        name.trim().isEmpty ? '?' : name.trim().substring(0, 1).toUpperCase(),
        style: TextStyle(
          color: AppColors.primary,
          fontSize: size * 0.34,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
    if (url.isEmpty) return fallback;
    final uri = Uri.tryParse(url);
    if (uri == null || !uri.hasScheme) return fallback;
    return ClipOval(
      child: Image.network(
        url,
        width: size,
        height: size,
        fit: BoxFit.cover,
        errorBuilder: (_, _, _) => fallback,
      ),
    );
  }

  ButtonStyle _primaryButtonStyle() => FilledButton.styleFrom(
    backgroundColor: AppColors.primary,
    foregroundColor: Colors.white,
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
  );
}

DashboardJson? _findById(List<DashboardJson> records, String id) {
  for (final record in records) {
    if (record['id'] == id) return record;
  }
  return null;
}

DashboardJson? _findByValue(
  List<DashboardJson> records,
  String key,
  Object value,
) {
  for (final record in records) {
    if (record[key] == value) return record;
  }
  return null;
}

String _string(DashboardJson record, String key, {String fallback = ''}) {
  final value = record[key];
  if (value == null || value.toString().isEmpty) return fallback;
  if (value is Map || value is List) return fallback;
  return value.toString();
}

double _number(Object? value) => value is num ? value.toDouble() : 0;

String _rupiah(double amount) {
  final whole = amount.round().toString();
  final grouped = whole.replaceAllMapped(
    RegExp(r'\B(?=(\d{3})+(?!\d))'),
    (_) => '.',
  );
  return 'Rp$grouped';
}

Uint8List _decodeDataUrl(String value) {
  final separator = value.indexOf(',');
  if (separator < 0) {
    throw const FormatException('Lampiran gambar tidak valid.');
  }
  return base64Decode(value.substring(separator + 1));
}

String _formatDateTime(String value) {
  final date = DateTime.tryParse(value);
  if (date == null) return value;
  final local = date.toLocal();
  final day = local.day.toString().padLeft(2, '0');
  final month = local.month.toString().padLeft(2, '0');
  final hour = local.hour.toString().padLeft(2, '0');
  final minute = local.minute.toString().padLeft(2, '0');
  return '$day/$month/${local.year} $hour:$minute';
}
