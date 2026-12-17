import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, BootstrapPayload, setAuthToken } from "../services/api";
import type { Medicine } from "../shared/types";

export type AppRoute =
  | "beranda"
  | "konsultasi"
  | "aktivitas"
  | "rekam-medis"
  | "profil"
  | "ai-assistant"
  | "apotek"
  | "tracker"
  | "faskes"
  | "artikel"
  | "notifikasi"
  | "dokter-portal"
  | "apoteker-portal"
  | "admin-portal";

export interface CartItem {
  medicine: Medicine;
  quantity: number;
}

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info";
  text: string;
}

interface AppContextValue {
  isAuthenticated: boolean;
  isLoadingData: boolean;
  dataError: string | null;
  isOffline: boolean;
  data: BootstrapPayload | null;
  route: AppRoute;
  setRoute: (r: AppRoute) => void;
  consultationSpecialtyFilter: string;
  setConsultationSpecialtyFilter: (spec: string) => void;
  selectedDoctorId: string | null;
  setSelectedDoctorId: (id: string | null) => void;
  selectedArticleId: string | null;
  setSelectedArticleId: (id: string | null) => void;
  globalSearchQuery: string;
  setGlobalSearchQuery: (q: string) => void;
  pendingPharmacyPrescriptionId: string | null;
  setPendingPharmacyPrescriptionId: (id: string | null) => void;
  sendPrescriptionToPharmacy: (prescriptionId: string) => void;
  bookingFamilyMemberId: string | null;
  setBookingFamilyMemberId: (id: string | null) => void;
  cart: CartItem[];
  addToCart: (med: Medicine, qty?: number) => void;
  updateCartQty: (medicineId: string, qty: number) => void;
  clearCart: () => void;
  toasts: ToastMessage[];
  notify: (text: string, type?: ToastMessage["type"]) => void;
  completeAuth: (token: string) => Promise<void>;
  refreshData: (options?: { silent?: boolean } | React.MouseEvent<HTMLElement>) => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [route, setRoute] = useState<AppRoute>("beranda");
  const [consultationSpecialtyFilter, setConsultationSpecialtyFilter] = useState("Semua");
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | null>(null);
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [pendingPharmacyPrescriptionId, setPendingPharmacyPrescriptionId] = useState<string | null>(null);
  const [bookingFamilyMemberId, setBookingFamilyMemberId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      toastTimersRef.current.forEach((id) => window.clearTimeout(id));
      toastTimersRef.current = [];
    };
  }, []);

  const notify = useCallback((text: string, type: ToastMessage["type"] = "info") => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
      toastTimersRef.current = toastTimersRef.current.filter((t) => t !== timer);
    }, 4200);
    toastTimersRef.current.push(timer);
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const refreshData = useCallback(
    async (options?: { silent?: boolean } | React.MouseEvent<HTMLElement>) => {
      const silent =
        typeof options === "object" &&
        options !== null &&
        "silent" in options &&
        Boolean(options.silent);
      if (!silent) {
        setIsLoadingData(true);
        setDataError(null);
      }
      try {
        const payload = await api.bootstrap();
        setData(payload);
        if (silent) setDataError(null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Gagal memuat data.";
        if (!silent) {
          setDataError(msg);
          notify(msg, "error");
        }
      } finally {
        if (!silent) {
          setIsLoadingData(false);
        }
      }
    },
    [notify]
  );

  const completeAuth = useCallback(
    async (token: string) => {
      setAuthToken(token);
      setIsLoadingData(true);
      setDataError(null);
      try {
        const payload = await api.bootstrap();
        setData(payload);
        setIsAuthenticated(true);
        if (payload.user.role === "admin") {
          setRoute("admin-portal");
        } else if (payload.user.role === "doctor") {
          setRoute("dokter-portal");
        } else if (payload.user.role === "pharmacist") {
          setRoute("apoteker-portal");
        } else {
          setRoute("beranda");
        }
      } catch (err) {
        setAuthToken(null);
        setIsAuthenticated(false);
        const msg = err instanceof Error ? err.message : "Gagal memuat sesi.";
        setDataError(msg);
        throw err;
      } finally {
        setIsLoadingData(false);
      }
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Ignore network failure on logout
    }
    setAuthToken(null);
    setIsAuthenticated(false);
    setData(null);
    setDataError(null);
    setCart([]);
    setSelectedDoctorId(null);
    setSelectedArticleId(null);
    setPendingPharmacyPrescriptionId(null);
    setBookingFamilyMemberId(null);
    setRoute("beranda");
  }, []);

  const sendPrescriptionToPharmacy = useCallback(
    (prescriptionId: string) => {
      const rx = data?.prescriptions.find((p) => p.id === prescriptionId);
      if (rx && data?.medicines) {
        setCart((prev) => {
          const next = [...prev];
          for (const item of rx.items) {
            const med = item.medicineId
              ? data.medicines.find((m) => m.id === item.medicineId)
              : data.medicines.find((m) =>
                  m.name.toLowerCase().includes(item.medicineName.toLowerCase().split(" ")[0])
                );
            if (med && !next.some((c) => c.medicine.id === med.id)) {
              next.push({ medicine: med, quantity: 1 });
            }
          }
          return next;
        });
      }
      setPendingPharmacyPrescriptionId(prescriptionId);
      setRoute("apotek");
      notify("Resep digital ditautkan ke Apotek Online. Obat resep ditambahkan ke keranjang.", "success");
    },
    [data, notify]
  );

  const addToCart = useCallback(
    (medicine: Medicine, qty = 1) => {
      setCart((prev) => {
        const existing = prev.find((i) => i.medicine.id === medicine.id);
        if (existing) {
          return prev.map((i) =>
            i.medicine.id === medicine.id
              ? { ...i, quantity: Math.min(medicine.stock, i.quantity + qty) }
              : i
          );
        }
        return [...prev, { medicine, quantity: qty }];
      });
      notify(`${medicine.name} ditambahkan ke keranjang.`, "success");
    },
    [notify]
  );

  const updateCartQty = useCallback((medicineId: string, qty: number) => {
    setCart((prev) => {
      if (qty <= 0) return prev.filter((i) => i.medicine.id !== medicineId);
      return prev.map((i) =>
        i.medicine.id === medicineId ? { ...i, quantity: qty } : i
      );
    });
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  return (
    <AppContext.Provider
      value={{
        isAuthenticated,
        isLoadingData,
        dataError,
        isOffline,
        data,
        route,
        setRoute,
        consultationSpecialtyFilter,
        setConsultationSpecialtyFilter,
        selectedDoctorId,
        setSelectedDoctorId,
        selectedArticleId,
        setSelectedArticleId,
        globalSearchQuery,
        setGlobalSearchQuery,
        pendingPharmacyPrescriptionId,
        setPendingPharmacyPrescriptionId,
        sendPrescriptionToPharmacy,
        bookingFamilyMemberId,
        setBookingFamilyMemberId,
        cart,
        addToCart,
        updateCartQty,
        clearCart,
        toasts,
        notify,
        completeAuth,
        refreshData,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
