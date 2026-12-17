import type {
  ActivityLog,
  AiChatMessage,
  AiHealthMode,
  AiStructuredAnalysis,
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
  PrivacySettings,
  ReferralLetter,
  Review,
  RolePermission,
  Specialty,
  User,
  UserRole,
  UserSessionInfo,
} from "../shared/types";

let inMemoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export class ApiError extends Error {
  status: number;
  data?: Record<string, unknown>;
  constructor(message: string, status: number, data?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

function resolveApiUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_BASE_URL}${url}`;
}

async function request<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (inMemoryAuthToken) {
    headers["Authorization"] = `Bearer ${inMemoryAuthToken}`;
  }

  const res = await fetch(resolveApiUrl(url), { ...options, headers });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = {};
  }

  if (!res.ok) {
    throw new ApiError(
      (parsed.error as string) || `Terjadi kesalahan (${res.status}).`,
      res.status,
      parsed
    );
  }
  return parsed as T;
}

export interface BootstrapPayload {
  user: User;
  doctorProfile?: Doctor;
  doctorPatients?: User[];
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
  healthGoals: HealthGoals;
  facilities: Facility[];
  facilityBookings: FacilityBooking[];
  notifications: NotificationItem[];
  articles: Article[];
  bookmarkedArticleIds: string[];
  reviews: Review[];
  payments: Payment[];
  familyMembers: FamilyMember[];
  aiHistory: AiChatMessage[];
  userActivityLogs: ActivityLog[];
  sessions: UserSessionInfo[];
  adminData?: {
    users: User[];
    activityLogs: ActivityLog[];
    rolePermissions: RolePermission[];
    analytics: {
      totalUsers: number;
      totalDoctors: number;
      activeDoctors: number;
      totalPatients: number;
      totalConsultations: number;
      todayConsultations: number;
      totalTransactions: number;
      totalRevenue: number;
    };
  };
}

export interface RtcSignalEventDto {
  id: string;
  consultationId: string;
  senderId: string;
  senderRole: UserRole;
  senderName: string;
  type: "offer" | "answer" | "ice" | "peer-join" | "peer-leave" | "media-state";
  payload: Record<string, unknown>;
  ts: number;
}

export const api = {
  getGoogleStatus: () =>
    request<{ configured: boolean; message: string }>("/api/auth/google/status"),

  getStaffStatus: () =>
    request<{ envConfigured: boolean; claimed: boolean; requiresClaim: boolean }>(
      "/api/auth/staff-status"
    ),

  claimStaffPasscode: (passcode: string, role: UserRole) =>
    request<{ token: string; user: User }>("/api/auth/staff-claim", {
      method: "POST",
      body: JSON.stringify({ passcode, role }),
    }),

  staffLogin: (passcode: string, role: UserRole) =>
    request<{ token: string; user: User }>("/api/auth/staff-login", {
      method: "POST",
      body: JSON.stringify({ passcode, role }),
    }),

  demoPatientLogin: () =>
    request<{ token: string; user: User }>("/api/auth/demo-patient", {
      method: "POST",
    }),

  register: (payload: {
    fullName: string;
    email: string;
    phone: string;
    birthDate: string;
    gender: "Laki-laki" | "Perempuan";
    address: string;
    password: string;
    avatarUrl?: string;
  }) =>
    request<{
      requiresOtp: boolean;
      email: string;
      message: string;
      devOtpNotice: string;
    }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  verifyOtp: (email: string, code: string, purpose: "register" | "reset") =>
    request<{ token?: string; user?: User; verified?: boolean; message?: string }>(
      "/api/auth/verify-otp",
      {
        method: "POST",
        body: JSON.stringify({ email, code, purpose }),
      }
    ),

  resendOtp: (email: string, purpose: "register" | "reset") =>
    request<{ message: string; devOtpNotice: string }>("/api/auth/resend-otp", {
      method: "POST",
      body: JSON.stringify({ email, purpose }),
    }),

  login: (email: string, password: string) =>
    request<{ token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  forgotPassword: (email: string) =>
    request<{ message: string; devOtpNotice: string }>("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  resetPassword: (email: string, code: string, newPassword: string) =>
    request<{ ok: boolean; message: string }>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ email, code, newPassword }),
    }),

  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),

  getSessions: () => request<{ sessions: UserSessionInfo[] }>("/api/auth/sessions"),

  revokeSession: (sessionId: string) =>
    request<{ ok: boolean }>(`/api/auth/sessions/${sessionId}`, { method: "DELETE" }),

  updateProfile: (payload: Partial<User>) =>
    request<{ user: User }>("/api/auth/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  updatePrivacySettings: (payload: Partial<PrivacySettings> & { privacyConsentAccepted?: boolean }) =>
    request<{ user: User }>("/api/auth/privacy", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteAccount: (currentPassword: string) =>
    request<{ ok: boolean; message: string }>("/api/auth/account", {
      method: "DELETE",
      body: JSON.stringify({ currentPassword }),
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean; message: string }>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  bootstrap: () => request<BootstrapPayload>("/api/bootstrap"),

  addFamilyMember: (
    payload: Omit<FamilyMember, "id" | "userId" | "medicationReminders">
  ) =>
    request<{ member: FamilyMember }>("/api/family-members", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateFamilyMember: (id: string, payload: Partial<FamilyMember>) =>
    request<{ member: FamilyMember }>(`/api/family-members/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  getFamilyMemberRecords: (id: string) =>
    request<{ member: FamilyMember; records: MedicalRecord[] }>(
      `/api/family-members/${id}/records`
    ),

  deleteFamilyMember: (id: string) =>
    request<{ ok: boolean }>(`/api/family-members/${id}`, { method: "DELETE" }),

  createAppointment: (payload: {
    doctorId: string;
    channel: "chat" | "video" | "audio";
    scheduledDate: string;
    scheduledTime: string;
    complaint: string;
    attachmentName?: string;
    paymentMethod: string;
    familyMemberId?: string;
    requestApproval?: boolean;
  }) =>
    request<{
      appointment: Appointment;
      consultation: Consultation;
      payment: Payment;
      welcomeMsg: ChatMessage;
      notification: NotificationItem;
    }>("/api/appointments", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateAppointmentStatus: (id: string, status: Appointment["status"], cancelReason?: string) =>
    request<{ appointment: Appointment }>(`/api/appointments/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status, cancelReason }),
    }),

  respondAppointmentDoctor: (id: string, action: "accept" | "reject", reason?: string) =>
    request<{ appointment: Appointment }>(`/api/doctor/appointments/${id}/respond`, {
      method: "POST",
      body: JSON.stringify({ action, reason }),
    }),

  sendConsultationMessage: (
    consultationId: string,
    payload: {
      text: string;
      attachmentName?: string;
      attachmentUrl?: string;
      attachmentType?: "image" | "document";
    }
  ) =>
    request<{ message: ChatMessage }>(`/api/consultations/${consultationId}/messages`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  sendRtcSignal: (
    consultationId: string,
    type: RtcSignalEventDto["type"],
    payload: Record<string, unknown> = {}
  ) =>
    request<{ signal: RtcSignalEventDto }>(`/api/rtc/${consultationId}/signal`, {
      method: "POST",
      body: JSON.stringify({ type, payload }),
    }),

  getRtcSignals: (consultationId: string, since = 0) =>
    request<{
      signals: RtcSignalEventDto[];
      peerCount: number;
      remotePeerActive: boolean;
      turnConfigured: boolean;
      serverTimestamp: number;
    }>(`/api/rtc/${consultationId}/signals?since=${since}`),

  leaveRtcSession: (consultationId: string) =>
    request<{ ok: boolean }>(`/api/rtc/${consultationId}/session`, {
      method: "DELETE",
    }),

  completeConsultationDoctor: (
    consultationId: string,
    payload: {
      diagnosis: string;
      doctorNotes: string;
      symptoms: string[];
      prescriptionItems?: Array<{
        medicineId?: string;
        medicineName: string;
        dosage: string;
        frequency: string;
        duration: string;
        notes?: string;
      }>;
    }
  ) =>
    request<{
      consultation: Consultation;
      medicalRecord: MedicalRecord;
      prescription?: Prescription;
    }>(`/api/doctor/consultations/${consultationId}/complete`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createDoctorPrescription: (payload: {
    patientId: string;
    consultationId?: string;
    diagnosis: string;
    validDays?: number;
    items: Array<{
      medicineId?: string;
      medicineName: string;
      dosage: string;
      frequency: string;
      duration: string;
      notes?: string;
    }>;
  }) =>
    request<{ prescription: Prescription }>("/api/doctor/prescriptions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createDoctorReferral: (payload: {
    patientId: string;
    consultationId?: string;
    targetFacility: string;
    targetSpecialty: string;
    reason: string;
    clinicalSummary?: string;
    urgency: "Rutin" | "Prioritas" | "Segera";
  }) =>
    request<{ referral: ReferralLetter }>("/api/doctor/referrals", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createDoctorLabRequest: (payload: {
    patientId: string;
    consultationId?: string;
    facilityName: string;
    tests: string[];
    fastingRequired: boolean;
    clinicalIndication: string;
  }) =>
    request<{ labRequest: LabRequest }>("/api/doctor/lab-requests", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateDoctorStatus: (payload: {
    doctorId?: string;
    isOnline?: boolean;
    status?: DoctorStatus;
    schedules?: Doctor["schedules"];
    bio?: string;
    hospitalName?: string;
    city?: string;
    fee?: number;
  }) =>
    request<{ doctor: Doctor }>("/api/doctor/profile-status", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  submitReview: (payload: { appointmentId: string; rating: number; comment: string }) =>
    request<{ review: Review; doctor: Doctor }>("/api/reviews", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createOrder: (payload: {
    items: Array<{ medicineId: string; quantity: number }>;
    shippingAddress: string;
    courier: string;
    paymentMethod: string;
    prescriptionId?: string;
    prescriptionFileName?: string;
  }) =>
    request<{ order: Order; payment: Payment }>("/api/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateOrderStatus: (orderId: string, status: Order["status"]) =>
    request<{ order: Order }>(`/api/orders/${orderId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),

  logHealthMetric: (payload: Partial<HealthMetric>) =>
    request<{ metric: HealthMetric }>("/api/health-metrics", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateHealthGoals: (payload: HealthGoals) =>
    request<{ healthGoals: HealthGoals }>("/api/health-goals", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  bookFacility: (payload: {
    facilityId: string;
    serviceName: string;
    date: string;
    timeSlot: string;
  }) =>
    request<{ booking: FacilityBooking; facility: Facility }>("/api/facility-bookings", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  markNotificationRead: (id: string) =>
    request<{ notification: NotificationItem }>(`/api/notifications/${id}/read`, {
      method: "PATCH",
    }),

  markAllNotificationsRead: () =>
    request<{ ok: boolean }>("/api/notifications/read-all", { method: "PATCH" }),

  deleteNotification: (id: string) =>
    request<{ ok: boolean }>(`/api/notifications/${id}`, { method: "DELETE" }),

  clearReadNotifications: () =>
    request<{ ok: boolean }>("/api/notifications/read", { method: "DELETE" }),

  toggleArticleBookmark: (id: string) =>
    request<{ bookmarkedArticleIds: string[] }>(`/api/articles/${id}/bookmark`, {
      method: "POST",
    }),

  askAiAssistant: (payload: {
    mode?: AiHealthMode;
    message: string;
    imageBase64?: string;
    imageMimeType?: string;
    audioBase64?: string;
    audioMimeType?: string;
    documentBase64?: string;
    documentMimeType?: string;
    documentName?: string;
  }) =>
    request<{
      userMsg: AiChatMessage;
      assistantMsg: AiChatMessage;
      history: AiChatMessage[];
      aiResult: {
        reply: string;
        isEmergency: boolean;
        emergencyReason: string;
        recommendedSpecialty: string;
        suggestedNextAction: string;
        analysis: AiStructuredAnalysis;
        disclaimer: string;
      };
    }>("/api/ai/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  clearAiHistory: () => request<{ ok: boolean }>("/api/ai/history", { method: "DELETE" }),

  // Admin endpoints
  adminUpdateUserRole: (userId: string, role: UserRole, isVerified?: boolean) =>
    request<{ user: User }>(`/api/admin/users/${userId}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role, isVerified }),
    }),

  adminCreateDoctor: (payload: {
    fullName: string;
    specialtyId: string;
    fee: number;
    hospitalName: string;
    city: string;
    experienceYears: number;
    bio?: string;
  }) =>
    request<{ doctor: Doctor }>("/api/admin/doctors", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  adminCreateSpecialty: (name: string, description: string) =>
    request<{ specialty: Specialty }>("/api/admin/specialties", {
      method: "POST",
      body: JSON.stringify({ name, description }),
    }),

  adminCreateFacility: (payload: {
    name: string;
    type: Facility["type"];
    city: string;
    address: string;
    phone?: string;
    operatingHours?: string;
  }) =>
    request<{ facility: Facility }>("/api/admin/facilities", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  adminCreateMedicine: (payload: Partial<Medicine>) =>
    request<{ medicine: Medicine }>("/api/admin/medicines", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  adminCreateArticle: (payload: {
    title: string;
    category: Article["category"];
    summary: string;
    content: string;
  }) =>
    request<{ article: Article }>("/api/admin/articles", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  adminBroadcastNotification: (payload: {
    title: string;
    message: string;
    category: NotificationItem["category"];
  }) =>
    request<{ sentCount: number }>("/api/admin/notifications/broadcast", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  adminExportCsv: async () => {
    const headers: Record<string, string> = {};
    if (inMemoryAuthToken) {
      headers["Authorization"] = `Bearer ${inMemoryAuthToken}`;
    }
    const res = await fetch(resolveApiUrl("/api/admin/export"), { headers });
    if (!res.ok) {
      throw new ApiError("Gagal mengekspor laporan analitik CSV.", res.status);
    }
    return res.blob();
  },
};
