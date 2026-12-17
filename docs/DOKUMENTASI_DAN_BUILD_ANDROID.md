# Dokumentasi Teknis, QA, & Panduan Build APK Android — MediCare+

Dokumen ini merangkum arsitektur proyek **MediCare+**, konfigurasi backend, integrasi Gemini API, database, langkah pengujian, serta panduan lengkap pembuatan **APK Android** menggunakan Capacitor atau Trusted Web Activity (TWA).

> **Catatan Lingkungan Eksekusi:** Server build saat ini merupakan environment Linux Web/Node.js tanpa Android SDK (`adb`, `gradle`, Android Studio). Seluruh source code web & backend telah disiapkan agar kompatibel penuh dengan Android WebView (viewport `viewport-fit=cover`, `safe-area-inset`, `VITE_API_BASE_URL`, dan CORS allowlist `capacitor://localhost` / `http://localhost`), sedangkan kompilasi file `.apk` / `.aab` dilakukan di komputer lokal atau CI dengan Android SDK.

---

## 1. Struktur Folder Proyek

```text
medicare-plus/
├── .env.example                          # Template variabel environment (tanpa secret asli)
├── index.html                            # Entry HTML, theme-color Android, viewport-fit=cover
├── metadata.json                         # Metadata & kapabilitas aplikasi
├── package.json                          # Dependensi & script npm (dev, build, start, lint)
├── tsconfig.json                         # Konfigurasi TypeScript
├── vite.config.ts                        # Konfigurasi Vite + Tailwind CSS + asset copy
├── server.ts                             # Express REST API, Auth/OTP, RBAC, WebRTC signaling, CORS & Vite SSR/Static
├── server/
│   ├── gemini.ts                         # Klien server-side @google/genai (Interactions API & analisis terstruktur)
│   └── store.ts                          # Persistent JSON store (/data/medicare-db.json), scrypt hashing, AES-256-GCM EMR
├── data/
│   └── medicare-db.json                  # Database persisten runtime (otomatis dibuat dari seed awal)
├── docs/
│   ├── database-schema.sql               # Skema referensi DDL PostgreSQL lengkap
│   └── DOKUMENTASI_DAN_BUILD_ANDROID.md  # Panduan teknis, QA, & build APK Android
└── src/
    ├── main.tsx                          # Mount React root
    ├── App.tsx                           # Router peran & tampilan utama MediCare+
    ├── index.css                         # Tailwind CSS v4 + aturan print PDF + overflow guard
    ├── assets/images/                    # Aset gambar medis lokal
    ├── shared/
    │   └── types.ts                      # Kontrak tipe TypeScript Frontend-Backend
    ├── services/
    │   └── api.ts                        # HTTP client terautentikasi Bearer + dukungan VITE_API_BASE_URL
    ├── context/
    │   └── AppContext.tsx                # Global auth state, keranjang, routing, notifikasi toast, silent refresh
    └── components/
        ├── auth/
        │   └── AuthFlow.tsx              # Splash, Onboarding, Login, Registrasi, OTP, Lupa Password, Portal Staf
        ├── common/
        │   ├── UiPrimitives.tsx          # Komponen UI reusable, format Rupiah/tanggal, EmptyState, Toast
        │   └── VideoConsultationRoom.tsx # Ruang konsultasi video/audio WebRTC + chat + upload dokumen
        ├── layout/
        │   └── AppShell.tsx              # Sidebar desktop, top bar, pull-to-refresh & 5-tab bottom nav Android
        ├── patient/
        │   ├── HomeDashboard.tsx         # Dashboard utama pasien & grafik tren
        │   ├── AiAssistantModule.tsx     # Smart AI Health System (9 mode, suara, gambar, dokumen PDF/TXT)
        │   ├── ConsultationModule.tsx    # Direktori dokter, booking, chat room, video call, ulasan
        │   ├── PharmacyModule.tsx        # Katalog obat, cek interaksi obat, keranjang & upload/tebus resep
        │   ├── MedicalRecordsModule.tsx  # EMR terenkripsi, resep digital + PDF print, rujukan & lab
        │   ├── HealthTrackerModule.tsx   # Tracker metrik vital, BMI otomatis, grafik SVG, target kesehatan
        │   ├── FacilityBookingModule.tsx # Peta & direktori faskes, estimasi antrean & booking antrean digital
        │   ├── ArticlesModule.tsx        # Artikel edukasi medis & bookmark
        │   ├── ActivityAndNotificationsModule.tsx # Riwayat layanan & Notification Center
        │   └── ProfileModule.tsx         # Profil, Kesehatan Keluarga (consent & reminder), Keamanan, Sesi & Privasi
        └── portals/
            ├── DoctorDashboard.tsx       # Portal Dokter: status 4-kondisi, jadwal, approval, chat/video, EMR, resep, rujukan, lab
            ├── PharmacistDashboard.tsx   # Portal Apoteker: verifikasi resep, pembaruan status pesanan & tambah obat
            └── AdminDashboard.tsx        # Admin Analytics: KPI, grafik, manajemen user/RBAC, CRUD master data, ekspor CSV/PDF
```

