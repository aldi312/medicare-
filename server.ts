import crypto from "crypto";
import dotenv from "dotenv";
import express, { NextFunction, Request, Response } from "express";
import fs from "fs";
import path from "path";
import { createServer as createViteServer } from "vite";
import { askMedicalAi } from "./server/gemini.ts";
import {
  OtpEmailConfigurationError,
  sendOtpEmail,
} from "./server/otp-email.ts";
import {
  sendOtpAndActivate,
  type OtpEntry,
  type OtpPurpose,
} from "./server/otp-issuance.ts";
import { rejectInvalidNewPassword } from "./server/password-policy.ts";
import {
  canCompleteConsultation,
  canRespondToAppointment,
  canAccessConsultation,
  canReadFamilyMemberRecords,
  canUpdateAppointmentStatus,
  canUpdateOrderStatus,
  doctorHasPatientRelationship,
  getMedicalRecordsForPrincipal,
  getValidDoctorConsultations,
  hasDoctorScheduleConflict,
  isDoctorScheduleSlotValid,
  hasRequiredRole,
  hasValidDigitalPrescription,
  isAppointmentStatus,
  prescriptionHasOutstandingOrder,
} from "./server/security-policy.ts";
import {
  decryptSensitiveText,
  encryptSensitiveText,
  hashPassword,
  ROLE_PERMISSIONS,
  sanitizeUser,
  store,
  StoredUser,
  verifyPassword,
} from "./server/store.ts";
import type {
  AiHealthMode,
  Appointment,
  Article,
  ChatMessage,
  Consultation,
  Doctor,
  DoctorStatus,
  Facility,
  FacilityBooking,
  FamilyMember,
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
  UserRole,
} from "./src/shared/types.ts";

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString("hex");

interface SessionPayload {
  userId: string;
  role: UserRole;
  sessionId?: string;
  exp: number;
}

interface RtcSignalEvent {
  id: string;
  consultationId: string;
  senderId: string;
  senderRole: UserRole;
  senderName: string;
  type: "offer" | "answer" | "ice" | "peer-join" | "peer-leave" | "media-state";
  payload: Record<string, unknown>;
  ts: number;
}

const otpStore = new Map<string, OtpEntry>();
const otpEmailSentNotice = "Kode verifikasi telah dikirim ke alamat email Anda.";
const rtcSignalStore = new Map<string, RtcSignalEvent[]>();
const rateLimitBuckets = new Map<string, number[]>();

async function deliverOtpEmail(
  email: string,
  recipientName: string,
  code: string,
): Promise<boolean> {
  try {
    await sendOtpEmail({ to: email, recipientName, code });
    return true;
  } catch (error) {
    console.error(
      error instanceof OtpEmailConfigurationError
        ? "OTP email delivery unavailable: SMTP configuration is incomplete."
        : "OTP email delivery failed.",
    );
    return false;
  }
}

async function issueOtp(
  email: string,
  recipientName: string,
  purpose: OtpPurpose,
): Promise<boolean> {
  const key = `${purpose}:${email}`;
  return sendOtpAndActivate(
    otpStore,
    key,
    () => {
      const previousCode = otpStore.get(key)?.code;
      let code = String(crypto.randomInt(100000, 999999));
      while (code === previousCode) {
        code = String(crypto.randomInt(100000, 999999));
      }

      return {
        code,
        email,
        purpose,
        expiresAt: Date.now() + 10 * 60_000,
        attempts: 0,
      };
    },
    (entry) => deliverOtpEmail(email, recipientName, entry.code),
  );
}

function createRateLimiter(bucketName: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const key = `${bucketName}:${ip}`;
    const now = Date.now();
    const recent = (rateLimitBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({
        error: "Terlalu banyak permintaan dalam waktu singkat. Silakan tunggu sejenak.",
      });
      return;
    }
    recent.push(now);
    rateLimitBuckets.set(key, recent);
    next();
  };
}

const authLimiter = createRateLimiter("auth", 30, 5 * 60_000);
const aiLimiter = createRateLimiter("ai", 25, 5 * 60_000);
const writeLimiter = createRateLimiter("write", 120, 60_000);

function validateUploadedDataUrl(
  rawUrl: unknown,
  allowedPrefixes: string[],
  maxBytes = 4 * 1024 * 1024
): { valid: boolean; value: string; error?: string } {
  if (typeof rawUrl !== "string" || rawUrl.trim() === "") {
    return { valid: true, value: "" };
  }
  const trimmed = rawUrl.trim();
  const matched = allowedPrefixes.some((p) => trimmed.startsWith(p));
  if (!matched) {
    return {
      valid: false,
      value: "",
      error: "Format file tidak diizinkan. Gunakan PNG, JPG, WEBP, atau PDF yang aman.",
    };
  }
  if (trimmed.includes("image/svg") || trimmed.includes("<script")) {
    return { valid: false, value: "", error: "Konten file ditolak demi keamanan." };
  }
  if (Buffer.byteLength(trimmed, "utf8") > maxBytes) {
    return { valid: false, value: "", error: "Ukuran file melebihi batas maksimum (4 MB)." };
  }
  return { valid: true, value: trimmed };
}

function signToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed.userId || !parsed.role || typeof parsed.exp !== "number") return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authSessionId?: string;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({ error: "Autentikasi diperlukan. Silakan masuk terlebih dahulu." });
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: "Sesi tidak valid atau telah berakhir. Silakan masuk kembali." });
    return;
  }
  const db = store.getState();
  const user = db.users.find((u) => u.id === payload.userId);
  if (!user) {
    res.status(401).json({ error: "Akun pengguna tidak ditemukan." });
    return;
  }
  if (payload.sessionId) {
    const session = db.sessions.find(
      (s) => s.sessionId === payload.sessionId && s.userId === user.id
    );
    if (!session) {
      res.status(401).json({ error: "Sesi telah dicabut atau kedaluwarsa. Silakan masuk kembali." });
      return;
    }
    const nowMs = Date.now();
    if (nowMs - Date.parse(session.lastActiveAt) > 60_000) {
      session.lastActiveAt = new Date(nowMs).toISOString();
    }
    req.authSessionId = payload.sessionId;
  }
  req.authUser = user;
  next();
}

function requireRole(allowed: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: "Autentikasi diperlukan." });
      return;
    }
    if (!hasRequiredRole(req.authUser.role, allowed)) {
      res.status(403).json({
        error: `Akses ditolak. Fitur ini hanya tersedia untuk peran: ${allowed.join(", ")}.`,
      });
      return;
    }
    next();
  };
}

