import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../core/widgets/medicare_components.dart';

class PatientPageFrame extends StatelessWidget {
  const PatientPageFrame({
    super.key,
    required this.title,
    this.description,
    required this.children,
  });

  final String title;
  final String? description;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => ListView(
    key: ValueKey('patient-page-${title.toLowerCase().replaceAll(' ', '-')}'),
    padding: const EdgeInsets.fromLTRB(20, 20, 20, 32),
    children: [
      Text(title, style: Theme.of(context).textTheme.headlineSmall),
      if (description != null) ...[
        const SizedBox(height: 4),
        Text(description!, style: Theme.of(context).textTheme.bodySmall),
      ],
      const SizedBox(height: 20),
      ...children,
    ],
  );
}

class PatientSectionCard extends StatelessWidget {
  const PatientSectionCard({
    super.key,
    required this.title,
    required this.icon,
    required this.child,
  });

  final String title;
  final IconData icon;
  final Widget child;

  @override
  Widget build(BuildContext context) => MediCareDashboardCard(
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

class PatientErrorMessage extends StatelessWidget {
  const PatientErrorMessage({super.key, required this.message});

  final String message;

  @override
  Widget build(BuildContext context) => Container(
    key: const ValueKey('patient-feature-error'),
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: AppColors.error.withValues(alpha: .08),
      borderRadius: BorderRadius.circular(12),
    ),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Icon(Icons.error_outline, color: AppColors.error, size: 18),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            message,
            style: const TextStyle(color: AppColors.error, fontSize: 12),
          ),
        ),
      ],
    ),
  );
}

String patientText(Object? value, [String fallback = '—']) =>
    value is String && value.trim().isNotEmpty ? value.trim() : fallback;

String formatRupiah(Object? value) {
  final amount = value is num ? value.round() : int.tryParse('$value') ?? 0;
  final digits = amount.toString();
  final grouped = digits.replaceAllMapped(
    RegExp(r'\B(?=(\d{3})+(?!\d))'),
    (_) => '.',
  );
  return 'Rp $grouped';
}

String formatPatientDate(Object? value) {
  if (value is! String || value.isEmpty) return 'Tanggal tidak tersedia';
  final date = DateTime.tryParse(value);
  if (date == null) return value;
  final local = date.toLocal();
  return '${local.day.toString().padLeft(2, '0')}/${local.month.toString().padLeft(2, '0')}/${local.year}';
}

Widget patientEmptyState(String title, String description, {IconData? icon}) =>
    MediCareEmptyState(
      title: title,
      description: description,
      icon: icon ?? Icons.inbox_outlined,
    );
