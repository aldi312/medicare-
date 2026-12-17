import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../core/navigation/app_route.dart';
import '../../data/models/dashboard_snapshot.dart';
import '../../data/repositories/patient_feature_service.dart';
import 'patient_page_widgets.dart';

class PatientActivityPage extends StatelessWidget {
  const PatientActivityPage({
    super.key,
    required this.snapshot,
    required this.onNavigate,
  });
  final DashboardSnapshot snapshot;
  final ValueChanged<AppRoute> onNavigate;
  @override
  Widget build(BuildContext context) => PatientPageFrame(
    title: 'Aktivitas Saya',
    description: 'Ringkasan aktivitas akun Anda',
    children: [
      for (final s in <(String, IconData, List<DashboardJson>, AppRoute)>[
        (
          'Konsultasi',
          Icons.medical_services_outlined,
          snapshot.consultations,
          AppRoute.konsultasi,
        ),
        (
          'Pesanan Apotek',
          Icons.local_pharmacy_outlined,
          snapshot.orders,
          AppRoute.apotek,
        ),
        (
          'Booking Faskes',
          Icons.local_hospital_outlined,
          snapshot.facilityBookings,
          AppRoute.faskes,
        ),
        (
          'Aktivitas akun',
          Icons.history,
          snapshot.userActivityLogs,
          AppRoute.profil,
        ),
      ])
        PatientSectionCard(
          title: s.$1,
          icon: s.$2,
          child: s.$3.isEmpty
              ? patientEmptyState(
                  'Belum ada aktivitas',
                  'Aktivitas akan muncul setelah Anda menggunakan layanan.',
                )
              : Column(
                  children: s.$3
                      .take(8)
                      .map(
                        (row) => ListTile(
                          title: Text(
                            '${row['title'] ?? row['doctorName'] ?? row['facilityName'] ?? row['action'] ?? s.$1}',
                          ),
                          subtitle: Text(
                            '${row['status'] ?? row['createdAt'] ?? row['date'] ?? ''}',
                          ),
                          trailing: const Icon(Icons.chevron_right),
                          onTap: () => onNavigate(s.$4),
                        ),
                      )
                      .toList(),
                ),
        ),
    ],
  );
}

class PatientNotificationsPage extends StatefulWidget {
  const PatientNotificationsPage({
    super.key,
    required this.snapshot,
    required this.service,
    required this.onRefresh,
    required this.onNavigate,
  });
  final DashboardSnapshot snapshot;
  final PatientFeatureService service;
  final Future<void> Function() onRefresh;
  final ValueChanged<AppRoute> onNavigate;
  @override
  State<PatientNotificationsPage> createState() =>
      _PatientNotificationsPageState();
}

