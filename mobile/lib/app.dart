import 'dart:async';

import 'package:flutter/material.dart';

import 'core/constants/app_colors.dart';
import 'core/constants/app_constants.dart';
import 'core/navigation/app_navigation.dart';
import 'core/theme/app_theme.dart';
import 'core/widgets/medicare_app_shell.dart';
import 'data/models/dashboard_snapshot.dart';
import 'data/repositories/auth_repository.dart';
import 'data/services/connectivity_monitor.dart';
import 'data/services/api_client.dart';
import 'data/services/auth_api_service.dart';
import 'data/services/consultation_attachment_picker.dart';
import 'data/state/cart_controller.dart';
import 'data/services/profile_image_picker.dart';
import 'features/auth/auth_controller.dart';
import 'features/auth/auth_flow.dart';

class MediCareApp extends StatefulWidget {
  const MediCareApp({
    super.key,
    this.authRepository,
    this.profileImagePicker,
    this.cartController,
    this.connectivityController,
    this.consultationAttachmentPicker,
  });

  final AuthRepository? authRepository;
  final ProfileImagePicker? profileImagePicker;
  final CartController? cartController;
  final ConnectivityStatusController? connectivityController;
  final ConsultationAttachmentPicker? consultationAttachmentPicker;

  @override
  State<MediCareApp> createState() => _MediCareAppState();
}

class _MediCareAppState extends State<MediCareApp> {
  late final AuthRepository _repository;
  late final AuthController _authController;
  late final bool _ownsRepository;
  late final CartController _cartController;
  late final bool _ownsCartController;
  late final ConnectivityStatusController _connectivityController;
  late final bool _ownsConnectivityController;
  String? _noticeText;
  AuthNoticeType _noticeType = AuthNoticeType.info;
  Timer? _noticeTimer;

  @override
  void initState() {
    super.initState();
    _ownsRepository = widget.authRepository == null;
    _repository = widget.authRepository ?? AuthApiService(ApiClient());
    _authController = AuthController(_repository);
    _ownsCartController = widget.cartController == null;
    _cartController = widget.cartController ?? CartController();
    _ownsConnectivityController = widget.connectivityController == null;
    _connectivityController =
        widget.connectivityController ??
        ConnectivityStatusController(PlatformConnectivityMonitor());
    unawaited(_connectivityController.start());
  }

  @override
  void dispose() {
    _noticeTimer?.cancel();
    _authController.dispose();
    if (_ownsCartController) _cartController.dispose();
    if (_ownsConnectivityController) _connectivityController.dispose();
    if (_ownsRepository && _repository is AuthApiService) _repository.close();
    super.dispose();
  }

  void _showNotice(String message, AuthNoticeType type) {
    _noticeTimer?.cancel();
    setState(() {
      _noticeText = message;
      _noticeType = type;
    });
    _noticeTimer = Timer(const Duration(milliseconds: 4200), () {
      if (!mounted) return;
      setState(() => _noticeText = null);
    });
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      navigatorKey: AppNavigation.navigatorKey,
      title: AppConstants.appName,
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light,
      home: Builder(
        builder: (context) => Stack(
          fit: StackFit.expand,
          children: [
            AnimatedBuilder(
              animation: _authController,
              builder: (context, _) {
                if (!_authController.isAuthenticated) {
                  return AuthFlow(
                    controller: _authController,
                    onNotify: _showNotice,
                    imagePicker:
                        widget.profileImagePicker ??
                        AndroidProfileImagePicker(),
                  );
                }
                return _AuthenticatedStageHost(
                  controller: _authController,
                  snapshot: _authController.dashboardSnapshot!,
                  cartController: _cartController,
                  connectivityController: _connectivityController,
                  consultationAttachmentPicker:
                      widget.consultationAttachmentPicker ??
                      AndroidConsultationAttachmentPicker(),
                );
              },
            ),
            if (_noticeText != null)
              Positioned(
                top: _authController.isAuthenticated ? 72 : 16,
                left: 16,
                right: 16,
                child: SafeArea(
                  child: Align(
                    alignment: Alignment.topRight,
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 384),
                      child: _AuthNotice(text: _noticeText!, type: _noticeType),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _AuthenticatedStageHost extends StatelessWidget {
  const _AuthenticatedStageHost({
    required this.controller,
    required this.snapshot,
    required this.cartController,
    required this.connectivityController,
    required this.consultationAttachmentPicker,
  });

  final AuthController controller;
  final DashboardSnapshot snapshot;
  final CartController cartController;
  final ConnectivityStatusController connectivityController;
  final ConsultationAttachmentPicker consultationAttachmentPicker;

  @override
  Widget build(BuildContext context) {
    return MediCareAuthenticatedShell(
      controller: controller,
      snapshot: snapshot,
      cartController: cartController,
      connectivityController: connectivityController,
      consultationAttachmentPicker: consultationAttachmentPicker,
    );
  }
}

class _AuthNotice extends StatelessWidget {
  const _AuthNotice({required this.text, required this.type});

  final String text;
  final AuthNoticeType type;

  @override
  Widget build(BuildContext context) {
    final (icon, iconColor, borderColor, textColor) = switch (type) {
      AuthNoticeType.error => (
        Icons.error_outline,
        const Color(0xFFDC2626),
        const Color(0xFFFECACA),
        const Color(0xFF991B1B),
      ),
      AuthNoticeType.success => (
        Icons.check_circle_outline,
        const Color(0xFF059669),
        const Color(0xFFA7F3D0),
        const Color(0xFF065F46),
      ),
      AuthNoticeType.info => (
        Icons.info_outline,
        AppColors.primary,
        AppColors.border,
        AppColors.navy,
      ),
    };

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        border: Border.all(color: borderColor),
        borderRadius: BorderRadius.circular(16),
        boxShadow: const [
          BoxShadow(
            color: Color(0x1A000000),
            blurRadius: 16,
            offset: Offset(0, 6),
          ),
        ],
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 16, color: iconColor),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              text,
              style: TextStyle(
                color: textColor,
                fontSize: 12,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
