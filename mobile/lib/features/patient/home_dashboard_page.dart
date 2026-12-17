import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/constants/app_assets.dart';
import '../../core/constants/app_colors.dart';
import '../../core/constants/app_fonts.dart';
import '../../core/navigation/app_route.dart';
import '../../data/models/dashboard_snapshot.dart';

class HomeDashboardNavigation {
  const HomeDashboardNavigation(
    this.route, {
    this.selectedDoctorId,
    this.consultationSpecialtyFilter,
    this.selectedArticleId,
  });

  final AppRoute route;
  final String? selectedDoctorId;
  final String? consultationSpecialtyFilter;
  final String? selectedArticleId;
}

typedef HomeDashboardNavigationHandler = void Function(
  HomeDashboardNavigation navigation,
);

class PatientHomeDashboardPage extends StatefulWidget {
  const PatientHomeDashboardPage({
    super.key,
    required this.snapshot,
    this.isLoading = false,
    this.error,
    this.onRetry,
    this.onNavigate,
  });

  final DashboardSnapshot? snapshot;
  final bool isLoading;
  final String? error;
  final Future<void> Function()? onRetry;
  final HomeDashboardNavigationHandler? onNavigate;

  @override
  State<PatientHomeDashboardPage> createState() =>
      _PatientHomeDashboardPageState();
}

class _PatientHomeDashboardPageState extends State<PatientHomeDashboardPage> {
  final TextEditingController _searchController = TextEditingController();
  String _searchTerm = '';

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final snapshot = widget.snapshot;
    if (snapshot == null) return _buildUnavailableData();

    final width = MediaQuery.sizeOf(context).width;
    final isWide = width >= 1024;
    final unreadCount = snapshot.notifications
        .where((notification) => notification['isRead'] != true)
        .length;
    final latestMetric = snapshot.healthMetrics.isEmpty
        ? null
        : snapshot.healthMetrics.last;
    final nextAppointment = snapshot.appointments
        .cast<DashboardJson?>()
        .firstWhere(
          (appointment) =>
              appointment?['status'] == 'Terkonfirmasi' ||
              appointment?['status'] == 'Berlangsung',
          orElse: () => null,
        );
    final searchResults = _searchResults(snapshot);
    final chartMetrics = snapshot.healthMetrics.length <= 7
        ? snapshot.healthMetrics
        : snapshot.healthMetrics.sublist(snapshot.healthMetrics.length - 7);
    final activities = _recentActivities(snapshot);

