import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/constants/app_colors.dart';
import '../../core/constants/app_fonts.dart';
import '../../data/models/auth_models.dart';
import '../../data/services/api_client.dart';
import '../../data/services/profile_image_picker.dart';
import 'auth_controller.dart';

enum AuthNoticeType { success, error, info }

typedef AuthNoticeCallback = void Function(String message, AuthNoticeType type);

enum _AuthScreen {
  splash,
  onboarding,
  login,
  register,
  otp,
  forgot,
  reset,
  staff,
}

class _OnboardingSlide {
  const _OnboardingSlide({
    required this.title,
    required this.description,
    required this.icon,
    required this.colors,
  });

  final String title;
  final String description;
  final IconData icon;
  final List<Color> colors;
}

const _onboardingSlides = [
  _OnboardingSlide(
    title: 'Konsultasi Dokter Online 24/7',
    description: 'Terhubung langsung dengan dokter umum dan 11 spesialisasi terverifikasi melalui chat, panggilan suara, maupun video HD.',
    icon: Icons.medical_services_outlined,
    colors: [AppColors.primary, AppColors.secondary],
  ),
  _OnboardingSlide(
    title: 'AI Health Assistant & Rekam Medis',
    description: 'Dapatkan edukasi gejala awal berbasis Gemini AI serta simpan riwayat diagnosis, resep digital, dan hasil laboratorium secara terstruktur.',
    icon: Icons.auto_awesome_outlined,
    colors: [AppColors.navy, AppColors.primary],
  ),
  _OnboardingSlide(
    title: 'Apotek Resmi & Antrean Rumah Sakit',
    description: 'Tebus resep digital langsung dari apotek berizin dan pesan nomor antrean rumah sakit, klinik, atau laboratorium tanpa mengantre lama.',
    icon: Icons.monitor_heart_outlined,
    colors: [AppColors.secondary, AppColors.primary],
  ),
];

class AuthFlow extends StatefulWidget {
  const AuthFlow({
    required this.controller,
    required this.onNotify,
    required this.imagePicker,
    super.key,
  });

  final AuthController controller;
  final AuthNoticeCallback onNotify;
  final ProfileImagePicker imagePicker;

  @override
  State<AuthFlow> createState() => _AuthFlowState();
}

class _AuthFlowState extends State<AuthFlow> {
  final _formKey = GlobalKey<FormState>();
  final _loginEmailController = TextEditingController();
  final _loginPasswordController = TextEditingController();
  final _fullNameController = TextEditingController();
  final _phoneController = TextEditingController();
  final _registerEmailController = TextEditingController();
  final _registerPasswordController = TextEditingController();
  final _addressController = TextEditingController();
  final _otpController = TextEditingController();
  final _newPasswordController = TextEditingController();
  final _staffPasscodeController = TextEditingController();

  _AuthScreen _screen = _AuthScreen.splash;
  Timer? _splashTimer;
  Timer? _cooldownTimer;
  int _slideIndex = 0;
  int _resendCooldown = 0;
  bool _loading = false;
  bool _showPassword = false;
  String _errorMessage = '';
  String _infoMessage = '';
  String _otpEmail = '';
  String _otpPurpose = 'register';
  String _devOtpNotice = '';
  String _avatarUrl = '';
  String _gender = 'Perempuan';
  DateTime _birthDate = DateTime(1995, 1, 15);
  UserRole _staffRole = UserRole.admin;
  GoogleStatus? _googleStatus;
  StaffStatus? _staffStatus;

  @override
  void initState() {
    super.initState();
    _otpController.addListener(_onOtpChanged);
    _splashTimer = Timer(
      const Duration(milliseconds: 1300),
      () => _changeScreen(_AuthScreen.onboarding),
    );
  }

