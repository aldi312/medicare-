import { GoogleGenAI } from "@google/genai";
import type { AiHealthMode, AiStructuredAnalysis } from "../src/shared/types.ts";

export interface AiHealthInput {
  mode?: AiHealthMode;
  message: string;
  history: Array<{ role: "user" | "assistant"; text: string }>;
  imageBase64?: string;
  imageMimeType?: string;
  audioBase64?: string;
  audioMimeType?: string;
  documentBase64?: string;
  documentMimeType?: string;
  documentName?: string;
}

export interface AiHealthResponse {
  reply: string;
  isEmergency: boolean;
  emergencyReason: string;
  recommendedSpecialty: string;
  suggestedNextAction: "emergency_igd" | "consult_doctor" | "self_care_monitor";
  analysis: AiStructuredAnalysis;
  disclaimer: string;
}

const MODE_LABELS: Record<AiHealthMode, string> = {
  symptom_checker: "AI Symptom Checker (Pemeriksa Gejala Awal)",
  risk_assessment: "AI Health Risk Assessment (Penilaian Risiko Kesehatan)",
  medical_education: "AI Medical Education (Edukasi Penyakit & Medis)",
  health_recommendation: "AI Health Recommendation (Rekomendasi Gaya Hidup Sehat)",
  medication_info: "AI Medication Information (Informasi Umum Obat & Keamanan)",
  report_summarizer: "AI Health Report Summarizer (Ringkasan Laporan Kesehatan)",
  document_reader: "AI Medical Document Reader (Pembaca Hasil Lab / Dokumen Medis)",
  voice_assistant: "AI Voice Health Assistant (Konsultasi Suara)",
  chat: "Smart Health Chat Assistant",
};

