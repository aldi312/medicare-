import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  Bell,
  CalendarCheck,
  Camera,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileHeart,
  HelpCircle,
  Laptop,
  Loader2,
  Lock,
  LogOut,
  Pill,
  Plus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserX,
  Users,
  X,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { api } from "../../services/api";
import {
  isNewPasswordValid,
  NEW_PASSWORD_ERROR,
} from "../auth/password-policy";
import type {
  FamilyMedicationReminder,
  FamilyMember,
  MedicalRecord,
} from "../../shared/types";
import { Avatar, EmptyState, formatDateTimeId } from "../common/UiPrimitives";

const FAQ_ITEMS = [
  {
    q: "Apakah AI Health Assistant dapat menggantikan pemeriksaan dokter?",
    a: "Tidak. AI Health Assistant hanya memberikan edukasi kesehatan awal dan rekomendasi spesialisasi. Diagnosis medis resmi serta resep obat hanya diterbitkan oleh dokter ber-STR & SIP.",
  },
  {
    q: "Bagaimana cara membeli obat keras yang memerlukan resep dokter?",
    a: "Anda dapat memilih Resep Digital yang diterbitkan dokter setelah konsultasi di MediCare+, atau mengunggah foto resep fisik yang jelas saat checkout untuk diverifikasi oleh Apoteker Berizin.",
  },
  {
    q: "Apakah rekam medis saya aman dan dapat diunduh?",
    a: "Ya, catatan klinis dienkripsi dengan AES-256-GCM saat disimpan dan akses dibatasi menggunakan kontrol akses berbasis peran (RBAC) serta persetujuan keluarga.",
  },
];