---

## 2. Teknologi yang Digunakan

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React Icons, Motion (`motion/react`).
- **Backend:** Node.js, Express 4 (`tsx server.ts`), HTTP Security Headers, Rate Limiting, CORS Allowlist.
- **AI Engine:** Google Gemini via SDK resmi `@google/genai` (Interactions API — model `gemini-3.5-flash-lite`) secara ketat di server (`/server/gemini.ts`).
- **Keamanan & Kriptografi:** Password hashing `crypto.scryptSync` + salt acak + `timingSafeEqual`; token sesi HMAC-SHA256 dengan `sessionId` yang dapat dicabut; enkripsi catatan klinis EMR menggunakan **AES-256-GCM** (`DATA_ENCRYPTION_KEY`).
- **Real-time Communication:** WebRTC (`RTCPeerConnection` + ICE/SDP signaling via REST polling `/api/rtc/:consultationId/*`), Web Speech API / MediaRecorder untuk Voice AI.
- **Mobile Readiness:** Responsive Mobile-First (`320px`–desktop), `viewport-fit=cover`, `safe-area-inset-bottom`, pull-to-refresh touch gesture, dan `VITE_API_BASE_URL` untuk Android Capacitor APK.

---

## 3. Cara Konfigurasi Backend

1. Salin `.env.example` menjadi `.env`:
   ```bash
   cp .env.example .env
   ```
2. Atur variabel environment berikut pada `.env` (jangan pernah menyertakan rahasia asli ke repositori Git):
   - `PORT=3000` (default `3000`).
   - `APP_URL=https://domain-anda.com` — URL publik server.
   - `SESSION_SECRET` — string acak minimal 32 karakter agar token login tetap valid saat server restart.
   - `DATA_ENCRYPTION_KEY` — kunci 32 karakter/hex untuk mengenkripsi catatan klinis EMR dengan AES-256-GCM secara konsisten.
   - `ADMIN_PASSCODE` — passcode login portal Staf (Dokter/Apoteker/Admin). Jika dikosongkan, sistem menyediakan alur *first-run claim* sekali pakai pada Portal Staf.
   - `ALLOWED_ORIGINS` — daftar domain asal yang diizinkan memanggil `/api/*` (dipisahkan koma), misalnya `https://app.medicare-anda.id`. Origin `capacitor://localhost`, `http://localhost`, dan `https://localhost` otomatis diizinkan untuk APK Android.
   - `GOOGLE_CLIENT_ID` — *(Opsional)* diisi saat menghubungkan Google OAuth 2.0 Sign-In.
   - `TURN_URL` — *(Opsional)* server TURN relay WebRTC (mis. `turn:turn.domain.com:3478`) untuk panggilan video lintas jaringan seluler/NAT ketat.

---

## 4. Cara Konfigurasi Gemini API

Integrasi **Smart AI Health System** berada seluruhnya di backend (`/server/gemini.ts`) sehingga API key **tidak pernah terekspos di frontend atau bundle APK Android**:

1. Buat atau ambil API Key dari Google AI Studio.
2. Masukkan pada file `.env` atau panel Secrets environment:
   ```env
   GEMINI_API_KEY="MASUKKAN_API_KEY_GEMINI_ANDA"
   ```
