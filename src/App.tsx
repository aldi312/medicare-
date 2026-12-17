import React from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { motion } from "motion/react";
import { AppProvider, useApp } from "./context/AppContext";
import { AuthFlow } from "./components/auth/AuthFlow";
import { AppShell } from "./components/layout/AppShell";
import { SkeletonList } from "./components/common/UiPrimitives";
import { HomeDashboard } from "./components/patient/HomeDashboard";
import { ConsultationModule } from "./components/patient/ConsultationModule";
import { AiAssistantModule } from "./components/patient/AiAssistantModule";
import { PharmacyModule } from "./components/patient/PharmacyModule";
import { MedicalRecordsModule } from "./components/patient/MedicalRecordsModule";
import { HealthTrackerModule } from "./components/patient/HealthTrackerModule";
import { FacilityBookingModule } from "./components/patient/FacilityBookingModule";
import { ActivityAndNotificationsModule } from "./components/patient/ActivityAndNotificationsModule";
import { ArticlesModule } from "./components/patient/ArticlesModule";
import { ProfileModule } from "./components/patient/ProfileModule";
import { DoctorDashboard } from "./components/portals/DoctorDashboard";
import { PharmacistDashboard } from "./components/portals/PharmacistDashboard";
import { AdminDashboard } from "./components/portals/AdminDashboard";

function ToastLayer() {
  const { toasts } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0 no-print"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto rounded-2xl border p-3.5 shadow-lg text-xs sm:text-sm font-medium flex items-start gap-2.5 bg-white ${
            t.type === "error"
              ? "border-red-200 text-red-800"
              : t.type === "success"
                ? "border-emerald-200 text-emerald-900"
                : "border-slate-200 text-[#173B4D]"
          }`}
        >
          {t.type === "error" ? (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          ) : t.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-[#087E8B] shrink-0 mt-0.5" />
          )}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}

function MediCareRouter() {
  const { isAuthenticated, isLoadingData, dataError, data, route, refreshData, logout } = useApp();

  if (!isAuthenticated) {
    return <AuthFlow />;
  }

  if (isLoadingData && !data) {
    return (
      <div className="min-h-screen bg-[#F5F8FC] p-4 sm:p-8 max-w-4xl mx-auto space-y-4">
        <div className="h-12 w-48 rounded-2xl bg-slate-200 animate-pulse" />
        <SkeletonList count={4} />
      </div>
    );
  }

  if (!data && dataError) {
    return (
      <div className="min-h-screen bg-[#F5F8FC] flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl border border-slate-200 p-8 max-w-md w-full text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-red-600 mx-auto" />
          <h2 className="text-lg font-bold text-[#173B4D]">Gagal Memuat Data</h2>
          <p className="text-sm text-[#81909D]">{dataError}</p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={refreshData}
              className="px-5 py-2.5 rounded-xl bg-[#087E8B] text-white text-xs font-semibold min-h-[44px]"
            >
              Coba Lagi
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-[#173B4D] min-h-[44px]"
            >
              Keluar
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderScreen = () => {
    switch (route) {
      case "beranda":
        return <HomeDashboard />;
      case "konsultasi":
        return <ConsultationModule />;
      case "ai-assistant":
        return <AiAssistantModule />;
      case "apotek":
        return <PharmacyModule />;
      case "rekam-medis":
        return <MedicalRecordsModule />;
      case "tracker":
        return <HealthTrackerModule />;
      case "faskes":
        return <FacilityBookingModule />;
      case "aktivitas":
        return <ActivityAndNotificationsModule defaultView="aktivitas" />;
      case "notifikasi":
        return <ActivityAndNotificationsModule defaultView="notifikasi" />;
      case "artikel":
        return <ArticlesModule />;
      case "profil":
        return <ProfileModule />;
      case "dokter-portal":
        return <DoctorDashboard />;
      case "apoteker-portal":
        return <PharmacistDashboard />;
      case "admin-portal":
        return <AdminDashboard />;
      default:
        return <HomeDashboard />;
    }
  };

  return (
    <AppShell>
      <motion.div
        key={route}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
      >
        {renderScreen()}
      </motion.div>
    </AppShell>
  );
}

export default function App() {
  return (
    <AppProvider>
      <ToastLayer />
      <MediCareRouter />
    </AppProvider>
  );
}
