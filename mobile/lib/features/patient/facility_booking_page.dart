import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../data/models/dashboard_snapshot.dart';
import '../../data/repositories/patient_feature_service.dart';
import 'patient_page_widgets.dart';

class FacilityBookingPage extends StatefulWidget {
  const FacilityBookingPage({
    super.key,
    required this.snapshot,
    required this.service,
    required this.onRefresh,
  });

  final DashboardSnapshot snapshot;
  final PatientFeatureService service;
  final Future<void> Function() onRefresh;

  @override
  State<FacilityBookingPage> createState() => _FacilityBookingPageState();
}

class _FacilityBookingPageState extends State<FacilityBookingPage> {
  final _search = TextEditingController();
  String _type = 'Semua';
  String? _selectedFacilityId;
  String? _error;
  String _date = DateTime.now().toIso8601String().substring(0, 10);
  String _time = '09:00';
  String? _serviceName;
  bool _booking = false;

  List<DashboardJson> get _facilities {
    final query = _search.text.trim().toLowerCase();
    return widget.snapshot.facilities
        .where((facility) {
          if (_type != 'Semua' && facility['type'] != _type) return false;
          return query.isEmpty ||
              patientText(facility['name']).toLowerCase().contains(query) ||
              patientText(facility['city']).toLowerCase().contains(query) ||
              patientText(facility['address']).toLowerCase().contains(query);
        })
        .toList(growable: false);
  }

  DashboardJson? get _selectedFacility {
    for (final facility in widget.snapshot.facilities) {
      if (facility['id'] == _selectedFacilityId) return facility;
    }
    return null;
  }

  Future<void> _chooseDate() async {
    final now = DateTime.now();
    final initial = DateTime.tryParse(_date) ?? now;
    final picked = await showDatePicker(
      context: context,
      initialDate: initial.isBefore(now) ? now : initial,
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: DateTime(now.year + 1),
    );
    if (picked != null) {
      setState(
        () => _date =
            '${picked.year.toString().padLeft(4, '0')}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}',
      );
    }
  }

