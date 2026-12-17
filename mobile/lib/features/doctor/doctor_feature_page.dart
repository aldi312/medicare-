import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../core/navigation/app_route.dart';
import '../../data/models/dashboard_snapshot.dart';
import '../../data/repositories/consultation_service.dart';
import '../../data/repositories/doctor_feature_service.dart';
import '../../data/repositories/patient_feature_service.dart';
import '../../data/services/consultation_attachment_picker.dart';
import '../consultation/consultation_call_room.dart';
import '../patient/patient_page_widgets.dart';

class _PrescriptionItemDraft {
  _PrescriptionItemDraft({
    required this.medicineId,
    required String dosage,
    required String frequency,
    required String duration,
  }) : dosage = TextEditingController(text: dosage),
       frequency = TextEditingController(text: frequency),
       duration = TextEditingController(text: duration);

  String? medicineId;
  final TextEditingController dosage;
  final TextEditingController frequency;
  final TextEditingController duration;

  void dispose() {
    dosage.dispose();
    frequency.dispose();
    duration.dispose();
  }
}

class DoctorFeaturePage extends StatefulWidget {
  const DoctorFeaturePage({
    super.key,
    required this.route,
    required this.snapshot,
    required this.service,
    required this.patientService,
    required this.consultationService,
    required this.attachmentPicker,
    required this.onRefresh,
    required this.onLogout,
    required this.onNavigate,
  });
  final AppRoute route;
  final DashboardSnapshot snapshot;
  final DoctorFeatureService service;
  final PatientFeatureService patientService;
  final ConsultationService consultationService;
  final ConsultationAttachmentPicker attachmentPicker;
  final Future<void> Function() onRefresh;
  final Future<void> Function() onLogout;
  final ValueChanged<AppRoute> onNavigate;
  @override
  State<DoctorFeaturePage> createState() => _DoctorFeaturePageState();
}

class _DoctorFeaturePageState extends State<DoctorFeaturePage> {
  bool busy = false;
  String? error;
  String status = 'Available';
  String query = '';
  final diagnosis = TextEditingController();
  final prescriptionDiagnosis = TextEditingController();
  final reply = TextEditingController();
  final notes = TextEditingController();
  final search = TextEditingController();
  final target = TextEditingController();
  final specialty = TextEditingController();
  final reason = TextEditingController();
  final clinical = TextEditingController();
  final tests = TextEditingController();
  final labFacility = TextEditingController();
  final bio = TextEditingController();
  final hospital = TextEditingController();
  final city = TextEditingController();
  final fee = TextEditingController();
  final List<_PrescriptionItemDraft> _completionRxItems = [];
  final List<_PrescriptionItemDraft> _standaloneRxItems = [];
  String? selectedPatientId;
  String? selectedConsultationId;
  bool includePrescriptionInCompletion = true;
  DashboardJson? get doctor {
    for (final d in widget.snapshot.doctors) {
      if (d['userId'] == widget.snapshot.user.id ||
          d['id'] == widget.snapshot.profile['doctorId']) {
        return d;
      }
    }
    return null;
  }

  List<DashboardJson> get patients => widget.snapshot.doctorPatients;
  List<DashboardJson> get appointments => widget.snapshot.appointments
      .where((a) => a['doctorId'] == doctor?['id'])
      .toList();
  List<DashboardJson> get consultations => widget.snapshot.consultations
      .where((c) => c['doctorId'] == doctor?['id'])
      .toList();
  @override
  void initState() {
    super.initState();
    selectedPatientId = patients.isEmpty ? null : '${patients.first['id']}';
    final patientConsultations = _consultationsForPatient(selectedPatientId);
    selectedConsultationId = patientConsultations.isEmpty
        ? null
        : '${patientConsultations.first['id']}';
    _completionRxItems.add(_newPrescriptionItem(initial: true));
    _standaloneRxItems.add(_newPrescriptionItem(initial: true));
    status =
        '${doctor?['status'] ?? (doctor?['isOnline'] == true ? 'Available' : 'Offline')}';
    bio.text = '${doctor?['bio'] ?? ''}';
    hospital.text = '${doctor?['hospitalName'] ?? ''}';
    city.text = '${doctor?['city'] ?? ''}';
    fee.text = '${doctor?['fee'] ?? ''}';
  }

  @override
  void dispose() {
    for (final c in [
      diagnosis,
      prescriptionDiagnosis,
      reply,
      notes,
      search,
      target,
      specialty,
      reason,
      clinical,
      tests,
      labFacility,
      bio,
      hospital,
      city,
      fee,
    ]) {
      c.dispose();
    }
    for (final item in [..._completionRxItems, ..._standaloneRxItems]) {
      item.dispose();
    }
    super.dispose();
  }

