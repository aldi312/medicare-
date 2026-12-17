import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../core/navigation/app_route.dart';
import '../../data/models/dashboard_snapshot.dart';
import '../../data/repositories/admin_feature_service.dart';
import '../../data/repositories/patient_feature_service.dart';
import '../../data/services/admin_csv_exporter.dart';
import '../patient/patient_page_widgets.dart';

class AdminFeaturePage extends StatefulWidget {
  const AdminFeaturePage({
    super.key,
    required this.route,
    required this.snapshot,
    required this.service,
    required this.csvExporter,
    required this.accountService,
    required this.onRefresh,
    required this.onNavigate,
    required this.onLogout,
  });
  final AppRoute route;
  final DashboardSnapshot snapshot;
  final AdminFeatureService service;
  final AdminCsvExporter csvExporter;
  final PatientFeatureService accountService;
  final Future<void> Function() onRefresh;
  final ValueChanged<AppRoute> onNavigate;
  final Future<void> Function() onLogout;
  @override
  State<AdminFeaturePage> createState() => _AdminFeaturePageState();
}

class _AdminFeaturePageState extends State<AdminFeaturePage> {
  final query = TextEditingController();
  final fullName = TextEditingController();
  final fee = TextEditingController(text: '100000');
  final hospital = TextEditingController(text: 'RS MediCare Sentra Jakarta');
  final city = TextEditingController(text: 'Jakarta Selatan');
  final experience = TextEditingController(text: '6');
  final specName = TextEditingController();
  final specDescription = TextEditingController();
  final facilityName = TextEditingController();
  final facilityAddress = TextEditingController();
  final facilityPhone = TextEditingController();
  final facilityHours = TextEditingController();
  final medicineName = TextEditingController();
  final medicineGeneric = TextEditingController();
  final medicinePrice = TextEditingController(text: '25000');
  final medicineStock = TextEditingController(text: '40');
  final articleTitle = TextEditingController();
  final articleSummary = TextEditingController();
  final articleBody = TextEditingController();
  final notificationTitle = TextEditingController();
  final notificationMessage = TextEditingController();
  final profileName = TextEditingController();
  final profilePhone = TextEditingController();
  final currentPassword = TextEditingController();
  final newPassword = TextEditingController();
  String? specialtyId;
  String facilityType = 'Klinik';
  String articleCategory = 'Tips Kesehatan';
  String notificationCategory = 'System Update';
  String? selectedDoctor;
  bool busy = false;
  bool exportingCsv = false;
  String? error;
  @override
  void initState() {
    super.initState();
    profileName.text = widget.snapshot.user.fullName;
    profilePhone.text = '${widget.snapshot.profile['phone'] ?? ''}';
    specialtyId = widget.snapshot.specialties.isEmpty
        ? null
        : '${widget.snapshot.specialties.first['id']}';
  }

