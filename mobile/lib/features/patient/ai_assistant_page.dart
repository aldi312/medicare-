import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../data/models/dashboard_snapshot.dart';
import '../../data/repositories/patient_feature_service.dart';
import '../../data/services/consultation_attachment_picker.dart';
import '../../data/services/ai_audio_recorder.dart';
import 'patient_page_widgets.dart';

class AiAssistantPage extends StatefulWidget {
  const AiAssistantPage({
    super.key,
    required this.snapshot,
    required this.service,
    required this.attachmentPicker,
    required this.onRefresh,
    this.audioRecorder,
  });

  final DashboardSnapshot snapshot;
  final PatientFeatureService service;
  final ConsultationAttachmentPicker attachmentPicker;
  final Future<void> Function() onRefresh;
  final AiAudioRecorder? audioRecorder;

  @override
  State<AiAssistantPage> createState() => _AiAssistantPageState();
}

class _AiAssistantPageState extends State<AiAssistantPage>
    with WidgetsBindingObserver {
  static const _modes = <(String, String)>[
    ('symptom_checker', 'Pemeriksa Gejala'),
    ('risk_assessment', 'Penilaian Risiko'),
    ('medical_education', 'Edukasi Medis'),
    ('health_recommendation', 'Rekomendasi Kesehatan'),
    ('medication_info', 'Informasi Obat'),
    ('report_summarizer', 'Ringkasan Laporan'),
    ('document_reader', 'Pembaca Dokumen'),
    ('voice_assistant', 'Asisten Suara'),
    ('chat', 'Percakapan Umum'),
  ];

  final _message = TextEditingController();
  late final AiAudioRecorder _audioRecorder;
  RecordedAiAudio? _recordedAudio;
  bool _isRecording = false;
  String _mode = 'symptom_checker';
  String? _error;
  bool _sending = false;
  bool _clearing = false;
  ConsultationAttachment? _attachment;
  final List<DashboardJson> _newMessages = [];

  @override
  void initState() {
    super.initState();
    _audioRecorder = widget.audioRecorder ?? AndroidAiAudioRecorder();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused && _isRecording) {
      unawaited(_cancelRecordingAfterBackground());
    }
  }

  Future<void> _cancelRecordingAfterBackground() async {
    await _audioRecorder.cancel();
    if (!mounted) return;
    setState(() {
      _isRecording = false;
      _error = 'Perekaman dihentikan saat aplikasi masuk ke latar belakang.';
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    if (_isRecording) unawaited(_audioRecorder.cancel());
    _message.dispose();
    super.dispose();
  }

  List<DashboardJson> get _messages {
    final byId = <String, DashboardJson>{};
    for (final item in [...widget.snapshot.aiHistory, ..._newMessages]) {
      final id = item['id'];
      if (id is String) byId[id] = item;
    }
    return byId.values.toList(growable: false)..sort(
      (a, b) =>
          patientText(a['createdAt']).compareTo(patientText(b['createdAt'])),
    );
  }

  Future<void> _pickAttachment() async {
    setState(() => _error = null);
    try {
      final selected = await widget.attachmentPicker.pick(maxBytes: 3500000);
      if (selected == null || !mounted) return;
      if (!{
        'image/png',
        'image/jpeg',
        'image/webp',
        'application/pdf',
      }.contains(selected.mimeType)) {
        setState(
          () => _error = 'Format AI yang didukung: PNG, JPEG, WebP, atau PDF.',
        );
        return;
      }
      setState(() => _attachment = selected);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    }
  }

  Future<void> _toggleAudioRecording() async {
    if (_isRecording) {
      try {
        final audio = await _audioRecorder.stop();
        if (audio.bytes.length > 3500000) {
          setState(() => _error = 'Ukuran rekaman melebihi batas 3,5 MB.');
          return;
        }
        if (mounted) {
          setState(() {
            _recordedAudio = audio;
            _isRecording = false;
            _error = null;
          });
        }
      } catch (error) {
        if (mounted) {
          setState(() {
            _isRecording = false;
            _error = error.toString();
          });
        }
      }
      return;
    }
    try {
      setState(() => _error = null);
      await _audioRecorder.start();
      if (mounted) setState(() => _isRecording = true);
    } catch (error) {
      if (mounted) {
        setState(() => _error = 'Mikrofon tidak tersedia atau izin ditolak: ');
      }
    }
  }

  Future<void> _send() async {
    final text = _message.text.trim();
    if (text.isEmpty && _attachment == null && _recordedAudio == null) {
      setState(
        () => _error = 'Tulis pertanyaan atau pilih lampiran terlebih dahulu.',
      );
      return;
    }
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      final attachment = _attachment;
      final audio = _recordedAudio;
      final response = await widget.service.sendAiMessage({
        'mode': _mode,
        'message': text,
        if (audio != null) 'audioBase64': base64Encode(audio.bytes),
        if (audio != null) 'audioMimeType': audio.mimeType,
        if (attachment != null && attachment.mimeType.startsWith('image/'))
          'imageBase64': base64Encode(attachment.bytes),
        if (attachment != null && attachment.mimeType.startsWith('image/'))
          'imageMimeType': attachment.mimeType,
        if (attachment != null && attachment.mimeType == 'application/pdf')
          'documentBase64': base64Encode(attachment.bytes),
        if (attachment != null && attachment.mimeType == 'application/pdf')
          'documentMimeType': attachment.mimeType,
        if (attachment != null && attachment.mimeType == 'application/pdf')
          'documentName': attachment.name,
      });
      final userMessage = response['userMsg'];
      final assistantMessage = response['assistantMsg'];
      if (userMessage is Map<String, dynamic>) _newMessages.add(userMessage);
      if (assistantMessage is Map<String, dynamic>) {
        _newMessages.add(assistantMessage);
      }
      _message.clear();
      _attachment = null;
      _recordedAudio = null;
      await widget.onRefresh();
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _clearHistory() async {
    setState(() {
      _clearing = true;
      _error = null;
    });
    try {
      await widget.service.clearAiHistory();
      _newMessages.clear();
      await widget.onRefresh();
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _clearing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final messages = _messages;
    return PatientPageFrame(
      title: 'Smart AI Health System',
      description: 'Asisten kesehatan edukatif yang terhubung ke layanan AI.',
      children: [
        PatientSectionCard(
          title: 'Mode Analisis',
          icon: Icons.auto_awesome_outlined,
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final mode in _modes)
                ChoiceChip(
                  key: ValueKey('ai-mode-${mode.$1}'),
                  label: Text(mode.$2),
                  selected: _mode == mode.$1,
                  onSelected: (_) => setState(() => _mode = mode.$1),
                ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        PatientSectionCard(
          title: 'Batasan Keselamatan Medis',
          icon: Icons.health_and_safety_outlined,
          child: const Text(
            'AI memberikan informasi edukatif, bukan diagnosis atau resep. Jika mengalami tanda darurat, segera hubungi 119 atau ke IGD terdekat.',
          ),
        ),
        const SizedBox(height: 12),
        if (messages.isEmpty)
          PatientSectionCard(
            title: 'Percakapan',
            icon: Icons.chat_bubble_outline,
            child: patientEmptyState(
              'Belum ada percakapan',
              'Pilih mode, tulis pertanyaan, atau lampirkan gambar/PDF untuk memulai.',
              icon: Icons.forum_outlined,
            ),
          )
        else
          PatientSectionCard(
            title: 'Riwayat Percakapan',
            icon: Icons.chat_bubble_outline,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final item in messages)
                  Container(
                    key: ValueKey('ai-message-${patientText(item['id'])}'),
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: item['role'] == 'user'
                          ? AppColors.ice
                          : AppColors.background,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(item['role'] == 'user' ? 'Anda' : 'AI MediCare+'),
                        const SizedBox(height: 4),
                        Text(patientText(item['text'])),
                        if (item['isEmergency'] == true) ...[
                          const SizedBox(height: 8),
                          const Text(
                            'Tanda bahaya terdeteksi. Jangan tunda pertolongan medis darurat.',
                            style: TextStyle(
                              color: AppColors.error,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
              ],
            ),
          ),
        if (_error != null) ...[
          const SizedBox(height: 12),
          PatientErrorMessage(message: _error!),
        ],
        PatientSectionCard(
          title: 'Kirim Pertanyaan',
          icon: Icons.send_outlined,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextField(
                key: const ValueKey('ai-message-input'),
                controller: _message,
                minLines: 2,
                maxLines: 5,
                maxLength: 3000,
                decoration: const InputDecoration(
                  hintText: 'Tanyakan informasi kesehatan...',
                  border: OutlineInputBorder(),
                ),
              ),
              if (_recordedAudio != null)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.mic),
                  title: const Text('Rekaman suara siap dikirim'),
                  trailing: IconButton(
                    tooltip: 'Hapus rekaman suara',
                    onPressed: () => setState(() => _recordedAudio = null),
                    icon: const Icon(Icons.close),
                  ),
                ),
              if (_attachment != null)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.attach_file),
                  title: Text(_attachment!.name),
                  trailing: IconButton(
                    tooltip: 'Hapus lampiran',
                    onPressed: () => setState(() => _attachment = null),
                    icon: const Icon(Icons.close),
                  ),
                ),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  OutlinedButton.icon(
                    key: const ValueKey('ai-toggle-audio'),
                    onPressed: _sending ? null : _toggleAudioRecording,
                    icon: Icon(_isRecording ? Icons.stop : Icons.mic),
                    label: Text(
                      _isRecording ? 'Hentikan rekaman' : 'Rekam suara',
                    ),
                  ),
                  OutlinedButton.icon(
                    key: const ValueKey('ai-choose-attachment'),
                    onPressed: _sending ? null : _pickAttachment,
                    icon: const Icon(Icons.attach_file),
                    label: const Text('Gambar / PDF'),
                  ),
                  FilledButton.icon(
                    key: const ValueKey('ai-send'),
                    onPressed: _sending ? null : _send,
                    icon: _sending
                        ? const SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.send_outlined),
                    label: Text(_sending ? 'Menganalisis' : 'Kirim'),
                  ),
                ],
              ),
            ],
          ),
        ),
        if (messages.isNotEmpty) ...[
          const SizedBox(height: 8),
          Align(
            alignment: Alignment.centerRight,
            child: TextButton.icon(
              key: const ValueKey('ai-clear-history'),
              onPressed: _clearing ? null : _clearHistory,
              icon: const Icon(Icons.delete_outline),
              label: Text(_clearing ? 'Menghapus...' : 'Hapus Riwayat AI'),
            ),
          ),
        ],
        const SizedBox(height: 8),
        TextButton.icon(
          onPressed: widget.onRefresh,
          icon: const Icon(Icons.refresh),
          label: const Text('Muat ulang riwayat'),
        ),
      ],
    );
  }
}
