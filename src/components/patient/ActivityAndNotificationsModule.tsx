import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Bell,
  BellRing,
  Building2,
  CheckCheck,
  ClipboardList,
  Loader2,
  Pill,
  Settings,
  Stethoscope,
  Trash2,
} from "lucide-react";
import { AppRoute, useApp } from "../../context/AppContext";
import { api } from "../../services/api";
import type { NotificationCategory } from "../../shared/types";
import { EmptyState, formatDateTimeId, formatRupiah } from "../common/UiPrimitives";

const SMART_CATEGORIES: Array<{
  label: string;
  matches: NotificationCategory[];
}> = [
  { label: "Semua", matches: [] },
  { label: "Appointment", matches: ["Appointment", "Antrean"] },
  { label: "Medication", matches: ["Medication", "Obat"] },
  { label: "Consultation", matches: ["Consultation", "Konsultasi", "Pesan Dokter"] },
  { label: "Medical Record", matches: ["Medical Record", "Laboratorium"] },
  { label: "Prescription", matches: ["Prescription"] },
  { label: "Payment", matches: ["Payment"] },
  { label: "Health Reminder", matches: ["Health Reminder", "Pemeriksaan"] },
  { label: "System Update", matches: ["System Update"] },
];

export function ActivityAndNotificationsModule({
  defaultView = "aktivitas",
}: {
  defaultView?: "aktivitas" | "notifikasi";
}) {
  const { data, isLoadingData, dataError, refreshData, setRoute, notify } = useApp();
  const [view, setView] = useState<"aktivitas" | "notifikasi">(defaultView);
  const [notifCategory, setNotifCategory] = useState("Semua");
  const [markingAll, setMarkingAll] = useState(false);
  const [clearingRead, setClearingRead] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pushPerm, setPushPerm] = useState<string>(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  useEffect(() => {
    setView(defaultView);
  }, [defaultView]);

  const notifications = data?.notifications ?? [];
  const appointments = data?.appointments ?? [];
  const orders = data?.orders ?? [];
  const facilityBookings = data?.facilityBookings ?? [];
  const payments = data?.payments ?? [];

  const filteredNotifs = useMemo(() => {
    if (notifCategory === "Semua") return notifications;
    const rule = SMART_CATEGORIES.find((c) => c.label === notifCategory);
    if (!rule) return notifications;
    return notifications.filter((n) => rule.matches.includes(n.category));
  }, [notifications, notifCategory]);

  const handleMarkAll = async () => {
    setMarkingAll(true);
    try {
      await api.markAllNotificationsRead();
      await refreshData();
      notify("Semua notifikasi ditandai sudah dibaca.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal memperbarui notifikasi.", "error");
    } finally {
      setMarkingAll(false);
    }
  };

  const handleClearRead = async () => {
    setClearingRead(true);
    try {
      await api.clearReadNotifications();
      await refreshData();
      notify("Notifikasi yang sudah dibaca berhasil dibersihkan.", "info");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal membersihkan notifikasi.", "error");
    } finally {
      setClearingRead(false);
    }
  };

  const handleDeleteOne = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setDeletingId(id);
    try {
      await api.deleteNotification(id);
      await refreshData();
      notify("Notifikasi dihapus.", "info");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menghapus notifikasi.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const handleOpenNotif = async (id: string, actionTab?: string) => {
    try {
      await api.markNotificationRead(id);
      await refreshData();
      if (actionTab) setRoute(actionTab as AppRoute);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal membuka notifikasi.", "error");
    }
  };

  const handleEnableBrowserPush = async () => {
    if (typeof Notification === "undefined") {
      notify("Browser tidak mendukung Web Notification API.", "info");
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setPushPerm(perm);
      if (perm === "granted") {
        new Notification("MediCare+ Smart Notification", {
          body: "Notifikasi push lokal browser berhasil diaktifkan untuk pengingat obat & konsultasi.",
        });
        notify("Web Push Notification browser aktif!", "success");
      } else {
        notify("Izin notifikasi browser ditolak atau diblokir oleh pengguna.", "info");
      }
    } catch {
      notify("Lingkungan preview iframe membatasi Web Push popup.", "info");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#173B4D]">
            {view === "aktivitas" ? "Aktivitas & Riwayat Layanan" : "Smart Notification Center"}
          </h1>
          <p className="text-xs sm:text-sm text-[#81909D]">
            8 kategori pengingat kesehatan, kontrol baca/hapus, dan push browser
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200/80 rounded-2xl overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setView("aktivitas")}
            className={`px-4 py-2 rounded-xl text-xs font-semibold min-h-[38px] whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              view === "aktivitas" ? "bg-[#087E8B] text-white" : "text-[#173B4D]"
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Aktivitas</span>
          </button>
          <button
            type="button"
            onClick={() => setView("notifikasi")}
            className={`px-4 py-2 rounded-xl text-xs font-semibold min-h-[38px] whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              view === "notifikasi" ? "bg-[#087E8B] text-white" : "text-[#173B4D]"
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Notifikasi ({notifications.filter((n) => !n.isRead).length})</span>
          </button>
        </div>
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

      {isLoadingData && notifications.length === 0 && appointments.length === 0 && (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-8 flex items-center justify-center gap-2 text-sm text-[#81909D]">
          <Loader2 className="w-5 h-5 animate-spin text-[#087E8B]" />
          <span>Memuat aktivitas dan notifikasi...</span>
        </div>
      )}

      {view === "notifikasi" ? (
        <div className="space-y-4">
          {/* Web Push & Notification Preferences Strip */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              <BellRing className="w-4 h-4 text-[#087E8B] shrink-0" />
              <div>
                <p className="font-bold text-[#173B4D]">
                  Browser Push Notification:{" "}
                  <span className="text-[#087E8B] capitalize">{pushPerm}</span>
                </p>
                <p className="text-[#81909D]">
                  Aktifkan notifikasi lokal browser atau atur preferensi kategori pengingat Anda.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleEnableBrowserPush}
                className="px-3 py-1.5 rounded-xl bg-[#087E8B] text-white text-xs font-semibold"
              >
                {pushPerm === "granted" ? "Uji Push Browser" : "Aktifkan Push"}
              </button>
              <button
                type="button"
                onClick={() => setRoute("profil")}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#173B4D] flex items-center gap-1"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Preferensi</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {SMART_CATEGORIES.map((cat) => (
                <button
                  key={cat.label}
                  type="button"
                  onClick={() => setNotifCategory(cat.label)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 min-h-[36px] ${
                    notifCategory === cat.label
                      ? "bg-[#087E8B] text-white"
                      : "bg-white border border-slate-200 text-[#173B4D]"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={markingAll || notifications.every((n) => n.isRead)}
                onClick={handleMarkAll}
                className="px-3.5 py-2 rounded-xl bg-[#E8F5F7] text-[#087E8B] text-xs font-semibold flex items-center gap-1.5 min-h-[38px] disabled:opacity-50"
              >
                <CheckCheck className="w-4 h-4" />
                <span>{markingAll ? "Memproses..." : "Tandai Dibaca"}</span>
              </button>
              <button
                type="button"
                disabled={clearingRead || notifications.every((n) => !n.isRead)}
                onClick={handleClearRead}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#173B4D] flex items-center gap-1.5 min-h-[38px] disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5 text-red-600" />
                <span>{clearingRead ? "..." : "Hapus Terbaca"}</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredNotifs.length === 0 ? (
              <EmptyState
                icon={<Bell className="w-6 h-6" />}
                title="Belum Ada Notifikasi"
                description={
                  notifCategory === "Semua"
                    ? "Notifikasi jadwal konsultasi, resep, pembayaran, dan pengingat medis akan tampil di sini."
                    : `Belum ada notifikasi pada kategori "${notifCategory}".`
                }
                actionLabel={notifCategory !== "Semua" ? "Tampilkan Semua" : undefined}
                onAction={notifCategory !== "Semua" ? () => setNotifCategory("Semua") : undefined}
              />
            ) : (
              filteredNotifs.map((n) => (
                <div
                  key={n.id}
                  onClick={() => handleOpenNotif(n.id, n.actionTab)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      handleOpenNotif(n.id, n.actionTab);
                    }
                  }}
                  className={`w-full text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
                    n.isRead
                      ? "bg-white border-slate-200/80"
                      : "bg-[#E8F5F7]/65 border-[#087E8B]/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-semibold text-[#087E8B]">{n.category}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[#81909D] font-mono tabular-nums">
                        {formatDateTimeId(n.createdAt)}
                      </span>
                      <button
                        type="button"
                        aria-label="Hapus notifikasi"
                        disabled={deletingId === n.id}
                        onClick={(e) => handleDeleteOne(e, n.id)}
                        className="p-1 rounded-lg text-[#81909D] hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm font-bold text-[#173B4D] mt-1">{n.title}</p>
                  <p className="text-xs text-[#81909D] mt-0.5 leading-relaxed">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#173B4D] flex items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-[#087E8B]" />
                  <span>Janji Konsultasi ({appointments.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setRoute("konsultasi")}
                  className="text-xs font-semibold text-[#087E8B]"
                >
                  Buka Konsultasi
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {appointments.length === 0 ? (
                  <p className="text-xs text-[#81909D] py-4">
                    Belum ada riwayat janji konsultasi.
                  </p>
                ) : (
                  appointments.map((a) => (
                    <div key={a.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#173B4D]">{a.doctorName}</p>
                        <p className="text-xs text-[#81909D]">
                          {a.specialtyName} · {a.scheduledDate} {a.scheduledTime} WIB
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#087E8B]">{a.status}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#173B4D] flex items-center gap-2">
                  <Pill className="w-4 h-4 text-[#087E8B]" />
                  <span>Pesanan Apotek ({orders.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setRoute("apotek")}
                  className="text-xs font-semibold text-[#087E8B]"
                >
                  Buka Apotek
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {orders.length === 0 ? (
                  <p className="text-xs text-[#81909D] py-4">
                    Belum ada pesanan apotek tercatat.
                  </p>
                ) : (
                  orders.map((o) => (
                    <div key={o.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#173B4D]">
                          {o.items.map((i) => i.medicineName).join(", ")}
                        </p>
                        <p className="text-xs text-[#81909D] font-mono tabular-nums">
                          Resi: {o.trackingCode} · {formatRupiah(o.totalAmount)}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#087E8B]">{o.status}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#173B4D] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#087E8B]" />
                  <span>Antrean Fasilitas ({facilityBookings.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setRoute("faskes")}
                  className="text-xs font-semibold text-[#087E8B]"
                >
                  Booking Baru
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {facilityBookings.length === 0 ? (
                  <p className="text-xs text-[#81909D] py-4">
                    Belum ada tiket antrean fasilitas kesehatan aktif.
                  </p>
                ) : (
                  facilityBookings.map((f) => (
                    <div key={f.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#173B4D]">
                          {f.queueNumber} — {f.facilityName}
                        </p>
                        <p className="text-xs text-[#81909D]">
                          {f.serviceName} · {f.date} {f.timeSlot}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#087E8B]">{f.queueStatus}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#173B4D]">Riwayat Transaksi</h2>
              <div className="divide-y divide-slate-100">
                {payments.length === 0 ? (
                  <p className="text-xs text-[#81909D] py-4">
                    Belum ada riwayat transaksi pembayaran.
                  </p>
                ) : (
                  payments.map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-semibold text-[#173B4D] capitalize">
                          {p.referenceType === "consultation" ? "Konsultasi Medis" : "Apotek Online"}
                        </p>
                        <p className="text-[#81909D]">
                          {p.method} · {formatDateTimeId(p.paidAt)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono font-bold tabular-nums text-[#173B4D]">
                          {formatRupiah(p.amount)}
                        </p>
                        <p className="text-emerald-700 font-semibold">{p.status}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
