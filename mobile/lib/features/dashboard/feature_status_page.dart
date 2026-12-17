import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../core/navigation/app_route.dart';

class FeatureStatusPage extends StatelessWidget {
  const FeatureStatusPage({
    super.key,
    required this.route,
    required this.title,
    required this.onBack,
  });

  final AppRoute route;
  final String title;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    return ListView(
      key: ValueKey('route-page-${route.name}'),
      padding: const EdgeInsets.all(24),
      children: [
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            key: const ValueKey('route-back-to-dashboard'),
            onPressed: onBack,
            icon: const Icon(Icons.arrow_back),
            label: const Text('Kembali ke dashboard'),
          ),
        ),
        const SizedBox(height: 24),
        Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: Card(
              color: Colors.white,
              elevation: 0,
              shape: RoundedRectangleBorder(
                side: const BorderSide(color: AppColors.border),
                borderRadius: BorderRadius.circular(20),
              ),
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(
                      Icons.pending_outlined,
                      size: 40,
                      color: AppColors.primary,
                    ),
                    const SizedBox(height: 16),
                    Text(
                      title,
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                    const SizedBox(height: 12),
                    Text(
                      'Halaman ini belum tersedia di aplikasi Flutter. Menu navigasinya sudah disiapkan; implementasi fitur akan dilanjutkan pada batch berikutnya.',
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.bodyMedium
                          ?.copyWith(color: AppColors.muted, height: 1.5),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}
