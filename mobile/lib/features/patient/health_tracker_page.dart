import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../data/models/dashboard_snapshot.dart';
import '../../data/repositories/patient_feature_service.dart';
import 'patient_page_widgets.dart';

class HealthTrackerPage extends StatefulWidget {
  const HealthTrackerPage({
    super.key,
    required this.snapshot,
    required this.service,
    required this.onRefresh,
  });

  final DashboardSnapshot snapshot;
  final PatientFeatureService service;
  final Future<void> Function() onRefresh;

  @override
  State<HealthTrackerPage> createState() => _HealthTrackerPageState();
}

class _HealthTrackerPageState extends State<HealthTrackerPage> {
  final _formKey = GlobalKey<FormState>();
  final _controllers = <String, TextEditingController>{
    for (final key in [
      'systolic',
      'diastolic',
      'heartRate',
      'weightKg',
      'heightCm',
      'bloodSugarMgDl',
      'spo2Percent',
      'temperatureC',
      'sleepHours',
      'exerciseMinutes',
      'waterMl',
      'notes',
    ])
      key: TextEditingController(),
  };
  final _goalControllers = <String, TextEditingController>{
    for (final key in [
      'targetWeightKg',
      'dailyWaterMl',
      'dailyExerciseMinutes',
      'targetSleepHours',
      'reminderCheckupTime',
    ])
      key: TextEditingController(),
  };
  String _sleepQuality = 'Baik';
  String _range = '30 hari';
  String _chartKey = 'weightKg';
  String? _error;
  bool _savingMetric = false;
  bool _savingGoals = false;

  @override
  void dispose() {
    for (final controller in [
      ..._controllers.values,
      ..._goalControllers.values,
    ]) {
      controller.dispose();
    }
    super.dispose();
  }

  List<DashboardJson> get _metrics {
    final now = DateTime.now();
    final days = switch (_range) {
      '7 hari' => 7,
      '90 hari' => 90,
      _ => 30,
    };
    return widget.snapshot.healthMetrics
        .where((metric) {
          final date = DateTime.tryParse(patientText(metric['recordedAt']));
          return date != null && now.difference(date).inDays <= days;
        })
        .toList(growable: false);
  }

  double? _num(DashboardJson metric, String key) =>
      metric[key] is num ? (metric[key] as num).toDouble() : null;

  double? get _bmi {
    final latest = widget.snapshot.healthMetrics.isEmpty
        ? null
        : widget.snapshot.healthMetrics.last;
    final weight = _num(latest ?? {}, 'weightKg');
    final height = _num(latest ?? {}, 'heightCm');
    if (weight == null || height == null || height == 0) return null;
    return weight / ((height / 100) * (height / 100));
  }

