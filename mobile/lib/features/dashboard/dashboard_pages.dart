import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../core/widgets/medicare_components.dart';
import '../../data/models/auth_models.dart';
import '../../data/models/dashboard_snapshot.dart';
import '../patient/home_dashboard_page.dart';

class RoleDashboardPage extends StatelessWidget {
  const RoleDashboardPage({super.key, required this.snapshot});

  final DashboardSnapshot snapshot;

  @override
  Widget build(BuildContext context) {
    return switch (snapshot.user.role) {
      UserRole.patient => PatientDashboardPage(snapshot: snapshot),
      UserRole.doctor => DoctorDashboardPage(snapshot: snapshot),
      UserRole.pharmacist => PharmacistDashboardPage(snapshot: snapshot),
      UserRole.admin => AdminDashboardPage(snapshot: snapshot),
    };
  }
}

class PatientDashboardPage extends StatelessWidget {
  const PatientDashboardPage({super.key, required this.snapshot});

  final DashboardSnapshot snapshot;

  @override
  Widget build(BuildContext context) {
    return PatientHomeDashboardPage(snapshot: snapshot);
  }
}

class DoctorDashboardPage extends StatelessWidget {
  const DoctorDashboardPage({super.key, required this.snapshot});

  final DashboardSnapshot snapshot;

  @override
  Widget build(BuildContext context) {
    final activeConsultations = snapshot.consultations
        .where((consultation) => consultation['status'] == 'active')
        .length;

    return _DashboardBody(
      title: 'Dashboard Dokter',
      greeting: 'Halo, ${snapshot.user.fullName}',
      subtitle: 'Ringkasan aktivitas dokter.',
      metrics: [
        _DashboardMetric(
          label: 'Jadwal',
          value: '${snapshot.appointments.length}',
          icon: Icons.event_note_outlined,
        ),
        _DashboardMetric(
          label: 'Konsultasi aktif',
          value: '$activeConsultations',
          icon: Icons.forum_outlined,
        ),
        _DashboardMetric(
          label: 'Pasien terkait',
          value: '${snapshot.doctorPatients.length}',
          icon: Icons.people_outline,
        ),
        _DashboardMetric(
          label: 'Catatan pemeriksaan',
          value: '${snapshot.medicalRecords.length}',
          icon: Icons.description_outlined,
        ),
      ],
      sections: [
        _DashboardSection(
          title: 'Daftar Pasien',
          icon: Icons.people_outline,
          child: _RecordList(
            records: snapshot.doctorPatients,
            emptyMessage: 'Belum ada pasien konsultasi yang tertaut pada akun dokter ini.',
            builder: (record) => _DashboardRecord(
              title: _value(record, 'fullName', fallback: 'Pasien'),
              subtitle: _value(record, 'email'),
              icon: Icons.person_outline,
            ),
          ),
        ),
        _DashboardSection(
          title: 'Jadwal dan Antrean Konsultasi',
          icon: Icons.calendar_month_outlined,
          child: _RecordList(
            records: snapshot.appointments,
            emptyMessage: 'Belum ada jadwal konsultasi.',
            builder: (record) => _DashboardRecord(
              title: _value(record, 'patientName', fallback: 'Pasien'),
              subtitle:
                  '${_date(_value(record, 'scheduledDate'))} • ${_value(record, 'scheduledTime')} • ${_value(record, 'status')}',
              icon: Icons.medical_services_outlined,
            ),
          ),
        ),
        _DashboardSection(
          title: 'Catatan Pemeriksaan',
          icon: Icons.description_outlined,
          child: _RecordList(
            records: snapshot.medicalRecords,
            emptyMessage: 'Belum ada catatan pemeriksaan.',
            builder: (record) => _DashboardRecord(
              title: _value(record, 'title', fallback: 'Catatan pemeriksaan'),
              subtitle:
                  '${_value(record, 'patientId')} • ${_date(_value(record, 'recordedAt'))}',
              icon: Icons.note_alt_outlined,
            ),
          ),
        ),
        _DashboardSection(
          title: 'Konsultasi',
          icon: Icons.forum_outlined,
          child: _RecordList(
            records: snapshot.consultations,
            emptyMessage: 'Belum ada sesi konsultasi.',
            builder: (record) => _DashboardRecord(
              title: 'Sesi ${_value(record, 'id')}',
              subtitle:
                  '${_value(record, 'status')} • ${_date(_value(record, 'startedAt'))}',
              icon: Icons.chat_bubble_outline,
            ),
          ),
        ),
      ],
    );
  }
}

