import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../data/models/dashboard_snapshot.dart';
import '../../data/repositories/patient_feature_service.dart';
import '../../data/state/cart_controller.dart';
import 'patient_page_widgets.dart';

class MedicalRecordsPage extends StatefulWidget {
  const MedicalRecordsPage({
    super.key,
    required this.snapshot,
    required this.service,
    required this.cartController,
    required this.onOpenPharmacy,
  });

  final DashboardSnapshot snapshot;
  final PatientFeatureService service;
  final CartController cartController;
  final VoidCallback onOpenPharmacy;

  @override
  State<MedicalRecordsPage> createState() => _MedicalRecordsPageState();
}

class _MedicalRecordsPageState extends State<MedicalRecordsPage> {
  String _recordType = 'Semua';
  String? _familyMemberId;
  String? _error;
  bool _loadingFamily = false;
  List<DashboardJson> _familyRecords = const [];

  List<DashboardJson> get _records => _familyMemberId == null
      ? widget.snapshot.medicalRecords
            .where((record) => record['familyMemberId'] == null)
            .toList(growable: false)
      : _familyRecords;

  Future<void> _selectFamily(String? id) async {
    setState(() {
      _familyMemberId = id;
      _error = null;
      _familyRecords = const [];
      _loadingFamily = id != null;
    });
    if (id == null) return;
    final member = widget.snapshot.familyMembers.firstWhere(
      (item) => item['id'] == id,
      orElse: () => <String, dynamic>{},
    );
    if (member['consentGranted'] != true) {
      setState(() {
        _loadingFamily = false;
        _error = 'Persetujuan anggota keluarga belum diberikan.';
      });
      return;
    }
    try {
      final response = await widget.service.getFamilyMemberRecords(id);
      if (!mounted) return;
      final records = response['records'];
      setState(() {
        _familyRecords = records is List
            ? records.whereType<Map<String, dynamic>>().toList(growable: false)
            : const [];
      });
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _loadingFamily = false);
    }
  }

  Future<void> _showRecord(DashboardJson record) => showDialog<void>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(
        patientText(record['title'], patientText(record['recordType'])),
      ),
      content: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              '${patientText(record['doctorName'])} • ${formatPatientDate(record['recordedAt'])}',
            ),
            const SizedBox(height: 10),
            Text(
              'Diagnosis\n${patientText(record['diagnosis'], 'Tidak dicatat')}',
            ),
            const SizedBox(height: 10),
            Text(
              'Catatan dokter\n${patientText(record['doctorNotes'], 'Tidak ada catatan')}',
            ),
            if (record['symptoms'] is List) ...[
              const SizedBox(height: 10),
              Text('Gejala\n${(record['symptoms'] as List).join(', ')}'),
            ],
            if (record['labResults'] is List) ...[
              const SizedBox(height: 10),
              const Text(
                'Hasil pemeriksaan',
                style: TextStyle(fontWeight: FontWeight.w700),
              ),
              for (final value
                  in (record['labResults'] as List).whereType<Map>())
                Text(
                  '${patientText(value['parameter'])}: ${patientText(value['value'])} ${patientText(value['unit'])} • ${patientText(value['status'])}',
                ),
            ],
            if (record['allergies'] is List) ...[
              const SizedBox(height: 10),
              Text('Alergi: ${(record['allergies'] as List).join(', ')}'),
            ],
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Tutup'),
        ),
      ],
    ),
  );

  Future<void> _showPrescription(
    DashboardJson prescription,
  ) => showDialog<void>(
    context: context,
    builder: (context) => AlertDialog(
      title: const Text('Resep Digital'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '${patientText(prescription['doctorName'])} • ${patientText(prescription['diagnosis'])}',
          ),
          Text(
            'Berlaku sampai ${formatPatientDate(prescription['validUntil'])}',
          ),
          const SizedBox(height: 10),
          if (prescription['items'] is List)
            for (final item in (prescription['items'] as List).whereType<Map>())
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Text(
                  '${patientText(item['medicineName'])}\n${patientText(item['dosage'])} • ${patientText(item['frequency'])} • ${patientText(item['duration'])}',
                ),
              ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: const Text('Tutup'),
        ),
        FilledButton.icon(
          key: ValueKey('prescription-send-${patientText(prescription['id'])}'),
          onPressed: () {
            Navigator.pop(context);
            widget.cartController.sendPrescriptionToPharmacy(
              widget.snapshot,
              patientText(prescription['id']),
            );
            widget.onOpenPharmacy();
          },
          icon: const Icon(Icons.local_pharmacy_outlined),
          label: const Text('Ke Apotek'),
        ),
      ],
    ),
  );

  @override
  Widget build(BuildContext context) {
    final typeOptions = <String>{
      'Semua',
      for (final item in _records) patientText(item['recordType']),
    }.toList(growable: false);
    final filtered = _recordType == 'Semua'
        ? _records
        : _records
              .where((record) => record['recordType'] == _recordType)
              .toList(growable: false);

    return PatientPageFrame(
      title: 'Rekam Medis Digital (EMR)',
      description: 'Catatan medis, diagnosis, resep, rujukan, dan hasil pemeriksaan dari server.',
      children: [
        PatientSectionCard(
          title: 'Riwayat Medis',
          icon: Icons.folder_shared_outlined,
          child: Column(
            children: [
              DropdownButtonFormField<String?>(
                value: _familyMemberId,
                decoration: const InputDecoration(
                  labelText: 'Pemilik rekam medis',
                ),
                items: [
                  const DropdownMenuItem<String?>(
                    value: null,
                    child: Text('Saya'),
                  ),
                  for (final member in widget.snapshot.familyMembers)
                    DropdownMenuItem<String?>(
                      value: patientText(member['id']),
                      enabled: member['consentGranted'] == true,
                      child: Text(
                        '${patientText(member['fullName'])}${member['consentGranted'] == true ? '' : ' • perlu persetujuan'}',
                      ),
                    ),
                ],
                onChanged: _selectFamily,
              ),
              const SizedBox(height: 8),
              DropdownButtonFormField<String>(
                value: typeOptions.contains(_recordType)
                    ? _recordType
                    : 'Semua',
                decoration: const InputDecoration(
                  labelText: 'Jenis rekam medis',
                ),
                items: typeOptions
                    .map(
                      (type) =>
                          DropdownMenuItem(value: type, child: Text(type)),
                    )
                    .toList(),
                onChanged: (value) =>
                    setState(() => _recordType = value ?? 'Semua'),
              ),
              if (_error != null) ...[
                const SizedBox(height: 10),
                PatientErrorMessage(message: _error!),
              ],
              if (_loadingFamily)
                const Padding(
                  padding: EdgeInsets.all(12),
                  child: CircularProgressIndicator(),
                ),
              if (!_loadingFamily && filtered.isEmpty)
                patientEmptyState(
                  'Belum ada catatan',
                  'Data rekam medis untuk pilihan ini tidak tersedia.',
                  icon: Icons.description_outlined,
                )
              else
                for (final record in filtered)
                  ListTile(
                    key: ValueKey(
                      'medical-record-${patientText(record['id'])}',
                    ),
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(
                      Icons.description_outlined,
                      color: AppColors.primary,
                    ),
                    title: Text(patientText(record['title'])),
                    subtitle: Text(
                      '${patientText(record['recordType'])} • ${patientText(record['doctorName'])} • ${formatPatientDate(record['recordedAt'])}',
                    ),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => _showRecord(record),
                  ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        PatientSectionCard(
          title: 'Resep Digital',
          icon: Icons.receipt_long_outlined,
          child: widget.snapshot.prescriptions.isEmpty
              ? patientEmptyState(
                  'Belum ada resep',
                  'Resep dari konsultasi dokter akan muncul di sini.',
                )
              : Column(
                  children: [
                    for (final rx in widget.snapshot.prescriptions)
                      ListTile(
                        key: ValueKey(
                          'medical-prescription-${patientText(rx['id'])}',
                        ),
                        contentPadding: EdgeInsets.zero,
                        title: Text(patientText(rx['diagnosis'])),
                        subtitle: Text(
                          '${patientText(rx['doctorName'])} • ${patientText(rx['status'])} • berlaku sampai ${formatPatientDate(rx['validUntil'])}',
                        ),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: () => _showPrescription(rx),
                      ),
                  ],
                ),
        ),
        const SizedBox(height: 12),
        PatientSectionCard(
          title: 'Surat Rujukan',
          icon: Icons.assignment_return_outlined,
          child: widget.snapshot.referralLetters.isEmpty
              ? patientEmptyState(
                  'Belum ada rujukan',
                  'Surat rujukan dokter akan tampil jika diterbitkan.',
                )
              : Column(
                  children: [
                    for (final item in widget.snapshot.referralLetters)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(patientText(item['targetFacility'])),
                        subtitle: Text(
                          '${patientText(item['targetSpecialty'])} • ${patientText(item['urgency'])} • ${formatPatientDate(item['issuedAt'])}',
                        ),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: () => showDialog<void>(
                          context: context,
                          builder: (context) => AlertDialog(
                            title: Text(patientText(item['targetFacility'])),
                            content: Text(
                              '${patientText(item['reason'])}\n\n${patientText(item['clinicalSummary'])}',
                            ),
                            actions: [
                              TextButton(
                                onPressed: () => Navigator.pop(context),
                                child: const Text('Tutup'),
                              ),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
        ),
        const SizedBox(height: 12),
        PatientSectionCard(
          title: 'Permintaan Laboratorium',
          icon: Icons.biotech_outlined,
          child: widget.snapshot.labRequests.isEmpty
              ? patientEmptyState(
                  'Belum ada permintaan',
                  'Permintaan pemeriksaan dari dokter akan tampil di sini.',
                )
              : Column(
                  children: [
                    for (final item in widget.snapshot.labRequests)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(patientText(item['facilityName'])),
                        subtitle: Text(
                          '${(item['tests'] as List? ?? const []).join(', ')} • ${patientText(item['status'])} • ${formatPatientDate(item['requestedAt'])}',
                        ),
                      ),
                  ],
                ),
        ),
        const SizedBox(height: 8),
        const Text(
          'Unduh/cetak PDF belum tersedia di aplikasi Flutter karena proyek belum memakai pustaka dokumen/PDF.',
        ),
      ],
    );
  }
}
