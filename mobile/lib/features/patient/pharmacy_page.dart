import 'package:flutter/material.dart';

import '../../data/models/dashboard_snapshot.dart';
import '../../data/repositories/patient_feature_service.dart';
import '../../data/state/cart_controller.dart';
import 'patient_page_widgets.dart';

class PharmacyPage extends StatefulWidget {
  const PharmacyPage({
    super.key,
    required this.snapshot,
    required this.cartController,
    required this.service,
    required this.onRefresh,
  });

  final DashboardSnapshot snapshot;
  final CartController cartController;
  final PatientFeatureService service;
  final Future<void> Function() onRefresh;

  @override
  State<PharmacyPage> createState() => _PharmacyPageState();
}

class _PharmacyPageState extends State<PharmacyPage> {
  final _search = TextEditingController();
  final _address = TextEditingController();
  String _category = 'Semua';
  String? _prescriptionId;
  String _paymentMethod = 'QRIS';
  String? _error;
  bool _checkoutBusy = false;

  @override
  void initState() {
    super.initState();
    _address.text = patientText(widget.snapshot.profile['address'], '');
    _prescriptionId = widget.cartController.pendingPharmacyPrescriptionId;
    widget.cartController.addListener(_onCartChanged);
  }

  @override
  void didUpdateWidget(covariant PharmacyPage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.cartController != widget.cartController) {
      oldWidget.cartController.removeListener(_onCartChanged);
      widget.cartController.addListener(_onCartChanged);
    }
  }

  @override
  void dispose() {
    widget.cartController.removeListener(_onCartChanged);
    _search.dispose();
    _address.dispose();
    super.dispose();
  }

  void _onCartChanged() {
    if (mounted) setState(() {});
  }

  List<DashboardJson> get _filteredMedicines {
    final query = _search.text.trim().toLowerCase();
    return widget.snapshot.medicines
        .where((medicine) {
          final matchesCategory =
              _category == 'Semua' || medicine['category'] == _category;
          final matchesSearch =
              query.isEmpty ||
              patientText(medicine['name']).toLowerCase().contains(query) ||
              patientText(medicine['genericName'])
                  .toLowerCase()
                  .contains(query);
          return matchesCategory && matchesSearch;
        })
        .toList(growable: false);
  }

  bool get _cartNeedsPrescription => widget.cartController.items.any(
    (entry) => entry.medicine['isPrescriptionRequired'] == true,
  );

  List<DashboardJson> get _eligiblePrescriptions => widget
      .snapshot
      .prescriptions
      .where((prescription) {
        if (prescription['status'] != 'Aktif') return false;
        final validUntil = DateTime.tryParse(
          patientText(prescription['validUntil']),
        );
        if (validUntil == null || validUntil.isBefore(DateTime.now()))
          return false;
        final items = prescription['items'];
        if (items is! List) return false;
        final prescribedIds = <String>{};
        final prescribedNames = <String>{};
        for (final item in items.whereType<Map>()) {
          if (item['medicineId'] is String) {
            prescribedIds.add(item['medicineId'] as String);
          }
          if (item['medicineName'] is String) {
            prescribedNames.add((item['medicineName'] as String).toLowerCase());
          }
        }
        return widget.cartController.items
            .where((entry) => entry.medicine['isPrescriptionRequired'] == true)
            .every((entry) {
              final id = patientText(entry.medicine['id']);
              final name = patientText(entry.medicine['name']).toLowerCase();
              return prescribedIds.contains(id) ||
                  prescribedNames.contains(name);
            });
      })
      .toList(growable: false);

  void _addMedicine(DashboardJson medicine) {
    final stock = medicine['stock'] is num
        ? (medicine['stock'] as num).toInt()
        : 0;
    final existing = widget.cartController.items
        .where((item) => item.medicineId == medicine['id'])
        .firstOrNull;
    if (stock <= 0 || (existing?.quantity ?? 0) >= stock) {
      setState(
        () => _error = 'Stok ${patientText(medicine['name'])} tidak mencukupi.',
      );
      return;
    }
    widget.cartController.addToCart(medicine);
    setState(() => _error = null);
  }

  Future<void> _checkout() async {
    if (widget.cartController.items.isEmpty) return;
    if (_address.text.trim().isEmpty) {
      setState(() => _error = 'Isi alamat pengiriman terlebih dahulu.');
      return;
    }
    if (_cartNeedsPrescription &&
        !_eligiblePrescriptions.any((item) => item['id'] == _prescriptionId)) {
      setState(
        () => _error = 'Pilih Resep Digital aktif yang mencakup semua obat resep di keranjang.',
      );
      return;
    }
    setState(() {
      _checkoutBusy = true;
      _error = null;
    });
    try {
      final response = await widget.service.createOrder({
        'items': [
          for (final item in widget.cartController.items)
            {'medicineId': item.medicineId, 'quantity': item.quantity},
        ],
        'shippingAddress': _address.text.trim(),
        'courier': 'MediExpress Instant',
        'paymentMethod': _paymentMethod,
        if (_cartNeedsPrescription) 'prescriptionId': _prescriptionId,
      });
      widget.cartController.reset();
      _prescriptionId = null;
      await widget.onRefresh();
      if (mounted) {
        final order = response['order'];
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Pesanan ${patientText((order as Map?)?['id'])} dibuat. Status dan pembayaran mengikuti respons backend.',
            ),
          ),
        );
      }
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _checkoutBusy = false);
    }
  }

  @override
  Widget build(BuildContext context) => PatientPageFrame(
    title: 'Apotek Online',
    description: 'Katalog obat dari apotek berizin dan pesanan akun Anda.',
    children: [
      PatientSectionCard(
        title: 'Cari Obat',
        icon: Icons.search,
        child: Column(
          children: [
            TextField(
              key: const ValueKey('pharmacy-search'),
              controller: _search,
              onChanged: (_) => setState(() {}),
              decoration: const InputDecoration(
                hintText: 'Cari nama atau kandungan obat...',
                prefixIcon: Icon(Icons.search),
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 10),
            DropdownButtonFormField<String>(
              value: _category,
              decoration: const InputDecoration(labelText: 'Kategori'),
              items:
                  [
                        'Semua',
                        ...widget.snapshot.medicines
                            .map(
                              (medicine) => patientText(medicine['category']),
                            )
                            .toSet()
                            .where((category) => category != '—'),
                      ]
                      .map(
                        (category) => DropdownMenuItem(
                          value: category,
                          child: Text(category),
                        ),
                      )
                      .toList(),
              onChanged: (value) =>
                  setState(() => _category = value ?? 'Semua'),
            ),
          ],
        ),
      ),
      const SizedBox(height: 12),
      if (widget.snapshot.medicines.isEmpty)
        patientEmptyState(
          'Katalog kosong',
          'Belum ada obat yang tersedia pada data server.',
          icon: Icons.medication_outlined,
        )
      else if (_filteredMedicines.isEmpty)
        patientEmptyState(
          'Obat tidak ditemukan',
          'Coba kata kunci atau kategori lain.',
          icon: Icons.search_off_outlined,
        )
      else
        for (final medicine in _filteredMedicines) ...[
          PatientSectionCard(
            title: patientText(medicine['name']),
            icon: Icons.medication_outlined,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(patientText(medicine['genericName'])),
                const SizedBox(height: 6),
                Text(
                  '${formatRupiah(medicine['price'])} / ${patientText(medicine['unit'])}',
                ),
                Text('Stok tersedia: ${patientText(medicine['stock'], '0')}'),
                if (medicine['isPrescriptionRequired'] == true)
                  const Padding(
                    padding: EdgeInsets.only(top: 6),
                    child: Text('Obat resep • perlu Resep Digital aktif'),
                  ),
                const SizedBox(height: 8),
                Text(patientText(medicine['description'])),
                const SizedBox(height: 8),
                TextButton.icon(
                  key: ValueKey('pharmacy-add-${patientText(medicine['id'])}'),
                  onPressed: () => _addMedicine(medicine),
                  icon: const Icon(Icons.add_shopping_cart),
                  label: const Text('Tambah ke keranjang'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
        ],
      const SizedBox(height: 8),
      PatientSectionCard(
        title: 'Keranjang (${widget.cartController.itemCount})',
        icon: Icons.shopping_cart_outlined,
        child: widget.cartController.items.isEmpty
            ? patientEmptyState(
                'Keranjang kosong',
                'Tambahkan obat dari katalog untuk membuat pesanan.',
              )
            : Column(
                children: [
                  for (final item in widget.cartController.items)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(patientText(item.medicine['name'])),
                      subtitle: Text(
                        '${item.quantity} × ${formatRupiah(item.medicine['price'])}',
                      ),
                      leading: IconButton(
                        tooltip: 'Kurangi jumlah',
                        onPressed: () => widget.cartController.updateCartQty(
                          item.medicineId,
                          item.quantity - 1,
                        ),
                        icon: const Icon(Icons.remove_circle_outline),
                      ),
                      trailing: IconButton(
                        tooltip: 'Tambah jumlah',
                        onPressed: () {
                          final stock =
                              (item.medicine['stock'] as num?)?.toInt() ?? 0;
                          if (item.quantity < stock)
                            widget.cartController.updateCartQty(
                              item.medicineId,
                              item.quantity + 1,
                            );
                        },
                        icon: const Icon(Icons.add_circle_outline),
                      ),
                    ),
                  TextField(
                    key: const ValueKey('pharmacy-shipping-address'),
                    controller: _address,
                    maxLines: 2,
                    decoration: const InputDecoration(
                      labelText: 'Alamat pengiriman',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    value: _paymentMethod,
                    decoration: const InputDecoration(
                      labelText: 'Metode pembayaran',
                    ),
                    items:
                        const [
                              'QRIS',
                              'Virtual Account BCA',
                              'GoPay / OVO',
                              'Kartu Debit/Kredit',
                            ]
                            .map(
                              (method) => DropdownMenuItem(
                                value: method,
                                child: Text(method),
                              ),
                            )
                            .toList(),
                    onChanged: (value) =>
                        setState(() => _paymentMethod = value ?? 'QRIS'),
                  ),
                  if (_cartNeedsPrescription) ...[
                    const SizedBox(height: 8),
                    DropdownButtonFormField<String>(
                      value:
                          _eligiblePrescriptions.any(
                            (rx) => rx['id'] == _prescriptionId,
                          )
                          ? _prescriptionId
                          : null,
                      decoration: const InputDecoration(
                        labelText: 'Resep Digital aktif',
                      ),
                      items: _eligiblePrescriptions
                          .map(
                            (rx) => DropdownMenuItem<String>(
                              value: patientText(rx['id']),
                              child: Text(
                                '${patientText(rx['diagnosis'])} • ${patientText(rx['doctorName'])}',
                              ),
                            ),
                          )
                          .toList(),
                      onChanged: (value) =>
                          setState(() => _prescriptionId = value),
                    ),
                    const SizedBox(height: 6),
                    const Text(
                      'Unggahan foto/PDF resep belum didukung backend. Nama file tidak diterima sebagai bukti resep.',
                    ),
                  ],
                  const SizedBox(height: 10),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton.icon(
                      key: const ValueKey('pharmacy-checkout'),
                      onPressed: _checkoutBusy ? null : _checkout,
                      icon: _checkoutBusy
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.lock_outline),
                      label: Text(_checkoutBusy ? 'Memproses...' : 'Checkout'),
                    ),
                  ),
                ],
              ),
      ),
      if (_error != null) ...[
        const SizedBox(height: 10),
        PatientErrorMessage(message: _error!),
      ],
      const SizedBox(height: 12),
      PatientSectionCard(
        title: 'Riwayat Pesanan',
        icon: Icons.receipt_long_outlined,
        child: widget.snapshot.orders.isEmpty
            ? patientEmptyState(
                'Belum ada pesanan',
                'Riwayat pesanan akan tampil setelah backend mengembalikan pesanan.',
              )
            : Column(
                children: [
                  for (final order in widget.snapshot.orders)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text('Pesanan ${patientText(order['id'])}'),
                      subtitle: Text(
                        '${patientText(order['status'])} • ${formatPatientDate(order['createdAt'])} • ${formatRupiah(order['totalAmount'])}',
                      ),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => showDialog<void>(
                        context: context,
                        builder: (context) => AlertDialog(
                          title: Text('Pesanan ${patientText(order['id'])}'),
                          content: Text(
                            'Status: ${patientText(order['status'])}\nKurir: ${patientText(order['courier'])}\nKode pelacakan: ${patientText(order['trackingCode'])}\nAlamat: ${patientText(order['shippingAddress'])}',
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
      if (widget.snapshot.payments.any(
        (payment) => payment['referenceType'] == 'pharmacy',
      )) ...[
        const SizedBox(height: 12),
        PatientSectionCard(
          title: 'Pembayaran Apotek',
          icon: Icons.payments_outlined,
          child: Column(
            children: [
              for (final payment in widget.snapshot.payments.where(
                (item) => item['referenceType'] == 'pharmacy',
              ))
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(formatRupiah(payment['amount'])),
                  subtitle: Text(
                    '${patientText(payment['method'])} • ${patientText(payment['status'])} • ${formatPatientDate(payment['paidAt'])}',
                  ),
                ),
            ],
          ),
        ),
      ],
      const Padding(
        padding: EdgeInsets.only(top: 10),
        child: Text(
          'Pembayaran yang dikembalikan API saat ini merupakan simulasi; gateway pembayaran eksternal belum tersedia.',
        ),
      ),
    ],
  );
}