  Future<void> run(Future<void> Function() action) async {
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await action();
      await widget.onRefresh();
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  String label(DashboardJson row, String key, [String fallback = '—']) {
    final v = row[key];
    return v == null || '$v'.isEmpty ? fallback : '$v';
  }

  _PrescriptionItemDraft _newPrescriptionItem({bool initial = false}) {
    final medicines = widget.snapshot.medicines;
    DashboardJson? selectedMedicine;
    if (initial && medicines.length > 3 && '${medicines[3]['id']}'.isNotEmpty) {
      selectedMedicine = medicines[3];
    }
    if (selectedMedicine == null) {
      for (final candidate in medicines) {
        if ('${candidate['id']}'.isNotEmpty) {
          selectedMedicine = candidate;
          break;
        }
      }
    }
    return _PrescriptionItemDraft(
      medicineId: selectedMedicine == null ? null : '${selectedMedicine['id']}',
      dosage: '1 tablet',
      frequency: initial ? '1x sehari pagi' : '3x sehari',
      duration: initial ? '14 hari' : '5 hari',
    );
  }

  List<DashboardJson> _consultationsForPatient(String? patientId) {
    if (patientId == null) return const [];
    return consultations
        .where((consultation) => consultation['patientId'] == patientId)
        .toList();
  }

  List<Map<String, Object?>> _preparePrescriptionItems(
    List<_PrescriptionItemDraft> drafts,
  ) {
    final prepared = <Map<String, Object?>>[];
    for (final draft in drafts) {
      DashboardJson? medicine;
      for (final candidate in widget.snapshot.medicines) {
        if (candidate['id'] == draft.medicineId) {
          medicine = candidate;
          break;
        }
      }
      if (medicine == null) continue;
      prepared.add({
        'medicineId': '${medicine['id']}',
        'medicineName': label(medicine, 'name', ''),
        'dosage': draft.dosage.text,
        'frequency': draft.frequency.text,
        'duration': draft.duration.text,
      });
    }
    return prepared;
  }

  void _addPrescriptionItem(List<_PrescriptionItemDraft> drafts, int maxItems) {
    if (drafts.length >= maxItems) return;
    setState(() => drafts.add(_newPrescriptionItem()));
  }

  void _removePrescriptionItem(
    List<_PrescriptionItemDraft> drafts,
    _PrescriptionItemDraft item,
  ) {
    if (drafts.length <= 1) return;
    setState(() {
      drafts.remove(item);
      item.dispose();
    });
  }

  Widget _prescriptionItemsEditor({
    required List<_PrescriptionItemDraft> drafts,
    required String keyPrefix,
    required int maxItems,
  }) {
    final medicines = widget.snapshot.medicines;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (medicines.isEmpty)
          patientEmptyState(
            'Katalog obat tidak tersedia',
            'Resep hanya dapat menggunakan obat yang tersedia di katalog.',
          ),
        for (var index = 0; index < drafts.length; index++)
          Card(
            key: ValueKey('$keyPrefix-item-$index'),
            color: AppColors.surface,
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          key: ValueKey('$keyPrefix-medicine-$index'),
                          initialValue:
                              medicines.any(
                                (medicine) =>
                                    medicine['id'] == drafts[index].medicineId,
                              )
                              ? drafts[index].medicineId
                              : null,
                          decoration: const InputDecoration(
                            labelText: 'Obat',
                            border: OutlineInputBorder(),
                          ),
                          items: medicines
                              .map(
                                (medicine) => DropdownMenuItem(
                                  value: '${medicine['id']}',
                                  child: Text(label(medicine, 'name', 'Obat')),
                                ),
                              )
                              .toList(),
                          onChanged: busy || medicines.isEmpty
                              ? null
                              : (value) => setState(
                                  () => drafts[index].medicineId = value,
                                ),
                        ),
                      ),
                      if (drafts.length > 1)
                        IconButton(
                          key: ValueKey('$keyPrefix-remove-$index'),
                          tooltip: 'Hapus obat',
                          onPressed: busy
                              ? null
                              : () => _removePrescriptionItem(
                                  drafts,
                                  drafts[index],
                                ),
                          icon: const Icon(
                            Icons.delete_outline,
                            color: AppColors.error,
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    key: ValueKey('$keyPrefix-dosage-$index'),
                    controller: drafts[index].dosage,
                    decoration: const InputDecoration(
                      labelText: 'Dosis',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    key: ValueKey('$keyPrefix-frequency-$index'),
                    controller: drafts[index].frequency,
                    decoration: const InputDecoration(
                      labelText: 'Aturan pakai',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    key: ValueKey('$keyPrefix-duration-$index'),
                    controller: drafts[index].duration,
                    decoration: const InputDecoration(
                      labelText: 'Durasi',
                      border: OutlineInputBorder(),
                    ),
                  ),
                ],
              ),
            ),
          ),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            key: ValueKey('$keyPrefix-add'),
            onPressed: busy || medicines.isEmpty || drafts.length >= maxItems
                ? null
                : () => _addPrescriptionItem(drafts, maxItems),
            icon: const Icon(Icons.add),
            label: Text(
              drafts.length >= maxItems
                  ? 'Batas $maxItems obat'
                  : 'Tambah obat',
            ),
          ),
        ),
      ],
    );
  }

  Future<void> _openCallRoom(DashboardJson consultation) async {
    final consultationId = label(consultation, 'id', '');
    DashboardJson? appointment;
    for (final candidate in appointments) {
      if (candidate['id'] == consultation['appointmentId']) {
        appointment = candidate;
        break;
      }
    }
    if (consultationId.isEmpty || appointment == null) {
      if (mounted) {
        setState(
          () => error = 'Janji temu untuk sesi konsultasi ini tidak ditemukan.',
        );
      }
      return;
    }
    final linkedAppointment = appointment;
    DashboardJson? patient;
    for (final candidate in patients) {
      if (candidate['id'] == linkedAppointment['patientId']) {
        patient = candidate;
        break;
      }
    }

    try {
      await Navigator.of(context).push<void>(
        MaterialPageRoute(
          fullscreenDialog: true,
          builder: (context) => ConsultationCallRoom(
            consultationId: consultationId,
            currentUserId: widget.snapshot.user.id,
            currentUserRole: widget.snapshot.user.role.name,
            localName: label(
              doctor ?? {},
              'fullName',
              widget.snapshot.user.fullName,
            ),
            remoteName: label(linkedAppointment, 'patientName', 'Pasien'),
            remoteRoleLabel:
                label(linkedAppointment, 'familyMemberName', '').isEmpty
                ? 'Pasien'
                : 'Pasien (${label(linkedAppointment, 'familyMemberName')})',
            remotePhotoUrl: patient == null
                ? null
                : label(patient, 'photoUrl', ''),
            initialMode: linkedAppointment['channel'] == 'audio'
                ? 'audio'
                : 'video',
            messagesProvider: () => widget.snapshot.chatMessages
                .where((message) => message['consultationId'] == consultationId)
                .toList(),
            service: widget.consultationService,
            attachmentPicker: widget.attachmentPicker,
            onRefreshMessages: widget.onRefresh,
          ),
        ),
      );
      if (mounted) await widget.onRefresh();
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.snapshot.profile;
    final title = switch (widget.route) {
      AppRoute.dokterPortal => 'Dashboard Dokter',
      AppRoute.doctorSchedule => 'Jadwal Praktik',
      AppRoute.doctorQueue => 'Antrean Konsultasi',
      AppRoute.doctorConsultations => 'Konsultasi Pasien',
      AppRoute.doctorRecords => 'Rekam Medis Pasien',
      AppRoute.doctorPrescriptions => 'Resep Obat',
      AppRoute.doctorReferrals => 'Rujukan',
      AppRoute.doctorLabs => 'Permintaan Laboratorium',
      AppRoute.doctorHistory => 'Riwayat Pelayanan',
      AppRoute.doctorProfile => 'Profil Profesional',
      _ => 'Pengaturan',
    };
    return PatientPageFrame(
      title: title,
      description: widget.route == AppRoute.dokterPortal
          ? 'Halo, ${widget.snapshot.user.fullName} · ${label(doctor ?? {}, 'specialtyName', 'Profil profesional')}'
          : 'Data dan tindakan praktik dokter',
      children: [
        if (error != null) PatientErrorMessage(message: error!),
        if (busy) const LinearProgressIndicator(),
        ..._content(p),
      ],
    );
  }

  List<Widget> _content(DashboardJson profile) {
    final d = doctor ?? {};
    switch (widget.route) {
      case AppRoute.dokterPortal:
        return [
          _metrics(),
          _section(
            'Antrean praktik',
            Icons.pending_actions,
            _appointments(limit: 5, actions: true),
          ),
          _section(
            'Konsultasi terbaru',
            Icons.forum_outlined,
            _consultationList(limit: 5),
          ),
          _section(
            'Pasien terkait',
            Icons.people_outline,
            patients.isEmpty
                ? patientEmptyState(
                    'Belum ada pasien',
                    'Bootstrap belum mengirim pasien terkait.',
                  )
                : Column(
                    children: [
                      for (final patient in patients.take(5))
                        ListTile(
                          title: Text(label(patient, 'fullName', 'Pasien')),
                          subtitle: Text(label(patient, 'email')),
                        ),
                    ],
                  ),
          ),
          _section(
            'Akses cepat',
            Icons.grid_view,
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final x in [
                  (AppRoute.doctorSchedule, 'Jadwal'),
                  (AppRoute.doctorQueue, 'Antrean'),
                  (AppRoute.doctorRecords, 'Rekam Medis'),
                  (AppRoute.doctorPrescriptions, 'Resep'),
                  (AppRoute.doctorReferrals, 'Rujukan'),
                  (AppRoute.doctorLabs, 'Lab'),
                ])
                  ActionChip(
                    label: Text(x.$2),
                    onPressed: () => widget.onNavigate(x.$1),
                  ),
              ],
            ),
          ),
        ];
      case AppRoute.doctorSchedule:
        return [
          _section(
            'Status praktik',
            Icons.circle,
            Wrap(
              spacing: 8,
              children: [
                for (final s in [
                  'Available',
                  'On Consultation',
                  'Busy',
                  'Offline',
                ])
                  ChoiceChip(
                    label: Text(s),
                    selected: status == s,
                    onSelected: busy
                        ? null
                        : (_) {
                            setState(() => status = s);
                            run(
                              () => widget.service.updateDoctorProfileStatus({
                                'status': s,
                              }),
                            );
                          },
                  ),
              ],
            ),
          ),
          _section(
            'Jadwal saat ini',
            Icons.calendar_month,
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (final sc
                    in (d['schedules'] is List
                        ? (d['schedules'] as List)
                        : const []))
                  ListTile(
                    title: Text('${sc is Map ? sc['day'] : ''}'),
                    subtitle: Text(
                      sc is Map && sc['times'] is List
                          ? (sc['times'] as List).join(', ')
                          : '',
                    ),
                  ),
                Text(
                  'Untuk mengubah jadwal, simpan pola hari dan jam praktik.',
                ),
                TextField(
                  controller: search,
                  decoration: const InputDecoration(labelText: 'Hari praktik'),
                ),
                TextField(
                  controller: tests,
                  decoration: const InputDecoration(
                    labelText: 'Jam, pisahkan koma',
                  ),
                ),
                FilledButton(
                  onPressed: busy
                      ? null
                      : () => run(
                          () => widget.service.updateDoctorProfileStatus({
                            'schedules': [
                              {
                                'day': search.text.trim(),
                                'times': tests.text
                                    .split(',')
                                    .map((v) => v.trim())
                                    .where((v) => v.isNotEmpty)
                                    .toList(),
                              },
                            ],
                          }),
                        ),
                  child: const Text('Simpan jadwal'),
                ),
              ],
            ),
          ),
        ];
      case AppRoute.doctorQueue:
        return [
          _section(
            'Janji temu',
            Icons.event_note,
            _appointments(actions: true),
          ),
        ];
      case AppRoute.doctorConsultations:
        return [
          _section(
            'Sesi konsultasi',
            Icons.forum,
            _consultationList(actions: true),
          ),
        ];
      case AppRoute.doctorRecords:
        return [
          _section(
            'Pasien yang tertaut',
            Icons.people,
            Column(
              children: [
                for (final p in patients)
                  ListTile(
                    title: Text(label(p, 'fullName', 'Pasien')),
                    subtitle: Text(label(p, 'email')),
                    leading: const Icon(Icons.person_outline),
                  ),
              ],
            ),
          ),
          _section(
            'Rekam medis terotorisasi',
            Icons.description,
            Column(
              children: [
                for (final r in widget.snapshot.medicalRecords)
                  ListTile(
                    title: Text(label(r, 'title', 'Catatan medis')),
                    subtitle: Text(
                      '${label(r, 'recordType')} · ${label(r, 'recordedAt')} · ${label(r, 'patientId')}',
                    ),
                    onTap: () => showDialog<void>(
                      context: context,
                      builder: (c) => AlertDialog(
                        title: Text(label(r, 'title', 'Detail medis')),
                        content: SingleChildScrollView(
                          child: Text(
                            'Diagnosis: ${label(r, 'diagnosis')}\nGejala: ${label(r, 'symptoms')}\nCatatan: ${label(r, 'doctorNotes')}',
                          ),
                        ),
                        actions: [
                          TextButton(
                            onPressed: () => Navigator.pop(c),
                            child: const Text('Tutup'),
                          ),
                        ],
                      ),
                    ),
                  ),
                if (widget.snapshot.medicalRecords.isEmpty)
                  patientEmptyState(
                    'Belum ada rekam medis',
                    'Rekam medis hanya menampilkan data yang dikirim bootstrap untuk pasien terkait.',
                  ),
              ],
            ),
          ),
        ];
      case AppRoute.doctorPrescriptions:
        return [
          _documentForm(
            'Resep obat',
            Icons.receipt_long,
            Column(
              children: [
                _patientPicker(),
                _consultationPicker(),
                TextField(
                  key: const ValueKey('doctor-prescription-diagnosis'),
                  controller: prescriptionDiagnosis,
                  decoration: const InputDecoration(
                    labelText: 'Diagnosis',
                    border: OutlineInputBorder(),
                  ),
                ),
                _prescriptionItemsEditor(
                  drafts: _standaloneRxItems,
                  keyPrefix: 'doctor-prescription',
                  maxItems: 10,
                ),
                const Text('Masa berlaku resep: 30 hari.'),
                FilledButton(
                  key: const ValueKey('doctor-prescription-submit'),
                  onPressed: busy ? null : () => run(_createRx),
                  child: const Text('Terbitkan resep'),
                ),
              ],
            ),
          ),
          _records('Resep terbit', widget.snapshot.prescriptions),
        ];
      case AppRoute.doctorReferrals:
        return [
          _documentForm(
            'Surat rujukan',
            Icons.assignment_return,
            Column(
              children: [
                _patientPicker(),
                TextField(
                  controller: target,
                  decoration: const InputDecoration(
                    labelText: 'Fasilitas tujuan',
                    border: OutlineInputBorder(),
                  ),
                ),
                TextField(
                  controller: specialty,
                  decoration: const InputDecoration(
                    labelText: 'Spesialisasi tujuan',
                    border: OutlineInputBorder(),
                  ),
                ),
                TextField(
                  controller: reason,
                  decoration: const InputDecoration(
                    labelText: 'Alasan',
                    border: OutlineInputBorder(),
                  ),
                ),
                TextField(
                  controller: clinical,
                  decoration: const InputDecoration(
                    labelText: 'Ringkasan klinis',
                    border: OutlineInputBorder(),
                  ),
                ),
                FilledButton(
                  onPressed: busy ? null : () => run(_createReferral),
                  child: const Text('Buat rujukan'),
                ),
              ],
            ),
          ),
          _records('Rujukan', widget.snapshot.referralLetters),
        ];
      case AppRoute.doctorLabs:
        return [
          _documentForm(
            'Pemeriksaan laboratorium',
            Icons.biotech,
            Column(
              children: [
                _patientPicker(),
                TextField(
                  controller: labFacility,
                  decoration: const InputDecoration(
                    labelText: 'Nama fasilitas lab',
                    border: OutlineInputBorder(),
                  ),
                ),
                TextField(
                  controller: tests,
                  decoration: const InputDecoration(
                    labelText: 'Pemeriksaan (pisahkan koma)',
                    border: OutlineInputBorder(),
                  ),
                ),
                TextField(
                  controller: clinical,
                  decoration: const InputDecoration(
                    labelText: 'Indikasi klinis',
                    border: OutlineInputBorder(),
                  ),
                ),
                FilledButton(
                  onPressed: busy ? null : () => run(_createLab),
                  child: const Text('Kirim permintaan'),
                ),
              ],
            ),
          ),
          _records('Permintaan lab', widget.snapshot.labRequests),
        ];
      case AppRoute.doctorHistory:
        return [
          _section(
            'Riwayat layanan',
            Icons.history,
            Column(
              children: [
                TextField(
                  decoration: const InputDecoration(
                    prefixIcon: Icon(Icons.search),
                    labelText: 'Cari pasien/diagnosis',
                  ),
                  onChanged: (v) => setState(() => query = v),
                ),
                _consultationList(),
              ],
            ),
          ),
        ];
      case AppRoute.doctorProfile:
        return [
          _section(
            'Identitas profesional',
            Icons.medical_information,
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${label(d, 'fullName', widget.snapshot.user.fullName)} · ${label(d, 'specialtyName')}',
                ),
                Text('STR: ${label(d, 'strNumber')}'),
                TextField(
                  controller: hospital,
                  decoration: const InputDecoration(labelText: 'Fasilitas'),
                ),
                TextField(
                  controller: city,
                  decoration: const InputDecoration(labelText: 'Kota'),
                ),
                TextField(
                  controller: bio,
                  maxLines: 3,
                  decoration: const InputDecoration(labelText: 'Biografi'),
                ),
                TextField(
                  controller: fee,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: 'Tarif konsultasi',
                  ),
                ),
                FilledButton(
                  onPressed: busy
                      ? null
                      : () => run(
                          () => widget.service.updateDoctorProfileStatus({
                            'hospitalName': hospital.text.trim(),
                            'city': city.text.trim(),
                            'bio': bio.text.trim(),
                            'fee': num.tryParse(fee.text),
                          }),
                        ),
                  child: const Text('Simpan profil'),
                ),
              ],
            ),
          ),
        ];
      case AppRoute.doctorSettings:
        return [
          _section(
            'Akun dan keamanan',
            Icons.security,
            Column(
              children: [
                Text('Akun: ${widget.snapshot.user.email}'),
                FutureBuilder(
                  future: widget.patientService.getSessions(),
                  builder: (c, s) {
                    if (!s.hasData) return const LinearProgressIndicator();
                    if (s.hasError) {
                      return Text('Sesi tidak dapat dimuat: ${s.error}');
                    }
                    return Column(
                      children: s.data!
                          .map(
                            (x) => ListTile(
                              title: Text(
                                '${x['deviceName'] ?? x['userAgent'] ?? 'Perangkat'}',
                              ),
                              subtitle: Text(
                                '${x['lastActiveAt'] ?? x['createdAt'] ?? ''}',
                              ),
                              trailing: IconButton(
                                icon: const Icon(Icons.logout),
                                onPressed: () => run(
                                  () => widget.patientService.revokeSession(
                                    '${x['id']}',
                                  ),
                                ),
                              ),
                            ),
                          )
                          .toList(),
                    );
                  },
                ),
                OutlinedButton.icon(
                  onPressed: widget.onLogout,
                  icon: const Icon(Icons.logout),
                  label: const Text('Keluar'),
                ),
              ],
            ),
          ),
        ];
      default:
        return [_metrics()];
    }
  }

  Widget _section(String title, IconData icon, Widget child) =>
      PatientSectionCard(title: title, icon: icon, child: child);
  Widget _documentForm(String title, IconData icon, Widget child) =>
      _section(title, icon, child);
  Widget _records(String title, List<DashboardJson> rows) => _section(
    title,
    Icons.history,
    rows.isEmpty
        ? patientEmptyState(
            'Belum ada data',
            'Data akan muncul setelah tersimpan di server.',
          )
        : Column(
            children: [
              for (final r in rows)
                ListTile(
                  title: Text(
                    label(r, 'diagnosis', label(r, 'title', label(r, 'id'))),
                  ),
                  subtitle: Text(
                    '${label(r, 'status')} · ${label(r, 'issuedAt', label(r, 'createdAt'))}',
                  ),
                ),
            ],
          ),
  );
  Widget _patientPicker() => DropdownButtonFormField<String>(
    key: const ValueKey('doctor-prescription-patient'),
    decoration: const InputDecoration(labelText: 'Pasien terkait konsultasi'),
    initialValue: patients.any((p) => p['id'] == selectedPatientId)
        ? selectedPatientId
        : null,
    items: patients
        .map(
          (p) => DropdownMenuItem(
            value: '${p['id']}',
            child: Text(label(p, 'fullName', 'Pasien')),
          ),
        )
        .toList(),
    onChanged: (v) {
      setState(() {
        selectedPatientId = v;
        final matchingConsultations = _consultationsForPatient(v);
        selectedConsultationId = matchingConsultations.isEmpty
            ? null
            : '${matchingConsultations.first['id']}';
      });
    },
  );
  Widget _consultationPicker() {
    final matchingConsultations = _consultationsForPatient(selectedPatientId);
    final selectedId =
        matchingConsultations.any(
          (consultation) => consultation['id'] == selectedConsultationId,
        )
        ? selectedConsultationId
        : '';
    return DropdownButtonFormField<String>(
      key: const ValueKey('doctor-prescription-consultation'),
      initialValue: selectedId,
      decoration: const InputDecoration(
        labelText: 'Tautkan ke konsultasi',
        border: OutlineInputBorder(),
      ),
      items: [
        const DropdownMenuItem(value: '', child: Text('Tanpa konsultasi')),
        for (final consultation in matchingConsultations)
          DropdownMenuItem(
            value: '${consultation['id']}',
            child: Text(
              '${label(consultation, 'status')} · ${label(consultation, 'id')}',
            ),
          ),
      ],
      onChanged: busy
          ? null
          : (value) => setState(
              () => selectedConsultationId = value == null || value.isEmpty
                  ? null
                  : value,
            ),
    );
  }

  String? get _patientId => selectedPatientId;

  Future<void> _createRx() async {
    if (_patientId == null || prescriptionDiagnosis.text.trim().isEmpty) {
      throw Exception('Pilih pasien dan isi diagnosis resep.');
    }
    final items = _preparePrescriptionItems(_standaloneRxItems);
    if (items.isEmpty) {
      throw Exception('Pilih minimal satu obat dari katalog.');
    }
    await widget.service.createDoctorPrescription({
      'patientId': _patientId,
      if (selectedConsultationId != null)
        'consultationId': selectedConsultationId,
      'diagnosis': prescriptionDiagnosis.text.trim(),
      'validDays': 30,
      'items': items,
    });
  }

  Future<void> _createReferral() async {
    if (_patientId == null ||
        target.text.trim().isEmpty ||
        reason.text.trim().isEmpty) {
      throw Exception('Pasien, fasilitas, dan alasan wajib diisi.');
    }
    await widget.service.createDoctorReferral({
      'patientId': _patientId,
      'targetFacility': target.text.trim(),
      'targetSpecialty': specialty.text.trim(),
      'reason': reason.text.trim(),
      'clinicalSummary': clinical.text.trim(),
      'urgency': 'Rutin',
    });
  }

  Future<void> _createLab() async {
    if (_patientId == null ||
        labFacility.text.trim().isEmpty ||
        tests.text.trim().isEmpty ||
        clinical.text.trim().isEmpty) {
      throw Exception(
        'Pasien, fasilitas, pemeriksaan, dan indikasi klinis wajib diisi.',
      );
    }
    await widget.service.createDoctorLabRequest({
      'patientId': _patientId,
      'facilityName': labFacility.text.trim(),
      'tests': tests.text
          .split(',')
          .map((v) => v.trim())
          .where((v) => v.isNotEmpty)
          .toList(),
      'fastingRequired': false,
      'clinicalIndication': clinical.text.trim(),
    });
  }

  Widget _appointments({int? limit, bool actions = false}) {
    final rows = appointments.take(limit ?? appointments.length);
    return rows.isEmpty
        ? patientEmptyState(
            'Tidak ada antrean',
            'Jadwal dan antrean dokter muncul dari bootstrap.',
          )
        : Column(
            children: [
              for (final a in rows)
                ListTile(
                  title: Text(label(a, 'patientName', 'Pasien')),
                  subtitle: Text(
                    '${label(a, 'scheduledDate')} · ${label(a, 'scheduledTime')} · ${label(a, 'status')}',
                  ),
                  trailing: actions && a['status'] == 'Menunggu Konfirmasi'
                      ? Wrap(
                          children: [
                            IconButton(
                              tooltip: 'Terima',
                              onPressed: busy
                                  ? null
                                  : () => run(
                                      () => widget.service
                                          .respondDoctorAppointment(
                                            '${a['id']}',
                                            'accept',
                                          ),
                                    ),
                              icon: const Icon(
                                Icons.check,
                                color: AppColors.primary,
                              ),
                            ),
                            IconButton(
                              tooltip: 'Tolak',
                              onPressed: busy
                                  ? null
                                  : () => run(
                                      () => widget.service
                                          .respondDoctorAppointment(
                                            '${a['id']}',
                                            'reject',
                                            reason: 'Jadwal tidak tersedia',
                                          ),
                                    ),
                              icon: const Icon(
                                Icons.close,
                                color: AppColors.error,
                              ),
                            ),
                          ],
                        )
                      : null,
                ),
            ],
          );
  }

  Widget _consultationList({int? limit, bool actions = false}) {
    final rows = consultations
        .where(
          (c) =>
              query.isEmpty ||
              '${c['patientName'] ?? ''} ${c['diagnosis'] ?? ''}'
                  .toLowerCase()
                  .contains(query.toLowerCase()),
        )
        .take(limit ?? consultations.length);
    return rows.isEmpty
        ? patientEmptyState(
            'Belum ada konsultasi',
            'Konsultasi yang ditugaskan kepada Anda muncul di sini.',
          )
        : Column(
            children: [
              for (final c in rows)
                ExpansionTile(
                  title: Text('Pasien ${label(c, 'patientId')}'),
                  subtitle: Text(
                    '${label(c, 'status')} · ${label(c, 'startedAt')}',
                  ),
                  children: [
                    Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        children: [
                          if (c['status'] == 'active' &&
                              appointments.any(
                                (appointment) =>
                                    appointment['id'] == c['appointmentId'],
                              ))
                            Align(
                              alignment: Alignment.centerRight,
                              child: OutlinedButton.icon(
                                key: ValueKey(
                                  'doctor-consultation-video-${c['id']}',
                                ),
                                onPressed: busy ? null : () => _openCallRoom(c),
                                icon: const Icon(Icons.videocam_outlined),
                                label: const Text('Video Call'),
                              ),
                            ),
                          for (final message
                              in widget.snapshot.chatMessages.where(
                                (m) => m['consultationId'] == c['id'],
                              ))
                            ListTile(
                              dense: true,
                              title: Text(
                                '${message['senderName'] ?? message['senderRole'] ?? 'Pesan'}',
                              ),
                              subtitle: Text(
                                '${message['text'] ?? message['content'] ?? ''}',
                              ),
                            ),
                          Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: reply,
                                  decoration: const InputDecoration(
                                    labelText: 'Balas pesan',
                                  ),
                                ),
                              ),
                              IconButton(
                                tooltip: 'Kirim pesan',
                                onPressed: busy
                                    ? null
                                    : () => run(() async {
                                        if (reply.text.trim().isEmpty) return;
                                        await widget.consultationService
                                            .sendConsultationMessage(
                                              '${c['id']}',
                                              {'text': reply.text.trim()},
                                            );
                                        reply.clear();
                                      }),
                                icon: const Icon(Icons.send),
                              ),
                            ],
                          ),
                          TextField(
                            controller: diagnosis,
                            decoration: const InputDecoration(
                              labelText: 'Diagnosis',
                            ),
                          ),
                          TextField(
                            controller: notes,
                            maxLines: 3,
                            decoration: const InputDecoration(
                              labelText: 'Catatan dokter',
                            ),
                          ),
                          if ((actions ||
                                  widget.route ==
                                      AppRoute.doctorConsultations) &&
                              c['status'] == 'active') ...[
                            CheckboxListTile(
                              key: ValueKey(
                                'doctor-consultation-include-rx-${c['id']}',
                              ),
                              contentPadding: EdgeInsets.zero,
                              value: includePrescriptionInCompletion,
                              onChanged: busy
                                  ? null
                                  : (value) => setState(
                                      () => includePrescriptionInCompletion =
                                          value ?? false,
                                    ),
                              title: const Text('Sertakan resep digital resmi'),
                            ),
                            if (includePrescriptionInCompletion)
                              _prescriptionItemsEditor(
                                drafts: _completionRxItems,
                                keyPrefix: 'doctor-consultation-rx-${c['id']}',
                                maxItems: 8,
                              ),
                            FilledButton(
                              onPressed: busy
                                  ? null
                                  : () => run(() => _completeConsultation(c)),
                              child: const Text(
                                'Selesaikan & simpan rekam medis',
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
                ),
            ],
          );
  }

  Future<void> _completeConsultation(DashboardJson consultation) async {
    if (diagnosis.text.trim().isEmpty || notes.text.trim().isEmpty) {
      throw Exception('Diagnosis dan catatan dokter wajib diisi.');
    }
    final payload = <String, Object?>{
      'diagnosis': diagnosis.text.trim(),
      'doctorNotes': notes.text.trim(),
      'symptoms': <String>[],
    };
    if (includePrescriptionInCompletion) {
      final items = _preparePrescriptionItems(_completionRxItems);
      if (items.isEmpty) {
        throw Exception(
          'Pilih minimal satu obat dari katalog atau hapus centang resep.',
        );
      }
      payload['prescriptionItems'] = items;
    }
    await widget.service.completeDoctorConsultation(
      '${consultation['id']}',
      payload,
    );
  }

  Widget _metrics() => Wrap(
    spacing: 10,
    runSpacing: 10,
    children: [
      for (final m in [
        ('Jadwal', appointments.length),
        (
          'Konsultasi aktif',
          consultations.where((c) => c['status'] == 'active').length,
        ),
        ('Pasien terkait', patients.length),
        ('Rekam medis', widget.snapshot.medicalRecords.length),
      ])
        SizedBox(
          width: 150,
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${m.$2}',
                    style: Theme.of(context).textTheme.headlineSmall,
                  ),
                  Text(m.$1),
                ],
              ),
            ),
          ),
        ),
    ],
  );
}