class PharmacistDashboardPage extends StatelessWidget {
  const PharmacistDashboardPage({super.key, required this.snapshot});

  final DashboardSnapshot snapshot;

  @override
  Widget build(BuildContext context) {
    final pendingOrders = snapshot.orders
        .where(
          (order) =>
              order['status'] == 'Menunggu Verifikasi Apoteker' ||
              order['status'] == 'Diproses Apotek',
        )
        .length;
    final stockUnits = snapshot.medicines.fold<int>(
      0,
      (total, medicine) => total + _integer(medicine['stock']),
    );
    final completedOrders = snapshot.orders
        .where((order) => order['status'] == 'Selesai')
        .toList(growable: false);

    return _DashboardBody(
      title: 'Dashboard Apoteker',
      greeting: 'Halo, ${snapshot.user.fullName}',
      subtitle: 'Ringkasan aktivitas apotek berdasarkan data layanan.',
      metrics: [
        _DashboardMetric(
          label: 'Resep tersedia',
          value: '${snapshot.prescriptions.length}',
          icon: Icons.receipt_long_outlined,
        ),
        _DashboardMetric(
          label: 'Pesanan perlu ditangani',
          value: '$pendingOrders',
          icon: Icons.pending_actions_outlined,
        ),
        _DashboardMetric(
          label: 'Jenis obat',
          value: '${snapshot.medicines.length}',
          icon: Icons.medication_outlined,
        ),
        _DashboardMetric(
          label: 'Total unit stok',
          value: '$stockUnits',
          icon: Icons.inventory_2_outlined,
        ),
      ],
      sections: [
        _DashboardSection(
          title: 'Resep',
          icon: Icons.receipt_long_outlined,
          child: _RecordList(
            records: snapshot.prescriptions,
            emptyMessage: 'Belum ada resep pada data layanan.',
            builder: (record) => _DashboardRecord(
              title:
                  'Resep ${_value(record, 'id')} • ${_value(record, 'status')}',
              subtitle: _prescriptionItems(record),
              icon: Icons.medication_outlined,
            ),
          ),
        ),
        _DashboardSection(
          title: 'Status Penyiapan Obat',
          icon: Icons.pending_actions_outlined,
          child: _RecordList(
            records: snapshot.orders,
            emptyMessage: 'Belum ada pesanan untuk ditangani.',
            builder: (record) => _DashboardRecord(
              title: _value(record, 'patientName', fallback: 'Pesanan'),
              subtitle: '${_value(record, 'status')} • ${_orderItems(record)}',
              icon: Icons.local_shipping_outlined,
            ),
          ),
        ),
        _DashboardSection(
          title: 'Informasi Obat dan Stok',
          icon: Icons.inventory_2_outlined,
          child: _RecordList(
            records: snapshot.medicines,
            emptyMessage: 'Informasi katalog obat belum tersedia.',
            builder: (record) => _DashboardRecord(
              title: _value(record, 'name', fallback: 'Obat'),
              subtitle:
                  'Stok ${_value(record, 'stock')} ${_value(record, 'unit')}',
              icon: Icons.medication_outlined,
            ),
          ),
        ),
        _DashboardSection(
          title: 'Riwayat Penyerahan Obat',
          icon: Icons.check_circle_outline,
          child: _RecordList(
            records: completedOrders,
            emptyMessage: 'Belum ada pesanan berstatus selesai.',
            builder: (record) => _DashboardRecord(
              title: _value(record, 'patientName', fallback: 'Pesanan selesai'),
              subtitle:
                  '${_value(record, 'id')} • ${_date(_value(record, 'createdAt'))}',
              icon: Icons.check_circle_outline,
            ),
          ),
        ),
      ],
    );
  }
}

class AdminDashboardPage extends StatelessWidget {
  const AdminDashboardPage({super.key, required this.snapshot});

  final DashboardSnapshot snapshot;