  Future<void> _book() async {
    final facility = _selectedFacility;
    if (facility == null) return;
    final services = facility['services'] is List
        ? (facility['services'] as List).whereType<String>().toList()
        : <String>[];
    final service = _serviceName ?? (services.isEmpty ? '' : services.first);
    if (service.isEmpty || _date.isEmpty || _time.isEmpty) {
      setState(() => _error = 'Pilih layanan, tanggal, dan jam kunjungan.');
      return;
    }
    setState(() {
      _booking = true;
      _error = null;
    });
    try {
      final response = await widget.service.bookFacility({
        'facilityId': patientText(facility['id']),
        'serviceName': service,
        'date': _date,
        'timeSlot': _time,
      });
      await widget.onRefresh();
      if (!mounted) return;
      final booking = response['booking'];
      setState(() => _selectedFacilityId = null);
      await showDialog<void>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Antrean digital diterbitkan'),
          content: Text(
            'Nomor antrean: ${patientText((booking as Map?)?['queueNumber'])}\n${patientText(facility['name'])} • $service • $_date $_time WIB',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Tutup'),
            ),
          ],
        ),
      );
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _booking = false);
    }
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => PatientPageFrame(
    title: 'Booking Fasilitas Kesehatan',
    description:
        'Cari fasilitas dan buat booking antrean berdasarkan data layanan.',
    children: [
      if (widget.snapshot.facilityBookings.isNotEmpty)
        PatientSectionCard(
          title: 'Antrean Digital Anda',
          icon: Icons.confirmation_number_outlined,
          child: Column(
            children: [
              for (final booking in widget.snapshot.facilityBookings.take(3))
                Container(
                  width: double.infinity,
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      colors: [AppColors.navy, AppColors.primary],
                    ),
                    borderRadius: BorderRadius.circular(18),
                  ),
                  child: DefaultTextStyle(
                    style: const TextStyle(color: Colors.white),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Antrean Digital • ${patientText(booking['queueStatus'])}',
                        ),
                        const SizedBox(height: 5),
                        Text(
                          patientText(booking['queueNumber']),
                          style: const TextStyle(
                            fontSize: 24,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        Text(patientText(booking['facilityName'])),
                        Text(
                          '${patientText(booking['serviceName'])} • ${patientText(booking['date'])} (${patientText(booking['timeSlot'])} WIB)',
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
      if (_selectedFacilityId == null) ...[
        PatientSectionCard(
          title: 'Cari Fasilitas',
          icon: Icons.search,
          child: Column(
            children: [
              TextField(
                key: const ValueKey('facility-search'),
                controller: _search,
                onChanged: (_) => setState(() {}),
                decoration: const InputDecoration(
                  hintText: 'Cari lokasi, kota, atau nama RS/Klinik...',
                  prefixIcon: Icon(Icons.search),
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 8),
              DropdownButtonFormField<String>(
                value: _type,
                decoration: const InputDecoration(labelText: 'Jenis fasilitas'),
                items:
                    const [
                          'Semua',
                          'Rumah Sakit',
                          'Puskesmas',
                          'Klinik',
                          'Laboratorium',
                          'Dokter Praktik',
                        ]
                        .map(
                          (type) =>
                              DropdownMenuItem(value: type, child: Text(type)),
                        )
                        .toList(),
                onChanged: (value) => setState(() => _type = value ?? 'Semua'),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        if (widget.snapshot.facilities.isNotEmpty)
          PatientSectionCard(
            title: 'Peta fasilitas',
            icon: Icons.map_outlined,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(
                  height: 256,
                  width: double.infinity,
                  child: LayoutBuilder(
                    builder: (context, constraints) => Stack(
                      clipBehavior: Clip.hardEdge,
                      children: [
                        Positioned.fill(
                          child: CustomPaint(
                            painter: _FacilityMapPainter(),
                            child: ColoredBox(
                              color: AppColors.ice.withValues(alpha: 0.65),
                              child: Center(
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    const Icon(
                                      Icons.my_location,
                                      color: AppColors.navy,
                                      size: 18,
                                    ),
                                    Text(
                                      'Lokasi Anda',
                                      style: Theme.of(context)
                                          .textTheme
                                          .labelSmall
                                          ?.copyWith(
                                            color: AppColors.navy,
                                            fontWeight: FontWeight.w600,
                                          ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ),
                        for (final facility in _facilities)
                          if (facility['coordinates'] is Map &&
                              (facility['coordinates'] as Map)['mapX'] is num &&
                              (facility['coordinates'] as Map)['mapY'] is num)
                            Positioned(
                              left:
                                  constraints.maxWidth *
                                  (((facility['coordinates'] as Map)['mapX']
                                              as num)
                                          .toDouble()
                                          .clamp(0, 100) /
                                      100),
                              top:
                                  256 *
                                  (((facility['coordinates'] as Map)['mapY']
                                              as num)
                                          .toDouble()
                                          .clamp(0, 100) /
                                      100),
                              child: FractionalTranslation(
                                translation: const Offset(-0.5, -0.5),
                                child: OutlinedButton(
                                  key: ValueKey(
                                    'facility-map-${patientText(facility['id'])}',
                                  ),
                                  style: OutlinedButton.styleFrom(
                                    backgroundColor: Colors.white,
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 8,
                                      vertical: 5,
                                    ),
                                    minimumSize: const Size(0, 32),
                                    textStyle: const TextStyle(fontSize: 10),
                                  ),
                                  onPressed: () => setState(() {
                                    _selectedFacilityId = patientText(
                                      facility['id'],
                                    );
                                    _serviceName = null;
                                    _error = null;
                                  }),
                                  child: Text(
                                    '${patientText(facility['name']).split(' ').take(2).join(' ')} (${patientText(facility['distanceKm'], '0')} km)',
                                    maxLines: 1,
                                  ),
                                ),
                              ),
                            ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Pilih penanda fasilitas atau kartu di bawah untuk melihat layanan dan booking antrean.',
                ),
              ],
            ),
          ),
        const SizedBox(height: 12),
        if (widget.snapshot.facilities.isEmpty)
          patientEmptyState(
            'Fasilitas belum tersedia',
            'Belum ada fasilitas yang dikirim server.',
          )
        else if (_facilities.isEmpty)
          patientEmptyState(
            'Tidak ditemukan',
            'Coba ubah kata kunci atau filter jenis fasilitas.',
          )
        else
          for (final facility in _facilities)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: PatientSectionCard(
                title: patientText(facility['name']),
                icon: Icons.local_hospital_outlined,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${patientText(facility['type'])} • ${patientText(facility['city'])}',
                    ),
                    Text(patientText(facility['address'])),
                    Text(
                      '${patientText(facility['operatingHours'])} • antrean ${patientText(facility['currentQueueCount'], '0')} • estimasi ${patientText(facility['estimatedWaitMinutes'], '0')} menit',
                    ),
                    if (facility['services'] is List)
                      Text(
                        'Layanan: ${(facility['services'] as List).whereType<String>().join(', ')}',
                      ),
                    const SizedBox(height: 8),
                    Align(
                      alignment: Alignment.centerRight,
                      child: FilledButton.icon(
                        key: ValueKey(
                          'facility-book-${patientText(facility['id'])}',
                        ),
                        onPressed: () => setState(() {
                          _selectedFacilityId = patientText(facility['id']);
                          _serviceName = null;
                          _error = null;
                        }),
                        icon: const Icon(Icons.confirmation_number_outlined),
                        label: const Text('Detail & Booking'),
                      ),
                    ),
                  ],
                ),
              ),
            ),
      ] else ...[
        PatientSectionCard(
          title: patientText(_selectedFacility?['name']),
          icon: Icons.local_hospital_outlined,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(patientText(_selectedFacility?['address'])),
              Text(
                '${patientText(_selectedFacility?['phone'])} • ${patientText(_selectedFacility?['operatingHours'])}',
              ),
              const SizedBox(height: 12),
              if (_selectedFacility?['services'] is List)
                DropdownButtonFormField<String>(
                  value: _serviceName,
                  decoration: const InputDecoration(labelText: 'Pilih layanan'),
                  items: (_selectedFacility!['services'] as List)
                      .whereType<String>()
                      .map(
                        (service) => DropdownMenuItem(
                          value: service,
                          child: Text(service),
                        ),
                      )
                      .toList(),
                  onChanged: (value) => setState(() => _serviceName = value),
                ),
              const SizedBox(height: 8),
              ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text('Tanggal: $_date'),
                trailing: const Icon(Icons.calendar_month_outlined),
                onTap: _chooseDate,
              ),
              DropdownButtonFormField<String>(
                value: _time,
                decoration: const InputDecoration(labelText: 'Jam kunjungan'),
                items: const ['09:00', '11:00', '14:00', '16:00']
                    .map(
                      (time) => DropdownMenuItem(
                        value: time,
                        child: Text('$time WIB'),
                      ),
                    )
                    .toList(),
                onChanged: (value) => setState(() => _time = value ?? '09:00'),
              ),
              if (_error != null) ...[
                const SizedBox(height: 8),
                PatientErrorMessage(message: _error!),
              ],
              const SizedBox(height: 10),
              Wrap(
                alignment: WrapAlignment.spaceBetween,
                spacing: 8,
                runSpacing: 8,
                children: [
                  TextButton(
                    onPressed: () => setState(() => _selectedFacilityId = null),
                    child: const Text('Kembali'),
                  ),
                  FilledButton(
                    onPressed: _booking ? null : _book,
                    child: Text(_booking ? 'Memesan...' : 'Booking Antrean'),
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
      if (widget.snapshot.facilityBookings.isNotEmpty) ...[
        const SizedBox(height: 12),
        PatientSectionCard(
          title: 'Riwayat Booking',
          icon: Icons.history_outlined,
          child: Column(
            children: [
              for (final booking in widget.snapshot.facilityBookings)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(
                    '${patientText(booking['queueNumber'])} • ${patientText(booking['facilityName'])}',
                  ),
                  subtitle: Text(
                    '${patientText(booking['serviceName'])} • ${patientText(booking['queueStatus'])} • ${formatPatientDate(booking['date'])}',
                  ),
                ),
            ],
          ),
        ),
      ],
      const SizedBox(height: 10),
      const Text(
        'API booking belum menyediakan endpoint pembatalan atau pemeriksaan slot waktu. Waktu dipilih dari daftar UI yang tersedia.',
      ),
    ],
  );
}

class _FacilityMapPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final road = Paint()
      ..color = const Color(0xFFCBD5E1)
      ..strokeWidth = 1.2;
    for (final fraction in const [0.22, 0.38, 0.65, 0.78]) {
      final y = size.height * fraction;
      canvas.drawLine(Offset(0, y), Offset(size.width, y + 10), road);
      final x = size.width * fraction;
      canvas.drawLine(Offset(x, 0), Offset(x - 10, size.height), road);
    }
  }

  @override
  bool shouldRepaint(covariant _FacilityMapPainter oldDelegate) => false;
}
