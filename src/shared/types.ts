export type UserRole = 'patient' | 'doctor' | 'pharmacist' | 'admin';

export type Gender = 'Laki-laki' | 'Perempuan';

export interface FamilyMedicationReminder {
  id: string;
  medicineName: string;
  dosage: string;
  time: string;
  enabled: boolean;
}

export interface FamilyMember {
  id: string;
  userId: string;
  fullName: string;
  relationship: 'Pasangan' | 'Anak' | 'Orang Tua' | 'Saudara';
  birthDate: string;
  gender: Gender;
  bloodType?: string;
  consentGranted?: boolean;
  consentUpdatedAt?: string;
  notes?: string;
  medicationReminders?: FamilyMedicationReminder[];
}

export interface PrivacySettings {
  shareMedicalWithFamily: boolean;
  allowAiHistory: boolean;
  allowPushNotifications: boolean;
  encryptedNotesEnabled: boolean;
}

export interface UserSessionInfo {
  sessionId: string;
  userId: string;
  createdAt: string;
  lastActiveAt: string;
  userAgent: string;
  isCurrent?: boolean;
}

export interface User {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  birthDate: string;
  gender: Gender;
  address: string;
  avatarUrl: string;
  role: UserRole;
  isVerified: boolean;
  twoFactorEnabled: boolean;
  privacyConsentAccepted: boolean;
  bloodType?: string;
  allergies?: string[];
  notificationPreferences?: {
    consultReminder: boolean;
    medsReminder: boolean;
    labUpdates: boolean;
  };
  privacySettings?: PrivacySettings;
  createdAt: string;
}

export interface Specialty {
  id: string;
  name: string;
  slug: string;
  description: string;
  iconName: string;
  doctorCount: number;
}

export interface DoctorScheduleSlot {
  day: string;
  times: string[];
}

export type DoctorStatus = 'Available' | 'Busy' | 'Offline' | 'On Consultation';

export interface Doctor {
  id: string;
  userId?: string;
  fullName: string;
  title: string;
  specialtyId: string;
  specialtyName: string;
  experienceYears: number;
  strNumber: string;
  sipNumber: string;
  hospitalName: string;
  city: string;
  fee: number;
  rating: number;
  reviewCount: number;
  isOnline: boolean;
  status?: DoctorStatus;
  bio: string;
  education: string;
  languages: string[];
  photoUrl: string;
  schedules: DoctorScheduleSlot[];
}

export type ConsultationChannel = 'chat' | 'video' | 'audio';
export type AppointmentStatus =
  | 'Menunggu Konfirmasi'
  | 'Menunggu Pembayaran'
  | 'Terkonfirmasi'
  | 'Berlangsung'
  | 'Selesai'
  | 'Dibatalkan'
  | 'Ditolak';

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  familyMemberId?: string;
  familyMemberName?: string;
  doctorId: string;
  doctorName: string;
  specialtyName: string;
  channel: ConsultationChannel;
  scheduledDate: string;
  scheduledTime: string;
  complaint: string;
  attachmentName?: string;
  fee: number;
  status: AppointmentStatus;
  paymentId?: string;
  cancelReason?: string;
  rejectionReason?: string;
  createdAt: string;
}

export interface Consultation {
  id: string;
  appointmentId: string;
  patientId: string;
  doctorId: string;
  status: 'pending' | 'active' | 'completed' | 'cancelled';
  startedAt: string;
  endedAt?: string;
  doctorSummary?: string;
  diagnosis?: string;
}

export interface ChatMessage {
  id: string;
  consultationId: string;
  senderId: string;
  senderRole: UserRole;
  senderName: string;
  text: string;
  attachmentUrl?: string;
  attachmentType?: 'image' | 'document';
  attachmentName?: string;
  createdAt: string;
}

