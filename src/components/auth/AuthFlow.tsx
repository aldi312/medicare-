import React, { useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  HeartPulse,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserCheck,
} from "lucide-react";
import { api, ApiError } from "../../services/api";
import { useApp } from "../../context/AppContext";
import type { UserRole } from "../../shared/types";
import {
  isNewPasswordValid,
  NEW_PASSWORD_ERROR,
} from "./password-policy";

type AuthScreen =
  | "splash"
  | "onboarding"
  | "login"
  | "register"
  | "otp"
  | "forgot"
  | "reset"
  | "staff";

const ONBOARDING_SLIDES = [
  {
    title: "Konsultasi Dokter Online 24/7",
    description:
      "Terhubung langsung dengan dokter umum dan 11 spesialisasi terverifikasi melalui chat, panggilan suara, maupun video HD.",
    icon: Stethoscope,
    accent: "from-[#087E8B] to-[#13B8A6]",
  },
  {
    title: "AI Health Assistant & Rekam Medis",
    description:
      "Dapatkan edukasi gejala awal berbasis Gemini AI serta simpan riwayat diagnosis, resep digital, dan hasil laboratorium secara terstruktur.",
    icon: Sparkles,
    accent: "from-[#173B4D] to-[#087E8B]",
  },
  {
    title: "Apotek Resmi & Antrean Rumah Sakit",
    description:
      "Tebus resep digital langsung dari apotek berizin dan pesan nomor antrean rumah sakit, klinik, atau laboratorium tanpa mengantre lama.",
    icon: HeartPulse,
    accent: "from-[#13B8A6] to-[#087E8B]",
  },
];

