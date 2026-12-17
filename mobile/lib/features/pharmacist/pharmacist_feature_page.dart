import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../core/navigation/app_route.dart';
import '../../data/models/dashboard_snapshot.dart';
import '../../data/repositories/patient_feature_service.dart';
import '../../data/repositories/pharmacist_feature_service.dart';
import '../patient/patient_page_widgets.dart';

class PharmacistFeaturePage extends StatefulWidget {
  const PharmacistFeaturePage({
    super.key,
    required this.route,
    required this.snapshot,
    required this.service,
    required this.accountService,
    required this.onRefresh,
    required this.onNavigate,
    required this.onLogout,
  });
  final AppRoute route;
  final DashboardSnapshot snapshot;
  final PharmacistFeatureService service;
  final PatientFeatureService accountService;
  final Future<void> Function() onRefresh;
  final ValueChanged<AppRoute> onNavigate;
  final Future<void> Function() onLogout;
  @override
  State<PharmacistFeaturePage> createState() => _PharmacistFeaturePageState();
}

class _PharmacistFeaturePageState extends State<PharmacistFeaturePage> {
  final search = TextEditingController();
  final name = TextEditingController();
  final generic = TextEditingController();
  final price = TextEditingController(text: '25000');
  final stock = TextEditingController(text: '40');
  String category = 'Demam & Nyeri';
  bool prescriptionRequired = false;
  bool busy = false;
  String? error;
  @override
  void dispose() {
    search.dispose();
    name.dispose();
    generic.dispose();
    price.dispose();
    stock.dispose();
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

  String _t(DashboardJson row, String key, [String fallback = '—']) {
    final v = row[key];
    return v == null || '$v'.isEmpty ? fallback : '$v';
  }

  List<DashboardJson> get orders => widget.snapshot.orders;
  List<DashboardJson> get pending => orders
      .where((o) => o['status'] == 'Menunggu Verifikasi Apoteker')
      .toList();
  @override
  Widget build(BuildContext context) {
    final title = switch (widget.route) {
      AppRoute.apotekerPortal => 'Dashboard Apoteker',
      AppRoute.pharmacistPrescriptionQueue => 'Antrean Resep',
      AppRoute.pharmacistPrescriptionVerification => 'Verifikasi Resep',
      AppRoute.pharmacistOrders => 'Pesanan Obat',
      AppRoute.pharmacistCatalog => 'Katalog Obat',
      AppRoute.pharmacistStock => 'Manajemen Stok',
      AppRoute.pharmacistTransactions => 'Riwayat Transaksi',
      AppRoute.pharmacistProfile => 'Profil Apoteker',
      _ => 'Pengaturan',
    };
    return PatientPageFrame(
      title: title,
      description: 'Apotek Sentra MediCare+ Berizin',
      children: [
        if (error != null) PatientErrorMessage(message: error!),
        if (busy) const LinearProgressIndicator(),
        ..._page(),
      ],
    );
  }

  List<Widget> _page() {
    switch (widget.route) {
      case AppRoute.apotekerPortal:
        return [
          _dashboardMetrics(),
          _section(
            'Antrean resep & pesanan',
            Icons.receipt_long,
            _ordersList(pendingOnly: true, detail: true),
          ),
          _section(
            'Stok menipis',
            Icons.warning_amber,
            Column(
              children: [
                for (final m
                    in widget.snapshot.medicines
                        .where((m) => (m['stock'] as num? ?? 0) <= 10)
                        .take(5))
                  ListTile(
                    title: Text(_t(m, 'name')),
                    subtitle: Text(
                      'Stok ${_t(m, 'stock', '0')} ${_t(m, 'unit', '')}',
                    ),
                  ),
              ],
            ),
          ),
          _section(
            'Navigasi cepat',
            Icons.grid_view,
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final x in [
                  (AppRoute.pharmacistPrescriptionQueue, 'Antrean resep'),
                  (AppRoute.pharmacistPrescriptionVerification, 'Verifikasi'),
                  (AppRoute.pharmacistOrders, 'Pesanan'),
                  (AppRoute.pharmacistCatalog, 'Katalog'),
                  (AppRoute.pharmacistStock, 'Stok'),
                  (AppRoute.pharmacistTransactions, 'Transaksi'),
                ])
                  ActionChip(
                    label: Text(x.$2),
                    onPressed: () => widget.onNavigate(x.$1),
                  ),
              ],
            ),
          ),
        ];
      case AppRoute.pharmacistPrescriptionQueue:
        return [
          _section(
            'Resep terkait pesanan apotek',
            Icons.receipt_long,
            _prescriptionQueue(),
          ),
        ];
      case AppRoute.pharmacistPrescriptionVerification:
        return [
          _section(
            'Menunggu verifikasi',
            Icons.fact_check,
            _ordersList(pendingOnly: true, detail: true, actions: true),
          ),
        ];
      case AppRoute.pharmacistOrders:
        return [
          _section(
            'Semua pesanan',
            Icons.local_shipping,
            _ordersList(detail: true, actions: true),
          ),
        ];
      case AppRoute.pharmacistCatalog:
        return [_catalog()];
      case AppRoute.pharmacistStock:
        return [_stock()];
      case AppRoute.pharmacistTransactions:
        return [_transactions()];
      case AppRoute.pharmacistProfile:
        return [
          _section(
            'Informasi akun',
            Icons.person_outline,
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Nama: ${widget.snapshot.user.fullName}'),
                Text('Email: ${widget.snapshot.user.email}'),
                Text('Role: Apoteker'),
                const SizedBox(height: 8),
                const Text(
                  'API profil profesional apoteker tidak tersedia; data ditampilkan dari akun bootstrap.',
                ),
              ],
            ),
          ),
        ];
      case AppRoute.pharmacistSettings:
        return [_settings()];
      default:
        return [_dashboardMetrics()];
    }
  }

  Widget _section(String title, IconData icon, Widget child) =>
      PatientSectionCard(title: title, icon: icon, child: child);
  Widget _dashboardMetrics() => Wrap(
    spacing: 10,
    runSpacing: 10,
    children: [
      for (final x in [
        (
          'Resep terkait',
          widget.snapshot.prescriptions.length,
          Icons.receipt_long,
        ),
        ('Menunggu verifikasi', pending.length, Icons.pending_actions),
        ('Pesanan', orders.length, Icons.local_shipping),
        ('Jenis obat', widget.snapshot.medicines.length, Icons.medication),
      ])
        SizedBox(
          width: 160,
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(x.$3, color: AppColors.primary),
                  Text(
                    '${x.$2}',
                    style: Theme.of(context).textTheme.headlineSmall,
                  ),
                  Text(x.$1),
                ],
              ),
            ),
          ),
        ),
    ],
  );
  Widget _prescriptionQueue() {
    final rows = widget.snapshot.prescriptions
        .where((p) => orders.any((o) => o['prescriptionId'] == p['id']))
        .toList();
    if (rows.isEmpty) {
      return patientEmptyState(
        'Belum ada resep pada antrean',
        'Resep muncul di sini jika tersedia melalui pesanan apotek dan bootstrap.',
      );
    }
    return Column(
      children: [
        for (final rx in rows)
          ListTile(
            title: Text('Resep ${_t(rx, 'id')} · ${_t(rx, 'status')}'),
            subtitle: Text(
              'Dokter ${_t(rx, 'doctorName')} · Pasien ${_t(rx, 'patientId')}',
            ),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => _showPrescription(rx),
          ),
      ],
    );
  }

  Widget _ordersList({
    bool pendingOnly = false,
    bool detail = false,
    bool actions = false,
  }) {
    final rows = (pendingOnly ? pending : orders)
        .where(
          (o) => '${o['id']} ${o['patientName']} ${o['status']}'
              .toLowerCase()
              .contains(search.text.toLowerCase()),
        )
        .toList();
    return Column(
      children: [
        TextField(
          controller: search,
          decoration: const InputDecoration(
            prefixIcon: Icon(Icons.search),
            labelText: 'Cari pesanan atau pasien',
          ),
          onChanged: (_) => setState(() {}),
        ),
        if (rows.isEmpty)
          patientEmptyState(
            'Tidak ada pesanan',
            'Pesanan yang dikirim ke apotek akan muncul di sini.',
          ),
        for (final o in rows) _orderCard(o, detail: detail, actions: actions),
      ],
    );
  }

  Widget _orderCard(
    DashboardJson o, {
    bool detail = false,
    bool actions = false,
  }) {
    final items = o['items'] is List ? o['items'] as List : const [];
    final needsRx = items.any(
      (i) => i is Map && i['isPrescriptionRequired'] == true,
    );
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              '#${_t(o, 'id')} · ${_t(o, 'patientName', 'Pasien')} · ${_t(o, 'createdAt')}',
            ),
            const SizedBox(height: 6),
            Text(
              '${_t(o, 'status')} · ${formatRupiah(o['totalAmount'])}',
              style: const TextStyle(
                fontWeight: FontWeight.w700,
                color: AppColors.primary,
              ),
            ),
            for (final item in items)
              if (item is Map)
                Text(
                  '${item['medicineName'] ?? 'Obat'} × ${item['quantity'] ?? 0}',
                ),
            if (o['prescriptionId'] != null)
              Text('Resep digital: ${o['prescriptionId']}'),
            if (o['prescriptionId'] == null && needsRx)
              const Text(
                'Resep digital tidak terlampir; nama file bukan bukti resep.',
                style: TextStyle(color: AppColors.error),
              ),
            if (detail)
              TextButton(
                onPressed: () => _showOrder(o),
                child: const Text('Detail pesanan'),
              ),
            if (actions) _actions(o),
          ],
        ),
      ),
    );
  }

  Widget _actions(DashboardJson o) {
    final s = o['status'];
    final id = '${o['id']}';
    final list = <Widget>[];
    if (s == 'Menunggu Verifikasi Apoteker') {
      list.add(
        OutlinedButton(
          onPressed: busy
              ? null
              : () => _run(
                  () => widget.service.updatePharmacistOrder(id, 'Ditolak'),
                ),
          child: const Text('Tolak'),
        ),
      );
      list.add(
        FilledButton(
          onPressed:
              busy ||
                  o['prescriptionId'] == null &&
                      ((o['items'] as List? ?? []).any(
                        (i) => i is Map && i['isPrescriptionRequired'] == true,
                      ))
              ? null
              : () => _run(
                  () => widget.service.updatePharmacistOrder(
                    id,
                    'Diproses Apotek',
                  ),
                ),
          child: const Text('Verifikasi & Kemas'),
        ),
      );
    } else if (s == 'Diproses Apotek') {
      list.add(
        FilledButton(
          onPressed: busy
              ? null
              : () => _run(
                  () => widget.service.updatePharmacistOrder(
                    id,
                    'Dalam Pengiriman',
                  ),
                ),
          child: const Text('Kirim kurir'),
        ),
      );
    } else if (s == 'Dalam Pengiriman') {
      list.add(
        FilledButton(
          onPressed: busy
              ? null
              : () => _run(
                  () => widget.service.updatePharmacistOrder(id, 'Selesai'),
                ),
          child: const Text('Selesaikan'),
        ),
      );
    }
    return Wrap(spacing: 8, children: list);
  }

  void _showOrder(DashboardJson o) {
    final items = o['items'] is List ? o['items'] as List : const [];
    showDialog<void>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text('Pesanan ${_t(o, 'id')}'),
        content: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Pasien: ${_t(o, 'patientName')}'),
              Text('Status: ${_t(o, 'status')}'),
              Text('Waktu: ${_t(o, 'createdAt')}'),
              Text('Total: ${formatRupiah(o['totalAmount'])}'),
              Text(
                'Pembayaran: ${_t(o, 'paymentStatus', 'Data status pembayaran tidak tersedia')}',
              ),
              for (final i in items)
                if (i is Map)
                  Text(
                    '${i['medicineName'] ?? 'Obat'} · ${i['quantity'] ?? 0}',
                  ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c),
            child: const Text('Tutup'),
          ),
        ],
      ),
    );
  }

  void _showPrescription(DashboardJson p) {
    final matching = orders
        .where((o) => o['prescriptionId'] == p['id'])
        .toList();
    final items = p['items'] is List ? p['items'] as List : const [];
    showDialog<void>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text('Resep ${_t(p, 'id')}'),
        content: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Dokter: ${_t(p, 'doctorName')}'),
              Text('Diagnosis: ${_t(p, 'diagnosis')}'),
              Text('Pasien: ${_t(p, 'patientId')}'),
              Text('Status: ${_t(p, 'status')}'),
              Text('Diterbitkan: ${_t(p, 'issuedAt')}'),
              for (final i in items)
                if (i is Map)
                  Text(
                    '${i['medicineName'] ?? 'Obat'} · ${i['dosage'] ?? ''} · ${i['frequency'] ?? ''}',
                  ),
              if (matching.isEmpty)
                const Text(
                  'Resep tidak tertaut pada pesanan untuk verifikasi.',
                ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(c),
            child: const Text('Tutup'),
          ),
        ],
      ),
    );
  }

  Widget _catalog() {
    final rows = widget.snapshot.medicines
        .where(
          (m) => '${m['name']} ${m['genericName']} ${m['category']}'
              .toLowerCase()
              .contains(search.text.toLowerCase()),
        )
        .toList();
    return Column(
      children: [
        _section(
          'Tambah obat ke katalog',
          Icons.add_circle_outline,
          Column(
            children: [
              TextField(
                controller: name,
                decoration: const InputDecoration(
                  labelText: 'Nama obat',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: generic,
                decoration: const InputDecoration(
                  labelText: 'Zat aktif / generik',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: price,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Harga (Rp)',
                        border: OutlineInputBorder(),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextField(
                      controller: stock,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Stok',
                        border: OutlineInputBorder(),
                      ),
                    ),
                  ),
                ],
              ),
              DropdownButtonFormField<String>(
                initialValue: category,
                decoration: const InputDecoration(labelText: 'Kategori'),
                items:
                    const [
                          'Demam & Nyeri',
                          'Vitamin & Suplemen',
                          'Pencernaan',
                          'Perawatan Kulit',
                          'Obat Resep',
                        ]
                        .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                        .toList(),
                onChanged: (v) => setState(() => category = v ?? category),
              ),
              SwitchListTile(
                title: const Text('Wajib resep dokter'),
                value: prescriptionRequired,
                onChanged: (v) => setState(() => prescriptionRequired = v),
              ),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: busy ? null : _addMedicine,
                  child: const Text('Tambah ke katalog'),
                ),
              ),
            ],
          ),
        ),
        TextField(
          decoration: const InputDecoration(
            prefixIcon: Icon(Icons.search),
            labelText: 'Cari obat',
          ),
          onChanged: (v) => setState(() => search.text = v),
        ),
        for (final m in rows)
          Card(
            child: ListTile(
              title: Text(_t(m, 'name')),
              subtitle: Text(
                '${_t(m, 'genericName')} · ${_t(m, 'category')}\n${formatRupiah(m['price'])} · Stok ${_t(m, 'stock', '0')}',
              ),
              isThreeLine: true,
              trailing: Icon(
                (m['stock'] as num? ?? 0) > 0
                    ? Icons.check_circle
                    : Icons.remove_circle,
                color: (m['stock'] as num? ?? 0) > 0
                    ? AppColors.primary
                    : AppColors.error,
              ),
              onTap: () => showDialog<void>(
                context: context,
                builder: (c) => AlertDialog(
                  title: Text(_t(m, 'name')),
                  content: Text(
                    '${_t(m, 'description')}\nHarga ${formatRupiah(m['price'])}\nStok ${_t(m, 'stock')}\n${m['isPrescriptionRequired'] == true ? 'Wajib resep' : ''}',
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
          ),
        if (rows.isEmpty)
          patientEmptyState(
            'Obat tidak ditemukan',
            'Ubah kata kunci pencarian.',
          ),
      ],
    );
  }

  Future<void> _addMedicine() async {
    final parsedPrice = num.tryParse(price.text.trim());
    final parsedStock = int.tryParse(stock.text.trim());
    if (name.text.trim().isEmpty ||
        generic.text.trim().isEmpty ||
        parsedPrice == null ||
        parsedPrice <= 0 ||
        parsedStock == null ||
        parsedStock < 0) {
      setState(
        () => error = 'Isi nama dan zat aktif; harga harus lebih dari 0 dan stok tidak boleh negatif.',
      );
      return;
    }
    await _run(() async {
      await widget.service.createPharmacyMedicine({
        'name': name.text.trim(),
        'genericName': generic.text.trim(),
        'category': category,
        'price': parsedPrice,
        'stock': parsedStock,
        'isPrescriptionRequired': prescriptionRequired,
      });
      name.clear();
      generic.clear();
      price.text = '25000';
      stock.text = '40';
      prescriptionRequired = false;
    });
  }

  Widget _stock() {
    final low = widget.snapshot.medicines
        .where((m) => (m['stock'] as num? ?? 0) <= 10)
        .toList();
    return _section(
      'Informasi stok',
      Icons.inventory_2,
      Column(
        children: [
          Text(
            'Endpoint untuk penyesuaian stok dan riwayat mutasi belum tersedia; nilai di bawah hanya dapat dilihat dari katalog.',
          ),
          for (final m in widget.snapshot.medicines)
            ListTile(
              title: Text(_t(m, 'name')),
              subtitle: Text(
                'Stok ${_t(m, 'stock', '0')} ${_t(m, 'unit', '')}',
              ),
              trailing: low.contains(m)
                  ? const Chip(label: Text('Stok menipis'))
                  : null,
            ),
          if (widget.snapshot.medicines.isEmpty)
            patientEmptyState(
              'Katalog kosong',
              'Belum ada data obat pada bootstrap.',
            ),
        ],
      ),
    );
  }

  Widget _transactions() {
    final rows = orders
        .where(
          (o) => '${o['id']} ${o['patientName']} ${o['status']}'
              .toLowerCase()
              .contains(search.text.toLowerCase()),
        )
        .toList();
    return _section(
      'Transaksi pesanan apotek',
      Icons.point_of_sale,
      Column(
        children: [
          TextField(
            decoration: const InputDecoration(
              prefixIcon: Icon(Icons.search),
              labelText: 'Cari transaksi',
            ),
            onChanged: (v) => setState(() => search.text = v),
          ),
          if (widget.snapshot.payments.isEmpty)
            const Text(
              'Data pembayaran apoteker tidak dikirim bootstrap; ringkasan ini berdasarkan transaksi pesanan, bukan konfirmasi pembayaran.',
            ),
          for (final o in rows)
            ListTile(
              title: Text(
                '#${_t(o, 'id')} · ${_t(o, 'patientName', 'Pesanan')}',
              ),
              subtitle: Text('${_t(o, 'createdAt')} · ${_t(o, 'status')}'),
              trailing: Text(formatRupiah(o['totalAmount'])),
              onTap: () => _showOrder(o),
            ),
          if (rows.isEmpty)
            patientEmptyState(
              'Belum ada transaksi',
              'Tidak ada pesanan pada data layanan.',
            ),
        ],
      ),
    );
  }

  Widget _settings() => _section(
    'Akun & sesi',
    Icons.security,
    Column(
      children: [
        Text('Akun ${widget.snapshot.user.email}'),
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
                        '${x['lastActiveAt'] ?? x['createdAt'] ?? ''}',
                      ),
                      trailing: IconButton(
                        tooltip: 'Cabut sesi',
                        icon: const Icon(Icons.logout),
                        onPressed: () => _run(
                          () =>
                              widget.accountService.revokeSession('${x['id']}'),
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
  );
}