3. Backend akan membaca `process.env.GEMINI_API_KEY` dan memanggil `ai.interactions.create({ model: "gemini-3.5-flash-lite", ... })` untuk 9 mode Smart AI (Symptom Checker, Risk Assessment, Medical Education, Health Recommendation, Medication Info, Report Summarizer, Medical Document Reader PDF/TXT/Gambar, Voice Assistant, dan Chat Bebas).
4. Jika `GEMINI_API_KEY` belum terpasang, endpoint `/api/ai/chat` akan mengembalikan status `503` secara jujur beserta pesan konfigurasi.

---

## 5. Cara Konfigurasi Database

Saat ini MediCare+ menggunakan **Persistent File-Backed Database** (`/server/store.ts` -> `/data/medicare-db.json`):
- Tidak memerlukan instalasi layanan database eksternal agar langsung berjalan dan teruji di lingkungan pengembangan maupun container.
- Saat server menyala pertama kali, `MediCareStore` otomatis membuat `data/medicare-db.json` berisi data seed lengkap (pengguna pasien/dokter/apoteker/admin, 11 spesialisasi, dokter ber-STR/SIP, jadwal, rekam medis terenkripsi, apotek, faskes, dan artikel).
- Catatan klinis (`doctorNotes`) disimpan dalam format terenkripsi `enc:v1:...` (AES-256-GCM).

### Migrasi ke PostgreSQL / Cloud SQL (Produksi Skala Besar)
Skema relasional lengkap telah disediakan pada `/docs/database-schema.sql`:
1. Buat database PostgreSQL baru: `createdb medicare_plus`.
2. Jalankan DDL skema:
   ```bash
   psql -d medicare_plus -f docs/database-schema.sql
   ```
3. Hubungkan lapisan penyimpanan `/server/store.ts` dengan pool koneksi `pg` / ORM Drizzle menggunakan `DATABASE_URL`.

---

## 6. Cara Menjalankan Aplikasi

1. Instal seluruh dependensi:
   ```bash
   npm install
   ```
2. Mode Pengembangan (Express API + Vite Middleware pada port `3000`):
   ```bash
   npm run dev
   ```
   Akses melalui `http://localhost:3000`.
3. Mode Produksi:
   ```bash
   npm run build
   npm start
   ```
   Perintah `npm run build` mengompilasi bundle frontend ke folder `dist/` sekaligus menyalin aset lokal `src/assets`, lalu `npm start` menjalankan Express untuk melayani `/api/*` dan SPA `dist/index.html`.

---

## 7. Cara Menjalankan Testing

1. **Validasi TypeScript & Lint:**
   ```bash
   npm run lint
   ```
2. **Validasi Build Produksi:**
   ```bash
   npm run build
   ```
3. **Audit Kerentanan Dependensi:**
   ```bash
   npm audit
   ```
4. **Pengujian API, RBAC, & Alur End-to-End:**
   Jalankan server (`npm run dev`), lalu verifikasi endpoint utama menggunakan script uji terautomasi atau `curl`:
   - `GET /api/health` -> `200 OK`
   - Registrasi -> verifikasi OTP -> Login -> `GET /api/bootstrap`
   - Uji pemblokiran RBAC (akun pasien ditolak `403` saat mengakses `/api/admin/*`, `/api/doctor/*`, atau mengubah pesanan apotek)
   - Uji isolasi dokter (dokter tidak boleh mengubah profil/status dokter lain -> `403`)
   - Uji `POST /api/ai/chat` dengan `GEMINI_API_KEY` aktif.

---

## 8. Cara Build APK Android

Karena MediCare+ merupakan aplikasi web responsif berbasis React + Vite yang terhubung ke backend Express (`/api/*`), ada **dua jalur resmi** untuk menghasilkan APK Android:

### Opsi A (Direkomendasikan): Menggunakan Capacitor (Native Android APK)
Karena APK Android tidak bisa menjalankan server Express Node.js di dalam ponsel, **backend Express harus di-host terlebih dahulu** (mis. di Cloud Run, Railway, Render, atau VPS HTTPS), lalu aplikasi frontend diarahkan ke URL backend tersebut.

