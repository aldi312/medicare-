import crypto from "crypto";
import fs from "fs";
import path from "path";
import type {
  ActivityLog,
  AiChatMessage,
  Appointment,
  Article,
  ChatMessage,
  Consultation,
  Doctor,
  DoctorStatus,
  Facility,
  FacilityBooking,
  FamilyMember,
  HealthGoals,
  HealthMetric,
  LabRequest,
  MedicalRecord,
  Medicine,
  NotificationItem,
  Order,
  Payment,
  Prescription,
  ReferralLetter,
  Review,
  RolePermission,
  Specialty,
  User,
  UserRole,
  UserSessionInfo,
} from "../src/shared/types.ts";

export interface StoredUser extends User {
  passwordHash: string;
}

export interface DatabaseState {
  users: StoredUser[];
  familyMembers: FamilyMember[];
  specialties: Specialty[];
  doctors: Doctor[];
  appointments: Appointment[];
  consultations: Consultation[];
  chatMessages: ChatMessage[];
  medicalRecords: MedicalRecord[];
  prescriptions: Prescription[];
  referralLetters: ReferralLetter[];
  labRequests: LabRequest[];
  medicines: Medicine[];
  orders: Order[];
  healthMetrics: HealthMetric[];
  healthGoalsByUser: Record<string, HealthGoals>;
  facilities: Facility[];
  facilityBookings: FacilityBooking[];
  notifications: NotificationItem[];
  articles: Article[];
  bookmarkedArticlesByUser: Record<string, string[]>;
  reviews: Review[];
  payments: Payment[];
  activityLogs: ActivityLog[];
  aiHistoryByUser: Record<string, AiChatMessage[]>;
  sessions: UserSessionInfo[];
  staffClaimHash?: string;
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "medicare-db.json");
const ENC_KEY_FILE = path.join(DATA_DIR, ".enc-key");

function getDataEncryptionKey(): Buffer {
  const envKey = process.env.DATA_ENCRYPTION_KEY?.trim();
  if (envKey) {
    return crypto.createHash("sha256").update(envKey).digest();
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(ENC_KEY_FILE)) {
      const hex = fs.readFileSync(ENC_KEY_FILE, "utf8").trim();
      if (/^[0-9a-f]{64}$/i.test(hex)) {
        return Buffer.from(hex, "hex");
      }
    }
    const generated = crypto.randomBytes(32);
    fs.writeFileSync(ENC_KEY_FILE, generated.toString("hex"), {
      encoding: "utf8",
      mode: 0o600,
    });
    return generated;
  } catch {
    return crypto.randomBytes(32);
  }
}

const DATA_KEY = getDataEncryptionKey();

