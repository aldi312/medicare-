import React, { useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  ChevronRight,
  FileHeart,
  HeartPulse,
  Loader2,
  Pill,
  Search,
  Sparkles,
  Star,
  Stethoscope,
  Video,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { Avatar, EmptyState, formatDateId, formatRupiah, SectionHeader } from "../common/UiPrimitives";

export function HomeDashboard() {
  const {
    data,
    isLoadingData,
    dataError,
    refreshData,
    setRoute,
    setConsultationSpecialtyFilter,
    setSelectedDoctorId,
    setSelectedArticleId,
  } = useApp();
  const [searchTerm, setSearchTerm] = useState("");

  const user = data?.user;
  const doctors = data?.doctors ?? [];
  const appointments = data?.appointments ?? [];
  const metrics = data?.healthMetrics ?? [];
  const articles = data?.articles ?? [];
  const notifications = data?.notifications ?? [];
  const orders = data?.orders ?? [];
  const facilityBookings = data?.facilityBookings ?? [];

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const latestMetric = metrics[metrics.length - 1];

  const nextAppointment = useMemo(
    () =>
      appointments.find(
        (a) => a.status === "Terkonfirmasi" || a.status === "Berlangsung"
      ),
    [appointments]
  );

  const searchResults = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return null;
    return {
      doctors: doctors.filter(
        (d) =>
          d.fullName.toLowerCase().includes(q) ||
          d.specialtyName.toLowerCase().includes(q)
      ),
      medicines: (data?.medicines ?? []).filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q)
      ),
      articles: articles.filter((a) => a.title.toLowerCase().includes(q)),
      facilities: (data?.facilities ?? []).filter(
        (f) =>
          f.name.toLowerCase().includes(q) || f.city.toLowerCase().includes(q)
      ),
    };
  }, [searchTerm, doctors, data?.medicines, articles, data?.facilities]);

  // Build SVG polyline points for 7-day systolic blood pressure & heart rate trend
  const chartMetrics = metrics.slice(-7);
  const systolicPoints = useMemo(() => {
    if (chartMetrics.length < 2) return "";
    const vals = chartMetrics.map((m) => m.systolic ?? 120);
    const min = Math.min(...vals, 100);
    const max = Math.max(...vals, 145);
    return vals
      .map((v, idx) => {
        const x = (idx / (vals.length - 1)) * 280 + 10;
        const y = 76 - ((v - min) / Math.max(1, max - min)) * 56;
        return `${x},${y}`;
      })
      .join(" ");
  }, [chartMetrics]);

  const greetingTime = (() => {
    const h = new Date().getHours();
    if (h < 11) return "Selamat pagi";
    if (h < 15) return "Selamat siang";
    if (h < 18) return "Selamat sore";
    return "Selamat malam";
  })();

  if (!user) return null;

  const serviceCards = [
    {
      id: "konsultasi" as const,
      title: "Konsultasi Dokter",
      subtitle: "Chat, Audio & Video",
      icon: Stethoscope,
      tint: "bg-[#E8F5F7] text-[#087E8B]",
    },
    {
      id: "ai-assistant" as const,
      title: "AI Health Assistant",
      subtitle: "Tanya Gejala 24 Jam",
      icon: Sparkles,
      tint: "bg-teal-50 text-[#13B8A6]",
    },
    {
      id: "faskes" as const,
      title: "Booking Rumah Sakit",
      subtitle: "Antrean RS & Klinik",
      icon: Building2,
      tint: "bg-sky-50 text-sky-700",
    },
    {
      id: "apotek" as const,
      title: "Apotek Online",
      subtitle: "Obat & Tebus Resep",
      icon: Pill,
      tint: "bg-emerald-50 text-emerald-700",
    },
    {
      id: "rekam-medis" as const,
      title: "Rekam Medis",
      subtitle: "EMR & Hasil Lab",
      icon: FileHeart,
      tint: "bg-indigo-50 text-indigo-700",
    },
    {
      id: "tracker" as const,
      title: "Pemeriksaan Kesehatan",
      subtitle: "Monitor Vital & BMI",
      icon: Activity,
      tint: "bg-amber-50 text-amber-700",
    },
  ];

  const recentActivities = [
    ...appointments.slice(0, 2).map((a) => ({
      id: a.id,
      title: `Konsultasi ${a.doctorName}`,
      meta: `${a.scheduledDate} · ${a.status}`,
      tab: "konsultasi" as const,
    })),
    ...orders.slice(0, 2).map((o) => ({
      id: o.id,
      title: `Pesanan Apotek (${o.items.length} item)`,
      meta: `${formatRupiah(o.totalAmount)} · ${o.status}`,
      tab: "apotek" as const,
    })),
    ...facilityBookings.slice(0, 1).map((f) => ({
      id: f.id,
      title: `Antrean ${f.queueNumber} — ${f.facilityName}`,
      meta: `${f.date} · ${f.queueStatus}`,
      tab: "faskes" as const,
    })),
  ].slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Top Greeting & Profile + Notification Bell */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => setRoute("profil")}
            className="shrink-0 rounded-2xl focus-visible:ring-2 focus-visible:ring-[#087E8B]"
          >
            <Avatar src={user.avatarUrl} name={user.fullName} size="md" />
          </button>
          <div className="min-w-0">
            <p className="text-xs text-[#81909D] font-medium">{greetingTime},</p>
            <h1 className="text-lg sm:text-2xl font-bold text-[#173B4D] truncate">
              {user.fullName}
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setRoute("notifikasi")}
          className="hidden lg:flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-white border border-slate-200/80 hover:border-[#087E8B]/40 text-sm font-semibold text-[#173B4D] min-h-[44px] transition-colors shrink-0"
        >
          <Bell className="w-4 h-4 text-[#087E8B]" />
          <span>Notifikasi</span>
          {unreadCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#087E8B] text-white text-xs font-mono tabular-nums">
              {unreadCount}
            </span>
          )}
        </button>
      </div>

      {dataError && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-center justify-between gap-3 text-xs sm:text-sm text-red-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{dataError}</span>
          </div>
          <button
            type="button"
            onClick={refreshData}
            className="px-3 py-1.5 rounded-xl bg-white border border-red-200 text-xs font-semibold text-red-700 shrink-0"
          >
            Muat Ulang
          </button>
        </div>
      )}

      {isLoadingData && !data && (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-8 flex items-center justify-center gap-2 text-sm text-[#81909D]">
          <Loader2 className="w-5 h-5 animate-spin text-[#087E8B]" />
          <span>Memuat ringkasan kesehatan Anda...</span>
        </div>
      )}

      {/* Unified Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#81909D] absolute left-4 top-3.5" />
        <input
          type="search"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Cari dokter, spesialisasi, obat, rumah sakit, atau artikel..."
          className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white border border-slate-200/80 text-sm text-[#173B4D] placeholder:text-[#81909D] focus:outline-none focus:ring-2 focus:ring-[#087E8B]"
        />
        {searchResults && (
          <div className="mt-2 bg-white rounded-2xl border border-slate-200/80 shadow-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#81909D]">
                Hasil Pencarian untuk &ldquo;{searchTerm}&rdquo;
              </span>
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="text-xs font-semibold text-[#087E8B]"
              >
                Tutup
              </button>
            </div>
            {searchResults.doctors.length === 0 &&
            searchResults.medicines.length === 0 &&
            searchResults.facilities.length === 0 &&
            searchResults.articles.length === 0 ? (
              <p className="text-sm text-[#81909D] py-2">
                Tidak ditemukan hasil yang cocok. Coba tanya AI Health Assistant.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-2">
                {searchResults.doctors.slice(0, 3).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setConsultationSpecialtyFilter(d.specialtyName);
                      setSelectedDoctorId(d.id);
                      setRoute("konsultasi");
                    }}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[#F5F8FC] hover:bg-[#E8F5F7] text-left min-h-[44px]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#173B4D] truncate">{d.fullName}</p>
                      <p className="text-[11px] text-[#81909D]">{d.specialtyName}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#087E8B] shrink-0" />
                  </button>
                ))}
                {searchResults.medicines.slice(0, 2).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setRoute("apotek")}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[#F5F8FC] hover:bg-[#E8F5F7] text-left min-h-[44px]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#173B4D] truncate">{m.name}</p>
                      <p className="text-[11px] text-[#81909D]">Apotek · {formatRupiah(m.price)}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#087E8B] shrink-0" />
                  </button>
                ))}
                {searchResults.facilities.slice(0, 2).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRoute("faskes")}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[#F5F8FC] hover:bg-[#E8F5F7] text-left min-h-[44px]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#173B4D] truncate">{f.name}</p>
                      <p className="text-[11px] text-[#81909D]">{f.type} · {f.city}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#087E8B] shrink-0" />
                  </button>
                ))}
                {searchResults.articles.slice(0, 2).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setSelectedArticleId(a.id);
                      setRoute("artikel");
                    }}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[#F5F8FC] hover:bg-[#E8F5F7] text-left min-h-[44px]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#173B4D] truncate">{a.title}</p>
                      <p className="text-[11px] text-[#81909D]">Artikel · {a.category}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#087E8B] shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Hero Health Promotion Banner + Next Consultation Split */}
      <div className="grid lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 relative rounded-3xl overflow-hidden bg-[#173B4D] text-white min-h-[210px] flex flex-col justify-end">
          <img
            src="/src/assets/images/hero_telehealth_banner_1797340036027.jpg"
            alt="Layanan Telehealth MediCare+"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#173B4D]/95 via-[#173B4D]/75 to-transparent" />
          <div className="relative p-6 sm:p-7 max-w-lg">
            <p className="text-xs font-semibold text-[#13B8A6]">
              Paket Skrining Jantung & Metabolik 2026
            </p>
            <h2 className="text-xl sm:text-2xl font-bold mt-1.5 leading-snug text-balance">
              Konsultasi Spesialis & Pemeriksaan Lab dalam Satu Platform
            </h2>
            <p className="text-xs sm:text-sm text-white/80 mt-2">
              Dapatkan potongan biaya konsultasi pertama atau cek keluhan awal langsung dengan Asisten AI 24 jam.
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-4">
              <button
                type="button"
                onClick={() => setRoute("konsultasi")}
                className="px-4 py-2.5 rounded-xl bg-[#13B8A6] hover:bg-[#0f9d8d] text-white text-xs sm:text-sm font-semibold min-h-[44px] transition-colors flex items-center gap-2"
              >
                <span>Konsultasi Sekarang</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setRoute("ai-assistant")}
                className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white text-xs sm:text-sm font-semibold min-h-[44px] transition-colors"
              >
                Tanya AI Health
              </button>
            </div>
          </div>
        </div>

        {/* Next Consultation Card & Health Condition Summary */}
        <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#087E8B]">
                Jadwal Konsultasi Berikutnya
              </span>
              <CalendarClock className="w-4 h-4 text-[#087E8B]" />
            </div>

            {nextAppointment ? (
              <div className="mt-3">
                <h3 className="text-base font-bold text-[#173B4D]">
                  {nextAppointment.doctorName}
                </h3>
                <p className="text-xs text-[#81909D] mt-0.5">
                  {nextAppointment.specialtyName} · {nextAppointment.scheduledDate} ·{" "}
                  <span className="font-mono tabular-nums">{nextAppointment.scheduledTime} WIB</span>
                </p>
                <p className="text-xs text-[#173B4D] mt-2 line-clamp-2">
                  Keluhan: {nextAppointment.complaint}
                </p>
                <div className="mt-4 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRoute("konsultasi")}
                    className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Video className="w-4 h-4" />
                    <span>Masuk Ruang {nextAppointment.channel.toUpperCase()}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <p className="text-sm text-[#81909D]">
                  Belum ada jadwal konsultasi aktif. Buat janji dengan dokter pilihan Anda kapan saja.
                </p>
                <button
                  type="button"
                  onClick={() => setRoute("konsultasi")}
                  className="mt-4 w-full min-h-[44px] rounded-xl bg-[#E8F5F7] text-[#087E8B] text-xs font-semibold"
                >
                  Cari Dokter Tersedia
                </button>
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="text-[11px] text-[#81909D]">Tekanan Darah</p>
              <p className="text-sm font-bold font-mono tabular-nums text-[#173B4D] mt-0.5">
                {latestMetric?.systolic ?? "-"}/{latestMetric?.diastolic ?? "-"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#81909D]">Detak Jantung</p>
              <p className="text-sm font-bold font-mono tabular-nums text-[#173B4D] mt-0.5">
                {latestMetric?.heartRate ?? "-"} bpm
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#81909D]">BMI</p>
              <p className="text-sm font-bold font-mono tabular-nums text-[#087E8B] mt-0.5">
                {latestMetric?.bmi ?? "-"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 6 Main Healthcare Service Cards */}
      <section>
        <SectionHeader
          title="Layanan Kesehatan Utama"
          subtitle="Akses cepat seluruh fitur online dan kunjungan offline"
        />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {serviceCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setRoute(card.id)}
                className="bg-white rounded-2xl border border-slate-200/80 p-4 text-left hover:border-[#087E8B]/40 hover:shadow-sm transition-all min-h-[116px] flex flex-col justify-between"
              >
                <div className={`w-10 h-10 rounded-xl ${card.tint} flex items-center justify-center`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="mt-3">
                  <p className="text-xs sm:text-sm font-semibold text-[#173B4D] leading-snug">
                    {card.title}
                  </p>
                  <p className="text-[11px] text-[#81909D] mt-0.5">{card.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Health Chart & Recent Activity Split */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6">
          <SectionHeader
            title="Grafik Kondisi Kesehatan 7 Hari"
            subtitle="Tren tekanan darah sistolik (mmHg) berdasarkan catatan Anda"
            actionLabel="Kelola Tracker"
            onAction={() => setRoute("tracker")}
          />
          {chartMetrics.length >= 2 ? (
            <div className="mt-2">
              <svg viewBox="0 0 300 92" className="w-full h-36 overflow-visible">
                <defs>
                  <linearGradient id="bpFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#087E8B" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#087E8B" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <line x1="10" y1="20" x2="290" y2="20" stroke="#E2E8F0" strokeDasharray="3 3" />
                <line x1="10" y1="50" x2="290" y2="50" stroke="#E2E8F0" strokeDasharray="3 3" />
                <line x1="10" y1="78" x2="290" y2="78" stroke="#E2E8F0" />
                <polyline
                  fill="none"
                  stroke="#087E8B"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={systolicPoints}
                />
                {chartMetrics.map((m, idx) => {
                  const vals = chartMetrics.map((x) => x.systolic ?? 120);
                  const min = Math.min(...vals, 100);
                  const max = Math.max(...vals, 145);
                  const v = m.systolic ?? 120;
                  const x = (idx / (vals.length - 1)) * 280 + 10;
                  const y = 76 - ((v - min) / Math.max(1, max - min)) * 56;
                  return (
                    <g key={m.id}>
                      <circle cx={x} cy={y} r="3.5" fill="#FFFFFF" stroke="#087E8B" strokeWidth="2" />
                      <text
                        x={x}
                        y={y - 7}
                        textAnchor="middle"
                        className="fill-[#173B4D] text-[8px] font-mono"
                      >
                        {v}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <div className="flex items-center justify-between text-xs text-[#81909D] mt-2 pt-2 border-t border-slate-100">
                <span>SpO2 Terakhir: <strong className="text-[#173B4D] font-mono tabular-nums">{latestMetric?.spo2Percent ?? "-"}%</strong></span>
                <span>Tidur: <strong className="text-[#173B4D] font-mono tabular-nums">{latestMetric?.sleepHours ?? "-"} jam</strong></span>
                <span>Air Putih: <strong className="text-[#173B4D] font-mono tabular-nums">{latestMetric?.waterMl ?? "-"} ml</strong></span>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[#81909D] py-6">
              Tambahkan minimal 2 catatan di Health Tracker untuk menampilkan grafik tren.
            </p>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6">
          <SectionHeader
            title="Riwayat Aktivitas Terkini"
            actionLabel="Lihat Semua"
            onAction={() => setRoute("aktivitas")}
          />
          <div className="divide-y divide-slate-100">
            {recentActivities.length === 0 ? (
              <p className="text-sm text-[#81909D] py-4">Belum ada aktivitas tercatat.</p>
            ) : (
              recentActivities.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => setRoute(act.tab)}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 rounded-xl px-2 transition-colors min-h-[52px]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#173B4D] truncate">{act.title}</p>
                    <p className="text-xs text-[#81909D] mt-0.5 truncate">{act.meta}</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#81909D] shrink-0" />
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recommended Doctors */}
      <section>
        <SectionHeader
          title="Rekomendasi Dokter Siap Konsultasi"
          subtitle="Dokter terverifikasi dengan jadwal fleksibel hari ini"
          actionLabel="Semua Dokter"
          onAction={() => {
            setConsultationSpecialtyFilter("Semua");
            setRoute("konsultasi");
          }}
        />
        {doctors.length === 0 ? (
          <EmptyState
            icon={<Stethoscope className="w-6 h-6" />}
            title="Daftar Dokter Belum Tersedia"
            description="Saat ini belum ada data dokter yang dapat ditampilkan. Muat ulang untuk memperbarui daftar dokter."
            actionLabel="Muat Ulang"
            onAction={refreshData}
          />
        ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {doctors.slice(0, 3).map((doc) => (
            <div
              key={doc.id}
              className="bg-white rounded-3xl border border-slate-200/80 p-5 flex flex-col justify-between"
            >
              <div className="flex items-start gap-3.5">
                <Avatar src={doc.photoUrl} name={doc.fullName} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#173B4D] truncate">{doc.fullName}</p>
                  <p className="text-xs text-[#087E8B] font-medium mt-0.5">{doc.specialtyName}</p>
                  <div className="flex items-center gap-2 text-xs text-[#81909D] mt-1.5">
                    <span className="flex items-center gap-1 text-amber-600 font-semibold font-mono tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      {doc.rating}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{doc.experienceYears} thn pengalaman</span>
                    <span aria-hidden="true">·</span>
                    <span className={doc.isOnline ? "text-emerald-700 font-semibold" : "text-[#81909D]"}>
                      {doc.isOnline ? "Online" : "Offline"}
                    </span>
                  </div>
                </div>
              </div>
              <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] text-[#81909D]">Biaya Konsultasi</p>
                  <p className="text-sm font-bold text-[#173B4D] font-mono tabular-nums">
                    {formatRupiah(doc.fee)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setConsultationSpecialtyFilter(doc.specialtyName);
                    setSelectedDoctorId(doc.id);
                    setRoute("konsultasi");
                  }}
                  className="px-4 py-2 rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white text-xs font-semibold min-h-[40px] transition-colors"
                >
                  Konsultasi
                </button>
              </div>
            </div>
          ))}
        </div>
        )}
      </section>

      {/* Health Education Articles Preview */}
      <section>
        <SectionHeader
          title="Artikel & Edukasi Kesehatan"
          subtitle="Informasi medis terkurasi oleh tim dokter MediCare+"
          actionLabel="Baca Semua"
          onAction={() => setRoute("artikel")}
        />
        {articles.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="w-6 h-6" />}
            title="Artikel Kesehatan Belum Tersedia"
            description="Belum ada artikel edukasi kesehatan yang dipublikasikan."
          />
        ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {articles.slice(0, 3).map((art) => (
            <button
              key={art.id}
              type="button"
              onClick={() => {
                setSelectedArticleId(art.id);
                setRoute("artikel");
              }}
              className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden text-left hover:border-[#087E8B]/40 transition-colors flex flex-col"
            >
              {art.imageUrl ? (
                <img
                  src={art.imageUrl}
                  alt={art.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-36 object-cover bg-[#E8F5F7]"
                />
              ) : (
                <div className="w-full h-24 bg-gradient-to-r from-[#E8F5F7] to-[#F5F8FC] px-5 flex items-center">
                  <HeartPulse className="w-6 h-6 text-[#087E8B]" />
                </div>
              )}
              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#81909D]">
                    <span className="font-semibold text-[#087E8B]">{art.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{art.readMinutes} menit baca</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDateId(art.publishedAt)}</span>
                  </div>
                  <h3 className="text-sm font-bold text-[#173B4D] mt-2 leading-snug line-clamp-2">
                    {art.title}
                  </h3>
                  <p className="text-xs text-[#81909D] mt-1.5 line-clamp-2">{art.summary}</p>
                </div>
                <p className="text-[11px] text-[#81909D] mt-3">{art.authorName}</p>
              </div>
            </button>
          ))}
        </div>
        )}
      </section>
    </div>
  );
}
