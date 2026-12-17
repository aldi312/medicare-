import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  FileUp,
  FlaskConical,
  Loader2,
  Minus,
  Package,
  Pill,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { api } from "../../services/api";
import type { Medicine, OrderStatus } from "../../shared/types";
import { EmptyState, formatDateTimeId, formatRupiah } from "../common/UiPrimitives";

const CATEGORIES = [
  "Semua",
  "Demam & Nyeri",
  "Vitamin & Imun",
  "Jantung & Hipertensi",
  "Kulit & Alergi",
  "Pencernaan",
  "Antibiotik (Resep)",
] as const;

const ORDER_STEPS: OrderStatus[] = [
  "Menunggu Verifikasi Apoteker",
  "Diproses Apotek",
  "Dalam Pengiriman",
  "Selesai",
];

export function PharmacyModule() {
  const {
    data,
    isLoadingData,
    dataError,
    cart,
    addToCart,
    updateCartQty,
    clearCart,
    pendingPharmacyPrescriptionId,
    setPendingPharmacyPrescriptionId,
    refreshData,
    notify,
  } = useApp();
  const [subTab, setSubTab] = useState<"katalog" | "keranjang" | "pesanan">("katalog");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("Semua");
  const [selectedMed, setSelectedMed] = useState<Medicine | null>(null);

  // Checkout state
  const [shippingAddress, setShippingAddress] = useState(data?.user.address ?? "");
  const [courier, setCourier] = useState("MediExpress Instant (Kurir Berpendingin)");
  const [paymentMethod, setPaymentMethod] = useState("QRIS");
  const [selectedPrescriptionId, setSelectedPrescriptionId] = useState("");
  const [uploadedRxName, setUploadedRxName] = useState("");
  const [checkingOut, setCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    if (!shippingAddress && data?.user.address) {
      setShippingAddress(data.user.address);
    }
  }, [data?.user.address, shippingAddress]);

  // Handle 1-click "Kirim ke Apotek" navigation from Digital Prescription
  useEffect(() => {
    if (pendingPharmacyPrescriptionId) {
      setSubTab("keranjang");
      setSelectedPrescriptionId(pendingPharmacyPrescriptionId);
      setPendingPharmacyPrescriptionId(null);
    }
  }, [pendingPharmacyPrescriptionId, setPendingPharmacyPrescriptionId]);

  const medicines = data?.medicines ?? [];
  const orders = data?.orders ?? [];
  const prescriptions = (data?.prescriptions ?? []).filter((p) => p.status === "Aktif");

  const filteredMeds = useMemo(() => {
    const q = search.trim().toLowerCase();
    return medicines.filter((m) => {
      if (category !== "Semua" && m.category !== category) return false;
      if (
        q &&
        !m.name.toLowerCase().includes(q) &&
        !m.genericName.toLowerCase().includes(q) &&
        !(m.ingredients ?? []).some((ing) => ing.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [medicines, category, search]);

  // Cross-check documented drug interactions among cart items + active prescriptions
  const cartInteractionAlerts = useMemo(() => {
    const alerts: Array<{
      medicineName: string;
      interactsWith: string;
      severity: "Ringan" | "Sedang" | "Berat";
      effect: string;
      source: string;
      matchedInContext: boolean;
    }> = [];

    const activeSubstanceTokens = [
      ...cart.map((c) => `${c.medicine.name} ${c.medicine.genericName}`.toLowerCase()),
      ...prescriptions.flatMap((p) =>
        p.items.map((it) => it.medicineName.toLowerCase())
      ),
    ];

    for (const item of cart) {
      for (const warn of item.medicine.drugInteractions ?? []) {
        const keywords = warn.interactsWith
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 4);
        const matchedOther = activeSubstanceTokens.some((token) => {
          if (token.includes(item.medicine.name.toLowerCase())) return false;
          return keywords.some((kw) => token.includes(kw));
        });
        if (matchedOther || cart.length >= 2) {
          alerts.push({
            medicineName: item.medicine.name,
            interactsWith: warn.interactsWith,
            severity: warn.severity,
            effect: warn.effect,
            source: warn.source,
            matchedInContext: matchedOther,
          });
        }
      }
    }
    return alerts;
  }, [cart, prescriptions]);

  const cartTotal = cart.reduce((acc, c) => acc + c.medicine.price * c.quantity, 0);
  const cartNeedsRx = cart.some((c) => c.medicine.isPrescriptionRequired);
  const cartCount = cart.reduce((acc, c) => acc + c.quantity, 0);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    if (cart.length === 0) return;
    if (!shippingAddress.trim()) {
      const msg = "Mohon isi alamat pengiriman obat terlebih dahulu.";
      setCheckoutError(msg);
      notify(msg, "error");
      return;
    }
    if (cartNeedsRx && !selectedPrescriptionId && !uploadedRxName) {
      const msg =
        "Pesanan mengandung obat keras/resep. Pilih Resep Digital atau unggah foto resep dokter yang valid.";
      setCheckoutError(msg);
      notify(msg, "error");
      return;
    }

    setCheckingOut(true);
    try {
      await api.createOrder({
        items: cart.map((c) => ({ medicineId: c.medicine.id, quantity: c.quantity })),
        shippingAddress: shippingAddress.trim(),
        courier,
        paymentMethod,
        prescriptionId: selectedPrescriptionId || undefined,
        prescriptionFileName: uploadedRxName || undefined,
      });
      clearCart();
      setUploadedRxName("");
      setSelectedPrescriptionId("");
      setCheckoutError(null);
      await refreshData();
      setSubTab("pesanan");
      notify("Pesanan apotek berhasil dibuat!", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal checkout pesanan.";
      setCheckoutError(msg);
      notify(msg, "error");
    } finally {
      setCheckingOut(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#173B4D]">Apotek Online Berizin</h1>
          <p className="text-xs sm:text-sm text-[#81909D]">
            Katalog obat resmi, pemeriksaan interaksi zat aktif, dan penebusan resep digital
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200/80 rounded-2xl overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setSubTab("katalog")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold min-h-[38px] whitespace-nowrap shrink-0 ${
              subTab === "katalog" ? "bg-[#087E8B] text-white" : "text-[#173B4D]"
            }`}
          >
            Katalog Obat
          </button>
          <button
            type="button"
            onClick={() => setSubTab("keranjang")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold min-h-[38px] whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              subTab === "keranjang" ? "bg-[#087E8B] text-white" : "text-[#173B4D]"
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>Keranjang ({cartCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab("pesanan")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold min-h-[38px] whitespace-nowrap shrink-0 ${
              subTab === "pesanan" ? "bg-[#087E8B] text-white" : "text-[#173B4D]"
            }`}
          >
            Pesanan ({orders.length})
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

      {subTab === "katalog" && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#81909D] absolute left-3.5 top-3" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama obat, zat aktif, atau kandungan..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 min-h-[36px] ${
                    category === cat
                      ? "bg-[#087E8B] text-white"
                      : "bg-[#F5F8FC] text-[#173B4D] hover:bg-[#E8F5F7]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {isLoadingData && medicines.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-8 flex items-center justify-center gap-2 text-sm text-[#81909D]">
              <Loader2 className="w-5 h-5 animate-spin text-[#087E8B]" />
              <span>Memuat katalog obat...</span>
            </div>
          ) : filteredMeds.length === 0 ? (
            <EmptyState
              icon={<Pill className="w-6 h-6" />}
              title="Obat Tidak Ditemukan"
              description="Tidak ada produk apotek yang cocok dengan pencarian atau kategori yang dipilih."
              actionLabel="Reset Filter"
              onAction={() => {
                setSearch("");
                setCategory("Semua");
              }}
            />
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredMeds.map((med) => (
                <div
                  key={med.id}
                  className="bg-white rounded-3xl border border-slate-200/80 p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-[#E8F5F7] text-[#087E8B] flex items-center justify-center shrink-0">
                        <Pill className="w-5 h-5" />
                      </div>
                      <div className="text-right text-xs">
                        <span
                          className={`font-semibold ${
                            med.isPrescriptionRequired ? "text-red-700" : "text-emerald-700"
                          }`}
                        >
                          {med.isPrescriptionRequired ? "Wajib Resep Dokter" : "Obat Bebas"}
                        </span>
                        <p className="text-[#81909D] font-mono tabular-nums mt-0.5">
                          Stok: {med.stock}
                        </p>
                      </div>
                    </div>
                    <h3 className="text-sm font-bold text-[#173B4D] mt-3">{med.name}</h3>
                    <p className="text-xs text-[#81909D]">
                      {med.genericName} · {med.unit}
                    </p>
                    <p className="text-xs text-[#173B4D] mt-2 line-clamp-2 leading-relaxed">
                      {med.description}
                    </p>
                    {(med.drugInteractions?.length ?? 0) > 0 && (
                      <p className="text-[11px] text-amber-700 font-medium mt-2 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{med.drugInteractions!.length} catatan interaksi obat</span>
                      </p>
                    )}
                  </div>

                  <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#173B4D] font-mono tabular-nums">
                        {formatRupiah(med.price)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedMed(med)}
                        className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#173B4D] min-h-[40px]"
                      >
                        Detail
                      </button>
                      <button
                        type="button"
                        disabled={med.stock === 0}
                        onClick={() => addToCart(med, 1)}
                        className="px-3.5 py-2 rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white text-xs font-semibold min-h-[40px] disabled:opacity-50"
                      >
                        {med.stock === 0 ? "Stok Habis" : "+ Keranjang"}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === "keranjang" && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-3">
            {cart.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center">
                <ShoppingCart className="w-10 h-10 text-[#087E8B] mx-auto mb-3" />
                <p className="text-base font-semibold text-[#173B4D]">Keranjang Apotek Kosong</p>
                <p className="text-sm text-[#81909D] mt-1">
                  Tambahkan obat atau suplemen dari katalog untuk melanjutkan pemesanan.
                </p>
                <button
                  type="button"
                  onClick={() => setSubTab("katalog")}
                  className="mt-4 px-5 py-2.5 rounded-xl bg-[#087E8B] text-white text-xs font-semibold min-h-[44px]"
                >
                  Jelajahi Katalog
                </button>
              </div>
            ) : (
              <>
                {cart.map((item) => (
                  <div
                    key={item.medicine.id}
                    className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#173B4D] truncate">
                        {item.medicine.name}
                      </p>
                      <p className="text-xs text-[#81909D]">
                        {formatRupiah(item.medicine.price)} / {item.medicine.unit}
                        {item.medicine.isPrescriptionRequired && (
                          <span className="text-red-700 font-semibold"> · Wajib Resep</span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        aria-label="Kurangi jumlah"
                        onClick={() => updateCartQty(item.medicine.id, item.quantity - 1)}
                        className="w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-8 text-center text-sm font-mono font-bold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Tambah jumlah"
                        onClick={() => updateCartQty(item.medicine.id, item.quantity + 1)}
                        className="w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Hapus item"
                        onClick={() => updateCartQty(item.medicine.id, 0)}
                        className="w-9 h-9 rounded-xl text-red-600 hover:bg-red-50 flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}

                {/* Validated Drug Interaction Checker */}
                {cartInteractionAlerts.length > 0 && (
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Peringatan Pemeriksaan Interaksi Obat</span>
                    </div>
                    <div className="space-y-2">
                      {cartInteractionAlerts.map((alert, idx) => (
                        <div
                          key={idx}
                          className="bg-white/80 rounded-xl p-3 border border-amber-200/80 text-xs space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#173B4D]">
                              {alert.medicineName} ↔ {alert.interactsWith}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                                alert.severity === "Berat"
                                  ? "bg-red-100 text-red-800"
                                  : alert.severity === "Sedang"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {alert.matchedInContext ? "Terdeteksi di Daftar Anda · " : ""}
                              Tingkat {alert.severity}
                            </span>
                          </div>
                          <p className="text-[#173B4D] leading-relaxed">{alert.effect}</p>
                          <p className="text-[11px] text-[#81909D]">Sumber: {alert.source}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <form
            onSubmit={handleCheckout}
            className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-4 h-fit"
          >
            <h2 className="text-base font-bold text-[#173B4D]">Checkout & Pengiriman</h2>

            {cartNeedsRx && (
              <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 space-y-2.5">
                <div className="flex items-start gap-2 text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Keranjang mengandung <strong>Obat Keras</strong>. Lampirkan Resep Digital atau unggah foto resep dokter berizin.
                  </span>
                </div>

                {prescriptions.length > 0 && (
                  <select
                    value={selectedPrescriptionId}
                    onChange={(e) => setSelectedPrescriptionId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-red-200 bg-white text-xs"
                  >
                    <option value="">-- Pilih Resep Digital Aktif Anda --</option>
                    {prescriptions.map((rx) => (
                      <option key={rx.id} value={rx.id}>
                        {rx.id} · {rx.diagnosis} ({rx.doctorName})
                      </option>
                    ))}
                  </select>
                )}

                <label className="cursor-pointer flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white border border-red-200 text-xs font-semibold text-red-700 min-h-[40px]">
                  <FileUp className="w-4 h-4" />
                  <span>
                    {uploadedRxName ? `Resep Terlampir: ${uploadedRxName}` : "Atau Unggah Foto/PDF Resep Dokter"}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setUploadedRxName(f.name);
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#173B4D] mb-1">
                Alamat Pengiriman
              </label>
              <textarea
                rows={2}
                required
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#173B4D] mb-1">
                Kurir Pengiriman
              </label>
              <select
                value={courier}
                onChange={(e) => setCourier(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="MediExpress Instant (Kurir Berpendingin)">
                  MediExpress Instant (1-2 Jam)
                </option>
                <option value="Same Day Farmasi">Same Day Farmasi</option>
                <option value="Ambil Sendiri di Apotek Sentra">
                  Ambil Sendiri di Apotek Sentra
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#173B4D] mb-1">
                Metode Pembayaran (Simulasi)
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="QRIS">QRIS</option>
                <option value="Virtual Account BCA">Virtual Account BCA</option>
                <option value="GoPay / OVO">GoPay / OVO</option>
              </select>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-sm text-[#81909D]">Total Pembayaran</span>
              <span className="text-lg font-bold text-[#087E8B] font-mono tabular-nums">
                {formatRupiah(cartTotal)}
              </span>
            </div>

            {checkoutError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{checkoutError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={checkingOut || cart.length === 0}
              className="w-full min-h-[48px] rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white font-semibold text-sm disabled:opacity-50"
            >
              {checkingOut ? "Memproses Checkout..." : "Bayar & Proses Pesanan"}
            </button>
          </form>
        </div>
      )}

      {subTab === "pesanan" && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <EmptyState
              icon={<Package className="w-6 h-6" />}
              title="Belum Ada Pesanan Apotek"
              description="Pesanan obat dan status verifikasi apoteker Anda akan ditampilkan di sini."
              actionLabel="Belanja di Katalog"
              onAction={() => setSubTab("katalog")}
            />
          ) : (
            orders.map((ord) => {
              const stepIdx = ORDER_STEPS.indexOf(ord.status);
              return (
                <div
                  key={ord.id}
                  className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-mono text-[#81909D]">
                        Order #{ord.id} · Resi: {ord.trackingCode}
                      </p>
                      <p className="text-sm font-bold text-[#173B4D] mt-0.5">
                        {ord.items.map((i) => `${i.medicineName} (${i.quantity}x)`).join(", ")}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold text-[#087E8B] flex items-center gap-1 justify-end">
                        <Truck className="w-3.5 h-3.5" />
                        {ord.status}
                      </span>
                      <p className="text-sm font-bold font-mono tabular-nums text-[#173B4D] mt-0.5">
                        {formatRupiah(ord.totalAmount)}
                      </p>
                    </div>
                  </div>

                  {/* 4-Step Order Tracking Stepper */}
                  {ord.status === "Ditolak" ? (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
                      Pesanan ditolak apoteker. Silakan hubungi apotek atau unggah resep yang sah.
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 gap-2 pt-1">
                      {ORDER_STEPS.map((st, idx) => {
                        const completed = stepIdx >= idx;
                        return (
                          <div key={st} className="space-y-1">
                            <div
                              className={`h-1.5 rounded-full ${
                                completed ? "bg-[#087E8B]" : "bg-slate-200"
                              }`}
                            />
                            <p
                              className={`text-[10px] leading-tight ${
                                completed ? "font-bold text-[#087E8B]" : "text-[#81909D]"
                              }`}
                            >
                              {st}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-[#81909D]">
                    <span>
                      {ord.courier} · {ord.shippingAddress}
                    </span>
                    <span>{formatDateTimeId(ord.createdAt)}</span>
                  </div>
                  {ord.prescriptionVerifiedBy && (
                    <p className="text-xs text-emerald-700 flex items-center gap-1.5">
                      <FileCheck2 className="w-3.5 h-3.5" />
                      Diverifikasi oleh {ord.prescriptionVerifiedBy}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Medicine Detail Modal with Ingredients & Drug Interaction Warnings */}
      {selectedMed && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#087E8B]">{selectedMed.category}</p>
                <h2 className="text-lg font-bold text-[#173B4D] mt-0.5">{selectedMed.name}</h2>
                <p className="text-xs text-[#81909D]">
                  {selectedMed.genericName} · {selectedMed.manufacturer}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedMed(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-[#173B4D] leading-relaxed">
              <div>
                <p className="font-bold mb-1">Deskripsi & Manfaat</p>
                <p>{selectedMed.description}</p>
                <ul className="list-disc pl-4 mt-1 space-y-0.5">
                  {selectedMed.benefits.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </div>

              {selectedMed.ingredients && selectedMed.ingredients.length > 0 && (
                <div className="p-3 rounded-2xl bg-[#E8F5F7]">
                  <p className="font-bold text-[#087E8B] mb-1 flex items-center gap-1.5">
                    <FlaskConical className="w-3.5 h-3.5" />
                    <span>Kandungan & Komposisi Aktif</span>
                  </p>
                  <p>{selectedMed.ingredients.join(" · ")}</p>
                </div>
              )}

              <div className="p-3 rounded-2xl bg-[#F5F8FC]">
                <p className="font-bold mb-1">Aturan Pakai</p>
                <p>{selectedMed.dosageGuide}</p>
              </div>

              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200">
                <p className="font-bold text-amber-900 mb-1">Peringatan & Efek Samping</p>
                <ul className="list-disc pl-4 text-amber-900 space-y-0.5">
                  {selectedMed.sideEffects.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>

              {selectedMed.drugInteractions && selectedMed.drugInteractions.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 space-y-2">
                  <p className="font-bold text-red-900 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Peringatan Interaksi Obat (Tervalidasi)</span>
                  </p>
                  {selectedMed.drugInteractions.map((inter, i) => (
                    <div key={i} className="bg-white/80 rounded-xl p-2.5 border border-red-200/70">
                      <p className="font-bold text-[#173B4D]">
                        Dengan: {inter.interactsWith} ({inter.severity})
                      </p>
                      <p className="text-[#173B4D] mt-0.5">{inter.effect}</p>
                      <p className="text-[11px] text-[#81909D] mt-0.5">Referensi: {inter.source}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 text-[#087E8B] font-semibold">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{selectedMed.licensedPharmacy}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={selectedMed.stock === 0}
              onClick={() => {
                addToCart(selectedMed, 1);
                setSelectedMed(null);
              }}
              className="w-full min-h-[48px] rounded-xl bg-[#087E8B] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {selectedMed.stock === 0
                  ? "Stok Habis"
                  : `Tambah ke Keranjang (${formatRupiah(selectedMed.price)})`}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