function safeString(val: unknown, maxLen = 500): string {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

function safePositiveNumber(val: unknown, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

function getDoctorForUser(db: ReturnType<typeof store.getState>, user: StoredUser): Doctor | undefined {
  return db.doctors.find((d) => d.userId === user.id);
}


function getAllowedCorsOrigins(): Set<string> {
  const origins = new Set<string>([
    "capacitor://localhost",
    "ionic://localhost",
    "http://localhost",
    "https://localhost",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ]);
  if (process.env.APP_URL) {
    origins.add(process.env.APP_URL.replace(/\/$/, ""));
  }
  if (process.env.ALLOWED_ORIGINS) {
    for (const raw of process.env.ALLOWED_ORIGINS.split(",")) {
      const cleaned = raw.trim().replace(/\/$/, "");
      if (cleaned) origins.add(cleaned);
    }
  }
  return origins;
}

function issueSessionForUser(user: StoredUser, req?: Request) {
  const sessionId = `sess-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const nowIso = new Date().toISOString();
  const db = store.getState();
  db.sessions.unshift({
    sessionId,
    userId: user.id,
    createdAt: nowIso,
    lastActiveAt: nowIso,
    userAgent: safeString(req?.headers["user-agent"] || "Browser Perangkat", 160),
  });
  // Keep latest 40 sessions globally so store stays compact
  if (db.sessions.length > 40) {
    db.sessions = db.sessions.slice(0, 40);
  }
  store.save();

  const token = signToken({
    userId: user.id,
    role: user.role,
    sessionId,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  });
  return { token, user: sanitizeUser(user) };
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  const allowedCorsOrigins = getAllowedCorsOrigins();

  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(self), microphone=(self)");

    const origin = typeof req.headers.origin === "string" ? req.headers.origin.replace(/\/$/, "") : "";
    if (origin && req.path.startsWith("/api/")) {
      const host = req.headers.host || "";
      const isSameOrigin = origin === `http://${host}` || origin === `https://${host}`;
      if (isSameOrigin || allowedCorsOrigins.has(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
      }
      if (req.method === "OPTIONS") {
        res.status(isSameOrigin || allowedCorsOrigins.has(origin) ? 204 : 403).end();
        return;
      }
    }
    next();
  });

  app.use(express.json({ limit: "8mb" }));
  app.use((req, res, next) => {
    if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && req.path.startsWith("/api/")) {
      writeLimiter(req, res, next);
      return;
    }
    next();
  });

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "MediCare+ API", timestamp: new Date().toISOString() });
  });

  // Google OAuth configuration readiness check (honest reporting)
  app.get("/api/auth/google/status", (_req, res) => {
    const configured = Boolean(
      process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_ID.trim().length > 0
    );
    res.json({
      configured,
      message: configured
        ? "Google OAuth siap digunakan."
        : "Integrasi Google Sign-In telah disiapkan, namun GOOGLE_CLIENT_ID belum dikonfigurasi pada environment server.",
    });
  });

  // Staff/Admin passcode bootstrap status
  app.get("/api/auth/staff-status", (_req, res) => {
    const db = store.getState();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    res.json({
      envConfigured: Boolean(envPasscode && envPasscode.length > 0),
      claimed: Boolean(db.staffClaimHash),
      requiresClaim: !envPasscode && !db.staffClaimHash,
    });
  });

  // One-time first-run claim for staff/admin portal when ADMIN_PASSCODE env is unset
  app.post("/api/auth/staff-claim", authLimiter, (req, res) => {
    const db = store.getState();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      res.status(409).json({
        error: "Passcode staf dikelola melalui ADMIN_PASSCODE pada konfigurasi server.",
      });
      return;
    }
    if (db.staffClaimHash) {
      res.status(409).json({
        error: "Passcode staf sudah diklaim sebelumnya. Silakan gunakan form login staf.",
      });
      return;
    }

    const passcode = safeString(req.body?.passcode, 120);
    const targetRole = safeString(req.body?.role, 30) as UserRole;
    if (rejectInvalidNewPassword(passcode, res)) return;
    const validRoles: UserRole[] = ["admin", "doctor", "pharmacist"];
    const chosenRole: UserRole = validRoles.includes(targetRole) ? targetRole : "admin";

    db.staffClaimHash = hashPassword(passcode);
    store.save();

    const targetUser = db.users.find((u) => u.role === chosenRole);
    if (!targetUser) {
      res.status(404).json({ error: "Akun staf untuk peran ini tidak tersedia." });
      return;
    }

    store.addActivity(targetUser.id, targetUser.fullName, targetUser.role, "Klaim Akses Portal Staf", chosenRole);
    res.json(issueSessionForUser(targetUser, req));
  });

  // Verify staff/admin login
  app.post("/api/auth/staff-login", authLimiter, (req, res) => {
    const db = store.getState();
    const passcode = safeString(req.body?.passcode, 120);
    const targetRole = safeString(req.body?.role, 30) as UserRole;
    const validRoles: UserRole[] = ["admin", "doctor", "pharmacist"];
    if (!validRoles.includes(targetRole)) {
      res.status(400).json({ error: "Peran staf tidak valid." });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    let authorized = false;

    if (envPasscode && envPasscode.length > 0) {
      const a = Buffer.from(passcode, "utf8");
      const b = Buffer.from(envPasscode, "utf8");
      authorized = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (db.staffClaimHash) {
      authorized = verifyPassword(passcode, db.staffClaimHash);
    } else {
      res.status(412).json({ error: "Passcode staf belum diatur. Silakan buat passcode awal terlebih dahulu." });
      return;
    }

    if (!authorized) {
      res.status(401).json({ error: "Passcode portal staf tidak sesuai." });
      return;
    }

    const targetUser = db.users.find((u) => u.role === targetRole);
    if (!targetUser) {
      res.status(404).json({ error: "Akun staf tidak ditemukan." });
      return;
    }

    store.addActivity(targetUser.id, targetUser.fullName, targetUser.role, "Masuk Portal Staf", targetRole);
    res.json(issueSessionForUser(targetUser, req));
  });

  // Patient demo explore session (isolated patient account, never grants admin/staff)
  app.post("/api/auth/demo-patient", authLimiter, (req, res) => {
    const patient = store.getState().users.find((u) => u.role === "patient");
    if (!patient) {
      res.status(404).json({ error: "Akun simulasi pasien tidak ditemukan." });
      return;
    }
    store.addActivity(patient.id, patient.fullName, "patient", "Masuk Akun Pasien Simulasi", "Aplikasi Pasien");
    res.json(issueSessionForUser(patient, req));
  });

  // Register new patient account + issue OTP
  app.post("/api/auth/register", authLimiter, async (req, res) => {
    const db = store.getState();
    const fullName = safeString(req.body?.fullName, 140);
    const email = safeString(req.body?.email, 180).toLowerCase();
    const phone = safeString(req.body?.phone, 30);
    const birthDate = safeString(req.body?.birthDate, 20);
    const gender = req.body?.gender === "Laki-laki" ? "Laki-laki" : "Perempuan";
    const address = safeString(req.body?.address, 300);
    const password = safeString(req.body?.password, 120);
    const avatarCheck = validateUploadedDataUrl(
      req.body?.avatarUrl,
      ["data:image/png;base64,", "data:image/jpeg;base64,", "data:image/webp;base64,"],
      2 * 1024 * 1024
    );
    if (!avatarCheck.valid) {
      res.status(400).json({ error: avatarCheck.error });
      return;
    }

    if (!fullName || !email || !phone || !birthDate || !address) {
      res.status(400).json({
        error: "Semua data wajib diisi lengkap.",
      });
      return;
    }
    if (rejectInvalidNewPassword(password, res)) return;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: "Format email tidak valid." });
      return;
    }

    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: "Email sudah terdaftar. Silakan masuk atau gunakan email lain." });
      return;
    }

    const newUser: StoredUser = {
      id: `usr-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      fullName,
      email,
      phone,
      birthDate,
      gender,
      address,
      avatarUrl: avatarCheck.value,
      role: "patient",
      isVerified: false,
      twoFactorEnabled: false,
      privacyConsentAccepted: true,
      allergies: [],
      privacySettings: {
        shareMedicalWithFamily: true,
        allowAiHistory: true,
        allowPushNotifications: false,
        encryptedNotesEnabled: true,
      },
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(password),
    };

    db.users.push(newUser);
    db.healthGoalsByUser[newUser.id] = {
      targetWeightKg: 60,
      dailyWaterMl: 2000,
      dailyExerciseMinutes: 30,
      targetSleepHours: 7.5,
      reminderCheckupTime: "08:00",
      reminderEnabled: true,
    };
    db.notifications.unshift({
      id: `notif-${Date.now()}`,
      userId: newUser.id,
      category: "System Update",
      title: "Selamat Datang di MediCare+",
      message: "Lengkapi profil kesehatan Anda dan mulai catat metrik vital harian secara rutin.",
      isRead: false,
      actionTab: "tracker",
      createdAt: new Date().toISOString(),
    });
    store.save();

    if (!(await issueOtp(email, fullName, "register"))) {
      res.status(503).json({
        error: "Akun dibuat, tetapi email verifikasi belum dapat dikirim. Coba masuk untuk meminta kode baru.",
      });
      return;
    }

    res.status(201).json({
      requiresOtp: true,
      email,
      message: "Registrasi berhasil. Masukkan kode OTP 6 digit untuk verifikasi akun.",
      devOtpNotice: otpEmailSentNotice,
    });
  });

  // Verify OTP (register or reset)
  app.post("/api/auth/verify-otp", authLimiter, (req, res) => {
    const email = safeString(req.body?.email, 180).toLowerCase();
    const code = safeString(req.body?.code, 10);
    const purpose = req.body?.purpose === "reset" ? "reset" : "register";

    const key = `${purpose}:${email}`;
    const entry = otpStore.get(key);
    if (!entry) {
      res.status(400).json({ error: "Kode OTP tidak ditemukan atau sudah kedaluwarsa." });
      return;
    }
    if (Date.now() > entry.expiresAt) {
      otpStore.delete(key);
      res.status(400).json({ error: "Kode OTP telah kedaluwarsa. Silakan kirim ulang kode baru." });
      return;
    }
    entry.attempts += 1;
    if (entry.attempts > 5) {
      otpStore.delete(key);
      res.status(429).json({ error: "Terlalu banyak percobaan OTP. Silakan minta kode baru." });
      return;
    }
    if (entry.code !== code) {
      res.status(400).json({ error: "Kode OTP tidak sesuai. Periksa kembali 6 digit angka." });
      return;
    }

    if (purpose === "register") {
      otpStore.delete(key);
      const db = store.getState();
      const user = db.users.find((u) => u.email.toLowerCase() === email);
      if (!user) {
        res.status(404).json({ error: "Akun tidak ditemukan." });
        return;
      }
      user.isVerified = true;
      store.save();
      store.addActivity(user.id, user.fullName, user.role, "Verifikasi Akun OTP", email);
      res.json(issueSessionForUser(user, req));
      return;
    }

    res.json({ verified: true, message: "OTP terverifikasi. Silakan atur kata sandi baru Anda." });
  });

  // Resend OTP
  app.post("/api/auth/resend-otp", authLimiter, async (req, res) => {
    const email = safeString(req.body?.email, 180).toLowerCase();
    const purpose = req.body?.purpose === "reset" ? "reset" : "register";
    const user = store.getState().users.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      res.status(404).json({ error: "Email tidak terdaftar." });
      return;
    }
    if (!(await issueOtp(email, user.fullName, purpose))) {
      res.status(503).json({
        error: "Email verifikasi belum dapat dikirim. Silakan coba lagi nanti.",
      });
      return;
    }
    res.json({
      message: "Kode OTP baru telah dibuat.",
      devOtpNotice: otpEmailSentNotice,
    });
  });

  // Login email + password
  app.post("/api/auth/login", authLimiter, async (req, res) => {
    const email = safeString(req.body?.email, 180).toLowerCase();
    const password = safeString(req.body?.password, 120);
    if (!email || !password) {
      res.status(400).json({ error: "Email dan kata sandi wajib diisi." });
      return;
    }

    const user = store.getState().users.find((u) => u.email.toLowerCase() === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: "Email atau kata sandi salah." });
      return;
    }

    if (!user.isVerified) {
      if (!(await issueOtp(email, user.fullName, "register"))) {
        res.status(503).json({
          error: "Email verifikasi belum dapat dikirim. Silakan coba lagi nanti.",
        });
        return;
      }
      res.status(403).json({
        requiresOtp: true,
        email,
        error: "Akun belum terverifikasi OTP.",
        devOtpNotice: otpEmailSentNotice,
      });
      return;
    }

    store.addActivity(user.id, user.fullName, user.role, "Login Email & Password", email);
    res.json(issueSessionForUser(user, req));
  });

  // Forgot password -> send OTP
  app.post("/api/auth/forgot-password", authLimiter, async (req, res) => {
    const email = safeString(req.body?.email, 180).toLowerCase();
    const user = store.getState().users.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      res.status(404).json({ error: "Email tidak terdaftar dalam sistem MediCare+." });
      return;
    }
    if (!(await issueOtp(email, user.fullName, "reset"))) {
      res.status(503).json({
        error: "Email pemulihan belum dapat dikirim. Silakan coba lagi nanti.",
      });
      return;
    }
    res.json({
      message: "Kode OTP pemulihan kata sandi telah dikirim.",
      devOtpNotice: otpEmailSentNotice,
    });
  });

  // Reset password with OTP (brute-force protected + revokes old sessions)
  app.post("/api/auth/reset-password", authLimiter, (req, res) => {
    const email = safeString(req.body?.email, 180).toLowerCase();
    const code = safeString(req.body?.code, 10);
    const newPassword = safeString(req.body?.newPassword, 120);

    if (rejectInvalidNewPassword(newPassword, res)) return;
    const key = `reset:${email}`;
    const entry = otpStore.get(key);
    if (!entry) {
      res.status(400).json({ error: "Kode OTP pemulihan tidak ditemukan atau sudah kedaluwarsa." });
      return;
    }
    if (Date.now() > entry.expiresAt) {
      otpStore.delete(key);
      res.status(400).json({ error: "Kode OTP pemulihan telah kedaluwarsa. Silakan minta kode baru." });
      return;
    }
    entry.attempts += 1;
    if (entry.attempts > 5) {
      otpStore.delete(key);
      res.status(429).json({ error: "Terlalu banyak percobaan OTP pemulihan. Silakan minta kode baru." });
      return;
    }
    if (entry.code !== code) {
      res.status(400).json({ error: "Kode OTP pemulihan tidak valid." });
      return;
    }

    const db = store.getState();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      res.status(404).json({ error: "Akun tidak ditemukan." });
      return;
    }

    user.passwordHash = hashPassword(newPassword);
    db.sessions = db.sessions.filter((s) => s.userId !== user.id);
    otpStore.delete(key);
    store.save();
    store.addActivity(user.id, user.fullName, user.role, "Reset Kata Sandi Berhasil", email);
    res.json({ ok: true, message: "Kata sandi berhasil diperbarui. Silakan masuk kembali." });
  });

  app.post("/api/auth/logout", requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const db = store.getState();
    if (req.authSessionId) {
      db.sessions = db.sessions.filter((s) => s.sessionId !== req.authSessionId);
      store.save();
    }
    store.addActivity(user.id, user.fullName, user.role, "Logout Sesi", user.email);
    res.json({ ok: true });
  });

  app.get("/api/auth/me", requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: sanitizeUser(req.authUser!) });
  });

  // Active sessions & revocation
  app.get("/api/auth/sessions", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const sessions = db.sessions
      .filter((s) => s.userId === user.id)
      .map((s) => ({
        ...s,
        isCurrent: s.sessionId === req.authSessionId,
      }));
    res.json({ sessions });
  });

  app.delete("/api/auth/sessions/:sessionId", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const targetId = req.params.sessionId;
    const idx = db.sessions.findIndex(
      (s) => s.sessionId === targetId && (s.userId === user.id || user.role === "admin")
    );
    if (idx === -1) {
      res.status(404).json({ error: "Sesi tidak ditemukan." });
      return;
    }
    db.sessions.splice(idx, 1);
    store.save();
    store.addActivity(user.id, user.fullName, user.role, "Cabut Sesi Perangkat", targetId);
    res.json({ ok: true });
  });

  // Update Profile & Security settings
  app.patch("/api/auth/profile", requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const fullName = safeString(req.body?.fullName, 140);
    const phone = safeString(req.body?.phone, 30);
    const birthDate = safeString(req.body?.birthDate, 20);
    const address = safeString(req.body?.address, 300);
    const bloodType = safeString(req.body?.bloodType, 5);

    if (req.body?.avatarUrl !== undefined) {
      const avatarCheck = validateUploadedDataUrl(
        req.body.avatarUrl,
        ["data:image/png;base64,", "data:image/jpeg;base64,", "data:image/webp;base64,"],
        2 * 1024 * 1024
      );
      if (!avatarCheck.valid) {
        res.status(400).json({ error: avatarCheck.error });
        return;
      }
      user.avatarUrl = avatarCheck.value;
    }

    if (fullName) user.fullName = fullName;
    if (phone) user.phone = phone;
    if (birthDate) user.birthDate = birthDate;
    if (address) user.address = address;
    if (bloodType) user.bloodType = bloodType;
    if (req.body?.gender === "Laki-laki" || req.body?.gender === "Perempuan") {
      user.gender = req.body.gender;
    }
    if (typeof req.body?.twoFactorEnabled === "boolean") {
      user.twoFactorEnabled = req.body.twoFactorEnabled;
    }
    if (typeof req.body?.privacyConsentAccepted === "boolean") {
      user.privacyConsentAccepted = req.body.privacyConsentAccepted;
    }
    if (Array.isArray(req.body?.allergies)) {
      user.allergies = req.body.allergies.map((x: unknown) => safeString(x, 80)).filter(Boolean);
    }
    if (req.body?.notificationPreferences && typeof req.body.notificationPreferences === "object") {
      user.notificationPreferences = {
        consultReminder: Boolean(req.body.notificationPreferences.consultReminder),
        medsReminder: Boolean(req.body.notificationPreferences.medsReminder),
        labUpdates: Boolean(req.body.notificationPreferences.labUpdates),
      };
    }

    store.save();
    store.addActivity(user.id, user.fullName, user.role, "Pembaruan Profil Pengguna", user.email);
    res.json({ user: sanitizeUser(user) });
  });

  // Privacy & Consent preferences
  app.patch("/api/auth/privacy", requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (typeof req.body?.privacyConsentAccepted === "boolean") {
      user.privacyConsentAccepted = req.body.privacyConsentAccepted;
    }
    const cur = user.privacySettings ?? {
      shareMedicalWithFamily: true,
      allowAiHistory: true,
      allowPushNotifications: false,
      encryptedNotesEnabled: true,
    };
    user.privacySettings = {
      shareMedicalWithFamily:
        typeof req.body?.shareMedicalWithFamily === "boolean"
          ? req.body.shareMedicalWithFamily
          : cur.shareMedicalWithFamily,
      allowAiHistory:
        typeof req.body?.allowAiHistory === "boolean"
          ? req.body.allowAiHistory
          : cur.allowAiHistory,
      allowPushNotifications:
        typeof req.body?.allowPushNotifications === "boolean"
          ? req.body.allowPushNotifications
          : cur.allowPushNotifications,
      encryptedNotesEnabled:
        typeof req.body?.encryptedNotesEnabled === "boolean"
          ? req.body.encryptedNotesEnabled
          : cur.encryptedNotesEnabled,
    };
    store.save();
    store.addActivity(user.id, user.fullName, user.role, "Pembaruan Pengaturan Privasi", user.email);
    res.json({ user: sanitizeUser(user) });
  });

  // Account deletion with password verification
  app.delete("/api/auth/account", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const currentPassword = safeString(req.body?.currentPassword, 120);

    if (!verifyPassword(currentPassword, user.passwordHash)) {
      res.status(400).json({ error: "Kata sandi konfirmasi tidak sesuai." });
      return;
    }
    if (user.role === "admin" && db.users.filter((u) => u.role === "admin").length <= 1) {
      res.status(409).json({
        error: "Akun administrator terakhir tidak dapat dihapus untuk menjaga akses sistem.",
      });
      return;
    }

    const uid = user.id;
    const email = user.email;
    db.sessions = db.sessions.filter((s) => s.userId !== uid);
    db.familyMembers = db.familyMembers.filter((f) => f.userId !== uid);
    db.notifications = db.notifications.filter((n) => n.userId !== uid);
    db.healthMetrics = db.healthMetrics.filter((h) => h.patientId !== uid);
    db.facilityBookings = db.facilityBookings.filter((fb) => fb.patientId !== uid);
    delete db.healthGoalsByUser[uid];
    delete db.bookmarkedArticlesByUser[uid];
    delete db.aiHistoryByUser[uid];
    db.users = db.users.filter((u) => u.id !== uid);
    store.save();
    store.addActivity(uid, "Akun Dihapus", user.role, "Hapus Akun Mandiri", email);
    res.json({ ok: true, message: "Akun Anda telah dihapus dari sistem MediCare+." });
  });

  app.post("/api/auth/change-password", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const currentPassword = safeString(req.body?.currentPassword, 120);
    const newPassword = safeString(req.body?.newPassword, 120);
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      res.status(400).json({ error: "Kata sandi saat ini tidak sesuai." });
      return;
    }
    if (rejectInvalidNewPassword(newPassword, res)) return;
    user.passwordHash = hashPassword(newPassword);
    db.sessions = db.sessions.filter(
      (s) => s.userId !== user.id || s.sessionId === req.authSessionId
    );
    store.save();
    store.addActivity(user.id, user.fullName, user.role, "Ubah Kata Sandi Akun", user.email);
    res.json({ ok: true, message: "Kata sandi berhasil diperbarui." });
  });

  // Bootstrap endpoint scoped strictly to authenticated user & role
  app.get("/api/bootstrap", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const isAdmin = user.role === "admin";
    const isDoctor = user.role === "doctor";
    const isPharmacist = user.role === "pharmacist";

    const doctorProfile = isDoctor ? getDoctorForUser(db, user) : undefined;

    const appointments = isAdmin
      ? db.appointments
      : isDoctor && doctorProfile
        ? db.appointments.filter((a) => a.doctorId === doctorProfile.id)
        : db.appointments.filter((a) => a.patientId === user.id);

    const doctorCareConsultations =
      isDoctor && doctorProfile
        ? getValidDoctorConsultations(db, doctorProfile.id)
        : [];
    const consultations = isDoctor && doctorProfile
        ? doctorCareConsultations
        : isAdmin
          ? []
          : db.consultations.filter(
              (c) => c.patientId === user.id && c.status !== "pending",
            );

    const allowedConsultationIds = new Set(consultations.map((c) => c.id));
    const chatMessages = isAdmin
      ? []
      : db.chatMessages.filter((m) => allowedConsultationIds.has(m.consultationId));

    const familyMembers = db.familyMembers.filter((f) => f.userId === user.id);

    const doctorPatientIds = new Set(doctorCareConsultations.map((c) => c.patientId));
    const medicalRecords = getMedicalRecordsForPrincipal(
      db,
      user,
      doctorProfile?.id,
    ).map((r) => ({
      ...r,
      doctorNotes: decryptSensitiveText(r.doctorNotes),
    }));

    const orders = isAdmin || isPharmacist
      ? db.orders
      : db.orders.filter((o) => o.patientId === user.id);

    const prescriptions =
      user.role === "patient"
        ? db.prescriptions.filter((p) => p.patientId === user.id)
        : isDoctor && doctorProfile
          ? db.prescriptions.filter(
              (p) =>
                p.doctorId === doctorProfile.id &&
                doctorHasPatientRelationship(
                  db,
                  doctorProfile.id,
                  p.patientId,
                  p.consultationId,
                ),
            )
          : isPharmacist
            ? db.prescriptions.filter((p) =>
                orders.some((order) => order.prescriptionId === p.id),
              )
            : [];

    const referralLetters =
      user.role === "patient"
        ? db.referralLetters.filter((r) => r.patientId === user.id)
        : isDoctor && doctorProfile
          ? db.referralLetters.filter(
              (r) =>
                r.doctorId === doctorProfile.id &&
                doctorHasPatientRelationship(
                  db,
                  doctorProfile.id,
                  r.patientId,
                  r.consultationId,
                ),
            )
          : [];

    const labRequests =
      user.role === "patient"
        ? db.labRequests.filter((l) => l.patientId === user.id)
        : isDoctor && doctorProfile
          ? db.labRequests.filter(
              (l) =>
                l.doctorId === doctorProfile.id &&
                doctorHasPatientRelationship(
                  db,
                  doctorProfile.id,
                  l.patientId,
                  l.consultationId,
                ),
            )
          : [];

    const healthMetrics = db.healthMetrics.filter((h) => h.patientId === user.id);
    const healthGoals = db.healthGoalsByUser[user.id] ?? {
      targetWeightKg: 60,
      dailyWaterMl: 2000,
      dailyExerciseMinutes: 30,
      targetSleepHours: 7.5,
      reminderCheckupTime: "08:00",
      reminderEnabled: true,
    };

    const facilityBookings = isAdmin
      ? db.facilityBookings
      : db.facilityBookings.filter((f) => f.patientId === user.id);

    const notifications = isAdmin
      ? db.notifications
      : db.notifications.filter((n) => n.userId === user.id);

    const bookmarkedArticleIds = db.bookmarkedArticlesByUser[user.id] ?? [];
    const aiHistory = db.aiHistoryByUser[user.id] ?? [];
    const payments = isAdmin
      ? db.payments
      : db.payments.filter((p) => p.userId === user.id);

    const userActivityLogs = db.activityLogs.filter((l) => l.userId === user.id).slice(0, 30);
    const sessions = db.sessions
      .filter((s) => s.userId === user.id)
      .map((s) => ({ ...s, isCurrent: s.sessionId === req.authSessionId }));

    const doctorPatients =
      isDoctor && doctorProfile
        ? Array.from(doctorPatientIds)
            .map((pid) => db.users.find((u) => u.id === pid))
            .filter((u): u is StoredUser => Boolean(u))
            .map((u) => sanitizeUser(u))
        : undefined;

    const todayStr = new Date().toISOString().slice(0, 10);

    res.json({
      user: sanitizeUser(user),
      doctorProfile,
      doctorPatients,
      specialties: db.specialties,
      doctors: db.doctors,
      appointments,
      consultations,
      chatMessages,
      medicalRecords,
      prescriptions,
      referralLetters,
      labRequests,
      medicines: db.medicines,
      orders,
      healthMetrics,
      healthGoals,
      facilities: db.facilities,
      facilityBookings,
      notifications,
      articles: db.articles,
      bookmarkedArticleIds,
      reviews: db.reviews,
      payments,
      familyMembers,
      aiHistory,
      userActivityLogs,
      sessions,
      adminData: isAdmin
        ? {
            users: db.users.map(sanitizeUser),
            activityLogs: db.activityLogs,
            rolePermissions: ROLE_PERMISSIONS,
            analytics: {
              totalUsers: db.users.length,
              totalDoctors: db.doctors.length,
              activeDoctors: db.doctors.filter((d) => d.isOnline).length,
              totalPatients: db.users.filter((u) => u.role === "patient").length,
              totalConsultations: db.appointments.length,
              todayConsultations: db.appointments.filter((a) => a.scheduledDate === todayStr).length,
              totalTransactions: db.payments.length,
              totalRevenue: db.payments
                .filter((p) => p.status === "Lunas")
                .reduce((acc, p) => acc + p.amount, 0),
            },
          }
        : undefined,
    });
  });

  // Family members CRUD + Consent-protected records
  app.post("/api/family-members", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const fullName = safeString(req.body?.fullName, 120);
    const birthDate = safeString(req.body?.birthDate, 20);
    const relationship = req.body?.relationship;
    const gender = req.body?.gender === "Laki-laki" ? "Laki-laki" : "Perempuan";
    const bloodType = safeString(req.body?.bloodType, 5);
    const notes = safeString(req.body?.notes, 240);
    const consentGranted = Boolean(req.body?.consentGranted);

    if (!fullName || !birthDate) {
      res.status(400).json({ error: "Nama dan tanggal lahir anggota keluarga wajib diisi." });
      return;
    }

    const member: FamilyMember = {
      id: `fam-${Date.now()}`,
      userId: user.id,
      fullName,
      relationship: ["Pasangan", "Anak", "Orang Tua", "Saudara"].includes(relationship)
        ? relationship
        : ("Saudara" as FamilyMember["relationship"]),
      birthDate,
      gender,
      bloodType,
      consentGranted,
      consentUpdatedAt: new Date().toISOString(),
      notes: notes || undefined,
      medicationReminders: [],
    };
    db.familyMembers.push(member);
    store.save();
    store.addActivity(user.id, user.fullName, user.role, "Tambah Profil Keluarga", fullName);
    res.status(201).json({ member });
  });

  app.patch("/api/family-members/:id", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const member = db.familyMembers.find(
      (f) => f.id === req.params.id && f.userId === user.id
    );
    if (!member) {
      res.status(404).json({ error: "Data anggota keluarga tidak ditemukan." });
      return;
    }
    const fullName = safeString(req.body?.fullName, 120);
    const birthDate = safeString(req.body?.birthDate, 20);
    const bloodType = safeString(req.body?.bloodType, 5);
    const notes = safeString(req.body?.notes, 240);

    if (fullName) member.fullName = fullName;
    if (birthDate) member.birthDate = birthDate;
    if (bloodType) member.bloodType = bloodType;
    if (req.body?.notes !== undefined) member.notes = notes;
    if (["Pasangan", "Anak", "Orang Tua", "Saudara"].includes(req.body?.relationship)) {
      member.relationship = req.body.relationship;
    }
    if (req.body?.gender === "Laki-laki" || req.body?.gender === "Perempuan") {
      member.gender = req.body.gender;
    }
    if (typeof req.body?.consentGranted === "boolean") {
      member.consentGranted = req.body.consentGranted;
      member.consentUpdatedAt = new Date().toISOString();
    }
    if (Array.isArray(req.body?.medicationReminders)) {
      member.medicationReminders = req.body.medicationReminders
        .slice(0, 15)
        .map((r: Record<string, unknown>) => ({
          id: safeString(r.id, 60) || `frem-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
          medicineName: safeString(r.medicineName, 120),
          dosage: safeString(r.dosage, 60),
          time: safeString(r.time, 10) || "08:00",
          enabled: Boolean(r.enabled),
        }))
        .filter((r: { medicineName: string }) => r.medicineName.length > 0);
    }

    store.save();
    store.addActivity(user.id, user.fullName, user.role, "Perbarui Profil Keluarga", member.fullName);
    res.json({ member });
  });

  app.get("/api/family-members/:id/records", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const member = db.familyMembers.find((f) => f.id === req.params.id);
    if (!member) {
      res.status(404).json({ error: "Data anggota keluarga tidak ditemukan." });
      return;
    }
    if (!canReadFamilyMemberRecords(member, user)) {
      if (member.userId !== user.id || user.role !== "patient") {
        res.status(404).json({ error: "Data anggota keluarga tidak ditemukan." });
        return;
      }
      res.status(403).json({
        error:
          "Akses rekam medis ditolak. Anggota keluarga belum memberikan izin persetujuan (consent) berbagi data medis.",
      });
      return;
    }
    const records = db.medicalRecords
      .filter((r) => r.familyMemberId === member.id && r.patientId === member.userId)
      .map((r) => ({ ...r, doctorNotes: decryptSensitiveText(r.doctorNotes) }));
    res.json({ member, records });
  });

  app.delete("/api/family-members/:id", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const idx = db.familyMembers.findIndex(
      (f) => f.id === req.params.id && f.userId === user.id
    );
    if (idx === -1) {
      res.status(404).json({ error: "Data keluarga tidak ditemukan." });
      return;
    }
    db.familyMembers.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  // Book appointment & create consultation + payment (supports family booking & doctor confirmation)
  app.post(
    "/api/appointments",
    requireAuth,
    requireRole(["patient"]),
    (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const doctorId = safeString(req.body?.doctorId, 60);
    const channel = ["chat", "video", "audio"].includes(req.body?.channel)
      ? req.body.channel
      : "chat";
    const scheduledDate = safeString(req.body?.scheduledDate, 20);
    const scheduledTime = safeString(req.body?.scheduledTime, 20);
    const complaint = safeString(req.body?.complaint, 1000);
    const attachmentName = safeString(req.body?.attachmentName, 160);
    const paymentMethod = safeString(req.body?.paymentMethod, 60) || "QRIS";
    const familyMemberId = safeString(req.body?.familyMemberId, 60);
    const requestApproval = Boolean(req.body?.requestApproval);

    const doctor = db.doctors.find((d) => d.id === doctorId);
    if (!doctor) {
      res.status(404).json({ error: "Dokter tidak ditemukan." });
      return;
    }
    if (!scheduledDate || !scheduledTime || !complaint) {
      res.status(400).json({ error: "Tanggal, jam, dan keluhan wajib diisi." });
      return;
    }
    if (
      !isDoctorScheduleSlotValid(
        doctor.schedules,
        scheduledDate,
        scheduledTime,
      )
    ) {
      res.status(409).json({
        error: "Tanggal atau jam konsultasi tidak sesuai dengan jadwal praktik dokter.",
      });
      return;
    }
    if (
      hasDoctorScheduleConflict(
        db.appointments,
        doctor.id,
        scheduledDate,
        scheduledTime,
      )
    ) {
      res.status(409).json({
        error: "Slot konsultasi Dokter pada tanggal dan jam tersebut sudah tidak tersedia.",
      });
      return;
    }

    let familyMemberName: string | undefined;
    if (familyMemberId) {
      const fm = db.familyMembers.find((f) => f.id === familyMemberId && f.userId === user.id);
      if (!fm) {
        res.status(404).json({ error: "Profil anggota keluarga tidak ditemukan." });
        return;
      }
      familyMemberName = fm.fullName;
    }

    const aptId = `apt-${Date.now()}`;
    const payId = `pay-${Date.now()}`;
    const consId = `cons-${Date.now()}`;

    const payment: Payment = {
      id: payId,
      userId: user.id,
      referenceType: "consultation",
      referenceId: aptId,
      amount: doctor.fee,
      method: paymentMethod as Payment["method"],
      status: "Lunas",
      paidAt: new Date().toISOString(),
    };

    const appointment: Appointment = {
      id: aptId,
      patientId: user.id,
      patientName: user.fullName,
      familyMemberId: familyMemberId || undefined,
      familyMemberName,
      doctorId: doctor.id,
      doctorName: doctor.fullName,
      specialtyName: doctor.specialtyName,
      channel,
      scheduledDate,
      scheduledTime,
      complaint,
      attachmentName: attachmentName || undefined,
      fee: doctor.fee,
      status: requestApproval ? "Menunggu Konfirmasi" : "Terkonfirmasi",
      paymentId: payId,
      createdAt: new Date().toISOString(),
    };

    const consultation: Consultation = {
      id: consId,
      appointmentId: aptId,
      patientId: user.id,
      doctorId: doctor.id,
      status: requestApproval ? "pending" : "active",
      startedAt: new Date().toISOString(),
    };

    const welcomeMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      consultationId: consId,
      senderId: doctor.userId ?? doctor.id,
      senderRole: "doctor",
      senderName: doctor.fullName,
      text: `Halo ${user.fullName}${familyMemberName ? ` (untuk ${familyMemberName})` : ""}, terima kasih telah membuat janji konsultasi (${channel.toUpperCase()}). Keluhan awal ("${complaint.slice(0, 120)}") sudah saya terima.`,
      createdAt: new Date().toISOString(),
    };

    const notification: NotificationItem = {
      id: `notif-${Date.now()}`,
      userId: user.id,
      category: "Appointment",
      title: requestApproval
        ? `Permintaan Konsultasi ${doctor.fullName} Terkirim`
        : `Konsultasi ${doctor.fullName} Terkonfirmasi`,
      message: `Jadwal ${scheduledDate} pukul ${scheduledTime} WIB via ${channel.toUpperCase()}${familyMemberName ? ` • Pasien: ${familyMemberName}` : ""}.`,
      isRead: false,
      actionTab: "konsultasi",
      createdAt: new Date().toISOString(),
    };

    db.payments.unshift(payment);
    db.appointments.unshift(appointment);
    db.consultations.unshift(consultation);
    db.chatMessages.push(welcomeMsg);
    db.notifications.unshift(notification);
    store.save();
    store.addActivity(
      user.id,
      user.fullName,
      user.role,
      "Booking Konsultasi",
      familyMemberName ? `${doctor.fullName} (${familyMemberName})` : doctor.fullName
    );

    res.status(201).json({ appointment, consultation, payment, welcomeMsg, notification });
    },
  );

  // Cancel or update appointment status
  app.patch("/api/appointments/:id", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const apt = db.appointments.find((a) => a.id === req.params.id);
    if (!apt) {
      res.status(404).json({ error: "Janji konsultasi tidak ditemukan." });
      return;
    }

    const doctorProfile =
      user.role === "doctor" ? getDoctorForUser(db, user) : undefined;

    const canAccess =
      user.role === "admin" ||
      apt.patientId === user.id ||
      Boolean(doctorProfile && apt.doctorId === doctorProfile.id);

    if (!canAccess) {
      res.status(403).json({ error: "Anda tidak memiliki izin mengubah konsultasi ini." });
      return;
    }

    const nextStatus = req.body?.status;
    if (!isAppointmentStatus(nextStatus)) {
      res.status(400).json({ error: "Status janji temu tidak valid." });
      return;
    }

    const cons = db.consultations.find((c) => c.appointmentId === apt.id);
    if (
      !canUpdateAppointmentStatus({
        role: user.role,
        userId: user.id,
        doctorProfileId: doctorProfile?.id,
        appointment: apt,
        consultationStatus:
          cons?.doctorId === apt.doctorId && cons.patientId === apt.patientId
            ? cons.status
            : undefined,
        nextStatus,
      })
    ) {
      res.status(403).json({
        error:
          nextStatus === "Selesai"
            ? "Konsultasi hanya dapat diselesaikan melalui proses penyelesaian oleh dokter."
            : "Anda tidak berwenang melakukan perubahan status ini atau status janji temu sudah tidak dapat diubah.",
      });
      return;
    }

    apt.status = nextStatus;
    if (nextStatus === "Dibatalkan" || nextStatus === "Ditolak") {
      if (nextStatus === "Dibatalkan") {
        apt.cancelReason = safeString(req.body?.cancelReason, 240) || "Dibatalkan oleh pengguna";
      }
      if (cons) cons.status = "cancelled";
    }

    store.save();
    store.addActivity(user.id, user.fullName, user.role, `Status Konsultasi -> ${apt.status}`, apt.id);
    res.json({ appointment: apt });
  });

  // Send message in consultation room
  app.post("/api/consultations/:id/messages", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const cons = db.consultations.find((c) => c.id === req.params.id);
    if (!cons) {
      res.status(404).json({ error: "Ruang konsultasi tidak ditemukan." });
      return;
    }

    if (!canAccessConsultation(
      db,
      user,
      cons,
      user.role === "doctor" ? getDoctorForUser(db, user)?.id : undefined,
    )) {
      res.status(403).json({ error: "Tidak diizinkan mengirim pesan ke sesi ini." });
      return;
    }

    const text = safeString(req.body?.text, 1500);
    const attachmentName = safeString(req.body?.attachmentName, 160);
    const attachmentCheck = validateUploadedDataUrl(
      req.body?.attachmentUrl,
      [
        "data:image/png;base64,",
        "data:image/jpeg;base64,",
        "data:image/webp;base64,",
        "data:application/pdf;base64,",
      ],
      4 * 1024 * 1024
    );
    if (!attachmentCheck.valid) {
      res.status(400).json({ error: attachmentCheck.error });
      return;
    }
    const attachmentType =
      req.body?.attachmentType === "image" || req.body?.attachmentType === "document"
        ? req.body.attachmentType
        : undefined;

    if (!text && !attachmentCheck.value) {
      res.status(400).json({ error: "Pesan atau lampiran tidak boleh kosong." });
      return;
    }

    const message: ChatMessage = {
      id: `msg-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      consultationId: cons.id,
      senderId: user.id,
      senderRole: user.role,
      senderName: user.fullName,
      text: text || `Mengirim lampiran: ${attachmentName}`,
      attachmentName: attachmentName || undefined,
      attachmentType,
      attachmentUrl: attachmentCheck.value || undefined,
      createdAt: new Date().toISOString(),
    };

    db.chatMessages.push(message);
    store.save();
    res.status(201).json({ message });
  });

  // WebRTC Signaling endpoints (authenticated participant-only)
  app.post("/api/rtc/:consultationId/signal", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const cons = db.consultations.find((c) => c.id === req.params.consultationId);
    if (!cons) {
      res.status(404).json({ error: "Sesi konsultasi video tidak ditemukan." });
      return;
    }
    if (!canAccessConsultation(
      db,
      user,
      cons,
      user.role === "doctor" ? getDoctorForUser(db, user)?.id : undefined,
    )) {
      res.status(403).json({ error: "Akses signaling WebRTC ditolak." });
      return;
    }

    const type = req.body?.type;
    if (!["offer", "answer", "ice", "peer-join", "peer-leave", "media-state"].includes(type)) {
      res.status(400).json({ error: "Tipe sinyal WebRTC tidak valid." });
      return;
    }

    const event: RtcSignalEvent = {
      id: `sig-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      consultationId: cons.id,
      senderId: user.id,
      senderRole: user.role,
      senderName: user.fullName,
      type,
      payload: typeof req.body?.payload === "object" && req.body.payload ? req.body.payload : {},
      ts: Date.now(),
    };
    const list = (rtcSignalStore.get(cons.id) ?? []).filter((e) => Date.now() - e.ts < 2 * 3600_000);
    list.push(event);
    rtcSignalStore.set(cons.id, list.slice(-100));
    res.status(201).json({ signal: event });
  });

  app.get("/api/rtc/:consultationId/signals", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const cons = db.consultations.find((c) => c.id === req.params.consultationId);
    if (!cons) {
      res.status(404).json({ error: "Sesi konsultasi video tidak ditemukan." });
      return;
    }
    if (!canAccessConsultation(
      db,
      user,
      cons,
      user.role === "doctor" ? getDoctorForUser(db, user)?.id : undefined,
    )) {
      res.status(403).json({ error: "Akses signaling WebRTC ditolak." });
      return;
    }

    const since = Number(req.query.since || 0);
    const list = (rtcSignalStore.get(cons.id) ?? []).filter((e) => e.ts > since && e.senderId !== user.id);
    const activePeers = new Set(
      (rtcSignalStore.get(cons.id) ?? [])
        .filter((e) => Date.now() - e.ts < 60_000 && e.type !== "peer-leave")
        .map((e) => e.senderId)
    );
    res.json({
      signals: list,
      peerCount: activePeers.size,
      remotePeerActive: Array.from(activePeers).some((pid) => pid !== user.id),
      turnConfigured: Boolean(process.env.TURN_URL && process.env.TURN_URL.trim()),
      serverTimestamp: Date.now(),
    });
  });

  app.delete("/api/rtc/:consultationId/session", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const consId = req.params.consultationId;
    const cons = db.consultations.find((c) => c.id === consId);
    if (!cons) {
      res.status(404).json({ error: "Sesi konsultasi video tidak ditemukan." });
      return;
    }
    if (!canAccessConsultation(
      db,
      user,
      cons,
      user.role === "doctor" ? getDoctorForUser(db, user)?.id : undefined,
    )) {
      res.status(403).json({ error: "Akses sesi video konsultasi ditolak." });
      return;
    }
    const list = rtcSignalStore.get(consId) ?? [];
    list.push({
      id: `sig-${Date.now()}`,
      consultationId: consId,
      senderId: user.id,
      senderRole: user.role,
      senderName: user.fullName,
      type: "peer-leave",
      payload: {},
      ts: Date.now(),
    });
    rtcSignalStore.set(consId, list.slice(-50));
    res.json({ ok: true });
  });

  // Doctor completes consultation with diagnosis + EMR (AES-256-GCM encrypted notes) + optional prescription
  app.post(
    "/api/doctor/consultations/:id/complete",
    requireAuth,
    requireRole(["doctor"]),
    (req: AuthedRequest, res) => {
      const db = store.getState();
      const user = req.authUser!;
      const cons = db.consultations.find((c) => c.id === req.params.id);
      if (!cons) {
        res.status(404).json({ error: "Sesi konsultasi tidak ditemukan." });
        return;
      }
      if (!db.users.some((candidate) => candidate.id === cons.patientId && candidate.role === "patient")) {
        res.status(409).json({ error: "Akun pasien untuk konsultasi ini tidak valid." });
        return;
      }

      const doctorProfile = user.role === "doctor" ? getDoctorForUser(db, user) : undefined;
      if (user.role === "doctor" && (!doctorProfile || cons.doctorId !== doctorProfile.id)) {
        res.status(403).json({ error: "Anda tidak berwenang menyelesaikan konsultasi dokter lain." });
        return;
      }

      const appointment = db.appointments.find((a) => a.id === cons.appointmentId);
      if (!appointment) {
        res.status(409).json({ error: "Janji temu untuk konsultasi ini tidak ditemukan." });
        return;
      }
      const familyMemberExists = appointment.familyMemberId
        ? db.familyMembers.some(
            (member) =>
              member.id === appointment.familyMemberId &&
              member.userId === appointment.patientId,
          )
        : undefined;
      if (
        !canCompleteConsultation({
          role: user.role,
          doctorProfileId: doctorProfile?.id,
          consultation: cons,
          appointment,
          familyMemberExists,
        })
      ) {
        res.status(409).json({
          error:
            "Konsultasi tidak berada dalam status aktif yang sah atau data pasien tidak sesuai.",
        });
        return;
      }

      const doctor = db.doctors.find((d) => d.id === cons.doctorId);
      const diagnosis = safeString(req.body?.diagnosis, 300);
      const doctorNotes = safeString(req.body?.doctorNotes, 1500);
      const symptoms = Array.isArray(req.body?.symptoms)
        ? req.body.symptoms.map((s: unknown) => safeString(s, 100)).filter(Boolean)
        : [];

      if (!diagnosis || !doctorNotes) {
        res.status(400).json({ error: "Diagnosis dan catatan dokter wajib diisi." });
        return;
      }

      cons.status = "completed";
      cons.endedAt = new Date().toISOString();
      cons.diagnosis = diagnosis;
      cons.doctorSummary = doctorNotes;

      appointment.status = "Selesai";

      const record: MedicalRecord = {
        id: `emr-${Date.now()}`,
        patientId: cons.patientId,
        familyMemberId: appointment.familyMemberId,
        familyMemberName: appointment.familyMemberName,
        doctorId: cons.doctorId,
        doctorName: doctor?.fullName ?? user.fullName,
        specialtyName: doctor?.specialtyName ?? "Dokter",
        consultationId: cons.id,
        recordType: "Diagnosis",
        title: `Hasil Konsultasi: ${diagnosis}`,
        diagnosis,
        symptoms,
        doctorNotes: encryptSensitiveText(doctorNotes),
        encryptedFields: true,
        recordedAt: new Date().toISOString(),
      };
      db.medicalRecords.unshift(record);

      let prescription: Prescription | undefined;
      if (Array.isArray(req.body?.prescriptionItems) && req.body.prescriptionItems.length > 0) {
        prescription = {
          id: `rx-${Date.now()}`,
          patientId: cons.patientId,
          doctorId: cons.doctorId,
          doctorName: doctor?.fullName ?? user.fullName,
          consultationId: cons.id,
          diagnosis,
          items: req.body.prescriptionItems.slice(0, 8).map((item: Record<string, unknown>) => ({
            medicineId: safeString(item.medicineId, 60) || undefined,
            medicineName: safeString(item.medicineName, 140),
            dosage: safeString(item.dosage, 80),
            frequency: safeString(item.frequency, 80),
            duration: safeString(item.duration, 60),
            notes: safeString(item.notes, 160) || undefined,
          })),
          status: "Aktif",
          validUntil: new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
          issuedAt: new Date().toISOString(),
        };
        db.prescriptions.unshift(prescription);
      }

      db.notifications.unshift({
        id: `notif-${Date.now()}`,
        userId: cons.patientId,
        category: "Medical Record",
        title: "Ringkasan Medis & Resep Tersedia",
        message: `${doctor?.fullName ?? user.fullName} telah menerbitkan ringkasan konsultasi (${diagnosis}).`,
        isRead: false,
        actionTab: "rekam-medis",
        createdAt: new Date().toISOString(),
      });

      store.save();
      store.addActivity(user.id, user.fullName, user.role, "Terbitkan Diagnosis & EMR", diagnosis);
      res.json({
        consultation: cons,
        medicalRecord: { ...record, doctorNotes },
        prescription,
      });
    }
  );

  // Doctor standalone digital prescription creation
  app.post(
    "/api/doctor/prescriptions",
    requireAuth,
    requireRole(["doctor"]),
    (req: AuthedRequest, res) => {
      const db = store.getState();
      const user = req.authUser!;
      const doctor = getDoctorForUser(db, user);
      if (!doctor) {
        res.status(403).json({ error: "Profil dokter belum tertaut ke akun Anda." });
        return;
      }
      const patientId = safeString(req.body?.patientId, 60);
      const consultationId = safeString(req.body?.consultationId, 60) || undefined;
      const diagnosis = safeString(req.body?.diagnosis, 300);
      const validDays = Math.min(90, Math.max(1, Math.round(safePositiveNumber(req.body?.validDays, 30))));
      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

      const patient = db.users.find((candidate) => candidate.id === patientId);
      const hasCareRelationship =
        patient?.role === "patient" &&
        doctorHasPatientRelationship(db, doctor.id, patientId, consultationId);
      if (!patient || patient.role !== "patient") {
        res.status(404).json({ error: "Pasien tidak ditemukan." });
        return;
      }
      if (
        (user.role === "doctor" && !hasCareRelationship) ||
        (consultationId && !hasCareRelationship)
      ) {
        res.status(403).json({
          error: "Pasien atau konsultasi tidak memiliki hubungan pelayanan yang sah dengan dokter.",
        });
        return;
      }
      if (!patientId || !diagnosis || rawItems.length === 0) {
        res.status(400).json({ error: "Pasien, diagnosis, dan minimal 1 item obat wajib diisi." });
        return;
      }

      const prescription: Prescription = {
        id: `rx-${Date.now()}`,
        patientId,
        doctorId: doctor.id,
        doctorName: doctor.fullName,
        consultationId,
        diagnosis,
        items: rawItems.slice(0, 10).map((item: Record<string, unknown>) => ({
          medicineId: safeString(item.medicineId, 60) || undefined,
          medicineName: safeString(item.medicineName, 140),
          dosage: safeString(item.dosage, 80) || "1 tablet",
          frequency: safeString(item.frequency, 80) || "3x sehari sesudah makan",
          duration: safeString(item.duration, 60) || "5 hari",
          notes: safeString(item.notes, 160) || undefined,
        })),
        status: "Aktif",
        validUntil: new Date(Date.now() + validDays * 86400_000).toISOString().slice(0, 10),
        issuedAt: new Date().toISOString(),
      };

      db.prescriptions.unshift(prescription);
      db.notifications.unshift({
        id: `notif-${Date.now()}`,
        userId: patientId,
        category: "Prescription",
        title: `Resep Digital Baru dari ${doctor.fullName}`,
        message: `Resep #${prescription.id} (${diagnosis}) siap dilihat, diunduh PDF, atau ditebus di Apotek.`,
        isRead: false,
        actionTab: "rekam-medis",
        createdAt: new Date().toISOString(),
      });
      store.save();
      store.addActivity(user.id, user.fullName, user.role, "Terbitkan Resep Digital", prescription.id);
      res.status(201).json({ prescription });
    }
  );

  // Doctor referral letter (Surat Rujukan)
  app.post(
    "/api/doctor/referrals",
    requireAuth,
    requireRole(["doctor"]),
    (req: AuthedRequest, res) => {
      const db = store.getState();
      const user = req.authUser!;
      const doctor = getDoctorForUser(db, user);
      if (!doctor) {
        res.status(403).json({ error: "Profil dokter belum tertaut ke akun Anda." });
        return;
      }
      const patientId = safeString(req.body?.patientId, 60);
      const patient = db.users.find((u) => u.id === patientId);
      const consultationId = safeString(req.body?.consultationId, 60) || undefined;
      const targetFacility = safeString(req.body?.targetFacility, 160);
      const targetSpecialty = safeString(req.body?.targetSpecialty, 120);
      const reason = safeString(req.body?.reason, 400);
      const clinicalSummary = safeString(req.body?.clinicalSummary, 800);
      const urgency = ["Rutin", "Prioritas", "Segera"].includes(req.body?.urgency)
        ? req.body.urgency
        : "Rutin";

      if (!patient || patient.role !== "patient") {
        res.status(404).json({ error: "Pasien tidak ditemukan." });
        return;
      }
      const hasCareRelationship = doctorHasPatientRelationship(
        db,
        doctor.id,
        patient.id,
        consultationId,
      );
      if (
        (user.role === "doctor" && !hasCareRelationship) ||
        (consultationId && !hasCareRelationship)
      ) {
        res.status(403).json({
          error: "Pasien atau konsultasi tidak memiliki hubungan pelayanan yang sah dengan dokter.",
        });
        return;
      }
      if (!targetFacility || !targetSpecialty || !reason) {
        res.status(400).json({ error: "Pasien, fasilitas tujuan, poli rujukan, dan alasan wajib diisi." });
        return;
      }

      const referral: ReferralLetter = {
        id: `ref-${Date.now()}`,
        patientId: patient.id,
        patientName: patient.fullName,
        doctorId: doctor.id,
        doctorName: doctor.fullName,
        specialtyName: doctor.specialtyName,
        consultationId,
        targetFacility,
        targetSpecialty,
        reason,
        clinicalSummary: clinicalSummary || reason,
        urgency,
        validUntil: new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
        issuedAt: new Date().toISOString(),
      };

      db.referralLetters.unshift(referral);
      db.notifications.unshift({
        id: `notif-${Date.now()}`,
        userId: patient.id,
        category: "Medical Record",
        title: `Surat Rujukan ke ${targetSpecialty}`,
        message: `${doctor.fullName} menerbitkan surat rujukan menuju ${targetFacility}.`,
        isRead: false,
        actionTab: "rekam-medis",
        createdAt: new Date().toISOString(),
      });
      store.save();
      store.addActivity(user.id, user.fullName, user.role, "Terbitkan Surat Rujukan", targetFacility);
      res.status(201).json({ referral });
    }
  );

  // Doctor lab test request
  app.post(
    "/api/doctor/lab-requests",
    requireAuth,
    requireRole(["doctor"]),
    (req: AuthedRequest, res) => {
      const db = store.getState();
      const user = req.authUser!;
      const doctor = getDoctorForUser(db, user);
      if (!doctor) {
        res.status(403).json({ error: "Profil dokter belum tertaut ke akun Anda." });
        return;
      }
      const patientId = safeString(req.body?.patientId, 60);
      const patient = db.users.find((u) => u.id === patientId);
      const consultationId = safeString(req.body?.consultationId, 60) || undefined;
      const facilityName = safeString(req.body?.facilityName, 160) || "Lab Klinik ProSehat Kemang";
      const clinicalIndication = safeString(req.body?.clinicalIndication, 400);
      const tests = Array.isArray(req.body?.tests)
        ? req.body.tests.map((t: unknown) => safeString(t, 120)).filter(Boolean)
        : [];

      if (!patient || patient.role !== "patient") {
        res.status(404).json({ error: "Pasien tidak ditemukan." });
        return;
      }
      const hasCareRelationship = doctorHasPatientRelationship(
        db,
        doctor.id,
        patient.id,
        consultationId,
      );
      if (
        (user.role === "doctor" && !hasCareRelationship) ||
        (consultationId && !hasCareRelationship)
      ) {
        res.status(403).json({
          error: "Pasien atau konsultasi tidak memiliki hubungan pelayanan yang sah dengan dokter.",
        });
        return;
      }
      if (tests.length === 0) {
        res.status(400).json({ error: "Pasien dan minimal satu jenis pemeriksaan lab wajib diisi." });
        return;
      }

      const labRequest: LabRequest = {
        id: `lab-${Date.now()}`,
        patientId: patient.id,
        patientName: patient.fullName,
        doctorId: doctor.id,
        doctorName: doctor.fullName,
        consultationId,
        facilityName,
        tests,
        fastingRequired: Boolean(req.body?.fastingRequired),
        clinicalIndication: clinicalIndication || "Pemeriksaan penunjang medis",
        status: "Diminta",
        requestedAt: new Date().toISOString(),
      };

      db.labRequests.unshift(labRequest);
      db.notifications.unshift({
        id: `notif-${Date.now()}`,
        userId: patient.id,
        category: "Medical Record",
        title: "Permintaan Pemeriksaan Laboratorium",
        message: `${doctor.fullName} meminta pemeriksaan: ${tests.join(", ")} di ${facilityName}.`,
        isRead: false,
        actionTab: "rekam-medis",
        createdAt: new Date().toISOString(),
      });
      store.save();
      store.addActivity(user.id, user.fullName, user.role, "Terbitkan Permintaan Lab", tests.join(", "));
      res.status(201).json({ labRequest });
    }
  );

  // Doctor accept or reject consultation appointment request
  app.post(
    "/api/doctor/appointments/:id/respond",
    requireAuth,
    requireRole(["doctor"]),
    (req: AuthedRequest, res) => {
      const db = store.getState();
      const user = req.authUser!;
      const apt = db.appointments.find((a) => a.id === req.params.id);
      if (!apt) {
        res.status(404).json({ error: "Permintaan konsultasi tidak ditemukan." });
        return;
      }
      if (user.role === "doctor") {
        const doctorProfile = getDoctorForUser(db, user);
        if (!doctorProfile || apt.doctorId !== doctorProfile.id) {
          res.status(403).json({ error: "Anda tidak berwenang merespons janji dokter lain." });
          return;
        }
      }

      const action = req.body?.action === "reject" ? "reject" : "accept";
      const reason = safeString(req.body?.reason, 240);
      const cons = db.consultations.find((c) => c.appointmentId === apt.id);
      const doctorProfile = getDoctorForUser(db, user);
      if (
        !db.users.some(
          (candidate) =>
            candidate.id === apt.patientId &&
            candidate.role === "patient",
        ) ||
        !canRespondToAppointment({
          role: user.role,
          doctorProfileId: doctorProfile?.id,
          appointment: apt,
          consultation: cons,
        })
      ) {
        res.status(409).json({
          error: "Permintaan konsultasi tidak lagi berada dalam status yang dapat direspons.",
        });
        return;
      }

      if (action === "accept") {
        apt.status = "Terkonfirmasi";
        if (cons) cons.status = "active";
        db.notifications.unshift({
          id: `notif-${Date.now()}`,
          userId: apt.patientId,
          category: "Appointment",
          title: `Permintaan Konsultasi Diterima`,
          message: `${apt.doctorName} telah menyetujui jadwal ${apt.scheduledDate} pukul ${apt.scheduledTime} WIB.`,
          isRead: false,
          actionTab: "konsultasi",
          createdAt: new Date().toISOString(),
        });
      } else {
        apt.status = "Ditolak";
        apt.rejectionReason = reason || "Jadwal dokter penuh pada jam yang dipilih.";
        if (cons) cons.status = "cancelled";
        db.notifications.unshift({
          id: `notif-${Date.now()}`,
          userId: apt.patientId,
          category: "Appointment",
          title: `Permintaan Konsultasi Ditolak`,
          message: `Mohon maaf, ${apt.doctorName} belum dapat menerima jadwal tersebut (${apt.rejectionReason}).`,
          isRead: false,
          actionTab: "konsultasi",
          createdAt: new Date().toISOString(),
        });
      }

      store.save();
      store.addActivity(
        user.id,
        user.fullName,
        user.role,
        action === "accept" ? "Terima Konsultasi" : "Tolak Konsultasi",
        apt.id
      );
      res.json({ appointment: apt });
    }
  );

  // Doctor toggle 4-state status, profile & schedule update
  app.patch(
    "/api/doctor/profile-status",
    requireAuth,
    requireRole(["doctor"]),
    (req: AuthedRequest, res) => {
      const db = store.getState();
      const user = req.authUser!;
      const requestedDoctorId = safeString(req.body?.doctorId, 60);
      const doc = getDoctorForUser(db, user);
      if (!doc) {
        res.status(403).json({ error: "Profil dokter belum tertaut ke akun Anda." });
        return;
      }
      if (requestedDoctorId && requestedDoctorId !== doc.id) {
        res.status(403).json({ error: "Anda tidak diizinkan mengubah profil atau status dokter lain." });
        return;
      }

      if (!doc) {
        res.status(404).json({ error: "Profil dokter tidak ditemukan." });
        return;
      }

      const nextStatus = req.body?.status as DoctorStatus | undefined;
      if (nextStatus && ["Available", "Busy", "Offline", "On Consultation"].includes(nextStatus)) {
        doc.status = nextStatus;
        doc.isOnline = nextStatus === "Available" || nextStatus === "On Consultation";
      } else if (typeof req.body?.isOnline === "boolean") {
        doc.isOnline = req.body.isOnline;
        doc.status = req.body.isOnline ? "Available" : "Offline";
      }
      if (Array.isArray(req.body?.schedules)) {
        doc.schedules = req.body.schedules;
      }
      if (typeof req.body?.bio === "string" && req.body.bio.trim()) {
        doc.bio = safeString(req.body.bio, 500);
      }
      if (typeof req.body?.hospitalName === "string" && req.body.hospitalName.trim()) {
        doc.hospitalName = safeString(req.body.hospitalName, 160);
      }
      if (typeof req.body?.city === "string" && req.body.city.trim()) {
        doc.city = safeString(req.body.city, 80);
      }
      if (req.body?.fee !== undefined) {
        doc.fee = Math.max(25000, Math.round(safePositiveNumber(req.body.fee, doc.fee)));
      }
      store.save();
      store.addActivity(
        user.id,
        user.fullName,
        user.role,
        `Status Dokter -> ${doc.status}`,
        doc.fullName
      );
      res.json({ doctor: doc });
    }
  );

  // Submit review for completed appointment
  app.post("/api/reviews", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const appointmentId = safeString(req.body?.appointmentId, 60);
    const rating = Math.min(5, Math.max(1, Math.round(Number(req.body?.rating || 5))));
    const comment = safeString(req.body?.comment, 500);

    const apt = db.appointments.find(
      (a) => a.id === appointmentId && a.patientId === user.id
    );
    if (!apt) {
      res.status(404).json({ error: "Konsultasi tidak ditemukan." });
      return;
    }
    if (db.reviews.some((r) => r.appointmentId === appointmentId)) {
      res.status(409).json({ error: "Anda sudah memberikan ulasan untuk sesi ini." });
      return;
    }

    const review: Review = {
      id: `rev-${Date.now()}`,
      doctorId: apt.doctorId,
      patientId: user.id,
      patientName: user.fullName,
      appointmentId,
      rating,
      comment: comment || "Pelayanan sangat baik dan informatif.",
      createdAt: new Date().toISOString(),
    };
    db.reviews.unshift(review);

    const doctor = db.doctors.find((d) => d.id === apt.doctorId);
    if (doctor) {
      const totalReviews = doctor.reviewCount + 1;
      doctor.rating = Number(
        ((doctor.rating * doctor.reviewCount + rating) / totalReviews).toFixed(1)
      );
      doctor.reviewCount = totalReviews;
    }

    store.save();
    res.status(201).json({ review, doctor });
  });

  // Pharmacy order checkout (validates prescription requirement strictly!)
  app.post("/api/orders", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const shippingAddress = safeString(req.body?.shippingAddress, 300) || user.address;
    const courier = safeString(req.body?.courier, 100) || "MediExpress Instant";
    const paymentMethod = safeString(req.body?.paymentMethod, 60) || "QRIS";
    const prescriptionId = safeString(req.body?.prescriptionId, 80);
    const prescriptionFileName = safeString(req.body?.prescriptionFileName, 160);

    if (rawItems.length === 0) {
      res.status(400).json({ error: "Keranjang belanja kosong." });
      return;
    }

    const orderItems: Order["items"] = [];
    let totalAmount = 0;
    let needsPrescription = false;

    for (const raw of rawItems) {
      const med = db.medicines.find((m) => m.id === raw.medicineId);
      const qty = Math.max(1, Math.min(20, Math.round(Number(raw.quantity || 1))));
      if (!med) {
        res.status(404).json({ error: "Salah satu produk obat tidak ditemukan." });
        return;
      }
      if (med.stock < qty) {
        res.status(400).json({ error: `Stok ${med.name} tidak mencukupi.` });
        return;
      }
      if (med.isPrescriptionRequired) needsPrescription = true;
      orderItems.push({
        medicineId: med.id,
        medicineName: med.name,
        quantity: qty,
        price: med.price,
        isPrescriptionRequired: med.isPrescriptionRequired,
      });
      totalAmount += med.price * qty;
    }

    const prescription = prescriptionId
      ? db.prescriptions.find((candidate) => candidate.id === prescriptionId)
      : undefined;
    if (prescriptionId && !hasValidDigitalPrescription(prescription, user.id, orderItems)) {
      res.status(400).json({
        error: "Resep digital tidak aktif, kedaluwarsa, bukan milik Anda, atau tidak mencakup obat yang dipesan.",
      });
      return;
    }

    if (needsPrescription) {
      if (!hasValidDigitalPrescription(prescription, user.id, orderItems)) {
        res.status(400).json({
          error:
            prescriptionFileName
              ? "Nama file bukan bukti resep. Unggah resep belum didukung; gunakan Resep Digital aktif yang mencakup obat yang dipesan."
              : "Pesanan mengandung obat resep. Gunakan Resep Digital aktif yang mencakup obat yang dipesan.",
        });
        return;
      }
      if (prescriptionHasOutstandingOrder(db.orders, prescription.id)) {
        res.status(409).json({
          error: "Resep digital ini sudah terhubung ke pesanan lain yang belum ditolak.",
        });
        return;
      }
    }

    // Deduct stock
    for (const item of orderItems) {
      const med = db.medicines.find((m) => m.id === item.medicineId);
      if (med) med.stock -= item.quantity;
    }

    const orderId = `ord-${Date.now()}`;
    const paymentId = `pay-${Date.now()}`;

    const payment: Payment = {
      id: paymentId,
      userId: user.id,
      referenceType: "pharmacy",
      referenceId: orderId,
      amount: totalAmount,
      method: paymentMethod as Payment["method"],
      status: "Lunas",
      paidAt: new Date().toISOString(),
    };

    const order: Order = {
      id: orderId,
      patientId: user.id,
      patientName: user.fullName,
      items: orderItems,
      totalAmount,
      shippingAddress,
      courier,
      trackingCode: `MC-RX-${crypto.randomInt(100000, 999999)}`,
      prescriptionId: prescriptionId || undefined,
      status: needsPrescription ? "Menunggu Verifikasi Apoteker" : "Diproses Apotek",
      paymentId,
      createdAt: new Date().toISOString(),
    };

    db.payments.unshift(payment);
    db.orders.unshift(order);
    db.notifications.unshift({
      id: `notif-${Date.now()}`,
      userId: user.id,
      category: "Obat",
      title: `Pesanan Apotek #${order.id.slice(-6)} Dibuat`,
      message: needsPrescription
        ? "Resep Anda sedang diverifikasi oleh apoteker berizin sebelum pengiriman."
        : "Pesanan Anda sedang dikemas di Apotek Sentra MediCare+.",
      isRead: false,
      actionTab: "aktivitas",
      createdAt: new Date().toISOString(),
    });

    store.save();
    store.addActivity(user.id, user.fullName, user.role, "Checkout Apotek Online", orderId);
    res.status(201).json({ order, payment });
  });

  // Pharmacist update order status
  app.patch(
    "/api/orders/:id",
    requireAuth,
    requireRole(["pharmacist"]),
    (req: AuthedRequest, res) => {
      const db = store.getState();
      const user = req.authUser!;
      const order = db.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: "Pesanan apotek tidak ditemukan." });
        return;
      }
      const nextStatus = req.body?.status;
      const validStatuses: Order["status"][] = [
        "Menunggu Verifikasi Apoteker",
        "Diproses Apotek",
        "Dalam Pengiriman",
        "Selesai",
        "Ditolak",
      ];
      if (!validStatuses.includes(nextStatus)) {
        res.status(400).json({ error: "Status pesanan tidak valid." });
        return;
      }
      if (!canUpdateOrderStatus(order.status, nextStatus)) {
        res.status(409).json({
          error: "Perubahan status pesanan tidak mengikuti urutan verifikasi dan pengiriman.",
        });
        return;
      }

      if (nextStatus === "Diproses Apotek") {
        const requiresPrescription = order.items.some((item) => item.isPrescriptionRequired);
        if (requiresPrescription) {
          const prescription = order.prescriptionId
            ? db.prescriptions.find((candidate) => candidate.id === order.prescriptionId)
            : undefined;
          if (!hasValidDigitalPrescription(prescription, order.patientId, order.items)) {
            res.status(400).json({
              error:
                "Pesanan belum memiliki Resep Digital aktif dan valid yang dapat diverifikasi.",
            });
            return;
          }
          if (
            prescriptionHasOutstandingOrder(db.orders, prescription.id, order.id)
          ) {
            res.status(409).json({
              error: "Resep digital ini sudah digunakan pada pesanan lain.",
            });
            return;
          }
          prescription.status = "Ditebus";
        }
        order.prescriptionVerifiedBy = user.fullName;
      }
      order.status = nextStatus;

      db.notifications.unshift({
        id: `notif-${Date.now()}`,
        userId: order.patientId,
        category: "Obat",
        title: `Status Pesanan Apotek: ${order.status}`,
        message: `Pesanan #${order.id.slice(-6)} (${order.trackingCode}) diperbarui oleh ${user.fullName}.`,
        isRead: false,
        actionTab: "aktivitas",
        createdAt: new Date().toISOString(),
      });
      store.save();
      store.addActivity(user.id, user.fullName, user.role, `Update Order -> ${order.status}`, order.id);
      res.json({ order });
    }
  );

  // Health Metrics logging & goals update
  app.post("/api/health-metrics", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const weightKg = req.body?.weightKg ? safePositiveNumber(req.body.weightKg) : undefined;
    const heightCm = req.body?.heightCm ? safePositiveNumber(req.body.heightCm) : undefined;
    const bmi =
      weightKg && heightCm && heightCm > 0
        ? Number((weightKg / ((heightCm / 100) ** 2)).toFixed(1))
        : undefined;

    const metric: HealthMetric = {
      id: `hm-${Date.now()}`,
      patientId: user.id,
      recordedAt: new Date().toISOString(),
      systolic: req.body?.systolic ? Math.round(safePositiveNumber(req.body.systolic)) : undefined,
      diastolic: req.body?.diastolic ? Math.round(safePositiveNumber(req.body.diastolic)) : undefined,
      heartRate: req.body?.heartRate ? Math.round(safePositiveNumber(req.body.heartRate)) : undefined,
      weightKg,
      heightCm,
      bmi,
      bloodSugarMgDl: req.body?.bloodSugarMgDl ? safePositiveNumber(req.body.bloodSugarMgDl) : undefined,
      spo2Percent: req.body?.spo2Percent ? Math.round(safePositiveNumber(req.body.spo2Percent)) : undefined,
      temperatureC: req.body?.temperatureC ? safePositiveNumber(req.body.temperatureC) : undefined,
      sleepHours: req.body?.sleepHours ? safePositiveNumber(req.body.sleepHours) : undefined,
      sleepQuality: ["Baik", "Cukup", "Kurang"].includes(req.body?.sleepQuality)
        ? req.body.sleepQuality
        : undefined,
      exerciseMinutes: req.body?.exerciseMinutes
        ? Math.round(safePositiveNumber(req.body.exerciseMinutes))
        : undefined,
      waterMl: req.body?.waterMl ? Math.round(safePositiveNumber(req.body.waterMl)) : undefined,
      source: "Manual",
      notes: safeString(req.body?.notes, 240) || undefined,
    };

    db.healthMetrics.push(metric);
    store.save();
    store.addActivity(user.id, user.fullName, user.role, "Catat Health Tracker", "Input Manual");
    res.status(201).json({ metric });
  });

  app.put("/api/health-goals", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    db.healthGoalsByUser[user.id] = {
      targetWeightKg: safePositiveNumber(req.body?.targetWeightKg, 60),
      dailyWaterMl: Math.round(safePositiveNumber(req.body?.dailyWaterMl, 2000)),
      dailyExerciseMinutes: Math.round(safePositiveNumber(req.body?.dailyExerciseMinutes, 30)),
      targetSleepHours: safePositiveNumber(req.body?.targetSleepHours, 7.5),
      reminderCheckupTime: safeString(req.body?.reminderCheckupTime, 10) || "08:00",
      reminderEnabled: Boolean(req.body?.reminderEnabled),
    };
    store.save();
    res.json({ healthGoals: db.healthGoalsByUser[user.id] });
  });

  // Facility Queue Booking
  app.post("/api/facility-bookings", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const facilityId = safeString(req.body?.facilityId, 60);
    const serviceName = safeString(req.body?.serviceName, 140);
    const date = safeString(req.body?.date, 20);
    const timeSlot = safeString(req.body?.timeSlot, 20);

    const facility = db.facilities.find((f) => f.id === facilityId);
    if (!facility) {
      res.status(404).json({ error: "Fasilitas kesehatan tidak ditemukan." });
      return;
    }
    if (!serviceName || !date || !timeSlot) {
      res.status(400).json({ error: "Layanan, tanggal, dan jam kunjungan wajib dipilih." });
      return;
    }

    facility.currentQueueCount += 1;
    const prefix =
      facility.type === "Laboratorium"
        ? "LAB"
        : facility.type === "Puskesmas"
          ? "PKM"
          : facility.type === "Klinik"
            ? "KLN"
            : "RS";
    const queueNumber = `${prefix}-${String(facility.currentQueueCount + 10).padStart(3, "0")}`;

    const booking: FacilityBooking = {
      id: `fb-${Date.now()}`,
      facilityId: facility.id,
      facilityName: facility.name,
      facilityType: facility.type,
      patientId: user.id,
      patientName: user.fullName,
      serviceName,
      date,
      timeSlot,
      queueNumber,
      queueStatus: "Menunggu",
      createdAt: new Date().toISOString(),
    };

    db.facilityBookings.unshift(booking);
    db.notifications.unshift({
      id: `notif-${Date.now()}`,
      userId: user.id,
      category: "Antrean",
      title: `Antrean Digital ${queueNumber}`,
      message: `${facility.name} (${serviceName}) pada ${date} pukul ${timeSlot} WIB.`,
      isRead: false,
      actionTab: "aktivitas",
      createdAt: new Date().toISOString(),
    });
    store.save();
    store.addActivity(user.id, user.fullName, user.role, "Booking Antrean Faskes", `${facility.name} (${queueNumber})`);
    res.status(201).json({ booking, facility });
  });

  // Notifications read/mark all/delete
  app.patch("/api/notifications/read-all", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    db.notifications.forEach((n) => {
      if (n.userId === user.id || user.role === "admin") n.isRead = true;
    });
    store.save();
    res.json({ ok: true });
  });

  app.patch("/api/notifications/:id/read", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const notif = db.notifications.find(
      (n) => n.id === req.params.id && (n.userId === user.id || user.role === "admin")
    );
    if (!notif) {
      res.status(404).json({ error: "Notifikasi tidak ditemukan." });
      return;
    }
    notif.isRead = true;
    store.save();
    res.json({ notification: notif });
  });

  app.delete("/api/notifications/read", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    db.notifications = db.notifications.filter(
      (n) => !(n.isRead && (n.userId === user.id || user.role === "admin"))
    );
    store.save();
    res.json({ ok: true });
  });

  app.delete("/api/notifications/:id", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const idx = db.notifications.findIndex(
      (n) => n.id === req.params.id && (n.userId === user.id || user.role === "admin")
    );
    if (idx === -1) {
      res.status(404).json({ error: "Notifikasi tidak ditemukan." });
      return;
    }
    db.notifications.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  // Toggle article bookmark
  app.post("/api/articles/:id/bookmark", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const articleId = req.params.id;
    if (!db.articles.some((a) => a.id === articleId)) {
      res.status(404).json({ error: "Artikel tidak ditemukan." });
      return;
    }
    const list = db.bookmarkedArticlesByUser[user.id] ?? [];
    const exists = list.includes(articleId);
    const next = exists ? list.filter((id) => id !== articleId) : [...list, articleId];
    db.bookmarkedArticlesByUser[user.id] = next;
    store.save();
    res.json({ bookmarkedArticleIds: next });
  });

  // Smart AI Health System powered by Gemini API
  app.post("/api/ai/chat", aiLimiter, requireAuth, async (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.authUser!;
    const mode = safeString(req.body?.mode, 40) as AiHealthMode;
    const message = safeString(req.body?.message, 3000);
    const imageBase64 = typeof req.body?.imageBase64 === "string" ? req.body.imageBase64 : undefined;
    const imageMimeType = safeString(req.body?.imageMimeType, 40) || undefined;
    const audioBase64 = typeof req.body?.audioBase64 === "string" ? req.body.audioBase64 : undefined;
    const audioMimeType = safeString(req.body?.audioMimeType, 40) || undefined;
    const documentBase64 = typeof req.body?.documentBase64 === "string" ? req.body.documentBase64 : undefined;
    const documentMimeType = safeString(req.body?.documentMimeType, 60) || undefined;
    const documentName = safeString(req.body?.documentName, 160) || undefined;

    if (imageBase64 && imageBase64.length > 5_500_000) {
      res.status(400).json({ error: "Ukuran gambar melebihi batas maksimum." });
      return;
    }
    if (documentBase64 && documentBase64.length > 5_500_000) {
      res.status(400).json({ error: "Ukuran dokumen melebihi batas maksimum." });
      return;
    }

    if (!message && !imageBase64 && !audioBase64 && !documentBase64) {
      res.status(400).json({ error: "Tuliskan keluhan/topik atau unggah foto/suara/dokumen terlebih dahulu." });
      return;
    }

    const history = db.aiHistoryByUser[user.id] ?? [];
    try {
      const aiResult = await askMedicalAi({
        mode: mode || "chat",
        message: message || "Mohon analisis foto, suara, atau dokumen medis yang saya unggah.",
        history: history.map((h) => ({ role: h.role, text: h.text })),
        imageBase64,
        imageMimeType,
        audioBase64,
        audioMimeType,
        documentBase64,
        documentMimeType,
        documentName,
      });

      const userMsg = {
        id: `ai-u-${Date.now()}`,
        role: "user" as const,
        text:
          message ||
          (documentName
            ? `[Dokumen Medis: ${documentName}]`
            : imageBase64
              ? "[Mengunggah foto keluhan]"
              : "[Mengirim rekaman suara]"),
        imagePreview:
          imageBase64 && imageMimeType
            ? `data:${imageMimeType};base64,${imageBase64}`
            : undefined,
        attachmentName: documentName,
        createdAt: new Date().toISOString(),
      };

      const assistantMsg = {
        id: `ai-a-${Date.now() + 1}`,
        role: "assistant" as const,
        text: `${aiResult.reply}\n\n${aiResult.disclaimer}`,
        isEmergency: aiResult.isEmergency,
        recommendedSpecialty: aiResult.recommendedSpecialty,
        analysis: aiResult.analysis,
        createdAt: new Date().toISOString(),
      };

      if (user.privacySettings?.allowAiHistory !== false) {
        db.aiHistoryByUser[user.id] = [...history, userMsg, assistantMsg].slice(-40);
      }
      store.save();
      store.addActivity(
        user.id,
        user.fullName,
        user.role,
        `Smart AI (${mode || "chat"})`,
        aiResult.recommendedSpecialty
      );

      res.json({
        userMsg,
        assistantMsg,
        aiResult,
        history: db.aiHistoryByUser[user.id] ?? [],
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Gagal menghubungi Gemini API untuk Smart AI Health Assistant.";
      res.status(503).json({ error: msg });
    }
  });

  app.delete("/api/ai/history", requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    db.aiHistoryByUser[req.authUser!.id] = [];
    store.save();
    res.json({ ok: true });
  });

  // =========================================================================
  // ADMIN MANAGEMENT ENDPOINTS (Strictly RBAC role === 'admin')
  // =========================================================================

  app.patch(
    "/api/admin/users/:id/role",
    requireAuth,
    requireRole(["admin"]),
    (req: AuthedRequest, res) => {
      const db = store.getState();
      const target = db.users.find((u) => u.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: "Pengguna tidak ditemukan." });
        return;
      }
      const nextRole = req.body?.role as UserRole;
      if (!["patient", "doctor", "pharmacist", "admin"].includes(nextRole)) {
        res.status(400).json({ error: "Role tidak valid." });
        return;
      }
      target.role = nextRole;
      if (typeof req.body?.isVerified === "boolean") {
        target.isVerified = req.body.isVerified;
      }
      store.save();
      store.addActivity(
        req.authUser!.id,
        req.authUser!.fullName,
        "admin",
        `Ubah Hak Akses -> ${nextRole}`,
        target.email
      );
      res.json({ user: sanitizeUser(target) });
    }
  );

  app.post(
    "/api/admin/doctors",
    requireAuth,
    requireRole(["admin"]),
    (req: AuthedRequest, res) => {
      const db = store.getState();
      const fullName = safeString(req.body?.fullName, 140);
      const specialtyId = safeString(req.body?.specialtyId, 60);
      const fee = safePositiveNumber(req.body?.fee, 100000);
      const hospitalName = safeString(req.body?.hospitalName, 160);
      const city = safeString(req.body?.city, 80);
      const experienceYears = Math.max(1, Math.round(safePositiveNumber(req.body?.experienceYears, 5)));

      const spec = db.specialties.find((s) => s.id === specialtyId);
      if (!fullName || !spec) {
        res.status(400).json({ error: "Nama dokter dan spesialisasi wajib diisi." });
        return;
      }

      const doctor: Doctor = {
        id: `doc-${Date.now()}`,
        fullName,
        title: `Dokter ${spec.name}`,
        specialtyId: spec.id,
        specialtyName: spec.name,
        experienceYears,
        strNumber: `31.1.1.${crypto.randomInt(100, 999)}.2.26.${crypto.randomInt(100000, 999999)}`,
        sipNumber: `445/SIP-DINKES/2026/${crypto.randomInt(100, 999)}`,
        hospitalName: hospitalName || "RS MediCare Sentra",
        city: city || "Jakarta",
        fee,
        rating: 5.0,
        reviewCount: 0,
        isOnline: true,
        bio: safeString(req.body?.bio, 400) || `Dokter ${spec.name} berpengalaman di ${hospitalName || "MediCare+"}.`,
        education: safeString(req.body?.education, 160) || "Universitas Indonesia",
        languages: ["Indonesia"],
        photoUrl: "",
        schedules: [{ day: "Senin - Jumat", times: ["09:00", "13:00", "16:00"] }],
      };

      db.doctors.unshift(doctor);
      spec.doctorCount += 1;
      store.save();
      store.addActivity(req.authUser!.id, req.authUser!.fullName, "admin", "Tambah Dokter", fullName);
      res.status(201).json({ doctor });
    }
  );

  app.post(
    "/api/admin/specialties",
    requireAuth,
    requireRole(["admin"]),
    (req: AuthedRequest, res) => {
      const db = store.getState();
      const name = safeString(req.body?.name, 100);
      const description = safeString(req.body?.description, 300);
      if (!name) {
        res.status(400).json({ error: "Nama spesialisasi wajib diisi." });
        return;
      }
      const specialty = {
        id: `sp-${Date.now()}`,
        name,
        slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        description: description || `Layanan medis ${name}`,
        iconName: "Stethoscope",
        doctorCount: 0,
      };
      db.specialties.push(specialty);
      store.save();
      res.status(201).json({ specialty });
    }
  );

  app.post(
    "/api/admin/facilities",
    requireAuth,
    requireRole(["admin"]),
    (req: AuthedRequest, res) => {
      const db = store.getState();
      const name = safeString(req.body?.name, 160);
      const type = req.body?.type;
      const city = safeString(req.body?.city, 80);
      const address = safeString(req.body?.address, 260);
      if (!name || !city || !address) {
        res.status(400).json({ error: "Nama, kota, dan alamat fasilitas wajib diisi." });
        return;
      }
      const facility: Facility = {
        id: `fac-${Date.now()}`,
        name,
        type: ["Rumah Sakit", "Puskesmas", "Klinik", "Laboratorium", "Dokter Praktik"].includes(type)
          ? type
          : "Klinik",
        city,
        address,
        phone: safeString(req.body?.phone, 40) || "(021) 500-991",
        rating: 4.8,
        distanceKm: 3.2,
        coordinates: { lat: -6.23, lng: 106.82, mapX: 50, mapY: 50 },
        operatingHours: safeString(req.body?.operatingHours, 80) || "08:00 - 21:00 WIB",
        services: Array.isArray(req.body?.services)
          ? req.body.services
          : ["Poli Umum", "Pemeriksaan Laboratorium"],
        currentQueueCount: 0,
        estimatedWaitMinutes: 10,
      };
      db.facilities.unshift(facility);
      store.save();
      store.addActivity(req.authUser!.id, req.authUser!.fullName, "admin", "Tambah Fasilitas Kesehatan", name);
      res.status(201).json({ facility });
    }
  );

  app.post(
    "/api/admin/medicines",
    requireAuth,
    requireRole(["admin", "pharmacist"]),
    (req: AuthedRequest, res) => {
      const db = store.getState();
      const name = safeString(req.body?.name, 140);
      const genericName = safeString(req.body?.genericName, 140);
      const price = safePositiveNumber(req.body?.price, 15000);
      const stock = Math.round(safePositiveNumber(req.body?.stock, 50));
      if (!name) {
        res.status(400).json({ error: "Nama obat wajib diisi." });
        return;
      }
      const medicine: Medicine = {
        id: `med-${Date.now()}`,
        name,
        genericName: genericName || name,
        category: req.body?.category || "Demam & Nyeri",
        price,
        unit: safeString(req.body?.unit, 40) || "Strip 10 Tablet",
        stock,
        isPrescriptionRequired: Boolean(req.body?.isPrescriptionRequired),
        description: safeString(req.body?.description, 400) || "Produk farmasi resmi berizin BPOM.",
        benefits: ["Membantu meredakan gejala sesuai indikasi medis"],
        sideEffects: ["Ikuti aturan pakai atau petunjuk dokter/apoteker"],
        dosageGuide: safeString(req.body?.dosageGuide, 200) || "Sesuai aturan pakai pada kemasan.",
        manufacturer: safeString(req.body?.manufacturer, 100) || "Kimia Farma",
        licensedPharmacy: "Apotek Sentra MediCare+ (SIA: 503/SIA-JKT/2025)",
      };
      db.medicines.unshift(medicine);
      store.save();
      store.addActivity(req.authUser!.id, req.authUser!.fullName, req.authUser!.role, "Tambah Obat Apotek", name);
      res.status(201).json({ medicine });
    }
  );

  app.post(
    "/api/admin/articles",
    requireAuth,
    requireRole(["admin"]),
    (req: AuthedRequest, res) => {
      const db = store.getState();
      const title = safeString(req.body?.title, 200);
      const summary = safeString(req.body?.summary, 400);
      const contentText = safeString(req.body?.content, 4000);
      if (!title || !summary) {
        res.status(400).json({ error: "Judul dan ringkasan artikel wajib diisi." });
        return;
      }
      const article: Article = {
        id: `art-${Date.now()}`,
        title,
        category: req.body?.category || "Tips Kesehatan",
        authorName: req.authUser!.fullName,
        authorRole: "Tim Redaksi Medis MediCare+",
        readMinutes: 4,
        publishedAt: new Date().toISOString(),
        summary,
        content: contentText
          ? contentText.split("\n").filter(Boolean)
          : [summary],
      };
      db.articles.unshift(article);
      store.save();
      store.addActivity(req.authUser!.id, req.authUser!.fullName, "admin", "Publikasi Artikel", title);
      res.status(201).json({ article });
    }
  );

  app.post(
    "/api/admin/notifications/broadcast",
    requireAuth,
    requireRole(["admin"]),
    (req: AuthedRequest, res) => {
      const db = store.getState();
      const title = safeString(req.body?.title, 160);
      const message = safeString(req.body?.message, 400);
      const category = req.body?.category || "Pemeriksaan";
      if (!title || !message) {
        res.status(400).json({ error: "Judul dan pesan notifikasi wajib diisi." });
        return;
      }
      const patients = db.users.filter((u) => u.role === "patient");
      for (const p of patients) {
        db.notifications.unshift({
          id: `notif-${Date.now()}-${p.id}`,
          userId: p.id,
          category,
          title,
          message,
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
      store.save();
      store.addActivity(req.authUser!.id, req.authUser!.fullName, "admin", "Broadcast Notifikasi", title);
      res.status(201).json({ sentCount: patients.length });
    }
  );

  // Admin analytics & Excel-compatible CSV export
  app.get(
    "/api/admin/export",
    requireAuth,
    requireRole(["admin"]),
    (req: AuthedRequest, res) => {
      const db = store.getState();
      const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const lines: string[] = [
        "\uFEFFBagian,ID,Nama/Judul,Peran/Kategori,Detail,Status/Nilai,Tanggal",
      ];
      lines.push(
        ["Ringkasan", "KPI-1", "Total Pengguna", "Sistem", `${db.users.length} akun`, "Aktif", new Date().toISOString()].map(esc).join(",")
      );
      lines.push(
        ["Ringkasan", "KPI-2", "Total Dokter", "Sistem", `${db.doctors.length} dokter (${db.doctors.filter((d) => d.isOnline).length} aktif)`, "Terverifikasi", new Date().toISOString()].map(esc).join(",")
      );
      lines.push(
        ["Ringkasan", "KPI-3", "Total Konsultasi", "Layanan", `${db.appointments.length} sesi`, "Tercatat", new Date().toISOString()].map(esc).join(",")
      );
      lines.push(
        ["Ringkasan", "KPI-4", "Total Transaksi Lunas", "Keuangan", `${db.payments.filter((p) => p.status === "Lunas").length} transaksi`, `Rp ${db.payments.filter((p) => p.status === "Lunas").reduce((a, b) => a + b.amount, 0)}`, new Date().toISOString()].map(esc).join(",")
      );

      for (const a of db.appointments) {
        lines.push(
          ["Konsultasi", a.id, `${a.patientName} -> ${a.doctorName}`, a.specialtyName, `${a.channel.toUpperCase()} ${a.scheduledDate} ${a.scheduledTime}`, a.status, a.createdAt]
            .map(esc)
            .join(",")
        );
      }
      for (const p of db.payments) {
        lines.push(
          ["Transaksi", p.id, p.referenceId, p.referenceType, p.method, `Rp ${p.amount} (${p.status})`, p.paidAt]
            .map(esc)
            .join(",")
        );
      }
      for (const log of db.activityLogs.slice(0, 60)) {
        lines.push(
          ["Log Aktivitas", log.id, log.userName, log.role, log.action, log.target, log.timestamp]
            .map(esc)
            .join(",")
        );
      }

      store.addActivity(req.authUser!.id, req.authUser!.fullName, "admin", "Ekspor Laporan Analitik CSV", "Laporan Sistem");
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="medicare-analytics-${new Date().toISOString().slice(0, 10)}.csv"`);
      res.send(lines.join("\r\n"));
    }
  );

  // Vite dev middleware or production static serving
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("/{*path}", (_req, res) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build not found");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MediCare+ server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
