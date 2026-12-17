import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Building2,
  Clock,
  Loader2,
  MapPin,
  Phone,
  QrCode,
  Search,
  Star,
  Ticket,
  X,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { api } from "../../services/api";
import type { Facility } from "../../shared/types";
import { EmptyState } from "../common/UiPrimitives";

const FACILITY_TYPES = [
  "Semua",
  "Rumah Sakit",
  "Puskesmas",
  "Klinik",
  "Laboratorium",
  "Dokter Praktik",
] as const;

export function FacilityBookingModule() {
  const { data, isLoadingData, dataError, refreshData, notify } = useApp();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("Semua");
  const [selectedFacility, setSelectedFacility] = useState<Facility | null>(null);
  const [serviceName, setServiceName] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [timeSlot, setTimeSlot] = useState("09:00");
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);

  const facilities = data?.facilities ?? [];
  const bookings = data?.facilityBookings ?? [];

  const filteredFacilities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return facilities.filter((f) => {
      if (typeFilter !== "Semua" && f.type !== typeFilter) return false;
      if (
        q &&
        !f.name.toLowerCase().includes(q) &&
        !f.city.toLowerCase().includes(q) &&
        !f.address.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [facilities, typeFilter, search]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFacility) return;
    setBookingError(null);
    if (!date) {
      setBookingError("Silakan pilih tanggal kunjungan terlebih dahulu.");
      return;
    }
    setBookingLoading(true);
    try {
      const res = await api.bookFacility({
        facilityId: selectedFacility.id,
        serviceName: serviceName || selectedFacility.services[0],
        date,
        timeSlot,
      });
      await refreshData();
      setSelectedFacility(null);
      notify(
        `Nomor antrean digital ${res.booking.queueNumber} berhasil diterbitkan!`,
        "success"
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal booking antrean.";
      setBookingError(msg);
      notify(msg, "error");
    } finally {
      setBookingLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#173B4D]">
          Booking Fasilitas Kesehatan & Antrean
        </h1>
        <p className="text-xs sm:text-sm text-[#81909D]">
          Cari Rumah Sakit, Puskesmas, Klinik, Laboratorium, dan Dokter Praktik terdekat
        </p>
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

      {/* Digital Queue Tickets Strip */}
      {bookings.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {bookings.slice(0, 3).map((b) => (
            <div
              key={b.id}
              className="bg-gradient-to-br from-[#173B4D] to-[#087E8B] text-white rounded-3xl p-5 flex items-center justify-between gap-4"
            >
              <div>
                <p className="text-[11px] text-white/75 flex items-center gap-1">
                  <Ticket className="w-3.5 h-3.5" />
                  <span>Antrean Digital · {b.queueStatus}</span>
                </p>
                <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                  {b.queueNumber}
                </p>
                <p className="text-xs font-semibold mt-1">{b.facilityName}</p>
                <p className="text-[11px] text-white/80">
                  {b.serviceName} · {b.date} ({b.timeSlot} WIB)
                </p>
              </div>
              <div className="w-14 h-14 rounded-2xl bg-white text-[#173B4D] flex items-center justify-center shrink-0">
                <QrCode className="w-9 h-9" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Search & Filter + Interactive Map Locator */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/80 p-5 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-[#81909D] absolute left-3.5 top-3" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari lokasi, kota, atau nama RS/Klinik..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FACILITY_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold min-h-[36px] ${
                  typeFilter === t
                    ? "bg-[#087E8B] text-white"
                    : "bg-[#F5F8FC] text-[#173B4D]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Interactive Vector Map of Facilities */}
          <div className="relative h-64 rounded-2xl bg-[#E8F5F7] border border-[#087E8B]/15 overflow-hidden">
            <svg viewBox="0 0 100 100" className="w-full h-full">
              <path d="M0,30 L100,22 M0,65 L100,72 M35,0 L42,100 M72,0 L65,100" stroke="#CBD5E1" strokeWidth="1" />
              <circle cx="50" cy="50" r="3.5" fill="#173B4D" />
              <text x="50" y="57" textAnchor="middle" className="fill-[#173B4D] text-[3.5px] font-semibold">
                Lokasi Anda
              </text>
            </svg>
            {filteredFacilities.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setBookingError(null);
                  setSelectedFacility(f);
                  setServiceName(f.services[0] || "");
                }}
                style={{ left: `${f.coordinates.mapX}%`, top: `${f.coordinates.mapY}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 px-2 py-1 rounded-xl bg-white border border-[#087E8B] shadow-sm text-[10px] font-semibold text-[#173B4D] hover:bg-[#087E8B] hover:text-white transition-colors whitespace-nowrap"
              >
                {f.name.split(" ").slice(0, 2).join(" ")} ({f.distanceKm} km)
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#81909D]">
            Klik pin fasilitas pada peta atau daftar di sebelah kanan untuk melihat layanan dan booking antrean.
          </p>
        </div>

        {/* Facilities List */}
        <div className="lg:col-span-7 space-y-3">
          {isLoadingData && facilities.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-8 flex items-center justify-center gap-2 text-sm text-[#81909D]">
              <Loader2 className="w-5 h-5 animate-spin text-[#087E8B]" />
              <span>Memuat daftar fasilitas kesehatan...</span>
            </div>
          ) : filteredFacilities.length === 0 ? (
            <EmptyState
              icon={<Building2 className="w-6 h-6" />}
              title="Fasilitas Tidak Ditemukan"
              description="Tidak ada fasilitas kesehatan yang sesuai dengan kata kunci atau kategori yang dipilih."
              actionLabel="Reset Pencarian"
              onAction={() => {
                setSearch("");
                setTypeFilter("Semua");
              }}
            />
          ) : (
            filteredFacilities.map((fac) => (
            <div
              key={fac.id}
              className="bg-white rounded-3xl border border-slate-200/80 p-5 flex flex-col sm:flex-row gap-4 justify-between"
            >
              <div className="space-y-2 flex-1">
                <div className="flex items-center gap-2 text-xs text-[#81909D]">
                  <span className="font-semibold text-[#087E8B]">{fac.type}</span>
                  <span aria-hidden="true">·</span>
                  <span className="flex items-center gap-1 text-amber-600 font-semibold font-mono">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    {fac.rating}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{fac.distanceKm} km</span>
                </div>
                <h3 className="text-base font-bold text-[#173B4D]">{fac.name}</h3>
                <p className="text-xs text-[#81909D] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{fac.address}</span>
                </p>
                <div className="flex flex-wrap gap-3 text-xs text-[#173B4D]">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#087E8B]" />
                    {fac.operatingHours}
                  </span>
                  <span className="flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-[#087E8B]" />
                    {fac.phone}
                  </span>
                </div>
                <p className="text-xs text-[#81909D]">
                  Layanan: {fac.services.join(" · ")}
                </p>
              </div>

              <div className="sm:w-44 flex flex-col justify-between items-start sm:items-end gap-3 shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100">
                <div className="sm:text-right">
                  <p className="text-[11px] text-[#81909D]">Antrean Saat Ini</p>
                  <p className="text-sm font-bold text-[#087E8B] font-mono tabular-nums">
                    {fac.currentQueueCount} pasien (~{fac.estimatedWaitMinutes} mnt)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBookingError(null);
                    setSelectedFacility(fac);
                    setServiceName(fac.services[0] || "");
                  }}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white text-xs font-semibold min-h-[42px]"
                >
                  Booking Antrean
                </button>
              </div>
            </div>
          ))
          )}
        </div>
      </div>

      {/* Booking Modal */}
      {selectedFacility && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleBook}
            className="bg-white rounded-3xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E8F5F7] text-[#087E8B] flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#173B4D]">
                    {selectedFacility.name}
                  </h3>
                  <p className="text-xs text-[#81909D]">{selectedFacility.address}</p>
                </div>
              </div>
              <button type="button" onClick={() => setSelectedFacility(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedFacility.imageUrl && (
              <img
                src={selectedFacility.imageUrl}
                alt={selectedFacility.name}
                referrerPolicy="no-referrer"
                className="w-full h-36 object-cover rounded-2xl bg-[#E8F5F7]"
              />
            )}

            <div>
              <label className="block text-xs font-semibold mb-1">Pilih Layanan</label>
              <select
                value={serviceName}
                onChange={(e) => setServiceName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {selectedFacility.services.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Tanggal Kunjungan</label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Jam Kedatangan</label>
                <select
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {["08:00", "09:00", "10:30", "13:30", "15:00", "17:00"].map((t) => (
                    <option key={t} value={t}>
                      {t} WIB
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {bookingError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{bookingError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={bookingLoading}
              className="w-full min-h-[48px] rounded-xl bg-[#087E8B] text-white text-sm font-semibold disabled:opacity-50"
            >
              {bookingLoading ? "Menerbitkan Antrean..." : "Konfirmasi & Ambil Nomor Antrean"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
