import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  MessageSquare,
  Phone,
  Search,
  Send,
  ShieldCheck,
  Star,
  Video,
  X,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { api } from "../../services/api";
import type { Appointment, Doctor } from "../../shared/types";
import { Avatar, EmptyState, formatDateTimeId, formatRupiah } from "../common/UiPrimitives";
import { VideoConsultationRoom } from "../common/VideoConsultationRoom";

export function ConsultationModule() {
  const {
    data,
    isLoadingData,
    dataError,
    refreshData,
    consultationSpecialtyFilter,
    setConsultationSpecialtyFilter,
    selectedDoctorId,
    setSelectedDoctorId,
    bookingFamilyMemberId,
    setBookingFamilyMemberId,
    notify,
  } = useApp();

  const [subTab, setSubTab] = useState<"cari" | "ruang" | "riwayat">("cari");
  const [search, setSearch] = useState("");
  const [maxFee, setMaxFee] = useState<number>(250000);
  const [minRating, setMinRating] = useState<number>(0);
  const [onlineOnly, setOnlineOnly] = useState(false);

  // Selected doctor modal / booking state
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);
  const [bookingForm, setBookingForm] = useState({
    channel: "video" as "chat" | "video" | "audio",
    scheduledDate: new Date().toISOString().slice(0, 10),
    scheduledTime: "14:00",
    complaint: "",
    attachmentName: "",
    paymentMethod: "QRIS",
    familyMemberId: "",
    requestApproval: false,
  });
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState("");

  // Active Consultation Room state
  const [activeAptId, setActiveAptId] = useState<string>("");
  const [chatText, setChatText] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  // WebRTC Video/Audio Room modal state
  const [videoRoomMode, setVideoRoomMode] = useState<"video" | "audio" | null>(null);

  // Review modal state
  const [reviewTarget, setReviewTarget] = useState<Appointment | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const specialties = data?.specialties ?? [];
  const doctors = data?.doctors ?? [];
  const appointments = data?.appointments ?? [];
  const consultations = data?.consultations ?? [];
  const chatMessages = data?.chatMessages ?? [];
  const reviews = data?.reviews ?? [];

  const filteredDoctors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return doctors.filter((d) => {
      if (
        consultationSpecialtyFilter !== "Semua" &&
        d.specialtyName !== consultationSpecialtyFilter
      ) {
        return false;
      }
      if (d.fee > maxFee) return false;
      if (d.rating < minRating) return false;
      if (onlineOnly && !d.isOnline) return false;
      if (
        q &&
        !d.fullName.toLowerCase().includes(q) &&
        !d.specialtyName.toLowerCase().includes(q) &&
        !d.hospitalName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [doctors, consultationSpecialtyFilter, maxFee, minRating, onlineOnly, search]);

  const activeAppointments = useMemo(
    () =>
      appointments.filter(
        (a) => a.status === "Terkonfirmasi" || a.status === "Berlangsung"
      ),
    [appointments]
  );

  const selectedApt =
    activeAppointments.find((a) => a.id === activeAptId) ?? activeAppointments[0];
  const activeConsultation = consultations.find(
    (c) => c.appointmentId === selectedApt?.id && c.status === "active"
  );
  const activeDoctor = doctors.find((d) => d.id === selectedApt?.doctorId);
  const roomMessages = chatMessages.filter(
    (m) => m.consultationId === activeConsultation?.id
  );

  // Open deep-linked doctor modal or family booking preset
  useEffect(() => {
    if (bookingFamilyMemberId) {
      setBookingForm((f) => ({ ...f, familyMemberId: bookingFamilyMemberId }));
      setBookingFamilyMemberId(null);
    }
  }, [bookingFamilyMemberId, setBookingFamilyMemberId]);

  useEffect(() => {
    if (!selectedDoctorId) return;
    const match = doctors.find((d) => d.id === selectedDoctorId);
    if (match) {
      setSelectedDoctor(match);
      setBookingError("");
    }
    setSelectedDoctorId(null);
  }, [selectedDoctorId, doctors, setSelectedDoctorId]);

  // Light polling while inside active consultation chat room so doctor messages appear
  useEffect(() => {
    if (subTab !== "ruang" || !activeConsultation) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      refreshData({ silent: true });
    }, 6000);
    return () => clearInterval(timer);
  }, [subTab, activeConsultation, refreshData]);

  const startCall = (mode: "video" | "audio") => {
    setVideoRoomMode(mode);
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoctor) return;
    setBookingError("");
    setBookingLoading(true);
    try {
      const res = await api.createAppointment({
        doctorId: selectedDoctor.id,
        channel: bookingForm.channel,
        scheduledDate: bookingForm.scheduledDate,
        scheduledTime: bookingForm.scheduledTime,
        complaint: bookingForm.complaint,
        attachmentName: bookingForm.attachmentName || undefined,
        paymentMethod: bookingForm.paymentMethod,
        familyMemberId: bookingForm.familyMemberId || undefined,
        requestApproval: bookingForm.requestApproval,
      });
      await refreshData();
      setSelectedDoctor(null);
      setBookingForm((f) => ({ ...f, complaint: "", attachmentName: "", familyMemberId: "" }));
      setActiveAptId(res.appointment.id);
      setSubTab(res.appointment.status === "Menunggu Konfirmasi" ? "riwayat" : "ruang");
      notify(
        res.appointment.status === "Menunggu Konfirmasi"
          ? `Permintaan konsultasi terkirim ke ${selectedDoctor.fullName}. Menunggu konfirmasi dokter.`
          : `Janji konsultasi dengan ${selectedDoctor.fullName} berhasil dibuat!`,
        "success"
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal booking konsultasi.";
      setBookingError(msg);
      notify(msg, "error");
    } finally {
      setBookingLoading(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConsultation || !chatText.trim()) return;
    setSendingMsg(true);
    try {
      await api.sendConsultationMessage(activeConsultation.id, { text: chatText.trim() });
      setChatText("");
      await refreshData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal mengirim pesan.", "error");
    } finally {
      setSendingMsg(false);
    }
  };

  const handleFileAttachment = (
    e: React.ChangeEvent<HTMLInputElement>,
    attachmentType: "image" | "document"
  ) => {
    const file = e.target.files?.[0];
    if (!file || !activeConsultation) return;
    if (file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) {
      notify("Format SVG tidak diizinkan demi keamanan. Gunakan PNG, JPG, WEBP, atau PDF.", "error");
      e.target.value = "";
      return;
    }
    if (file.size > 450_000) {
      notify("Ukuran lampiran maksimal 450 KB.", "error");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== "string") return;
      try {
        await api.sendConsultationMessage(activeConsultation.id, {
          text:
            attachmentType === "image"
              ? `Mengunggah foto keluhan: ${file.name}`
              : `Mengunggah dokumen medis: ${file.name}`,
          attachmentName: file.name,
          attachmentType,
          attachmentUrl: reader.result,
        });
        await refreshData({ silent: true });
        notify("Lampiran terkirim ke dokter.", "success");
      } catch (err) {
        notify(err instanceof Error ? err.message : "Gagal mengirim lampiran.", "error");
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleCancelAppointment = async (aptId: string) => {
    try {
      await api.updateAppointmentStatus(aptId, "Dibatalkan", "Dibatalkan oleh pasien");
      await refreshData();
      notify("Jadwal konsultasi berhasil dibatalkan.", "info");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal membatalkan konsultasi.", "error");
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget || reviewSubmitting) return;
    setReviewSubmitting(true);
    try {
      await api.submitReview({
        appointmentId: reviewTarget.id,
        rating: reviewRating,
        comment: reviewComment,
      });
      setReviewTarget(null);
      setReviewComment("");
      await refreshData();
      notify("Terima kasih atas ulasan Anda!", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal mengirim ulasan.", "error");
    } finally {
      setReviewSubmitting(false);
    }
  };

  // Timer formatting handled by VideoConsultationRoom

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#173B4D]">
            Konsultasi Dokter Online
          </h1>
          <p className="text-xs sm:text-sm text-[#81909D]">
            Pilih dari 11 spesialisasi medis resmi melalui Chat, Video Call, atau Audio Call
          </p>
        </div>

        {/* Sub-Navigation */}
        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200/80 rounded-2xl overflow-x-auto max-w-full">
          {(
            [
              { id: "cari", label: "Cari Dokter" },
              { id: "ruang", label: `Ruang Konsultasi (${activeAppointments.length})` },
              { id: "riwayat", label: "Riwayat & Ulasan" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold min-h-[38px] whitespace-nowrap shrink-0 transition-colors ${
                subTab === tab.id
                  ? "bg-[#087E8B] text-white"
                  : "text-[#173B4D] hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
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

      {isLoadingData && !data ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-12 text-center text-sm text-[#81909D]">
          <div className="w-8 h-8 border-2 border-[#087E8B] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          Memuat daftar dokter dan sesi konsultasi...
        </div>
      ) : (
        <>

      {subTab === "cari" && (
        <div className="space-y-4">
          {/* Search & Multi-filter Bar */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#81909D] absolute left-3.5 top-3" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama dokter atau rumah sakit..."
                  className="w-full pl-10 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <select
                value={maxFee}
                onChange={(e) => setMaxFee(Number(e.target.value))}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value={250000}>Semua Harga (&le; Rp250rb)</option>
                <option value={80000}>Hemat (&le; Rp80rb)</option>
                <option value={135000}>Menengah (&le; Rp135rb)</option>
                <option value={160000}>Spesialis (&le; Rp160rb)</option>
              </select>
              <select
                value={minRating}
                onChange={(e) => setMinRating(Number(e.target.value))}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value={0}>Semua Rating</option>
                <option value={4.8}>Rating 4.8+</option>
                <option value={4.9}>Rating 4.9+</option>
              </select>
              <button
                type="button"
                onClick={() => setOnlineOnly((v) => !v)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold min-h-[40px] transition-colors ${
                  onlineOnly
                    ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                    : "bg-white border-slate-200 text-[#173B4D]"
                }`}
              >
                {onlineOnly ? "Hanya Dokter Online (Aktif)" : "Tampilkan Dokter Online Saja"}
              </button>
            </div>

            {/* 11 Specialty Horizontal Filter Chips */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setConsultationSpecialtyFilter("Semua")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 min-h-[36px] ${
                  consultationSpecialtyFilter === "Semua"
                    ? "bg-[#173B4D] text-white"
                    : "bg-[#F5F8FC] text-[#173B4D] hover:bg-[#E8F5F7]"
                }`}
              >
                Semua Spesialisasi (11)
              </button>
              {specialties.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setConsultationSpecialtyFilter(sp.name)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 min-h-[36px] ${
                    consultationSpecialtyFilter === sp.name
                      ? "bg-[#087E8B] text-white"
                      : "bg-[#F5F8FC] text-[#173B4D] hover:bg-[#E8F5F7]"
                  }`}
                >
                  {sp.name}
                </button>
              ))}
            </div>
          </div>

          {/* Doctors Grid */}
          {filteredDoctors.length === 0 ? (
            <EmptyState
              icon={<Search className="w-6 h-6" />}
              title="Dokter Tidak Ditemukan"
              description="Tidak ada dokter yang sesuai dengan filter spesialisasi, harga, atau rating saat ini."
              actionLabel="Reset Semua Filter"
              onAction={() => {
                setSearch("");
                setConsultationSpecialtyFilter("Semua");
                setMaxFee(250000);
                setMinRating(0);
                setOnlineOnly(false);
              }}
            />
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredDoctors.map((doc) => (
                <div
                  key={doc.id}
                  className="bg-white rounded-3xl border border-slate-200/80 p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start gap-3.5">
                      <Avatar src={doc.photoUrl} name={doc.fullName} size="lg" />
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-bold text-[#173B4D] leading-snug">
                          {doc.fullName}
                        </h3>
                        <p className="text-xs font-semibold text-[#087E8B] mt-0.5">
                          {doc.specialtyName}
                        </p>
                        <p className="text-[11px] text-[#81909D] mt-0.5 truncate">
                          {doc.hospitalName} · {doc.city}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-[#81909D] mt-3">
                      <span className="flex items-center gap-1 text-amber-600 font-semibold font-mono tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        {doc.rating} ({doc.reviewCount})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{doc.experienceYears} tahun</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          doc.status === "Available" || (!doc.status && doc.isOnline)
                            ? "text-emerald-700"
                            : doc.status === "On Consultation"
                              ? "text-[#087E8B]"
                              : doc.status === "Busy"
                                ? "text-amber-600"
                                : "text-[#81909D]"
                        }`}
                      >
                        {doc.status ?? (doc.isOnline ? "Available" : "Offline")}
                      </span>
                    </div>

                    <p className="text-xs text-[#173B4D] mt-2.5 line-clamp-2 leading-relaxed">
                      {doc.bio}
                    </p>
                  </div>

                  <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] text-[#81909D]">Tarif Sesi</p>
                      <p className="text-sm font-bold text-[#173B4D] font-mono tabular-nums">
                        {formatRupiah(doc.fee)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setBookingError("");
                        setSelectedDoctor(doc);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white text-xs font-semibold min-h-[42px] transition-colors"
                    >
                      Profil & Booking
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === "ruang" && (
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Active Appointment Selector */}
          <div className="lg:col-span-4 space-y-3">
            <h2 className="text-sm font-bold text-[#173B4D]">Jadwal Aktif Anda</h2>
            {activeAppointments.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200/80 p-6 text-center">
                <p className="text-sm text-[#81909D]">Belum ada sesi konsultasi aktif.</p>
                <button
                  type="button"
                  onClick={() => setSubTab("cari")}
                  className="mt-3 px-4 py-2 rounded-xl bg-[#087E8B] text-white text-xs font-semibold min-h-[40px]"
                >
                  Booking Dokter
                </button>
              </div>
            ) : (
              activeAppointments.map((apt) => (
                <div
                  key={apt.id}
                  onClick={() => setActiveAptId(apt.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === "Enter" && setActiveAptId(apt.id)}
                  className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                    selectedApt?.id === apt.id
                      ? "bg-[#E8F5F7]/70 border-[#087E8B]"
                      : "bg-white border-slate-200/80 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#173B4D]">{apt.doctorName}</p>
                      <p className="text-xs text-[#087E8B]">{apt.specialtyName}</p>
                    </div>
                    <span className="text-[11px] font-semibold text-[#087E8B] uppercase">
                      {apt.channel}
                    </span>
                  </div>
                  <p className="text-xs text-[#81909D] mt-2 font-mono tabular-nums">
                    {apt.scheduledDate} · {apt.scheduledTime} WIB
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-700">{apt.status}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCancelAppointment(apt.id);
                      }}
                      className="text-xs font-semibold text-red-600 hover:underline"
                    >
                      Batalkan
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Interactive Chat + Video/Audio Room */}
          <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200/80 flex flex-col min-h-[480px]">
            {selectedApt && activeConsultation ? (
              <>
                <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar
                      src={activeDoctor?.photoUrl}
                      name={selectedApt.doctorName}
                      size="sm"
                    />
                    <div>
                      <p className="text-sm font-bold text-[#173B4D]">{selectedApt.doctorName}</p>
                      <p className="text-xs text-[#81909D]">
                        {selectedApt.specialtyName} · Sesi {selectedApt.channel.toUpperCase()}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startCall("audio")}
                      className="px-3 py-2 rounded-xl bg-[#E8F5F7] hover:bg-[#d5ecf0] text-[#087E8B] text-xs font-semibold flex items-center gap-1.5 min-h-[40px]"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Audio Call</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startCall("video")}
                      className="px-3 py-2 rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white text-xs font-semibold flex items-center gap-1.5 min-h-[40px]"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Video Call</span>
                    </button>
                  </div>
                </div>

                {/* Live Video Call Banner */}
                <div className="px-4 py-2.5 bg-[#E8F5F7]/70 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#173B4D]">
                    {selectedApt.familyMemberName && (
                      <strong className="text-[#087E8B] mr-2">
                        Pasien Keluarga: {selectedApt.familyMemberName} ·
                      </strong>
                    )}
                    Tekan <strong>Video Call</strong> untuk membuka ruang konsultasi video WebRTC lengkap.
                  </span>
                </div>

                {/* Chat Transcript */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[340px]">
                  {roomMessages.length === 0 ? (
                    <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center px-4">
                      <MessageSquare className="w-8 h-8 text-[#087E8B]/60 mb-2" />
                      <p className="text-sm font-semibold text-[#173B4D]">Belum Ada Pesan Konsultasi</p>
                      <p className="text-xs text-[#81909D] mt-1 max-w-xs">
                        Mulai sapa dokter atau lampirkan foto keluhan serta hasil lab Anda di bawah.
                      </p>
                    </div>
                  ) : roomMessages.map((m) => {
                    const isMe = m.senderId === data?.user.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl p-3.5 text-sm ${
                            isMe
                              ? "bg-[#087E8B] text-white"
                              : "bg-[#F5F8FC] text-[#173B4D]"
                          }`}
                        >
                          <p className="text-[11px] font-semibold opacity-75 mb-1">
                            {m.senderName}
                          </p>
                          {m.attachmentUrl && m.attachmentType === "image" && (
                            <img
                              src={m.attachmentUrl}
                              alt={m.attachmentName || "Lampiran foto"}
                              className="rounded-xl max-h-44 object-cover mb-2"
                            />
                          )}
                          {m.attachmentName && m.attachmentType === "document" && (
                            <div className="flex items-center gap-2 text-xs font-medium underline mb-1">
                              <FileText className="w-4 h-4" />
                              <span>{m.attachmentName}</span>
                            </div>
                          )}
                          <p>{m.text}</p>
                        </div>
                        <span className="text-[10px] text-[#81909D] mt-1">
                          {formatDateTimeId(m.createdAt)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Chat Composer + Upload Photo Keluhan & Medical Document */}
                <form
                  onSubmit={handleSendChat}
                  className="p-3 border-t border-slate-100 flex items-center gap-2"
                >
                  <label
                    title="Unggah foto keluhan"
                    className="cursor-pointer min-w-[42px] min-h-[42px] rounded-xl bg-[#F5F8FC] hover:bg-[#E8F5F7] text-[#173B4D] flex items-center justify-center shrink-0"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleFileAttachment(e, "image")}
                      className="hidden"
                    />
                  </label>
                  <label
                    title="Unggah dokumen medis (PDF/Gambar)"
                    className="cursor-pointer min-w-[42px] min-h-[42px] rounded-xl bg-[#F5F8FC] hover:bg-[#E8F5F7] text-[#173B4D] flex items-center justify-center shrink-0"
                  >
                    <FileText className="w-4 h-4" />
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      onChange={(e) => handleFileAttachment(e, "document")}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Tulis pesan untuk dokter..."
                    className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={sendingMsg || !chatText.trim()}
                    className="min-h-[42px] px-4 rounded-xl bg-[#087E8B] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>Kirim</span>
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <MessageSquare className="w-10 h-10 text-[#087E8B] mb-3" />
                <p className="text-base font-semibold text-[#173B4D]">
                  Pilih Sesi Konsultasi
                </p>
                <p className="text-sm text-[#81909D] max-w-sm mt-1">
                  Anda dapat memilih jadwal aktif di sebelah kiri atau melakukan booking dokter terlebih dahulu.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === "riwayat" && (
        <div className="space-y-3">
          {appointments.length === 0 ? (
            <EmptyState
              icon={<Calendar className="w-6 h-6" />}
              title="Belum Ada Riwayat Konsultasi"
              description="Riwayat konsultasi Anda bersama dokter akan tampil di sini."
              actionLabel="Cari Dokter Sekarang"
              onAction={() => setSubTab("cari")}
            />
          ) : (
            appointments.map((apt) => {
              const alreadyReviewed = reviews.some((r) => r.appointmentId === apt.id);
              return (
                <div
                  key={apt.id}
                  className="bg-white rounded-3xl border border-slate-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#81909D]">
                      <span className="font-semibold text-[#087E8B]">{apt.specialtyName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {apt.scheduledDate} {apt.scheduledTime}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase">{apt.channel}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#173B4D] mt-1">{apt.doctorName}</h3>
                    <p className="text-xs text-[#81909D] mt-1">Keluhan: {apt.complaint}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-xs font-semibold text-[#173B4D]">{apt.status}</p>
                      <p className="text-xs text-[#81909D] font-mono tabular-nums">
                        {formatRupiah(apt.fee)}
                      </p>
                    </div>
                    {apt.status === "Selesai" && !alreadyReviewed && (
                      <button
                        type="button"
                        onClick={() => setReviewTarget(apt)}
                        className="px-3.5 py-2 rounded-xl bg-[#E8F5F7] text-[#087E8B] text-xs font-semibold min-h-[40px]"
                      >
                        Beri Ulasan
                      </button>
                    )}
                    {alreadyReviewed && (
                      <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" />
                        Diulas
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Doctor Detail & Booking Modal */}
      {selectedDoctor && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-4">
                <Avatar src={selectedDoctor.photoUrl} name={selectedDoctor.fullName} size="xl" />
                <div>
                  <h2 className="text-lg font-bold text-[#173B4D]">{selectedDoctor.fullName}</h2>
                  <p className="text-sm font-semibold text-[#087E8B]">
                    {selectedDoctor.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#81909D] mt-1.5">
                    <span className="flex items-center gap-1">
                      <GraduationCap className="w-3.5 h-3.5" />
                      {selectedDoctor.education}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#087E8B]" />
                      STR: {selectedDoctor.strNumber}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup profil dokter"
                onClick={() => setSelectedDoctor(null)}
                className="p-2 rounded-xl hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#F5F8FC] rounded-2xl p-4 space-y-2 text-xs text-[#173B4D]">
              <p className="leading-relaxed">{selectedDoctor.bio}</p>
              <div className="pt-2 border-t border-slate-200/80 flex flex-wrap gap-4">
                <span>
                  <strong>Praktik:</strong> {selectedDoctor.hospitalName} ({selectedDoctor.city})
                </span>
                <span>
                  <strong>Jadwal:</strong>{" "}
                  {selectedDoctor.schedules.map((s) => `${s.day} (${s.times.join(", ")})`).join(" | ")}
                </span>
              </div>
            </div>

            {bookingError && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {bookingError}
              </div>
            )}

            <form onSubmit={handleBook} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#173B4D] mb-1.5">
                  Metode Konsultasi
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "chat", label: "Chat Medis", icon: MessageSquare },
                      { id: "video", label: "Video Call", icon: Video },
                      { id: "audio", label: "Audio Call", icon: Phone },
                    ] as const
                  ).map((ch) => {
                    const Icon = ch.icon;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setBookingForm((f) => ({ ...f, channel: ch.id }))}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 min-h-[44px] ${
                          bookingForm.channel === ch.id
                            ? "bg-[#087E8B] text-white border-[#087E8B]"
                            : "bg-white text-[#173B4D] border-slate-200"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{ch.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {(data?.familyMembers ?? []).length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#173B4D] mb-1">
                    Pasien yang Dikonsultasikan
                  </label>
                  <select
                    value={bookingForm.familyMemberId}
                    onChange={(e) =>
                      setBookingForm((f) => ({ ...f, familyMemberId: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="">Diri Sendiri ({data?.user.fullName})</option>
                    {(data?.familyMembers ?? []).map((fm) => (
                      <option key={fm.id} value={fm.id}>
                        Keluarga: {fm.fullName} ({fm.relationship})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#173B4D] mb-1">
                    Tanggal Konsultasi
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#81909D] absolute left-3 top-3" />
                    <input
                      type="date"
                      required
                      value={bookingForm.scheduledDate}
                      onChange={(e) =>
                        setBookingForm((f) => ({ ...f, scheduledDate: e.target.value }))
                      }
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#173B4D] mb-1">
                    Pilih Jam
                  </label>
                  <select
                    value={bookingForm.scheduledTime}
                    onChange={(e) =>
                      setBookingForm((f) => ({ ...f, scheduledTime: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {(selectedDoctor.schedules[0]?.times ?? ["09:00", "14:00", "19:00"]).map(
                      (t) => (
                        <option key={t} value={t}>
                          {t} WIB
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#173B4D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={bookingForm.requestApproval}
                  onChange={(e) =>
                    setBookingForm((f) => ({ ...f, requestApproval: e.target.checked }))
                  }
                  className="accent-[#087E8B]"
                />
                <span>Kirim sebagai Permintaan Jadwal (butuh persetujuan dokter)</span>
              </label>

              <div>
                <label className="block text-xs font-semibold text-[#173B4D] mb-1">
                  Keluhan Utama & Riwayat Singkat
                </label>
                <textarea
                  rows={3}
                  required
                  value={bookingForm.complaint}
                  onChange={(e) =>
                    setBookingForm((f) => ({ ...f, complaint: e.target.value }))
                  }
                  placeholder="Jelaskan gejala yang dirasakan, durasi, serta obat yang sudah diminum..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#F5F8FC] border border-slate-200 text-xs font-semibold text-[#173B4D] min-h-[40px]">
                  <FileText className="w-4 h-4 text-[#087E8B]" />
                  <span>
                    {bookingForm.attachmentName
                      ? `Dokumen Terlampir: ${bookingForm.attachmentName}`
                      : "Lampirkan Foto Keluhan / Hasil Lab (Opsional)"}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,.pdf"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.type === "image/svg+xml" || file.name.toLowerCase().endsWith(".svg")) {
                        notify("Format SVG tidak didukung demi keamanan.", "error");
                        e.target.value = "";
                        return;
                      }
                      if (file.size > 2_000_000) {
                        notify("Ukuran file lampiran maksimal 2 MB.", "error");
                        e.target.value = "";
                        return;
                      }
                      setBookingForm((f) => ({ ...f, attachmentName: file.name }));
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#173B4D] mb-1">
                    Metode Pembayaran (Simulasi)
                  </label>
                  <select
                    value={bookingForm.paymentMethod}
                    onChange={(e) =>
                      setBookingForm((f) => ({ ...f, paymentMethod: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="QRIS">QRIS Instan</option>
                    <option value="Virtual Account BCA">Virtual Account BCA</option>
                    <option value="GoPay / OVO">GoPay / OVO</option>
                    <option value="Kartu Debit/Kredit">Kartu Debit/Kredit</option>
                  </select>
                </div>
                <div className="bg-[#E8F5F7] rounded-xl px-4 py-2.5 flex items-center justify-between">
                  <span className="text-xs text-[#173B4D]">Total Tarif</span>
                  <span className="text-base font-bold text-[#087E8B] font-mono tabular-nums">
                    {formatRupiah(selectedDoctor.fee)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={bookingLoading}
                className="w-full min-h-[48px] rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white font-semibold text-sm transition-colors"
              >
                {bookingLoading ? "Memproses Booking..." : "Konfirmasi & Masuk Ruang Konsultasi"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Rating & Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReview}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#173B4D]">
                Ulasan untuk {reviewTarget.doctorName}
              </h3>
              <button type="button" onClick={() => setReviewTarget(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setReviewRating(star)}
                  className="p-1.5"
                >
                  <Star
                    className={`w-7 h-7 ${
                      star <= reviewRating
                        ? "fill-amber-400 text-amber-400"
                        : "text-slate-300"
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              required
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Bagikan pengalaman konsultasi Anda..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
            <button
              type="submit"
              disabled={reviewSubmitting}
              className="w-full min-h-[44px] rounded-xl bg-[#087E8B] text-white font-semibold text-sm disabled:opacity-50"
            >
              {reviewSubmitting ? "Mengirim Ulasan..." : "Kirim Ulasan"}
            </button>
          </form>
        </div>
      )}

      {/* Full WebRTC Video Consultation Modal */}
      {videoRoomMode && selectedApt && activeConsultation && data?.user && (
        <VideoConsultationRoom
          consultationId={activeConsultation.id}
          currentUserId={data.user.id}
          currentUserRole={data.user.role}
          localName={data.user.fullName}
          remoteName={selectedApt.doctorName}
          remoteRoleLabel={selectedApt.specialtyName}
          remotePhotoUrl={activeDoctor?.photoUrl}
          initialMode={videoRoomMode}
          messages={roomMessages}
          onRefreshMessages={() => refreshData({ silent: true })}
          onClose={() => setVideoRoomMode(null)}
          notify={notify}
        />
      )}
        </>
      )}
    </div>
  );
}
