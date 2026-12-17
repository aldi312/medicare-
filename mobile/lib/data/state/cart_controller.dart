import 'dart:math' as math;

import 'package:flutter/foundation.dart';

import '../models/dashboard_snapshot.dart';

class CartEntry {
  const CartEntry({required this.medicine, required this.quantity});

  final DashboardJson medicine;
  final int quantity;

  String get medicineId => _requiredString(medicine['id'], 'medicine.id');

  CartEntry copyWith({int? quantity}) =>
      CartEntry(medicine: medicine, quantity: quantity ?? this.quantity);
}

class CartController extends ChangeNotifier {
  List<CartEntry> _items = const [];
  String? _pendingPharmacyPrescriptionId;

  List<CartEntry> get items => List.unmodifiable(_items);
  String? get pendingPharmacyPrescriptionId => _pendingPharmacyPrescriptionId;
  int get itemCount => _items.fold(0, (total, item) => total + item.quantity);

  void addToCart(DashboardJson medicine, [int quantity = 1]) {
    final id = _requiredString(medicine['id'], 'medicine.id');
    final index = _items.indexWhere((item) => item.medicineId == id);
    if (index < 0) {
      _items = [..._items, CartEntry(medicine: medicine, quantity: quantity)];
    } else {
      final stock = _requiredInt(medicine['stock'], 'medicine.stock');
      final updated = _items[index].copyWith(
        quantity: math.min(stock, _items[index].quantity + quantity).toInt(),
      );
      _items = [..._items]..[index] = updated;
    }
    notifyListeners();
  }

  void updateCartQty(String medicineId, int quantity) {
    if (quantity <= 0) {
      _items = _items
          .where((item) => item.medicineId != medicineId)
          .toList(growable: false);
    } else {
      _items = [
        for (final item in _items)
          if (item.medicineId == medicineId)
            item.copyWith(quantity: quantity)
          else
            item,
      ];
    }
    notifyListeners();
  }

  void clearCart() {
    _items = const [];
    notifyListeners();
  }

  void sendPrescriptionToPharmacy(
    DashboardSnapshot snapshot,
    String prescriptionId,
  ) {
    DashboardJson? prescription;
    for (final candidate in snapshot.prescriptions) {
      if (candidate['id'] == prescriptionId) {
        prescription = candidate;
        break;
      }
    }

    if (prescription != null) {
      final prescriptionItems = prescription['items'];
      if (prescriptionItems is! List) {
        throw const FormatException(
          'Data resep tidak berisi daftar obat yang valid.',
        );
      }
      for (final value in prescriptionItems) {
        if (value is! Map<String, dynamic>) {
          throw const FormatException(
            'Data resep berisi item obat yang tidak valid.',
          );
        }
        final medicine = _findMedicine(snapshot.medicines, value);
        if (medicine == null) continue;
        final id = _requiredString(medicine['id'], 'medicine.id');
        if (_items.any((item) => item.medicineId == id)) continue;
        _items = [..._items, CartEntry(medicine: medicine, quantity: 1)];
      }
    }

    _pendingPharmacyPrescriptionId = prescriptionId;
    notifyListeners();
  }

  void reset() {
    _items = const [];
    _pendingPharmacyPrescriptionId = null;
    notifyListeners();
  }

  DashboardJson? _findMedicine(
    List<DashboardJson> medicines,
    DashboardJson prescriptionItem,
  ) {
    final medicineId = prescriptionItem['medicineId'];
    if (medicineId is String && medicineId.isNotEmpty) {
      for (final medicine in medicines) {
        if (medicine['id'] == medicineId) return medicine;
      }
      return null;
    }

    final medicineName = prescriptionItem['medicineName'];
    if (medicineName is! String) {
      throw const FormatException(
        'Data resep tidak berisi nama obat yang valid.',
      );
    }
    final firstNamePart = medicineName.toLowerCase().split(' ').first;
    for (final medicine in medicines) {
      final name = medicine['name'];
      if (name is String && name.toLowerCase().contains(firstNamePart)) {
        return medicine;
      }
    }
    return null;
  }
}

String _requiredString(Object? value, String key) {
  if (value is! String || value.isEmpty) {
    throw FormatException('Data keranjang tidak berisi $key yang valid.');
  }
  return value;
}

int _requiredInt(Object? value, String key) {
  if (value is num) return value.toInt();
  throw FormatException('Data keranjang tidak berisi $key yang valid.');
}