export function encryptSensitiveText(plain: string): string {
  if (!plain || plain.startsWith("enc:v1:")) return plain;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", DATA_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptSensitiveText(stored: string): string {
  if (!stored || !stored.startsWith("enc:v1:")) return stored;
  try {
    const parts = stored.split(":");
    if (parts.length !== 5) return stored;
    const iv = Buffer.from(parts[2], "hex");
    const tag = Buffer.from(parts[3], "hex");
    const ciphertext = Buffer.from(parts[4], "hex");
    const decipher = crypto.createDecipheriv("aes-256-gcm", DATA_KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    return "[Catatan terenkripsi tidak dapat didekripsi]";
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function sanitizeUser(u: StoredUser): User {
  const { passwordHash: _ignored, ...safe } = u;
  return safe;
}

export const ROLE_PERMISSIONS: RolePermission[] = [
  {
    role: "admin",
    label: "Administrator Sistem",
    permissions: [
      "Dashboard Statistik",
      "Manajemen Pengguna & RBAC",
      "Manajemen Dokter & Jadwal",
      "Manajemen Spesialisasi",
      "Manajemen Konsultasi",
      "Manajemen Fasilitas Kesehatan",
      "Manajemen Apotek & Transaksi",
      "Manajemen Artikel & Notifikasi",
      "Laporan Aktivitas Sistem",
    ],
  },
  {
    role: "doctor",
    label: "Dokter Telemedicine",
    permissions: [
      "Ubah Status Online/Offline",
      "Terima & Layani Konsultasi Chat/Video/Audio",
      "Input Rekam Medis & Diagnosis",
      "Terbitkan Resep Digital Resmi",
      "Kelola Jadwal Praktik Pribadi",
    ],
  },
  {
    role: "pharmacist",
    label: "Apoteker Berizin",
    permissions: [
      "Verifikasi Resep Dokter & Unggahan Resep",
      "Setujui / Tolak Pesanan Obat Keras",
      "Kelola Stok & Katalog Obat",
      "Perbarui Status Pengiriman Apotek",
    ],
  },
  {
    role: "patient",
    label: "Pasien",
    permissions: [
      "Konsultasi Dokter & AI Health Assistant",
      "Booking Rumah Sakit & Antrean Digital",
      "Belanja Apotek Online & Unggah Resep",
      "Akses Rekam Medis & Unduh PDF",
      "Health Tracker & Data Keluarga",
    ],
  },
];

function createSeedDatabase(): DatabaseState {
  const now = new Date();
  const isoDaysAgo = (days: number) =>
    new Date(now.getTime() - days * 86400_000).toISOString();
  const dateOnlyOffset = (days: number) =>
    new Date(now.getTime() + days * 86400_000).toISOString().slice(0, 10);

  const patientId = "usr-patient-1";
  const doctorUserId = "usr-doctor-1";
  const pharmacistUserId = "usr-pharmacist-1";
  const adminUserId = "usr-admin-1";

  const specialties: Specialty[] = [
    { id: "sp-umum", name: "Dokter Umum", slug: "dokter-umum", description: "Pemeriksaan keluhan umum, demam, batuk, dan rujukan awal.", iconName: "Stethoscope", doctorCount: 2 },
    { id: "sp-anak", name: "Spesialis Anak", slug: "spesialis-anak", description: "Tumbuh kembang, imunisasi, dan kesehatan bayi hingga remaja.", iconName: "Baby", doctorCount: 1 },
    { id: "sp-dalam", name: "Spesialis Penyakit Dalam", slug: "spesialis-penyakit-dalam", description: "Penanganan metabolik, diabetes, hipertensi, dan organ dalam.", iconName: "Activity", doctorCount: 1 },
    { id: "sp-jantung", name: "Spesialis Jantung", slug: "spesialis-jantung", description: "Evaluasi kardiovaskular, EKG, hipertensi, dan nyeri dada.", iconName: "HeartPulse", doctorCount: 1 },
    { id: "sp-kulit", name: "Spesialis Kulit dan Kelamin", slug: "spesialis-kulit-dan-kelamin", description: "Dermatologi medis, alergi kulit, jerawat, dan infeksi kulit.", iconName: "Sparkles", doctorCount: 1 },
    { id: "sp-kandungan", name: "Spesialis Kandungan", slug: "spesialis-kandungan", description: "Kesehatan reproduksi wanita, kehamilan, dan konsultasi laktasi.", iconName: "HeartHandshake", doctorCount: 1 },
    { id: "sp-saraf", name: "Spesialis Saraf", slug: "spesialis-saraf", description: "Migrain, neuropati, gangguan tidur, dan pemulihan saraf.", iconName: "Brain", doctorCount: 1 },
    { id: "sp-gigi", name: "Dokter Gigi", slug: "dokter-gigi", description: "Perawatan gigi, gusi, ortodonti, dan keluhan nyeri mulut.", iconName: "Smile", doctorCount: 1 },
    { id: "sp-mata", name: "Spesialis Mata", slug: "spesialis-mata", description: "Pemeriksaan refraksi, mata kering, infeksi, dan glaukoma.", iconName: "Eye", doctorCount: 1 },
    { id: "sp-tht", name: "Spesialis THT", slug: "spesialis-tht", description: "Gangguan telinga, sinusitis, tenggorokan, dan alergi THT.", iconName: "Ear", doctorCount: 1 },
    { id: "sp-psikolog", name: "Psikolog Klinis", slug: "psikolog-klinis", description: "Konseling stres, kecemasan, burnout, dan kesehatan mental.", iconName: "MessageCircleHeart", doctorCount: 1 },
  ];

  const doctors: Doctor[] = [
    {
      id: "doc-1",
      userId: doctorUserId,
      fullName: "dr. Hendra Wijaya, Sp.JP",
      title: "Dokter Spesialis Jantung & Pembuluh Darah",
      specialtyId: "sp-jantung",
      specialtyName: "Spesialis Jantung",
      experienceYears: 12,
      strNumber: "31.1.1.402.3.21.148920",
      sipNumber: "445/SIP-DINKES/JKT/2025",
      hospitalName: "RS MediCare Sentra Jakarta",
      city: "Jakarta Selatan",
      fee: 150000,
      rating: 4.9,
      reviewCount: 342,
      isOnline: true,
      status: "Available",
      bio: "Berpengalaman menangani hipertensi resisten, aritmia, pencegahan penyakit jantung koroner, dan rehabilitasi kardiovaskular.",
      education: "Fakultas Kedokteran Universitas Indonesia",
      languages: ["Indonesia", "English"],
      photoUrl: "/src/assets/images/doctor_cardiology_1797340036927.jpg",
      schedules: [
        { day: "Senin - Jumat", times: ["09:00", "11:00", "14:00", "19:00"] },
        { day: "Sabtu", times: ["09:00", "11:30"] },
      ],
    },
    {
      id: "doc-2",
      fullName: "dr. Sari Dewi Kusuma, Sp.A",
      title: "Dokter Spesialis Anak",
      specialtyId: "sp-anak",
      specialtyName: "Spesialis Anak",
      experienceYears: 9,
      strNumber: "31.2.1.201.2.20.112834",
      sipNumber: "445/SIP-DINKES/BDG/2025",
      hospitalName: "RS Ibu & Anak Harapan Bunda",
      city: "Bandung",
      fee: 120000,
      rating: 4.9,
      reviewCount: 418,
      isOnline: true,
      bio: "Fokus pada nutrisi anak, jadwal imunisasi, alergi anak, serta penanganan demam dan infeksi saluran napas anak.",
      education: "Universitas Padjadjaran",
      languages: ["Indonesia", "English"],
      photoUrl: "/src/assets/images/doctor_pediatrics_1797340037186.jpg",
      schedules: [
        { day: "Senin - Sabtu", times: ["08:30", "10:30", "15:00", "18:30"] },
      ],
    },
    {
      id: "doc-3",
      fullName: "dr. Maya Wulandari, Sp.KK",
      title: "Dokter Spesialis Kulit dan Kelamin",
      specialtyId: "sp-kulit",
      specialtyName: "Spesialis Kulit dan Kelamin",
      experienceYears: 8,
      strNumber: "31.2.1.304.2.22.189022",
      sipNumber: "445/SIP-DINKES/JKT/2026",
      hospitalName: "Klinik Utama DermaCare",
      city: "Jakarta Pusat",
      fee: 135000,
      rating: 4.8,
      reviewCount: 276,
      isOnline: true,
      bio: "Menangani dermatitis atopik, eksim, jerawat medis, alergi kulit, dan perawatan barier kulit berbasis bukti.",
      education: "Universitas Airlangga",
      languages: ["Indonesia", "English"],
      photoUrl: "/src/assets/images/doctor_dermatology_1797340037268.jpg",
      schedules: [
        { day: "Senin - Jumat", times: ["10:00", "13:00", "16:30", "20:00"] },
      ],
    },
    {
      id: "doc-4",
      fullName: "dr. Bagus Pratama",
      title: "Dokter Umum",
      specialtyId: "sp-umum",
      specialtyName: "Dokter Umum",
      experienceYears: 6,
      strNumber: "31.1.1.100.1.21.098412",
      sipNumber: "445/SIP-DINKES/JKT/2024",
      hospitalName: "Klinik MediCare+ Kemang",
      city: "Jakarta Selatan",
      fee: 55000,
      rating: 4.8,
      reviewCount: 620,
      isOnline: true,
      bio: "Konsultasi keluhan harian cepat, skrining awal gejala infeksi, surat rujukan medis, dan pemantauan kondisi umum.",
      education: "Universitas Gadjah Mada",
      languages: ["Indonesia"],
      photoUrl: "",
      schedules: [
        { day: "Setiap Hari", times: ["08:00", "10:00", "13:00", "16:00", "20:00", "21:30"] },
      ],
    },
    {
      id: "doc-5",
      fullName: "dr. Ratna Ningsih, Sp.PD",
      title: "Dokter Spesialis Penyakit Dalam",
      specialtyId: "sp-dalam",
      specialtyName: "Spesialis Penyakit Dalam",
      experienceYears: 14,
      strNumber: "31.2.1.401.3.19.077211",
      sipNumber: "445/SIP-DINKES/SBY/2025",
      hospitalName: "RS Graha Medika Surabaya",
      city: "Surabaya",
      fee: 145000,
      rating: 4.9,
      reviewCount: 295,
      isOnline: false,
      bio: "Konsultan diabetes melitus, gangguan tiroid, dislipidemia, dan penyakit pencernaan kronis.",
      education: "Universitas Airlangga",
      languages: ["Indonesia", "English"],
      photoUrl: "",
      schedules: [
        { day: "Selasa - Sabtu", times: ["09:00", "14:00", "17:00"] },
      ],
    },
    {
      id: "doc-6",
      fullName: "dr. Nadia Lestari, Sp.OG",
      title: "Dokter Spesialis Kebidanan & Kandungan",
      specialtyId: "sp-kandungan",
      specialtyName: "Spesialis Kandungan",
      experienceYears: 10,
      strNumber: "31.2.1.501.2.21.142211",
      sipNumber: "445/SIP-DINKES/JKT/2025",
      hospitalName: "RS Ibu & Anak Melati",
      city: "Tangerang Selatan",
      fee: 160000,
      rating: 4.9,
      reviewCount: 214,
      isOnline: true,
      bio: "Pendampingan kehamilan sehat, program hamil, siklus menstruasi, dan konsultasi kesehatan reproduksi.",
      education: "Universitas Indonesia",
      languages: ["Indonesia", "English"],
      photoUrl: "",
      schedules: [
        { day: "Senin - Jumat", times: ["09:30", "13:30", "18:00"] },
      ],
    },
    {
      id: "doc-7",
      fullName: "dr. Ardiansyah Putra, Sp.N",
      title: "Dokter Spesialis Saraf (Neurologi)",
      specialtyId: "sp-saraf",
      specialtyName: "Spesialis Saraf",
      experienceYears: 11,
      strNumber: "31.1.1.504.2.20.130445",
      sipNumber: "445/SIP-DINKES/JKT/2025",
      hospitalName: "RS Pusat Neuro Nusantara",
      city: "Jakarta Pusat",
      fee: 155000,
      rating: 4.7,
      reviewCount: 164,
      isOnline: true,
      bio: "Penanganan sakit kepala kronis, migrain, vertigo, nyeri saraf terjepit, dan rehabilitasi pasca-stroke.",
      education: "Universitas Diponegoro",
      languages: ["Indonesia"],
      photoUrl: "",
      schedules: [
        { day: "Senin - Jumat", times: ["10:00", "15:00", "19:30"] },
      ],
    },
    {
      id: "doc-8",
      fullName: "drg. Clara Anastasia",
      title: "Dokter Gigi Umum & Estetik",
      specialtyId: "sp-gigi",
      specialtyName: "Dokter Gigi",
      experienceYears: 7,
      strNumber: "31.2.2.100.1.22.055890",
      sipNumber: "445/SIP-DINKES/JKT/2025",
      hospitalName: "Klinik Gigi Senyum Sehat",
      city: "Jakarta Barat",
      fee: 75000,
      rating: 4.8,
      reviewCount: 189,
      isOnline: true,
      bio: "Konsultasi sakit gigi akut, gusi berdarah, karies, dan edukasi perawatan gigi keluarga.",
      education: "Universitas Trisakti",
      languages: ["Indonesia", "English"],
      photoUrl: "",
      schedules: [
        { day: "Senin - Sabtu", times: ["10:00", "14:00", "17:00"] },
      ],
    },
    {
      id: "doc-9",
      fullName: "dr. Farhan Hakim, Sp.M",
      title: "Dokter Spesialis Mata",
      specialtyId: "sp-mata",
      specialtyName: "Spesialis Mata",
      experienceYears: 9,
      strNumber: "31.1.1.505.2.21.119023",
      sipNumber: "445/SIP-DINKES/YGY/2025",
      hospitalName: "Klinik Mata Cahaya",
      city: "Yogyakarta",
      fee: 130000,
      rating: 4.8,
      reviewCount: 142,
      isOnline: false,
      bio: "Evaluasi kelelahan mata digital, mata merah, katarak, dan kesehatan retina.",
      education: "Universitas Gadjah Mada",
      languages: ["Indonesia", "English"],
      photoUrl: "",
      schedules: [
        { day: "Senin - Jumat", times: ["09:00", "13:00", "16:00"] },
      ],
    },
    {
      id: "doc-10",
      fullName: "dr. Kevin Santoso, Sp.THT-KL",
      title: "Dokter Spesialis THT-KL",
      specialtyId: "sp-tht",
      specialtyName: "Spesialis THT",
      experienceYears: 8,
      strNumber: "31.1.1.506.2.21.167411",
      sipNumber: "445/SIP-DINKES/JKT/2025",
      hospitalName: "RS MediCare Sentra Jakarta",
      city: "Jakarta Selatan",
      fee: 125000,
      rating: 4.7,
      reviewCount: 158,
      isOnline: true,
      bio: "Menangani sinusitis, radang tenggorokan, infeksi telinga, tinnitus, dan rinitis alergi.",
      education: "Universitas Indonesia",
      languages: ["Indonesia"],
      photoUrl: "",
      schedules: [
        { day: "Senin - Sabtu", times: ["11:00", "15:30", "19:00"] },
      ],
    },
    {
      id: "doc-11",
      fullName: "Dina Kartika, M.Psi., Psikolog",
      title: "Psikolog Klinis Dewasa",
      specialtyId: "sp-psikolog",
      specialtyName: "Psikolog Klinis",
      experienceYears: 7,
      strNumber: "SIPP-2021-089234",
      sipNumber: "445/SIPP-HIMPSI/JKT/2025",
      hospitalName: "Ruang Pulih Psikologi",
      city: "Jakarta Selatan",
      fee: 140000,
      rating: 4.9,
      reviewCount: 310,
      isOnline: true,
      bio: "Konseling berbasis CBT untuk manajemen kecemasan, burnout kerja, gangguan tidur, dan regulasi emosi.",
      education: "Fakultas Psikologi Universitas Indonesia",
      languages: ["Indonesia", "English"],
      photoUrl: "",
      schedules: [
        { day: "Senin - Sabtu", times: ["10:00", "13:00", "16:00", "20:00"] },
      ],
    },
  ];

  const users: StoredUser[] = [
    {
      id: patientId,
      fullName: "Aulia Rahmawati",
      email: "aulia.rahma@medicare.id",
      phone: "081288994411",
      birthDate: "1994-05-18",
      gender: "Perempuan",
      address: "Jl. Kemang Timur No. 42, Jakarta Selatan",
      avatarUrl: "",
      role: "patient",
      isVerified: true,
      twoFactorEnabled: true,
      privacyConsentAccepted: true,
      bloodType: "O+",
      allergies: ["Udang / Makanan Laut", "Debu Tungau"],
      privacySettings: {
        shareMedicalWithFamily: true,
        allowAiHistory: true,
        allowPushNotifications: false,
        encryptedNotesEnabled: true,
      },
      createdAt: isoDaysAgo(45),
      passwordHash: hashPassword("PatientSeed#OnlyDemo"),
    },
    {
      id: doctorUserId,
      fullName: "dr. Hendra Wijaya, Sp.JP",
      email: "hendra.wijaya@medicare.id",
      phone: "081122334455",
      birthDate: "1982-09-12",
      gender: "Laki-laki",
      address: "RS MediCare Sentra Jakarta",
      avatarUrl: "/src/assets/images/doctor_cardiology_1797340036927.jpg",
      role: "doctor",
      isVerified: true,
      twoFactorEnabled: true,
      privacyConsentAccepted: true,
      createdAt: isoDaysAgo(120),
      passwordHash: hashPassword("DoctorSeed#Internal"),
    },
    {
      id: pharmacistUserId,
      fullName: "apt. Rina Suryani, S.Farm",
      email: "apoteker@medicare.id",
      phone: "081355667788",
      birthDate: "1990-03-22",
      gender: "Perempuan",
      address: "Apotek Sentra MediCare Jakarta",
      avatarUrl: "",
      role: "pharmacist",
      isVerified: true,
      twoFactorEnabled: true,
      privacyConsentAccepted: true,
      createdAt: isoDaysAgo(100),
      passwordHash: hashPassword("PharmSeed#Internal"),
    },
    {
      id: adminUserId,
      fullName: "Badrun Almanar",
      email: "admin@medicare.id",
      phone: "081199887766",
      birthDate: "1988-11-02",
      gender: "Laki-laki",
      address: "Kantor Pusat MediCare+ Digital",
      avatarUrl: "",
      role: "admin",
      isVerified: true,
      twoFactorEnabled: true,
      privacyConsentAccepted: true,
      createdAt: isoDaysAgo(180),
      passwordHash: hashPassword("AdminSeed#Locked"),
    },
  ];

  const familyMembers: FamilyMember[] = [
    {
      id: "fam-1",
      userId: patientId,
      fullName: "Rizky Pratama",
      relationship: "Pasangan",
      birthDate: "1992-08-14",
      gender: "Laki-laki",
      bloodType: "A+",
      consentGranted: true,
      consentUpdatedAt: isoDaysAgo(10),
      notes: "Kontrol kolesterol rutin tiap 6 bulan.",
      medicationReminders: [
        { id: "frem-1", medicineName: "Vitamin D3 1000 IU", dosage: "1 kapsul", time: "08:00", enabled: true },
      ],
    },
    {
      id: "fam-2",
      userId: patientId,
      fullName: "Kiana Putri",
      relationship: "Anak",
      birthDate: "2021-02-09",
      gender: "Perempuan",
      bloodType: "O+",
      consentGranted: false,
      notes: "Jadwal imunisasi lanjutan usia 5 tahun.",
      medicationReminders: [],
    },
  ];

  const appointments: Appointment[] = [
    {
      id: "apt-101",
      patientId,
      patientName: "Aulia Rahmawati",
      doctorId: "doc-1",
      doctorName: "dr. Hendra Wijaya, Sp.JP",
      specialtyName: "Spesialis Jantung",
      channel: "video",
      scheduledDate: dateOnlyOffset(0),
      scheduledTime: "14:00",
      complaint: "Kontrol rutin tekanan darah dan evaluasi detak jantung saat berolahraga.",
      fee: 150000,
      status: "Terkonfirmasi",
      paymentId: "pay-101",
      createdAt: isoDaysAgo(1),
    },
    {
      id: "apt-102",
      patientId,
      patientName: "Aulia Rahmawati",
      doctorId: "doc-4",
      doctorName: "dr. Bagus Pratama",
      specialtyName: "Dokter Umum",
      channel: "chat",
      scheduledDate: dateOnlyOffset(-7),
      scheduledTime: "10:00",
      complaint: "Demam ringan 2 hari disertai tenggorokan gatal.",
      fee: 55000,
      status: "Selesai",
      paymentId: "pay-102",
      createdAt: isoDaysAgo(8),
    },
  ];

  const consultations: Consultation[] = [
    {
      id: "cons-101",
      appointmentId: "apt-101",
      patientId,
      doctorId: "doc-1",
      status: "active",
      startedAt: isoDaysAgo(0),
    },
    {
      id: "cons-102",
      appointmentId: "apt-102",
      patientId,
      doctorId: "doc-4",
      status: "completed",
      startedAt: isoDaysAgo(7),
      endedAt: isoDaysAgo(7),
      diagnosis: "Faringitis Akut Ringan (ISPA)",
      doctorSummary: "Pasien disarankan istirahat cukup, hidrasi air hangat, dan antipiretik bila demam > 38C.",
    },
  ];

  const chatMessages: ChatMessage[] = [
    {
      id: "msg-1",
      consultationId: "cons-101",
      senderId: doctorUserId,
      senderRole: "doctor",
      senderName: "dr. Hendra Wijaya, Sp.JP",
      text: "Selamat siang Bu Aulia. Saya sudah menerima catatan tekanan darah mingguan Anda. Apakah saat olahraga kemarin ada keluhan pusing atau berdebar?",
      createdAt: isoDaysAgo(0),
    },
    {
      id: "msg-2",
      consultationId: "cons-101",
      senderId: patientId,
      senderRole: "patient",
      senderName: "Aulia Rahmawati",
      text: "Selamat siang Dok, tidak pusing dok, hanya detak jantung sempat terasa agak cepat setelah lari 20 menit.",
      createdAt: isoDaysAgo(0),
    },
  ];

  const prescriptions: Prescription[] = [
    {
      id: "rx-2026-01",
      patientId,
      doctorId: "doc-1",
      doctorName: "dr. Hendra Wijaya, Sp.JP",
      consultationId: "cons-101",
      diagnosis: "Hipertensi Derajat 1 Terkontrol",
      items: [
        {
          medicineId: "med-4",
          medicineName: "Amlodipine 5 mg",
          dosage: "1 tablet",
          frequency: "1x sehari pagi hari",
          duration: "30 hari",
          notes: "Diminum pada jam yang sama setiap hari",
        },
      ],
      status: "Aktif",
      validUntil: dateOnlyOffset(30),
      issuedAt: isoDaysAgo(2),
    },
    {
      id: "rx-2026-02",
      patientId,
      doctorId: "doc-4",
      doctorName: "dr. Bagus Pratama",
      consultationId: "cons-102",
      diagnosis: "Faringitis Akut Ringan",
      items: [
        {
          medicineId: "med-1",
          medicineName: "Paracetamol 500 mg",
          dosage: "1 tablet",
          frequency: "3x sehari bila demam/nyeri",
          duration: "5 hari",
        },
      ],
      status: "Ditebus",
      validUntil: dateOnlyOffset(10),
      issuedAt: isoDaysAgo(7),
    },
  ];

  const medicalRecords: MedicalRecord[] = [
    {
      id: "emr-1",
      patientId,
      doctorId: "doc-1",
      doctorName: "dr. Hendra Wijaya, Sp.JP",
      specialtyName: "Spesialis Jantung",
      consultationId: "cons-101",
      recordType: "Diagnosis",
      title: "Evaluasi Kardiovaskular & Tekanan Darah",
      diagnosis: "Hipertensi Derajat 1 Terkontrol Baik",
      symptoms: ["Detak jantung cepat saat latihan intensitas sedang"],
      doctorNotes: "Tekanan darah cenderung stabil di kisaran 122/78 mmHg. Lanjutkan olahraga aerobik intensitas ringan-sedang 150 menit/minggu dan kurangi asupan natrium.",
      vitalsSnapshot: { bloodPressure: "122/78 mmHg", heartRate: 74, spo2: 98 },
      recordedAt: isoDaysAgo(2),
    },
    {
      id: "emr-2",
      patientId,
      doctorId: "doc-5",
      doctorName: "dr. Ratna Ningsih, Sp.PD",
      specialtyName: "Spesialis Penyakit Dalam",
      recordType: "Laboratorium",
      title: "Panel Metabolik & Profil Lipid Tahunan",
      diagnosis: "Profil Metabolik Dalam Batas Optimal",
      symptoms: [],
      doctorNotes: "Hasil lab puasa menunjukkan gula darah dan fungsi ginjal baik. Pertahankan pola makan tinggi serat dan rendah lemak jenuh.",
      labResults: [
        { parameter: "Gula Darah Puasa", value: "91", unit: "mg/dL", referenceRange: "70 - 99", status: "Normal" },
        { parameter: "Kolesterol Total", value: "184", unit: "mg/dL", referenceRange: "< 200", status: "Normal" },
        { parameter: "LDL Kolesterol", value: "108", unit: "mg/dL", referenceRange: "< 100", status: "Perhatian" },
        { parameter: "HbA1c", value: "5.3", unit: "%", referenceRange: "< 5.7", status: "Normal" },
      ],
      recordedAt: isoDaysAgo(14),
    },
    {
      id: "emr-3",
      patientId,
      doctorId: "doc-4",
      doctorName: "dr. Bagus Pratama",
      specialtyName: "Dokter Umum",
      consultationId: "cons-102",
      recordType: "Konsultasi",
      title: "Konsultasi Infeksi Saluran Napas Atas",
      diagnosis: "Faringitis Akut Ringan",
      symptoms: ["Demam ringan 37.8 C", "Tenggorokan gatal"],
      doctorNotes: "Tidak ditemukan pembesaran tonsil bernanah. Edukasi kumur air garam hangat dan istirahat 2 hari.",
      vitalsSnapshot: { temperature: 37.8, spo2: 99 },
      recordedAt: isoDaysAgo(7),
    },
    {
      id: "emr-4",
      patientId,
      doctorId: "doc-3",
      doctorName: "dr. Maya Wulandari, Sp.KK",
      specialtyName: "Spesialis Kulit dan Kelamin",
      recordType: "Alergi & Riwayat",
      title: "Pembaruan Riwayat Alergi & Tindakan",
      diagnosis: "Urtikaria Alergi Makanan Laut",
      symptoms: ["Bentol gatal setelah konsumsi udang"],
      doctorNotes: "Hindari pemicu makanan laut bercangkang dan catat alergi pada profil medis darurat.",
      allergies: ["Udang / Krustasea", "Debu Tungau Rumah"],
      chronicConditions: ["Riwayat Hipertensi Ringan"],
      procedures: ["Vaksinasi Influenza Kuadrivalen (2025)", "Pemeriksaan EKG 12-Lead Normal (2025)"],
      recordedAt: isoDaysAgo(35),
    },
    {
      id: "emr-fam-1",
      patientId,
      familyMemberId: "fam-1",
      familyMemberName: "Rizky Pratama",
      doctorId: "doc-5",
      doctorName: "dr. Ratna Ningsih, Sp.PD",
      specialtyName: "Spesialis Penyakit Dalam",
      recordType: "Laboratorium",
      title: "Skrining Metabolik Keluarga (Rizky Pratama)",
      diagnosis: "Profil Lipid Perlu Pengaturan Diet",
      symptoms: ["Mudah lelah sore hari"],
      doctorNotes: "Kurangi gorengan & lemak jenuh, lakukan olahraga aerobik minimal 3x seminggu.",
      labResults: [
        { parameter: "Kolesterol Total", value: "212", unit: "mg/dL", referenceRange: "< 200", status: "Perhatian" },
        { parameter: "Gula Darah Puasa", value: "94", unit: "mg/dL", referenceRange: "70 - 99", status: "Normal" },
      ],
      recordedAt: isoDaysAgo(11),
    },
    {
      id: "emr-fam-2",
      patientId,
      familyMemberId: "fam-2",
      familyMemberName: "Kiana Putri",
      doctorId: "doc-2",
      doctorName: "dr. Sari Dewi Kusuma, Sp.A",
      specialtyName: "Spesialis Anak",
      recordType: "Tindakan Medis",
      title: "Evaluasi Tumbuh Kembang Anak (Kiana Putri)",
      diagnosis: "Pertumbuhan Sesuai Kurva Usia",
      symptoms: [],
      doctorNotes: "Berat dan tinggi badan ideal. Lanjutkan asupan protein hewani dan jadwal imunisasi booster.",
      recordedAt: isoDaysAgo(20),
    },
  ];

  const referralLetters: ReferralLetter[] = [
    {
      id: "ref-101",
      patientId,
      patientName: "Aulia Rahmawati",
      doctorId: "doc-1",
      doctorName: "dr. Hendra Wijaya, Sp.JP",
      specialtyName: "Spesialis Jantung",
      consultationId: "cons-101",
      targetFacility: "RS MediCare Sentra Jakarta",
      targetSpecialty: "Poli Jantung & Echocardiography",
      reason: "Evaluasi Echocardiography dan Uji Latih Jantung (Treadmill Test)",
      clinicalSummary: "Pasien hipertensi derajat 1 terkontrol dengan Amlodipine 5 mg. Evaluasi respons denyut jantung saat aktivitas.",
      urgency: "Rutin",
      validUntil: dateOnlyOffset(30),
      issuedAt: isoDaysAgo(2),
    },
  ];

  const labRequests: LabRequest[] = [
    {
      id: "lab-101",
      patientId,
      patientName: "Aulia Rahmawati",
      doctorId: "doc-1",
      doctorName: "dr. Hendra Wijaya, Sp.JP",
      consultationId: "cons-101",
      facilityName: "Lab Klinik ProSehat Kemang",
      tests: ["Profil Lipid Lengkap", "Elektrolit Serum (Na, K)", "Fungsi Ginjal (Ureum/Kreatinin)"],
      fastingRequired: true,
      clinicalIndication: "Pemantauan terapi antihipertensi dan evaluasi faktor risiko kardiovaskular.",
      status: "Terjadwal",
      requestedAt: isoDaysAgo(2),
    },
  ];

  const medicines: Medicine[] = [
    {
      id: "med-1",
      name: "Paracetamol 500 mg",
      genericName: "Acetaminophen",
      category: "Demam & Nyeri",
      price: 12000,
      unit: "Strip 10 Tablet",
      stock: 140,
      isPrescriptionRequired: false,
      description: "Pereda demam dan nyeri ringan hingga sedang seperti sakit kepala, nyeri gigi, dan nyeri otot.",
      ingredients: ["Acetaminophen / Paracetamol 500 mg"],
      drugInteractions: [
        {
          interactsWith: "Warfarin / Antikoagulan",
          severity: "Sedang",
          effect: "Penggunaan paracetamol dosis rutin berulang dapat meningkatkan risiko perdarahan antikoagulan.",
          source: "BPOM / Medscape Clinical Reference",
        },
        {
          interactsWith: "Alkohol",
          severity: "Berat",
          effect: "Meningkatkan risiko hepatotoksisitas (kerusakan hati).",
          source: "BPOM Informatorium Obat Nasional",
        },
      ],
      benefits: ["Menurunkan demam dengan cepat", "Meredakan nyeri kepala dan nyeri ringan"],
      sideEffects: ["Jarang menyebabkan iritasi lambung", "Hindari penggunaan melebihi dosis harian maksimal karena risiko gangguan hati"],
      dosageGuide: "Dewasa: 1 tablet tiap 6-8 jam sesudah makan (maksimal 4 gram/hari).",
      manufacturer: "Kimia Farma",
      licensedPharmacy: "Apotek Sentra MediCare+ (SIA: 503/SIA-JKT/2025)",
    },
    {
      id: "med-2",
      name: "Vitamin D3 1000 IU + Zinc",
      genericName: "Cholecalciferol + Zinc Picolinate",
      category: "Vitamin & Imun",
      price: 48000,
      unit: "Botol 30 Kapsul",
      stock: 85,
      isPrescriptionRequired: false,
      description: "Suplemen harian untuk menjaga daya tahan tubuh, kesehatan tulang, dan fungsi otot.",
      ingredients: ["Cholecalciferol (Vitamin D3) 1000 IU", "Zinc Picolinate 10 mg"],
      drugInteractions: [
        {
          interactsWith: "Antibiotik KuinoIon / Tetrasiklin",
          severity: "Sedang",
          effect: "Kandungan Zinc dapat menurunkan penyerapan antibiotik bila diminum bersamaan. Beri jeda 2-4 jam.",
          source: "MIMS Drug Interaction Guide",
        },
      ],
      benefits: ["Mendukung sistem imun harian", "Membantu penyerapan kalsium optimal"],
      sideEffects: ["Mual ringan bila dikonsumsi dalam keadaan perut kosong"],
      dosageGuide: "1 kapsul lunak per hari setelah makan utama.",
      manufacturer: "Kalbe Farma",
      licensedPharmacy: "Apotek Sentra MediCare+ (SIA: 503/SIA-JKT/2025)",
    },
    {
      id: "med-3",
      name: "Cetirizine 10 mg",
      genericName: "Cetirizine Dihydrochloride",
      category: "Kulit & Alergi",
      price: 18500,
      unit: "Strip 10 Tablet",
      stock: 96,
      isPrescriptionRequired: false,
      description: "Antihistamin generasi kedua untuk meredakan bersin, hidung gatal, dan biduran alergi.",
      ingredients: ["Cetirizine Dihydrochloride 10 mg"],
      drugInteractions: [
        {
          interactsWith: "Obat Penenang / Alkohol",
          severity: "Sedang",
          effect: "Dapat memperkuat efek kantuk dan menurunkan kewaspadaan saat berkendara.",
          source: "BPOM Informatorium Obat Nasional",
        },
      ],
      benefits: ["Meredakan gatal alergi kulit dan rinitis", "Efek kantuk minimal dibanding generasi lama"],
      sideEffects: ["Mulut kering ringan", "Rasa kantuk ringan pada sebagian individu"],
      dosageGuide: "1 tablet sekali sehari pada malam hari.",
      manufacturer: "Dexa Medica",
      licensedPharmacy: "Apotek Sentra MediCare+ (SIA: 503/SIA-JKT/2025)",
    },
    {
      id: "med-4",
      name: "Amlodipine 5 mg (Obat Resep)",
      genericName: "Amlodipine Besylate",
      category: "Jantung & Hipertensi",
      price: 29000,
      unit: "Strip 10 Tablet",
      stock: 60,
      isPrescriptionRequired: true,
      description: "Penghambat kanal kalsium untuk menurunkan tekanan darah tinggi dan menjaga aliran darah jantung.",
      ingredients: ["Amlodipine Besylate setara Amlodipine 5 mg"],
      drugInteractions: [
        {
          interactsWith: "Simvastatin (>20 mg)",
          severity: "Sedang",
          effect: "Amlodipine dapat meningkatkan kadar simvastatin dalam darah; dokter umumnya membatasi dosis simvastatin.",
          source: "FDA & BPOM Clinical Alert",
        },
        {
          interactsWith: "NSAID (Ibuprofen / Asam Mefenamat)",
          severity: "Sedang",
          effect: "Konsumsi NSAID berulang dapat mengurangi efektivitas penurunan tekanan darah.",
          source: "Medscape Interaction Checker",
        },
      ],
      benefits: ["Mengontrol tekanan darah 24 jam", "Mengurangi beban kerja otot jantung"],
      sideEffects: ["Pembengkakan ringan di pergelangan kaki", "Pusing saat berdiri mendadak"],
      dosageGuide: "Sesuai resep dokter. Umumnya 1 tablet sekali sehari. Wajib melampirkan resep dokter yang valid.",
      manufacturer: "Novell Pharmaceutical",
      licensedPharmacy: "Apotek Sentra MediCare+ (SIA: 503/SIA-JKT/2025)",
    },
    {
      id: "med-5",
      name: "Amoxicillin 500 mg (Obat Resep)",
      genericName: "Amoxicillin Trihydrate",
      category: "Antibiotik (Resep)",
      price: 24000,
      unit: "Strip 10 Kaplet",
      stock: 50,
      isPrescriptionRequired: true,
      description: "Antibiotik golongan penisilin untuk infeksi bakteri yang telah didiagnosis dokter.",
      ingredients: ["Amoxicillin Trihydrate setara Amoxicillin 500 mg"],
      drugInteractions: [
        {
          interactsWith: "Allopurinol",
          severity: "Sedang",
          effect: "Meningkatkan risiko munculnya ruam kulit alergi.",
          source: "BPOM Informatorium Obat Nasional",
        },
        {
          interactsWith: "Antasida / Suplemen Mineral",
          severity: "Ringan",
          effect: "Beri jeda konsumsi minimal 2 jam untuk menjaga penyerapan optimal di saluran cerna.",
          source: "MIMS Drug Reference",
        },
      ],
      benefits: ["Mengatasi infeksi bakteri saluran napas, THT, atau saluran kemih"],
      sideEffects: ["Diare ringan", "Reaksi alergi kulit pada pasien alergi penisilin"],
      dosageGuide: "Wajib dihabiskan sesuai durasi resep dokter. Pembelian wajib disertai resep dokter terverifikasi.",
      manufacturer: "Sanbe Farma",
      licensedPharmacy: "Apotek Sentra MediCare+ (SIA: 503/SIA-JKT/2025)",
    },
    {
      id: "med-6",
      name: "Antasida Doen Suspensi 60 ml",
      genericName: "Aluminium Hydroxide + Magnesium Hydroxide",
      category: "Pencernaan",
      price: 16000,
      unit: "Botol 60 ml",
      stock: 110,
      isPrescriptionRequired: false,
      description: "Menetralkan asam lambung berlebih untuk meredakan nyeri ulu hati, mual, dan kembung.",
      ingredients: ["Aluminium Hidroksida 200 mg / 5 ml", "Magnesium Hidroksida 200 mg / 5 ml"],
      drugInteractions: [
        {
          interactsWith: "Amoxicillin / Antibiotik & Suplemen Zat Besi",
          severity: "Sedang",
          effect: "Antasida mengikat obat lain di lambung dan menurunkan penyerapannya. Beri jeda 2 jam sebelum atau sesudah obat lain.",
          source: "BPOM & MIMS Clinical Reference",
        },
      ],
      benefits: ["Bekerja cepat menetralkan asam lambung", "Meredakan perih maag"],
      sideEffects: ["Konstipasi ringan atau diare bila berlebihan"],
      dosageGuide: "1-2 sendok takar (5-10 ml), diminum 1 jam sebelum makan atau sebelum tidur.",
      manufacturer: "Erela",
      licensedPharmacy: "Apotek Sentra MediCare+ (SIA: 503/SIA-JKT/2025)",
    },
  ];

  const payments: Payment[] = [
    {
      id: "pay-101",
      userId: patientId,
      referenceType: "consultation",
      referenceId: "apt-101",
      amount: 150000,
      method: "QRIS",
      status: "Lunas",
      paidAt: isoDaysAgo(1),
    },
    {
      id: "pay-102",
      userId: patientId,
      referenceType: "consultation",
      referenceId: "apt-102",
      amount: 55000,
      method: "GoPay / OVO",
      status: "Lunas",
      paidAt: isoDaysAgo(8),
    },
    {
      id: "pay-201",
      userId: patientId,
      referenceType: "pharmacy",
      referenceId: "ord-201",
      amount: 60000,
      method: "Virtual Account BCA",
      status: "Lunas",
      paidAt: isoDaysAgo(3),
    },
  ];

  const orders: Order[] = [
    {
      id: "ord-201",
      patientId,
      patientName: "Aulia Rahmawati",
      items: [
        { medicineId: "med-1", medicineName: "Paracetamol 500 mg", quantity: 1, price: 12000, isPrescriptionRequired: false },
        { medicineId: "med-2", medicineName: "Vitamin D3 1000 IU + Zinc", quantity: 1, price: 48000, isPrescriptionRequired: false },
      ],
      totalAmount: 60000,
      shippingAddress: "Jl. Kemang Timur No. 42, Jakarta Selatan",
      courier: "MediExpress Instant (Kurir Berpendingin)",
      trackingCode: "MC-RX-882419",
      status: "Dalam Pengiriman",
      paymentId: "pay-201",
      createdAt: isoDaysAgo(3),
    },
  ];

  const healthMetrics: HealthMetric[] = [
    { id: "hm-1", patientId, recordedAt: isoDaysAgo(6), systolic: 128, diastolic: 82, heartRate: 78, weightKg: 58.6, heightCm: 162, bmi: 22.3, bloodSugarMgDl: 94, spo2Percent: 98, temperatureC: 36.6, sleepHours: 6.5, sleepQuality: "Cukup", exerciseMinutes: 25, waterMl: 1800, source: "Manual" },
    { id: "hm-2", patientId, recordedAt: isoDaysAgo(5), systolic: 125, diastolic: 80, heartRate: 75, weightKg: 58.4, heightCm: 162, bmi: 22.3, bloodSugarMgDl: 92, spo2Percent: 99, temperatureC: 36.5, sleepHours: 7.2, sleepQuality: "Baik", exerciseMinutes: 35, waterMl: 2000, source: "Manual" },
    { id: "hm-3", patientId, recordedAt: isoDaysAgo(4), systolic: 124, diastolic: 79, heartRate: 74, weightKg: 58.3, heightCm: 162, bmi: 22.2, bloodSugarMgDl: 90, spo2Percent: 98, temperatureC: 36.6, sleepHours: 7.0, sleepQuality: "Baik", exerciseMinutes: 40, waterMl: 2100, source: "Manual" },
    { id: "hm-4", patientId, recordedAt: isoDaysAgo(3), systolic: 126, diastolic: 81, heartRate: 76, weightKg: 58.2, heightCm: 162, bmi: 22.2, bloodSugarMgDl: 93, spo2Percent: 98, temperatureC: 36.7, sleepHours: 6.8, sleepQuality: "Cukup", exerciseMinutes: 30, waterMl: 1900, source: "Manual" },
    { id: "hm-5", patientId, recordedAt: isoDaysAgo(2), systolic: 122, diastolic: 78, heartRate: 72, weightKg: 58.0, heightCm: 162, bmi: 22.1, bloodSugarMgDl: 89, spo2Percent: 99, temperatureC: 36.5, sleepHours: 7.5, sleepQuality: "Baik", exerciseMinutes: 45, waterMl: 2250, source: "Manual" },
    { id: "hm-6", patientId, recordedAt: isoDaysAgo(1), systolic: 121, diastolic: 77, heartRate: 73, weightKg: 57.9, heightCm: 162, bmi: 22.1, bloodSugarMgDl: 91, spo2Percent: 99, temperatureC: 36.6, sleepHours: 7.4, sleepQuality: "Baik", exerciseMinutes: 30, waterMl: 2150, source: "Manual" },
    { id: "hm-7", patientId, recordedAt: isoDaysAgo(0), systolic: 120, diastolic: 78, heartRate: 72, weightKg: 57.8, heightCm: 162, bmi: 22.0, bloodSugarMgDl: 90, spo2Percent: 99, temperatureC: 36.5, sleepHours: 7.6, sleepQuality: "Baik", exerciseMinutes: 40, waterMl: 1750, source: "Manual" },
  ];

  const facilities: Facility[] = [
    {
      id: "fac-1",
      name: "RS MediCare Sentra Jakarta",
      type: "Rumah Sakit",
      city: "Jakarta Selatan",
      address: "Jl. Jend. Sudirman Kav. 52, Jakarta Selatan",
      phone: "(021) 5099-8800",
      rating: 4.9,
      distanceKm: 2.4,
      coordinates: { lat: -6.224, lng: 106.809, mapX: 54, mapY: 42 },
      operatingHours: "Buka 24 Jam (IGD & Poli)",
      services: ["Poli Jantung & EKG", "Poli Penyakit Dalam", "Medical Check Up Lengkap", "Radiologi & CT Scan"],
      currentQueueCount: 8,
      estimatedWaitMinutes: 15,
      imageUrl: "/src/assets/images/hospital_facility_modern_1797340037349.jpg",
    },
    {
      id: "fac-2",
      name: "Lab Klinik ProSehat Kemang",
      type: "Laboratorium",
      city: "Jakarta Selatan",
      address: "Jl. Kemang Raya No. 18, Jakarta Selatan",
      phone: "(021) 719-4421",
      rating: 4.8,
      distanceKm: 1.1,
      coordinates: { lat: -6.261, lng: 106.814, mapX: 46, mapY: 64 },
      operatingHours: "06:30 - 20:00 WIB",
      services: ["Panel Darah Lengkap", "Cek Kolesterol & HbA1c", "Swab PCR / Antigen", "Tes Urin & Fungsi Hati"],
      currentQueueCount: 4,
      estimatedWaitMinutes: 10,
    },
    {
      id: "fac-3",
      name: "Puskesmas Kecamatan Mampang Prapatan",
      type: "Puskesmas",
      city: "Jakarta Selatan",
      address: "Jl. Kapten Tendean No. 9, Jakarta Selatan",
      phone: "(021) 799-1203",
      rating: 4.7,
      distanceKm: 1.8,
      coordinates: { lat: -6.242, lng: 106.824, mapX: 68, mapY: 54 },
      operatingHours: "07:30 - 16:00 WIB (UGD 24 Jam)",
      services: ["Poli Umum & BPJS", "Poli KIA & Imunisasi Anak", "Poli Gigi", "Pemeriksaan Lansia"],
      currentQueueCount: 14,
      estimatedWaitMinutes: 25,
    },
    {
      id: "fac-4",
      name: "Klinik Pratama Medika Menteng",
      type: "Klinik",
      city: "Jakarta Pusat",
      address: "Jl. HOS. Cokroaminoto No. 74, Jakarta Pusat",
      phone: "(021) 314-9901",
      rating: 4.8,
      distanceKm: 4.9,
      coordinates: { lat: -6.197, lng: 106.832, mapX: 32, mapY: 28 },
      operatingHours: "08:00 - 21:00 WIB",
      services: ["Konsultasi Umum", "Vaksinasi Dewasa & Perjalanan", "Perawatan Luka", "Infus Vitamin"],
      currentQueueCount: 3,
      estimatedWaitMinutes: 8,
    },
    {
      id: "fac-5",
      name: "Praktik Mandiri dr. Bagus Pratama",
      type: "Dokter Praktik",
      city: "Jakarta Selatan",
      address: "Jl. Bangka Raya No. 21, Jakarta Selatan",
      phone: "0812-9001-2233",
      rating: 4.9,
      distanceKm: 0.9,
      coordinates: { lat: -6.252, lng: 106.817, mapX: 60, mapY: 72 },
      operatingHours: "16:00 - 21:00 WIB",
      services: ["Pemeriksaan Fisik Umum", "Cek Tensi & Gula Sewaktu", "Surat Keterangan Sehat"],
      currentQueueCount: 2,
      estimatedWaitMinutes: 5,
    },
  ];

  const facilityBookings: FacilityBooking[] = [
    {
      id: "fb-101",
      facilityId: "fac-2",
      facilityName: "Lab Klinik ProSehat Kemang",
      facilityType: "Laboratorium",
      patientId,
      patientName: "Aulia Rahmawati",
      serviceName: "Panel Darah Lengkap & HbA1c",
      date: dateOnlyOffset(1),
      timeSlot: "08:00",
      queueNumber: "LAB-012",
      queueStatus: "Menunggu",
      createdAt: isoDaysAgo(1),
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: "notif-1",
      userId: patientId,
      category: "Konsultasi",
      title: "Konsultasi Hari Ini Pukul 14:00 WIB",
      message: "Sesi Video Call dengan dr. Hendra Wijaya, Sp.JP telah terkonfirmasi. Siapkan catatan tekanan darah Anda.",
      isRead: false,
      actionTab: "konsultasi",
      createdAt: isoDaysAgo(0),
    },
    {
      id: "notif-2",
      userId: patientId,
      category: "Pesan Dokter",
      title: "Pesan Baru dari dr. Hendra Wijaya, Sp.JP",
      message: "\"Apakah saat olahraga kemarin ada keluhan pusing atau berdebar?\"",
      isRead: false,
      actionTab: "konsultasi",
      createdAt: isoDaysAgo(0),
    },
    {
      id: "notif-3",
      userId: patientId,
      category: "Obat",
      title: "Pengingat Minum Obat Harian",
      message: "Waktunya minum Amlodipine 5 mg (1 tablet pagi) sesuai resep dr. Hendra Wijaya.",
      isRead: false,
      actionTab: "apotek",
      createdAt: isoDaysAgo(0),
    },
    {
      id: "notif-4",
      userId: patientId,
      category: "Obat",
      title: "Pesanan Apotek Dalam Pengiriman",
      message: "Pesanan #ord-201 sedang dibawa kurir MediExpress (Resi: MC-RX-882419).",
      isRead: true,
      actionTab: "aktivitas",
      createdAt: isoDaysAgo(2),
    },
    {
      id: "notif-5",
      userId: patientId,
      category: "Laboratorium",
      title: "Hasil Lab Metabolik Tersedia",
      message: "Hasil pemeriksaan Panel Metabolik & Lipid Anda telah ditinjau oleh dr. Ratna Ningsih, Sp.PD.",
      isRead: true,
      actionTab: "rekam-medis",
      createdAt: isoDaysAgo(14),
    },
  ];

  const articles: Article[] = [
    {
      id: "art-1",
      title: "Panduan Gizi Seimbang untuk Menjaga Tekanan Darah dan Jantung Tetap Optimal",
      category: "Nutrisi",
      authorName: "dr. Hendra Wijaya, Sp.JP",
      authorRole: "Spesialis Jantung & Pembuluh Darah",
      readMinutes: 5,
      publishedAt: isoDaysAgo(2),
      imageUrl: "/src/assets/images/article_nutrition_wellness_1797340035884.jpg",
      summary: "Mengenal prinsip pola makan DASH, pembatasan natrium harian, dan kombinasi lemak sehat untuk jantung.",
      content: [
        "Pola makan harian memiliki pengaruh langsung terhadap elastisitas pembuluh darah dan stabilitas tekanan darah. Prinsip diet DASH (Dietary Approaches to Stop Hypertension) menekankan konsumsi sayuran hijau, buah kaya kalium, biji-bijian utuh, dan protein tanpa lemak jenuh.",
        "Batasi konsumsi garam dapur maksimal 1 sendok teh (sekitar 2.000 mg natrium) per hari. Perhatikan natrium tersembunyi pada makanan kemasan, saus siap pakai, dan camilan gurih.",
        "Pilih sumber lemak tak jenuh seperti ikan laut berlemak (salmon, kembung), alpukat, kacang kenari, dan minyak zaitun untuk membantu menjaga profil kolesterol LDL tetap terkendali.",
      ],
    },
    {
      id: "art-2",
      title: "Mengenali Tanda Awal Burnout Kerja dan Cara Memulihkan Kesehatan Mental",
      category: "Kesehatan Mental",
      authorName: "Dina Kartika, M.Psi., Psikolog",
      authorRole: "Psikolog Klinis",
      readMinutes: 4,
      publishedAt: isoDaysAgo(4),
      summary: "Kelelahan emosional berkepanjangan bukan sekadar kurang tidur. Ketahui batasan kerja dan teknik grounding.",
      content: [
        "Burnout ditandai oleh tiga dimensi utama: kelelahan energi yang menetap, rasa sinis atau berjarak terhadap pekerjaan, dan menurunnya efektivitas diri.",
        "Terapkan jeda mikro 5 menit setiap 90 menit bekerja, tetapkan jam berhenti notifikasi pekerjaan di malam hari, serta jaga kualitas tidur 7–8 jam.",
        "Bila keluhan mengganggu tidur atau memicu cemas berkepanjangan selama lebih dari 2 minggu, konsultasikan bersama psikolog klinis melalui sesi konseling terstruktur.",
      ],
    },
    {
      id: "art-3",
      title: "Kapan Demam Anak Boleh Dirawat di Rumah dan Kapan Harus Segera ke IGD?",
      category: "Kesehatan Anak",
      authorName: "dr. Sari Dewi Kusuma, Sp.A",
      authorRole: "Spesialis Anak",
      readMinutes: 4,
      publishedAt: isoDaysAgo(6),
      summary: "Panduan praktis orang tua memantau suhu tubuh anak, tanda hidrasi, serta red flags kegawatan anak.",
      content: [
        "Demam merupakan respons alami sistem kekebalan tubuh anak dalam melawan infeksi. Fokus utama di rumah adalah menjaga anak tetap nyaman dan cukup cairan.",
        "Segera bawa anak ke IGD apabila anak berusia di bawah 3 bulan dengan suhu >= 38°C, tampak sangat lemas/sulit dibangunkan, sesak napas (napas cepat atau tarikan dinding dada), kejang, atau tidak buang air kecil lebih dari 6 jam.",
      ],
    },
    {
      id: "art-4",
      title: "Pentingnya Skrining Rutin dan Olahraga 150 Menit per Minggu untuk Pencegahan Penyakit",
      category: "Pencegahan Penyakit",
      authorName: "dr. Ratna Ningsih, Sp.PD",
      authorRole: "Spesialis Penyakit Dalam",
      readMinutes: 6,
      publishedAt: isoDaysAgo(9),
      summary: "Deteksi dini gula darah, tekanan darah, dan profil lipid dapat mencegah komplikasi metabolik hingga bertahun-tahun.",
      content: [
        "Banyak kondisi kronis seperti hipertensi dan diabetes tipe 2 tidak bergejala pada tahap awal. Pemeriksaan rutin setiap 6–12 bulan membantu intervensi gaya hidup lebih dini.",
        "Kombinasikan aktivitas aerobik intensitas sedang seperti jalan cepat atau bersepeda selama 150 menit per minggu dengan latihan kekuatan otot dua kali seminggu.",
      ],
    },
    {
      id: "art-5",
      title: "Tips Menjaga Kesehatan Ibu Hamil di Trimester Kedua dan Ketiga",
      category: "Kesehatan Ibu",
      authorName: "dr. Nadia Lestari, Sp.OG",
      authorRole: "Spesialis Kebidanan & Kandungan",
      readMinutes: 5,
      publishedAt: isoDaysAgo(11),
      summary: "Kebutuhan zat besi, pemantauan gerak janin, dan kontrol antenatal rutin untuk kehamilan nyaman.",
      content: [
        "Memasuki trimester kedua, kebutuhan zat besi, asam folat, kalsium, dan protein meningkat signifikan untuk mendukung pertumbuhan janin dan volume darah ibu.",
        "Pastikan kontrol kehamilan tepat waktu dan segera hubungi dokter kandungan bila muncul sakit kepala hebat, pandangan kabur, pembengkakan mendadak, atau gerak janin berkurang.",
      ],
    },
    {
      id: "art-6",
      title: "Kebiasaan Tidur Berkualitas: Kunci Gaya Hidup Sehat dan Imunitas Tubuh",
      category: "Gaya Hidup Sehat",
      authorName: "dr. Bagus Pratama",
      authorRole: "Dokter Umum",
      readMinutes: 3,
      publishedAt: isoDaysAgo(13),
      summary: "Mengatur ritme sirkadian, paparan cahaya pagi, dan suhu ruangan untuk memperbaiki tidur malam.",
      content: [
        "Tidur 7–8 jam setiap malam membantu regenerasi sel, menstabilkan hormon stres kortisol, dan menjaga tekanan darah tetap sehat.",
        "Hindari kafein setelah pukul 14.00 dan redupkan layar gawai 45 menit sebelum waktu tidur.",
      ],
    },
    {
      id: "art-7",
      title: "Membedakan Flu Biasa, Sinusitis, dan Alergi Debu Secara Tepat",
      category: "Penyakit Umum",
      authorName: "dr. Kevin Santoso, Sp.THT-KL",
      authorRole: "Spesialis THT-KL",
      readMinutes: 4,
      publishedAt: isoDaysAgo(16),
      summary: "Kenali perbedaan durasi gejala, karakteristik lendir hidung, dan kapan butuh evaluasi dokter THT.",
      content: [
        "Pilek alergi umumnya disertai bersin berulang di pagi hari dan mata gatal tanpa demam, sedangkan infeksi virus flu sering disertai demam dan pegal badan 3–5 hari.",
        "Bila nyeri wajah di sekitar pipi atau dahi bertahan lebih dari 10 hari, konsultasikan ke dokter untuk evaluasi kemungkinan sinusitis.",
      ],
    },
    {
      id: "art-8",
      title: "5 Langkah Sederhana Menjaga Hidrasi Harian Tanpa Tunggu Haus",
      category: "Tips Kesehatan",
      authorName: "dr. Bagus Pratama",
      authorRole: "Dokter Umum",
      readMinutes: 3,
      publishedAt: isoDaysAgo(18),
      summary: "Rasa haus sering kali menjadi tanda tubuh sudah mulai mengalami dehidrasi ringan.",
      content: [
        "Targetkan asupan cairan sekitar 2 liter (8 gelas) per hari bagi orang dewasa sehat, dan sesuaikan saat berolahraga atau cuaca panas.",
        "Pantau warna urin Anda: kuning pucat jernih menandakan status hidrasi yang baik.",
      ],
    },
  ];

  const reviews: Review[] = [
    {
      id: "rev-1",
      doctorId: "doc-1",
      patientId,
      patientName: "Aulia Rahmawati",
      appointmentId: "apt-102",
      rating: 5,
      comment: "Penjelasan dr. Hendra sangat detail, tenang, dan mudah dipahami.",
      createdAt: isoDaysAgo(12),
    },
  ];

  const activityLogs: ActivityLog[] = [
    {
      id: "log-1",
      userId: patientId,
      userName: "Aulia Rahmawati",
      role: "patient",
      action: "Booking Konsultasi Video",
      target: "dr. Hendra Wijaya, Sp.JP",
      timestamp: isoDaysAgo(1),
    },
    {
      id: "log-2",
      userId: doctorUserId,
      userName: "dr. Hendra Wijaya, Sp.JP",
      role: "doctor",
      action: "Memperbarui Rekam Medis EMR",
      target: "Pasien Aulia Rahmawati",
      timestamp: isoDaysAgo(2),
    },
    {
      id: "log-3",
      userId: pharmacistUserId,
      userName: "apt. Rina Suryani, S.Farm",
      role: "pharmacist",
      action: "Memproses Pengiriman Apotek",
      target: "Order #ord-201",
      timestamp: isoDaysAgo(3),
    },
  ];

  return {
    users,
    familyMembers,
    specialties,
    doctors,
    appointments,
    consultations,
    chatMessages,
    medicalRecords,
    prescriptions,
    referralLetters,
    labRequests,
    medicines,
    orders,
    healthMetrics,
    healthGoalsByUser: {
      [patientId]: {
        targetWeightKg: 56,
        dailyWaterMl: 2200,
        dailyExerciseMinutes: 30,
        targetSleepHours: 7.5,
        reminderCheckupTime: "08:00",
        reminderEnabled: true,
      },
    },
    facilities,
    facilityBookings,
    notifications,
    articles,
    bookmarkedArticlesByUser: {
      [patientId]: ["art-1", "art-2"],
    },
    reviews,
    payments,
    activityLogs,
    aiHistoryByUser: {},
    sessions: [],
  };
}

class MediCareStore {
  private state: DatabaseState;

  constructor() {
    this.state = this.loadOrInit();
  }

  private loadOrInit(): DatabaseState {
    const seeded = createSeedDatabase();
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, "utf8");
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.doctors)) {
          // Backfill newly introduced collections & fields without overwriting user data
          let changed = false;
          if (!Array.isArray(parsed.referralLetters)) {
            parsed.referralLetters = seeded.referralLetters;
            changed = true;
          }
          if (!Array.isArray(parsed.labRequests)) {
            parsed.labRequests = seeded.labRequests;
            changed = true;
          }
          if (!Array.isArray(parsed.sessions)) {
            parsed.sessions = [];
            changed = true;
          }
          parsed.doctors = parsed.doctors.map((d) => {
            if (!d.status) {
              changed = true;
              const fallbackStatus: DoctorStatus = d.isOnline ? "Available" : "Offline";
              return { ...d, status: fallbackStatus };
            }
            return d;
          });
          parsed.familyMembers = (parsed.familyMembers || []).map((fm) => {
            if (typeof fm.consentGranted !== "boolean") {
              changed = true;
              const match = seeded.familyMembers.find((s) => s.id === fm.id);
              return {
                ...fm,
                consentGranted: match?.consentGranted ?? false,
                medicationReminders: fm.medicationReminders ?? match?.medicationReminders ?? [],
              };
            }
            return fm;
          });
          parsed.medicines = (parsed.medicines || []).map((m) => {
            if (!m.ingredients || !m.drugInteractions) {
              const seedMed = seeded.medicines.find((sm) => sm.id === m.id);
              if (seedMed) {
                changed = true;
                return {
                  ...m,
                  ingredients: m.ingredients ?? seedMed.ingredients,
                  drugInteractions: m.drugInteractions ?? seedMed.drugInteractions,
                };
              }
            }
            return m;
          });
          // Backfill seeded family medical records if not present yet
          for (const famRec of seeded.medicalRecords.filter((r) => r.familyMemberId)) {
            if (!parsed.medicalRecords.some((r) => r.id === famRec.id)) {
              parsed.medicalRecords.push(famRec);
              changed = true;
            }
          }
          parsed.users = parsed.users.map((u) => {
            if (!u.privacySettings) {
              changed = true;
              return {
                ...u,
                privacySettings: {
                  shareMedicalWithFamily: true,
                  allowAiHistory: true,
                  allowPushNotifications: false,
                  encryptedNotesEnabled: true,
                },
              };
            }
            return u;
          });
          if (changed) {
            this.persist(parsed);
          }
          return parsed;
        }
      }
    } catch {
      // Fallback to fresh seed if corrupted
    }
    this.persist(seeded);
    return seeded;
  }

  private persist(nextState: DatabaseState = this.state): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(nextState, null, 2), "utf8");
    } catch {
      // Non-fatal in read-only edge envs
    }
  }

  public getState(): DatabaseState {
    return this.state;
  }

  public save(): void {
    this.persist();
  }

  public addActivity(
    userId: string,
    userName: string,
    role: UserRole,
    action: string,
    target: string
  ): void {
    this.state.activityLogs.unshift({
      id: `log-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      userId,
      userName,
      role,
      action,
      target,
      timestamp: new Date().toISOString(),
    });
    if (this.state.activityLogs.length > 200) {
      this.state.activityLogs = this.state.activityLogs.slice(0, 200);
    }
    this.save();
  }
}

export const store = new MediCareStore();