  @override
  void dispose() {
    for (final c in [
      query,
      fullName,
      fee,
      hospital,
      city,
      experience,
      specName,
      specDescription,
      facilityName,
      facilityAddress,
      facilityPhone,
      facilityHours,
      medicineName,
      medicineGeneric,
      medicinePrice,
      medicineStock,
      articleTitle,
      articleSummary,
      articleBody,
      notificationTitle,
      notificationMessage,
      profileName,
      profilePhone,
      currentPassword,
      newPassword,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _run(Future<void> Function() action) async {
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

  String _text(DashboardJson row, String key, [String fallback = '—']) {
    final v = row[key];
    return v == null || '$v'.isEmpty ? fallback : '$v';
  }

  @override
  Widget build(BuildContext context) {
    final title = switch (widget.route) {
      AppRoute.adminPortal => 'Dashboard Admin',
      AppRoute.adminUsers => 'Manajemen Pengguna',
      AppRoute.adminDoctors => 'Manajemen Dokter',
      AppRoute.adminSpecialtiesSchedule => 'Spesialisasi & Jadwal',
      AppRoute.adminConsultations => 'Manajemen Konsultasi',
      AppRoute.adminFacilities => 'Fasilitas Kesehatan',
      AppRoute.adminPharmacy => 'Manajemen Apotek',
      AppRoute.adminArticles => 'Artikel Kesehatan',
      AppRoute.adminTransactions => 'Transaksi',
      AppRoute.adminNotifications => 'Notifikasi',
      AppRoute.adminAuditLog => 'Audit Log Aktivitas',
      AppRoute.adminRolesPermissions => 'Role & Permission',
      _ => 'Profil & Pengaturan',
    };
    return PatientPageFrame(
      title: title,
      description: 'Panel administrasi MediCare+',
      children: [
        Align(
          alignment: Alignment.centerRight,
          child: OutlinedButton.icon(
            key: const ValueKey('admin-export-csv'),
            onPressed: busy || exportingCsv ? null : _exportCsv,
            icon: const Icon(Icons.file_download_outlined),
            label: Text(exportingCsv ? 'Mengekspor...' : 'Ekspor Excel / CSV'),
          ),
        ),
        if (error != null) PatientErrorMessage(message: error!),
        if (busy) const LinearProgressIndicator(),
        if (exportingCsv) const LinearProgressIndicator(),
        ..._section(),
      ],
    );
  }

  Future<void> _exportCsv() async {
    setState(() {
      exportingCsv = true;
      error = null;
    });
    try {
      final contents = await widget.service.exportAdminCsv();
      final date = DateTime.now().toUtc().toIso8601String().substring(0, 10);
      final uri = await widget.csvExporter.saveCsv(
        filename: 'medicare-analytics-$date.csv',
        contents: contents,
      );
      if (uri != null && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Laporan analitik CSV berhasil disimpan.'),
          ),
        );
      }
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => exportingCsv = false);
    }
  }

  List<Widget> _section() {
    switch (widget.route) {
      case AppRoute.adminPortal:
        return [
          _metrics(),
          _quickLinks(),
          _card('Aktivitas sistem terbaru', Icons.history, _audit(take: 8)),
        ];
      case AppRoute.adminUsers:
        return [_users()];
      case AppRoute.adminDoctors:
        return [_doctors()];
      case AppRoute.adminSpecialtiesSchedule:
        return [_specialties(), _doctorSchedules()];
      case AppRoute.adminConsultations:
        return [_consultations()];
      case AppRoute.adminFacilities:
        return [_facilities()];
      case AppRoute.adminPharmacy:
        return [_pharmacy()];
      case AppRoute.adminArticles:
        return [_articles()];
      case AppRoute.adminTransactions:
        return [_transactions()];
      case AppRoute.adminNotifications:
        return [_notifications()];
      case AppRoute.adminAuditLog:
        return [_card('Log aktivitas (baca saja)', Icons.history, _audit())];
      case AppRoute.adminRolesPermissions:
        return [_permissions()];
      case AppRoute.adminProfileSettings:
        return [_profile(), _sessions()];
      default:
        return [_metrics()];
    }
  }

  Widget _card(String title, IconData icon, Widget child) =>
      PatientSectionCard(title: title, icon: icon, child: child);
  Widget _metrics() {
    final a = widget.snapshot.adminAnalytics ?? {};
    final users = widget.snapshot.adminUsers;
    final patients = users.where((u) => u['role'] == 'patient').length;
    final rows = [
      ('Pengguna', a['totalUsers'] ?? users.length, Icons.people_outline),
      (
        'Dokter',
        a['totalDoctors'] ?? widget.snapshot.doctors.length,
        Icons.medical_services_outlined,
      ),
      (
        'Pasien',
        a['totalPatients'] ?? patients,
        Icons.personal_injury_outlined,
      ),
      (
        'Konsultasi',
        a['totalConsultations'] ?? widget.snapshot.appointments.length,
        Icons.forum_outlined,
      ),
      (
        'Transaksi lunas',
        a['totalTransactions'] ??
            widget.snapshot.payments
                .where((p) => p['status'] == 'Lunas')
                .length,
        Icons.payments_outlined,
      ),
      (
        'Pendapatan tercatat',
        formatRupiah(a['totalRevenue'] ?? 0),
        Icons.account_balance_wallet_outlined,
      ),
    ];
    return Wrap(
      spacing: 10,
      runSpacing: 10,
      children: [
        for (final m in rows)
          SizedBox(
            width: 165,
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(m.$3, color: AppColors.primary),
                    const SizedBox(height: 8),
                    Text(
                      '${m.$2}',
                      style: Theme.of(context).textTheme.titleLarge,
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

  Widget _quickLinks() => _card(
    'Akses cepat',
    Icons.grid_view,
    Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final x in [
          (AppRoute.adminUsers, 'Pengguna'),
          (AppRoute.adminDoctors, 'Dokter'),
          (AppRoute.adminFacilities, 'Fasilitas'),
          (AppRoute.adminTransactions, 'Transaksi'),
          (AppRoute.adminAuditLog, 'Audit log'),
        ])
          ActionChip(
            label: Text(x.$2),
            onPressed: () => widget.onNavigate(x.$1),
          ),
      ],
    ),
  );
  Widget _users() {
    final rows = widget.snapshot.adminUsers
        .where(
          (u) => '${u['fullName']} ${u['email']} ${u['role']}'
              .toLowerCase()
              .contains(query.text.toLowerCase()),
        )
        .toList();
    return _card(
      'Daftar akun (tanpa kredensial autentikasi)',
      Icons.people,
      Column(
        children: [
          TextField(
            controller: query,
            decoration: const InputDecoration(
              prefixIcon: Icon(Icons.search),
              labelText: 'Cari pengguna',
            ),
            onChanged: (_) => setState(() {}),
          ),
          if (rows.isEmpty)
            patientEmptyState(
              'Tidak ada pengguna',
              'Data akun tidak tersedia.',
            ),
          for (final u in rows)
            Card(
              child: ListTile(
                title: Text(_text(u, 'fullName')),
                subtitle: Text(
                  '${_text(u, 'email')} · ${u['isVerified'] == true ? 'Terverifikasi' : 'Belum verifikasi'}',
                ),
                trailing: DropdownButton<String>(
                  value: '${u['role']}',
                  items: const ['patient', 'doctor', 'pharmacist', 'admin']
                      .map((r) => DropdownMenuItem(value: r, child: Text(r)))
                      .toList(),
                  onChanged: busy
                      ? null
                      : (role) => role == null || role == u['role']
                            ? null
                            : _confirmRole(u, role),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Future<void> _confirmRole(DashboardJson user, String role) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Ubah peran pengguna?'),
        content: Text(
          '${_text(user, 'fullName')} akan dipindahkan ke role $role.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c, false),
            child: const Text('Batal'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(c, true),
            child: const Text('Ubah role'),
          ),
        ],
      ),
    );
    if (ok == true) {
      await _run(
        () => widget.service.updateAdminUserRole('${user['id']}', role),
      );
    }
  }

  Widget _doctors() {
    return Column(
      children: [
        _card(
          'Tambah dokter',
          Icons.person_add_alt_1,
          Column(
            children: [
              TextField(
                controller: fullName,
                decoration: const InputDecoration(labelText: 'Nama lengkap'),
              ),
              DropdownButtonFormField<String>(
                initialValue: specialtyId,
                decoration: const InputDecoration(labelText: 'Spesialisasi'),
                items: widget.snapshot.specialties
                    .map(
                      (s) => DropdownMenuItem(
                        value: '${s['id']}',
                        child: Text(_text(s, 'name')),
                      ),
                    )
                    .toList(),
                onChanged: (v) => setState(() => specialtyId = v),
              ),
              TextField(
                controller: fee,
                decoration: const InputDecoration(labelText: 'Tarif'),
                keyboardType: TextInputType.number,
              ),
              TextField(
                controller: hospital,
                decoration: const InputDecoration(labelText: 'Fasilitas'),
              ),
              TextField(
                controller: city,
                decoration: const InputDecoration(labelText: 'Kota'),
              ),
              TextField(
                controller: experience,
                decoration: const InputDecoration(
                  labelText: 'Tahun pengalaman',
                ),
                keyboardType: TextInputType.number,
              ),
              FilledButton(
                onPressed: busy ? null : _createDoctor,
                child: const Text('Tambah dokter'),
              ),
            ],
          ),
        ),
        _card(
          'Daftar dokter',
          Icons.medical_services,
          Column(
            children: [
              TextField(
                decoration: const InputDecoration(
                  prefixIcon: Icon(Icons.search),
                  labelText: 'Cari dokter',
                ),
                onChanged: (v) => setState(() => query.text = v),
              ),
              for (final d in widget.snapshot.doctors.where(
                (d) =>
                    '${d['fullName']} ${d['specialtyName']} ${d['hospitalName']}'
                        .toLowerCase()
                        .contains(query.text.toLowerCase()),
              ))
                ListTile(
                  title: Text(_text(d, 'fullName')),
                  subtitle: Text(
                    '${_text(d, 'specialtyName')} · ${_text(d, 'hospitalName')} · ${_text(d, 'status')}',
                  ),
                  onTap: () => _doctorDetail(d),
                ),
            ],
          ),
        ),
      ],
    );
  }

  Future<void> _createDoctor() async {
    final rate = num.tryParse(fee.text);
    final years = int.tryParse(experience.text);
    if (fullName.text.trim().isEmpty ||
        specialtyId == null ||
        rate == null ||
        rate <= 0 ||
        years == null ||
        years < 0) {
      setState(
        () => error = 'Nama, spesialisasi, tarif, dan pengalaman harus valid.',
      );
      return;
    }
    await _run(() async {
      await widget.service.createAdminDoctor({
        'fullName': fullName.text.trim(),
        'specialtyId': specialtyId,
        'fee': rate,
        'hospitalName': hospital.text.trim(),
        'city': city.text.trim(),
        'experienceYears': years,
      });
      fullName.clear();
    });
  }

  void _doctorDetail(DashboardJson d) => showDialog<void>(
    context: context,
    builder: (c) => AlertDialog(
      title: Text(_text(d, 'fullName')),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('${_text(d, 'specialtyName')} · STR ${_text(d, 'strNumber')}'),
          Text('${_text(d, 'hospitalName')} · ${_text(d, 'city')}'),
          Text(
            'Tarif ${formatRupiah(d['fee'])} · Status ${_text(d, 'status')}',
          ),
          const Text(
            'Status klinis dan jadwal profesional dikelola oleh akun Dokter.',
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(c),
          child: const Text('Tutup'),
        ),
      ],
    ),
  );
  Widget _specialties() => _card(
    'Spesialisasi',
    Icons.category,
    Column(
      children: [
        TextField(
          controller: specName,
          decoration: const InputDecoration(labelText: 'Nama spesialisasi'),
        ),
        TextField(
          controller: specDescription,
          decoration: const InputDecoration(labelText: 'Deskripsi'),
        ),
        FilledButton(
          onPressed: busy
              ? null
              : () => _run(() async {
                  if (specName.text.trim().isEmpty) {
                    throw Exception('Nama spesialisasi wajib diisi.');
                  }
                  await widget.service.createAdminSpecialty(
                    specName.text.trim(),
                    specDescription.text.trim(),
                  );
                  specName.clear();
                  specDescription.clear();
                }),
          child: const Text('Tambah spesialisasi'),
        ),
        for (final s in widget.snapshot.specialties)
          ListTile(
            title: Text(_text(s, 'name')),
            subtitle: Text(
              '${_text(s, 'doctorCount', '0')} dokter · ${_text(s, 'description')}',
            ),
          ),
      ],
    ),
  );
  Widget _doctorSchedules() => _card(
    'Jadwal dokter',
    Icons.calendar_month,
    Column(
      children: [
        for (final d in widget.snapshot.doctors)
          ListTile(
            title: Text(_text(d, 'fullName')),
            subtitle: Text(
              (d['schedules'] is List
                  ? (d['schedules'] as List)
                        .map(
                          (s) => s is Map
                              ? '${s['day']} (${(s['times'] as List? ?? []).join(', ')})'
                              : '',
                        )
                        .join(' · ')
                  : 'Jadwal belum tersedia'),
            ),
            trailing: IconButton(
              tooltip: 'Ubah status',
              icon: const Icon(Icons.edit_calendar),
              onPressed: () => _doctorDetail(d),
            ),
          ),
        const Text(
          'Jadwal pada backend diperbarui sebagai daftar penuh melalui profil/status dokter; endpoint CRUD slot dan pemeriksaan konflik tidak tersedia.',
        ),
      ],
    ),
  );
  Widget _consultations() => _card(
    'Janji temu administrasi',
    Icons.forum,
    Column(
      children: [
        TextField(
          decoration: const InputDecoration(
            prefixIcon: Icon(Icons.search),
            labelText: 'Cari nama/status',
          ),
          onChanged: (v) => setState(() => query.text = v),
        ),
        for (final a in widget.snapshot.appointments.where(
          (a) => '${a['patientName']} ${a['doctorName']} ${a['status']}'
              .toLowerCase()
              .contains(query.text.toLowerCase()),
        ))
          Builder(
            builder: (context) {
              const allowedStatuses = ['Dibatalkan', 'Ditolak'];
              final currentStatus = _text(a, 'status', '');
              final statuses = [
                ...allowedStatuses,
                if (currentStatus.isNotEmpty &&
                    !allowedStatuses.contains(currentStatus))
                  currentStatus,
              ];
              return ListTile(
                title: Text(
                  '${_text(a, 'patientName', 'Pasien')} · ${_text(a, 'doctorName', 'Dokter')}',
                ),
                subtitle: Text(
                  '${_text(a, 'scheduledDate')} ${_text(a, 'scheduledTime')}',
                ),
                trailing: DropdownButton<String>(
                  key: ValueKey('admin-appointment-status-${a['id']}'),
                  value: currentStatus.isEmpty ? null : currentStatus,
                  items: statuses
                      .map(
                        (status) => DropdownMenuItem(
                          value: status,
                          enabled: status != 'Selesai',
                          child: Text(status),
                        ),
                      )
                      .toList(),
                  onChanged: busy || exportingCsv
                      ? null
                      : (status) {
                          if (status == null ||
                              status == currentStatus ||
                              status == 'Selesai') {
                            return;
                          }
                          _run(
                            () => widget.service.updateAppointmentStatus(
                              '${a['id']}',
                              status,
                            ),
                          );
                        },
                ),
              );
            },
          ),
        if (widget.snapshot.appointments.isEmpty)
          patientEmptyState(
            'Tidak ada janji temu',
            'Bootstrap tidak mengirim jadwal administrasi.',
          ),
      ],
    ),
  );
  Widget _facilities() => _card(
    'Tambah fasilitas',
    Icons.local_hospital,
    Column(
      children: [
        TextField(
          controller: facilityName,
          decoration: const InputDecoration(labelText: 'Nama fasilitas'),
        ),
        DropdownButtonFormField<String>(
          initialValue: facilityType,
          decoration: const InputDecoration(labelText: 'Jenis'),
          items: const [
            'Rumah Sakit',
            'Puskesmas',
            'Klinik',
            'Laboratorium',
            'Dokter Praktik',
          ].map((s) => DropdownMenuItem(value: s, child: Text(s))).toList(),
          onChanged: (v) => setState(() => facilityType = v ?? facilityType),
        ),
        TextField(
          controller: facilityAddress,
          decoration: const InputDecoration(labelText: 'Alamat'),
        ),
        TextField(
          controller: city,
          decoration: const InputDecoration(labelText: 'Kota'),
        ),
        TextField(
          controller: facilityPhone,
          decoration: const InputDecoration(labelText: 'Telepon'),
        ),
        TextField(
          controller: facilityHours,
          decoration: const InputDecoration(labelText: 'Jam operasional'),
        ),
        FilledButton(
          onPressed: busy
              ? null
              : () => _run(() async {
                  if (facilityName.text.trim().isEmpty ||
                      facilityAddress.text.trim().isEmpty) {
                    throw Exception('Nama dan alamat fasilitas wajib diisi.');
                  }
                  await widget.service.createAdminFacility({
                    'name': facilityName.text.trim(),
                    'type': facilityType,
                    'city': city.text.trim(),
                    'address': facilityAddress.text.trim(),
                    'phone': facilityPhone.text.trim(),
                    'operatingHours': facilityHours.text.trim(),
                  });
                  facilityName.clear();
                  facilityAddress.clear();
                }),
          child: const Text('Tambah fasilitas'),
        ),
        for (final f in widget.snapshot.facilities)
          ListTile(
            title: Text(_text(f, 'name')),
            subtitle: Text(
              '${_text(f, 'type')} · ${_text(f, 'city')} · ${_text(f, 'address')}',
            ),
          ),
      ],
    ),
  );
  Widget _pharmacy() => _card(
    'Katalog apotek',
    Icons.local_pharmacy,
    Column(
      children: [
        TextField(
          controller: medicineName,
          decoration: const InputDecoration(labelText: 'Nama obat baru'),
        ),
        TextField(
          controller: medicineGeneric,
          decoration: const InputDecoration(labelText: 'Nama generik'),
        ),
        TextField(
          controller: medicinePrice,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'Harga'),
        ),
        TextField(
          controller: medicineStock,
          keyboardType: TextInputType.number,
          decoration: const InputDecoration(labelText: 'Stok awal'),
        ),
        FilledButton(
          onPressed: busy
              ? null
              : () => _run(() async {
                  final p = num.tryParse(medicinePrice.text);
                  final s = int.tryParse(medicineStock.text);
                  if (medicineName.text.trim().isEmpty ||
                      p == null ||
                      p <= 0 ||
                      s == null ||
                      s < 0) {
                    throw Exception('Nama, harga, dan stok tidak valid.');
                  }
                  await widget.service.createAdminMedicine({
                    'name': medicineName.text.trim(),
                    'genericName': medicineGeneric.text.trim(),
                    'price': p,
                    'stock': s,
                  });
                  medicineName.clear();
                  medicineGeneric.clear();
                }),
          child: const Text('Tambah obat'),
        ),
        for (final m in widget.snapshot.medicines)
          ListTile(
            title: Text(_text(m, 'name')),
            subtitle: Text(
              '${formatRupiah(m['price'])} · Stok ${_text(m, 'stock', '0')} · ${m['isPrescriptionRequired'] == true ? 'Resep' : 'Bebas'}',
            ),
          ),
        const Text(
          'Tidak ada endpoint ubah stok atau pengelolaan apotek individual.',
        ),
      ],
    ),
  );
  Widget _articles() => _card(
    'Artikel kesehatan',
    Icons.article,
    Column(
      children: [
        TextField(
          controller: articleTitle,
          decoration: const InputDecoration(labelText: 'Judul'),
        ),
        DropdownButtonFormField<String>(
          initialValue: articleCategory,
          decoration: const InputDecoration(labelText: 'Kategori'),
          items: const [
            'Tips Kesehatan',
            'Penyakit',
            'Nutrisi',
            'Gaya Hidup',
          ].map((s) => DropdownMenuItem(value: s, child: Text(s))).toList(),
          onChanged: (v) =>
              setState(() => articleCategory = v ?? articleCategory),
        ),
        TextField(
          controller: articleSummary,
          decoration: const InputDecoration(labelText: 'Ringkasan'),
        ),
        TextField(
          controller: articleBody,
          maxLines: 4,
          decoration: const InputDecoration(labelText: 'Konten'),
        ),
        FilledButton(
          onPressed: busy
              ? null
              : () => _run(() async {
                  if (articleTitle.text.trim().isEmpty ||
                      articleSummary.text.trim().isEmpty) {
                    throw Exception('Judul dan ringkasan wajib diisi.');
                  }
                  await widget.service.createAdminArticle({
                    'title': articleTitle.text.trim(),
                    'category': articleCategory,
                    'summary': articleSummary.text.trim(),
                    'content': articleBody.text.trim(),
                  });
                  articleTitle.clear();
                  articleSummary.clear();
                  articleBody.clear();
                }),
          child: const Text('Publikasikan'),
        ),
        for (final a in widget.snapshot.articles)
          ListTile(
            title: Text(_text(a, 'title')),
            subtitle: Text(
              '${_text(a, 'category')} · ${_text(a, 'authorName')} · ${_text(a, 'publishedAt')}',
            ),
          ),
        const Text('Backend belum menyediakan edit/hapus artikel.'),
      ],
    ),
  );
  Widget _transactions() => _card(
    'Pembayaran',
    Icons.payments,
    widget.snapshot.payments.isEmpty
        ? patientEmptyState(
            'Belum ada transaksi',
            'Bootstrap tidak mengirim pembayaran.',
          )
        : Column(
            children: [
              for (final p in widget.snapshot.payments)
                ListTile(
                  title: Text(
                    '${_text(p, 'referenceType')} · ${_text(p, 'referenceId')}',
                  ),
                  subtitle: Text(
                    '${_text(p, 'createdAt')} · ${_text(p, 'status')}',
                  ),
                  trailing: Text(formatRupiah(p['amount'])),
                  onTap: () => showDialog<void>(
                    context: context,
                    builder: (c) => AlertDialog(
                      title: const Text('Detail transaksi'),
                      content: Text(
                        'Status: ${_text(p, 'status')}\nMetode: ${_text(p, 'method')}\nJumlah: ${formatRupiah(p['amount'])}\nReferensi: ${_text(p, 'referenceId')}',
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
            ],
          ),
  );
  Widget _notifications() => _card(
    'Notifikasi & broadcast',
    Icons.notifications,
    Column(
      children: [
        TextField(
          controller: notificationTitle,
          decoration: const InputDecoration(labelText: 'Judul broadcast'),
        ),
        TextField(
          controller: notificationMessage,
          decoration: const InputDecoration(labelText: 'Pesan'),
        ),
        DropdownButtonFormField<String>(
          initialValue: notificationCategory,
          decoration: const InputDecoration(labelText: 'Kategori'),
          items: const [
            'System Update',
            'Pemeriksaan',
            'Appointment',
            'Obat',
            'Medical Record',
          ].map((s) => DropdownMenuItem(value: s, child: Text(s))).toList(),
          onChanged: (v) =>
              setState(() => notificationCategory = v ?? notificationCategory),
        ),
        FilledButton(
          onPressed: busy
              ? null
              : () => _run(() async {
                  if (notificationTitle.text.trim().isEmpty ||
                      notificationMessage.text.trim().isEmpty) {
                    throw Exception('Judul dan pesan wajib diisi.');
                  }
                  final messenger = ScaffoldMessenger.of(context);
                  final response = await widget.service
                      .broadcastAdminNotification({
                        'title': notificationTitle.text.trim(),
                        'message': notificationMessage.text.trim(),
                        'category': notificationCategory,
                      });
                  messenger.showSnackBar(
                    SnackBar(
                      content: Text(
                        'Broadcast tercatat untuk ${response['sentCount'] ?? 0} akun pasien.',
                      ),
                    ),
                  );
                  notificationTitle.clear();
                  notificationMessage.clear();
                }),
          child: const Text('Kirim broadcast ke pasien'),
        ),
        for (final n in widget.snapshot.notifications.take(50))
          ListTile(
            title: Text(_text(n, 'title')),
            subtitle: Text(
              '${_text(n, 'category')} · ${_text(n, 'createdAt')} · ${n['isRead'] == true ? 'Dibaca' : 'Belum dibaca'}',
            ),
          ),
      ],
    ),
  );
  Widget _audit({int? take}) {
    final rows = widget.snapshot.adminActivityLogs.take(
      take ?? widget.snapshot.adminActivityLogs.length,
    );
    return rows.isEmpty
        ? patientEmptyState(
            'Belum ada audit log',
            'Bootstrap belum menyediakan catatan aktivitas.',
          )
        : Column(
            children: [
              for (final l in rows)
                ListTile(
                  title: Text('${_text(l, 'action')} — ${_text(l, 'target')}'),
                  subtitle: Text(
                    '${_text(l, 'userName')} (${_text(l, 'role')}) · ${_text(l, 'createdAt')}',
                  ),
                ),
            ],
          );
  }

  Widget _permissions() {
    final roles = widget.snapshot.adminData?['rolePermissions'];
    final rows = roles is List ? roles : const [];
    return _card(
      'Pemetaan role dan permission (baca saja)',
      Icons.lock,
      Column(
        children: [
          for (final role in rows)
            if (role is Map)
              ExpansionTile(
                title: Text('${role['label'] ?? role['role']}'),
                subtitle: Text(
                  '${(role['permissions'] as List? ?? []).length} izin',
                ),
                children: [
                  for (final p in (role['permissions'] as List? ?? []))
                    ListTile(dense: true, title: Text('$p')),
                ],
              ),
          const Text(
            'Backend hanya mengirim permission saat bootstrap; endpoint perubahan permission tidak tersedia.',
          ),
        ],
      ),
    );
  }

  Widget _profile() => _card(
    'Profil akun Admin',
    Icons.person,
    Column(
      children: [
        TextField(
          controller: profileName,
          decoration: const InputDecoration(labelText: 'Nama'),
        ),
        TextField(
          controller: profilePhone,
          decoration: const InputDecoration(labelText: 'Telepon'),
        ),
        Text('Email ${widget.snapshot.user.email}'),
        FilledButton(
          onPressed: busy
              ? null
              : () => _run(
                  () => widget.accountService.updateProfile({
                    'fullName': profileName.text.trim(),
                    'phone': profilePhone.text.trim(),
                  }),
                ),
          child: const Text('Simpan profil'),
        ),
        TextField(
          controller: currentPassword,
          obscureText: true,
          decoration: const InputDecoration(labelText: 'Kata sandi saat ini'),
        ),
        TextField(
          controller: newPassword,
          obscureText: true,
          decoration: const InputDecoration(labelText: 'Kata sandi baru'),
        ),
        FilledButton(
          onPressed: busy
              ? null
              : () => _run(() async {
                  if (currentPassword.text.isEmpty ||
                      newPassword.text.length < 8) {
                    throw Exception(
                      'Isi kata sandi saat ini dan kata sandi baru minimal 8 karakter.',
                    );
                  }
                  await widget.accountService.changePassword(
                    currentPassword.text,
                    newPassword.text,
                  );
                  currentPassword.clear();
                  newPassword.clear();
                }),
          child: const Text('Ubah kata sandi'),
        ),
        OutlinedButton.icon(
          onPressed: widget.onLogout,
          icon: const Icon(Icons.logout),
          label: const Text('Keluar'),
        ),
      ],
    ),
  );
  Widget _sessions() => _card(
    'Sesi aktif',
    Icons.devices,
    FutureBuilder(
      future: widget.accountService.getSessions(),
      builder: (c, s) {
        if (!s.hasData) return const LinearProgressIndicator();
        if (s.hasError) return Text('Sesi tidak dapat dimuat: ${s.error}');
        return Column(
          children: s.data!
              .map(
                (x) => ListTile(
                  title: Text(
                    '${x['deviceName'] ?? x['userAgent'] ?? 'Perangkat'}',
                  ),
                  subtitle: Text(
                    '${x['lastActiveAt'] ?? x['createdAt'] ?? ''} ${x['isCurrent'] == true ? '· Sesi ini' : ''}',
                  ),
                  trailing: x['isCurrent'] == true
                      ? null
                      : IconButton(
                          tooltip: 'Cabut sesi',
                          icon: const Icon(Icons.logout),
                          onPressed: () => _run(
                            () => widget.accountService.revokeSession(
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
  );
}
