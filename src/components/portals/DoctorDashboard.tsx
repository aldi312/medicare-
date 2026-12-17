import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardPlus,
  FileText,
  FlaskConical,
  Loader2,
  MessageSquare,
  Pill,
  Plus,
  RefreshCw,
  Send,
  Star,
  Stethoscope,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { api } from "../../services/api";
import type { DoctorStatus } from "../../shared/types";
import { VideoConsultationRoom } from "../common/VideoConsultationRoom";
import {
  Avatar,
  EmptyState,
  formatDateId,
  formatDateTimeId,
  formatRupiah,
} from "../common/UiPrimitives";

type DoctorTab = "antrean" | "kalender" | "pasien" | "dokumen" | "statistik";

const DOCTOR_STATUSES: Array<{ value: DoctorStatus; label: string; dot: string }> = [
  { value: "Available", label: "Available", dot: "bg-emerald-500" },
  { value: "On Consultation", label: "On Consultation", dot: "bg-[#087E8B]" },
  { value: "Busy", label: "Busy", dot: "bg-amber-500" },
  { value: "Offline", label: "Offline", dot: "bg-slate-400" },
];

export function DoctorDashboard() {
  const { data, isLoadingData, dataError, refreshData, notify } = useApp();
  const user = data?.user;
  const doctorProfile = data?.doctorProfile ?? data?.doctors[0];
  const appointments = data?.appointments ?? [];
  const consultations = data?.consultations ?? [];
  const chatMessages = data?.chatMessages ?? [];
  const medicines = data?.medicines ?? [];
  const doctorPatients = data?.doctorPatients ?? [];
  const medicalRecords = data?.medicalRecords ?? [];
  const prescriptions = data?.prescriptions ?? [];
  const referralLetters = data?.referralLetters ?? [];
  const labRequests = data?.labRequests ?? [];
  const reviews = data?.reviews ?? [];

  const [tab, setTab] = useState<DoctorTab>("antrean");
  const [selectedConsId, setSelectedConsId] = useState(consultations[0]?.id ?? "");
  const [activeVideoConsId, setActiveVideoConsId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [doctorNotes, setDoctorNotes] = useState("");
  const [symptomsInput, setSymptomsInput] = useState("");

  // Multi-item Rx for consultation completion
  const [includeRx, setIncludeRx] = useState(true);
  const [rxItems, setRxItems] = useState<
    Array<{
      medicineId: string;
      dosage: string;
      frequency: string;
      duration: string;
      notes: string;
    }>
  >([
    {
      medicineId: medicines[3]?.id ?? medicines[0]?.id ?? "",
      dosage: "1 tablet",
      frequency: "1x sehari pagi",
      duration: "14 hari",
      notes: "",
    },
  ]);

  // Rejection reason prompt
  const [rejectModalAptId, setRejectModalAptId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  // Doctor profile / schedule editor
  const [profileEdit, setProfileEdit] = useState({
    hospitalName: doctorProfile?.hospitalName ?? "",
    city: doctorProfile?.city ?? "",
    fee: String(doctorProfile?.fee ?? 150000),
    bio: doctorProfile?.bio ?? "",
    scheduleDay: doctorProfile?.schedules?.[0]?.day ?? "Senin - Jumat",
    scheduleTimes: (doctorProfile?.schedules?.[0]?.times ?? ["08:00", "10:00", "14:00"]).join(", "),
  });

  // Standalone Rx / Referral / Lab composer state
  const [docSubTab, setDocSubTab] = useState<"resep" | "rujukan" | "lab">("resep");
  const [targetPatientId, setTargetPatientId] = useState(
    doctorPatients[0]?.id ?? appointments[0]?.patientId ?? "usr-patient-1"
  );
  const [standaloneRxDiag, setStandaloneRxDiag] = useState("");
  const [standaloneRef, setStandaloneRef] = useState({
    targetFacility: "RSUPN Dr. Cipto Mangunkusumo",
    targetSpecialty: "Poli Penyakit Dalam",
    reason: "",
    clinicalSummary: "",
    urgency: "Prioritas" as "Rutin" | "Prioritas" | "Segera",
  });
  const [standaloneLab, setStandaloneLab] = useState({
    facilityName: "LabKlinika MediCare Jakarta",
    testsText: "Darah Lengkap, Glukosa Puasa, Profil Lipid",
    fastingRequired: true,
    clinicalIndication: "",
  });

  const [togglingStatus, setTogglingStatus] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [submittingEmr, setSubmittingEmr] = useState(false);
  const [submittingDoc, setSubmittingDoc] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedConsId && consultations.length > 0) {
      setSelectedConsId(consultations[0].id);
    }
  }, [consultations, selectedConsId]);

  useEffect(() => {
    if (medicines.length === 0) return;
    setRxItems((prev) => {
      if (!prev[0] || prev[0].medicineId) return prev;
      return prev.map((it, idx) =>
        idx === 0 ? { ...it, medicineId: medicines[3]?.id ?? medicines[0].id } : it
      );
    });
  }, [medicines]);

  useEffect(() => {
    if (doctorProfile) {
      setProfileEdit({
        hospitalName: doctorProfile.hospitalName,
        city: doctorProfile.city,
        fee: String(doctorProfile.fee),
        bio: doctorProfile.bio,
        scheduleDay: doctorProfile.schedules?.[0]?.day ?? "Senin - Jumat",
        scheduleTimes: (doctorProfile.schedules?.[0]?.times ?? ["08:00", "10:00", "14:00"]).join(
          ", "
        ),
      });
    }
  }, [doctorProfile]);

  useEffect(() => {
    if (!user || (user.role !== "doctor" && user.role !== "admin")) return;
    if (consultations.length === 0) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      refreshData({ silent: true }).catch(() => {});
    }, 8000);
    return () => clearInterval(timer);
  }, [user, consultations.length, refreshData]);

  const patientDirectory = useMemo(() => {
    const map = new Map<string, { id: string; fullName: string; email?: string; bloodType?: string; allergies?: string[] }>();
    for (const p of doctorPatients) {
      map.set(p.id, {
        id: p.id,
        fullName: p.fullName,
        email: p.email,
        bloodType: p.bloodType,
        allergies: p.allergies,
      });
    }
    for (const a of appointments) {
      if (!map.has(a.patientId)) {
        map.set(a.patientId, { id: a.patientId, fullName: a.patientName });
      }
    }
    return Array.from(map.values());
  }, [doctorPatients, appointments]);

  const calendarGrouped = useMemo(() => {
    const groups = new Map<string, typeof appointments>();
    const sorted = [...appointments].sort((a, b) =>
      `${a.scheduledDate} ${a.scheduledTime}`.localeCompare(`${b.scheduledDate} ${b.scheduledTime}`)
    );
    for (const a of sorted) {
      const list = groups.get(a.scheduledDate) ?? [];
      list.push(a);
      groups.set(a.scheduledDate, list);
    }
    return Array.from(groups.entries());
  }, [appointments]);

  if (isLoadingData && !user) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-8 flex items-center justify-center gap-2 text-sm text-[#81909D]">
        <Loader2 className="w-5 h-5 animate-spin text-[#087E8B]" />
        <span>Memuat Portal Dokter...</span>
      </div>
    );
  }

  if (!user || (user.role !== "doctor" && user.role !== "admin")) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center">
        <p className="text-base font-bold text-[#173B4D]">Akses Ditolak</p>
        <p className="text-sm text-[#81909D] mt-1">
          Dashboard Dokter hanya dapat diakses oleh akun dengan peran Dokter.
        </p>
      </div>
    );
  }

  const currentStatus: DoctorStatus =
    doctorProfile?.status ?? (doctorProfile?.isOnline ? "Available" : "Offline");

  const pendingApprovals = appointments.filter((a) => a.status === "Menunggu Konfirmasi");
  const activeCons = consultations.find((c) => c.id === selectedConsId) ?? consultations[0];
  const activeApt = appointments.find((a) => a.id === activeCons?.appointmentId);
  const messages = chatMessages.filter((m) => m.consultationId === activeCons?.id);
  const doctorReviews = reviews.filter((r) => !doctorProfile || r.doctorId === doctorProfile.id);

  const activeVideoCons = consultations.find((c) => c.id === activeVideoConsId);
  const activeVideoApt = appointments.find((a) => a.id === activeVideoCons?.appointmentId);

  const handleStatusChange = async (status: DoctorStatus) => {
    if (!doctorProfile) return;
    setPortalError(null);
    setTogglingStatus(true);
    try {
      await api.updateDoctorStatus({
        doctorId: doctorProfile.id,
        status,
      });
      await refreshData();
      notify(`Status praktik diperbarui menjadi ${status}.`, "info");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal mengubah status.";
      setPortalError(msg);
      notify(msg, "error");
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleRespondAppointment = async (
    aptId: string,
    action: "accept" | "reject",
    reason?: string
  ) => {
    setPortalError(null);
    try {
      await api.respondAppointmentDoctor(aptId, action, reason);
      setRejectModalAptId(null);
      setRejectReason("");
      await refreshData();
      notify(
        action === "accept"
          ? "Permintaan konsultasi diterima!"
          : "Permintaan konsultasi ditolak.",
        action === "accept" ? "success" : "info"
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memproses permintaan.";
      setPortalError(msg);
      notify(msg, "error");
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCons || !replyText.trim()) return;
    setPortalError(null);
    setSendingReply(true);
    try {
      await api.sendConsultationMessage(activeCons.id, { text: replyText.trim() });
      setReplyText("");
      await refreshData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal mengirim balasan.";
      setPortalError(msg);
      notify(msg, "error");
    } finally {
      setSendingReply(false);
    }
  };

  const handleCompleteWithEmr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCons) return;
    setPortalError(null);
    setSubmittingEmr(true);
    try {
      const preparedItems = includeRx
        ? rxItems
            .map((it) => {
              const med = medicines.find((m) => m.id === it.medicineId);
              if (!med) return null;
              return {
                medicineId: med.id,
                medicineName: med.name,
                dosage: it.dosage,
                frequency: it.frequency,
                duration: it.duration,
                notes: it.notes || undefined,
              };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null)
        : undefined;

      await api.completeConsultationDoctor(activeCons.id, {
        diagnosis,
        doctorNotes,
        symptoms: symptomsInput
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        prescriptionItems: preparedItems,
      });
      setDiagnosis("");
      setDoctorNotes("");
      setSymptomsInput("");
      await refreshData();
      notify("Rekam medis terenkripsi & resep digital berhasil diterbitkan!", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menerbitkan diagnosis.";
      setPortalError(msg);
      notify(msg, "error");
    } finally {
      setSubmittingEmr(false);
    }
  };

  const handleSaveDoctorProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctorProfile) return;
    setSubmittingDoc(true);
    try {
      const times = profileEdit.scheduleTimes
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      await api.updateDoctorStatus({
        doctorId: doctorProfile.id,
        hospitalName: profileEdit.hospitalName,
        city: profileEdit.city,
        fee: Number(profileEdit.fee) || doctorProfile.fee,
        bio: profileEdit.bio,
        schedules: [{ day: profileEdit.scheduleDay, times }],
      });
      await refreshData();
      notify("Profil & jadwal praktik dokter berhasil diperbarui.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menyimpan profil dokter.", "error");
    } finally {
      setSubmittingDoc(false);
    }
  };

  const handleCreateStandaloneRx = async (e: React.FormEvent) => {
    e.preventDefault();
    const prepared = rxItems
      .map((it) => {
        const med = medicines.find((m) => m.id === it.medicineId);
        if (!med) return null;
        return {
          medicineId: med.id,
          medicineName: med.name,
          dosage: it.dosage,
          frequency: it.frequency,
          duration: it.duration,
          notes: it.notes || undefined,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    if (prepared.length === 0) return;

    setSubmittingDoc(true);
    try {
      await api.createDoctorPrescription({
        patientId: targetPatientId,
        consultationId: activeCons?.id,
        diagnosis: standaloneRxDiag,
        items: prepared,
      });
      setStandaloneRxDiag("");
      await refreshData();
      notify("Resep digital resmi diterbitkan dan dikirim ke pasien.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menerbitkan resep.", "error");
    } finally {
      setSubmittingDoc(false);
    }
  };

  const handleCreateReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingDoc(true);
    try {
      await api.createDoctorReferral({
        patientId: targetPatientId,
        consultationId: activeCons?.id,
        targetFacility: standaloneRef.targetFacility,
        targetSpecialty: standaloneRef.targetSpecialty,
        reason: standaloneRef.reason,
        clinicalSummary: standaloneRef.clinicalSummary,
        urgency: standaloneRef.urgency,
      });
      setStandaloneRef((r) => ({ ...r, reason: "", clinicalSummary: "" }));
      await refreshData();
      notify("Surat rujukan medis berhasil diterbitkan.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal membuat surat rujukan.", "error");
    } finally {
      setSubmittingDoc(false);
    }
  };

  const handleCreateLabRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const tests = standaloneLab.testsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    if (tests.length === 0) return;
    setSubmittingDoc(true);
    try {
      await api.createDoctorLabRequest({
        patientId: targetPatientId,
        consultationId: activeCons?.id,
        facilityName: standaloneLab.facilityName,
        tests,
        fastingRequired: standaloneLab.fastingRequired,
        clinicalIndication: standaloneLab.clinicalIndication,
      });
      setStandaloneLab((l) => ({ ...l, clinicalIndication: "" }));
      await refreshData();
      notify("Permintaan pemeriksaan laboratorium berhasil dikirim.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal mengirim permintaan lab.", "error");
    } finally {
      setSubmittingDoc(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Active Video Consultation Room for Doctor */}
      {activeVideoCons?.status === "active" && activeVideoApt && (
        <VideoConsultationRoom
          consultationId={activeVideoCons.id}
          currentUserId={user.id}
          currentUserRole={user.role}
          localName={doctorProfile?.fullName ?? user.fullName}
          remoteName={activeVideoApt.patientName}
          remoteRoleLabel={
            activeVideoApt.familyMemberName
              ? `Pasien (${activeVideoApt.familyMemberName})`
              : "Pasien"
          }
          initialMode={activeVideoApt.channel === "audio" ? "audio" : "video"}
          messages={chatMessages.filter((m) => m.consultationId === activeVideoCons.id)}
          onRefreshMessages={() => refreshData({ silent: true })}
          onClose={() => setActiveVideoConsId(null)}
          notify={notify}
        />
      )}

      {/* Doctor Header & 4-State Status Toggle */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar
            src={doctorProfile?.photoUrl}
            name={doctorProfile?.fullName ?? user.fullName}
            size="lg"
          />
          <div>
            <p className="text-xs font-semibold text-[#087E8B]">Portal Dokter Profesional</p>
            <h1 className="text-lg sm:text-xl font-bold text-[#173B4D]">
              {doctorProfile?.fullName ?? user.fullName}
            </h1>
            <p className="text-xs text-[#81909D]">
              {doctorProfile?.specialtyName} · STR: {doctorProfile?.strNumber} ·{" "}
              {doctorProfile?.hospitalName}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-[#F5F8FC] p-1.5 rounded-2xl">
          {DOCTOR_STATUSES.map((st) => {
            const active = currentStatus === st.value;
            return (
              <button
                key={st.value}
                type="button"
                disabled={togglingStatus}
                onClick={() => handleStatusChange(st.value)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                  active
                    ? "bg-[#173B4D] text-white shadow-sm"
                    : "text-[#173B4D] hover:bg-white"
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                <span>{st.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {(dataError || portalError) && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-center justify-between gap-3 text-xs sm:text-sm text-red-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{portalError ?? dataError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setPortalError(null);
              refreshData();
            }}
            className="px-3 py-1.5 rounded-xl bg-white border border-red-200 text-xs font-semibold text-red-700 shrink-0"
          >
            Muat Ulang
          </button>
        </div>
      )}

      {/* Pending Consultation Requests Banner */}
      {pendingApprovals.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-amber-900">
              Permintaan Konsultasi Menunggu Persetujuan ({pendingApprovals.length})
            </h2>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {pendingApprovals.map((apt) => (
              <div
                key={apt.id}
                className="bg-white rounded-2xl border border-amber-200 p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#173B4D]">
                      {apt.patientName}
                      {apt.familyMemberName ? ` (u/ ${apt.familyMemberName})` : ""}
                    </span>
                    <span className="uppercase font-semibold text-[#087E8B]">{apt.channel}</span>
                  </div>
                  <p className="text-xs text-[#81909D] mt-1">
                    {apt.scheduledDate} · {apt.scheduledTime} WIB
                  </p>
                  <p className="text-xs text-[#173B4D] mt-1.5">Keluhan: {apt.complaint}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRespondAppointment(apt.id, "accept")}
                    className="flex-1 py-2 rounded-xl bg-[#087E8B] text-white text-xs font-semibold flex items-center justify-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Terima</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRejectModalAptId(apt.id)}
                    className="flex-1 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-semibold flex items-center justify-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Tolak</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: "antrean", label: `Beranda / Antrean (${consultations.length})`, icon: Stethoscope },
            { id: "kalender", label: "Jadwal", icon: Calendar },
            { id: "dokumen", label: "Konsultasi Aktif", icon: FileText },
            { id: "pasien", label: "Riwayat", icon: Users },
            { id: "statistik", label: "Profil", icon: BarChart3 },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-2 min-h-[42px] ${
                tab === t.id
                  ? "bg-[#173B4D] text-white"
                  : "bg-white border border-slate-200 text-[#173B4D]"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: ANTREAN, CHAT, VIDEO & EMR */}
      {tab === "antrean" && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-3">
            <h2 className="text-sm font-bold text-[#173B4D]">Daftar Sesi Konsultasi</h2>
            {consultations.length === 0 ? (
              <EmptyState
                icon={<Stethoscope className="w-5 h-5" />}
                title="Antrean Kosong"
                description="Belum ada sesi konsultasi pasien saat ini."
              />
            ) : (
              consultations.map((c) => {
                const apt = appointments.find((a) => a.id === c.appointmentId);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedConsId(c.id)}
                    className={`w-full text-left p-4 rounded-2xl border transition-colors ${
                      activeCons?.id === c.id
                        ? "bg-[#E8F5F7] border-[#087E8B]"
                        : "bg-white border-slate-200/80"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#173B4D]">
                        {apt?.patientName ?? "Pasien"}
                        {apt?.familyMemberName ? ` (${apt.familyMemberName})` : ""}
                      </span>
                      <span className="font-semibold text-[#087E8B] uppercase">
                        {apt?.channel ?? "chat"}
                      </span>
                    </div>
                    <p className="text-xs text-[#81909D] mt-1 line-clamp-2">
                      Keluhan: {apt?.complaint ?? "-"}
                    </p>
                    <p className="text-[11px] text-[#81909D] mt-2 font-mono tabular-nums">
                      {apt?.scheduledDate} {apt?.scheduledTime} · {apt?.status ?? c.status}
                    </p>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-8 space-y-5">
            {activeCons ? (
              <>
                <div className="bg-white rounded-3xl border border-slate-200/80 flex flex-col">
                  <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#173B4D]">
                        {activeApt?.patientName ?? "Pasien"}
                        {activeApt?.familyMemberName
                          ? ` — Untuk Keluarga: ${activeApt.familyMemberName}`
                          : ""}
                      </p>
                      <p className="text-xs text-[#81909D]">
                        Keluhan: {activeApt?.complaint}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {activeCons.status === "active" && (
                        <button
                          type="button"
                          onClick={() => setActiveVideoConsId(activeCons.id)}
                          className="px-3 py-1.5 rounded-xl bg-[#087E8B] text-white text-xs font-semibold flex items-center gap-1.5"
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>Video Call</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => refreshData()}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#173B4D] flex items-center gap-1"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isLoadingData ? "animate-spin" : ""}`} />
                        <span>Segarkan</span>
                      </button>
                      <span className="text-xs font-semibold text-[#087E8B] flex items-center gap-1">
                        <MessageSquare className="w-3.5 h-3.5" />
                        {activeCons.status}
                      </span>
                    </div>
                  </div>
                  <div className="p-4 space-y-2.5 max-h-64 overflow-y-auto">
                    {messages.length === 0 ? (
                      <p className="text-xs text-[#81909D] text-center py-6">
                        Belum ada pesan pada sesi ini. Mulai kirim balasan medis untuk pasien.
                      </p>
                    ) : (
                      messages.map((m) => {
                        const isDoc = m.senderRole === "doctor";
                        return (
                          <div
                            key={m.id}
                            className={`flex flex-col ${isDoc ? "items-end" : "items-start"}`}
                          >
                            <div
                              className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm ${
                                isDoc
                                  ? "bg-[#173B4D] text-white"
                                  : "bg-[#F5F8FC] text-[#173B4D]"
                              }`}
                            >
                              <p>{m.text}</p>
                            </div>
                            <span className="text-[10px] text-[#81909D] mt-0.5">
                              {formatDateTimeId(m.createdAt)}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                  <form
                    onSubmit={handleSendReply}
                    className="p-3 border-t border-slate-100 flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Kirim balasan medis ke pasien..."
                      className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={sendingReply || !replyText.trim()}
                      className="px-4 py-2 rounded-xl bg-[#087E8B] text-white text-xs font-semibold min-h-[40px] flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                      <span>{sendingReply ? "Mengirim..." : "Balas"}</span>
                    </button>
                  </form>
                </div>

                {/* Clinical Diagnosis + EMR + Multi-item E-Prescription */}
                <form
                  onSubmit={handleCompleteWithEmr}
                  className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-4"
                >
                  <h3 className="text-base font-bold text-[#173B4D] flex items-center gap-2">
                    <ClipboardPlus className="w-4 h-4 text-[#087E8B]" />
                    <span>Catat Rekam Medis (Terenkripsi) & Resep Digital</span>
                  </h3>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Diagnosis Utama</label>
                      <input
                        type="text"
                        required
                        value={diagnosis}
                        onChange={(e) => setDiagnosis(e.target.value)}
                        placeholder="Contoh: Hipertensi Esensial Terkontrol"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Gejala (pisahkan koma)
                      </label>
                      <input
                        type="text"
                        value={symptomsInput}
                        onChange={(e) => setSymptomsInput(e.target.value)}
                        placeholder="Pusing ringan, tenggorokan gatal"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Catatan & Edukasi Klinis Dokter
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={doctorNotes}
                      onChange={(e) => setDoctorNotes(e.target.value)}
                      placeholder="Instruksi perawatan, pola makan, dan jadwal kontrol ulang..."
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>

                  <div className="p-4 rounded-2xl bg-[#F5F8FC] space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 text-xs font-bold text-[#173B4D]">
                        <input
                          type="checkbox"
                          checked={includeRx}
                          onChange={(e) => setIncludeRx(e.target.checked)}
                        />
                        <Pill className="w-4 h-4 text-[#087E8B]" />
                        <span>Sertakan Resep Digital Resmi</span>
                      </label>
                      {includeRx && (
                        <button
                          type="button"
                          disabled={rxItems.length >= 8}
                          onClick={() =>
                            setRxItems((prev) => [
                              ...prev,
                              {
                                medicineId: medicines[0]?.id ?? "",
                                dosage: "1 tablet",
                                frequency: "3x sehari",
                                duration: "5 hari",
                                notes: "",
                              },
                            ])
                          }
                          className="text-xs font-semibold text-[#087E8B] flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah Obat</span>
                        </button>
                      )}
                    </div>

                    {includeRx &&
                      rxItems.map((it, idx) => (
                        <div key={idx} className="grid sm:grid-cols-12 gap-2 items-center">
                          <select
                            value={it.medicineId}
                            onChange={(e) =>
                              setRxItems((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, medicineId: e.target.value } : x
                                )
                              )
                            }
                            className="sm:col-span-4 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                          >
                            {medicines.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={it.dosage}
                            onChange={(e) =>
                              setRxItems((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, dosage: e.target.value } : x
                                )
                              )
                            }
                            placeholder="Dosis"
                            className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                          />
                          <input
                            type="text"
                            value={it.frequency}
                            onChange={(e) =>
                              setRxItems((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, frequency: e.target.value } : x
                                )
                              )
                            }
                            placeholder="Aturan pakai"
                            className="sm:col-span-3 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                          />
                          <input
                            type="text"
                            value={it.duration}
                            onChange={(e) =>
                              setRxItems((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, duration: e.target.value } : x
                                )
                              )
                            }
                            placeholder="Durasi"
                            className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                          />
                          {rxItems.length > 1 && (
                            <button
                              type="button"
                              disabled={rxItems.length >= 10}
                              onClick={() =>
                                setRxItems((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="sm:col-span-1 text-red-600 flex justify-center p-1"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                  </div>

                  <button
                    type="submit"
                    disabled={submittingEmr}
                    className="px-5 py-2.5 rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white text-xs font-semibold min-h-[44px] flex items-center gap-2 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {submittingEmr
                        ? "Menyimpan ke EMR..."
                        : "Selesaikan Sesi & Kirim ke Rekam Medis Pasien"}
                    </span>
                  </button>
                </form>
              </>
            ) : (
              <EmptyState
                icon={<Stethoscope className="w-6 h-6" />}
                title="Belum Ada Sesi Konsultasi"
                description="Saat pasien memesan sesi konsultasi, antrean dan ruang chat medis akan tampil di sini."
              />
            )}
          </div>
        </div>
      )}

      {/* TAB 2: KALENDER KONSULTASI & PROFIL PRAKTIK */}
      {tab === "kalender" && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-[#173B4D]">Kalender Konsultasi</h2>
            {calendarGrouped.length === 0 ? (
              <p className="text-xs text-[#81909D]">Belum ada jadwal konsultasi.</p>
            ) : (
              <div className="space-y-4">
                {calendarGrouped.map(([date, list]) => (
                  <div key={date} className="space-y-2">
                    <p className="text-xs font-bold text-[#087E8B] uppercase tracking-wide">
                      {date}
                    </p>
                    <div className="space-y-2">
                      {list.map((a) => (
                        <div
                          key={a.id}
                          className="rounded-2xl bg-[#F5F8FC] px-4 py-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-[#173B4D]">
                              {a.scheduledTime} WIB — {a.patientName}
                            </p>
                            <p className="text-[#81909D]">
                              {a.channel.toUpperCase()} · {a.complaint}
                            </p>
                          </div>
                          <span className="font-semibold text-[#087E8B]">{a.status}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleSaveDoctorProfile}
            className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-3 h-fit"
          >
            <h2 className="text-base font-bold text-[#173B4D]">Profil & Jadwal Praktik</h2>
            <div>
              <label className="block text-xs font-semibold mb-1">Rumah Sakit / Klinik</label>
              <input
                type="text"
                value={profileEdit.hospitalName}
                onChange={(e) =>
                  setProfileEdit((p) => ({ ...p, hospitalName: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold mb-1">Kota</label>
                <input
                  type="text"
                  value={profileEdit.city}
                  onChange={(e) => setProfileEdit((p) => ({ ...p, city: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Tarif (Rp)</label>
                <input
                  type="number"
                  value={profileEdit.fee}
                  onChange={(e) => setProfileEdit((p) => ({ ...p, fee: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Hari Praktik</label>
              <input
                type="text"
                value={profileEdit.scheduleDay}
                onChange={(e) =>
                  setProfileEdit((p) => ({ ...p, scheduleDay: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                Jam Praktik (pisahkan koma)
              </label>
              <input
                type="text"
                value={profileEdit.scheduleTimes}
                onChange={(e) =>
                  setProfileEdit((p) => ({ ...p, scheduleTimes: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Bio Singkat</label>
              <textarea
                rows={3}
                value={profileEdit.bio}
                onChange={(e) => setProfileEdit((p) => ({ ...p, bio: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={submittingDoc}
              className="w-full min-h-[42px] rounded-xl bg-[#087E8B] text-white text-xs font-semibold disabled:opacity-50"
            >
              {submittingDoc ? "Menyimpan..." : "Simpan Profil & Jadwal"}
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: DAFTAR PASIEN & RIWAYAT KLINIS */}
      {tab === "pasien" && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {patientDirectory.map((pt) => {
              const ptRecords = medicalRecords.filter((r) => r.patientId === pt.id);
              const ptApts = appointments.filter((a) => a.patientId === pt.id);
              return (
                <div
                  key={pt.id}
                  className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <Avatar name={pt.fullName} size="md" />
                    <div>
                      <p className="text-sm font-bold text-[#173B4D]">{pt.fullName}</p>
                      <p className="text-xs text-[#81909D]">
                        {pt.email ?? "Pasien Terdaftar"} · Gol. {pt.bloodType || "-"}
                      </p>
                    </div>
                  </div>
                  {pt.allergies && pt.allergies.length > 0 && (
                    <p className="text-xs text-amber-800 bg-amber-50 rounded-xl px-3 py-1.5">
                      Alergi: {pt.allergies.join(", ")}
                    </p>
                  )}
                  <div className="text-xs text-[#81909D]">
                    {ptApts.length} konsultasi · {ptRecords.length} catatan EMR
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTargetPatientId(pt.id);
                        setTab("dokumen");
                      }}
                      className="flex-1 py-2 rounded-xl bg-[#E8F5F7] text-[#087E8B] text-xs font-semibold"
                    >
                      Buat Resep / Rujukan
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: RESEP DIGITAL, SURAT RUJUKAN & PERMINTAAN LAB */}
      {tab === "dokumen" && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-1 p-1 bg-[#F5F8FC] rounded-2xl">
              {(
                [
                  { id: "resep", label: "Resep Digital" },
                  { id: "rujukan", label: "Surat Rujukan" },
                  { id: "lab", label: "Permintaan Lab" },
                ] as const
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDocSubTab(d.id)}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold ${
                    docSubTab === d.id ? "bg-[#087E8B] text-white" : "text-[#173B4D]"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Pilih Pasien</label>
              <select
                value={targetPatientId}
                onChange={(e) => setTargetPatientId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {patientDirectory.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.fullName}
                  </option>
                ))}
              </select>
            </div>

            {docSubTab === "resep" && (
              <form onSubmit={handleCreateStandaloneRx} className="space-y-3">
                <input
                  type="text"
                  required
                  value={standaloneRxDiag}
                  onChange={(e) => setStandaloneRxDiag(e.target.value)}
                  placeholder="Diagnosis / indikasi resep"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
                {rxItems.map((it, idx) => (
                  <div key={idx} className="p-3 rounded-2xl bg-[#F5F8FC] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <select
                        value={it.medicineId}
                        onChange={(e) =>
                          setRxItems((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, medicineId: e.target.value } : x
                            )
                          )
                        }
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                      >
                        {medicines.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                      {rxItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setRxItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-red-600 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={it.dosage}
                        onChange={(e) =>
                          setRxItems((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, dosage: e.target.value } : x))
                          )
                        }
                        placeholder="Dosis"
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                      />
                      <input
                        type="text"
                        value={it.frequency}
                        onChange={(e) =>
                          setRxItems((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, frequency: e.target.value } : x
                            )
                          )
                        }
                        placeholder="Aturan pakai"
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                      />
                      <input
                        type="text"
                        value={it.duration}
                        onChange={(e) =>
                          setRxItems((prev) =>
                            prev.map((x, i) =>
                              i === idx ? { ...x, duration: e.target.value } : x
                            )
                          )
                        }
                        placeholder="Durasi"
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                      />
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setRxItems((prev) => [
                      ...prev,
                      {
                        medicineId: medicines[0]?.id ?? "",
                        dosage: "1 tablet",
                        frequency: "3x sehari",
                        duration: "5 hari",
                        notes: "",
                      },
                    ])
                  }
                  className="text-xs font-semibold text-[#087E8B]"
                >
                  + Tambah Item Obat
                </button>
                <button
                  type="submit"
                  disabled={submittingDoc}
                  className="w-full min-h-[44px] rounded-xl bg-[#087E8B] text-white text-xs font-semibold disabled:opacity-50"
                >
                  Terbitkan & Kirim Resep Digital
                </button>
              </form>
            )}

            {docSubTab === "rujukan" && (
              <form onSubmit={handleCreateReferral} className="space-y-3">
                <input
                  type="text"
                  required
                  value={standaloneRef.targetFacility}
                  onChange={(e) =>
                    setStandaloneRef((r) => ({ ...r, targetFacility: e.target.value }))
                  }
                  placeholder="Rumah Sakit / Faskes Tujuan"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={standaloneRef.targetSpecialty}
                    onChange={(e) =>
                      setStandaloneRef((r) => ({ ...r, targetSpecialty: e.target.value }))
                    }
                    placeholder="Poli / Spesialisasi Tujuan"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                  <select
                    value={standaloneRef.urgency}
                    onChange={(e) =>
                      setStandaloneRef((r) => ({
                        ...r,
                        urgency: e.target.value as "Rutin" | "Prioritas" | "Segera",
                      }))
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="Rutin">Rutin</option>
                    <option value="Prioritas">Prioritas</option>
                    <option value="Segera">Segera</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={standaloneRef.reason}
                  onChange={(e) => setStandaloneRef((r) => ({ ...r, reason: e.target.value }))}
                  placeholder="Alasan rujukan klinis"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <textarea
                  rows={2}
                  value={standaloneRef.clinicalSummary}
                  onChange={(e) =>
                    setStandaloneRef((r) => ({ ...r, clinicalSummary: e.target.value }))
                  }
                  placeholder="Ringkasan temuan & terapi sebelumnya"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <button
                  type="submit"
                  disabled={submittingDoc}
                  className="w-full min-h-[44px] rounded-xl bg-[#087E8B] text-white text-xs font-semibold disabled:opacity-50"
                >
                  Terbitkan Surat Rujukan
                </button>
              </form>
            )}

            {docSubTab === "lab" && (
              <form onSubmit={handleCreateLabRequest} className="space-y-3">
                <input
                  type="text"
                  required
                  value={standaloneLab.facilityName}
                  onChange={(e) =>
                    setStandaloneLab((l) => ({ ...l, facilityName: e.target.value }))
                  }
                  placeholder="Nama Laboratorium"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  required
                  value={standaloneLab.testsText}
                  onChange={(e) =>
                    setStandaloneLab((l) => ({ ...l, testsText: e.target.value }))
                  }
                  placeholder="Daftar pemeriksaan (pisahkan koma)"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  required
                  value={standaloneLab.clinicalIndication}
                  onChange={(e) =>
                    setStandaloneLab((l) => ({ ...l, clinicalIndication: e.target.value }))
                  }
                  placeholder="Indikasi klinis pemeriksaan"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <label className="flex items-center gap-2 text-xs font-semibold text-[#173B4D]">
                  <input
                    type="checkbox"
                    checked={standaloneLab.fastingRequired}
                    onChange={(e) =>
                      setStandaloneLab((l) => ({ ...l, fastingRequired: e.target.checked }))
                    }
                    className="accent-[#087E8B]"
                  />
                  <span>Pasien perlu puasa 10–12 jam sebelum pengambilan sampel</span>
                </label>
                <button
                  type="submit"
                  disabled={submittingDoc}
                  className="w-full min-h-[44px] rounded-xl bg-[#087E8B] text-white text-xs font-semibold disabled:opacity-50"
                >
                  Kirim Permintaan Pemeriksaan Lab
                </button>
              </form>
            )}
          </div>

          {/* Issued Documents Archive */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#173B4D] flex items-center gap-2">
                <Pill className="w-4 h-4 text-[#087E8B]" />
                <span>Resep Diterbitkan ({prescriptions.length})</span>
              </h3>
              <div className="space-y-2 max-h-44 overflow-y-auto">
                {prescriptions.map((rx) => (
                  <div key={rx.id} className="rounded-xl bg-[#F5F8FC] p-3 text-xs">
                    <div className="flex justify-between font-bold text-[#173B4D]">
                      <span>#{rx.id} · {rx.diagnosis}</span>
                      <span className="text-[#087E8B]">{rx.status}</span>
                    </div>
                    <p className="text-[#81909D] mt-0.5">
                      {rx.items.map((i) => i.medicineName).join(", ")}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#173B4D] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#087E8B]" />
                <span>Surat Rujukan ({referralLetters.length})</span>
              </h3>
              <div className="space-y-2 max-h-44 overflow-y-auto">
                {referralLetters.length === 0 ? (
                  <p className="text-xs text-[#81909D]">Belum ada surat rujukan.</p>
                ) : (
                  referralLetters.map((r) => (
                    <div key={r.id} className="rounded-xl bg-[#F5F8FC] p-3 text-xs">
                      <p className="font-bold text-[#173B4D]">
                        {r.patientName} → {r.targetFacility}
                      </p>
                      <p className="text-[#81909D]">
                        {r.targetSpecialty} · Urgensi {r.urgency}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#173B4D] flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-[#087E8B]" />
                <span>Permintaan Lab ({labRequests.length})</span>
              </h3>
              <div className="space-y-2 max-h-44 overflow-y-auto">
                {labRequests.length === 0 ? (
                  <p className="text-xs text-[#81909D]">Belum ada permintaan lab.</p>
                ) : (
                  labRequests.map((l) => (
                    <div key={l.id} className="rounded-xl bg-[#F5F8FC] p-3 text-xs">
                      <p className="font-bold text-[#173B4D]">
                        {l.patientName} · {l.tests.join(", ")}
                      </p>
                      <p className="text-[#81909D]">
                        {l.facilityName} · {l.status}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: STATISTIK PELAYANAN & ULASAN */}
      {tab === "statistik" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
              <p className="text-xs text-[#81909D]">Konsultasi Selesai</p>
              <p className="text-2xl font-bold text-[#173B4D] font-mono tabular-nums mt-1">
                {consultations.filter((c) => c.status === "completed").length}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
              <p className="text-xs text-[#81909D]">Sesi Berlangsung</p>
              <p className="text-2xl font-bold text-[#087E8B] font-mono tabular-nums mt-1">
                {consultations.filter((c) => c.status === "active").length}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
              <p className="text-xs text-[#81909D]">Rating Pelayanan</p>
              <p className="text-2xl font-bold text-[#173B4D] font-mono tabular-nums mt-1 flex items-center gap-1">
                <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
                <span>{doctorProfile?.rating ?? 4.9}</span>
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
              <p className="text-xs text-[#81909D]">Total Dokumen Medis</p>
              <p className="text-2xl font-bold text-[#173B4D] font-mono tabular-nums mt-1">
                {prescriptions.length + referralLetters.length + labRequests.length}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-3">
            <h2 className="text-base font-bold text-[#173B4D]">Ulasan Pasien Terbaru</h2>
            {doctorReviews.length === 0 ? (
              <p className="text-xs text-[#81909D]">Belum ada ulasan pasien.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {doctorReviews.map((rev) => (
                  <div key={rev.id} className="py-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#173B4D]">{rev.patientName}</span>
                      <span className="flex items-center gap-1 font-mono font-bold text-amber-600">
                        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                        {rev.rating}/5
                      </span>
                    </div>
                    <p className="text-[#173B4D]">{rev.comment}</p>
                    <p className="text-[11px] text-[#81909D]">{formatDateId(rev.createdAt)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectModalAptId && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRespondAppointment(rejectModalAptId, "reject", rejectReason);
            }}
            className="bg-white rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-[#173B4D]">Tolak Permintaan Konsultasi</h3>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Tuliskan alasan penolakan atau saran jadwal pengganti..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalAptId(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold"
              >
                Tolak Permintaan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