  @override
  Widget build(BuildContext context) {
    final analytics = snapshot.adminAnalytics!;
    final patients = snapshot.adminUsers
        .where((user) => user['role'] == 'patient')
        .toList(growable: false);

    return _DashboardBody(
      title: 'Dashboard Admin',
      greeting: 'Halo, ${snapshot.user.fullName}',
      subtitle: 'Ringkasan operasional yang tersedia untuk administrator.',
      metrics: [
        _DashboardMetric(
          label: 'Pengguna',
          value: _value(analytics, 'totalUsers'),
          icon: Icons.people_outline,
        ),
        _DashboardMetric(
          label: 'Dokter aktif',
          value:
              '${_value(analytics, 'activeDoctors')} / ${_value(analytics, 'totalDoctors')}',
          icon: Icons.medical_services_outlined,
        ),
        _DashboardMetric(
          label: 'Pasien',
          value: _value(analytics, 'totalPatients'),
          icon: Icons.personal_injury_outlined,
        ),
        _DashboardMetric(
          label: 'Konsultasi hari ini',
          value: _value(analytics, 'todayConsultations'),
          icon: Icons.event_note_outlined,
        ),
        _DashboardMetric(
          label: 'Total konsultasi',
          value: _value(analytics, 'totalConsultations'),
          icon: Icons.forum_outlined,
        ),
        _DashboardMetric(
          label: 'Transaksi',
          value: _value(analytics, 'totalTransactions'),
          icon: Icons.payments_outlined,
        ),
        _DashboardMetric(
          label: 'Pendapatan tercatat',
          value: 'Rp ${_value(analytics, 'totalRevenue')}',
          icon: Icons.account_balance_wallet_outlined,
        ),
      ],
      sections: [
        _DashboardSection(
          title: 'Pengguna',
          icon: Icons.people_outline,
          child: _RecordList(
            records: snapshot.adminUsers,
            emptyMessage: 'Belum ada data pengguna.',
            builder: (record) => _DashboardRecord(
              title: _value(record, 'fullName', fallback: 'Pengguna'),
              subtitle:
                  '${_value(record, 'role')} • ${_value(record, 'email')}',
              icon: Icons.person_outline,
            ),
          ),
        ),
        _DashboardSection(
          title: 'Pasien',
          icon: Icons.personal_injury_outlined,
          child: _RecordList(
            records: patients,
            emptyMessage: 'Belum ada data pasien.',
            builder: (record) => _DashboardRecord(
              title: _value(record, 'fullName', fallback: 'Pasien'),
              subtitle: _value(record, 'email'),
              icon: Icons.person_outline,
            ),
          ),
        ),
        _DashboardSection(
          title: 'Dokter',
          icon: Icons.medical_services_outlined,
          child: _RecordList(
            records: snapshot.doctors,
            emptyMessage: 'Belum ada data dokter.',
            builder: (record) => _DashboardRecord(
              title: _value(record, 'fullName', fallback: 'Dokter'),
              subtitle:
                  '${_value(record, 'specialtyName')} • ${_value(record, 'status')}',
              icon: Icons.medical_services_outlined,
            ),
          ),
        ),
        _DashboardSection(
          title: 'Layanan dan Fasilitas',
          icon: Icons.local_hospital_outlined,
          child: _RecordList(
            records: snapshot.facilities,
            emptyMessage: 'Belum ada data fasilitas layanan.',
            builder: (record) => _DashboardRecord(
              title: _value(record, 'name', fallback: 'Fasilitas'),
              subtitle:
                  '${_value(record, 'type')} • ${_stringList(record['services'])}',
              icon: Icons.local_hospital_outlined,
            ),
          ),
        ),
        _DashboardSection(
          title: 'Aktivitas Sistem',
          icon: Icons.monitor_heart_outlined,
          child: _RecordList(
            records: snapshot.adminActivityLogs,
            emptyMessage: 'Belum ada catatan aktivitas sistem.',
            builder: (record) => _DashboardRecord(
              title: _value(record, 'action', fallback: 'Aktivitas'),
              subtitle:
                  '${_value(record, 'userName')} • ${_date(_value(record, 'timestamp'))}',
              icon: Icons.history_outlined,
            ),
          ),
        ),
        _DashboardSection(
          title: 'Pemantauan Sistem',
          icon: Icons.monitor_heart_outlined,
          child: const Text(
            'Endpoint bootstrap menyediakan ringkasan operasional dan log aktivitas, tetapi belum menyediakan metrik kesehatan server.',
          ),
        ),
      ],
    );
  }
}

class _DashboardBody extends StatelessWidget {
  const _DashboardBody({
    required this.title,
    required this.greeting,
    required this.subtitle,
    required this.metrics,
    required this.sections,
  });