  Future<void> _saveMetric() async {
    if (!_formKey.currentState!.validate()) return;
    final body = <String, Object?>{};
    for (final key in _controllers.keys) {
      if (key == 'notes') {
        if (_controllers[key]!.text.trim().isNotEmpty)
          body[key] = _controllers[key]!.text.trim();
        continue;
      }
      final value = _controllers[key]!.text.trim();
      if (value.isNotEmpty) body[key] = double.parse(value);
    }
    if (_controllers['sleepQuality'] != null)
      body['sleepQuality'] = _sleepQuality;
    else
      body['sleepQuality'] = _sleepQuality;
    setState(() {
      _savingMetric = true;
      _error = null;
    });
    try {
      await widget.service.logHealthMetric(body);
      for (final controller in _controllers.values) {
        controller.clear();
      }
      await widget.onRefresh();
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _savingMetric = false);
    }
  }

  Future<void> _saveGoals() async {
    final current = widget.snapshot.healthGoals;
    if (current == null) {
      setState(() => _error = 'Target kesehatan belum dikirim oleh server.');
      return;
    }
    setState(() {
      _savingGoals = true;
      _error = null;
    });
    try {
      final body = <String, Object?>{};
      for (final key in [
        'targetWeightKg',
        'dailyWaterMl',
        'dailyExerciseMinutes',
        'targetSleepHours',
      ]) {
        final text = _goalControllers[key]!.text.trim();
        body[key] = text.isEmpty ? current[key] : double.parse(text);
      }
      final time = _goalControllers['reminderCheckupTime']!.text.trim();
      body['reminderCheckupTime'] = time.isEmpty
          ? current['reminderCheckupTime']
          : time;
      body['reminderEnabled'] = current['reminderEnabled'] == true;
      await widget.service.updateHealthGoals(body);
      await widget.onRefresh();
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _savingGoals = false);
    }
  }

  String? _validateNumber(String? value, String field) {
    if (value == null || value.trim().isEmpty) return null;
    final number = double.tryParse(value.trim());
    if (number == null || number <= 0) return 'Masukkan angka lebih dari 0.';
    if (field == 'spo2Percent' && number > 100) return 'SpO₂ maksimal 100%.';
    if ((field == 'systolic' || field == 'diastolic') && number > 300)
      return 'Nilai tekanan darah tidak valid.';
    if (field == 'heartRate' && number > 250)
      return 'Detak jantung tidak valid.';
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final latest = widget.snapshot.healthMetrics.isEmpty
        ? null
        : widget.snapshot.healthMetrics.last;
    return PatientPageFrame(
      title: 'Health Tracker',
      description:
          'Ringkasan indikator kesehatan dari pengukuran yang tercatat.',
      children: [
        Wrap(
          spacing: 8,
          children: [
            for (final range in ['Hari ini', '7 hari', '30 hari', '90 hari'])
              ChoiceChip(
                label: Text(range),
                selected: _range == range,
                onSelected: (_) => setState(() => _range = range),
              ),
          ],
        ),
        const SizedBox(height: 12),
        PatientSectionCard(
          title: 'Ringkasan Terbaru',
          icon: Icons.monitor_heart_outlined,
          child: latest == null
              ? patientEmptyState(
                  'Belum ada pengukuran',
                  'Catat indikator kesehatan untuk melihat ringkasan.',
                )
              : Wrap(
                  spacing: 12,
                  runSpacing: 10,
                  children: [
                    _metricValue(
                      'Tekanan darah',
                      '${patientText(latest['systolic'])}/${patientText(latest['diastolic'])} mmHg',
                    ),
                    _metricValue(
                      'Detak jantung',
                      '${patientText(latest['heartRate'])} bpm',
                    ),
                    _metricValue(
                      'Berat badan',
                      '${patientText(latest['weightKg'])} kg',
                    ),
                    _metricValue(
                      'BMI',
                      _bmi == null ? '—' : _bmi!.toStringAsFixed(1),
                    ),
                    _metricValue(
                      'SpO₂',
                      '${patientText(latest['spo2Percent'])}%',
                    ),
                    _metricValue(
                      'Tidur',
                      '${patientText(latest['sleepHours'])} jam',
                    ),
                  ],
                ),
        ),
        const SizedBox(height: 12),
        PatientSectionCard(
          title: 'Tren Pengukuran',
          icon: Icons.show_chart,
          child: Column(
            children: [
              DropdownButtonFormField<String>(
                value: _chartKey,
                decoration: const InputDecoration(labelText: 'Indikator'),
                items:
                    const [
                          ('weightKg', 'Berat Badan (kg)'),
                          ('systolic', 'Tekanan Sistolik (mmHg)'),
                          ('heartRate', 'Detak Jantung (bpm)'),
                          ('bloodSugarMgDl', 'Gula Darah (mg/dL)'),
                          ('spo2Percent', 'SpO₂ (%)'),
                          ('sleepHours', 'Durasi Tidur (jam)'),
                          ('exerciseMinutes', 'Aktivitas (menit)'),
                          ('waterMl', 'Air Minum (ml)'),
                        ]
                        .map(
                          (entry) => DropdownMenuItem(
                            value: entry.$1,
                            child: Text(entry.$2),
                          ),
                        )
                        .toList(),
                onChanged: (value) =>
                    setState(() => _chartKey = value ?? 'weightKg'),
              ),
              const SizedBox(height: 14),
              _MetricTrendChart(metrics: _metrics, keyName: _chartKey),
              const SizedBox(height: 8),
              Text('${_metrics.length} pengukuran dalam $_range'),
            ],
          ),
        ),
        const SizedBox(height: 12),
        PatientSectionCard(
          title: 'Catat Metrik Kesehatan Manual',
          icon: Icons.add_circle_outline,
          child: Form(
            key: _formKey,
            child: Column(
              children: [
                Wrap(
                  spacing: 10,
                  runSpacing: 8,
                  children: [
                    for (final field in const [
                      ('systolic', 'Sistolik (mmHg)'),
                      ('diastolic', 'Diastolik (mmHg)'),
                      ('heartRate', 'Detak jantung (bpm)'),
                      ('weightKg', 'Berat (kg)'),
                      ('heightCm', 'Tinggi (cm)'),
                      ('bloodSugarMgDl', 'Gula darah (mg/dL)'),
                      ('spo2Percent', 'SpO₂ (%)'),
                      ('temperatureC', 'Suhu (°C)'),
                      ('sleepHours', 'Tidur (jam)'),
                      ('exerciseMinutes', 'Olahraga (menit)'),
                      ('waterMl', 'Air minum (ml)'),
                    ])
                      SizedBox(
                        width: MediaQuery.sizeOf(context).width < 460
                            ? double.infinity
                            : 210,
                        child: TextFormField(
                          key: ValueKey('tracker-input-${field.$1}'),
                          controller: _controllers[field.$1],
                          keyboardType: const TextInputType.numberWithOptions(
                            decimal: true,
                          ),
                          validator: (value) =>
                              _validateNumber(value, field.$1),
                          decoration: InputDecoration(
                            labelText: field.$2,
                            border: const OutlineInputBorder(),
                          ),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  value: _sleepQuality,
                  decoration: const InputDecoration(
                    labelText: 'Kualitas tidur',
                  ),
                  items: const ['Baik', 'Cukup', 'Kurang']
                      .map(
                        (item) =>
                            DropdownMenuItem(value: item, child: Text(item)),
                      )
                      .toList(),
                  onChanged: (value) =>
                      setState(() => _sleepQuality = value ?? 'Baik'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _controllers['notes'],
                  maxLength: 240,
                  decoration: const InputDecoration(
                    labelText: 'Catatan opsional',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 10),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton.icon(
                    key: const ValueKey('tracker-save'),
                    onPressed: _savingMetric ? null : _saveMetric,
                    icon: _savingMetric
                        ? const SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.save_outlined),
                    label: Text(
                      _savingMetric ? 'Menyimpan...' : 'Simpan Pengukuran',
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        PatientSectionCard(
          title: 'Target & Pengingat Pemeriksaan',
          icon: Icons.flag_outlined,
          child: widget.snapshot.healthGoals == null
              ? patientEmptyState(
                  'Target tidak tersedia',
                  'Server belum mengirim target kesehatan akun ini.',
                )
              : Column(
                  children: [
                    for (final field in const [
                      ('targetWeightKg', 'Target berat (kg)'),
                      ('dailyWaterMl', 'Target air harian (ml)'),
                      ('dailyExerciseMinutes', 'Target olahraga (menit)'),
                      ('targetSleepHours', 'Target tidur (jam)'),
                      ('reminderCheckupTime', 'Jam pengingat (HH:mm)'),
                    ])
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: TextField(
                          controller: _goalControllers[field.$1],
                          decoration: InputDecoration(
                            labelText: field.$2,
                            hintText: patientText(
                              widget.snapshot.healthGoals![field.$1],
                            ),
                            border: const OutlineInputBorder(),
                          ),
                        ),
                      ),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Aktifkan pengingat'),
                      value:
                          widget.snapshot.healthGoals!['reminderEnabled'] ==
                          true,
                      onChanged: (enabled) async {
                        try {
                          await widget.service.updateHealthGoals({
                            ...widget.snapshot.healthGoals!,
                            'reminderEnabled': enabled,
                          });
                          await widget.onRefresh();
                        } catch (error) {
                          setState(() => _error = error.toString());
                        }
                      },
                    ),
                    SizedBox(
                      width: double.infinity,
                      child: OutlinedButton(
                        key: const ValueKey('tracker-save-goals'),
                        onPressed: _savingGoals ? null : _saveGoals,
                        child: Text(
                          _savingGoals ? 'Menyimpan...' : 'Simpan Target',
                        ),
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
          title: 'Riwayat Pengukuran',
          icon: Icons.history_outlined,
          child: widget.snapshot.healthMetrics.isEmpty
              ? patientEmptyState(
                  'Belum ada riwayat',
                  'Pengukuran tersimpan akan muncul di sini.',
                )
              : Column(
                  children: [
                    for (final metric in widget.snapshot.healthMetrics.reversed)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(formatPatientDate(metric['recordedAt'])),
                        subtitle: Text(
                          'Tekanan ${patientText(metric['systolic'])}/${patientText(metric['diastolic'])} • Nadi ${patientText(metric['heartRate'])} • Berat ${patientText(metric['weightKg'])} kg',
                        ),
                      ),
                  ],
                ),
        ),
      ],
    );
  }

  Widget _metricValue(String label, String value) => SizedBox(
    width: 145,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          value,
          style: const TextStyle(
            color: AppColors.navy,
            fontWeight: FontWeight.w700,
          ),
        ),
        Text(
          label,
          style: const TextStyle(color: AppColors.muted, fontSize: 12),
        ),
      ],
    ),
  );
}

class _MetricTrendChart extends StatelessWidget {
  const _MetricTrendChart({required this.metrics, required this.keyName});

  final List<DashboardJson> metrics;
  final String keyName;

  @override
  Widget build(BuildContext context) {
    final values = metrics
        .map(
          (metric) => metric[keyName] is num
              ? (metric[keyName] as num).toDouble()
              : null,
        )
        .whereType<double>()
        .toList(growable: false);
    if (values.isEmpty) {
      return patientEmptyState(
        'Belum cukup data',
        'Grafik akan muncul setelah pengukuran tersimpan.',
        icon: Icons.show_chart,
      );
    }
    return SizedBox(
      key: const ValueKey('tracker-trend-chart'),
      height: 150,
      width: double.infinity,
      child: CustomPaint(painter: _MetricPainter(values)),
    );
  }
}

class _MetricPainter extends CustomPainter {
  const _MetricPainter(this.values);
  final List<double> values;

  @override
  void paint(Canvas canvas, Size size) {
    final grid = Paint()
      ..color = const Color(0xFFE2E8F0)
      ..strokeWidth = 1;
    for (var i = 0; i < 4; i++) {
      final y = i * size.height / 3;
      canvas.drawLine(Offset(0, y), Offset(size.width, y), grid);
    }
    if (values.length == 1) {
      final dot = Paint()..color = AppColors.primary;
      canvas.drawCircle(Offset(size.width / 2, size.height / 2), 4, dot);
      return;
    }
    final minValue = values.reduce((a, b) => a < b ? a : b);
    final maxValue = values.reduce((a, b) => a > b ? a : b);
    final span = maxValue - minValue;
    final points = <Offset>[];
    for (var i = 0; i < values.length; i++) {
      final x = i * size.width / (values.length - 1);
      final normalized = span == 0 ? .5 : (values[i] - minValue) / span;
      points.add(Offset(x, size.height - normalized * (size.height - 12) - 6));
    }
    final line = Paint()
      ..color = AppColors.primary
      ..strokeWidth = 2.5
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;
    final path = Path()..moveTo(points.first.dx, points.first.dy);
    for (final point in points.skip(1)) {
      path.lineTo(point.dx, point.dy);
    }
    canvas.drawPath(path, line);
    final dot = Paint()..color = AppColors.primary;
    for (final point in points) {
      canvas.drawCircle(point, 3.5, dot);
    }
  }

  @override
  bool shouldRepaint(covariant _MetricPainter oldDelegate) =>
      oldDelegate.values != values;
}