  void _onOtpChanged() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _splashTimer?.cancel();
    _cooldownTimer?.cancel();
    _loginEmailController.dispose();
    _loginPasswordController.dispose();
    _fullNameController.dispose();
    _phoneController.dispose();
    _registerEmailController.dispose();
    _registerPasswordController.dispose();
    _addressController.dispose();
    _otpController.removeListener(_onOtpChanged);
    _otpController.dispose();
    _newPasswordController.dispose();
    _staffPasscodeController.dispose();
    super.dispose();
  }

  void _changeScreen(_AuthScreen screen) {
    _splashTimer?.cancel();
    setState(() => _screen = screen);
    if (screen == _AuthScreen.login) _loadGoogleStatus();
    if (screen == _AuthScreen.staff) _loadStaffStatus();
  }

  Future<void> _loadGoogleStatus() async {
    try {
      final status = await widget.controller.getGoogleStatus();
      if (mounted) setState(() => _googleStatus = status);
    } catch (_) {
      // The source flow silently ignores failure to fetch Google readiness.
    }
  }

  Future<void> _loadStaffStatus() async {
    try {
      final status = await widget.controller.getStaffStatus();
      if (mounted) setState(() => _staffStatus = status);
    } catch (_) {
      if (mounted) {
        setState(() {
          _errorMessage = 'Gagal memeriksa status portal staf dari server.';
        });
      }
    }
  }

  void _startResendCooldown() {
    _cooldownTimer?.cancel();
    setState(() => _resendCooldown = 30);
    _scheduleCooldownTick();
  }

  void _scheduleCooldownTick() {
    if (_resendCooldown <= 0) return;
    _cooldownTimer = Timer(const Duration(seconds: 1), () {
      if (!mounted) return;
      setState(() => _resendCooldown -= 1);
      _scheduleCooldownTick();
    });
  }

  String? _requiredValidator(String? value) {
    return value == null || value.trim().isEmpty ? '' : null;
  }

  String? _emailValidator(String? value) {
    if (value == null || value.trim().isEmpty) return '';
    return RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(value.trim())
        ? null
        : '';
  }

  String? _passwordValidator(String? value) {
    if (value == null || value.trim().length < 8) {
      return 'Password minimal 8 karakter.';
    }
    return null;
  }

  bool _validateForm() => _formKey.currentState?.validate() ?? false;

  String _requiredResponseString(Map<String, dynamic> response, String key) {
    final value = response[key];
    if (value is! String || value.isEmpty) {
      throw FormatException('Respons server tidak berisi $key.');
    }
    return value;
  }

  Future<void> _pickAvatar() async {
    setState(() => _errorMessage = '');
    try {
      final image = await widget.imagePicker.pickImage();
      if (!mounted || image == null) return;

      if (!['image/png', 'image/jpeg', 'image/webp'].contains(image.mimeType)) {
        setState(() {
          _errorMessage =
              'Format foto harus PNG, JPG, atau WEBP (SVG tidak didukung).';
        });
        return;
      }
      if (image.isTooLarge || image.bytes.length > 400000) {
        setState(() => _errorMessage = 'Ukuran foto profil maksimal 400 KB.');
        return;
      }
      setState(() => _avatarUrl = image.dataUrl);
    } on PlatformException {
      if (mounted) {
        setState(() => _errorMessage = 'Gagal memilih foto profil.');
      }
    } on FormatException catch (error) {
      if (mounted) setState(() => _errorMessage = error.message);
    }
  }

  Future<void> _pickBirthDate() async {
    final selectedDate = await showDatePicker(
      context: context,
      initialDate: _birthDate,
      firstDate: DateTime(1900),
      lastDate: DateTime.now(),
      initialEntryMode: DatePickerEntryMode.calendar,
      builder: (context, child) => Theme(
        data: Theme.of(context).copyWith(
          colorScheme: Theme.of(context).colorScheme
              .copyWith(primary: AppColors.primary, onSurface: AppColors.navy),
        ),
        child: child!,
      ),
    );
    if (selectedDate != null && mounted) {
      setState(() => _birthDate = selectedDate);
    }
  }

  Future<void> _handleLogin() async {
    if (!_validateForm()) return;
    setState(() {
      _errorMessage = '';
      _infoMessage = '';
      _loading = true;
    });
    try {
      final session = await widget.controller.login(
        _loginEmailController.text,
        _loginPasswordController.text,
      );
      await widget.controller.completeAuthentication(session.token);
      widget.onNotify(
        'Selamat datang kembali, ${session.user.fullName}',
        AuthNoticeType.success,
      );
    } on ApiException catch (error) {
      if (error.data['requiresOtp'] == true) {
        setState(() {
          _otpEmail = error.data['email'] is String
              ? error.data['email'] as String
              : _loginEmailController.text;
          _otpPurpose = 'register';
          _devOtpNotice = error.data['devOtpNotice'] is String
              ? error.data['devOtpNotice'] as String
              : '';
          _otpController.clear();
          _screen = _AuthScreen.otp;
        });
      } else {
        setState(() => _errorMessage = error.message);
      }
    } catch (error) {
      if (mounted) setState(() => _errorMessage = error.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _handleRegister() async {
    if (!_validateForm()) return;
    setState(() {
      _errorMessage = '';
      _loading = true;
    });
    try {
      final response = await widget.controller.register(
        fullName: _fullNameController.text,
        email: _registerEmailController.text,
        phone: _phoneController.text,
        birthDate: _birthDate.toIso8601String().substring(0, 10),
        gender: _gender,
        address: _addressController.text,
        password: _registerPasswordController.text,
        avatarUrl: _avatarUrl.isEmpty ? null : _avatarUrl,
      );
      final email = _requiredResponseString(response, 'email');
      final devOtpNotice = _requiredResponseString(response, 'devOtpNotice');
      setState(() {
        _otpEmail = email;
        _otpPurpose = 'register';
        _devOtpNotice = devOtpNotice;
        _otpController.clear();
        _screen = _AuthScreen.otp;
      });
      _startResendCooldown();
    } catch (error) {
      if (mounted) setState(() => _errorMessage = error.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _handleVerifyOtp() async {
    if (!_validateForm()) return;
    setState(() {
      _errorMessage = '';
      _loading = true;
    });
    try {
      final response = await widget.controller.verifyOtp(
        _otpEmail,
        _otpController.text,
        _otpPurpose,
      );
      final token = response['token'];
      if (_otpPurpose == 'register' && token is String) {
        await widget.controller.completeAuthentication(token);
        widget.onNotify(
          'Akun terverifikasi. Selamat datang di MediCare+!',
          AuthNoticeType.success,
        );
      } else {
        _changeScreen(_AuthScreen.reset);
      }
    } catch (error) {
      if (mounted) setState(() => _errorMessage = error.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _handleForgotPassword() async {
    if (!_validateForm()) return;
    setState(() {
      _errorMessage = '';
      _loading = true;
    });
    try {
      final response = await widget.controller.forgotPassword(
        _loginEmailController.text,
      );
      final devOtpNotice = _requiredResponseString(response, 'devOtpNotice');
      setState(() {
        _otpEmail = _loginEmailController.text;
        _otpPurpose = 'reset';
        _devOtpNotice = devOtpNotice;
        _otpController.clear();
        _screen = _AuthScreen.otp;
      });
      _startResendCooldown();
    } catch (error) {
      if (mounted) setState(() => _errorMessage = error.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _handleResetPassword() async {
    if (!_validateForm()) return;
    setState(() {
      _errorMessage = '';
      _loading = true;
    });
    try {
      final response = await widget.controller.resetPassword(
        _otpEmail,
        _otpController.text,
        _newPasswordController.text,
      );
      final message = _requiredResponseString(response, 'message');
      setState(() {
        _infoMessage = message;
        _otpController.clear();
        _newPasswordController.clear();
        _screen = _AuthScreen.login;
      });
      _loadGoogleStatus();
    } catch (error) {
      if (mounted) setState(() => _errorMessage = error.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _handleDemoPatient() async {
    setState(() {
      _errorMessage = '';
      _loading = true;
    });
    try {
      final session = await widget.controller.demoPatientLogin();
      await widget.controller.completeAuthentication(session.token);
      widget.onNotify(
        'Masuk ke mode simulasi pasien MediCare+',
        AuthNoticeType.success,
      );
    } catch (error) {
      if (mounted) {
        setState(() => _errorMessage = error.toString());
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _handleStaffSubmit() async {
    if (!_validateForm()) return;
    setState(() {
      _errorMessage = '';
      _loading = true;
    });
    try {
      final session = _staffStatus?.requiresClaim == true
          ? await widget.controller.claimStaffPasscode(
              _staffPasscodeController.text,
              _staffRole,
            )
          : await widget.controller.staffLogin(
              _staffPasscodeController.text,
              _staffRole,
            );
      await widget.controller.completeAuthentication(session.token);
      widget.onNotify(
        'Masuk portal ${_staffRole.name.toUpperCase()}',
        AuthNoticeType.success,
      );
    } catch (error) {
      if (mounted) setState(() => _errorMessage = error.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _handleResendOtp() async {
    setState(() => _errorMessage = '');
    try {
      final response = await widget.controller.resendOtp(
        _otpEmail,
        _otpPurpose,
      );
      final devOtpNotice = _requiredResponseString(response, 'devOtpNotice');
      setState(() => _devOtpNotice = devOtpNotice);
      _startResendCooldown();
    } catch (error) {
      if (mounted) setState(() => _errorMessage = error.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    return switch (_screen) {
      _AuthScreen.splash => _buildSplash(),
      _AuthScreen.onboarding => _buildOnboarding(),
      _ => _buildAuthPanels(),
    };
  }

  Widget _buildSplash() {
    return Scaffold(
      body: Container(
        width: double.infinity,
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [AppColors.navy, AppColors.primary, AppColors.secondary],
          ),
        ),
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Container(
                  width: 80,
                  height: 80,
                  margin: const EdgeInsets.only(bottom: 24),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.15),
                    borderRadius: BorderRadius.circular(24),
                    border: Border.all(
                      color: Colors.white.withValues(alpha: 0.25),
                    ),
                    boxShadow: const [
                      BoxShadow(
                        color: Color(0x33000000),
                        blurRadius: 24,
                        offset: Offset(0, 8),
                      ),
                    ],
                  ),
                  child: const Icon(
                    Icons.monitor_heart_outlined,
                    color: Colors.white,
                    size: 40,
                  ),
                ),
                const Text(
                  'MediCare+',
                  style: TextStyle(
                    fontSize: 30,
                    fontWeight: FontWeight.w700,
                    letterSpacing: -0.5,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Layanan Kesehatan Digital Terintegrasi',
                  style: TextStyle(
                    fontSize: 14,
                    color: Colors.white.withValues(alpha: 0.8),
                  ),
                ),
                const SizedBox(height: 40),
                _LightButton(
                  label: 'Lanjutkan',
                  onPressed: () => _changeScreen(_AuthScreen.onboarding),
                  minHeight: 44,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 20,
                    vertical: 10,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildOnboarding() {
    final slide = _onboardingSlides[_slideIndex];
    return Scaffold(
      backgroundColor: AppColors.background,
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth >= 768;
            final brandPanel = _buildOnboardingBrandPanel(slide);
            final infoPanel = _buildOnboardingInfoPanel();
            return SingleChildScrollView(
              padding: EdgeInsets.all(wide ? 32 : 16),
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 896),
                  child: Container(
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(24),
                      border: Border.all(color: AppColors.border),
                      boxShadow: const [
                        BoxShadow(
                          color: Color(0x0A000000),
                          blurRadius: 12,
                          offset: Offset(0, 4),
                        ),
                      ],
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: wide
                        ? IntrinsicHeight(
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Expanded(child: brandPanel),
                                Expanded(child: infoPanel),
                              ],
                            ),
                          )
                        : Column(children: [brandPanel, infoPanel]),
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _buildOnboardingBrandPanel(_OnboardingSlide slide) {
    return Container(
      constraints: const BoxConstraints(minHeight: 300),
      padding: const EdgeInsets.all(32),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: slide.colors,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.2),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(
                  Icons.monitor_heart_outlined,
                  color: Colors.white,
                  size: 20,
                ),
              ),
              const SizedBox(width: 10),
              const Expanded(
                child: Text(
                  'MediCare+',
                  style: TextStyle(
                    color: Colors.white,
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                    letterSpacing: -0.3,
                  ),
                ),
              ),
              TextButton(
                onPressed: () => _changeScreen(_AuthScreen.login),
                style: TextButton.styleFrom(
                  foregroundColor: Colors.white.withValues(alpha: 0.85),
                  minimumSize: const Size(40, 40),
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                ),
                child: const Text(
                  'Lewati',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                ),
              ),
            ],
          ),
          const SizedBox(height: 24),
          Container(
            width: 64,
            height: 64,
            margin: const EdgeInsets.only(bottom: 24),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.15),
              borderRadius: BorderRadius.circular(16),
            ),
            child: Icon(slide.icon, color: Colors.white, size: 32),
          ),
          Text(
            slide.title,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 24,
              fontWeight: FontWeight.w700,
              height: 1.25,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            slide.description,
            style: TextStyle(
              color: Colors.white.withValues(alpha: 0.85),
              fontSize: 14,
              height: 1.55,
            ),
          ),
          const SizedBox(height: 32),
          Row(
            children: List.generate(_onboardingSlides.length, (index) {
              final selected = index == _slideIndex;
              return Padding(
                padding: const EdgeInsets.only(right: 8),
                child: Semantics(
                  button: true,
                  label: 'Slide ${index + 1}',
                  child: GestureDetector(
                    onTap: () => setState(() => _slideIndex = index),
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 180),
                      width: selected ? 32 : 8,
                      height: 8,
                      decoration: BoxDecoration(
                        color: selected
                            ? Colors.white
                            : Colors.white.withValues(alpha: 0.4),
                        borderRadius: BorderRadius.circular(99),
                      ),
                    ),
                  ),
                ),
              );
            }),
          ),
        ],
      ),
    );
  }

  Widget _buildOnboardingInfoPanel() {
    return Padding(
      padding: const EdgeInsets.all(32),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Ekosistem Kesehatan Modern',
            style: TextStyle(
              color: AppColors.primary,
              fontSize: 12,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 8),
          const Text(
            'Satu aplikasi untuk perawatan online & kunjungan klinik',
            style: TextStyle(
              color: AppColors.navy,
              fontSize: 20,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 24),
          _OnboardingBenefit(
            text:
                'Konsultasi video/audio/chat dengan dokter ber-STR & SIP resmi',
          ),
          const SizedBox(height: 16),
          _OnboardingBenefit(
            text: 'AI Health Assistant 24 jam didukung Gemini API dengan deteksi tanda bahaya',
          ),
          const SizedBox(height: 16),
          _OnboardingBenefit(
            text: 'Rekam Medis Digital (EMR) terenkripsi dan unduh laporan PDF',
          ),
          const SizedBox(height: 32),
          if (_slideIndex < _onboardingSlides.length - 1)
            _PrimaryButton(
              label: 'Berikutnya',
              icon: Icons.arrow_forward,
              onPressed: () => setState(() => _slideIndex += 1),
              minHeight: 48,
            )
          else
            _PrimaryButton(
              label: 'Mulai Gunakan MediCare+',
              icon: Icons.arrow_forward,
              onPressed: () => _changeScreen(_AuthScreen.login),
              minHeight: 48,
            ),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: _SecondaryButton(
              label: _loading
                  ? 'Menyiapkan Sesi...'
                  : 'Jelajahi Langsung sebagai Pasien Simulasi',
              onPressed: _loading ? null : _handleDemoPatient,
              minHeight: 44,
              expandContent: true,
            ),
          ),
          if (_errorMessage.isNotEmpty) ...[
            const SizedBox(height: 16),
            _MessageBox(text: _errorMessage, isError: true),
          ],
        ],
      ),
    );
  }

  Widget _buildAuthPanels() {
    return Scaffold(
      backgroundColor: AppColors.background,
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth >= 1024;
            final brandPanel = _buildAuthBrandPanel();
            final formPanel = _buildInteractivePanel();
            return SingleChildScrollView(
              padding: EdgeInsets.all(wide ? 32 : 16),
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 1024),
                  child: Container(
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(24),
                      border: Border.all(color: AppColors.border),
                      boxShadow: const [
                        BoxShadow(
                          color: Color(0x0A000000),
                          blurRadius: 12,
                          offset: Offset(0, 4),
                        ),
                      ],
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: wide
                        ? IntrinsicHeight(
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Expanded(flex: 5, child: brandPanel),
                                Expanded(flex: 7, child: formPanel),
                              ],
                            ),
                          )
                        : Column(children: [brandPanel, formPanel]),
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _buildAuthBrandPanel() {
    return Container(
      padding: const EdgeInsets.all(32),
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [AppColors.navy, AppColors.primary, AppColors.secondary],
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.15),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(
                      Icons.monitor_heart_outlined,
                      color: Colors.white,
                      size: 20,
                    ),
                  ),
                  const SizedBox(width: 10),
                  const Text(
                    'MediCare+',
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: 20,
                      fontWeight: FontWeight.w700,
                      letterSpacing: -0.3,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 32),
              Text(
                'Layanan Kesehatan Terpercaya dalam Genggaman',
                style: TextStyle(
                  color: Colors.white,
                  fontSize: MediaQuery.sizeOf(context).width >= 640 ? 30 : 24,
                  fontWeight: FontWeight.w700,
                  height: 1.2,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                'Akses konsultasi dokter, asisten kesehatan AI, apotek berizin, dan riwayat rekam medis Anda secara aman.',
                style: TextStyle(
                  color: Colors.white.withValues(alpha: 0.8),
                  fontSize: 14,
                  height: 1.55,
                ),
              ),
            ],
          ),
          Container(
            margin: const EdgeInsets.only(top: 32),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: Colors.white.withValues(alpha: 0.15)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(
                  children: [
                    Icon(Icons.verified_user_outlined, size: 16),
                    SizedBox(width: 8),
                    Text(
                      'Keamanan & Privasi Medis',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Text(
                  'Dilengkapi kontrol akses berbasis peran (Pasien, Dokter, Apoteker, Admin), verifikasi OTP, serta perlindungan rekam medis pasien.',
                  style: TextStyle(
                    color: Colors.white.withValues(alpha: 0.8),
                    fontSize: 12,
                    height: 1.5,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildInteractivePanel() {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _ModeTab(
                  label: 'Masuk Pasien',
                  selected: _screen == _AuthScreen.login,
                  onPressed: () {
                    setState(() {
                      _errorMessage = '';
                      _screen = _AuthScreen.login;
                    });
                    _loadGoogleStatus();
                  },
                ),
                _ModeTab(
                  label: 'Daftar Akun',
                  selected: _screen == _AuthScreen.register,
                  onPressed: () {
                    setState(() {
                      _errorMessage = '';
                      _screen = _AuthScreen.register;
                    });
                  },
                ),
                _ModeTab(
                  label: 'Portal Dokter / Apoteker / Admin',
                  selected: _screen == _AuthScreen.staff,
                  isStaff: true,
                  onPressed: () {
                    setState(() {
                      _errorMessage = '';
                      _screen = _AuthScreen.staff;
                    });
                    _loadStaffStatus();
                  },
                ),
              ],
            ),
            const Padding(
              padding: EdgeInsets.only(top: 24),
              child: Divider(height: 1, color: Color(0xFFF1F5F9)),
            ),
            if (_errorMessage.isNotEmpty) ...[
              const SizedBox(height: 16),
              _MessageBox(text: _errorMessage, isError: true),
            ],
            if (_infoMessage.isNotEmpty) ...[
              const SizedBox(height: 16),
              _MessageBox(text: _infoMessage, isError: false),
            ],
            const SizedBox(height: 24),
            switch (_screen) {
              _AuthScreen.login => _buildLoginForm(),
              _AuthScreen.register => _buildRegisterForm(),
              _AuthScreen.otp => _buildOtpForm(),
              _AuthScreen.forgot => _buildForgotForm(),
              _AuthScreen.reset => _buildResetForm(),
              _AuthScreen.staff => _buildStaffForm(),
              _ => const SizedBox.shrink(),
            },
          ],
        ),
      ),
    );
  }

  Widget _buildLoginForm() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const _FormHeading(
          title: 'Masuk ke MediCare+',
          subtitle: 'Gunakan email & kata sandi terdaftar atau jelajahi mode simulasi pasien.',
        ),
        const SizedBox(height: 16),
        _LabeledField(
          label: 'Email',
          controller: _loginEmailController,
          key: const ValueKey('login-email'),
          validator: _emailValidator,
          keyboardType: TextInputType.emailAddress,
          placeholder: 'nama@email.com',
          icon: Icons.mail_outline,
        ),
        const SizedBox(height: 16),
        Row(
          children: [
            const Expanded(
              child: Text(
                'Kata Sandi',
                style: TextStyle(
                  color: AppColors.navy,
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
            TextButton(
              onPressed: () {
                setState(() {
                  _errorMessage = '';
                  _screen = _AuthScreen.forgot;
                });
              },
              style: TextButton.styleFrom(
                foregroundColor: AppColors.primary,
                padding: EdgeInsets.zero,
                minimumSize: const Size(0, 32),
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              ),
              child: const Text(
                'Lupa Password?',
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
              ),
            ),
          ],
        ),
        const SizedBox(height: 6),
        _LabeledField(
          label: '',
          controller: _loginPasswordController,
          key: const ValueKey('login-password'),
          validator: _requiredValidator,
          obscureText: !_showPassword,
          placeholder: 'Masukkan kata sandi',
          icon: Icons.lock_outline,
          suffix: IconButton(
            tooltip: 'Lihat kata sandi',
            onPressed: () => setState(() => _showPassword = !_showPassword),
            icon: Icon(
              _showPassword
                  ? Icons.visibility_off_outlined
                  : Icons.visibility_outlined,
              size: 18,
              color: AppColors.muted,
            ),
          ),
        ),
        const SizedBox(height: 16),
        _PrimaryButton(
          label: _loading ? 'Memverifikasi...' : 'Masuk dengan Email',
          onPressed: _loading ? null : _handleLogin,
          minHeight: 48,
        ),
        const SizedBox(height: 24),
        LayoutBuilder(
          builder: (context, constraints) {
            final stacked = constraints.maxWidth < 420;
            final demo = _SecondaryButton(
              label: 'Masuk Pasien Simulasi',
              icon: Icons.verified_user_outlined,
              onPressed: _loading ? null : _handleDemoPatient,
              minHeight: 44,
            );
            final google = _OutlineButton(
              label: 'Google Sign-In (Siap Konfigurasi)',
              icon: Icons.show_chart,
              onPressed: () => widget.onNotify(
                _googleStatus?.message ?? 'Integrasi Google Sign-In disiapkan (memerlukan GOOGLE_CLIENT_ID).',
                AuthNoticeType.info,
              ),
              minHeight: 44,
            );
            return stacked
                ? Column(
                    children: [
                      SizedBox(width: double.infinity, child: demo),
                      const SizedBox(height: 12),
                      SizedBox(width: double.infinity, child: google),
                    ],
                  )
                : Row(
                    children: [
                      Expanded(child: demo),
                      const SizedBox(width: 12),
                      Expanded(child: google),
                    ],
                  );
          },
        ),
        if (_googleStatus != null && !_googleStatus!.configured) ...[
          const SizedBox(height: 12),
          Text(
            'Catatan integrasi: ${_googleStatus!.message}',
            style: const TextStyle(
              color: AppColors.muted,
              fontSize: 11,
              height: 1.45,
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildRegisterForm() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            const Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Registrasi Pasien Baru',
                    style: TextStyle(
                      color: AppColors.navy,
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  SizedBox(height: 4),
                  Text(
                    'Lengkapi data diri untuk rekam medis akurat.',
                    style: TextStyle(color: AppColors.muted, fontSize: 12),
                  ),
                ],
              ),
            ),
            _SecondaryButton(
              label: _avatarUrl.isNotEmpty ? 'Foto Siap' : 'Foto Profil',
              icon: Icons.camera_alt_outlined,
              onPressed: _pickAvatar,
              minHeight: 40,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            ),
          ],
        ),
        const SizedBox(height: 16),
        _ResponsiveFieldRow(
          first: _LabeledField(
            label: 'Nama Lengkap',
            controller: _fullNameController,
            key: const ValueKey('register-name'),
            validator: _requiredValidator,
            placeholder: 'Contoh: Nadia Kusuma',
          ),
          second: _LabeledField(
            label: 'Nomor Telepon',
            controller: _phoneController,
            key: const ValueKey('register-phone'),
            validator: _requiredValidator,
            keyboardType: TextInputType.phone,
            placeholder: '0812xxxxxxxx',
          ),
        ),
        const SizedBox(height: 12),
        _ResponsiveFieldRow(
          first: _LabeledField(
            label: 'Email',
            controller: _registerEmailController,
            key: const ValueKey('register-email'),
            validator: _emailValidator,
            keyboardType: TextInputType.emailAddress,
            placeholder: 'email@domain.com',
          ),
          second: _LabeledField(
            label: 'Kata Sandi (min. 8 karakter)',
            controller: _registerPasswordController,
            key: const ValueKey('register-password'),
            validator: _passwordValidator,
            obscureText: true,
            placeholder: 'Buat kata sandi',
          ),
        ),
        const SizedBox(height: 12),
        _ResponsiveFieldRow(
          first: _BirthDateField(date: _birthDate, onTap: _pickBirthDate),
          second: _GenderField(
            value: _gender,
            onChanged: (value) => setState(() => _gender = value),
          ),
        ),
        const SizedBox(height: 12),
        _LabeledField(
          label: 'Alamat Lengkap',
          controller: _addressController,
          key: const ValueKey('register-address'),
          validator: _requiredValidator,
          placeholder: 'Jl. Sudirman No. 10, Jakarta Selatan',
        ),
        const SizedBox(height: 16),
        _PrimaryButton(
          label: _loading ? 'Mendaftarkan Akun...' : 'Daftar & Kirim Kode OTP',
          onPressed: _loading ? null : _handleRegister,
          minHeight: 48,
        ),
      ],
    );
  }

  Widget _buildOtpForm() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Text(
          'Verifikasi Kode OTP',
          style: TextStyle(
            color: AppColors.navy,
            fontSize: 20,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 8),
        Text.rich(
          TextSpan(
            style: const TextStyle(
              color: AppColors.muted,
              fontSize: 14,
              height: 1.45,
            ),
            children: [
              const TextSpan(
                text: 'Masukkan 6 digit kode verifikasi yang dikirim untuk ',
              ),
              TextSpan(
                text: _otpEmail,
                style: const TextStyle(
                  color: AppColors.navy,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const TextSpan(text: '.'),
            ],
          ),
        ),
        if (_devOtpNotice.isNotEmpty) ...[
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.ice,
              border: Border.all(
                color: AppColors.primary.withValues(alpha: 0.2),
              ),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Text(
              _devOtpNotice,
              style: const TextStyle(
                color: AppColors.navy,
                fontSize: 12,
                fontFamily: AppFonts.monospace,
              ),
            ),
          ),
        ],
        const SizedBox(height: 16),
        _LabeledField(
          label: 'Kode OTP 6 Digit',
          controller: _otpController,
          key: const ValueKey('otp-code'),
          validator: (value) => value == null || value.length < 6 ? '' : null,
          keyboardType: TextInputType.number,
          placeholder: '123456',
          textAlign: TextAlign.center,
          style: const TextStyle(
            fontSize: 18,
            fontFamily: AppFonts.monospace,
            letterSpacing: 7,
          ),
          inputFormatters: [
            FilteringTextInputFormatter.digitsOnly,
            LengthLimitingTextInputFormatter(6),
          ],
          contentPadding: const EdgeInsets.symmetric(
            horizontal: 16,
            vertical: 12,
          ),
        ),
        const SizedBox(height: 16),
        _PrimaryButton(
          label: _loading ? 'Memverifikasi...' : 'Verifikasi OTP',
          onPressed: _loading || _otpController.text.length < 6
              ? null
              : _handleVerifyOtp,
          minHeight: 48,
        ),
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(
              child: TextButton(
                onPressed: () {
                  setState(() {
                    _errorMessage = '';
                    _infoMessage = '';
                    _screen = _AuthScreen.login;
                  });
                  _loadGoogleStatus();
                },
                style: TextButton.styleFrom(
                  foregroundColor: AppColors.muted,
                  alignment: Alignment.centerLeft,
                  padding: EdgeInsets.zero,
                  minimumSize: const Size(0, 36),
                ),
                child: const Text(
                  'Kembali ke Login',
                  style: TextStyle(fontSize: 12),
                ),
              ),
            ),
            TextButton(
              onPressed: _resendCooldown > 0 ? null : _handleResendOtp,
              style: TextButton.styleFrom(
                foregroundColor: AppColors.primary,
                disabledForegroundColor: AppColors.muted,
                padding: EdgeInsets.zero,
                minimumSize: const Size(0, 36),
              ),
              child: Text(
                _resendCooldown > 0
                    ? 'Kirim Ulang (${_resendCooldown}s)'
                    : 'Kirim Ulang OTP',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildForgotForm() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Text(
          'Lupa Kata Sandi',
          style: TextStyle(
            color: AppColors.navy,
            fontSize: 20,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 8),
        const Text(
          'Masukkan email akun MediCare+ Anda untuk menerima kode OTP pemulihan.',
          style: TextStyle(color: AppColors.muted, fontSize: 14, height: 1.45),
        ),
        const SizedBox(height: 16),
        _LabeledField(
          label: '',
          controller: _loginEmailController,
          key: const ValueKey('forgot-email'),
          validator: _emailValidator,
          keyboardType: TextInputType.emailAddress,
          placeholder: 'nama@email.com',
          contentPadding: const EdgeInsets.symmetric(
            horizontal: 16,
            vertical: 10,
          ),
        ),
        const SizedBox(height: 16),
        _PrimaryButton(
          label: _loading ? 'Mengirim OTP...' : 'Kirim Kode Pemulihan',
          onPressed: _loading ? null : _handleForgotPassword,
          minHeight: 48,
        ),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton(
            onPressed: () {
              setState(() {
                _errorMessage = '';
                _infoMessage = '';
                _screen = _AuthScreen.login;
              });
              _loadGoogleStatus();
            },
            style: TextButton.styleFrom(
              foregroundColor: AppColors.primary,
              padding: EdgeInsets.zero,
              minimumSize: const Size(0, 40),
            ),
            child: const Text(
              'Kembali ke Login',
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildResetForm() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Text(
          'Buat Kata Sandi Baru',
          style: TextStyle(
            color: AppColors.navy,
            fontSize: 20,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 16),
        _LabeledField(
          label: '',
          controller: _newPasswordController,
          key: const ValueKey('reset-password'),
          validator: _passwordValidator,
          obscureText: true,
          placeholder: 'Kata sandi baru (minimal 8 karakter)',
          contentPadding: const EdgeInsets.symmetric(
            horizontal: 16,
            vertical: 10,
          ),
        ),
        const SizedBox(height: 16),
        _PrimaryButton(
          label: _loading ? 'Menyimpan...' : 'Simpan Kata Sandi Baru',
          onPressed: _loading ? null : _handleResetPassword,
          minHeight: 48,
        ),
      ],
    );
  }

  Widget _buildStaffForm() {
    final requiresClaim = _staffStatus?.requiresClaim == true;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(
                color: AppColors.navy,
                borderRadius: BorderRadius.circular(12),
              ),
              child: const Icon(
                Icons.key_outlined,
                color: Colors.white,
                size: 20,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    requiresClaim
                        ? 'Aktivasi Awal Passcode Portal Staf'
                        : 'Masuk Portal Staf & Administrator',
                    style: const TextStyle(
                      color: AppColors.navy,
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    requiresClaim
                        ? 'Belum ada ADMIN_PASSCODE pada server. Buat passcode portal staf pertama Anda (disimpan terenkripsi di server).'
                        : 'Masukkan passcode portal staf dan pilih peran yang sesuai.',
                    style: const TextStyle(
                      color: AppColors.muted,
                      fontSize: 12,
                      height: 1.4,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        const Text(
          'Pilih Peran Portal',
          style: TextStyle(
            color: AppColors.navy,
            fontSize: 12,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            for (final role in [
              (UserRole.doctor, 'Dokter'),
              (UserRole.pharmacist, 'Apoteker'),
              (UserRole.admin, 'Admin'),
            ]) ...[
              if (role != (UserRole.doctor, 'Dokter')) const SizedBox(width: 8),
              Expanded(
                child: _StaffRoleButton(
                  label: role.$2,
                  selected: _staffRole == role.$1,
                  onPressed: () => setState(() => _staffRole = role.$1),
                ),
              ),
            ],
          ],
        ),
        const SizedBox(height: 16),
        _LabeledField(
          label: requiresClaim
              ? 'Buat Passcode Baru (Min. 8 Karakter)'
              : 'Passcode Staf',
          controller: _staffPasscodeController,
          key: const ValueKey('staff-passcode'),
          validator: requiresClaim ? _passwordValidator : _requiredValidator,
          obscureText: true,
          placeholder: 'Masukkan passcode portal',
          contentPadding: const EdgeInsets.symmetric(
            horizontal: 16,
            vertical: 10,
          ),
        ),
        const SizedBox(height: 16),
        _PrimaryButton(
          label: _loading
              ? 'Memproses...'
              : requiresClaim
              ? 'Simpan Passcode & Masuk sebagai ${_staffRole.name.toUpperCase()}'
              : 'Masuk Portal ${_staffRole.name.toUpperCase()}',
          onPressed: _loading ? null : _handleStaffSubmit,
          minHeight: 48,
          color: AppColors.navy,
        ),
      ],
    );
  }
}

class _OnboardingBenefit extends StatelessWidget {
  const _OnboardingBenefit({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Padding(
          padding: EdgeInsets.only(top: 2),
          child: Icon(
            Icons.check_circle_outline,
            color: AppColors.secondary,
            size: 20,
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Text(
            text,
            style: const TextStyle(
              color: AppColors.navy,
              fontSize: 14,
              height: 1.45,
            ),
          ),
        ),
      ],
    );
  }
}

class _FormHeading extends StatelessWidget {
  const _FormHeading({required this.title, required this.subtitle});

  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: const TextStyle(
            color: AppColors.navy,
            fontSize: 20,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          subtitle,
          style: const TextStyle(
            color: AppColors.muted,
            fontSize: 12,
            height: 1.45,
          ),
        ),
      ],
    );
  }
}

class _LabeledField extends StatelessWidget {
  const _LabeledField({
    required this.label,
    required this.controller,
    required this.validator,
    super.key,
    this.keyboardType,
    this.placeholder,
    this.obscureText = false,
    this.icon,
    this.suffix,
    this.inputFormatters,
    this.textAlign = TextAlign.start,
    this.style,
    this.contentPadding,
  });

  final String label;
  final TextEditingController controller;
  final String? Function(String?) validator;
  final TextInputType? keyboardType;
  final String? placeholder;
  final bool obscureText;
  final IconData? icon;
  final Widget? suffix;
  final List<TextInputFormatter>? inputFormatters;
  final TextAlign textAlign;
  final TextStyle? style;
  final EdgeInsetsGeometry? contentPadding;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (label.isNotEmpty) ...[
          Text(
            label,
            style: const TextStyle(
              color: AppColors.navy,
              fontSize: 12,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 6),
        ],
        TextFormField(
          key: key,
          controller: controller,
          validator: validator,
          keyboardType: keyboardType,
          obscureText: obscureText,
          inputFormatters: inputFormatters,
          textAlign: textAlign,
          style: style ?? const TextStyle(fontSize: 14, color: AppColors.navy),
          decoration: InputDecoration(
            hintText: placeholder,
            hintStyle: const TextStyle(color: AppColors.muted, fontSize: 14),
            prefixIcon: icon == null
                ? null
                : Icon(icon, size: 16, color: AppColors.muted),
            suffixIcon: suffix,
            contentPadding: contentPadding,
            errorStyle: const TextStyle(height: 0, fontSize: 0),
          ),
        ),
      ],
    );
  }
}

class _ResponsiveFieldRow extends StatelessWidget {
  const _ResponsiveFieldRow({required this.first, required this.second});

  final Widget first;
  final Widget second;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        if (constraints.maxWidth < 520) {
          return Column(children: [first, const SizedBox(height: 12), second]);
        }
        return Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: first),
            const SizedBox(width: 12),
            Expanded(child: second),
          ],
        );
      },
    );
  }
}

class _BirthDateField extends StatelessWidget {
  const _BirthDateField({required this.date, required this.onTap});

  final DateTime date;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final formatted =
        '${date.year.toString().padLeft(4, '0')}-'
        '${date.month.toString().padLeft(2, '0')}-'
        '${date.day.toString().padLeft(2, '0')}';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Tanggal Lahir',
          style: TextStyle(
            color: AppColors.navy,
            fontSize: 12,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 6),
        InkWell(
          key: const ValueKey('register-birth-date'),
          borderRadius: BorderRadius.circular(12),
          onTap: onTap,
          child: InputDecorator(
            decoration: const InputDecoration(
              suffixIcon: Icon(
                Icons.calendar_today_outlined,
                size: 16,
                color: AppColors.muted,
              ),
            ),
            child: Text(
              formatted,
              style: const TextStyle(fontSize: 14, color: AppColors.navy),
            ),
          ),
        ),
      ],
    );
  }
}

class _GenderField extends StatelessWidget {
  const _GenderField({required this.value, required this.onChanged});

  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Jenis Kelamin',
          style: TextStyle(
            color: AppColors.navy,
            fontSize: 12,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 6),
        DropdownButtonFormField<String>(
          initialValue: value,
          decoration: const InputDecoration(
            contentPadding: EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          ),
          items: const [
            DropdownMenuItem(value: 'Perempuan', child: Text('Perempuan')),
            DropdownMenuItem(value: 'Laki-laki', child: Text('Laki-laki')),
          ],
          onChanged: (next) {
            if (next != null) onChanged(next);
          },
        ),
      ],
    );
  }
}