export interface MedicalRecord {
  id: string;
  patientId: string;
  familyMemberId?: string;
  familyMemberName?: string;
  doctorId: string;
  doctorName: string;
  specialtyName: string;
  consultationId?: string;
  recordType: 'Konsultasi' | 'Diagnosis' | 'Laboratorium' | 'Tindakan Medis' | 'Alergi & Riwayat';
  title: string;
  diagnosis: string;
  symptoms: string[];
  doctorNotes: string;
  encryptedFields?: boolean;
  vitalsSnapshot?: {
    bloodPressure?: string;
    heartRate?: number;
    temperature?: number;
    spo2?: number;
  };
  labResults?: Array<{
    parameter: string;
    value: string;
    unit: string;
    referenceRange: string;
    status: 'Normal' | 'Perhatian' | 'Tinggi';
  }>;
  allergies?: string[];
  chronicConditions?: string[];
  procedures?: string[];
  recordedAt: string;
}

export interface PrescriptionItem {
  medicineId?: string;
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  notes?: string;
}

export interface Prescription {
  id: string;
  patientId: string;
  doctorId: string;
  doctorName: string;
  consultationId?: string;
  diagnosis: string;
  items: PrescriptionItem[];
  status: 'Aktif' | 'Ditebus' | 'Kedaluwarsa';
  validUntil: string;
  issuedAt: string;
}

export interface ReferralLetter {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  specialtyName: string;
  consultationId?: string;
  targetFacility: string;
  targetSpecialty: string;
  reason: string;
  clinicalSummary: string;
  urgency: 'Rutin' | 'Prioritas' | 'Segera';
  validUntil: string;
  issuedAt: string;
}

export interface LabRequest {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  consultationId?: string;
  facilityName: string;
  tests: string[];
  fastingRequired: boolean;
  clinicalIndication: string;
  status: 'Diminta' | 'Terjadwal' | 'Selesai';
  requestedAt: string;
}

export type MedicineCategory =
  | 'Demam & Nyeri'
  | 'Vitamin & Imun'
  | 'Jantung & Hipertensi'
  | 'Kulit & Alergi'
  | 'Pencernaan'
  | 'Antibiotik (Resep)';

export interface DrugInteractionWarning {
  interactsWith: string;
  severity: 'Ringan' | 'Sedang' | 'Berat';
  effect: string;
  source: string;
}

export interface Medicine {
  id: string;
  name: string;
  genericName: string;
  category: MedicineCategory;
  price: number;
  unit: string;
  stock: number;
  isPrescriptionRequired: boolean;
  description: string;
  ingredients?: string[];
  drugInteractions?: DrugInteractionWarning[];
  benefits: string[];
  sideEffects: string[];
  dosageGuide: string;
  manufacturer: string;
  licensedPharmacy: string;
}

export type OrderStatus =
  | 'Menunggu Verifikasi Apoteker'
  | 'Diproses Apotek'
  | 'Dalam Pengiriman'
  | 'Selesai'
  | 'Ditolak';

export interface OrderItem {
  medicineId: string;
  medicineName: string;
  quantity: number;
  price: number;
  isPrescriptionRequired: boolean;
}

export interface Order {
  id: string;
  patientId: string;
  patientName: string;
  items: OrderItem[];
  totalAmount: number;
  shippingAddress: string;
  courier: string;
  trackingCode: string;
  prescriptionId?: string;
  prescriptionFileName?: string;
  prescriptionVerifiedBy?: string;
  status: OrderStatus;
  paymentId: string;
  createdAt: string;
}

export interface HealthMetric {
  id: string;
  patientId: string;
  recordedAt: string;
  systolic?: number;
  diastolic?: number;
  heartRate?: number;
  weightKg?: number;
  heightCm?: number;
  bmi?: number;
  bloodSugarMgDl?: number;
  spo2Percent?: number;
  temperatureC?: number;
  sleepHours?: number;
  sleepQuality?: 'Baik' | 'Cukup' | 'Kurang';
  exerciseMinutes?: number;
  waterMl?: number;
  source: 'Manual' | 'Google Health Connect (Disiapkan)' | 'Apple Health (Disiapkan)';
  notes?: string;
}

