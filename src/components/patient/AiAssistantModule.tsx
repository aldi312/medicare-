import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Camera,
  ClipboardList,
  FileSearch,
  FileText,
  HeartPulse,
  MessageSquare,
  Mic,
  MicOff,
  PhoneCall,
  Pill,
  Send,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { api } from "../../services/api";
import type { AiHealthMode } from "../../shared/types";
import { formatDateTimeId } from "../common/UiPrimitives";

interface ModeConfig {
  id: AiHealthMode;
  label: string;
  shortDesc: string;
  placeholder: string;
  icon: React.ComponentType<{ className?: string }>;
  prompts: string[];
}

const AI_MODES: ModeConfig[] = [
  {
    id: "symptom_checker",
    label: "Symptom Checker",
    shortDesc: "Analisis awal keluhan & deteksi tanda bahaya",
    placeholder: "Ceritakan gejala, durasi, lokasi nyeri, atau suhu tubuh Anda...",
    icon: Stethoscope,
    prompts: [
      "Sakit kepala berdenyut di satu sisi disertai silau sejak pagi.",
      "Demam 38.4°C sejak 2 hari disertai nyeri tenggorokan dan lemas.",
    ],
  },
  {
    id: "risk_assessment",
    label: "Risk Assessment",
    shortDesc: "Penilaian faktor risiko kesehatan & pencegahan",
    placeholder: "Ceritakan gaya hidup, riwayat keluarga, tekanan darah, atau usia Anda...",
    icon: Activity,
    prompts: [
      "Usia 34 tahun, sering lembur, kurang tidur, riwayat hipertensi keluarga. Bagaimana profil risiko saya?",
      "Gula darah puasa terakhir 108 mg/dL dan jarang olahraga. Apa risiko metaboliknya?",
    ],
  },
  {
    id: "medical_education",
    label: "Edukasi Medis",
    shortDesc: "Penjelasan penyakit & kondisi kesehatan berbasis bukti",
    placeholder: "Tanyakan tentang penyakit, istilah medis, atau pencegahan...",
    icon: BookOpen,
    prompts: [
      "Apa perbedaan hipertensi primer dan sekunder serta tanda yang harus dipantau?",
      "Jelaskan secara sederhana apa itu GERD dan pemicu umumnya.",
    ],
  },
  {
    id: "health_recommendation",
    label: "Rekomendasi Sehat",
    shortDesc: "Saran pola makan, tidur, hidrasi, dan aktivitas fisik",
    placeholder: "Tuliskan target kebugaran, pola tidur, atau kebutuhan nutrisi Anda...",
    icon: HeartPulse,
    prompts: [
      "Buatkan panduan menu harian rendah garam untuk membantu menjaga tekanan darah stabil.",
      "Rekomendasi latihan kardio aman untuk pemula dengan jadwal kerja padat.",
    ],
  },
  {
    id: "medication_info",
    label: "Info Obat",
    shortDesc: "Edukasi golongan obat, efek samping & interaksi umum",
    placeholder: "Tanyakan informasi umum obat (AI tidak meresepkan obat keras)...",
    icon: Pill,
    prompts: [
      "Apa informasi umum, cara kerja, dan hal yang perlu diperhatikan saat minum Amlodipine 5 mg?",
      "Bolehkah Paracetamol diminum bersamaan dengan Antasida maag?",
    ],
  },
  {
    id: "report_summarizer",
    label: "Ringkas Laporan",
    shortDesc: "Ringkasan laporan kesehatan & tren vital pribadi",
    placeholder: "Tempelkan ringkasan kondisi kesehatan atau klik Ringkas Data Saya...",
    icon: ClipboardList,
    prompts: [
      "Ringkas tren tekanan darah 120-128/78-82 mmHg dan gula darah puasa 90 mg/dL saya.",
    ],
  },
  {
    id: "document_reader",
    label: "Baca Dokumen Lab",
    shortDesc: "Unggah PDF / teks / foto hasil lab untuk dirangkum AI",
    placeholder: "Unggah file PDF/JPG/TXT hasil lab atau tuliskan pertanyaan tentang dokumen...",
    icon: FileSearch,
    prompts: [
      "Tolong jelaskan arti hasil laboratorium saya pada dokumen terlampir secara bahasa awam.",
    ],
  },
  {
    id: "voice_assistant",
    label: "Voice Assistant",
    shortDesc: "Konsultasi suara dua arah dengan pembacaan suara AI",
    placeholder: "Tekan ikon mikrofon untuk berbicara atau ketik pesan suara...",
    icon: Mic,
    prompts: [
      "Saya merasa pusing berputar saat bangun tidur pagi ini, apa langkah aman pertama?",
    ],
  },
  {
    id: "chat",
    label: "Chat Bebas",
    shortDesc: "Tanya jawab kesehatan umum 24 jam",
    placeholder: "Ketik pertanyaan kesehatan Anda di sini...",
    icon: MessageSquare,
    prompts: [
      "Kapan waktu terbaik melakukan medical check-up tahunan?",
    ],
  },
];