export function AuthFlow() {
  const { completeAuth, notify } = useApp();
  const [screen, setScreen] = useState<AuthScreen>("splash");
  const [slideIdx, setSlideIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [infoMsg, setInfoMsg] = useState("");

  // Login form
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showPass, setShowPass] = useState(false);

  // Register form
  const [regForm, setRegForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    birthDate: "1995-01-15",
    gender: "Perempuan" as "Laki-laki" | "Perempuan",
    address: "",
    password: "",
    avatarUrl: "",
  });

  // OTP & Reset
  const [otpEmail, setOtpEmail] = useState("");
  const [otpPurpose, setOtpPurpose] = useState<"register" | "reset">("register");
  const [otpCode, setOtpCode] = useState("");
  const [devOtpNotice, setDevOtpNotice] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  // Google status & Staff portal status
  const [googleStatus, setGoogleStatus] = useState<{
    configured: boolean;
    message: string;
  } | null>(null);
  const [staffStatus, setStaffStatus] = useState<{
    envConfigured: boolean;
    claimed: boolean;
    requiresClaim: boolean;
  } | null>(null);
  const [staffRole, setStaffRole] = useState<UserRole>("admin");
  const [staffPasscode, setStaffPasscode] = useState("");

  useEffect(() => {
    if (screen === "splash") {
      const timer = setTimeout(() => setScreen("onboarding"), 1300);
      return () => clearTimeout(timer);
    }
  }, [screen]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  useEffect(() => {
    if (screen === "login") {
      api.getGoogleStatus().then(setGoogleStatus).catch(() => {});
    }
    if (screen === "staff") {
      api
        .getStaffStatus()
        .then(setStaffStatus)
        .catch(() => setErrorMsg("Gagal memeriksa status portal staf dari server."));
    }
  }, [screen]);

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setErrorMsg("Format foto harus PNG, JPG, atau WEBP (SVG tidak didukung).");
      e.target.value = "";
      return;
    }
    if (file.size > 400_000) {
      setErrorMsg("Ukuran foto profil maksimal 400 KB.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRegForm((prev) => ({ ...prev, avatarUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setInfoMsg("");
    setLoading(true);
    try {
      const res = await api.login(loginEmail, loginPassword);
      await completeAuth(res.token);
      notify(`Selamat datang kembali, ${res.user.fullName}`, "success");
    } catch (err) {
      if (err instanceof ApiError && err.data?.requiresOtp) {
        setOtpEmail(String(err.data.email || loginEmail));
        setOtpPurpose("register");
        setDevOtpNotice(String(err.data.devOtpNotice || ""));
        setScreen("otp");
      } else {
        setErrorMsg(err instanceof Error ? err.message : "Gagal masuk.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!isNewPasswordValid(regForm.password)) {
      setErrorMsg(NEW_PASSWORD_ERROR);
      return;
    }
    setLoading(true);
    try {
      const res = await api.register(regForm);
      setOtpEmail(res.email);
      setOtpPurpose("register");
      setDevOtpNotice(res.devOtpNotice);
      setResendCooldown(30);
      setScreen("otp");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Registrasi gagal.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await api.verifyOtp(otpEmail, otpCode, otpPurpose);
      if (otpPurpose === "register" && res.token) {
        await completeAuth(res.token);
        notify("Akun terverifikasi. Selamat datang di MediCare+!", "success");
      } else {
        setScreen("reset");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Verifikasi OTP gagal.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await api.forgotPassword(loginEmail);
      setOtpEmail(loginEmail);
      setOtpPurpose("reset");
      setDevOtpNotice(res.devOtpNotice);
      setResendCooldown(30);
      setScreen("otp");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengirim OTP pemulihan.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!isNewPasswordValid(newPassword)) {
      setErrorMsg(NEW_PASSWORD_ERROR);
      return;
    }
    setLoading(true);
    try {
      const res = await api.resetPassword(otpEmail, otpCode, newPassword);
      setInfoMsg(res.message);
      setOtpCode("");
      setNewPassword("");
      setScreen("login");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengatur ulang kata sandi.");
    } finally {
      setLoading(false);
    }
  };

  const handleDemoPatient = async () => {
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await api.demoPatientLogin();
      await completeAuth(res.token);
      notify("Masuk ke mode simulasi pasien MediCare+", "success");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal masuk mode simulasi.");
    } finally {
      setLoading(false);
    }
  };

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (staffStatus?.requiresClaim && !isNewPasswordValid(staffPasscode)) {
      setErrorMsg(NEW_PASSWORD_ERROR);
      return;
    }
    setLoading(true);
    try {
      const res = staffStatus?.requiresClaim
        ? await api.claimStaffPasscode(staffPasscode, staffRole)
        : await api.staffLogin(staffPasscode, staffRole);
      await completeAuth(res.token);
      notify(`Masuk portal ${staffRole.toUpperCase()}`, "success");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Autentikasi portal staf gagal.");
    } finally {
      setLoading(false);
    }
  };

  if (screen === "splash") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#173B4D] via-[#087E8B] to-[#13B8A6] text-white flex flex-col items-center justify-center p-6">
        <div className="w-20 h-20 rounded-3xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shadow-xl mb-6">
          <HeartPulse className="w-10 h-10 text-white" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight">MediCare+</h1>
        <p className="text-sm text-white/80 mt-2">
          Layanan Kesehatan Digital Terintegrasi
        </p>
        <button
          type="button"
          onClick={() => setScreen("onboarding")}
          className="mt-10 px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-medium transition-colors min-h-[44px]"
        >
          Lanjutkan
        </button>
      </div>
    );
  }

  if (screen === "onboarding") {
    const slide = ONBOARDING_SLIDES[slideIdx];
    const SlideIcon = slide.icon;
    return (
      <div className="min-h-screen bg-[#F5F8FC] flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-4xl bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden grid md:grid-cols-2">
          <div
            className={`bg-gradient-to-br ${slide.accent} text-white p-8 sm:p-10 flex flex-col justify-between min-h-[300px]`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
                  <HeartPulse className="w-5 h-5" />
                </div>
                <span className="font-bold text-lg tracking-tight">MediCare+</span>
              </div>
              <button
                type="button"
                onClick={() => setScreen("login")}
                className="text-xs font-semibold text-white/85 hover:text-white min-h-[40px] px-2"
              >
                Lewati
              </button>
            </div>
            <div className="my-8">
              <div className="w-16 h-16 rounded-2xl bg-white/15 backdrop-blur-sm flex items-center justify-center mb-6">
                <SlideIcon className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-2xl font-bold leading-snug text-balance">
                {slide.title}
              </h2>
              <p className="text-sm text-white/85 mt-3 leading-relaxed">
                {slide.description}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {ONBOARDING_SLIDES.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Slide ${idx + 1}`}
                  onClick={() => setSlideIdx(idx)}
                  className={`h-2 rounded-full transition-all ${
                    idx === slideIdx ? "w-8 bg-white" : "w-2 bg-white/40"
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="p-8 sm:p-10 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold text-[#087E8B]">
                Ekosistem Kesehatan Modern
              </p>
              <h3 className="text-xl font-bold text-[#173B4D] mt-2">
                Satu aplikasi untuk perawatan online & kunjungan klinik
              </h3>
              <ul className="mt-6 space-y-4 text-sm text-[#173B4D]">
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#13B8A6] shrink-0 mt-0.5" />
                  <span>Konsultasi video/audio/chat dengan dokter ber-STR & SIP resmi</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#13B8A6] shrink-0 mt-0.5" />
                  <span>AI Health Assistant 24 jam didukung Gemini API dengan deteksi tanda bahaya</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#13B8A6] shrink-0 mt-0.5" />
                  <span>Rekam Medis Digital (EMR) terenkripsi dan unduh laporan PDF</span>
                </li>
              </ul>
            </div>

            <div className="mt-8 space-y-3">
              {slideIdx < ONBOARDING_SLIDES.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setSlideIdx((i) => i + 1)}
                  className="w-full min-h-[48px] rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Berikutnya</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setScreen("login")}
                  className="w-full min-h-[48px] rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Mulai Gunakan MediCare+</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handleDemoPatient}
                disabled={loading}
                className="w-full min-h-[44px] rounded-xl bg-[#E8F5F7] hover:bg-[#d7eef2] text-[#087E8B] font-semibold text-sm transition-colors"
              >
                {loading ? "Menyiapkan Sesi..." : "Jelajahi Langsung sebagai Pasien Simulasi"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F8FC] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-5xl bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden grid lg:grid-cols-12">
        {/* Brand Side Panel */}
        <div className="lg:col-span-5 bg-gradient-to-br from-[#173B4D] via-[#087E8B] to-[#13B8A6] text-white p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                <HeartPulse className="w-5 h-5" />
              </div>
              <span className="text-xl font-bold tracking-tight">MediCare+</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold mt-8 leading-tight text-balance">
              Layanan Kesehatan Terpercaya dalam Genggaman
            </h1>
            <p className="text-sm text-white/80 mt-3 leading-relaxed">
              Akses konsultasi dokter, asisten kesehatan AI, apotek berizin, dan riwayat rekam medis Anda secara aman.
            </p>
          </div>

          <div className="mt-8 space-y-3 bg-white/10 backdrop-blur-sm rounded-2xl p-4 border border-white/15">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>Keamanan & Privasi Medis</span>
            </div>
            <p className="text-xs text-white/80 leading-relaxed">
              Dilengkapi kontrol akses berbasis peran (Pasien, Dokter, Apoteker, Admin), verifikasi OTP, serta perlindungan rekam medis pasien.
            </p>
          </div>
        </div>

        {/* Interactive Form Panel */}
        <div className="lg:col-span-7 p-6 sm:p-10">
          {/* Top Mode Tabs */}
          <div className="flex flex-wrap items-center gap-2 pb-6 border-b border-slate-100">
            <button
              type="button"
              onClick={() => {
                setErrorMsg("");
                setScreen("login");
              }}
              className={`px-4 py-2 rounded-xl text-xs font-semibold min-h-[40px] transition-colors ${
                screen === "login"
                  ? "bg-[#087E8B] text-white"
                  : "bg-slate-100 text-[#173B4D] hover:bg-slate-200"
              }`}
            >
              Masuk Pasien
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMsg("");
                setScreen("register");
              }}
              className={`px-4 py-2 rounded-xl text-xs font-semibold min-h-[40px] transition-colors ${
                screen === "register"
                  ? "bg-[#087E8B] text-white"
                  : "bg-slate-100 text-[#173B4D] hover:bg-slate-200"
              }`}
            >
              Daftar Akun
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMsg("");
                setScreen("staff");
              }}
              className={`px-4 py-2 rounded-xl text-xs font-semibold min-h-[40px] transition-colors ${
                screen === "staff"
                  ? "bg-[#173B4D] text-white"
                  : "bg-slate-100 text-[#173B4D] hover:bg-slate-200"
              }`}
            >
              Portal Dokter / Apoteker / Admin
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm"
            >
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm">
              {infoMsg}
            </div>
          )}

          {screen === "login" && (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[#173B4D]">Masuk ke MediCare+</h2>
                <p className="text-xs sm:text-sm text-[#81909D] mt-1">
                  Gunakan email & kata sandi terdaftar atau jelajahi mode simulasi pasien.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#173B4D] mb-1.5">
                  Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#81909D] absolute left-3.5 top-3.5" />
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#087E8B]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#173B4D]">Kata Sandi</label>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg("");
                      setScreen("forgot");
                    }}
                    className="text-xs font-semibold text-[#087E8B] hover:underline"
                  >
                    Lupa Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#81909D] absolute left-3.5 top-3.5" />
                  <input
                    type={showPass ? "text" : "password"}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#087E8B]"
                  />
                  <button
                    type="button"
                    aria-label="Lihat kata sandi"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-2 top-1.5 p-2 text-[#81909D] hover:text-[#173B4D]"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white font-semibold text-sm transition-colors disabled:opacity-60"
              >
                {loading ? "Memverifikasi..." : "Masuk dengan Email"}
              </button>

              <div className="grid sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleDemoPatient}
                  disabled={loading}
                  className="min-h-[44px] px-4 rounded-xl bg-[#E8F5F7] hover:bg-[#d6edf1] text-[#087E8B] text-xs font-semibold transition-colors flex items-center justify-center gap-2"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Masuk Pasien Simulasi</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    notify(
                      googleStatus?.message ||
                        "Integrasi Google Sign-In disiapkan (memerlukan GOOGLE_CLIENT_ID).",
                      "info"
                    )
                  }
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#173B4D] text-xs font-semibold transition-colors flex items-center justify-center gap-2"
                >
                  <Activity className="w-4 h-4 text-[#087E8B]" />
                  <span>Google Sign-In (Siap Konfigurasi)</span>
                </button>
              </div>
              {googleStatus && !googleStatus.configured && (
                <p className="text-[11px] text-[#81909D] leading-relaxed">
                  Catatan integrasi: {googleStatus.message}
                </p>
              )}
            </form>
          )}

          {screen === "register" && (
            <form onSubmit={handleRegister} className="mt-5 space-y-3.5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-[#173B4D]">Registrasi Pasien Baru</h2>
                  <p className="text-xs text-[#81909D]">Lengkapi data diri untuk rekam medis akurat.</p>
                </div>
                <label className="cursor-pointer flex items-center gap-2 px-3 py-2 rounded-xl bg-[#E8F5F7] text-[#087E8B] text-xs font-semibold min-h-[40px]">
                  <Camera className="w-4 h-4" />
                  <span>{regForm.avatarUrl ? "Foto Siap" : "Foto Profil"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#173B4D] mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    value={regForm.fullName}
                    onChange={(e) => setRegForm((p) => ({ ...p, fullName: e.target.value }))}
                    placeholder="Contoh: Nadia Kusuma"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#173B4D] mb-1">
                    Nomor Telepon
                  </label>
                  <input
                    type="tel"
                    required
                    value={regForm.phone}
                    onChange={(e) => setRegForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="0812xxxxxxxx"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#173B4D] mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={regForm.email}
                    onChange={(e) => setRegForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="email@domain.com"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#173B4D] mb-1">
                    Kata Sandi (min. 8 karakter)
                  </label>
                  <input
                    type="password"
                    value={regForm.password}
                    onChange={(e) => setRegForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="Buat kata sandi"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#173B4D] mb-1">
                    Tanggal Lahir
                  </label>
                  <input
                    type="date"
                    required
                    value={regForm.birthDate}
                    onChange={(e) => setRegForm((p) => ({ ...p, birthDate: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#173B4D] mb-1">
                    Jenis Kelamin
                  </label>
                  <select
                    value={regForm.gender}
                    onChange={(e) =>
                      setRegForm((p) => ({
                        ...p,
                        gender: e.target.value as "Laki-laki" | "Perempuan",
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="Perempuan">Perempuan</option>
                    <option value="Laki-laki">Laki-laki</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#173B4D] mb-1">
                  Alamat Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={regForm.address}
                  onChange={(e) => setRegForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Jl. Sudirman No. 10, Jakarta Selatan"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white font-semibold text-sm transition-colors"
              >
                {loading ? "Mendaftarkan Akun..." : "Daftar & Kirim Kode OTP"}
              </button>
            </form>
          )}

          {screen === "otp" && (
            <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
              <h2 className="text-xl font-bold text-[#173B4D]">Verifikasi Kode OTP</h2>
              <p className="text-xs sm:text-sm text-[#81909D]">
                Masukkan 6 digit kode verifikasi yang dikirim untuk <strong className="text-[#173B4D]">{otpEmail}</strong>.
              </p>
              {devOtpNotice && (
                <div className="p-3 rounded-xl bg-[#E8F5F7] border border-[#087E8B]/20 text-xs font-mono text-[#173B4D]">
                  {devOtpNotice}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#173B4D] mb-1.5">
                  Kode OTP 6 Digit
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-center text-lg font-mono tracking-[0.4em]"
                />
              </div>
              <button
                type="submit"
                disabled={loading || otpCode.length < 6}
                className="w-full min-h-[48px] rounded-xl bg-[#087E8B] text-white font-semibold text-sm disabled:opacity-50"
              >
                {loading ? "Memverifikasi..." : "Verifikasi OTP"}
              </button>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg("");
                    setInfoMsg("");
                    setScreen("login");
                  }}
                  className="text-[#81909D] hover:text-[#173B4D]"
                >
                  Kembali ke Login
                </button>
                <button
                  type="button"
                  disabled={resendCooldown > 0}
                  onClick={async () => {
                    setErrorMsg("");
                    try {
                      const res = await api.resendOtp(otpEmail, otpPurpose);
                      setDevOtpNotice(res.devOtpNotice);
                      setResendCooldown(30);
                    } catch (err) {
                      setErrorMsg(err instanceof Error ? err.message : "Gagal kirim ulang OTP.");
                    }
                  }}
                  className="font-semibold text-[#087E8B] disabled:text-[#81909D]"
                >
                  {resendCooldown > 0 ? `Kirim Ulang (${resendCooldown}s)` : "Kirim Ulang OTP"}
                </button>
              </div>
            </form>
          )}

          {screen === "forgot" && (
            <form onSubmit={handleForgot} className="mt-6 space-y-4">
              <h2 className="text-xl font-bold text-[#173B4D]">Lupa Kata Sandi</h2>
              <p className="text-xs sm:text-sm text-[#81909D]">
                Masukkan email akun MediCare+ Anda untuk menerima kode OTP pemulihan.
              </p>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-xl bg-[#087E8B] text-white font-semibold text-sm"
              >
                {loading ? "Mengirim OTP..." : "Kirim Kode Pemulihan"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg("");
                  setInfoMsg("");
                  setScreen("login");
                }}
                className="text-xs font-semibold text-[#087E8B]"
              >
                Kembali ke Login
              </button>
            </form>
          )}

          {screen === "reset" && (
            <form onSubmit={handleResetPassword} className="mt-6 space-y-4">
              <h2 className="text-xl font-bold text-[#173B4D]">Buat Kata Sandi Baru</h2>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Kata sandi baru (minimal 8 karakter)"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-xl bg-[#087E8B] text-white font-semibold text-sm"
              >
                {loading ? "Menyimpan..." : "Simpan Kata Sandi Baru"}
              </button>
            </form>
          )}

          {screen === "staff" && (
            <form onSubmit={handleStaffSubmit} className="mt-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#173B4D] text-white flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#173B4D]">
                    {staffStatus?.requiresClaim
                      ? "Aktivasi Awal Passcode Portal Staf"
                      : "Masuk Portal Staf & Administrator"}
                  </h2>
                  <p className="text-xs text-[#81909D] mt-0.5">
                    {staffStatus?.requiresClaim
                      ? "Belum ada ADMIN_PASSCODE pada server. Buat passcode portal staf pertama Anda (disimpan terenkripsi di server)."
                      : "Masukkan passcode portal staf dan pilih peran yang sesuai."}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#173B4D] mb-1.5">
                  Pilih Peran Portal
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { role: "doctor", label: "Dokter" },
                      { role: "pharmacist", label: "Apoteker" },
                      { role: "admin", label: "Admin" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.role}
                      type="button"
                      onClick={() => setStaffRole(item.role)}
                      className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors min-h-[44px] ${
                        staffRole === item.role
                          ? "bg-[#173B4D] text-white border-[#173B4D]"
                          : "bg-white text-[#173B4D] border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#173B4D] mb-1.5">
                  {staffStatus?.requiresClaim ? "Buat Passcode Baru (Min. 8 Karakter)" : "Passcode Staf"}
                </label>
                <input
                  type="password"
                  required={!staffStatus?.requiresClaim}
                  value={staffPasscode}
                  onChange={(e) => setStaffPasscode(e.target.value)}
                  placeholder="Masukkan passcode portal"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-xl bg-[#173B4D] hover:bg-[#0f2936] text-white font-semibold text-sm transition-colors"
              >
                {loading
                  ? "Memproses..."
                  : staffStatus?.requiresClaim
                    ? `Simpan Passcode & Masuk sebagai ${staffRole.toUpperCase()}`
                    : `Masuk Portal ${staffRole.toUpperCase()}`}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