export interface HealthGoals {
  targetWeightKg: number;
  dailyWaterMl: number;
  dailyExerciseMinutes: number;
  targetSleepHours: number;
  reminderCheckupTime: string;
  reminderEnabled: boolean;
}

export type FacilityType = 'Rumah Sakit' | 'Puskesmas' | 'Klinik' | 'Laboratorium' | 'Dokter Praktik';

export interface Facility {
  id: string;
  name: string;
  type: FacilityType;
  city: string;
  address: string;
  phone: string;
  rating: number;
  distanceKm: number;
  coordinates: { lat: number; lng: number; mapX: number; mapY: number };
  operatingHours: string;
  services: string[];
  currentQueueCount: number;
  estimatedWaitMinutes: number;
  imageUrl?: string;
}

export interface FacilityBooking {
  id: string;
  facilityId: string;
  facilityName: string;
  facilityType: FacilityType;
  patientId: string;
  patientName: string;
  serviceName: string;
  date: string;
  timeSlot: string;
  queueNumber: string;
  queueStatus: 'Menunggu' | 'Dipanggil' | 'Selesai' | 'Dibatalkan';
  createdAt: string;
}

export type NotificationCategory =
  | 'Appointment'
  | 'Medication'
  | 'Consultation'
  | 'Medical Record'
  | 'Prescription'
  | 'Payment'
  | 'Health Reminder'
  | 'System Update'
  | 'Konsultasi'
  | 'Obat'
  | 'Pemeriksaan'
  | 'Laboratorium'
  | 'Antrean'
  | 'Pesan Dokter';

export interface NotificationItem {
  id: string;
  userId: string;
  category: NotificationCategory;
  title: string;
  message: string;
  isRead: boolean;
  actionTab?: string;
  createdAt: string;
}

export type ArticleCategory =
  | 'Tips Kesehatan'
  | 'Nutrisi'
  | 'Kesehatan Mental'
  | 'Penyakit Umum'
  | 'Kesehatan Anak'
  | 'Kesehatan Ibu'
  | 'Gaya Hidup Sehat'
  | 'Pencegahan Penyakit';

export interface Article {
  id: string;
  title: string;
  category: ArticleCategory;
  authorName: string;
  authorRole: string;
  readMinutes: number;
  publishedAt: string;
  summary: string;
  content: string[];
  imageUrl?: string;
}

export interface Review {
  id: string;
  doctorId: string;
  patientId: string;
  patientName: string;
  appointmentId: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface Payment {
  id: string;
  userId: string;
  referenceType: 'consultation' | 'pharmacy';
  referenceId: string;
  amount: number;
  method: 'Virtual Account BCA' | 'QRIS' | 'GoPay / OVO' | 'Kartu Debit/Kredit';
  status: 'Lunas' | 'Menunggu' | 'Dibatalkan';
  paidAt: string;
}

export interface ActivityLog {
  id: string;
  userId: string;
  userName: string;
  role: UserRole;
  action: string;
  target: string;
  timestamp: string;
}

export type AiHealthMode =
  | 'symptom_checker'
  | 'risk_assessment'
  | 'medical_education'
  | 'health_recommendation'
  | 'medication_info'
  | 'report_summarizer'
  | 'document_reader'
  | 'voice_assistant'
  | 'chat';

export interface AiStructuredAnalysis {
  mode: AiHealthMode;
  complaintsEntered: string;
  summary: string;
  possibleCauses: string[];
  urgencyLevel: 'Rendah' | 'Sedang' | 'Tinggi' | 'Darurat';
  urgencyReason: string;
  nextSteps: string[];
  recommendedSpecialty: string;
  warningNote: string;
  disclaimer: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imagePreview?: string;
  attachmentName?: string;
  isEmergency?: boolean;
  recommendedSpecialty?: string;
  analysis?: AiStructuredAnalysis;
  createdAt: string;
}

export interface RolePermission {
  role: UserRole;
  label: string;
  permissions: string[];
}