class _PrimaryButton extends StatelessWidget {
  const _PrimaryButton({
    required this.label,
    required this.onPressed,
    required this.minHeight,
    this.icon,
    this.color = AppColors.primary,
  });

  final String label;
  final VoidCallback? onPressed;
  final double minHeight;
  final IconData? icon;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      child: FilledButton(
        onPressed: onPressed,
        style: FilledButton.styleFrom(
          backgroundColor: color,
          foregroundColor: Colors.white,
          disabledBackgroundColor: color.withValues(alpha: 0.5),
          disabledForegroundColor: Colors.white,
          minimumSize: Size(0, minHeight),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
        ),
        child: icon == null
            ? Text(label, textAlign: TextAlign.center)
            : Row(
                mainAxisSize: MainAxisSize.max,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Flexible(child: Text(label, textAlign: TextAlign.center)),
                  const SizedBox(width: 8),
                  Icon(icon, size: 16),
                ],
              ),
      ),
    );
  }
}

class _SecondaryButton extends StatelessWidget {
  const _SecondaryButton({
    required this.label,
    required this.onPressed,
    required this.minHeight,
    this.icon,
    this.padding = const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
    this.expandContent = false,
  });

  final String label;
  final VoidCallback? onPressed;
  final double minHeight;
  final IconData? icon;
  final EdgeInsetsGeometry padding;
  final bool expandContent;