const SYSTEM_INSTRUCTION = `Anda adalah Smart AI Health Assistant MediCare+ yang ramah, empatik, objektif, dan berpedoman pada keselamatan pasien dalam Bahasa Indonesia.

ATURAN KESELAMATAN MEDIS WAJIB:
1. Anda BUKAN dokter dan DILARANG KERAS memberikan diagnosis pasti, memvonis penyakit hanya dari gejala, atau mengklaim hasil AI menggantikan keputusan dokter.
2. DILARANG meresepkan obat keras atau menentukan dosis terapi individual. Untuk pertanyaan obat ("medication_info"), jelaskan hanya informasi edukatif umum (mekanisme umum, golongan, potensi efek samping umum, dan pentingnya mengikuti resep dokter/apoteker).
3. DETEKSI TANDA BAHAYA (RED FLAGS): Jika keluhan mengarah pada kondisi gawat darurat seperti nyeri dada berat/menjalar ke lengan atau rahang, sesak napas berat, penurunan kesadaran/pingsan, tanda stroke (wajah mencong, bicara pelo, lemah separuh tubuh mendadak), kejang, reaksi alergi berat (bengkak wajah/tenggorokan), atau perdarahan hebat:
   - Setel isEmergency = true
   - Setel urgencyLevel = "Darurat"
   - Setel suggestedNextAction = "emergency_igd"
   - Instruksikan segera menghubungi 119 atau menuju IGD terdekat tanpa menunda.
4. Untuk pembacaan dokumen/hasil lab/laporan kesehatan ("document_reader" / "report_summarizer"): rangkum parameter yang tertera secara jelas, tandai nilai yang perlu dikonfirmasi ke dokter, dan tekankan bahwa interpretasi klinis final tetap dilakukan dokter.
5. Gunakan Bahasa Indonesia yang jernih, empatik, terstruktur, dan mudah dipahami pasien awam.
6. Pilih SATU spesialisasi yang paling relevan dari daftar resmi berikut:
   "Dokter Umum", "Spesialis Anak", "Spesialis Penyakit Dalam", "Spesialis Jantung", "Spesialis Kulit dan Kelamin", "Spesialis Kandungan", "Spesialis Saraf", "Dokter Gigi", "Spesialis Mata", "Spesialis THT", "Psikolog Klinis".`;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    reply: {
      type: "string",
      description:
        "Ringkasan percakapan hangat dalam Bahasa Indonesia yang langsung menjawab pertanyaan pengguna secara edukatif.",
    },
    complaintsEntered: {
      type: "string",
      description:
        "Ringkasan singkat keluhan, topik, atau dokumen yang dimasukkan pengguna.",
    },
    summary: {
      type: "string",
      description:
        "Ringkasan informasi edukatif dan poin penting terkait keluhan atau dokumen medis.",
    },
    possibleCauses: {
      type: "array",
      items: { type: "string" },
      description:
        "Daftar 2-4 kemungkinan penyebab atau faktor edukatif secara umum (bukan diagnosis pasti).",
    },
    urgencyLevel: {
      type: "string",
      enum: ["Rendah", "Sedang", "Tinggi", "Darurat"],
      description: "Tingkat urgensi berdasarkan evaluasi tanda bahaya.",
    },
    urgencyReason: {
      type: "string",
      description:
        "Alasan singkat tingkat urgensi dan tanda bahaya yang perlu dipantau.",
    },
    nextSteps: {
      type: "array",
      items: { type: "string" },
      description:
        "3-5 saran langkah penanganan umum dan tindak lanjut yang aman dilakukan pasien.",
    },
    isEmergency: {
      type: "boolean",
      description:
        "True jika terdeteksi tanda bahaya gawat darurat yang memerlukan IGD / 119 segera.",
    },
    emergencyReason: {
      type: "string",
      description:
        "Alasan tanda bahaya bila isEmergency bernilai true, atau string kosong bila false.",
    },
    recommendedSpecialty: {
      type: "string",
      description:
        "Satu nama spesialisasi dokter paling relevan dari daftar 11 spesialisasi MediCare+.",
    },
    suggestedNextAction: {
      type: "string",
      enum: ["emergency_igd", "consult_doctor", "self_care_monitor"],
      description: "Tindakan lanjutan utama yang disarankan.",
    },
    warningNote: {
      type: "string",
      description:
        "Peringatan tegas agar berkonsultasi langsung dengan tenaga medis berizin bila keluhan berlanjut atau memburuk.",
    },
  },
  required: [
    "reply",
    "complaintsEntered",
    "summary",
    "possibleCauses",
    "urgencyLevel",
    "urgencyReason",
    "nextSteps",
    "isEmergency",
    "emergencyReason",
    "recommendedSpecialty",
    "suggestedNextAction",
    "warningNote",
  ],
};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY belum dikonfigurasi pada server. Silakan atur GEMINI_API_KEY di panel Secrets agar Smart AI Health Assistant dapat terhubung ke Gemini API."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { timeout: 25000, headers: { "User-Agent": "aistudio-build" } },
  });
}

