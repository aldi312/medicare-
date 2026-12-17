import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  CreditCard,
  Download,
  FileSpreadsheet,
  Loader2,
  Lock,
  Pill,
  Plus,
  Stethoscope,
  Users,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { api } from "../../services/api";
import type {
  Article,
  DoctorStatus,
  Facility,
  NotificationItem,
  UserRole,
} from "../../shared/types";
import { EmptyState, formatDateTimeId, formatRupiah } from "../common/UiPrimitives";

type AdminSection =
  | "statistik"
  | "pengguna"
  | "dokter"
  | "spesialisasi"
  | "jadwal"
  | "konsultasi"
  | "faskes"
  | "apotek"
  | "artikel"
  | "transaksi"
  | "notifikasi"
  | "laporan"
  | "rbac";

const ADMIN_MENU: Array<{
  id: AdminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "statistik", label: "Dashboard", icon: BarChart3 },
  { id: "pengguna", label: "Manajemen Pengguna", icon: Users },
  { id: "dokter", label: "Pengguna & Dokter", icon: Stethoscope },
  { id: "faskes", label: "Fasilitas Kesehatan", icon: Building2 },
  { id: "laporan", label: "Laporan & Audit", icon: Activity },
];

export function AdminDashboard() {
  const { data, isLoadingData, dataError, refreshData, notify } = useApp();
  const [section, setSection] = useState<AdminSection>("statistik");
  const [submitting, setSubmitting] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  const user = data?.user;
  const adminData = data?.adminData;
  const doctors = data?.doctors ?? [];
  const specialties = data?.specialties ?? [];
  const appointments = data?.appointments ?? [];
  const facilities = data?.facilities ?? [];
  const medicines = data?.medicines ?? [];
  const orders = data?.orders ?? [];
  const articles = data?.articles ?? [];
  const payments = data?.payments ?? [];

  // Forms
  const [docForm, setDocForm] = useState({
    fullName: "",
    specialtyId: specialties[0]?.id ?? "sp-umum",
    fee: "100000",
    hospitalName: "RS MediCare Sentra Jakarta",
    city: "Jakarta Selatan",
    experienceYears: "6",
  });
  const [specForm, setSpecForm] = useState({ name: "", description: "" });
  const [facForm, setFacForm] = useState({
    name: "",
    type: "Klinik" as Facility["type"],
    city: "Jakarta Selatan",
    address: "",
  });
  const [artForm, setArtForm] = useState({
    title: "",
    category: "Tips Kesehatan" as Article["category"],
    summary: "",
    content: "",
  });
  const [notifForm, setNotifForm] = useState({
    title: "",
    message: "",
    category: "System Update" as NotificationItem["category"],
  });

  useEffect(() => {
    if (!docForm.specialtyId && specialties.length > 0) {
      setDocForm((d) => ({ ...d, specialtyId: specialties[0].id }));
    }
  }, [specialties, docForm.specialtyId]);

  const analyticsCharts = useMemo(() => {
    const usersList = adminData?.users ?? [];
    const roleCounts = [
      { label: "Pasien", value: usersList.filter((u) => u.role === "patient").length },
      { label: "Dokter", value: usersList.filter((u) => u.role === "doctor").length },
      { label: "Apoteker", value: usersList.filter((u) => u.role === "pharmacist").length },
      { label: "Admin", value: usersList.filter((u) => u.role === "admin").length },
    ];

    const consultationStatuses = [
      {
        label: "Menunggu",
        value: appointments.filter(
          (a) => a.status === "Menunggu Konfirmasi" || a.status === "Menunggu Pembayaran"
        ).length,
      },
      {
        label: "Aktif",
        value: appointments.filter(
          (a) => a.status === "Terkonfirmasi" || a.status === "Berlangsung"
        ).length,
      },
      { label: "Selesai", value: appointments.filter((a) => a.status === "Selesai").length },
      {
        label: "Batal/Tolak",
        value: appointments.filter(
          (a) => a.status === "Dibatalkan" || a.status === "Ditolak"
        ).length,
      },
    ];

    const consultRev = payments
      .filter((p) => p.referenceType === "consultation")
      .reduce((s, p) => s + p.amount, 0);
    const pharmaRev = payments
      .filter((p) => p.referenceType === "pharmacy")
      .reduce((s, p) => s + p.amount, 0);

    const specBars = specialties.slice(0, 6).map((sp) => ({
      name: sp.name,
      count: doctors.filter((d) => d.specialtyId === sp.id).length || sp.doctorCount,
    }));

    return { roleCounts, consultationStatuses, consultRev, pharmaRev, specBars };
  }, [adminData?.users, appointments, payments, specialties, doctors]);

  const runAdminAction = async (action: () => Promise<void>, successMessage?: string) => {
    setAdminError(null);
    setSubmitting(true);
    try {
      await action();
      await refreshData();
      if (successMessage) notify(successMessage, "success");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Terjadi kesalahan saat memproses aksi admin.";
      setAdminError(msg);
      notify(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const blob = await api.adminExportCsv();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `medicare-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      notify("Laporan analitik Excel (CSV UTF-8) berhasil diunduh.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal mengekspor CSV.", "error");
    } finally {
      setExportingCsv(false);
    }
  };

  const handleExportPdf = () => {
    notify("Menyiapkan laporan analitik PDF untuk dicetak / disimpan...", "info");
    setTimeout(() => window.print(), 200);
  };

  if (isLoadingData && !user) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-8 flex items-center justify-center gap-2 text-sm text-[#81909D]">
        <Loader2 className="w-5 h-5 animate-spin text-[#087E8B]" />
        <span>Memuat Admin Dashboard...</span>
      </div>
    );
  }

  if (!user || user.role !== "admin" || !adminData) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center">
        <p className="text-base font-bold text-[#173B4D]">Akses Terbatas (Admin Only)</p>
        <p className="text-sm text-[#81909D] mt-1">
          Dashboard Administrator hanya dapat diakses oleh pengguna dengan peran Admin.
        </p>
      </div>
    );
  }

  const kpi = adminData.analytics;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#087E8B]">Panel Kontrol Eksekutif</p>
          <h1 className="text-xl sm:text-2xl font-bold text-[#173B4D]">
            Admin Analytics MediCare+
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            disabled={exportingCsv}
            onClick={handleExportCsv}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#173B4D] flex items-center gap-1.5 min-h-[42px] disabled:opacity-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>{exportingCsv ? "Mengekspor..." : "Ekspor Excel / CSV"}</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="px-4 py-2.5 rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white text-xs font-semibold flex items-center gap-1.5 min-h-[42px]"
          >
            <Download className="w-4 h-4" />
            <span>Ekspor PDF</span>
          </button>
        </div>
      </div>

      {(dataError || adminError) && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-center justify-between gap-3 text-xs sm:text-sm text-red-800 no-print">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{adminError ?? dataError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setAdminError(null);
              refreshData();
            }}
            className="px-3 py-1.5 rounded-xl bg-white border border-red-200 text-xs font-semibold text-red-700 shrink-0"
          >
            Muat Ulang
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* 13-Module Admin Sidebar */}
        <div className="lg:col-span-3 bg-white rounded-3xl border border-slate-200/80 p-3 flex lg:flex-col gap-1 overflow-x-auto no-print">
          {ADMIN_MENU.map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSection(m.id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px] transition-colors ${
                  section === m.id
                    ? "bg-[#173B4D] text-white"
                    : "text-[#173B4D] hover:bg-slate-100"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main Admin Workspace */}
        <div className="lg:col-span-9 space-y-5">
          {section === "statistik" && (
            <div className="space-y-5">
              {/* 7 KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
                  <p className="text-xs text-[#81909D]">Total Pengguna</p>
                  <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                    {kpi.totalUsers}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
                  <p className="text-xs text-[#81909D]">Total Dokter</p>
                  <p className="text-2xl font-bold font-mono tabular-nums mt-1 text-[#087E8B]">
                    {kpi.totalDoctors}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
                  <p className="text-xs text-[#81909D]">Dokter Aktif</p>
                  <p className="text-2xl font-bold font-mono tabular-nums mt-1 text-emerald-700">
                    {kpi.activeDoctors}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
                  <p className="text-xs text-[#81909D]">Total Pasien</p>
                  <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                    {kpi.totalPatients}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
                  <p className="text-xs text-[#81909D]">Total Konsultasi</p>
                  <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                    {kpi.totalConsultations}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
                  <p className="text-xs text-[#81909D]">Konsultasi Hari Ini</p>
                  <p className="text-2xl font-bold font-mono tabular-nums mt-1 text-[#087E8B]">
                    {kpi.todayConsultations}
                  </p>
                </div>
                <div className="col-span-2 bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#81909D]">Total Transaksi ({kpi.totalTransactions}x)</p>
                    <p className="text-xl font-bold font-mono tabular-nums mt-1 text-emerald-700">
                      {formatRupiah(kpi.totalRevenue)}
                    </p>
                  </div>
                  <CreditCard className="w-6 h-6 text-[#087E8B]" />
                </div>
              </div>

              {/* 4 SVG Analytics Charts */}
              <div className="grid md:grid-cols-2 gap-4">
                {/* Chart 1: Distribusi & Pertumbuhan Pengguna */}
                <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
                  <h2 className="text-sm font-bold text-[#173B4D]">
                    Komposisi & Pertumbuhan Pengguna
                  </h2>
                  <svg viewBox="0 0 320 140" className="w-full h-36">
                    {analyticsCharts.roleCounts.map((item, idx) => {
                      const max = Math.max(1, ...analyticsCharts.roleCounts.map((x) => x.value));
                      const barH = Math.max(12, (item.value / max) * 86);
                      const x = 22 + idx * 74;
                      const y = 110 - barH;
                      return (
                        <g key={item.label}>
                          <rect
                            x={x}
                            y={y}
                            width={42}
                            height={barH}
                            rx={8}
                            fill={idx === 0 ? "#087E8B" : "#13B8A6"}
                          />
                          <text
                            x={x + 21}
                            y={y - 6}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="700"
                            fill="#173B4D"
                          >
                            {item.value}
                          </text>
                          <text
                            x={x + 21}
                            y={130}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#81909D"
                          >
                            {item.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Chart 2: Tren Konsultasi */}
                <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
                  <h2 className="text-sm font-bold text-[#173B4D]">Tren Status Konsultasi</h2>
                  <svg viewBox="0 0 320 140" className="w-full h-36">
                    {analyticsCharts.consultationStatuses.map((item, idx) => {
                      const max = Math.max(
                        1,
                        ...analyticsCharts.consultationStatuses.map((x) => x.value)
                      );
                      const barH = Math.max(10, (item.value / max) * 86);
                      const x = 22 + idx * 74;
                      const y = 110 - barH;
                      return (
                        <g key={item.label}>
                          <rect x={x} y={y} width={42} height={barH} rx={8} fill="#173B4D" />
                          <text
                            x={x + 21}
                            y={y - 6}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="700"
                            fill="#173B4D"
                          >
                            {item.value}
                          </text>
                          <text
                            x={x + 21}
                            y={130}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#81909D"
                          >
                            {item.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Chart 3: Transaksi Layanan */}
                <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
                  <h2 className="text-sm font-bold text-[#173B4D]">
                    Proporsi Transaksi Layanan
                  </h2>
                  {(() => {
                    const total = Math.max(
                      1,
                      analyticsCharts.consultRev + analyticsCharts.pharmaRev
                    );
                    const consultPct = Math.round((analyticsCharts.consultRev / total) * 100);
                    const pharmaPct = 100 - consultPct;
                    return (
                      <div className="space-y-3 pt-2">
                        <div>
                          <div className="flex justify-between text-xs font-semibold mb-1">
                            <span>Telekonsultasi Dokter ({consultPct}%)</span>
                            <span className="font-mono">
                              {formatRupiah(analyticsCharts.consultRev)}
                            </span>
                          </div>
                          <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              style={{ width: `${consultPct}%` }}
                              className="h-full bg-[#087E8B] rounded-full"
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-xs font-semibold mb-1">
                            <span>Apotek Online ({pharmaPct}%)</span>
                            <span className="font-mono">
                              {formatRupiah(analyticsCharts.pharmaRev)}
                            </span>
                          </div>
                          <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              style={{ width: `${pharmaPct}%` }}
                              className="h-full bg-[#13B8A6] rounded-full"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Chart 4: Statistik Spesialisasi */}
                <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
                  <h2 className="text-sm font-bold text-[#173B4D]">
                    Sebaran Dokter per Spesialisasi
                  </h2>
                  <div className="space-y-2">
                    {analyticsCharts.specBars.map((sp) => {
                      const max = Math.max(1, ...analyticsCharts.specBars.map((s) => s.count));
                      const pct = Math.round((sp.count / max) * 100);
                      return (
                        <div key={sp.name} className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="text-[#173B4D] font-medium truncate">{sp.name}</span>
                            <span className="font-mono font-bold text-[#087E8B]">
                              {sp.count} Dokter
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              style={{ width: `${pct}%` }}
                              className="h-full bg-[#087E8B] rounded-full"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {section === "pengguna" && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 overflow-x-auto">
              <h2 className="text-base font-bold text-[#173B4D] mb-4">Manajemen Pengguna</h2>
              {adminData.users.length === 0 ? (
                <EmptyState
                  icon={<Users className="w-6 h-6" />}
                  title="Belum Ada Data Pengguna"
                  description="Pengguna yang terdaftar pada sistem akan muncul di tabel ini."
                />
              ) : (
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[#81909D]">
                      <th className="py-2.5 pr-3">Nama Lengkap</th>
                      <th className="py-2.5 px-3">Email</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 pl-3">Peran (RBAC)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {adminData.users.map((u) => (
                      <tr key={u.id}>
                        <td className="py-3 pr-3 font-semibold">{u.fullName}</td>
                        <td className="py-3 px-3 text-[#81909D]">{u.email}</td>
                        <td className="py-3 px-3">
                          {u.isVerified ? "Terverifikasi" : "Belum OTP"}
                        </td>
                        <td className="py-3 pl-3">
                          <select
                            disabled={submitting}
                            value={u.role}
                            onChange={(e) => {
                              const role = e.target.value as UserRole;
                              void runAdminAction(
                                () => api.adminUpdateUserRole(u.id, role).then(() => undefined),
                                `Peran ${u.fullName} diperbarui.`
                              );
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs disabled:opacity-50"
                          >
                            <option value="patient">Pasien</option>
                            <option value="doctor">Dokter</option>
                            <option value="pharmacist">Apoteker</option>
                            <option value="admin">Admin</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {section === "dokter" && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAdminAction(async () => {
                    await api.adminCreateDoctor({
                      fullName: docForm.fullName,
                      specialtyId: docForm.specialtyId,
                      fee: Number(docForm.fee),
                      hospitalName: docForm.hospitalName,
                      city: docForm.city,
                      experienceYears: Number(docForm.experienceYears),
                    });
                    setDocForm((d) => ({ ...d, fullName: "" }));
                  }, "Dokter baru berhasil ditambahkan.");
                }}
                className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3"
              >
                <h2 className="text-base font-bold text-[#173B4D]">Tambah Dokter Baru</h2>
                <div className="grid sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={docForm.fullName}
                    onChange={(e) => setDocForm((d) => ({ ...d, fullName: e.target.value }))}
                    placeholder="Nama & gelar dokter"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                  <select
                    value={docForm.specialtyId}
                    onChange={(e) => setDocForm((d) => ({ ...d, specialtyId: e.target.value }))}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {specialties.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    required
                    value={docForm.fee}
                    onChange={(e) => setDocForm((d) => ({ ...d, fee: e.target.value }))}
                    placeholder="Tarif (Rp)"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-[#087E8B] text-white text-xs font-semibold flex items-center gap-1.5 min-h-[40px] disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>{submitting ? "Menyimpan..." : "Simpan Dokter"}</span>
                </button>
              </form>

              <div className="bg-white rounded-3xl border border-slate-200/80 p-5 overflow-x-auto">
                {doctors.length === 0 ? (
                  <EmptyState
                    icon={<Stethoscope className="w-6 h-6" />}
                    title="Belum Ada Dokter"
                    description="Tambahkan dokter baru menggunakan formulir di atas."
                  />
                ) : (
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-200 text-[#81909D]">
                        <th className="py-2 pr-3">Nama Dokter</th>
                        <th className="py-2 px-3">Spesialisasi</th>
                        <th className="py-2 px-3">Tarif</th>
                        <th className="py-2 pl-3">Status Praktik</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {doctors.map((d) => (
                        <tr key={d.id}>
                          <td className="py-2.5 pr-3 font-semibold">{d.fullName}</td>
                          <td className="py-2.5 px-3">{d.specialtyName}</td>
                          <td className="py-2.5 px-3 font-mono tabular-nums">{formatRupiah(d.fee)}</td>
                          <td className="py-2.5 pl-3">
                            <span className="text-xs font-semibold text-[#81909D]">
                              Dikelola Dokter
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {section === "spesialisasi" && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAdminAction(async () => {
                    await api.adminCreateSpecialty(specForm.name, specForm.description);
                    setSpecForm({ name: "", description: "" });
                  }, "Spesialisasi ditambahkan.");
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  required
                  value={specForm.name}
                  onChange={(e) => setSpecForm((s) => ({ ...s, name: e.target.value }))}
                  placeholder="Nama spesialisasi baru"
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  value={specForm.description}
                  onChange={(e) => setSpecForm((s) => ({ ...s, description: e.target.value }))}
                  placeholder="Deskripsi singkat"
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-[#087E8B] text-white text-xs font-semibold min-h-[40px] disabled:opacity-50"
                >
                  {submitting ? "Menyimpan..." : "+ Tambah Spesialisasi"}
                </button>
              </form>
              {specialties.length === 0 ? (
                <p className="text-xs text-[#81909D] py-4">Belum ada spesialisasi terdaftar.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {specialties.map((s) => (
                    <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#173B4D]">{s.name}</p>
                        <p className="text-xs text-[#81909D]">{s.description}</p>
                      </div>
                      <span className="text-xs font-mono text-[#087E8B] tabular-nums">
                        {s.doctorCount} Dokter
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === "jadwal" && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
              <h2 className="text-base font-bold text-[#173B4D]">Manajemen Jadwal Dokter</h2>
              {doctors.length === 0 ? (
                <p className="text-xs text-[#81909D] py-4">Belum ada jadwal dokter tersedia.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {doctors.map((d) => (
                    <div key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{d.fullName}</p>
                        <p className="text-xs text-[#81909D]">
                          {d.schedules.map((s) => `${s.day}: ${s.times.join(", ")}`).join(" | ")}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#81909D]">
                        Jadwal dikelola Dokter
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === "konsultasi" && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
              <h2 className="text-base font-bold text-[#173B4D]">Manajemen Konsultasi</h2>
              {appointments.length === 0 ? (
                <EmptyState
                  icon={<Activity className="w-6 h-6" />}
                  title="Belum Ada Konsultasi"
                  description="Belum ada janji konsultasi pasien yang tercatat."
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {appointments.map((a) => (
                    <div key={a.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="text-sm font-bold text-[#173B4D]">
                          {a.patientName} &rarr; {a.doctorName}
                        </p>
                        <p className="text-[#81909D]">
                          {a.scheduledDate} {a.scheduledTime} · {a.channel.toUpperCase()}
                        </p>
                      </div>
                      <select
                        disabled={submitting}
                        value={a.status}
                        onChange={(e) => {
                          const status = e.target.value as typeof a.status;
                          void runAdminAction(
                            () => api.updateAppointmentStatus(a.id, status).then(() => undefined),
                            `Status konsultasi diperbarui menjadi ${status}.`
                          );
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-50"
                      >
                        <option value="Dibatalkan">Dibatalkan</option>
                        <option value="Ditolak">Ditolak</option>
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === "faskes" && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAdminAction(async () => {
                    await api.adminCreateFacility(facForm);
                    setFacForm({ name: "", type: "Klinik", city: "Jakarta Selatan", address: "" });
                  }, "Fasilitas kesehatan ditambahkan.");
                }}
                className="grid sm:grid-cols-2 gap-3"
              >
                <input
                  type="text"
                  required
                  value={facForm.name}
                  onChange={(e) => setFacForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Nama RS / Puskesmas / Klinik / Lab"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <select
                  value={facForm.type}
                  onChange={(e) =>
                    setFacForm((f) => ({ ...f, type: e.target.value as Facility["type"] }))
                  }
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="Rumah Sakit">Rumah Sakit</option>
                  <option value="Puskesmas">Puskesmas</option>
                  <option value="Klinik">Klinik</option>
                  <option value="Laboratorium">Laboratorium</option>
                  <option value="Dokter Praktik">Dokter Praktik</option>
                </select>
                <input
                  type="text"
                  required
                  value={facForm.city}
                  onChange={(e) => setFacForm((f) => ({ ...f, city: e.target.value }))}
                  placeholder="Kota"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  required
                  value={facForm.address}
                  onChange={(e) => setFacForm((f) => ({ ...f, address: e.target.value }))}
                  placeholder="Alamat lengkap"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="sm:col-span-2 px-4 py-2.5 rounded-xl bg-[#087E8B] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {submitting ? "Menyimpan..." : "+ Tambah Fasilitas Kesehatan"}
                </button>
              </form>
              {facilities.length === 0 ? (
                <p className="text-xs text-[#81909D] py-4">Belum ada fasilitas kesehatan terdaftar.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {facilities.map((f) => (
                    <div key={f.id} className="py-3 flex justify-between text-xs">
                      <div>
                        <p className="font-bold text-sm">{f.name}</p>
                        <p className="text-[#81909D]">
                          {f.type} · {f.address}
                        </p>
                      </div>
                      <span className="font-mono text-[#087E8B]">Antrean: {f.currentQueueCount}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === "apotek" && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
              <h2 className="text-base font-bold text-[#173B4D]">
                Manajemen Katalog Obat ({medicines.length}) & Pesanan ({orders.length})
              </h2>
              {medicines.length === 0 ? (
                <p className="text-xs text-[#81909D] py-4">Belum ada produk obat terdaftar.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {medicines.map((m) => (
                    <div key={m.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold text-sm">{m.name}</p>
                        <p className="text-[#81909D]">
                          {m.category} · {m.isPrescriptionRequired ? "Wajib Resep" : "Bebas"}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="font-bold">{formatRupiah(m.price)}</p>
                        <p className="text-[#81909D]">Stok: {m.stock}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === "artikel" && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAdminAction(async () => {
                    await api.adminCreateArticle(artForm);
                    setArtForm({ title: "", category: "Tips Kesehatan", summary: "", content: "" });
                  }, "Artikel kesehatan dipublikasikan.");
                }}
                className="space-y-3"
              >
                <h2 className="text-base font-bold text-[#173B4D]">Terbitkan Artikel Kesehatan</h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={artForm.title}
                    onChange={(e) => setArtForm((a) => ({ ...a, title: e.target.value }))}
                    placeholder="Judul artikel"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                  <select
                    value={artForm.category}
                    onChange={(e) =>
                      setArtForm((a) => ({
                        ...a,
                        category: e.target.value as Article["category"],
                      }))
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="Tips Kesehatan">Tips Kesehatan</option>
                    <option value="Nutrisi">Nutrisi</option>
                    <option value="Kesehatan Mental">Kesehatan Mental</option>
                    <option value="Penyakit Umum">Penyakit Umum</option>
                    <option value="Kesehatan Anak">Kesehatan Anak</option>
                    <option value="Kesehatan Ibu">Kesehatan Ibu</option>
                    <option value="Gaya Hidup Sehat">Gaya Hidup Sehat</option>
                    <option value="Pencegahan Penyakit">Pencegahan Penyakit</option>
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={artForm.summary}
                  onChange={(e) => setArtForm((a) => ({ ...a, summary: e.target.value }))}
                  placeholder="Ringkasan singkat"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <textarea
                  rows={3}
                  required
                  value={artForm.content}
                  onChange={(e) => setArtForm((a) => ({ ...a, content: e.target.value }))}
                  placeholder="Isi artikel kesehatan..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-[#087E8B] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {submitting ? "Mempublikasikan..." : "Publikasikan Artikel"}
                </button>
              </form>
              {articles.length === 0 ? (
                <p className="text-xs text-[#81909D] py-4">Belum ada artikel kesehatan dipublikasikan.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {articles.map((a) => (
                    <div key={a.id} className="py-2.5 text-xs">
                      <p className="font-bold text-sm">{a.title}</p>
                      <p className="text-[#81909D]">
                        {a.category} · {a.authorName}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === "transaksi" && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 overflow-x-auto">
              <h2 className="text-base font-bold text-[#173B4D] mb-3">Manajemen Transaksi</h2>
              {payments.length === 0 ? (
                <EmptyState
                  icon={<CreditCard className="w-6 h-6" />}
                  title="Belum Ada Transaksi"
                  description="Transaksi konsultasi dan pesanan apotek akan tercatat di tabel ini."
                />
              ) : (
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-[#81909D]">
                      <th className="py-2 pr-3">ID Pembayaran</th>
                      <th className="py-2 px-3">Jenis</th>
                      <th className="py-2 px-3">Metode</th>
                      <th className="py-2 px-3 text-right">Nominal</th>
                      <th className="py-2 pl-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-3 font-mono">{p.id}</td>
                        <td className="py-2.5 px-3 capitalize">{p.referenceType}</td>
                        <td className="py-2.5 px-3">{p.method}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold">
                          {formatRupiah(p.amount)}
                        </td>
                        <td className="py-2.5 pl-3 text-right text-emerald-700 font-semibold">
                          {p.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {section === "notifikasi" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAdminAction(async () => {
                  const res = await api.adminBroadcastNotification(notifForm);
                  setNotifForm({ title: "", message: "", category: "System Update" });
                  notify(`Notifikasi dikirim ke ${res.sentCount} pasien.`, "success");
                });
              }}
              className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3"
            >
              <h2 className="text-base font-bold text-[#173B4D]">
                Kirim Broadcast Notifikasi & Pengingat
              </h2>
              <input
                type="text"
                required
                value={notifForm.title}
                onChange={(e) => setNotifForm((n) => ({ ...n, title: e.target.value }))}
                placeholder="Judul pengingat"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <select
                value={notifForm.category}
                onChange={(e) =>
                  setNotifForm((n) => ({
                    ...n,
                    category: e.target.value as NotificationItem["category"],
                  }))
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="System Update">System Update</option>
                <option value="Health Reminder">Health Reminder</option>
                <option value="Appointment">Appointment</option>
                <option value="Medication">Medication</option>
                <option value="Consultation">Consultation</option>
                <option value="Medical Record">Medical Record</option>
                <option value="Prescription">Prescription</option>
                <option value="Payment">Payment</option>
              </select>
              <textarea
                rows={3}
                required
                value={notifForm.message}
                onChange={(e) => setNotifForm((n) => ({ ...n, message: e.target.value }))}
                placeholder="Isi pesan pengingat untuk seluruh pasien..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-[#087E8B] text-white text-xs font-semibold disabled:opacity-50"
              >
                {submitting ? "Mengirim..." : "Kirim Broadcast Notifikasi"}
              </button>
            </form>
          )}

          {section === "laporan" && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#173B4D]">Laporan Aktivitas Audit Sistem</h2>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-3 py-1.5 rounded-xl bg-[#E8F5F7] text-[#087E8B] text-xs font-semibold"
                >
                  Unduh CSV
                </button>
              </div>
              {adminData.activityLogs.length === 0 ? (
                <p className="text-xs text-[#81909D] py-4">Belum ada log aktivitas tercatat.</p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
                  {adminData.activityLogs.map((log) => (
                    <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-[#173B4D]">
                          {log.action} — <span className="text-[#087E8B]">{log.target}</span>
                        </p>
                        <p className="text-[#81909D]">
                          {log.userName} ({log.role})
                        </p>
                      </div>
                      <span className="font-mono text-[#81909D] shrink-0">
                        {formatDateTimeId(log.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === "rbac" && (
            <div className="grid sm:grid-cols-2 gap-4">
              {adminData.rolePermissions.map((rp) => (
                <div
                  key={rp.role}
                  className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#173B4D]">{rp.label}</h3>
                    <span className="text-xs font-mono uppercase text-[#087E8B] font-semibold">
                      {rp.role}
                    </span>
                  </div>
                  <ul className="list-disc pl-4 text-xs text-[#173B4D] space-y-1">
                    {rp.permissions.map((perm) => (
                      <li key={perm}>{perm}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