  @override
  Widget build(BuildContext context) {
    return FilledButton(
      onPressed: onPressed,
      style: FilledButton.styleFrom(
        backgroundColor: AppColors.ice,
        foregroundColor: AppColors.primary,
        disabledBackgroundColor: AppColors.ice.withValues(alpha: 0.6),
        disabledForegroundColor: AppColors.muted,
        minimumSize: Size(0, minHeight),
        padding: padding,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
      ),
      child: icon == null
          ? Text(label, textAlign: TextAlign.center)
          : Row(
              mainAxisSize: expandContent ? MainAxisSize.max : MainAxisSize.min,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(icon, size: 16),
                const SizedBox(width: 8),
                Flexible(child: Text(label, textAlign: TextAlign.center)),
              ],
            ),
    );
  }
}

class _OutlineButton extends StatelessWidget {
  const _OutlineButton({
    required this.label,
    required this.icon,
    required this.onPressed,
    required this.minHeight,
  });

  final String label;
  final IconData icon;
  final VoidCallback onPressed;
  final double minHeight;

  @override
  Widget build(BuildContext context) {
    return OutlinedButton(
      onPressed: onPressed,
      style: OutlinedButton.styleFrom(
        foregroundColor: AppColors.navy,
        minimumSize: Size(0, minHeight),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        side: const BorderSide(color: AppColors.border),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.max,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(icon, size: 16, color: AppColors.primary),
          const SizedBox(width: 8),
          Flexible(child: Text(label, textAlign: TextAlign.center)),
        ],
      ),
    );
  }
}