export async function askMedicalAi(payload: AiHealthInput): Promise<AiHealthResponse> {
  const ai = getGeminiClient();
  const mode: AiHealthMode = payload.mode || "chat";
  const modeLabel = MODE_LABELS[mode] || MODE_LABELS.chat;

  const historyContext = payload.history
    .slice(-8)
    .map((h) => `${h.role === "user" ? "Pasien" : "Asisten AI"}: ${h.text}`)
    .join("\n");

  let extraDocText = "";
  const contentBlocks: Array<
    | { type: "text"; text: string }
    | { type: "image"; mime_type: string; data: string }
    | { type: "audio"; mime_type: string; data: string }
    | { type: "document"; mime_type: string; data: string }
  > = [];

  if (payload.imageBase64 && payload.imageMimeType) {
    contentBlocks.push({
      type: "image",
      mime_type: payload.imageMimeType,
      data: payload.imageBase64,
    });
  }

  if (payload.audioBase64 && payload.audioMimeType) {
    contentBlocks.push({
      type: "audio",
      mime_type: payload.audioMimeType,
      data: payload.audioBase64,
    });
  }

  if (payload.documentBase64 && payload.documentMimeType) {
    if (payload.documentMimeType === "application/pdf") {
      contentBlocks.push({
        type: "document",
        mime_type: "application/pdf",
        data: payload.documentBase64,
      });
    } else if (payload.documentMimeType.startsWith("image/")) {
      contentBlocks.push({
        type: "image",
        mime_type: payload.documentMimeType,
        data: payload.documentBase64,
      });
    } else if (payload.documentMimeType === "text/plain") {
      try {
        const decoded = Buffer.from(payload.documentBase64, "base64").toString("utf8").slice(0, 6000);
        extraDocText = `\n\nIsi Dokumen (${payload.documentName || "laporan.txt"}):\n${decoded}`;
      } catch {
        // Ignore malformed base64 text
      }
    }
  }

  const promptText = [
    `Mode Analisis: ${modeLabel}`,
    historyContext ? `Riwayat percakapan sebelumnya:\n${historyContext}` : "",
    `Input/Keluhan Pengguna:\n${payload.message}${extraDocText}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  contentBlocks.push({
    type: "text",
    text: promptText,
  });

  let interaction;
  try {
    interaction = await ai.interactions.create({
      model: "gemini-3.5-flash-lite",
      input: contentBlocks.length === 1 ? promptText : contentBlocks,
      system_instruction: SYSTEM_INSTRUCTION,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: RESPONSE_SCHEMA,
      },
      store: false,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/403|PERMISSION_DENIED|API_KEY_INVALID|400/i.test(msg)) {
      throw new Error(
        "GEMINI_API_KEY tidak valid atau belum memiliki izin. Silakan periksa API key di panel Settings > Secrets."
      );
    }
    if (/503|UNAVAILABLE|high demand/i.test(msg)) {
      throw new Error(
        "Layanan Gemini AI sedang mengalami lonjakan permintaan sementara (503). Silakan tekan Coba Lagi beberapa saat lagi."
      );
    }
    if (/429|RESOURCE_EXHAUSTED|Rate limit/i.test(msg)) {
      throw new Error(
        "Kuota Gemini API tercapai sementara (429). Silakan coba beberapa saat lagi atau periksa kuota di Settings > Secrets."
      );
    }
    throw new Error(`Gagal menghubungi Gemini AI: ${msg}`);
  }

  const rawText = interaction?.output_text?.trim();
  if (!rawText) {
    throw new Error("Gemini API tidak mengembalikan respons teks.");
  }

  interface RawParsed {
    reply: string;
    complaintsEntered: string;
    summary: string;
    possibleCauses: string[];
    urgencyLevel: "Rendah" | "Sedang" | "Tinggi" | "Darurat";
    urgencyReason: string;
    nextSteps: string[];
    isEmergency: boolean;
    emergencyReason: string;
    recommendedSpecialty: string;
    suggestedNextAction: "emergency_igd" | "consult_doctor" | "self_care_monitor";
    warningNote: string;
  }

  const parsed = JSON.parse(rawText) as RawParsed;
  const disclaimer =
    "Disclaimer Medis: Informasi ini dihasilkan oleh Smart AI Health Assistant untuk edukasi kesehatan umum, BUKAN diagnosis pasti, BUKAN resep obat, dan tidak menggantikan keputusan maupun pemeriksaan tenaga medis berizin.";

  const analysis: AiStructuredAnalysis = {
    mode,
    complaintsEntered: parsed.complaintsEntered || payload.message,
    summary: parsed.summary || parsed.reply,
    possibleCauses: Array.isArray(parsed.possibleCauses) ? parsed.possibleCauses : [],
    urgencyLevel: parsed.isEmergency ? "Darurat" : parsed.urgencyLevel || "Rendah",
    urgencyReason: parsed.urgencyReason || parsed.emergencyReason || "Pantau perkembangan gejala secara berkala.",
    nextSteps: Array.isArray(parsed.nextSteps) ? parsed.nextSteps : [],
    recommendedSpecialty: parsed.recommendedSpecialty || "Dokter Umum",
    warningNote:
      parsed.warningNote ||
      "Segera konsultasikan dengan dokter berizin bila gejala menetap, memberat, atau disertai tanda bahaya.",
    disclaimer,
  };

  return {
    reply: parsed.reply,
    isEmergency: Boolean(parsed.isEmergency),
    emergencyReason: parsed.emergencyReason || "",
    recommendedSpecialty: parsed.recommendedSpecialty || "Dokter Umum",
    suggestedNextAction: parsed.suggestedNextAction || "consult_doctor",
    analysis,
    disclaimer,
  };
}
