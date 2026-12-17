import React, { useRef, useState } from "react";
import {
  Activity,
  Bell,
  BookOpen,
  Building2,
  ClipboardList,
  FileHeart,
  HeartPulse,
  Home,
  LayoutDashboard,
  LogOut,
  Pill,
  RefreshCw,
  Shield,
  Sparkles,
  Stethoscope,
  User,
  WifiOff,
} from "lucide-react";
import { AppRoute, useApp } from "../../context/AppContext";
import { Avatar } from "../common/UiPrimitives";

const PATIENT_BOTTOM_NAV: Array<{
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "beranda", label: "Beranda", icon: Home },
  { id: "konsultasi", label: "Konsultasi", icon: Stethoscope },
  { id: "aktivitas", label: "Aktivitas", icon: ClipboardList },
  { id: "rekam-medis", label: "Rekam Medis", icon: FileHeart },
  { id: "profil", label: "Profil", icon: User },
];

const PATIENT_SIDEBAR_EXTRAS: Array<{
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "ai-assistant", label: "AI Health Assistant", icon: Sparkles },
  { id: "apotek", label: "Apotek Online", icon: Pill },
  { id: "tracker", label: "Health Tracker", icon: Activity },
  { id: "faskes", label: "Booking Faskes", icon: Building2 },
  { id: "artikel", label: "Artikel Kesehatan", icon: BookOpen },
  { id: "notifikasi", label: "Notifikasi", icon: Bell },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { data, route, setRoute, logout, isOffline, cart, refreshData, isLoadingData } = useApp();
  const [pullDistance, setPullDistance] = useState(0);
  const touchStartY = useRef<number | null>(null);

  const user = data?.user;
  if (!user) return null;

  const unreadCount = (data?.notifications ?? []).filter((n) => !n.isRead).length;
  const cartCount = cart.reduce((acc, c) => acc + c.quantity, 0);
  const isStaffPortal =
    route === "dokter-portal" ||
    route === "apoteker-portal" ||
    route === "admin-portal";

  const handleTouchStart = (e: React.TouchEvent) => {
    if (window.scrollY <= 2) {
      touchStartY.current = e.touches[0].clientY;
    } else {
      touchStartY.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartY.current === null) return;
    const dy = e.touches[0].clientY - touchStartY.current;
    if (dy > 0 && dy < 110) {
      setPullDistance(dy);
    }
  };

  const handleTouchEnd = () => {
    if (pullDistance > 64) {
      void refreshData();
    }
    touchStartY.current = null;
    setPullDistance(0);
  };

  return (
    <div className="min-h-screen bg-[#F5F8FC] text-[#173B4D] flex flex-col lg:flex-row">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 xl:w-72 bg-white border-r border-slate-200/80 sticky top-0 h-screen shrink-0 no-print">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#087E8B] text-white flex items-center justify-center">
              <HeartPulse className="w-5 h-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-[#173B4D] whitespace-nowrap">
              MediCare+
            </span>
          </div>
          <button
            type="button"
            title="Segarkan Data"
            onClick={() => void refreshData()}
            className="p-2 rounded-xl hover:bg-slate-100 text-[#81909D] hover:text-[#087E8B]"
          >
            <RefreshCw className={`w-4 h-4 ${isLoadingData ? "animate-spin text-[#087E8B]" : ""}`} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {/* Role-specific Portal Links (RBAC enforced) */}
          {user.role !== "patient" && (
            <div>
              <p className="px-3 text-xs font-semibold text-[#81909D] mb-2">
                Workspace Staf
              </p>
              <div className="space-y-1">
                {user.role === "doctor" && (
                  <button
                    type="button"
                    onClick={() => setRoute("dokter-portal")}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors min-h-[44px] ${
                      route === "dokter-portal"
                        ? "bg-[#173B4D] text-white"
                        : "text-[#173B4D] hover:bg-slate-100"
                    }`}
                  >
                    <Stethoscope className="w-4 h-4 shrink-0" />
                    <span className="truncate">Dashboard Dokter</span>
                  </button>
                )}
                {user.role === "pharmacist" && (
                  <button
                    type="button"
                    onClick={() => setRoute("apoteker-portal")}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors min-h-[44px] ${
                      route === "apoteker-portal"
                        ? "bg-[#173B4D] text-white"
                        : "text-[#173B4D] hover:bg-slate-100"
                    }`}
                  >
                    <Pill className="w-4 h-4 shrink-0" />
                    <span className="truncate">Dashboard Apoteker</span>
                  </button>
                )}
                {user.role === "admin" && (
                  <button
                    type="button"
                    onClick={() => setRoute("admin-portal")}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors min-h-[44px] ${
                      route === "admin-portal"
                        ? "bg-[#173B4D] text-white"
                        : "text-[#173B4D] hover:bg-slate-100"
                    }`}
                  >
                    <LayoutDashboard className="w-4 h-4 shrink-0" />
                    <span className="truncate">Admin Dashboard</span>
                  </button>
                )}
              </div>
            </div>
          )}

          <div>
            <p className="px-3 text-xs font-semibold text-[#81909D] mb-2">
              Menu Utama Pasien
            </p>
            <div className="space-y-1">
              {PATIENT_BOTTOM_NAV.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRoute(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors min-h-[44px] ${
                      active
                        ? "bg-[#E8F5F7] text-[#087E8B] font-semibold"
                        : "text-[#173B4D] hover:bg-slate-50"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="px-3 text-xs font-semibold text-[#81909D] mb-2">
              Layanan Terintegrasi
            </p>
            <div className="space-y-1">
              {PATIENT_SIDEBAR_EXTRAS.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRoute(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors min-h-[44px] ${
                      active
                        ? "bg-[#E8F5F7] text-[#087E8B] font-semibold"
                        : "text-[#173B4D] hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === "notifikasi" && unreadCount > 0 && (
                      <span className="text-xs font-mono font-semibold text-[#087E8B] tabular-nums">
                        {unreadCount}
                      </span>
                    )}
                    {item.id === "apotek" && cartCount > 0 && (
                      <span className="text-xs font-mono font-semibold text-[#087E8B] tabular-nums">
                        {cartCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-100">
          <div className="flex items-center gap-3 mb-3">
            <Avatar src={user.avatarUrl} name={user.fullName} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#173B4D] truncate">{user.fullName}</p>
              <p className="text-xs text-[#81909D] capitalize">{user.role}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#173B4D] min-h-[40px]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar Sesi</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className="flex-1 flex flex-col min-w-0"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {/* Compact Mobile Top App Bar (<= 56px) */}
        <header className="lg:hidden sticky top-0 z-30 h-14 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 flex items-center justify-between gap-3 no-print">
          <button
            type="button"
            onClick={() => setRoute("beranda")}
            className="flex items-center gap-2 min-w-0 min-h-[44px]"
          >
            <div className="w-8 h-8 rounded-xl bg-[#087E8B] text-white flex items-center justify-center shrink-0">
              <HeartPulse className="w-4 h-4" />
            </div>
            <span className="font-bold text-base text-[#173B4D] whitespace-nowrap">
              MediCare+
            </span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              aria-label="Segarkan data"
              onClick={() => void refreshData()}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 text-[#173B4D]"
            >
              <RefreshCw className={`w-4 h-4 ${isLoadingData ? "animate-spin text-[#087E8B]" : ""}`} />
            </button>
            {user.role !== "patient" && (
              <button
                type="button"
                onClick={() =>
                  setRoute(
                    isStaffPortal
                      ? "beranda"
                      : user.role === "admin"
                        ? "admin-portal"
                        : user.role === "doctor"
                          ? "dokter-portal"
                          : "apoteker-portal"
                  )
                }
                className="px-2.5 py-1.5 rounded-lg bg-[#173B4D] text-white text-xs font-semibold min-h-[36px] flex items-center gap-1"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>{isStaffPortal ? "Mode Pasien" : "Portal Staf"}</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Notifikasi"
              onClick={() => setRoute("notifikasi")}
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 text-[#173B4D]"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-2 right-2 w-4 h-4 rounded-full bg-[#087E8B] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Pull-to-refresh Indicator */}
        {pullDistance > 16 && (
          <div className="lg:hidden flex items-center justify-center py-2 text-xs font-semibold text-[#087E8B] bg-[#E8F5F7] no-print">
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${pullDistance > 64 ? "animate-spin" : ""}`} />
            <span>{pullDistance > 64 ? "Lepas untuk memuat ulang..." : "Tarik untuk segarkan"}</span>
          </div>
        )}

        {isOffline && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs font-medium text-amber-800 flex items-center gap-2 no-print">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              Koneksi internet terputus (Offline State). Menampilkan data tersimpan; beberapa aksi membutuhkan koneksi.
            </span>
          </div>
        )}

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (5 exact tabs: Beranda, Konsultasi, Aktivitas, Rekam Medis, Profil) */}
      <nav
        aria-label="Navigasi Utama"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 min-h-16 pb-[env(safe-area-inset-bottom)] bg-white/95 backdrop-blur-md border-t border-slate-200/80 grid grid-cols-5 items-center no-print"
      >
        {PATIENT_BOTTOM_NAV.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setRoute(item.id)}
              className={`flex flex-col items-center justify-center h-16 min-h-[44px] transition-colors ${
                active ? "text-[#087E8B]" : "text-[#81909D] hover:text-[#173B4D]"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span
                className={`text-[10px] tracking-tight mt-1 whitespace-nowrap ${
                  active ? "font-bold" : "font-medium"
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
