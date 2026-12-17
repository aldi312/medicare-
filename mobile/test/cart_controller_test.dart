import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/data/models/dashboard_snapshot.dart';
import 'package:mobile/data/state/cart_controller.dart';

void main() {
  test('cart badge count follows React add, update, and remove semantics', () {
    final controller = CartController();
    const medicine = {'id': 'medicine-1', 'name': 'Medicine', 'stock': 5};

    expect(controller.itemCount, 0);
    controller.addToCart(medicine, 2);
    expect(controller.itemCount, 2);

    controller.addToCart(medicine, 2);
    expect(controller.itemCount, 4);

    controller.addToCart(medicine, 3);
    expect(controller.itemCount, 5);

    controller.updateCartQty('medicine-1', 7);
    expect(controller.itemCount, 7);

    controller.updateCartQty('medicine-1', 0);
    expect(controller.itemCount, 0);
    controller.dispose();
  });

  test('clearing cart removes all quantities', () {
    final controller = CartController();
    controller.addToCart(const {
      'id': 'medicine-1',
      'name': 'Medicine One',
      'stock': 5,
    }, 2);
    controller.addToCart(const {
      'id': 'medicine-2',
      'name': 'Medicine Two',
      'stock': 4,
    }, 3);

    expect(controller.itemCount, 5);
    controller.clearCart();
    expect(controller.items, isEmpty);
    expect(controller.itemCount, 0);
    controller.dispose();
  });

  test('prescription handoff adds matching bootstrap medicines once', () {
    final controller = CartController();
    final snapshot = DashboardSnapshot.fromJson({
      'user': {
        'id': 'user-1',
        'fullName': 'Patient',
        'email': 'patient@example.test',
        'role': 'patient',
      },
      'consultations': [],
      'medicalRecords': [],
      'prescriptions': [
        {
          'id': 'prescription-1',
          'items': [
            {'medicineId': 'medicine-1', 'medicineName': 'Pain reliever'},
            {'medicineName': 'Vitamin C tablet'},
          ],
        },
      ],
      'medicines': [
        {'id': 'medicine-1', 'name': 'Pain reliever', 'stock': 3},
        {'id': 'medicine-2', 'name': 'Vitamin C tablet', 'stock': 4},
      ],
      'specialties': [],
    });

    controller.sendPrescriptionToPharmacy(snapshot, 'prescription-1');
    expect(controller.itemCount, 2);
    expect(controller.pendingPharmacyPrescriptionId, 'prescription-1');

    controller.sendPrescriptionToPharmacy(snapshot, 'prescription-1');
    expect(controller.itemCount, 2);
    controller.dispose();
  });
}