const URGENCY_STYLES: Record<string, string> = {
  Rendah: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Sedang: "bg-amber-50 text-amber-800 border-amber-200",
  Tinggi: "bg-orange-50 text-orange-800 border-orange-300",
  Darurat: "bg-red-50 text-red-800 border-red-300",
};

export function AiAssistantModule() {
  const { data, isLoadingData, dataError, refreshData, setRoute, setConsultationSpecialtyFilter, notify } = useApp();
  const [activeMode, setActiveMode] = useState<AiHealthMode>("symptom_checker");
  const [input, setInput] = useState("");
  const [lastAttemptMessage, setLastAttemptMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [voiceReadoutEnabled, setVoiceReadoutEnabled] = useState(false);

  const [selectedImage, setSelectedImage] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
  } | null>(null);
  const [selectedDocument, setSelectedDocument] = useState<{
    base64: string;
    mimeType: string;
    name: string;
  } | null>(null);

  const [isListening, setIsListening] = useState(false);
  const [recordedAudio, setRecordedAudio] = useState<{
    base64: string;
    mimeType: string;
  } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  const history = data?.aiHistory ?? [];
  const currentMode = useMemo(
    () => AI_MODES.find((m) => m.id === activeMode) ?? AI_MODES[0],
    [activeMode]
  );

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakIndonesian = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text.slice(0, 600));
      utterance.lang = "id-ID";
      utterance.rate = 1.0;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore TTS errors on unsupported devices
    }
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) {
      setErrorMsg("Format SVG tidak didukung demi keamanan. Gunakan JPG, PNG, atau WEBP.");
      e.target.value = "";
      return;
    }
    if (file.size > 2_500_000) {
      setErrorMsg("Ukuran foto maksimal 2,5 MB.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        const [meta, base64] = reader.result.split(",");
        const mimeType = meta.match(/data:(.*);base64/)?.[1] || "image/jpeg";
        setSelectedImage({ base64, mimeType, previewUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleDocumentPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) {
      setErrorMsg("Format SVG tidak didukung demi keamanan. Gunakan PDF, TXT, JPG, atau PNG.");
      e.target.value = "";
      return;
    }
    if (file.size > 3_500_000) {
      setErrorMsg("Ukuran dokumen medis maksimal 3,5 MB.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        const [meta, base64] = reader.result.split(",");
        const mimeType =
          meta.match(/data:(.*);base64/)?.[1] ||
          (file.name.endsWith(".txt") ? "text/plain" : "application/pdf");
        setSelectedDocument({ base64, mimeType, name: file.name });
        setActiveMode("document_reader");
        notify(`Dokumen "${file.name}" siap dibaca oleh AI Medical Document Reader.`, "info");
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const toggleVoiceInput = async () => {
    if (isListening) {
      setIsListening(false);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    setErrorMsg("");
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = "id-ID";
        rec.interimResults = false;
        setIsListening(true);
        rec.onresult = (event) => {
          const transcript = event.results[0]?.[0]?.transcript || "";
          if (transcript) {
            setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
          }
        };
        rec.onerror = () => {
          setIsListening(false);
          notify("Gagal mengenali suara. Pastikan izin mikrofon aktif.", "error");
        };
        rec.onend = () => setIsListening(false);
        rec.start();
        return;
      } catch {
        // Fallback to MediaRecorder
      }
    }

    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        const chunks: Blob[] = [];
        recorder.ondataavailable = (ev) => chunks.push(ev.data);
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: "audio/webm" });
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string") {
              const base64 = reader.result.split(",")[1];
              setRecordedAudio({ base64, mimeType: "audio/webm" });
              notify("Rekaman suara siap dikirim ke AI Voice Assistant.", "success");
            }
          };
          reader.readAsDataURL(blob);
        };
        mediaRecorderRef.current = recorder;
        recorder.start();
        setIsListening(true);
      } catch {
        notify("Mikrofon tidak tersedia atau izin ditolak.", "error");
      }
    } else {
      notify("Browser tidak mendukung input suara.", "error");
    }
  };

  const handleSummarizeMyHealthReport = () => {
    const metrics = data?.healthMetrics ?? [];
    const latest = metrics[metrics.length - 1];
    const records = data?.medicalRecords ?? [];
    const allergies = data?.user.allergies?.join(", ") || "Tidak tercatat";
    const summaryInput = [
      `Tolong buatkan ringkasan laporan kesehatan edukatif saya berdasarkan data tercatat berikut:`,
      latest
        ? `Metrik Vital Terakhir: Tekanan Darah ${latest.systolic ?? "-"}/${latest.diastolic ?? "-"} mmHg, Detak Jantung ${latest.heartRate ?? "-"} bpm, Gula Darah ${latest.bloodSugarMgDl ?? "-"} mg/dL, SpO2 ${latest.spo2Percent ?? "-"}%, Berat ${latest.weightKg ?? "-"} kg (BMI ${latest.bmi ?? "-"}), Tidur ${latest.sleepHours ?? "-"} jam.`
        : "Belum ada metrik vital tercatat.",
      `Riwayat Alergi: ${allergies}.`,
      records.length > 0
        ? `Catatan Rekam Medis Terakhir: ${records
            .slice(0, 3)
            .map((r) => `${r.title} (${r.diagnosis})`)
            .join("; ")}.`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
    setActiveMode("report_summarizer");
    handleSend(summaryInput, "report_summarizer");
  };

  const handleSend = async (customText?: string, overrideMode?: AiHealthMode) => {
    const text = (customText ?? input).trim();
    if (!text && !selectedImage && !recordedAudio && !selectedDocument) return;

    const chosenMode = overrideMode ?? activeMode;
    setErrorMsg("");
    setLastAttemptMessage(text);
    setSending(true);
    try {
      const res = await api.askAiAssistant({
        mode: chosenMode,
        message: text,
        imageBase64: selectedImage?.base64,
        imageMimeType: selectedImage?.mimeType,
        audioBase64: recordedAudio?.base64,
        audioMimeType: recordedAudio?.mimeType,
        documentBase64: selectedDocument?.base64,
        documentMimeType: selectedDocument?.mimeType,
        documentName: selectedDocument?.name,
      });
      if (!customText) setInput("");
      setLastAttemptMessage("");
      setSelectedImage(null);
      setRecordedAudio(null);
      setSelectedDocument(null);
      await refreshData();
      if (voiceReadoutEnabled || chosenMode === "voice_assistant") {
        speakIndonesian(res.aiResult.analysis?.summary || res.aiResult.reply);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal menghubungi Gemini API untuk Smart AI Health Assistant."
      );
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    try {
      await api.clearAiHistory();
      await refreshData();
      notify("Riwayat percakapan AI dibersihkan.", "info");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal membersihkan riwayat.", "error");
    }
  };

  const hasLatestEmergency = history.some((m, idx) => idx === history.length - 1 && m.isEmergency);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#173B4D]">
            Smart AI Health System
          </h1>
          <p className="text-xs sm:text-sm text-[#81909D]">
            Asisten kesehatan pintar 24 jam: cek gejala, risiko, edukasi, info obat, ringkas laporan & baca dokumen lab
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !voiceReadoutEnabled;
              setVoiceReadoutEnabled(next);
              if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
                window.speechSynthesis.cancel();
              }
            }}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 min-h-[40px] ${
              voiceReadoutEnabled
                ? "bg-[#E8F5F7] border-[#087E8B] text-[#087E8B]"
                : "bg-white border-slate-200 text-[#173B4D]"
            }`}
          >
            {voiceReadoutEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{voiceReadoutEnabled ? "Suara AI Aktif" : "Bacakan Suara"}</span>
          </button>

          <button
            type="button"
            disabled={sending}
            onClick={handleSummarizeMyHealthReport}
            className="px-3.5 py-2 rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white text-xs font-semibold flex items-center gap-1.5 min-h-[40px] disabled:opacity-50"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Ringkas Laporan Saya</span>
          </button>

          {history.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#173B4D] flex items-center gap-1.5 min-h-[40px]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Riwayat</span>
            </button>
          )}
        </div>
      </div>

      {/* 9-Mode Smart AI Switcher */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {AI_MODES.map((m) => {
            const Icon = m.icon;
            const active = activeMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setActiveMode(m.id)}
                className={`px-3.5 py-2 rounded-2xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 min-h-[40px] transition-colors ${
                  active
                    ? "bg-[#087E8B] text-white shadow-sm"
                    : "bg-[#F5F8FC] text-[#173B4D] hover:bg-[#E8F5F7]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-[#81909D] mt-2 px-1">
          <strong className="text-[#173B4D]">{currentMode.label}:</strong> {currentMode.shortDesc}
        </p>
      </div>

      {/* Mandatory Medical Safety Disclaimer */}
      <div className="bg-[#E8F5F7] border border-[#087E8B]/20 rounded-2xl p-4 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-[#087E8B] shrink-0 mt-0.5" />
        <div className="text-xs text-[#173B4D] leading-relaxed">
          <strong className="font-semibold">Batasan Keselamatan Medis AI:</strong> Sistem AI ini hanya memberikan edukasi kesehatan terstruktur, <strong>bukan</strong> diagnosis pasti penyakit, <strong>tidak</strong> menerbitkan resep obat keras, dan tidak menggantikan keputusan dokter berizin. Dalam kondisi gawat darurat, hubungi <strong>119</strong> atau menuju <strong>IGD terdekat</strong>.
        </div>
      </div>

      {dataError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between gap-3 text-xs text-red-700"
        >
          <span>{dataError}</span>
          <button
            type="button"
            onClick={() => refreshData()}
            className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-semibold shrink-0"
          >
            Muat Ulang
          </button>
        </div>
      )}

      {isLoadingData && !data && (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center text-sm text-[#81909D]">
          <div className="w-7 h-7 border-2 border-[#087E8B] border-t-transparent rounded-full animate-spin mx-auto mb-2.5" />
          Memuat riwayat Smart AI Health System...
        </div>
      )}

      {hasLatestEmergency && (
        <div
          role="alert"
          className="bg-red-50 border border-red-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-red-800">
                Terdeteksi Tanda Bahaya Medis — Segera Cari Pertolongan Darurat!
              </p>
              <p className="text-xs text-red-700 mt-0.5">
                Jangan menunda penanganan darurat demi melanjutkan percakapan AI.
              </p>
            </div>
          </div>
          <a
            href="tel:119"
            className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center gap-2 min-h-[44px] shrink-0"
          >
            <PhoneCall className="w-4 h-4" />
            <span>Hubungi Darurat 119</span>
          </a>
        </div>
      )}

      {/* Conversation & Structured Analysis Container */}
      <div className="bg-white rounded-3xl border border-slate-200/80 flex flex-col min-h-[480px] max-h-[68vh]">
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {history.length === 0 ? (
            <div className="py-5 space-y-5">
              <div className="flex items-start gap-3 max-w-xl">
                <div className="w-10 h-10 rounded-2xl bg-[#087E8B] text-white flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="bg-[#F5F8FC] rounded-2xl p-4 text-sm text-[#173B4D] leading-relaxed">
                  Halo <strong>{data?.user.fullName}</strong>, pilih salah satu mode Smart AI di atas lalu masukkan keluhan, pertanyaan obat, atau unggah foto/PDF hasil laboratorium untuk menerima analisis edukatif terstruktur.
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#81909D] mb-2.5">
                  Contoh Prompt Mode: {currentMode.label}
                </p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {currentMode.prompts.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSend(q)}
                      className="p-3 rounded-2xl border border-slate-200 hover:border-[#087E8B] hover:bg-[#E8F5F7]/40 text-left text-xs text-[#173B4D] transition-colors min-h-[48px]"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            history.map((msg) => {
              const analysis = msg.analysis;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[94%] sm:max-w-[84%] rounded-2xl p-4 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-[#087E8B] text-white whitespace-pre-line"
                        : msg.isEmergency
                          ? "bg-red-50/70 border border-red-200 text-[#173B4D]"
                          : "bg-[#F5F8FC] text-[#173B4D]"
                    }`}
                  >
                    {msg.imagePreview && (
                      <img
                        src={msg.imagePreview}
                        alt="Foto keluhan yang diunggah"
                        className="rounded-xl max-h-48 object-cover mb-2.5"
                      />
                    )}
                    {msg.attachmentName && (
                      <div className="flex items-center gap-1.5 text-xs font-semibold underline mb-1.5">
                        <FileText className="w-3.5 h-3.5" />
                        <span>Dokumen Medis: {msg.attachmentName}</span>
                      </div>
                    )}

                    {analysis ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-[#087E8B]">
                            Analisis Terstruktur ·{" "}
                            {AI_MODES.find((m) => m.id === analysis.mode)?.label ?? "Smart AI"}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${
                              URGENCY_STYLES[analysis.urgencyLevel] ?? URGENCY_STYLES.Rendah
                            }`}
                          >
                            Urgensi: {analysis.urgencyLevel}
                          </span>
                        </div>

                        <div className="bg-white rounded-xl p-3 border border-slate-200/70 space-y-2 text-xs">
                          <div>
                            <p className="font-bold text-[#81909D]">Keluhan / Topik Dimasukkan</p>
                            <p className="text-[#173B4D] mt-0.5">{analysis.complaintsEntered}</p>
                          </div>
                          <div>
                            <p className="font-bold text-[#81909D]">Ringkasan Informasi</p>
                            <p className="text-[#173B4D] mt-0.5 leading-relaxed">{analysis.summary}</p>
                          </div>
                        </div>

                        {analysis.possibleCauses.length > 0 && (
                          <div className="bg-white rounded-xl p-3 border border-slate-200/70 text-xs">
                            <p className="font-bold text-[#173B4D] mb-1">
                              Kemungkinan Penyebab Secara Edukatif (Bukan Diagnosis Pasti)
                            </p>
                            <ul className="list-disc pl-4 space-y-1 text-[#173B4D]">
                              {analysis.possibleCauses.map((c, idx) => (
                                <li key={idx}>{c}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="bg-white rounded-xl p-3 border border-slate-200/70 text-xs space-y-1.5">
                          <p className="font-bold text-[#173B4D]">
                            Evaluasi Tanda Bahaya: {analysis.urgencyLevel}
                          </p>
                          <p className="text-[#81909D]">{analysis.urgencyReason}</p>
                        </div>

                        {analysis.nextSteps.length > 0 && (
                          <div className="bg-white rounded-xl p-3 border border-slate-200/70 text-xs">
                            <p className="font-bold text-[#173B4D] mb-1">Saran Tindakan Berikutnya</p>
                            <ul className="list-disc pl-4 space-y-1 text-[#173B4D]">
                              {analysis.nextSteps.map((s, idx) => (
                                <li key={idx}>{s}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                          <p className="font-bold">Peringatan Konsultasi Tenaga Medis</p>
                          <p className="mt-0.5">{analysis.warningNote}</p>
                        </div>

                        <p className="text-[11px] text-[#81909D] italic">{analysis.disclaimer}</p>
                      </div>
                    ) : (
                      <p className="whitespace-pre-line">{msg.text}</p>
                    )}

                    {msg.role === "assistant" && msg.recommendedSpecialty && (
                      <div className="mt-3 pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-[#81909D]">
                          Rekomendasi Spesialis:{" "}
                          <strong className="text-[#173B4D]">{msg.recommendedSpecialty}</strong>
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => speakIndonesian(analysis?.summary || msg.text)}
                            className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-[#173B4D] text-xs font-semibold flex items-center gap-1"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Dengar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConsultationSpecialtyFilter(msg.recommendedSpecialty!);
                              setRoute("konsultasi");
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#087E8B] text-white text-xs font-semibold flex items-center gap-1.5 min-h-[36px]"
                          >
                            <Stethoscope className="w-3.5 h-3.5" />
                            <span>Konsultasi {msg.recommendedSpecialty}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] text-[#81909D] mt-1 px-1">
                    {formatDateTimeId(msg.createdAt)}
                  </span>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-[#087E8B] font-medium">
              <Sparkles className="w-4 h-4 animate-spin" />
              <span>Smart AI Health Assistant sedang menganalisis ({currentMode.label})...</span>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="mx-4 mb-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex flex-wrap items-center justify-between gap-2">
            <span>{errorMsg}</span>
            {lastAttemptMessage && (
              <button
                type="button"
                disabled={sending}
                onClick={() => handleSend(lastAttemptMessage)}
                className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 shrink-0"
              >
                Coba Lagi
              </button>
            )}
          </div>
        )}

        {/* Composer */}
        <div className="p-3 sm:p-4 border-t border-slate-100 space-y-2.5">
          {(selectedImage || recordedAudio || selectedDocument) && (
            <div className="flex flex-wrap items-center gap-3 px-2">
              {selectedImage && (
                <div className="relative">
                  <img
                    src={selectedImage.previewUrl}
                    alt="Pratinjau foto"
                    className="w-14 h-14 rounded-xl object-cover border border-slate-200"
                  />
                  <button
                    type="button"
                    aria-label="Hapus foto"
                    onClick={() => setSelectedImage(null)}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#173B4D] text-white flex items-center justify-center"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
              {selectedDocument && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#E8F5F7] text-xs text-[#087E8B] font-medium">
                  <FileText className="w-3.5 h-3.5" />
                  <span>{selectedDocument.name}</span>
                  <button type="button" onClick={() => setSelectedDocument(null)}>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {recordedAudio && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#E8F5F7] text-xs text-[#087E8B] font-medium">
                  <Mic className="w-3.5 h-3.5" />
                  <span>Rekaman suara siap</span>
                  <button type="button" onClick={() => setRecordedAudio(null)}>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <label
              title="Unggah foto gejala atau kemasan obat"
              className="cursor-pointer min-w-[42px] min-h-[42px] rounded-xl bg-[#F5F8FC] hover:bg-[#E8F5F7] text-[#173B4D] flex items-center justify-center shrink-0"
            >
              <Camera className="w-4 h-4" />
              <input type="file" accept="image/*" onChange={handleImagePick} className="hidden" />
            </label>

            <label
              title="Unggah dokumen medis / hasil lab (PDF/TXT/Gambar)"
              className="cursor-pointer min-w-[42px] min-h-[42px] rounded-xl bg-[#F5F8FC] hover:bg-[#E8F5F7] text-[#173B4D] flex items-center justify-center shrink-0"
            >
              <FileText className="w-4 h-4" />
              <input
                type="file"
                accept=".pdf,.txt,image/*"
                onChange={handleDocumentPick}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={toggleVoiceInput}
              title={isListening ? "Hentikan suara" : "Input suara"}
              className={`min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                isListening
                  ? "bg-red-600 text-white"
                  : "bg-[#F5F8FC] hover:bg-[#E8F5F7] text-[#173B4D]"
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={currentMode.placeholder}
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#087E8B]"
            />

            <button
              type="submit"
              disabled={
                sending ||
                (!input.trim() && !selectedImage && !recordedAudio && !selectedDocument)
              }
              className="min-w-[48px] min-h-[42px] px-4 rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white font-semibold text-sm flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Analisis</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