export function ProfileModule() {
  const {
    data,
    isLoadingData,
    dataError,
    refreshData,
    logout,
    setRoute,
    setBookingFamilyMemberId,
    notify,
  } = useApp();
  const user = data?.user;
  const familyMembers = data?.familyMembers ?? [];
  const sessions = data?.sessions ?? [];
  const activityLogs = data?.userActivityLogs ?? [];

  const [tab, setTab] = useState<"profil" | "keluarga" | "keamanan" | "bantuan">("profil");

  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName ?? "",
    phone: user?.phone ?? "",
    birthDate: user?.birthDate ?? "",
    gender: (user?.gender ?? "Perempuan") as "Laki-laki" | "Perempuan",
    address: user?.address ?? "",
    bloodType: user?.bloodType ?? "",
    avatarUrl: user?.avatarUrl ?? "",
  });

  const [familyForm, setFamilyForm] = useState({
    fullName: "",
    relationship: "Anak" as "Pasangan" | "Anak" | "Orang Tua" | "Saudara",
    birthDate: "2020-01-01",
    gender: "Perempuan" as "Laki-laki" | "Perempuan",
    bloodType: "O+",
    consentGranted: false,
    notes: "",
  });

  // Family editing, reminders & medical records modal states
  const [editingMember, setEditingMember] = useState<FamilyMember | null>(null);
  const [editMemberForm, setEditMemberForm] = useState({
    fullName: "",
    relationship: "Anak" as "Pasangan" | "Anak" | "Orang Tua" | "Saudara",
    birthDate: "",
    gender: "Perempuan" as "Laki-laki" | "Perempuan",
    bloodType: "",
    notes: "",
  });
  const [remindersMember, setRemindersMember] = useState<FamilyMember | null>(null);
  const [newReminder, setNewReminder] = useState({
    medicineName: "",
    dosage: "",
    time: "08:00",
  });
  const [recordsModal, setRecordsModal] = useState<{
    member: FamilyMember;
    records: MedicalRecord[];
    error?: string;
    loading: boolean;
  } | null>(null);

  const [passForm, setPassForm] = useState({ currentPassword: "", newPassword: "" });
  const [notifPrefs, setNotifPrefs] = useState({
    consultReminder: user?.notificationPreferences?.consultReminder ?? true,
    medsReminder: user?.notificationPreferences?.medsReminder ?? true,
    labUpdates: user?.notificationPreferences?.labUpdates ?? true,
  });
  const [privacyPrefs, setPrivacyPrefs] = useState({
    shareMedicalWithFamily: user?.privacySettings?.shareMedicalWithFamily ?? true,
    allowAiHistory: user?.privacySettings?.allowAiHistory ?? true,
    encryptedNotesEnabled: user?.privacySettings?.encryptedNotesEnabled ?? true,
  });

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingFamily, setSavingFamily] = useState(false);
  const [deletingFamilyId, setDeletingFamilyId] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);
  const [savingSecurity, setSavingSecurity] = useState(false);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [legalDoc, setLegalDoc] = useState<"privasi" | "syarat" | null>(null);

  useEffect(() => {
    if (!user) return;
    setProfileForm({
      fullName: user.fullName ?? "",
      phone: user.phone ?? "",
      birthDate: user.birthDate ?? "",
      gender: user.gender ?? "Perempuan",
      address: user.address ?? "",
      bloodType: user.bloodType ?? "",
      avatarUrl: user.avatarUrl ?? "",
    });
    setNotifPrefs({
      consultReminder: user.notificationPreferences?.consultReminder ?? true,
      medsReminder: user.notificationPreferences?.medsReminder ?? true,
      labUpdates: user.notificationPreferences?.labUpdates ?? true,
    });
    setPrivacyPrefs({
      shareMedicalWithFamily: user.privacySettings?.shareMedicalWithFamily ?? true,
      allowAiHistory: user.privacySettings?.allowAiHistory ?? true,
      encryptedNotesEnabled: user.privacySettings?.encryptedNotesEnabled ?? true,
    });
  }, [user]);

  if (isLoadingData && !user) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-8 flex items-center justify-center gap-2 text-sm text-[#81909D]">
        <Loader2 className="w-5 h-5 animate-spin text-[#087E8B]" />
        <span>Memuat profil pengguna...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <EmptyState
        icon={<AlertCircle className="w-6 h-6" />}
        title="Profil Tidak Tersedia"
        description={dataError ?? "Data profil belum dapat dimuat saat ini."}
        actionLabel="Muat Ulang"
        onAction={refreshData}
      />
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.updateProfile(profileForm);
      await refreshData();
      notify("Profil pribadi berhasil diperbarui.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal memperbarui profil.", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      notify("Format foto harus PNG, JPG, atau WEBP (SVG tidak didukung).", "error");
      e.target.value = "";
      return;
    }
    if (file.size > 400_000) {
      notify("Ukuran foto maksimal 400 KB.", "error");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setProfileForm((p) => ({ ...p, avatarUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFamily(true);
    try {
      await api.addFamilyMember(familyForm);
      setFamilyForm({
        fullName: "",
        relationship: "Anak",
        birthDate: "2020-01-01",
        gender: "Perempuan",
        bloodType: "O+",
        consentGranted: false,
        notes: "",
      });
      await refreshData();
      notify("Anggota keluarga berhasil ditambahkan.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menambah keluarga.", "error");
    } finally {
      setSavingFamily(false);
    }
  };

  const openEditMember = (fm: FamilyMember) => {
    setEditingMember(fm);
    setEditMemberForm({
      fullName: fm.fullName,
      relationship: fm.relationship,
      birthDate: fm.birthDate,
      gender: fm.gender,
      bloodType: fm.bloodType ?? "",
      notes: fm.notes ?? "",
    });
  };

  const handleSaveEditMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setSavingFamily(true);
    try {
      await api.updateFamilyMember(editingMember.id, editMemberForm);
      await refreshData();
      setEditingMember(null);
      notify("Profil anggota keluarga diperbarui.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal memperbarui anggota.", "error");
    } finally {
      setSavingFamily(false);
    }
  };

  const handleToggleFamilyConsent = async (fm: FamilyMember) => {
    try {
      await api.updateFamilyMember(fm.id, { consentGranted: !fm.consentGranted });
      await refreshData();
      notify(
        !fm.consentGranted
          ? `Persetujuan rekam medis ${fm.fullName} diaktifkan.`
          : `Persetujuan rekam medis ${fm.fullName} dicabut.`,
        "info"
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal memperbarui persetujuan.", "error");
    }
  };

  const handleViewFamilyRecords = async (fm: FamilyMember) => {
    setRecordsModal({ member: fm, records: [], loading: true });
    try {
      const res = await api.getFamilyMemberRecords(fm.id);
      setRecordsModal({ member: res.member, records: res.records, loading: false });
    } catch (err) {
      setRecordsModal({
        member: fm,
        records: [],
        error: err instanceof Error ? err.message : "Akses rekam medis ditolak.",
        loading: false,
      });
    }
  };

  const handleAddFamilyReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remindersMember || !newReminder.medicineName.trim()) return;
    const item: FamilyMedicationReminder = {
      id: `frem-${Date.now()}`,
      medicineName: newReminder.medicineName.trim(),
      dosage: newReminder.dosage.trim() || "1 dosis",
      time: newReminder.time,
      enabled: true,
    };
    const updated = [...(remindersMember.medicationReminders ?? []), item];
    try {
      const res = await api.updateFamilyMember(remindersMember.id, {
        medicationReminders: updated,
      });
      setRemindersMember(res.member);
      setNewReminder({ medicineName: "", dosage: "", time: "08:00" });
      await refreshData();
      notify("Pengingat obat keluarga ditambahkan.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menambah pengingat.", "error");
    }
  };

  const handleToggleReminder = async (remId: string) => {
    if (!remindersMember) return;
    const updated = (remindersMember.medicationReminders ?? []).map((r) =>
      r.id === remId ? { ...r, enabled: !r.enabled } : r
    );
    const res = await api.updateFamilyMember(remindersMember.id, {
      medicationReminders: updated,
    });
    setRemindersMember(res.member);
    await refreshData();
  };

  const handleDeleteReminder = async (remId: string) => {
    if (!remindersMember) return;
    const updated = (remindersMember.medicationReminders ?? []).filter((r) => r.id !== remId);
    const res = await api.updateFamilyMember(remindersMember.id, {
      medicationReminders: updated,
    });
    setRemindersMember(res.member);
    await refreshData();
  };

  const handleDeleteFamily = async (id: string) => {
    setDeletingFamilyId(id);
    try {
      await api.deleteFamilyMember(id);
      await refreshData();
      notify("Data keluarga dihapus.", "info");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menghapus anggota keluarga.", "error");
    } finally {
      setDeletingFamilyId(null);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isNewPasswordValid(passForm.newPassword)) {
      notify(NEW_PASSWORD_ERROR, "error");
      return;
    }
    setSavingPassword(true);
    try {
      const res = await api.changePassword(
        passForm.currentPassword,
        passForm.newPassword
      );
      setPassForm({ currentPassword: "", newPassword: "" });
      notify(res.message, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal mengganti kata sandi.", "error");
    } finally {
      setSavingPassword(false);
    }
  };

  const toggle2FA = async () => {
    setSavingSecurity(true);
    try {
      await api.updateProfile({ twoFactorEnabled: !user.twoFactorEnabled });
      await refreshData();
      notify("Pengaturan keamanan verifikasi dua langkah diperbarui.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal mengubah pengaturan.", "error");
    } finally {
      setSavingSecurity(false);
    }
  };

  const toggleConsent = async () => {
    setSavingSecurity(true);
    try {
      await api.updatePrivacySettings({
        privacyConsentAccepted: !user.privacyConsentAccepted,
      });
      await refreshData();
      notify("Preferensi persetujuan privasi diperbarui.", "info");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal mengubah privasi.", "error");
    } finally {
      setSavingSecurity(false);
    }
  };

  const handlePrivacyChange = async (
    key: "shareMedicalWithFamily" | "allowAiHistory" | "encryptedNotesEnabled",
    value: boolean
  ) => {
    const prev = privacyPrefs;
    const next = { ...privacyPrefs, [key]: value };
    setPrivacyPrefs(next);
    try {
      await api.updatePrivacySettings(next);
      await refreshData();
      notify("Pengaturan privasi disimpan.", "success");
    } catch (err) {
      setPrivacyPrefs(prev);
      notify(err instanceof Error ? err.message : "Gagal menyimpan privasi.", "error");
    }
  };

  const handleNotifPrefChange = async (
    key: "consultReminder" | "medsReminder" | "labUpdates",
    value: boolean
  ) => {
    const prev = notifPrefs;
    const updated = { ...notifPrefs, [key]: value };
    setNotifPrefs(updated);
    try {
      await api.updateProfile({ notificationPreferences: updated });
      await refreshData();
      notify("Preferensi pengingat disimpan.", "success");
    } catch (err) {
      setNotifPrefs(prev);
      notify(err instanceof Error ? err.message : "Gagal menyimpan preferensi pengingat.", "error");
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingSessionId(sessionId);
    try {
      await api.revokeSession(sessionId);
      await refreshData();
      notify("Sesi perangkat berhasil dicabut.", "info");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal mencabut sesi.", "error");
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeletingAccount(true);
    try {
      const res = await api.deleteAccount(deletePassword);
      notify(res.message, "info");
      setShowDeleteModal(false);
      await logout();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menghapus akun.", "error");
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Summary */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar src={user.avatarUrl} name={user.fullName} size="xl" />
          <div>
            <h1 className="text-xl font-bold text-[#173B4D]">{user.fullName}</h1>
            <p className="text-xs sm:text-sm text-[#81909D]">
              {user.email} · {user.phone}
            </p>
            <p className="text-xs font-semibold text-[#087E8B] mt-1 capitalize">
              Peran: {user.role} · {user.isVerified ? "Akun Terverifikasi" : "Menunggu Verifikasi"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold flex items-center gap-2 min-h-[44px]"
        >
          <LogOut className="w-4 h-4" />
          <span>Keluar (Logout)</span>
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: "profil", label: "Informasi Pribadi" },
            { id: "keluarga", label: `Kesehatan Keluarga (${familyMembers.length})` },
            { id: "keamanan", label: "Keamanan, Sesi & Privasi" },
            { id: "bantuan", label: "Pusat Bantuan, FAQ & Kebijakan" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px] ${
              tab === t.id
                ? "bg-[#087E8B] text-white"
                : "bg-white border border-slate-200 text-[#173B4D]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "profil" && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#173B4D]">Edit Profil Pengguna</h2>
            <label className="cursor-pointer px-3.5 py-2 rounded-xl bg-[#E8F5F7] text-[#087E8B] text-xs font-semibold flex items-center gap-1.5 min-h-[40px]">
              <Camera className="w-4 h-4" />
              <span>Ganti Foto</span>
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleAvatarUpload} className="hidden" />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Nama Lengkap</label>
              <input
                type="text"
                required
                value={profileForm.fullName}
                onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Nomor Telepon</label>
              <input
                type="tel"
                required
                value={profileForm.phone}
                onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Tanggal Lahir</label>
              <input
                type="date"
                value={profileForm.birthDate}
                onChange={(e) => setProfileForm((p) => ({ ...p, birthDate: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Jenis Kelamin</label>
              <select
                value={profileForm.gender}
                onChange={(e) =>
                  setProfileForm((p) => ({
                    ...p,
                    gender: e.target.value as "Laki-laki" | "Perempuan",
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="Perempuan">Perempuan</option>
                <option value="Laki-laki">Laki-laki</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Golongan Darah</label>
              <input
                type="text"
                value={profileForm.bloodType}
                onChange={(e) => setProfileForm((p) => ({ ...p, bloodType: e.target.value }))}
                placeholder="Contoh: O+, A-, AB"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Alamat Lengkap</label>
              <input
                type="text"
                value={profileForm.address}
                onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setRoute("aktivitas")}
              className="text-xs font-semibold text-[#087E8B] hover:underline"
            >
              Lihat Riwayat Aktivitas Akun
            </button>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-6 py-2.5 rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white text-sm font-semibold min-h-[44px] disabled:opacity-50"
            >
              {savingProfile ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </div>
        </form>
      )}

      {/* Family Health Management Tab */}
      {tab === "keluarga" && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-3">
            {familyMembers.length === 0 ? (
              <EmptyState
                icon={<Users className="w-6 h-6" />}
                title="Belum Ada Data Anggota Keluarga"
                description="Tambahkan pasangan, anak, atau orang tua untuk mengelola konsultasi, obat, dan riwayat medis keluarga."
              />
            ) : (
              familyMembers.map((fm) => (
                <div
                  key={fm.id}
                  className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={fm.fullName} size="md" />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-[#173B4D]">{fm.fullName}</p>
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                              fm.consentGranted
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {fm.consentGranted ? "Persetujuan Medis Aktif" : "Akses Medis Terkunci"}
                          </span>
                        </div>
                        <p className="text-xs text-[#81909D] mt-0.5">
                          {fm.relationship} · {fm.gender} · Lahir {fm.birthDate} · Gol. Darah{" "}
                          {fm.bloodType || "-"}
                        </p>
                        {fm.notes && (
                          <p className="text-xs text-[#173B4D] mt-1">Catatan: {fm.notes}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Edit anggota keluarga"
                        onClick={() => openEditMember(fm)}
                        className="p-2 rounded-xl text-[#087E8B] hover:bg-[#E8F5F7]"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Hapus anggota keluarga"
                        disabled={deletingFamilyId === fm.id}
                        onClick={() => handleDeleteFamily(fm.id)}
                        className="p-2 rounded-xl text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Consent Switch */}
                  <label className="flex items-center justify-between gap-3 bg-[#F5F8FC] rounded-2xl px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-[#173B4D]">
                      Persetujuan Berbagi Rekam Medis Anggota Keluarga
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(fm.consentGranted)}
                      onChange={() => handleToggleFamilyConsent(fm)}
                      className="w-4 h-4 accent-[#087E8B]"
                    />
                  </label>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBookingFamilyMemberId(fm.id);
                        setRoute("konsultasi");
                      }}
                      className="px-3 py-2 rounded-xl bg-[#087E8B] text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <CalendarCheck className="w-3.5 h-3.5" />
                      <span>Konsultasi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleViewFamilyRecords(fm)}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-[#173B4D] text-xs font-semibold flex items-center gap-1.5"
                    >
                      <FileHeart className="w-3.5 h-3.5 text-[#087E8B]" />
                      <span>Riwayat Medis</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRemindersMember(fm)}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-[#173B4D] text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Pill className="w-3.5 h-3.5 text-[#087E8B]" />
                      <span>Pengingat Obat ({fm.medicationReminders?.length ?? 0})</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleAddFamily}
            className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3 h-fit"
          >
            <h2 className="text-base font-bold text-[#173B4D] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#087E8B]" />
              <span>Tambah Anggota Keluarga</span>
            </h2>
            <input
              type="text"
              required
              value={familyForm.fullName}
              onChange={(e) => setFamilyForm((f) => ({ ...f, fullName: e.target.value }))}
              placeholder="Nama lengkap"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={familyForm.relationship}
                onChange={(e) =>
                  setFamilyForm((f) => ({
                    ...f,
                    relationship: e.target.value as "Pasangan" | "Anak" | "Orang Tua" | "Saudara",
                  }))
                }
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="Pasangan">Pasangan</option>
                <option value="Anak">Anak</option>
                <option value="Orang Tua">Orang Tua</option>
                <option value="Saudara">Saudara</option>
              </select>
              <select
                value={familyForm.gender}
                onChange={(e) =>
                  setFamilyForm((f) => ({
                    ...f,
                    gender: e.target.value as "Laki-laki" | "Perempuan",
                  }))
                }
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="Perempuan">Perempuan</option>
                <option value="Laki-laki">Laki-laki</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={familyForm.birthDate}
                onChange={(e) => setFamilyForm((f) => ({ ...f, birthDate: e.target.value }))}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="text"
                value={familyForm.bloodType}
                onChange={(e) => setFamilyForm((f) => ({ ...f, bloodType: e.target.value }))}
                placeholder="Gol. Darah"
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <input
              type="text"
              value={familyForm.notes}
              onChange={(e) => setFamilyForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Catatan medis / alergi (opsional)"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <label className="flex items-center gap-2 text-xs text-[#173B4D]">
              <input
                type="checkbox"
                checked={familyForm.consentGranted}
                onChange={(e) =>
                  setFamilyForm((f) => ({ ...f, consentGranted: e.target.checked }))
                }
                className="accent-[#087E8B]"
              />
              <span>Aktifkan persetujuan berbagi rekam medis</span>
            </label>
            <button
              type="submit"
              disabled={savingFamily}
              className="w-full min-h-[44px] rounded-xl bg-[#087E8B] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>{savingFamily ? "Menyimpan..." : "Simpan Anggota Keluarga"}</span>
            </button>
          </form>
        </div>
      )}

      {/* Security, Sessions, Privacy & Audit Tab */}
      {tab === "keamanan" && (
        <div className="space-y-5">
          <div className="grid lg:grid-cols-2 gap-5">
            <form
              onSubmit={handleChangePassword}
              className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-4"
            >
              <h2 className="text-base font-bold text-[#173B4D] flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#087E8B]" />
                <span>Pengaturan Kata Sandi</span>
              </h2>
              <input
                type="password"
                required
                value={passForm.currentPassword}
                onChange={(e) =>
                  setPassForm((p) => ({ ...p, currentPassword: e.target.value }))
                }
                placeholder="Kata sandi saat ini"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="password"
                value={passForm.newPassword}
                onChange={(e) => setPassForm((p) => ({ ...p, newPassword: e.target.value }))}
                placeholder="Kata sandi baru (minimal 8 karakter)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <button
                type="submit"
                disabled={savingPassword}
                className="px-5 py-2.5 rounded-xl bg-[#087E8B] text-white text-xs font-semibold min-h-[44px] disabled:opacity-50"
              >
                {savingPassword ? "Memperbarui..." : "Perbarui Kata Sandi"}
              </button>
            </form>

            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-bold text-[#173B4D] flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#087E8B]" />
                <span>Privasi, Enkripsi & Notifikasi</span>
              </h2>
              <label className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 text-xs sm:text-sm">
                <span>Verifikasi Dua Langkah (OTP)</span>
                <input
                  type="checkbox"
                  disabled={savingSecurity}
                  checked={user.twoFactorEnabled}
                  onChange={toggle2FA}
                  className="w-4 h-4 accent-[#087E8B]"
                />
              </label>
              <label className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 text-xs sm:text-sm">
                <span>Persetujuan Pengolahan Data Medis</span>
                <input
                  type="checkbox"
                  disabled={savingSecurity}
                  checked={user.privacyConsentAccepted}
                  onChange={toggleConsent}
                  className="w-4 h-4 accent-[#087E8B]"
                />
              </label>
              <label className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 text-xs sm:text-sm">
                <span>Enkripsi AES-256-GCM Catatan Dokter</span>
                <input
                  type="checkbox"
                  checked={privacyPrefs.encryptedNotesEnabled}
                  onChange={(e) =>
                    handlePrivacyChange("encryptedNotesEnabled", e.target.checked)
                  }
                  className="w-4 h-4 accent-[#087E8B]"
                />
              </label>
              <label className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 text-xs sm:text-sm">
                <span>Izinkan Riwayat AI Health Assistant</span>
                <input
                  type="checkbox"
                  checked={privacyPrefs.allowAiHistory}
                  onChange={(e) => handlePrivacyChange("allowAiHistory", e.target.checked)}
                  className="w-4 h-4 accent-[#087E8B]"
                />
              </label>

              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold text-[#81909D] flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5" />
                  Preferensi Pengingat
                </p>
                <label className="flex items-center justify-between text-xs">
                  <span>Pengingat jadwal konsultasi & kontrol dokter</span>
                  <input
                    type="checkbox"
                    checked={notifPrefs.consultReminder}
                    onChange={(e) => handleNotifPrefChange("consultReminder", e.target.checked)}
                    className="w-4 h-4 accent-[#087E8B]"
                  />
                </label>
                <label className="flex items-center justify-between text-xs">
                  <span>Pengingat minum obat harian</span>
                  <input
                    type="checkbox"
                    checked={notifPrefs.medsReminder}
                    onChange={(e) => handleNotifPrefChange("medsReminder", e.target.checked)}
                    className="w-4 h-4 accent-[#087E8B]"
                  />
                </label>
                <label className="flex items-center justify-between text-xs">
                  <span>Pembaruan hasil lab & pesanan apotek</span>
                  <input
                    type="checkbox"
                    checked={notifPrefs.labUpdates}
                    onChange={(e) => handleNotifPrefChange("labUpdates", e.target.checked)}
                    className="w-4 h-4 accent-[#087E8B]"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Active Sessions Management */}
          <div className="grid lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-3">
              <h2 className="text-base font-bold text-[#173B4D] flex items-center gap-2">
                <Laptop className="w-4 h-4 text-[#087E8B]" />
                <span>Manajemen Sesi Aktif ({sessions.length})</span>
              </h2>
              {sessions.length === 0 ? (
                <p className="text-xs text-[#81909D]">Belum ada sesi tercatat.</p>
              ) : (
                <div className="space-y-2.5">
                  {sessions.map((s) => (
                    <div
                      key={s.sessionId}
                      className="rounded-2xl border border-slate-200/80 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#173B4D] truncate">
                          {s.userAgent}
                          {s.isCurrent && (
                            <span className="ml-2 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-[10px]">
                              Sesi Ini
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-[#81909D] mt-0.5">
                          Aktif terakhir: {formatDateTimeId(s.lastActiveAt)}
                        </p>
                      </div>
                      {!s.isCurrent && (
                        <button
                          type="button"
                          disabled={revokingSessionId === s.sessionId}
                          onClick={() => handleRevokeSession(s.sessionId)}
                          className="px-3 py-1.5 rounded-xl border border-red-200 text-red-700 text-xs font-semibold shrink-0 disabled:opacity-50"
                        >
                          {revokingSessionId === s.sessionId ? "..." : "Cabut Sesi"}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* User Audit Activity Logs */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-3">
              <h2 className="text-base font-bold text-[#173B4D] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#087E8B]" />
                <span>Log Aktivitas Keamanan Saya</span>
              </h2>
              {activityLogs.length === 0 ? (
                <p className="text-xs text-[#81909D]">Belum ada riwayat aktivitas keamanan.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {activityLogs.slice(0, 15).map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl bg-[#F5F8FC] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#173B4D] truncate">{log.action}</p>
                        <p className="text-[11px] text-[#81909D] truncate">{log.target}</p>
                      </div>
                      <span className="text-[10px] text-[#81909D] shrink-0">
                        {formatDateTimeId(log.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Account Deletion Card */}
          <div className="bg-red-50 border border-red-200 rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-red-900">Hapus Akun & Data Pribadi</h3>
                <p className="text-xs text-red-800 mt-0.5">
                  Penghapusan akun mencabut seluruh sesi aktif dan menghapus akses akun secara permanen.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 min-h-[42px]"
            >
              <UserX className="w-4 h-4" />
              <span>Hapus Akun Permanen</span>
            </button>
          </div>
        </div>
      )}

      {tab === "bantuan" && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-3">
            <h2 className="text-base font-bold text-[#173B4D] flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#087E8B]" />
              <span>Pertanyaan yang Sering Diajukan (FAQ)</span>
            </h2>
            <div className="divide-y divide-slate-100">
              {FAQ_ITEMS.map((item, idx) => (
                <div key={idx} className="py-3">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                    className="w-full flex items-center justify-between text-left text-sm font-semibold text-[#173B4D] min-h-[40px]"
                  >
                    <span>{item.q}</span>
                    {openFaq === idx ? (
                      <ChevronUp className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    )}
                  </button>
                  {openFaq === idx && (
                    <p className="text-xs sm:text-sm text-[#81909D] mt-2 leading-relaxed">
                      {item.a}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setLegalDoc("privasi")}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 text-left hover:border-[#087E8B]"
            >
              <ShieldCheck className="w-5 h-5 text-[#087E8B] mb-2" />
              <p className="text-sm font-bold text-[#173B4D]">Kebijakan Privasi MediCare+</p>
              <p className="text-xs text-[#81909D] mt-1">
                Prinsip minimisasi data, enkripsi AES-256-GCM, dan perlindungan rekam medis elektronik.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setLegalDoc("syarat")}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 text-left hover:border-[#087E8B]"
            >
              <Shield className="w-5 h-5 text-[#087E8B] mb-2" />
              <p className="text-sm font-bold text-[#173B4D]">Syarat & Ketentuan Layanan</p>
              <p className="text-xs text-[#81909D] mt-1">
                Ketentuan layanan telekonsultasi, apotek berizin, serta batasan informasi AI.
              </p>
            </button>
          </div>

          {legalDoc && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-2 text-xs sm:text-sm text-[#173B4D] leading-relaxed">
              <div className="flex items-center justify-between">
                <h3 className="font-bold">
                  {legalDoc === "privasi"
                    ? "Kebijakan Privasi Data Kesehatan"
                    : "Syarat & Ketentuan Penggunaan"}
                </h3>
                <button
                  type="button"
                  onClick={() => setLegalDoc(null)}
                  className="text-xs font-semibold text-[#087E8B]"
                >
                  Tutup
                </button>
              </div>
              <p>
                {legalDoc === "privasi"
                  ? "MediCare+ menerapkan prinsip minimisasi data dan enkripsi AES-256-GCM untuk catatan klinis: hanya mengumpulkan data yang diperlukan untuk konsultasi medis, pengiriman resep apotek, dan pencatatan EMR. Rekam medis anggota keluarga hanya dapat diakses bila persetujuan eksplisit diaktifkan."
                  : "Layanan AI Health Assistant bersifat edukasi umum dan tidak menggantikan pemeriksaan dokter langsung. Pembelian obat keras di Apotek Online hanya dapat dilakukan menggunakan resep dokter yang valid dan terverifikasi oleh Apoteker Berizin."}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Edit Family Member Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditMember}
            className="bg-white rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-6 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#173B4D]">Edit Anggota Keluarga</h3>
              <button type="button" onClick={() => setEditingMember(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              value={editMemberForm.fullName}
              onChange={(e) =>
                setEditMemberForm((f) => ({ ...f, fullName: e.target.value }))
              }
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={editMemberForm.relationship}
                onChange={(e) =>
                  setEditMemberForm((f) => ({
                    ...f,
                    relationship: e.target.value as "Pasangan" | "Anak" | "Orang Tua" | "Saudara",
                  }))
                }
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="Pasangan">Pasangan</option>
                <option value="Anak">Anak</option>
                <option value="Orang Tua">Orang Tua</option>
                <option value="Saudara">Saudara</option>
              </select>
              <select
                value={editMemberForm.gender}
                onChange={(e) =>
                  setEditMemberForm((f) => ({
                    ...f,
                    gender: e.target.value as "Laki-laki" | "Perempuan",
                  }))
                }
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="Perempuan">Perempuan</option>
                <option value="Laki-laki">Laki-laki</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={editMemberForm.birthDate}
                onChange={(e) =>
                  setEditMemberForm((f) => ({ ...f, birthDate: e.target.value }))
                }
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="text"
                value={editMemberForm.bloodType}
                onChange={(e) =>
                  setEditMemberForm((f) => ({ ...f, bloodType: e.target.value }))
                }
                placeholder="Gol. Darah"
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <textarea
              rows={2}
              value={editMemberForm.notes}
              onChange={(e) =>
                setEditMemberForm((f) => ({ ...f, notes: e.target.value }))
              }
              placeholder="Catatan medis / alergi"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingFamily}
                className="px-5 py-2 rounded-xl bg-[#087E8B] text-white text-xs font-semibold"
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Family Medication Reminders Modal */}
      {remindersMember && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#173B4D]">
                  Pengingat Obat: {remindersMember.fullName}
                </h3>
                <p className="text-xs text-[#81909D]">{remindersMember.relationship}</p>
              </div>
              <button type="button" onClick={() => setRemindersMember(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto">
              {(remindersMember.medicationReminders ?? []).length === 0 ? (
                <p className="text-xs text-[#81909D]">Belum ada jadwal pengingat obat.</p>
              ) : (
                (remindersMember.medicationReminders ?? []).map((rem) => (
                  <div
                    key={rem.id}
                    className="rounded-2xl bg-[#F5F8FC] p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#173B4D]">{rem.medicineName}</p>
                      <p className="text-[#81909D]">
                        {rem.dosage} · Pukul {rem.time}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={rem.enabled}
                        onChange={() => handleToggleReminder(rem.id)}
                        className="accent-[#087E8B]"
                      />
                      <button
                        type="button"
                        onClick={() => handleDeleteReminder(rem.id)}
                        className="text-red-600 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddFamilyReminder} className="space-y-2 border-t pt-3">
              <p className="text-xs font-bold text-[#173B4D]">Tambah Jadwal Obat Baru</p>
              <input
                type="text"
                required
                value={newReminder.medicineName}
                onChange={(e) =>
                  setNewReminder((r) => ({ ...r, medicineName: e.target.value }))
                }
                placeholder="Nama obat / vitamin"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newReminder.dosage}
                  onChange={(e) => setNewReminder((r) => ({ ...r, dosage: e.target.value }))}
                  placeholder="Dosis (mis. 1 tablet)"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
                <input
                  type="time"
                  value={newReminder.time}
                  onChange={(e) => setNewReminder((r) => ({ ...r, time: e.target.value }))}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#087E8B] text-white text-xs font-semibold"
              >
                + Tambah Pengingat
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Family Medical Records Consent-Gated Modal */}
      {recordsModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#173B4D]">
                  Rekam Medis: {recordsModal.member.fullName}
                </h3>
                <p className="text-xs text-[#81909D]">{recordsModal.member.relationship}</p>
              </div>
              <button type="button" onClick={() => setRecordsModal(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {recordsModal.loading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#81909D]">
                <Loader2 className="w-4 h-4 animate-spin text-[#087E8B]" />
                <span>Memverifikasi persetujuan akses medis...</span>
              </div>
            ) : recordsModal.error ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <p className="font-bold flex items-center gap-1.5">
                  <Lock className="w-4 h-4" />
                  <span>Akses Rekam Medis Ditolak</span>
                </p>
                <p>{recordsModal.error}</p>
              </div>
            ) : recordsModal.records.length === 0 ? (
              <p className="text-xs text-[#81909D] py-4">
                Belum ada catatan rekam medis untuk {recordsModal.member.fullName}.
              </p>
            ) : (
              <div className="space-y-3">
                {recordsModal.records.map((rec) => (
                  <div key={rec.id} className="rounded-2xl bg-[#F5F8FC] p-4 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#087E8B]">{rec.recordType}</span>
                      <span className="text-[#81909D]">{formatDateTimeId(rec.recordedAt)}</span>
                    </div>
                    <p className="font-bold text-[#173B4D] text-sm">{rec.title}</p>
                    <p className="font-semibold text-[#173B4D]">Diagnosis: {rec.diagnosis}</p>
                    <p className="text-[#173B4D] leading-relaxed">{rec.doctorNotes}</p>
                    <p className="text-[#81909D]">Oleh {rec.doctorName}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Permanent Account Deletion Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleDeleteAccount}
            className="bg-white rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-red-800">Konfirmasi Hapus Akun</h3>
              <button type="button" onClick={() => setShowDeleteModal(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#173B4D] leading-relaxed">
              Masukkan kata sandi Anda saat ini untuk mengonfirmasi penghapusan akun permanen. Tindakan ini tidak dapat dibatalkan.
            </p>
            <input
              type="password"
              required
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Kata sandi Anda saat ini"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={deletingAccount}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold disabled:opacity-50"
              >
                {deletingAccount ? "Menghapus..." : "Ya, Hapus Akun"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