class _LightButton extends StatelessWidget {
  const _LightButton({
    required this.label,
    required this.onPressed,
    required this.minHeight,
    required this.padding,
  });

  final String label;
  final VoidCallback onPressed;
  final double minHeight;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    return TextButton(
      onPressed: onPressed,
      style: TextButton.styleFrom(
        foregroundColor: Colors.white,
        backgroundColor: Colors.white.withValues(alpha: 0.15),
        minimumSize: Size(0, minHeight),
        padding: padding,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500),
      ),
      child: Text(label),
    );
  }
}

class _ModeTab extends StatelessWidget {
  const _ModeTab({
    required this.label,
    required this.selected,
    required this.onPressed,
    this.isStaff = false,
  });

  final String label;
  final bool selected;
  final VoidCallback onPressed;
  final bool isStaff;

  @override
  Widget build(BuildContext context) {
    final activeColor = isStaff ? AppColors.navy : AppColors.primary;
    return TextButton(
      onPressed: onPressed,
      style: TextButton.styleFrom(
        foregroundColor: selected ? Colors.white : AppColors.navy,
        backgroundColor: selected ? activeColor : const Color(0xFFF1F5F9),
        minimumSize: const Size(0, 40),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
      ),
      child: Text(label),
    );
  }
}

class _StaffRoleButton extends StatelessWidget {
  const _StaffRoleButton({
    required this.label,
    required this.selected,
    required this.onPressed,
  });

  final String label;
  final bool selected;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return OutlinedButton(
      onPressed: onPressed,
      style: OutlinedButton.styleFrom(
        foregroundColor: selected ? Colors.white : AppColors.navy,
        backgroundColor: selected ? AppColors.navy : AppColors.surface,
        minimumSize: const Size(0, 44),
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
        side: BorderSide(color: selected ? AppColors.navy : AppColors.border),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
      ),
      child: Text(label, textAlign: TextAlign.center),
    );
  }
}

class _MessageBox extends StatelessWidget {
  const _MessageBox({required this.text, required this.isError});

  final String text;
  final bool isError;

  @override
  Widget build(BuildContext context) {
    final border = isError ? const Color(0xFFFECACA) : const Color(0xFFA7F3D0);
    final background = isError
        ? const Color(0xFFFEF2F2)
        : const Color(0xFFECFDF5);
    final color = isError ? const Color(0xFFB91C1C) : const Color(0xFF065F46);
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: background,
        border: Border.all(color: border),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Text(
        text,
        style: TextStyle(fontSize: 12, color: color, height: 1.4),
      ),
    );
  }
}