    final horizontalPadding = width >= 1024
        ? 32.0
        : width >= 640
        ? 24.0
        : 16.0;
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 1280),
        child: ListView(
          padding: EdgeInsets.fromLTRB(
            horizontalPadding,
            20,
            horizontalPadding,
            28,
          ),
          children: [
            _buildGreeting(snapshot, unreadCount, isWide),
            if (widget.error != null) ...[
              const SizedBox(height: 24),
              _buildErrorBanner(widget.error!),
            ],
            const SizedBox(height: 24),
            _buildSearch(searchResults),
            const SizedBox(height: 24),
            _buildHeroAndAppointment(nextAppointment, latestMetric, isWide),
            const SizedBox(height: 24),
            _buildServiceCards(width),
            const SizedBox(height: 24),
            _buildHealthAndActivity(
              chartMetrics,
              latestMetric,
              activities,
              isWide,
            ),
            const SizedBox(height: 24),
            _buildRecommendedDoctors(snapshot, width),
            const SizedBox(height: 24),
            _buildArticles(snapshot, width),
          ],
        ),
      ),
    );
  }

  Widget _buildUnavailableData() {
    if (widget.isLoading) {
      return Center(
        child: Container(
          margin: const EdgeInsets.all(16),
          padding: const EdgeInsets.all(32),
          decoration: _cardDecoration(),
          child: const Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                width: 20,
                height: 20,
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: AppColors.primary,
                ),
              ),
              SizedBox(width: 10),
              Text(
                'Memuat ringkasan kesehatan Anda...',
                style: TextStyle(fontSize: 14, color: AppColors.muted),
              ),
            ],
          ),
        ),
      );
    }
    if (widget.error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: _buildErrorBanner(widget.error!),
        ),
      );
    }
    return const Center(
      child: Text(
        'Data ringkasan kesehatan tidak tersedia.',
        style: TextStyle(fontSize: 14, color: AppColors.muted),
      ),
    );
  }

  Widget _buildGreeting(
    DashboardSnapshot snapshot,
    int unreadCount,
    bool isWide,
  ) {
    final avatarUrl = _stringValue(snapshot.profile['avatarUrl']);
    return Row(
      children: [
        Material(
          color: Colors.transparent,
          child: InkWell(
            key: const ValueKey('home-profile-action'),
            borderRadius: BorderRadius.circular(16),
            onTap: () =>
                _navigate(const HomeDashboardNavigation(AppRoute.profil)),
            child: _ProfileAvatar(
              imageUrl: avatarUrl,
              name: snapshot.user.fullName,
              size: 44,
            ),
          ),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                '${_greeting(DateTime.now())},',
                style: const TextStyle(
                  fontSize: 12,
                  height: 16 / 12,
                  color: AppColors.muted,
                  fontWeight: FontWeight.w500,
                ),
              ),
              Text(
                snapshot.user.fullName,
                key: const ValueKey('home-user-name'),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: AppColors.navy,
                  fontSize: isWide ? 24 : 18,
                  height: isWide ? 32 / 24 : 28 / 18,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
        ),
        if (isWide)
          _NotificationAction(
            unreadCount: unreadCount,
            onPressed: () =>
                _navigate(const HomeDashboardNavigation(AppRoute.notifikasi)),
          ),
      ],
    );
  }

  Widget _buildErrorBanner(String message) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xFFFFF1F2),
        border: Border.all(color: const Color(0xFFFECACA)),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Row(
        children: [
          const Icon(Icons.error_outline, size: 16, color: Color(0xFFDC2626)),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              style: TextStyle(
                fontSize: MediaQuery.sizeOf(context).width >= 640 ? 14 : 12,
                color: const Color(0xFF991B1B),
              ),
            ),
          ),
          const SizedBox(width: 8),
          TextButton(
            onPressed: widget.onRetry,
            style: TextButton.styleFrom(
              foregroundColor: const Color(0xFFB91C1C),
              backgroundColor: Colors.white,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              minimumSize: const Size(0, 40),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
                side: const BorderSide(color: Color(0xFFFECACA)),
              ),
            ),
            child: const Text(
              'Muat Ulang',
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSearch(_HomeSearchResults? results) {
    return Column(
      children: [
        TextField(
          key: const ValueKey('home-search'),
          controller: _searchController,
          onChanged: (value) => setState(() => _searchTerm = value),
          textInputAction: TextInputAction.search,
          decoration: InputDecoration(
            hintText:
                'Cari dokter, spesialisasi, obat, rumah sakit, atau artikel...',
            hintStyle: const TextStyle(color: AppColors.muted, fontSize: 14),
            prefixIcon: const Icon(
              Icons.search,
              size: 16,
              color: AppColors.muted,
            ),
            filled: true,
            fillColor: Colors.white,
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 16,
              vertical: 12,
            ),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(16),
              borderSide: BorderSide(color: _borderColor),
            ),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(16),
              borderSide: BorderSide(color: _borderColor),
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(16),
              borderSide: const BorderSide(
                color: AppColors.primary,
                width: 1.5,
              ),
            ),
          ),
        ),
        if (results != null) ...[
          const SizedBox(height: 8),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Colors.white,
              border: Border.all(color: _borderColor),
              borderRadius: BorderRadius.circular(16),
              boxShadow: const [
                BoxShadow(
                  color: Color(0x14000000),
                  blurRadius: 16,
                  offset: Offset(0, 5),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Hasil Pencarian untuk “$_searchTerm”',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: AppColors.muted,
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    TextButton(
                      key: const ValueKey('home-search-close'),
                      onPressed: () {
                        _searchController.clear();
                        setState(() => _searchTerm = '');
                      },
                      style: TextButton.styleFrom(
                        foregroundColor: AppColors.primary,
                        minimumSize: const Size(40, 40),
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                      ),
                      child: const Text(
                        'Tutup',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                if (results.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 8),
                    child: Text(
                      'Tidak ditemukan hasil yang cocok. Coba tanya AI Health Assistant.',
                      style: TextStyle(fontSize: 14, color: AppColors.muted),
                    ),
                  )
                else
                  _buildSearchResultTiles(results),
              ],
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildSearchResultTiles(_HomeSearchResults results) {
    final tiles = <Widget>[];
    for (final doctor in results.doctors.take(3)) {
      tiles.add(
        _SearchResultTile(
          key: ValueKey('home-search-doctor-${_stringValue(doctor['id'])}'),
          title: _stringValue(doctor['fullName']),
          subtitle: _stringValue(doctor['specialtyName']),
          onTap: () => _navigate(
            HomeDashboardNavigation(
              AppRoute.konsultasi,
              selectedDoctorId: _stringValue(doctor['id']),
              consultationSpecialtyFilter: _stringValue(
                doctor['specialtyName'],
              ),
            ),
          ),
        ),
      );
    }
    for (final medicine in results.medicines.take(2)) {
      tiles.add(
        _SearchResultTile(
          key: ValueKey('home-search-medicine-${_stringValue(medicine['id'])}'),
          title: _stringValue(medicine['name']),
          subtitle:
              'Apotek · ${_formatRupiah(_numberValue(medicine['price']))}',
          onTap: () =>
              _navigate(const HomeDashboardNavigation(AppRoute.apotek)),
        ),
      );
    }
    for (final facility in results.facilities.take(2)) {
      tiles.add(
        _SearchResultTile(
          key: ValueKey('home-search-facility-${_stringValue(facility['id'])}'),
          title: _stringValue(facility['name']),
          subtitle:
              '${_stringValue(facility['type'])} · ${_stringValue(facility['city'])}',
          onTap: () =>
              _navigate(const HomeDashboardNavigation(AppRoute.faskes)),
        ),
      );
    }
    for (final article in results.articles.take(2)) {
      tiles.add(
        _SearchResultTile(
          key: ValueKey('home-search-article-${_stringValue(article['id'])}'),
          title: _stringValue(article['title']),
          subtitle: 'Artikel · ${_stringValue(article['category'])}',
          onTap: () => _navigate(
            HomeDashboardNavigation(
              AppRoute.artikel,
              selectedArticleId: _stringValue(article['id']),
            ),
          ),
        ),
      );
    }

    final width = MediaQuery.sizeOf(context).width;
    final columns = width >= 640 ? 2 : 1;
    return LayoutBuilder(
      builder: (context, constraints) {
        final itemWidth = (constraints.maxWidth - (columns - 1) * 8) / columns;
        return Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final tile in tiles) SizedBox(width: itemWidth, child: tile),
          ],
        );
      },
    );
  }

  Widget _buildHeroAndAppointment(
    DashboardJson? nextAppointment,
    DashboardJson? latestMetric,
    bool isWide,
  ) {
    final hero = _buildHeroBanner();
    final appointment = _buildNextAppointment(nextAppointment, latestMetric);
    if (!isWide) {
      return Column(children: [hero, const SizedBox(height: 20), appointment]);
    }
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(flex: 7, child: hero),
        const SizedBox(width: 20),
        Expanded(flex: 5, child: appointment),
      ],
    );
  }

  Widget _buildHeroBanner() {
    final screenWidth = MediaQuery.sizeOf(context).width;
    final isSmall = screenWidth < 640;
    return ClipRRect(
      borderRadius: BorderRadius.circular(24),
      child: Container(
        width: double.infinity,
        constraints: const BoxConstraints(minHeight: 210),
        child: Stack(
          alignment: Alignment.bottomLeft,
          children: [
            Positioned.fill(
              child: Opacity(
                opacity: 0.55,
                child: Image.asset(
                  AppAssets.heroTelehealth,
                  fit: BoxFit.cover,
                  alignment: Alignment.center,
                ),
              ),
            ),
            const Positioned.fill(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.centerLeft,
                    end: Alignment.centerRight,
                    colors: [
                      Color(0xF2173B4D),
                      Color(0xBF173B4D),
                      Color(0x00173B4D),
                    ],
                    stops: [0, 0.64, 1],
                  ),
                ),
              ),
            ),
            Padding(
              padding: EdgeInsets.all(isSmall ? 24 : 28),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 512),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Paket Skrining Jantung & Metabolik 2026',
                      style: TextStyle(
                        color: AppColors.secondary,
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'Konsultasi Spesialis & Pemeriksaan Lab dalam Satu Platform',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: isSmall ? 20 : 24,
                        height: 1.375,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'Dapatkan potongan biaya konsultasi pertama atau cek keluhan awal langsung dengan Asisten AI 24 jam.',
                      style: TextStyle(
                        color: const Color(0xCCFFFFFF),
                        fontSize: isSmall ? 12 : 14,
                      ),
                    ),
                    const SizedBox(height: 16),
                    Wrap(
                      spacing: 12,
                      runSpacing: 8,
                      children: [
                        _HeroActionButton(
                          actionKey: const ValueKey('home-hero-consultation'),
                          label: 'Konsultasi Sekarang',
                          icon: Icons.arrow_forward,
                          backgroundColor: AppColors.secondary,
                          fontSize: isSmall ? 12 : 14,
                          onPressed: () => _navigate(
                            const HomeDashboardNavigation(
                              AppRoute.konsultasi,
                              consultationSpecialtyFilter: 'Semua',
                            ),
                          ),
                        ),
                        _HeroActionButton(
                          actionKey: const ValueKey('home-hero-ai'),
                          label: 'Tanya AI Health',
                          backgroundColor: const Color(0x26FFFFFF),
                          fontSize: isSmall ? 12 : 14,
                          onPressed: () => _navigate(
                            const HomeDashboardNavigation(AppRoute.aiAssistant),
                          ),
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
  }

  Widget _buildNextAppointment(
    DashboardJson? nextAppointment,
    DashboardJson? latestMetric,
  ) {
    final isSmall = MediaQuery.sizeOf(context).width < 640;
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(isSmall ? 20 : 24),
      decoration: _cardDecoration(radius: 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Jadwal Konsultasi Berikutnya',
                  style: TextStyle(
                    color: AppColors.primary,
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              const Icon(
                Icons.calendar_month_outlined,
                size: 16,
                color: AppColors.primary,
              ),
            ],
          ),
          if (nextAppointment != null) ...[
            const SizedBox(height: 12),
            Text(
              _stringValue(nextAppointment['doctorName']),
              style: const TextStyle(
                color: AppColors.navy,
                fontSize: 16,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 2),
            Text.rich(
              TextSpan(
                children: [
                  TextSpan(
                    text:
                        '${_stringValue(nextAppointment['specialtyName'])} · ${_stringValue(nextAppointment['scheduledDate'])} · ',
                  ),
                  TextSpan(
                    text:
                        '${_stringValue(nextAppointment['scheduledTime'])} WIB',
                    style: const TextStyle(
                      fontFamily: AppFonts.monospace,
                      fontFeatures: [FontFeature.tabularFigures()],
                    ),
                  ),
                ],
              ),
              style: const TextStyle(color: AppColors.muted, fontSize: 12),
            ),
            const SizedBox(height: 8),
            Text(
              'Keluhan: ${_stringValue(nextAppointment['complaint'])}',
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(color: AppColors.navy, fontSize: 12),
            ),
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: _FilledActionButton(
                actionKey: const ValueKey('home-next-consultation'),
                label:
                    'Masuk Ruang ${_stringValue(nextAppointment['channel']).toUpperCase()}',
                icon: Icons.videocam_outlined,
                onPressed: () => _navigate(
                  const HomeDashboardNavigation(AppRoute.konsultasi),
                ),
              ),
            ),
          ] else ...[
            const SizedBox(height: 12),
            const Text(
              'Belum ada jadwal konsultasi aktif. Buat janji dengan dokter pilihan Anda kapan saja.',
              style: TextStyle(fontSize: 14, color: AppColors.muted),
            ),
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: _SoftActionButton(
                actionKey: const ValueKey('home-find-doctor'),
                label: 'Cari Dokter Tersedia',
                onPressed: () => _navigate(
                  const HomeDashboardNavigation(
                    AppRoute.konsultasi,
                    consultationSpecialtyFilter: 'Semua',
                  ),
                ),
              ),
            ),
          ],
          const SizedBox(height: 20),
          Container(
            padding: const EdgeInsets.only(top: 16),
            decoration: const BoxDecoration(
              border: Border(top: BorderSide(color: Color(0xFFF1F5F9))),
            ),
            child: Row(
              children: [
                Expanded(
                  child: _VitalValue(
                    label: 'Tekanan Darah',
                    value:
                        '${_displayValue(latestMetric?['systolic'])}/${_displayValue(latestMetric?['diastolic'])}',
                  ),
                ),
                Expanded(
                  child: _VitalValue(
                    label: 'Detak Jantung',
                    value: '${_displayValue(latestMetric?['heartRate'])} bpm',
                  ),
                ),
                Expanded(
                  child: _VitalValue(
                    label: 'BMI',
                    value: _displayValue(latestMetric?['bmi']),
                    valueColor: AppColors.primary,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildServiceCards(double width) {
    const cards = <_ServiceCardData>[
      _ServiceCardData(
        route: AppRoute.konsultasi,
        title: 'Konsultasi Dokter',
        subtitle: 'Chat, Audio & Video',
        icon: Icons.medical_services_outlined,
        tint: Color(0xFFE8F5F7),
        tintForeground: AppColors.primary,
      ),
      _ServiceCardData(
        route: AppRoute.aiAssistant,
        title: 'AI Health Assistant',
        subtitle: 'Tanya Gejala 24 Jam',
        icon: Icons.auto_awesome,
        tint: Color(0xFFF0FDFA),
        tintForeground: AppColors.secondary,
      ),
      _ServiceCardData(
        route: AppRoute.faskes,
        title: 'Booking Rumah Sakit',
        subtitle: 'Antrean RS & Klinik',
        icon: Icons.apartment,
        tint: Color(0xFFF0F9FF),
        tintForeground: Color(0xFF0369A1),
      ),
      _ServiceCardData(
        route: AppRoute.apotek,
        title: 'Apotek Online',
        subtitle: 'Obat & Tebus Resep',
        icon: Icons.medication_outlined,
        tint: Color(0xFFECFDF5),
        tintForeground: Color(0xFF047857),
      ),
      _ServiceCardData(
        route: AppRoute.rekamMedis,
        title: 'Rekam Medis',
        subtitle: 'EMR & Hasil Lab',
        icon: Icons.folder_shared_outlined,
        tint: Color(0xFFEEF2FF),
        tintForeground: Color(0xFF4338CA),
      ),
      _ServiceCardData(
        route: AppRoute.tracker,
        title: 'Pemeriksaan Kesehatan',
        subtitle: 'Monitor Vital & BMI',
        icon: Icons.monitor_heart_outlined,
        tint: Color(0xFFFFFBEB),
        tintForeground: Color(0xFFB45309),
      ),
    ];

    final columns = width >= 1024
        ? 6
        : width >= 640
        ? 3
        : 2;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _SectionHeading(
          title: 'Layanan Kesehatan Utama',
          subtitle: 'Akses cepat seluruh fitur online dan kunjungan offline',
        ),
        LayoutBuilder(
          builder: (context, constraints) {
            final itemWidth =
                (constraints.maxWidth - (columns - 1) * 12) / columns;
            return Wrap(
              spacing: 12,
              runSpacing: 12,
              children: [
                for (final card in cards)
                  SizedBox(
                    width: itemWidth,
                    child: _ServiceCard(
                      data: card,
                      onPressed: () =>
                          _navigate(HomeDashboardNavigation(card.route)),
                    ),
                  ),
              ],
            );
          },
        ),
      ],
    );
  }

  Widget _buildHealthAndActivity(
    List<DashboardJson> chartMetrics,
    DashboardJson? latestMetric,
    List<_RecentActivity> activities,
    bool isWide,
  ) {
    final chart = _buildHealthChart(chartMetrics, latestMetric);
    final activity = _buildRecentActivity(activities);
    if (!isWide) {
      return Column(children: [chart, const SizedBox(height: 20), activity]);
    }
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(flex: 7, child: chart),
        const SizedBox(width: 20),
        Expanded(flex: 5, child: activity),
      ],
    );
  }

  Widget _buildHealthChart(
    List<DashboardJson> metrics,
    DashboardJson? latestMetric,
  ) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: _cardDecoration(radius: 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _SectionHeading(
            title: 'Grafik Kondisi Kesehatan 7 Hari',
            subtitle:
                'Tren tekanan darah sistolik (mmHg) berdasarkan catatan Anda',
            actionLabel: 'Kelola Tracker',
            actionKey: const ValueKey('home-health-tracker-action'),
            onAction: () =>
                _navigate(const HomeDashboardNavigation(AppRoute.tracker)),
          ),
          if (metrics.length >= 2) ...[
            const SizedBox(height: 8),
            LayoutBuilder(
              builder: (context, constraints) => CustomPaint(
                size: Size(constraints.maxWidth, 144),
                painter: _SystolicTrendPainter(metrics),
              ),
            ),
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.only(top: 8),
              decoration: const BoxDecoration(
                border: Border(top: BorderSide(color: Color(0xFFF1F5F9))),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: _ChartFooterValue(
                      label: 'SpO2 Terakhir:',
                      value: '${_displayValue(latestMetric?['spo2Percent'])}%',
                    ),
                  ),
                  Expanded(
                    child: _ChartFooterValue(
                      label: 'Tidur:',
                      value:
                          '${_displayValue(latestMetric?['sleepHours'])} jam',
                    ),
                  ),
                  Expanded(
                    child: _ChartFooterValue(
                      label: 'Air Putih:',
                      value: '${_displayValue(latestMetric?['waterMl'])} ml',
                    ),
                  ),
                ],
              ),
            ),
          ] else
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 24),
              child: Text(
                'Tambahkan minimal 2 catatan di Health Tracker untuk menampilkan grafik tren.',
                style: TextStyle(fontSize: 14, color: AppColors.muted),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildRecentActivity(List<_RecentActivity> activities) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: _cardDecoration(radius: 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _SectionHeading(
            title: 'Riwayat Aktivitas Terkini',
            actionLabel: 'Lihat Semua',
            actionKey: const ValueKey('home-activity-action'),
            onAction: () =>
                _navigate(const HomeDashboardNavigation(AppRoute.aktivitas)),
          ),
          if (activities.isEmpty)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 16),
              child: Text(
                'Belum ada aktivitas tercatat.',
                style: TextStyle(fontSize: 14, color: AppColors.muted),
              ),
            )
          else
            Column(
              children: [
                for (var index = 0; index < activities.length; index++)
                  _RecentActivityTile(
                    activity: activities[index],
                    showDivider: index < activities.length - 1,
                    onPressed: () => _navigate(
                      HomeDashboardNavigation(activities[index].route),
                    ),
                  ),
              ],
            ),
        ],
      ),
    );
  }

  Widget _buildRecommendedDoctors(DashboardSnapshot snapshot, double width) {
    final doctors = snapshot.doctors;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _SectionHeading(
          title: 'Rekomendasi Dokter Siap Konsultasi',
          subtitle: 'Dokter terverifikasi dengan jadwal fleksibel hari ini',
          actionLabel: 'Semua Dokter',
          actionKey: const ValueKey('home-doctors-action'),
          onAction: () => _navigate(
            const HomeDashboardNavigation(
              AppRoute.konsultasi,
              consultationSpecialtyFilter: 'Semua',
            ),
          ),
        ),
        if (doctors.isEmpty)
          _EmptyState(
            icon: Icons.medical_services_outlined,
            title: 'Daftar Dokter Belum Tersedia',
            description: 'Saat ini belum ada data dokter yang dapat ditampilkan. Muat ulang untuk memperbarui daftar dokter.',
            actionLabel: 'Muat Ulang',
            onAction: widget.onRetry,
          )
        else
          LayoutBuilder(
            builder: (context, constraints) {
              final columns = width >= 1024
                  ? 3
                  : width >= 640
                  ? 2
                  : 1;
              final itemWidth =
                  (constraints.maxWidth - (columns - 1) * 16) / columns;
              return Wrap(
                spacing: 16,
                runSpacing: 16,
                children: [
                  for (final doctor in doctors.take(3))
                    SizedBox(
                      width: itemWidth,
                      child: _DoctorCard(
                        doctor: doctor,
                        onConsult: () => _navigate(
                          HomeDashboardNavigation(
                            AppRoute.konsultasi,
                            selectedDoctorId: _stringValue(doctor['id']),
                            consultationSpecialtyFilter: _stringValue(
                              doctor['specialtyName'],
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              );
            },
          ),
      ],
    );
  }

  Widget _buildArticles(DashboardSnapshot snapshot, double width) {
    final articles = snapshot.articles;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _SectionHeading(
          title: 'Artikel & Edukasi Kesehatan',
          subtitle: 'Informasi medis terkurasi oleh tim dokter MediCare+',
          actionLabel: 'Baca Semua',
          actionKey: const ValueKey('home-articles-action'),
          onAction: () =>
              _navigate(const HomeDashboardNavigation(AppRoute.artikel)),
        ),
        if (articles.isEmpty)
          const _EmptyState(
            icon: Icons.menu_book_outlined,
            title: 'Artikel Kesehatan Belum Tersedia',
            description:
                'Belum ada artikel edukasi kesehatan yang dipublikasikan.',
          )
        else
          LayoutBuilder(
            builder: (context, constraints) {
              final columns = width >= 1024
                  ? 3
                  : width >= 640
                  ? 2
                  : 1;
              final itemWidth =
                  (constraints.maxWidth - (columns - 1) * 16) / columns;
              return Wrap(
                spacing: 16,
                runSpacing: 16,
                children: [
                  for (final article in articles.take(3))
                    SizedBox(
                      width: itemWidth,
                      child: _ArticleCard(
                        article: article,
                        onPressed: () => _navigate(
                          HomeDashboardNavigation(
                            AppRoute.artikel,
                            selectedArticleId: _stringValue(article['id']),
                          ),
                        ),
                      ),
                    ),
                ],
              );
            },
          ),
      ],
    );
  }

  _HomeSearchResults? _searchResults(DashboardSnapshot snapshot) {
    final query = _searchTerm.trim().toLowerCase();
    if (query.isEmpty) return null;
    return _HomeSearchResults(
      doctors: snapshot.doctors
          .where(
            (doctor) =>
                _stringValue(doctor['fullName'])
                    .toLowerCase()
                    .contains(query) ||
                _stringValue(doctor['specialtyName'])
                    .toLowerCase()
                    .contains(query),
          )
          .toList(growable: false),
      medicines: snapshot.medicines
          .where(
            (medicine) =>
                _stringValue(medicine['name']).toLowerCase().contains(query) ||
                _stringValue(medicine['category'])
                    .toLowerCase()
                    .contains(query),
          )
          .toList(growable: false),
      facilities: snapshot.facilities
          .where(
            (facility) =>
                _stringValue(facility['name']).toLowerCase().contains(query) ||
                _stringValue(facility['city']).toLowerCase().contains(query),
          )
          .toList(growable: false),
      articles: snapshot.articles
          .where(
            (article) =>
                _stringValue(article['title']).toLowerCase().contains(query),
          )
          .toList(growable: false),
    );
  }

  List<_RecentActivity> _recentActivities(DashboardSnapshot snapshot) {
    final activities = <_RecentActivity>[
      for (final appointment in snapshot.appointments.take(2))
        _RecentActivity(
          id: _stringValue(appointment['id']),
          title: 'Konsultasi ${_stringValue(appointment['doctorName'])}',
          meta:
              '${_stringValue(appointment['scheduledDate'])} · ${_stringValue(appointment['status'])}',
          route: AppRoute.konsultasi,
        ),
      for (final order in snapshot.orders.take(2))
        _RecentActivity(
          id: _stringValue(order['id']),
          title: 'Pesanan Apotek (${_listValue(order['items']).length} item)',
          meta:
              '${_formatRupiah(_numberValue(order['totalAmount']))} · ${_stringValue(order['status'])}',
          route: AppRoute.apotek,
        ),
      for (final booking in snapshot.facilityBookings.take(1))
        _RecentActivity(
          id: _stringValue(booking['id']),
          title:
              'Antrean ${_stringValue(booking['queueNumber'])} — ${_stringValue(booking['facilityName'])}',
          meta:
              '${_stringValue(booking['date'])} · ${_stringValue(booking['queueStatus'])}',
          route: AppRoute.faskes,
        ),
    ];
    return activities.take(4).toList(growable: false);
  }

  void _navigate(HomeDashboardNavigation navigation) {
    widget.onNavigate?.call(navigation);
  }
}

class _HomeSearchResults {
  const _HomeSearchResults({
    required this.doctors,
    required this.medicines,
    required this.facilities,
    required this.articles,
  });

  final List<DashboardJson> doctors;
  final List<DashboardJson> medicines;
  final List<DashboardJson> facilities;
  final List<DashboardJson> articles;

  bool get isEmpty =>
      doctors.isEmpty &&
      medicines.isEmpty &&
      facilities.isEmpty &&
      articles.isEmpty;
}

class _ServiceCardData {
  const _ServiceCardData({
    required this.route,
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.tint,
    required this.tintForeground,
  });

  final AppRoute route;
  final String title;
  final String subtitle;
  final IconData icon;
  final Color tint;
  final Color tintForeground;
}

class _RecentActivity {
  const _RecentActivity({
    required this.id,
    required this.title,
    required this.meta,
    required this.route,
  });

  final String id;
  final String title;
  final String meta;
  final AppRoute route;
}

class _SectionHeading extends StatelessWidget {
  const _SectionHeading({
    required this.title,
    this.subtitle,
    this.actionLabel,
    this.actionKey,
    this.onAction,
  });

  final String title;
  final String? subtitle;
  final String? actionLabel;
  final Key? actionKey;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final isWide = MediaQuery.sizeOf(context).width >= 640;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: AppColors.navy,
                    fontSize: isWide ? 18 : 16,
                    fontWeight: FontWeight.w600,
                    letterSpacing: -0.2,
                  ),
                ),
                if (subtitle != null) ...[
                  const SizedBox(height: 2),
                  Text(
                    subtitle!,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: AppColors.muted,
                      fontSize: isWide ? 14 : 12,
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (actionLabel != null && onAction != null)
            TextButton(
              key: actionKey,
              onPressed: onAction,
              style: TextButton.styleFrom(
                foregroundColor: AppColors.primary,
                padding: const EdgeInsets.symmetric(horizontal: 8),
                minimumSize: const Size(40, 40),
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              ),
              child: Text(
                actionLabel!,
                style: TextStyle(
                  fontSize: isWide ? 14 : 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _ServiceCard extends StatelessWidget {
  const _ServiceCard({required this.data, required this.onPressed});

  final _ServiceCardData data;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        key: ValueKey('home-service-${data.route.id}'),
        onTap: onPressed,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          constraints: const BoxConstraints(minHeight: 116),
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            border: Border.all(color: _borderColor),
            borderRadius: BorderRadius.circular(16),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: data.tint,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(data.icon, color: data.tintForeground, size: 20),
              ),
              const SizedBox(height: 12),
              Text(
                data.title,
                style: TextStyle(
                  color: AppColors.navy,
                  fontSize: MediaQuery.sizeOf(context).width >= 640 ? 14 : 12,
                  height: 1.375,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                data.subtitle,
                style: const TextStyle(color: AppColors.muted, fontSize: 11),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SearchResultTile extends StatelessWidget {
  const _SearchResultTile({
    super.key,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.background,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Container(
          constraints: const BoxConstraints(minHeight: 44),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(12)),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: AppColors.navy,
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      subtitle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: AppColors.muted,
                        fontSize: 11,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              const Icon(
                Icons.chevron_right,
                size: 16,
                color: AppColors.primary,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _HeroActionButton extends StatelessWidget {
  const _HeroActionButton({
    this.actionKey,
    required this.label,
    required this.backgroundColor,
    required this.onPressed,
    required this.fontSize,
    this.icon,
  });

  final Key? actionKey;
  final String label;
  final Color backgroundColor;
  final VoidCallback onPressed;
  final double fontSize;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: backgroundColor,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        key: actionKey,
        onTap: onPressed,
        borderRadius: BorderRadius.circular(12),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 44),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  label,
                  style: const TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w600,
                  ).copyWith(fontSize: fontSize),
                ),
                if (icon != null) ...[
                  const SizedBox(width: 8),
                  Icon(icon, size: 16, color: Colors.white),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _FilledActionButton extends StatelessWidget {
  const _FilledActionButton({
    this.actionKey,
    required this.label,
    required this.onPressed,
    this.icon,
    this.height = 44,
  });

  final Key? actionKey;
  final String label;
  final VoidCallback onPressed;
  final IconData? icon;
  final double height;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.primary,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        key: actionKey,
        onTap: onPressed,
        borderRadius: BorderRadius.circular(12),
        child: SizedBox(
          height: height,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                if (icon != null) ...[
                  Icon(icon, size: 16, color: Colors.white),
                  const SizedBox(width: 8),
                ],
                Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _SoftActionButton extends StatelessWidget {
  const _SoftActionButton({
    this.actionKey,
    required this.label,
    required this.onPressed,
  });

  final Key? actionKey;
  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.ice,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        key: actionKey,
        onTap: onPressed,
        borderRadius: BorderRadius.circular(12),
        child: SizedBox(
          height: 44,
          child: Center(
            child: Text(
              label,
              style: const TextStyle(
                color: AppColors.primary,
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _VitalValue extends StatelessWidget {
  const _VitalValue({
    required this.label,
    required this.value,
    this.valueColor = AppColors.navy,
  });

  final String label;
  final String value;
  final Color valueColor;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Text(
          label,
          textAlign: TextAlign.center,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(color: AppColors.muted, fontSize: 11),
        ),
        const SizedBox(height: 2),
        Text(
          value,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(
            color: valueColor,
            fontSize: 14,
            fontWeight: FontWeight.w700,
            fontFeatures: const [FontFeature.tabularFigures()],
          ),
        ),
      ],
    );
  }
}

class _ChartFooterValue extends StatelessWidget {
  const _ChartFooterValue({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 3,
      children: [
        Text(
          label,
          style: const TextStyle(fontSize: 11, color: AppColors.muted),
        ),
        Text(
          value,
          style: const TextStyle(
            color: AppColors.navy,
            fontSize: 11,
            fontWeight: FontWeight.w700,
            fontFeatures: [FontFeature.tabularFigures()],
          ),
        ),
      ],
    );
  }
}

class _RecentActivityTile extends StatelessWidget {
  const _RecentActivityTile({
    required this.activity,
    required this.showDivider,
    required this.onPressed,
  });

  final _RecentActivity activity;
  final bool showDivider;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Material(
          color: Colors.transparent,
          borderRadius: BorderRadius.circular(12),
          child: InkWell(
            key: ValueKey('home-activity-${activity.id}'),
            onTap: onPressed,
            borderRadius: BorderRadius.circular(12),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 12),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          activity.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: AppColors.navy,
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          activity.meta,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: AppColors.muted,
                            fontSize: 12,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  const Icon(
                    Icons.chevron_right,
                    size: 16,
                    color: AppColors.muted,
                  ),
                ],
              ),
            ),
          ),
        ),
        if (showDivider) const Divider(height: 1, color: Color(0xFFF1F5F9)),
      ],
    );
  }
}

class _DoctorCard extends StatelessWidget {
  const _DoctorCard({required this.doctor, required this.onConsult});

  final DashboardJson doctor;
  final VoidCallback onConsult;

  @override
  Widget build(BuildContext context) {
    final online = doctor['isOnline'] == true;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: _cardDecoration(radius: 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _ProfileAvatar(
                imageUrl: _stringValue(doctor['photoUrl']),
                name: _stringValue(doctor['fullName']),
                size: 56,
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _stringValue(doctor['fullName']),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: AppColors.navy,
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      _stringValue(doctor['specialtyName']),
                      style: const TextStyle(
                        color: AppColors.primary,
                        fontSize: 12,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 6,
                      children: [
                        const Icon(
                          Icons.star,
                          size: 14,
                          color: Color(0xFFFBBF24),
                        ),
                        Text(
                          _displayValue(doctor['rating']),
                          style: const TextStyle(
                            color: Color(0xFFD97706),
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            fontFeatures: [FontFeature.tabularFigures()],
                          ),
                        ),
                        const Text(
                          '·',
                          style: TextStyle(color: AppColors.muted),
                        ),
                        Text(
                          '${_displayValue(doctor['experienceYears'])} thn pengalaman',
                          style: const TextStyle(
                            color: AppColors.muted,
                            fontSize: 12,
                          ),
                        ),
                        const Text(
                          '·',
                          style: TextStyle(color: AppColors.muted),
                        ),
                        Text(
                          online ? 'Online' : 'Offline',
                          style: TextStyle(
                            color: online
                                ? const Color(0xFF047857)
                                : AppColors.muted,
                            fontSize: 12,
                            fontWeight: online
                                ? FontWeight.w600
                                : FontWeight.normal,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.only(top: 14),
            decoration: const BoxDecoration(
              border: Border(top: BorderSide(color: Color(0xFFF1F5F9))),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Biaya Konsultasi',
                        style: TextStyle(color: AppColors.muted, fontSize: 11),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        _formatRupiah(_numberValue(doctor['fee'])),
                        style: const TextStyle(
                          color: AppColors.navy,
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          fontFeatures: [FontFeature.tabularFigures()],
                        ),
                      ),
                    ],
                  ),
                ),
                _FilledActionButton(
                  actionKey: ValueKey(
                    'home-doctor-consult-${_stringValue(doctor['id'])}',
                  ),
                  label: 'Konsultasi',
                  height: 40,
                  onPressed: onConsult,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ArticleCard extends StatelessWidget {
  const _ArticleCard({required this.article, required this.onPressed});

  final DashboardJson article;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final imageUrl = _stringValue(article['imageUrl']);
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(24),
      child: InkWell(
        key: ValueKey('home-article-${_stringValue(article['id'])}'),
        onTap: onPressed,
        borderRadius: BorderRadius.circular(24),
        child: Container(
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            border: Border.all(color: _borderColor),
            borderRadius: BorderRadius.circular(24),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (imageUrl.isNotEmpty)
                Image.network(
                  imageUrl,
                  height: 144,
                  width: double.infinity,
                  fit: BoxFit.cover,
                  errorBuilder: (context, error, stackTrace) =>
                      const _ArticleFallback(height: 144),
                )
              else
                const _ArticleFallback(height: 96),
              Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 6,
                      children: [
                        Text(
                          _stringValue(article['category']),
                          style: const TextStyle(
                            color: AppColors.primary,
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const Text(
                          '·',
                          style: TextStyle(color: AppColors.muted),
                        ),
                        Text(
                          '${_displayValue(article['readMinutes'])} menit baca',
                          style: const TextStyle(
                            color: AppColors.muted,
                            fontSize: 12,
                          ),
                        ),
                        const Text(
                          '·',
                          style: TextStyle(color: AppColors.muted),
                        ),
                        Text(
                          _formatDateId(_stringValue(article['publishedAt'])),
                          style: const TextStyle(
                            color: AppColors.muted,
                            fontSize: 12,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      _stringValue(article['title']),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: AppColors.navy,
                        fontSize: 14,
                        height: 1.25,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      _stringValue(article['summary']),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: AppColors.muted,
                        fontSize: 12,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      _stringValue(article['authorName']),
                      style: const TextStyle(
                        color: AppColors.muted,
                        fontSize: 11,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ArticleFallback extends StatelessWidget {
  const _ArticleFallback({required this.height});

  final double height;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: height,
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 20),
      alignment: Alignment.centerLeft,
      decoration: const BoxDecoration(
        gradient: LinearGradient(colors: [AppColors.ice, AppColors.background]),
      ),
      child: const Icon(
        Icons.monitor_heart_outlined,
        size: 24,
        color: AppColors.primary,
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({
    required this.icon,
    required this.title,
    required this.description,
    this.actionLabel,
    this.onAction,
  });

  final IconData icon;
  final String title;
  final String description;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(32),
      decoration: _cardDecoration(),
      child: Column(
        children: [
          Container(
            width: 48,
            height: 48,
            margin: const EdgeInsets.only(bottom: 12),
            decoration: BoxDecoration(
              color: AppColors.ice,
              borderRadius: BorderRadius.circular(16),
            ),
            child: Icon(icon, size: 24, color: AppColors.primary),
          ),
          Text(
            title,
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: AppColors.navy,
              fontSize: 16,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 4),
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 448),
            child: Text(
              description,
              textAlign: TextAlign.center,
              style: const TextStyle(color: AppColors.muted, fontSize: 14),
            ),
          ),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 16),
            Material(
              color: AppColors.primary,
              borderRadius: BorderRadius.circular(12),
              child: InkWell(
                onTap: onAction,
                borderRadius: BorderRadius.circular(12),
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 20,
                    vertical: 12,
                  ),
                  child: Text(
                    actionLabel!,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _ProfileAvatar extends StatelessWidget {
  const _ProfileAvatar({
    required this.imageUrl,
    required this.name,
    required this.size,
  });

  final String imageUrl;
  final String name;
  final double size;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(16);
    final fallback = Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [AppColors.primary, AppColors.secondary],
        ),
        borderRadius: radius,
      ),
      child: Text(
        _initials(name),
        style: TextStyle(
          color: Colors.white,
          fontSize: size == 56 ? 16 : 14,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
    if (imageUrl.isEmpty) return fallback;
    return ClipRRect(
      borderRadius: radius,
      child: Image.network(
        imageUrl,
        width: size,
        height: size,
        fit: BoxFit.cover,
        errorBuilder: (context, error, stackTrace) => fallback,
      ),
    );
  }
}

class _NotificationAction extends StatelessWidget {
  const _NotificationAction({
    required this.unreadCount,
    required this.onPressed,
  });

  final int unreadCount;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        key: const ValueKey('home-notification-action'),
        onTap: onPressed,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          constraints: const BoxConstraints(minHeight: 44),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
          decoration: BoxDecoration(
            border: Border.all(color: _borderColor),
            borderRadius: BorderRadius.circular(16),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.notifications_none_outlined,
                size: 16,
                color: AppColors.primary,
              ),
              const SizedBox(width: 10),
              const Text(
                'Notifikasi',
                style: TextStyle(
                  color: AppColors.navy,
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                ),
              ),
              if (unreadCount > 0) ...[
                const SizedBox(width: 10),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 2,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.primary,
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Text(
                    '$unreadCount',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 12,
                      fontFeatures: [FontFeature.tabularFigures()],
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _SystolicTrendPainter extends CustomPainter {
  const _SystolicTrendPainter(this.metrics);

  final List<DashboardJson> metrics;

  @override
  void paint(Canvas canvas, Size size) {
    if (metrics.length < 2 || size.width <= 0 || size.height <= 0) return;

    final values = metrics
        .map((metric) => _numberValue(metric['systolic'], fallback: 120))
        .toList(growable: false);
    final minimum = math.min(values.reduce(math.min), 100).toDouble();
    final maximum = math.max(values.reduce(math.max), 145).toDouble();
    final range = math.max(1, maximum - minimum);
    final sx = size.width / 300;
    final sy = size.height / 92;

    final dashedPaint = Paint()
      ..color = const Color(0xFFE2E8F0)
      ..strokeWidth = 1;
    final solidPaint = Paint()
      ..color = const Color(0xFFE2E8F0)
      ..strokeWidth = 1;
    _drawDashedLine(canvas, 20 * sy, size.width, dashedPaint, sx);
    _drawDashedLine(canvas, 50 * sy, size.width, dashedPaint, sx);
    canvas.drawLine(
      Offset(10 * sx, 78 * sy),
      Offset(290 * sx, 78 * sy),
      solidPaint,
    );

    final points = <Offset>[];
    for (var index = 0; index < values.length; index++) {
      final x = (index / (values.length - 1)) * 280 + 10;
      final y = 76 - ((values[index] - minimum) / range) * 56;
      points.add(Offset(x * sx, y * sy));
    }

    final linePaint = Paint()
      ..color = AppColors.primary
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.5 * math.min(sx, sy)
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final path = Path()..moveTo(points.first.dx, points.first.dy);
    for (final point in points.skip(1)) {
      path.lineTo(point.dx, point.dy);
    }
    canvas.drawPath(path, linePaint);

    final pointPaint = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.fill;
    final pointBorderPaint = Paint()
      ..color = AppColors.primary
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2 * math.min(sx, sy);
    for (var index = 0; index < points.length; index++) {
      final point = points[index];
      canvas.drawCircle(point, 3.5 * math.min(sx, sy), pointPaint);
      canvas.drawCircle(point, 3.5 * math.min(sx, sy), pointBorderPaint);
      final label = TextPainter(
        text: TextSpan(
          text: _formatNumber(values[index]),
          style: TextStyle(
            color: AppColors.navy,
            fontSize: 8 * math.min(sx, sy),
            fontFamily: AppFonts.monospace,
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      label.paint(
        canvas,
        Offset(point.dx - label.width / 2, point.dy - 7 * sy - label.height),
      );
    }
  }

  void _drawDashedLine(
    Canvas canvas,
    double y,
    double width,
    Paint paint,
    double sx,
  ) {
    const dash = 3.0;
    const gap = 3.0;
    var x = 10 * sx;
    final end = width - 10 * sx;
    while (x < end) {
      final next = math.min(x + dash * sx, end);
      canvas.drawLine(Offset(x, y), Offset(next, y), paint);
      x = next + gap * sx;
    }
  }

  @override
  bool shouldRepaint(covariant _SystolicTrendPainter oldDelegate) => true;
}

BoxDecoration _cardDecoration({double radius = 24}) {
  return BoxDecoration(
    color: Colors.white,
    border: Border.all(color: _borderColor),
    borderRadius: BorderRadius.circular(radius),
  );
}

Color get _borderColor => const Color(0xCCE2E8F0);

String _greeting(DateTime time) {
  if (time.hour < 11) return 'Selamat pagi';
  if (time.hour < 15) return 'Selamat siang';
  if (time.hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

String _formatRupiah(num amount) {
  final value = amount.round().abs().toString();
  final grouped = value.replaceAllMapped(
    RegExp(r'\B(?=(\d{3})+(?!\d))'),
    (_) => '.',
  );
  final sign = amount < 0 ? '-' : '';
  return 'Rp\u00a0$sign$grouped';
}

String _formatDateId(String value) {
  final date = DateTime.tryParse(value)?.toLocal();
  if (date == null) return value;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  return '${date.day} ${months[date.month - 1]} ${date.year}';
}

String _initials(String name) {
  final cleaned = name
      .replaceAll(
        RegExp(
          r'dr\.|drg\.|apt\.|Sp\.[A-Z-]+|M\.Psi\.|Psikolog|S\.Farm',
          caseSensitive: false,
        ),
        '',
      )
      .trim();
  final parts = cleaned.split(RegExp(r'\s+')).where((part) => part.isNotEmpty);
  final names = parts.toList(growable: false);
  if (names.isEmpty) return 'MC';
  if (names.length == 1) {
    return names.first
        .substring(0, math.min(2, names.first.length))
        .toUpperCase();
  }
  return '${names[0][0]}${names[1][0]}'.toUpperCase();
}

String _stringValue(Object? value, {String fallback = ''}) {
  if (value == null) return fallback;
  return value is String ? value : value.toString();
}

String _displayValue(Object? value) {
  if (value == null) return '-';
  return value.toString();
}

num _numberValue(Object? value, {num fallback = 0}) {
  if (value is num) return value;
  if (value is String) return num.tryParse(value) ?? fallback;
  return fallback;
}

String _formatNumber(num value) {
  if (value == value.roundToDouble()) return value.toInt().toString();
  return value.toString();
}

List<Object?> _listValue(Object? value) {
  return value is List ? value : const <Object?>[];
}
