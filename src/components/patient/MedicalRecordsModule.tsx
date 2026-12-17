import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ClipboardList,
  Download,
  FileHeart,
  FileText,
  FlaskConical,
  Loader2,
  Lock,
  Pill,
  Printer,
  Send,
  Stethoscope,
  Users,
  X,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import type { Prescription, ReferralLetter } from "../../shared/types";
import { EmptyState, formatDateId, formatDateTimeId } from "../common/UiPrimitives";

export function MedicalRecordsModule() {
  const {
    data,
    isLoadingData,
    dataError,
    refreshData,
    setRoute,
    sendPrescriptionToPharmacy,
    notify,
  } = useApp();
  const [filterType, setFilterType] = useState<string>("Semua");
  const [ownerFilter, setOwnerFilter] = useState<string>("Semua");
  const [previewRx, setPreviewRx] = useState<Prescription | null>(null);
  const [previewReferral, setPreviewReferral] = useState<ReferralLetter | null>(null);

  const user = data?.user;
  const records = data?.medicalRecords ?? [];
  const prescriptions = data?.prescriptions ?? [];
  const referralLetters = data?.referralLetters ?? [];
  const labRequests = data?.labRequests ?? [];
  const familyMembers = data?.familyMembers ?? [];

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (filterType !== "Semua" && r.recordType !== filterType) return false;
      if (ownerFilter === "Saya" && r.familyMemberId) return false;
      if (ownerFilter !== "Semua" && ownerFilter !== "Saya" && r.familyMemberId !== ownerFilter) {
        return false;
      }
      return true;
    });
  }, [records, filterType, ownerFilter]);

  const handlePrintPdf = (label = "Rekam Medis PDF") => {
    notify(`Menyiapkan dokumen ${label} untuk dicetak / disimpan...`, "info");
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const allergiesSummary = useMemo(() => {
    const set = new Set<string>(user?.allergies ?? []);
    records.forEach((r) => r.allergies?.forEach((a) => set.add(a)));
    return Array.from(set);
  }, [user?.allergies, records]);

  const consentedMembers = familyMembers.filter((f) => f.consentGranted);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#173B4D]">
            Rekam Medis Digital (EMR)
          </h1>
          <p className="text-xs sm:text-sm text-[#81909D]">
            Riwayat konsultasi, resep digital, surat rujukan, permintaan lab, serta akses terenkripsi
          </p>
        </div>
        <button
          type="button"
          onClick={() => handlePrintPdf("Rekam Medis")}
          className="px-4 py-2.5 rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 min-h-[44px] no-print"
        >
          <Download className="w-4 h-4" />
          <span>Unduh Rekam Medis (PDF)</span>
        </button>
      </div>

      {dataError && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-center justify-between gap-3 text-xs sm:text-sm text-red-800 no-print">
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

      {isLoadingData && records.length === 0 && prescriptions.length === 0 && (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-8 flex items-center justify-center gap-2 text-sm text-[#81909D]">
          <Loader2 className="w-5 h-5 animate-spin text-[#087E8B]" />
          <span>Memuat rekam medis digital...</span>
        </div>
      )}

      {/* Patient Clinical Header Summary (Included in PDF Print) */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 grid sm:grid-cols-4 gap-4">
        <div>
          <p className="text-xs text-[#81909D]">Nama Pasien</p>
          <p className="text-sm font-bold text-[#173B4D] mt-0.5">{user?.fullName}</p>
          <p className="text-xs text-[#81909D] mt-0.5">
            {user?.gender} · {user?.birthDate}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#81909D]">Golongan Darah</p>
          <p className="text-sm font-bold text-[#173B4D] font-mono mt-0.5">
            {user?.bloodType || "Belum dicatat"}
          </p>
          <p className="text-[11px] text-emerald-700 flex items-center gap-1 mt-1">
            <Lock className="w-3 h-3" />
            <span>Catatan Medis Terenkripsi</span>
          </p>
        </div>
        <div className="sm:col-span-2">
          <p className="text-xs text-[#81909D] flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            <span>Riwayat Alergi Terkonfirmasi</span>
          </p>
          <p className="text-sm font-semibold text-[#173B4D] mt-0.5">
            {allergiesSummary.length > 0
              ? allergiesSummary.join(" · ")
              : "Tidak ada riwayat alergi tercatat"}
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {(
            [
              "Semua",
              "Konsultasi",
              "Diagnosis",
              "Laboratorium",
              "Alergi & Riwayat",
              "Resep",
              "Surat Rujukan",
              "Permintaan Lab",
            ] as const
          ).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterType(tab)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px] ${
                filterType === tab
                  ? "bg-[#087E8B] text-white"
                  : "bg-white border border-slate-200 text-[#173B4D]"
              }`}
            >
              {tab}
              {tab === "Resep" && prescriptions.length > 0 ? ` (${prescriptions.length})` : ""}
              {tab === "Surat Rujukan" && referralLetters.length > 0 ? ` (${referralLetters.length})` : ""}
              {tab === "Permintaan Lab" && labRequests.length > 0 ? ` (${labRequests.length})` : ""}
            </button>
          ))}
        </div>

        {familyMembers.length > 0 && filterType !== "Resep" && filterType !== "Surat Rujukan" && filterType !== "Permintaan Lab" && (
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#087E8B]" />
            <select
              value={ownerFilter}
              onChange={(e) => setOwnerFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#173B4D]"
            >
              <option value="Semua">Semua Pemilik Rekam</option>
              <option value="Saya">Saya Sendiri ({user?.fullName})</option>
              {consentedMembers.map((fm) => (
                <option key={fm.id} value={fm.id}>
                  Keluarga: {fm.fullName} ({fm.relationship})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Digital Prescriptions View */}
      {filterType === "Resep" ? (
        prescriptions.length === 0 ? (
          <EmptyState
            icon={<Pill className="w-6 h-6" />}
            title="Belum Ada Resep Digital"
            description="Resep digital akan muncul setelah dokter menerbitkan e-resep dari sesi konsultasi Anda."
            actionLabel="Konsultasi Dokter"
            onAction={() => setRoute("konsultasi")}
          />
        ) : (
          <div className="space-y-4">
            {prescriptions.map((rx) => (
              <div
                key={rx.id}
                className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-[#087E8B]">
                      Resep #{rx.id} · Diterbitkan {formatDateId(rx.issuedAt)} · Berlaku s/d {rx.validUntil}
                    </p>
                    <h3 className="text-base font-bold text-[#173B4D] mt-0.5">
                      {rx.diagnosis}
                    </h3>
                    <p className="text-xs text-[#81909D]">Oleh {rx.doctorName}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 no-print">
                    <span
                      className={`px-3 py-1 rounded-xl text-xs font-bold ${
                        rx.status === "Aktif"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {rx.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewRx(rx)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#173B4D] flex items-center gap-1.5 min-h-[36px]"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#087E8B]" />
                      <span>Unduh PDF</span>
                    </button>
                    {rx.status === "Aktif" && (
                      <button
                        type="button"
                        onClick={() => sendPrescriptionToPharmacy(rx.id)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#087E8B] hover:bg-[#066974] text-white text-xs font-semibold flex items-center gap-1.5 min-h-[36px]"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Kirim ke Apotek</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {rx.items.map((item, i) => (
                    <div key={i} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#173B4D]">{item.medicineName}</p>
                        <p className="text-xs text-[#81909D]">
                          {item.dosage} · {item.frequency} · {item.duration}
                        </p>
                        {item.notes && (
                          <p className="text-[11px] text-[#087E8B] mt-0.5">Catatan: {item.notes}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      ) : filterType === "Surat Rujukan" ? (
        referralLetters.length === 0 ? (
          <EmptyState
            icon={<FileText className="w-6 h-6" />}
            title="Belum Ada Surat Rujukan"
            description="Surat rujukan medis ke fasilitas kesehatan lanjutan akan tampil di sini jika dokter menerbitkannya."
          />
        ) : (
          <div className="space-y-4">
            {referralLetters.map((ref) => (
              <div
                key={ref.id}
                className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-[#087E8B]">Rujukan #{ref.id}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                          ref.urgency === "Segera"
                            ? "bg-red-50 text-red-700"
                            : ref.urgency === "Prioritas"
                              ? "bg-amber-50 text-amber-700"
                              : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        Urgensi: {ref.urgency}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[#173B4D] mt-1">
                      Tujuan: {ref.targetFacility} ({ref.targetSpecialty})
                    </h3>
                    <p className="text-xs text-[#81909D]">
                      Dari {ref.doctorName} · Berlaku s/d {ref.validUntil}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewReferral(ref)}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#173B4D] flex items-center gap-1.5 min-h-[38px] no-print"
                  >
                    <Printer className="w-4 h-4 text-[#087E8B]" />
                    <span>Preview & Unduh PDF</span>
                  </button>
                </div>
                <div className="bg-[#F5F8FC] rounded-2xl p-4 space-y-1.5 text-xs text-[#173B4D]">
                  <p>
                    <strong>Alasan Rujukan:</strong> {ref.reason}
                  </p>
                  {ref.clinicalSummary && (
                    <p>
                      <strong>Ringkasan Klinis:</strong> {ref.clinicalSummary}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : filterType === "Permintaan Lab" ? (
        labRequests.length === 0 ? (
          <EmptyState
            icon={<FlaskConical className="w-6 h-6" />}
            title="Belum Ada Permintaan Pemeriksaan Lab"
            description="Surat pengantar pemeriksaan laboratorium dari dokter akan ditampilkan di halaman ini."
          />
        ) : (
          <div className="space-y-4">
            {labRequests.map((lab) => (
              <div
                key={lab.id}
                className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-[#087E8B]">
                      Pengantar Lab #{lab.id} · {formatDateTimeId(lab.requestedAt)}
                    </p>
                    <h3 className="text-base font-bold text-[#173B4D] mt-0.5">
                      {lab.facilityName}
                    </h3>
                    <p className="text-xs text-[#81909D]">Diminta oleh {lab.doctorName}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-xl bg-[#E8F5F7] text-[#087E8B] text-xs font-bold">
                      {lab.status}
                    </span>
                    {lab.fastingRequired && (
                      <span className="px-3 py-1 rounded-xl bg-amber-50 text-amber-800 text-xs font-semibold">
                        Wajib Puasa 10-12 Jam
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {lab.tests.map((test) => (
                    <span
                      key={test}
                      className="px-3 py-1 rounded-xl bg-[#F5F8FC] border border-slate-200 text-xs font-semibold text-[#173B4D]"
                    >
                      {test}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-[#173B4D]">
                  <strong>Indikasi Klinis:</strong> {lab.clinicalIndication}
                </p>
                <div className="flex items-center gap-2 no-print">
                  <button
                    type="button"
                    onClick={() => setRoute("faskes")}
                    className="px-3.5 py-2 rounded-xl bg-[#087E8B] text-white text-xs font-semibold min-h-[38px]"
                  >
                    Booking Jadwal Pengambilan Sampel
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintPdf("Pengantar Lab")}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#173B4D] min-h-[38px]"
                  >
                    Cetak / PDF
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : filteredRecords.length === 0 ? (
        <EmptyState
          icon={<FileHeart className="w-6 h-6" />}
          title="Belum Ada Catatan Rekam Medis"
          description={
            filterType === "Semua"
              ? "Riwayat konsultasi, diagnosis dokter, dan hasil laboratorium Anda akan tampil secara kronologis di sini."
              : `Belum ada catatan medis untuk kategori "${filterType}".`
          }
          actionLabel={filterType === "Semua" ? "Mulai Konsultasi" : "Tampilkan Semua"}
          onAction={() => (filterType === "Semua" ? setRoute("konsultasi") : setFilterType("Semua"))}
        />
      ) : (
        /* Chronological Clinical Timeline */
        <div className="relative pl-6 sm:pl-8 space-y-5 before:content-[''] before:absolute before:left-2.5 sm:before:left-3 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
          {filteredRecords.map((rec) => {
            const Icon =
              rec.recordType === "Laboratorium"
                ? FlaskConical
                : rec.recordType === "Konsultasi"
                  ? Stethoscope
                  : rec.recordType === "Alergi & Riwayat"
                    ? ClipboardList
                    : FileHeart;
            return (
              <div key={rec.id} className="relative">
                <div className="absolute -left-6 sm:-left-8 top-4 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#087E8B] text-white flex items-center justify-center ring-4 ring-[#F5F8FC]">
                  <Icon className="w-3 h-3" />
                </div>

                <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#81909D]">
                      <span className="font-semibold text-[#087E8B]">{rec.recordType}</span>
                      {rec.familyMemberName && (
                        <span className="px-2 py-0.5 rounded-lg bg-[#E8F5F7] text-[#087E8B] font-semibold">
                          Keluarga: {rec.familyMemberName}
                        </span>
                      )}
                      {rec.encryptedFields && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <Lock className="w-3 h-3" /> Terenkripsi
                        </span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTimeId(rec.recordedAt)}</span>
                    </div>
                    <span className="text-xs font-medium text-[#173B4D]">
                      {rec.doctorName} ({rec.specialtyName})
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-[#173B4D]">{rec.title}</h3>
                    <p className="text-xs font-semibold text-[#087E8B] mt-1">
                      Diagnosis: {rec.diagnosis}
                    </p>
                  </div>

                  {rec.symptoms.length > 0 && (
                    <p className="text-xs text-[#81909D]">
                      Keluhan / Gejala: {rec.symptoms.join(", ")}
                    </p>
                  )}

                  <p className="text-sm text-[#173B4D] leading-relaxed bg-[#F5F8FC] rounded-2xl p-3.5">
                    {rec.doctorNotes}
                  </p>

                  {rec.vitalsSnapshot && (
                    <div className="flex flex-wrap gap-4 text-xs text-[#173B4D] font-mono tabular-nums pt-1">
                      {rec.vitalsSnapshot.bloodPressure && (
                        <span>TD: {rec.vitalsSnapshot.bloodPressure}</span>
                      )}
                      {rec.vitalsSnapshot.heartRate && (
                        <span>Nadi: {rec.vitalsSnapshot.heartRate} bpm</span>
                      )}
                      {rec.vitalsSnapshot.temperature && (
                        <span>Suhu: {rec.vitalsSnapshot.temperature}°C</span>
                      )}
                      {rec.vitalsSnapshot.spo2 && (
                        <span>SpO2: {rec.vitalsSnapshot.spo2}%</span>
                      )}
                    </div>
                  )}

                  {rec.labResults && rec.labResults.length > 0 && (
                    <div className="overflow-x-auto pt-2">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-[#81909D]">
                            <th className="py-2 pr-3 font-semibold">Parameter Lab</th>
                            <th className="py-2 px-3 font-semibold text-right">Hasil</th>
                            <th className="py-2 px-3 font-semibold">Nilai Rujukan</th>
                            <th className="py-2 pl-3 font-semibold text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {rec.labResults.map((row, idx) => (
                            <tr key={idx}>
                              <td className="py-2 pr-3 font-medium text-[#173B4D]">
                                {row.parameter}
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums">
                                {row.value} {row.unit}
                              </td>
                              <td className="py-2 px-3 text-[#81909D] font-mono tabular-nums">
                                {row.referenceRange}
                              </td>
                              <td
                                className={`py-2 pl-3 text-right font-semibold ${
                                  row.status === "Normal"
                                    ? "text-emerald-700"
                                    : row.status === "Perhatian"
                                      ? "text-amber-700"
                                      : "text-red-700"
                                }`}
                              >
                                {row.status}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {rec.procedures && rec.procedures.length > 0 && (
                    <div className="text-xs text-[#173B4D]">
                      <strong>Riwayat Tindakan:</strong> {rec.procedures.join(" · ")}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Link to Active Prescriptions & Family Consent */}
      {filterType !== "Resep" && (
        <div className="grid sm:grid-cols-2 gap-4 no-print">
          {prescriptions.length > 0 && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E8F5F7] text-[#087E8B] flex items-center justify-center">
                  <Pill className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#173B4D]">
                    {prescriptions.length} Resep Digital Tersimpan
                  </p>
                  <p className="text-xs text-[#81909D]">
                    Terakhir diperbarui {formatDateId(prescriptions[0].issuedAt)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFilterType("Resep")}
                className="px-4 py-2 rounded-xl bg-[#E8F5F7] text-[#087E8B] text-xs font-semibold min-h-[40px]"
              >
                Lihat Resep
              </button>
            </div>
          )}

          <div className="bg-white rounded-3xl border border-slate-200/80 p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#E8F5F7] text-[#087E8B] flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#173B4D]">
                  Akses Rekam Medis Keluarga ({consentedMembers.length}/{familyMembers.length})
                </p>
                <p className="text-xs text-[#81909D]">
                  Hanya tampil bila persetujuan anggota keluarga aktif
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRoute("profil")}
              className="px-4 py-2 rounded-xl border border-slate-200 text-[#173B4D] text-xs font-semibold min-h-[40px]"
            >
              Atur Izin
            </button>
          </div>
        </div>
      )}

      {/* Printable Prescription PDF Preview Modal */}
      {previewRx && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <p className="text-xs font-bold text-[#087E8B]">e-RESEP DIGITAL MEDICARE+</p>
                <h3 className="text-lg font-bold text-[#173B4D]">Resep #{previewRx.id}</h3>
                <p className="text-xs text-[#81909D]">
                  Diterbitkan: {formatDateId(previewRx.issuedAt)} · Berlaku s/d {previewRx.validUntil}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRx(null)}
                className="no-print text-[#81909D] hover:text-[#173B4D]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-[#F5F8FC] rounded-2xl p-3.5">
              <div>
                <p className="text-[#81909D]">Dokter Penerbit</p>
                <p className="font-bold text-[#173B4D]">{previewRx.doctorName}</p>
              </div>
              <div>
                <p className="text-[#81909D]">Pasien</p>
                <p className="font-bold text-[#173B4D]">{user?.fullName}</p>
              </div>
              <div className="col-span-2">
                <p className="text-[#81909D]">Diagnosis</p>
                <p className="font-semibold text-[#173B4D]">{previewRx.diagnosis}</p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 border rounded-2xl px-4">
              {previewRx.items.map((it, idx) => (
                <div key={idx} className="py-3 text-xs">
                  <p className="font-bold text-[#173B4D] text-sm">R/ {it.medicineName}</p>
                  <p className="text-[#173B4D] mt-0.5">
                    S. {it.dosage} · {it.frequency} · Selama {it.duration}
                  </p>
                  {it.notes && <p className="text-[#81909D] mt-0.5">Catatan: {it.notes}</p>}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 no-print">
              <button
                type="button"
                onClick={() => handlePrintPdf(`Resep ${previewRx.id}`)}
                className="px-4 py-2.5 rounded-xl bg-[#087E8B] text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak / Simpan PDF</span>
              </button>
              {previewRx.status === "Aktif" && (
                <button
                  type="button"
                  onClick={() => {
                    const id = previewRx.id;
                    setPreviewRx(null);
                    sendPrescriptionToPharmacy(id);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#13B8A6] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" />
                  <span>Kirim ke Apotek</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Printable Referral PDF Preview Modal */}
      {previewReferral && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <p className="text-xs font-bold text-[#087E8B]">SURAT RUJUKAN MEDIS MEDICARE+</p>
                <h3 className="text-lg font-bold text-[#173B4D]">Nomor #{previewReferral.id}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReferral(null)}
                className="no-print text-[#81909D] hover:text-[#173B4D]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-[#173B4D]">
              <p>
                <strong>Pasien:</strong> {previewReferral.patientName}
              </p>
              <p>
                <strong>Kepada Yth:</strong> {previewReferral.targetSpecialty} — {previewReferral.targetFacility}
              </p>
              <p>
                <strong>Urgensi:</strong> {previewReferral.urgency} · Berlaku s/d {previewReferral.validUntil}
              </p>
              <div className="p-3.5 rounded-2xl bg-[#F5F8FC] space-y-1.5">
                <p>
                  <strong>Alasan Rujukan:</strong> {previewReferral.reason}
                </p>
                {previewReferral.clinicalSummary && (
                  <p>
                    <strong>Ringkasan Klinis:</strong> {previewReferral.clinicalSummary}
                  </p>
                )}
              </div>
              <p className="pt-2 text-right font-semibold">
                Dokter Pengirim, <br />
                {previewReferral.doctorName} ({previewReferral.specialtyName})
              </p>
            </div>
            <div className="flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => handlePrintPdf(`Surat Rujukan ${previewReferral.id}`)}
                className="px-4 py-2.5 rounded-xl bg-[#087E8B] text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak / Simpan PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
