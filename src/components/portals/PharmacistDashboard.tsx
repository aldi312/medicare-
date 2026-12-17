import React, { useState } from "react";
import { AlertCircle, CheckCircle2, FileCheck2, Loader2, Pill, Plus, Truck, XCircle } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { api } from "../../services/api";
import { EmptyState, formatDateTimeId, formatRupiah } from "../common/UiPrimitives";

export function PharmacistDashboard() {
  const { data, isLoadingData, dataError, refreshData, notify } = useApp();
  const user = data?.user;
  const orders = data?.orders ?? [];
  const medicines = data?.medicines ?? [];

  const [newMed, setNewMed] = useState({
    name: "",
    genericName: "",
    category: "Demam & Nyeri",
    price: "25000",
    stock: "40",
    isPrescriptionRequired: false,
  });
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [addingMed, setAddingMed] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);

  if (isLoadingData && !user) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200/80 p-8 flex items-center justify-center gap-2 text-sm text-[#81909D]">
        <Loader2 className="w-5 h-5 animate-spin text-[#087E8B]" />
        <span>Memuat Portal Apoteker...</span>
      </div>
    );
  }

  if (!user || (user.role !== "pharmacist" && user.role !== "admin")) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center">
        <p className="text-base font-bold text-[#173B4D]">Akses Ditolak</p>
        <p className="text-sm text-[#81909D] mt-1">
          Portal Apoteker hanya dapat diakses oleh Apoteker Berizin.
        </p>
      </div>
    );
  }

  const handleUpdateOrder = async (
    orderId: string,
    status: "Diproses Apotek" | "Dalam Pengiriman" | "Selesai" | "Ditolak"
  ) => {
    setPortalError(null);
    setUpdatingOrderId(orderId);
    try {
      await api.updateOrderStatus(orderId, status);
      await refreshData();
      notify(`Status pesanan diperbarui menjadi: ${status}`, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memperbarui pesanan.";
      setPortalError(msg);
      notify(msg, "error");
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleAddMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    setPortalError(null);
    if (Number(newMed.price) <= 0 || Number(newMed.stock) < 0) {
      const msg = "Harga obat harus lebih dari 0 dan stok tidak boleh negatif.";
      setPortalError(msg);
      notify(msg, "error");
      return;
    }
    setAddingMed(true);
    try {
      await api.adminCreateMedicine({
        name: newMed.name,
        genericName: newMed.genericName,
        category: newMed.category as typeof medicines[number]["category"],
        price: Number(newMed.price),
        stock: Number(newMed.stock),
        isPrescriptionRequired: newMed.isPrescriptionRequired,
      });
      setNewMed({
        name: "",
        genericName: "",
        category: "Demam & Nyeri",
        price: "25000",
        stock: "40",
        isPrescriptionRequired: false,
      });
      await refreshData();
      notify("Produk obat baru ditambahkan ke katalog apotek.", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menambah obat.";
      setPortalError(msg);
      notify(msg, "error");
    } finally {
      setAddingMed(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold text-[#087E8B]">Apotek Sentra MediCare+ Berizin</p>
        <h1 className="text-xl sm:text-2xl font-bold text-[#173B4D]">
          Dashboard Apoteker & Verifikasi Resep
        </h1>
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

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-3">
          <h2 className="text-sm font-bold text-[#173B4D] flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[#087E8B]" />
            <span>Antrean Verifikasi Resep & Pengiriman ({orders.length})</span>
          </h2>

          {orders.length === 0 ? (
            <EmptyState
              icon={<FileCheck2 className="w-6 h-6" />}
              title="Belum Ada Antrean Pesanan"
              description="Pesanan obat dan lampiran resep pasien yang perlu diverifikasi akan muncul di sini."
            />
          ) : (
            orders.map((ord) => {
              const busy = updatingOrderId === ord.id;
              return (
                <div
                  key={ord.id}
                  className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-mono text-[#81909D]">
                        #{ord.id} · {ord.patientName} · {formatDateTimeId(ord.createdAt)}
                      </p>
                      <p className="text-sm font-bold text-[#173B4D] mt-0.5">
                        {ord.items.map((i) => `${i.medicineName} (${i.quantity}x)`).join(", ")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold text-[#087E8B]">{ord.status}</p>
                      <p className="text-sm font-bold font-mono tabular-nums">
                        {formatRupiah(ord.totalAmount)}
                      </p>
                    </div>
                  </div>

                  {(ord.prescriptionId || ord.prescriptionFileName) && (
                    <div className="p-3 rounded-2xl bg-[#E8F5F7] text-xs text-[#173B4D]">
                      <strong>Lampiran Resep:</strong>{" "}
                      {ord.prescriptionId ? `Resep Digital ${ord.prescriptionId}` : ord.prescriptionFileName}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleUpdateOrder(ord.id, "Diproses Apotek")}
                      className="px-3 py-1.5 rounded-xl bg-[#E8F5F7] text-[#087E8B] text-xs font-semibold min-h-[36px] flex items-center gap-1 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verifikasi & Kemas
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleUpdateOrder(ord.id, "Dalam Pengiriman")}
                      className="px-3 py-1.5 rounded-xl bg-[#087E8B] text-white text-xs font-semibold min-h-[36px] flex items-center gap-1 disabled:opacity-50"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      Kirim Kurir
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleUpdateOrder(ord.id, "Selesai")}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold min-h-[36px] disabled:opacity-50"
                    >
                      Selesai
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleUpdateOrder(ord.id, "Ditolak")}
                      className="px-3 py-1.5 rounded-xl border border-red-200 text-red-700 text-xs font-semibold min-h-[36px] flex items-center gap-1 disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Tolak Resep
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="lg:col-span-5 space-y-4">
          <form
            onSubmit={handleAddMedicine}
            className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-3"
          >
            <h2 className="text-sm font-bold text-[#173B4D] flex items-center gap-2">
              <Pill className="w-4 h-4 text-[#087E8B]" />
              <span>Tambah Stok Obat Baru</span>
            </h2>
            <input
              type="text"
              required
              value={newMed.name}
              onChange={(e) => setNewMed((m) => ({ ...m, name: e.target.value }))}
              placeholder="Nama obat"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              type="text"
              required
              value={newMed.genericName}
              onChange={(e) => setNewMed((m) => ({ ...m, genericName: e.target.value }))}
              placeholder="Zat aktif / generik"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                min={1}
                value={newMed.price}
                onChange={(e) => setNewMed((m) => ({ ...m, price: e.target.value }))}
                placeholder="Harga (Rp)"
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
              />
              <input
                type="number"
                required
                min={0}
                value={newMed.stock}
                onChange={(e) => setNewMed((m) => ({ ...m, stock: e.target.value }))}
                placeholder="Stok"
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#173B4D]">
              <input
                type="checkbox"
                checked={newMed.isPrescriptionRequired}
                onChange={(e) =>
                  setNewMed((m) => ({ ...m, isPrescriptionRequired: e.target.checked }))
                }
              />
              <span>Obat Keras (Wajib Resep Dokter)</span>
            </label>
            <button
              type="submit"
              disabled={addingMed}
              className="w-full min-h-[42px] rounded-xl bg-[#087E8B] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>{addingMed ? "Menambahkan..." : "Tambah ke Katalog"}</span>
            </button>
          </form>

          <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-2">
            <h3 className="text-sm font-bold text-[#173B4D]">Ringkasan Stok Apotek</h3>
            {medicines.length === 0 ? (
              <p className="text-xs text-[#81909D] py-4">Belum ada obat dalam katalog.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {medicines.map((m) => (
                  <div key={m.id} className="py-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#173B4D] truncate pr-2">{m.name}</span>
                    <span className="font-mono tabular-nums text-[#81909D] shrink-0">
                      Stok: {m.stock}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