  final String title;
  final String greeting;
  final String subtitle;
  final List<_DashboardMetric> metrics;
  final List<_DashboardSection> sections;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 32),
      children: [
        Text(title, style: Theme.of(context).textTheme.headlineSmall),
        const SizedBox(height: 8),
        Text(greeting, style: Theme.of(context).textTheme.headlineSmall),
        const SizedBox(height: 4),
        Text(subtitle, style: Theme.of(context).textTheme.bodyMedium),
        const SizedBox(height: 20),
        LayoutBuilder(
          builder: (context, constraints) {
            final width = constraints.maxWidth;
            final cardWidth = width < 288
                ? width
                : ((width - 12) / 2).clamp(132.0, 240.0);
            return Wrap(
              spacing: 12,
              runSpacing: 12,
              children: [
                for (final metric in metrics)
                  SizedBox(
                    width: cardWidth,
                    child: _MetricCard(metric: metric),
                  ),
              ],
            );
          },
        ),
        const SizedBox(height: 20),
        for (final section in sections) ...[
          section,
          const SizedBox(height: 12),
        ],
      ],
    );
  }
}

class _DashboardSection extends StatelessWidget {
  const _DashboardSection({
    required this.title,
    required this.icon,
    required this.child,
  });

  final String title;
  final IconData icon;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return MediCareDashboardCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          MediCareSectionHeader(title: title, icon: icon),
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }
}

class _MetricCard extends StatelessWidget {
  const _MetricCard({required this.metric});

  final _DashboardMetric metric;

  @override
  Widget build(BuildContext context) {
    return MediCareMetricCard(
      label: metric.label,
      value: metric.value,
      icon: metric.icon,
    );
  }
}

class _DashboardRecord extends StatelessWidget {
  const _DashboardRecord({
    required this.title,
    required this.subtitle,
    required this.icon,
  });

  final String title;
  final String subtitle;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      contentPadding: EdgeInsets.zero,
      dense: true,
      leading: Icon(icon, color: AppColors.muted),
      title: Text(title, maxLines: 1, overflow: TextOverflow.ellipsis),
      subtitle: Text(subtitle, maxLines: 2, overflow: TextOverflow.ellipsis),
    );
  }
}

class _RecordList extends StatelessWidget {
  const _RecordList({
    required this.records,
    required this.emptyMessage,
    required this.builder,
  });

  final List<DashboardJson> records;
  final String emptyMessage;
  final Widget Function(DashboardJson) builder;

  @override
  Widget build(BuildContext context) {
    if (records.isEmpty) {
      return MediCareEmptyState(
        title: 'Belum ada data',
        description: emptyMessage,
      );
    }

    return Column(
      children: [
        for (final record in records.take(5)) builder(record),
        if (records.length > 5)
          Align(
            alignment: Alignment.centerLeft,
            child: Text(
              'Menampilkan 5 dari ${records.length} data.',
              style: Theme.of(context).textTheme.bodySmall
                  ?.copyWith(color: AppColors.muted),
            ),
          ),
      ],
    );
  }
}

class _DashboardMetric {
  const _DashboardMetric({
    required this.label,
    required this.value,
    required this.icon,
  });

  final String label;
  final String value;
  final IconData icon;
}

String _value(DashboardJson record, String key, {String fallback = '—'}) {
  final value = record[key];
  if (value == null || value.toString().isEmpty) return fallback;
  if (value is Map || value is List) return fallback;
  return value.toString();
}

int _integer(Object? value) => value is num ? value.toInt() : 0;

String _date(String value) {
  final parsed = DateTime.tryParse(value);
  if (parsed == null) return value;
  return '${parsed.day}/${parsed.month}/${parsed.year}';
}

String _prescriptionItems(DashboardJson record) {
  final items = record['items'];
  if (items is! List) return 'Rincian obat tidak tersedia.';
  final names = items
      .whereType<Map<String, dynamic>>()
      .map((item) => _value(item, 'medicineName'))
      .toList(growable: false);
  return names.isEmpty ? 'Rincian obat tidak tersedia.' : names.join(', ');
}

String _orderItems(DashboardJson record) {
  final items = record['items'];
  if (items is! List) return 'Rincian pesanan tidak tersedia.';
  final summaries = items
      .whereType<Map<String, dynamic>>()
      .map(
        (item) =>
            '${_value(item, 'medicineName')} × ${_value(item, 'quantity')}',
      )
      .toList(growable: false);
  return summaries.isEmpty
      ? 'Rincian pesanan tidak tersedia.'
      : summaries.join(', ');
}

String _stringList(Object? value) {
  if (value is! List) return 'Layanan belum tercantum';
  final items = value.whereType<String>().toList(growable: false);
  return items.isEmpty ? 'Layanan belum tercantum' : items.join(', ');
}