1. **Siapkan URL Backend di `.env.production`:**
   ```env
   VITE_API_BASE_URL="https://api.medicare-anda.com"
   ```
   Pastikan pada backend server produksi, `ALLOWED_ORIGINS` mencakup `capacitor://localhost` dan `http://localhost` (sudah aktif secara default di `server.ts`).
2. **Build aset web produksi:**
   ```bash
   npm run build
   ```
3. **Instal Capacitor & tambahkan platform Android (dijalankan di komputer lokal Anda):**
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android
   npx cap init "MediCare+" "id.medicareplus.app" --web-dir dist
   npx cap add android
   npx cap sync android
   ```
4. **Tambahkan Izin Kamera, Mikrofon, & Internet pada `android/app/src/main/AndroidManifest.xml`:**
   ```xml
   <uses-permission android:name="android.permission.INTERNET" />
   <uses-permission android:name="android.permission.CAMERA" />
   <uses-permission android:name="android.permission.RECORD_AUDIO" />
   <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
   ```
   *(Diperlukan untuk Video Consultation WebRTC dan AI Voice Assistant.)*
5. **Bangun APK Debug atau Release melalui Gradle / Android Studio:**
   - **Via Android Studio:** jalankan `npx cap open android`, tunggu sinkronisasi Gradle, lalu pilih **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
   - **Via CLI (Gradle):**
     ```bash
     cd android
     ./gradlew assembleDebug
     # Output APK Debug: android/app/build/outputs/apk/debug/app-debug.apk
     ```
   - Untuk APK Release Play Store: buat keystore (`keytool -genkey ...`), konfigurasikan `signingConfigs` di `android/app/build.gradle`, lalu jalankan `./gradlew assembleRelease` atau `./gradlew bundleRelease` (`.aab`).

### Opsi B: Trusted Web Activity (TWA / Bubblewrap)
Jika aplikasi sudah di-deploy di domain HTTPS publik:
1. Tambahkan Web App Manifest (`manifest.webmanifest`) + ikon Android `192x192` & `512x512` pada `public/`.
2. Instal Bubblewrap CLI secara lokal:
   ```bash
   npm install -g @bubblewrap/cli
   bubblewrap init --manifest="https://domain-anda.com/manifest.webmanifest"
   bubblewrap build
   ```
3. Hasilnya berupa file `app-release-signed.apk` dan `app-release-bundle.aab` yang terhubung langsung ke domain HTTPS produksi.

---

## 9. Checklist Status Kesiapan Fitur

- **Selesai & Berfungsi Penuh (Produksi di Lingkup App):** Autentikasi Email/Password + `scrypt`, Verifikasi & Resend OTP (dengan brute-force lockout), Reset Password & Ubah Password + pencabutan sesi, Kontrol Sesi Perangkat, RBAC 4 Peran (`patient`, `doctor`, `pharmacist`, `admin`), Konsultasi Dokter Online (booking, persetujuan dokter, chat real-time polling, ulasan), Smart AI Health System (9 mode via Gemini API server-side), Portal Dokter (4 status praktik, jadwal, EMR terenkripsi AES-256-GCM, resep digital & PDF, surat rujukan, permintaan lab), Apotek Online & Portal Apoteker (validasi resep wajib obat keras, interaksi obat), Health Tracker & Grafik SVG, Booking Antrean Faskes, Profil Kesehatan Keluarga (consent-gated), serta Admin Analytics & Ekspor CSV/PDF.
- **Mode Simulasi Lokal:** Simulasi Pembayaran (QRIS / Virtual Account / e-Wallet tanpa payment gateway pihak ketiga), Pengiriman OTP in-app `devOtpNotice` (tanpa SMTP/SMS gateway), Pelacakan Kurir `MediExpress Instant`, Peta Faskes interaktif lokal, dan Mode Simulasi panggilan video bila kamera/peer lawan belum aktif.
- **Membutuhkan Konfigurasi Eksternal:** `GEMINI_API_KEY` (untuk AI), `GOOGLE_CLIENT_ID` (Google Sign-In), `TURN_URL` (WebRTC lintas jaringan/NAT seluler), SMTP/SMS Gateway (pengiriman OTP email/SMS nyata), Payment Gateway (Midtrans/Xendit), Google Health Connect / Apple Health SDK native, dan Android SDK/Gradle lokal untuk kompilasi `.apk`.