class _PatientNotificationsPageState extends State<PatientNotificationsPage> {
  bool busy = false;
  Future<void> _run(Future<void> Function() action) async {
    setState(() => busy = true);
    try {
      await action();
      await widget.onRefresh();
    } catch (e) {
      if (mounted)
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => PatientPageFrame(
    title: 'Notifikasi',
    description: 'Informasi terbaru terkait akun dan layanan',
    children: [
      Align(
        alignment: Alignment.centerRight,
        child: Wrap(
          spacing: 8,
          children: [
            TextButton.icon(
              key: const ValueKey('notifications-mark-all-read'),
              onPressed: busy
                  ? null
                  : () => _run(widget.service.markAllNotificationsRead),
              icon: const Icon(Icons.done_all),
              label: const Text('Tandai semua dibaca'),
            ),
            if (widget.snapshot.notifications.any(
              (notification) => notification['isRead'] == true,
            ))
              TextButton.icon(
                key: const ValueKey('notifications-clear-read'),
                onPressed: busy
                    ? null
                    : () => _run(widget.service.clearReadNotifications),
                icon: const Icon(Icons.delete_sweep_outlined),
                label: const Text('Hapus yang dibaca'),
              ),
          ],
        ),
      ),
      PatientSectionCard(
        title: 'Semua notifikasi',
        icon: Icons.notifications_none,
        child: widget.snapshot.notifications.isEmpty
            ? patientEmptyState(
                'Belum ada notifikasi',
                'Notifikasi terbaru akan muncul di sini.',
              )
            : Column(
                children: widget.snapshot.notifications.map((n) {
                  final id = '${n['id'] ?? ''}';
                  final read = n['isRead'] == true;
                  return ListTile(
                    leading: Icon(
                      read
                          ? Icons.notifications_none
                          : Icons.notifications_active,
                      color: read ? AppColors.muted : AppColors.primary,
                    ),
                    title: Text('${n['title'] ?? 'Notifikasi'}'),
                    subtitle: Text('${n['message'] ?? n['createdAt'] ?? ''}'),
                    trailing: IconButton(
                      tooltip: 'Hapus',
                      onPressed: busy
                          ? null
                          : () => _run(
                              () => widget.service.deleteNotification(id),
                            ),
                      icon: const Icon(Icons.delete_outline),
                    ),
                    onTap: () async {
                      if (!read) {
                        await _run(
                          () => widget.service.markNotificationRead(id),
                        );
                      }
                      final route = AppRoute.fromId(n['actionTab']?.toString());
                      if (route != null && mounted) widget.onNavigate(route);
                    },
                  );
                }).toList(),
              ),
      ),
    ],
  );
}

class PatientArticlesPage extends StatefulWidget {
  const PatientArticlesPage({
    super.key,
    required this.snapshot,
    required this.service,
    required this.onRefresh,
    this.selectedArticleId,
  });
  final DashboardSnapshot snapshot;
  final PatientFeatureService service;
  final Future<void> Function() onRefresh;
  final String? selectedArticleId;
  @override
  State<PatientArticlesPage> createState() => _PatientArticlesPageState();
}

class _PatientArticlesPageState extends State<PatientArticlesPage> {
  String query = '';
  String category = 'Semua';
  bool busy = false;
  @override
  Widget build(BuildContext context) {
    final categories = <String>{
      'Semua',
      ...widget.snapshot.articles.map((a) => '${a['category'] ?? 'Umum'}'),
    };
    final rows = widget.snapshot.articles
        .where(
          (a) =>
              (category == 'Semua' ||
                  '${a['category'] ?? 'Umum'}' == category) &&
              '${a['title'] ?? ''} ${a['summary'] ?? ''}'
                  .toLowerCase()
                  .contains(query.toLowerCase()),
        )
        .toList();
    return PatientPageFrame(
      title: 'Artikel Kesehatan',
      description: 'Informasi kesehatan dari Medicare+',
      children: [
        TextField(
          decoration: const InputDecoration(
            prefixIcon: Icon(Icons.search),
            hintText: 'Cari artikel',
          ),
          onChanged: (v) => setState(() => query = v),
        ),
        const SizedBox(height: 12),
        SizedBox(
          height: 40,
          child: ListView(
            scrollDirection: Axis.horizontal,
            children: categories
                .map(
                  (c) => Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      label: Text(c),
                      selected: category == c,
                      onSelected: (_) => setState(() => category = c),
                    ),
                  ),
                )
                .toList(),
          ),
        ),
        if (rows.isNotEmpty)
          LayoutBuilder(
            builder: (context, constraints) {
              final columns = constraints.maxWidth >= 960
                  ? 3
                  : constraints.maxWidth >= 600
                  ? 2
                  : 1;
              return GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: rows.length,
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: columns,
                  crossAxisSpacing: 16,
                  mainAxisSpacing: 16,
                  mainAxisExtent: 350,
                ),
                itemBuilder: (context, index) {
                  final article = rows[index];
                  final imageUrl = '${article['imageUrl'] ?? ''}';
                  final saved = widget.snapshot.bookmarkedArticleIds.contains(
                    '${article['id']}',
                  );
                  return Card(
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: () => showDialog<void>(
                        context: context,
                        builder: (dialogContext) {
                          final content = article['content'];
                          final paragraphs = content is List
                              ? content.whereType<String>().toList()
                              : ['${article['body'] ?? article['summary'] ?? ''}'];
                          return AlertDialog(
                            title: Text('${article['title'] ?? 'Artikel'}'),
                            content: SingleChildScrollView(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  if (imageUrl.isNotEmpty) ...[
                                    ClipRRect(
                                      borderRadius: BorderRadius.circular(12),
                                      child: Image.network(
                                        imageUrl,
                                        width: double.infinity,
                                        height: 180,
                                        fit: BoxFit.cover,
                                        errorBuilder: (_, _, _) =>
                                            const SizedBox.shrink(),
                                      ),
                                    ),
                                    const SizedBox(height: 12),
                                  ],
                                  for (final paragraph in paragraphs) ...[
                                    Text(paragraph),
                                    const SizedBox(height: 10),
                                  ],
                                ],
                              ),
                            ),
                            actions: [
                              TextButton(
                                onPressed: () => Navigator.pop(dialogContext),
                                child: const Text('Tutup'),
                              ),
                            ],
                          );
                        },
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          if (imageUrl.isNotEmpty)
                            Image.network(
                              imageUrl,
                              height: 150,
                              fit: BoxFit.cover,
                              errorBuilder: (_, _, _) => _articleImageFallback(
                                '${article['category'] ?? 'Umum'}',
                              ),
                            )
                          else
                            _articleImageFallback(
                              '${article['category'] ?? 'Umum'}',
                            ),
                          Expanded(
                            child: Padding(
                              padding: const EdgeInsets.all(16),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    '${article['category'] ?? 'Umum'} · ${article['readMinutes'] ?? 5} menit baca',
                                    style: const TextStyle(
                                      color: AppColors.primary,
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                  const SizedBox(height: 6),
                                  Text(
                                    '${article['title'] ?? 'Artikel'}',
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                  const SizedBox(height: 4),
                                  Expanded(
                                    child: Text(
                                      '${article['summary'] ?? ''}',
                                      maxLines: 3,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          '${article['authorName'] ?? 'Tim MediCare+'} · ${formatPatientDate(article['publishedAt'])}',
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            color: AppColors.muted,
                                            fontSize: 11,
                                          ),
                                        ),
                                      ),
                                      IconButton(
                                        tooltip: saved
                                            ? 'Hapus dari artikel tersimpan'
                                            : 'Simpan artikel',
                                        icon: Icon(
                                          saved
                                              ? Icons.bookmark
                                              : Icons.bookmark_border,
                                        ),
                                        onPressed: busy
                                            ? null
                                            : () async {
                                                setState(() => busy = true);
                                                try {
                                                  await widget.service
                                                      .toggleArticleBookmark(
                                                        '${article['id']}',
                                                      );
                                                  await widget.onRefresh();
                                                } catch (error) {
                                                  if (mounted) {
                                                    ScaffoldMessenger.of(
                                                      context,
                                                    ).showSnackBar(
                                                      SnackBar(
                                                        content: Text(
                                                          error.toString(),
                                                        ),
                                                      ),
                                                    );
                                                  }
                                                } finally {
                                                  if (mounted) {
                                                    setState(
                                                      () => busy = false,
                                                    );
                                                  }
                                                }
                                              },
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              );
            },
          ),
        if (rows.isEmpty)
          patientEmptyState(
            'Artikel tidak ditemukan',
            'Ubah kata kunci atau kategori pencarian.',
          ),
      ],
    );
  }
}

Widget _articleImageFallback(String category) => Container(
  height: 150,
  color: AppColors.ice,
  padding: const EdgeInsets.all(16),
  alignment: Alignment.centerLeft,
  child: Row(
    mainAxisAlignment: MainAxisAlignment.spaceBetween,
    children: [
      const Icon(Icons.favorite_outline, color: AppColors.primary, size: 28),
      Flexible(
        child: Text(
          category,
          textAlign: TextAlign.right,
          style: const TextStyle(
            color: AppColors.primary,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
    ],
  ),
);

class PatientProfilePage extends StatefulWidget {
  const PatientProfilePage({
    super.key,
    required this.snapshot,
    required this.service,
    required this.onRefresh,
    required this.onLogout,
  });
  final DashboardSnapshot snapshot;
  final PatientFeatureService service;
  final Future<void> Function() onRefresh;
  final Future<void> Function() onLogout;
  @override
  State<PatientProfilePage> createState() => _PatientProfilePageState();
}

class _PatientProfilePageState extends State<PatientProfilePage> {
  late final name = TextEditingController(text: widget.snapshot.user.fullName);
  late final phone = TextEditingController(
    text: '${widget.snapshot.profile['phone'] ?? ''}',
  );
  late final address = TextEditingController(
    text: '${widget.snapshot.profile['address'] ?? ''}',
  );
  late final currentPassword = TextEditingController();
  late final newPassword = TextEditingController();
  bool busy = false;
  Future<void> _run(Future<void> Function() action) async {
    setState(() => busy = true);
    try {
      await action();
      if (mounted)
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Perubahan berhasil disimpan.')),
        );
    } catch (e) {
      if (mounted)
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _editFamilyMember([DashboardJson? member]) async {
    var fullName = '${member?['fullName'] ?? ''}';
    var birthDate = '${member?['birthDate'] ?? ''}';
    var bloodType = '${member?['bloodType'] ?? ''}';
    var notes = '${member?['notes'] ?? ''}';
    var relationship = '${member?['relationship'] ?? 'Saudara'}';
    var gender = '${member?['gender'] ?? 'Perempuan'}';
    var consent = member?['consentGranted'] == true;
    String? validationError;
    final saved = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: Text(
            member == null
                ? 'Tambah anggota keluarga'
                : 'Edit anggota keluarga',
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextFormField(
                  initialValue: fullName,
                  onChanged: (value) => fullName = value,
                  decoration: const InputDecoration(labelText: 'Nama lengkap'),
                ),
                TextFormField(
                  initialValue: birthDate,
                  onChanged: (value) => birthDate = value,
                  decoration: const InputDecoration(
                    labelText: 'Tanggal lahir (YYYY-MM-DD)',
                  ),
                ),
                DropdownButtonFormField<String>(
                  initialValue: relationship,
                  decoration: const InputDecoration(labelText: 'Hubungan'),
                  items: const ['Pasangan', 'Anak', 'Orang Tua', 'Saudara']
                      .map(
                        (value) =>
                            DropdownMenuItem(value: value, child: Text(value)),
                      )
                      .toList(),
                  onChanged: (value) => setDialogState(
                    () => relationship = value ?? relationship,
                  ),
                ),
                DropdownButtonFormField<String>(
                  initialValue: gender,
                  decoration: const InputDecoration(labelText: 'Jenis kelamin'),
                  items: const ['Perempuan', 'Laki-laki']
                      .map(
                        (value) =>
                            DropdownMenuItem(value: value, child: Text(value)),
                      )
                      .toList(),
                  onChanged: (value) =>
                      setDialogState(() => gender = value ?? gender),
                ),
                TextFormField(
                  initialValue: bloodType,
                  onChanged: (value) => bloodType = value,
                  decoration: const InputDecoration(
                    labelText: 'Golongan darah',
                  ),
                ),
                TextFormField(
                  initialValue: notes,
                  onChanged: (value) => notes = value,
                  maxLines: 2,
                  decoration: const InputDecoration(labelText: 'Catatan'),
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Persetujuan berbagi rekam medis'),
                  value: consent,
                  onChanged: (value) => setDialogState(() => consent = value),
                ),
                if (validationError != null)
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Text(
                      validationError!,
                      style: const TextStyle(color: AppColors.error),
                    ),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const Text('Batal'),
            ),
            FilledButton(
              onPressed: () {
                if (fullName.trim().isEmpty ||
                    DateTime.tryParse(birthDate.trim()) == null) {
                  setDialogState(
                    () => validationError =
                        'Nama dan tanggal lahir valid wajib diisi.',
                  );
                  return;
                }
                Navigator.pop(dialogContext, true);
              },
              child: Text(member == null ? 'Tambah' : 'Simpan'),
            ),
          ],
        ),
      ),
    );
    if (saved != true || !mounted) return;
    await _run(() async {
      final payload = <String, Object?>{
        'fullName': fullName.trim(),
        'birthDate': birthDate.trim(),
        'relationship': relationship,
        'gender': gender,
        'bloodType': bloodType.trim(),
        'notes': notes.trim(),
        'consentGranted': consent,
      };
      if (member == null) {
        await widget.service.addFamilyMember(payload);
      } else {
        await widget.service.updateFamilyMember('${member['id']}', payload);
      }
      await widget.onRefresh();
    });
  }

  Future<void> _deleteFamilyMember(DashboardJson member) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Hapus anggota keluarga?'),
        content: Text(
          'Data ${member['fullName'] ?? 'anggota keluarga'} akan dihapus.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Batal'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Hapus'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    await _run(() async {
      await widget.service.deleteFamilyMember('${member['id']}');
      await widget.onRefresh();
    });
  }

  Future<void> _editFamilyReminders(DashboardJson member) async {
    final medicine = TextEditingController();
    final dosage = TextEditingController(text: '1 dosis');
    final time = TextEditingController(text: '08:00');
    final reminders =
        (member['medicationReminders'] is List
                ? (member['medicationReminders'] as List).whereType<Map>()
                : const <Map>[])
            .map((item) => Map<String, Object?>.from(item))
            .toList();
    try {
      final save = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => StatefulBuilder(
          builder: (context, setDialogState) => AlertDialog(
            title: Text('Pengingat obat: ${member['fullName'] ?? ''}'),
            content: SizedBox(
              width: 440,
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (reminders.isEmpty)
                      const Text('Belum ada pengingat obat.'),
                    for (var index = 0; index < reminders.length; index++)
                      CheckboxListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                          '${reminders[index]['medicineName'] ?? ''}',
                        ),
                        subtitle: Text(
                          '${reminders[index]['dosage'] ?? ''} · ${reminders[index]['time'] ?? ''}',
                        ),
                        value: reminders[index]['enabled'] == true,
                        onChanged: (value) => setDialogState(
                          () => reminders[index]['enabled'] = value == true,
                        ),
                        secondary: IconButton(
                          tooltip: 'Hapus pengingat',
                          onPressed: () =>
                              setDialogState(() => reminders.removeAt(index)),
                          icon: const Icon(Icons.delete_outline),
                        ),
                      ),
                    const Divider(),
                    TextField(
                      controller: medicine,
                      onChanged: (_) => setDialogState(() {}),
                      decoration: const InputDecoration(
                        labelText: 'Nama obat / vitamin',
                      ),
                    ),
                    TextField(
                      controller: dosage,
                      decoration: const InputDecoration(labelText: 'Dosis'),
                    ),
                    TextField(
                      controller: time,
                      onChanged: (_) => setDialogState(() {}),
                      decoration: const InputDecoration(
                        labelText: 'Jam (HH:MM)',
                      ),
                    ),
                    Align(
                      alignment: Alignment.centerRight,
                      child: TextButton.icon(
                        onPressed:
                            reminders.length >= 15 ||
                                medicine.text.trim().isEmpty ||
                                !RegExp(r'^([01]\d|2[0-3]):[0-5]\d$')
                                    .hasMatch(time.text.trim())
                            ? null
                            : () => setDialogState(() {
                                reminders.add({
                                  'id':
                                      'frem-${DateTime.now().microsecondsSinceEpoch}',
                                  'medicineName': medicine.text.trim(),
                                  'dosage': dosage.text.trim().isEmpty
                                      ? '1 dosis'
                                      : dosage.text.trim(),
                                  'time': time.text.trim().isEmpty
                                      ? '08:00'
                                      : time.text.trim(),
                                  'enabled': true,
                                });
                                medicine.clear();
                              }),
                        icon: const Icon(Icons.add),
                        label: const Text('Tambah pengingat'),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(dialogContext, false),
                child: const Text('Batal'),
              ),
              FilledButton(
                onPressed: () => Navigator.pop(dialogContext, true),
                child: const Text('Simpan'),
              ),
            ],
          ),
        ),
      );
      if (save != true || !mounted) return;
      await _run(() async {
        await widget.service.updateFamilyMember('${member['id']}', {
          'medicationReminders': reminders,
        });
        await widget.onRefresh();
      });
    } finally {
      medicine.dispose();
      dosage.dispose();
      time.dispose();
    }
  }

  @override
  Widget build(BuildContext context) => PatientPageFrame(
    title: 'Profil & Pengaturan',
    description: 'Kelola data, keamanan, dan keluarga',
    children: [
      PatientSectionCard(
        title: 'Data profil',
        icon: Icons.person_outline,
        child: Column(
          children: [
            TextField(
              controller: name,
              decoration: const InputDecoration(labelText: 'Nama lengkap'),
            ),
            TextField(
              controller: phone,
              decoration: const InputDecoration(labelText: 'Nomor telepon'),
            ),
            TextField(
              controller: address,
              decoration: const InputDecoration(labelText: 'Alamat'),
            ),
            const SizedBox(height: 10),
            FilledButton(
              onPressed: busy
                  ? null
                  : () => _run(() async {
                      await widget.service.updateProfile({
                        'fullName': name.text.trim(),
                        'phone': phone.text.trim(),
                        'address': address.text.trim(),
                      });
                      await widget.onRefresh();
                    }),
              child: const Text('Simpan profil'),
            ),
          ],
        ),
      ),
      PatientSectionCard(
        title: 'Keluarga',
        icon: Icons.family_restroom,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Align(
              alignment: Alignment.centerRight,
              child: FilledButton.icon(
                onPressed: busy ? null : () => _editFamilyMember(),
                icon: const Icon(Icons.person_add_alt_1),
                label: const Text('Tambah anggota keluarga'),
              ),
            ),
            for (final m in widget.snapshot.familyMembers)
              Card(
                child: Column(
                  children: [
                    ListTile(
                      title: Text(
                        '${m['fullName'] ?? m['name'] ?? 'Anggota keluarga'}',
                      ),
                      subtitle: Text(
                        '${m['relationship'] ?? ''} · ${m['birthDate'] ?? ''} · ${m['consentGranted'] == true ? 'Persetujuan medis aktif' : 'Akses medis terkunci'}',
                      ),
                      trailing: Switch(
                        value: m['consentGranted'] == true,
                        onChanged: busy
                            ? null
                            : (value) => _run(() async {
                                await widget.service.updateFamilyMember(
                                  '${m['id']}',
                                  {'consentGranted': value},
                                );
                                await widget.onRefresh();
                              }),
                      ),
                    ),
                    Wrap(
                      alignment: WrapAlignment.end,
                      spacing: 4,
                      children: [
                        TextButton.icon(
                          onPressed: busy
                              ? null
                              : () => _editFamilyReminders(m),
                          icon: const Icon(Icons.medication_outlined),
                          label: Text(
                            'Pengingat obat (${(m['medicationReminders'] as List? ?? []).length})',
                          ),
                        ),
                        IconButton(
                          tooltip: 'Edit anggota keluarga',
                          onPressed: busy ? null : () => _editFamilyMember(m),
                          icon: const Icon(Icons.edit_outlined),
                        ),
                        IconButton(
                          tooltip: 'Hapus anggota keluarga',
                          onPressed: busy ? null : () => _deleteFamilyMember(m),
                          icon: const Icon(Icons.delete_outline),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            if (widget.snapshot.familyMembers.isEmpty)
              patientEmptyState(
                'Belum ada anggota keluarga',
                'Tambahkan pasangan, anak, orang tua, atau saudara untuk mengelola layanan keluarga.',
              ),
          ],
        ),
      ),
      PatientSectionCard(
        title: 'Privasi & keamanan',
        icon: Icons.security,
        child: Column(
          children: [
            SwitchListTile(
              title: const Text('Catatan terenkripsi'),
              value:
                  widget.snapshot.profile['privacySettings'] is Map &&
                  (widget.snapshot.profile['privacySettings']
                          as Map)['encryptedNotesEnabled'] ==
                      true,
              onChanged: busy
                  ? null
                  : (v) {
                      final current =
                          widget.snapshot.profile['privacySettings'] is Map
                          ? Map<String, Object?>.from(
                              widget.snapshot.profile['privacySettings'] as Map,
                            )
                          : <String, Object?>{};
                      _run(() async {
                        await widget.service.updatePrivacySettings({
                          ...current,
                          'encryptedNotesEnabled': v,
                        });
                        await widget.onRefresh();
                      });
                    },
            ),
            TextField(
              controller: currentPassword,
              obscureText: true,
              decoration: const InputDecoration(
                labelText: 'Kata sandi saat ini',
              ),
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
                      await widget.service.changePassword(
                        currentPassword.text,
                        newPassword.text,
                      );
                      currentPassword.clear();
                      newPassword.clear();
                    }),
              child: const Text('Ubah kata sandi'),
            ),
          ],
        ),
      ),
      PatientSectionCard(
        title: 'Sesi aktif',
        icon: Icons.devices,
        child: FutureBuilder(
          future: widget.service.getSessions(),
          builder: (context, state) {
            if (state.hasError)
              return Text('Sesi tidak dapat dimuat: ${state.error}');
            if (!state.hasData) return const LinearProgressIndicator();
            return Column(
              children: state.data!
                  .map(
                    (s) => ListTile(
                      title: Text(
                        '${s['deviceName'] ?? s['userAgent'] ?? 'Perangkat'}',
                      ),
                      subtitle: Text(
                        '${s['lastActiveAt'] ?? s['createdAt'] ?? ''}',
                      ),
                      trailing: IconButton(
                        tooltip: 'Akhiri sesi',
                        icon: const Icon(Icons.logout),
                        onPressed: () => _run(() async {
                          await widget.service.revokeSession('${s['id']}');
                          await widget.onRefresh();
                        }),
                      ),
                    ),
                  )
                  .toList(),
            );
          },
        ),
      ),
      OutlinedButton.icon(
        onPressed: busy
            ? null
            : () async {
                final ok = await showDialog<bool>(
                  context: context,
                  builder: (c) => AlertDialog(
                    title: const Text('Keluar dari akun?'),
                    content: const Text('Sesi saat ini akan diakhiri.'),
                    actions: [
                      TextButton(
                        onPressed: () => Navigator.pop(c, false),
                        child: const Text('Batal'),
                      ),
                      FilledButton(
                        onPressed: () => Navigator.pop(c, true),
                        child: const Text('Keluar'),
                      ),
                    ],
                  ),
                );
                if (ok == true) await widget.onLogout();
              },
        icon: const Icon(Icons.logout),
        label: const Text('Keluar'),
      ),
    ],
  );
}
