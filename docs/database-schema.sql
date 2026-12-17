-- MediCare+ Relational Database Schema (PostgreSQL Reference DDL)
-- Synced with MediCare+ Server Store & Shared Types (v2.0 Advanced Digital Healthcare Platform)
-- Supports: Patient App, Doctor Portal, Pharmacist Portal, Admin Dashboard, Family Consent, & EMR Encryption

CREATE TYPE user_role AS ENUM ('patient', 'doctor', 'pharmacist', 'admin');
CREATE TYPE doctor_status AS ENUM ('Available', 'Busy', 'Offline', 'On Consultation');
CREATE TYPE consultation_channel AS ENUM ('chat', 'video', 'audio');
CREATE TYPE appointment_status AS ENUM (
  'Menunggu Konfirmasi',
  'Menunggu Pembayaran',
  'Terkonfirmasi',
  'Berlangsung',
  'Selesai',
  'Dibatalkan',
  'Ditolak'
);
CREATE TYPE order_status AS ENUM (
  'Menunggu Verifikasi Apoteker',
  'Diproses Apotek',
  'Dalam Pengiriman',
  'Selesai',
  'Ditolak'
);
CREATE TYPE facility_type AS ENUM ('Rumah Sakit', 'Puskesmas', 'Klinik', 'Laboratorium', 'Dokter Praktik');
CREATE TYPE urgency_level AS ENUM ('Rutin', 'Prioritas', 'Segera');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(160) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  phone VARCHAR(30) NOT NULL,
  birth_date DATE NOT NULL,
  gender VARCHAR(20) NOT NULL,
  address TEXT NOT NULL,
  avatar_url TEXT,
  password_hash TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'patient',
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  privacy_consent_accepted BOOLEAN NOT NULL DEFAULT TRUE,
  blood_type VARCHAR(5),
  allergies JSONB NOT NULL DEFAULT '[]'::jsonb,
  notification_preferences JSONB NOT NULL DEFAULT '{"consultReminder":true,"medsReminder":true,"labUpdates":true}'::jsonb,
  privacy_settings JSONB NOT NULL DEFAULT '{"shareMedicalWithFamily":true,"allowAiHistory":true,"allowPushNotifications":false,"encryptedNotesEnabled":true}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_sessions (
  session_id VARCHAR(120) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_agent VARCHAR(160) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE family_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name VARCHAR(120) NOT NULL,
  relationship VARCHAR(30) NOT NULL,
  birth_date DATE NOT NULL,
  gender VARCHAR(20) NOT NULL,
  blood_type VARCHAR(5),
  consent_granted BOOLEAN NOT NULL DEFAULT FALSE,
  consent_updated_at TIMESTAMPTZ,
  notes TEXT,
  medication_reminders JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE specialties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) UNIQUE NOT NULL,
  slug VARCHAR(120) UNIQUE NOT NULL,
  description TEXT NOT NULL,
  icon_name VARCHAR(60) NOT NULL,
  doctor_count INT NOT NULL DEFAULT 0
);

CREATE TABLE doctors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  specialty_id UUID NOT NULL REFERENCES specialties(id),
  full_name VARCHAR(160) NOT NULL,
  title VARCHAR(80) NOT NULL,
  experience_years INT NOT NULL CHECK (experience_years >= 0),
  str_number VARCHAR(64) UNIQUE NOT NULL,
  sip_number VARCHAR(64) UNIQUE NOT NULL,
  hospital_name VARCHAR(180) NOT NULL,
  city VARCHAR(100) NOT NULL,
  fee NUMERIC(12, 2) NOT NULL CHECK (fee >= 0),
  rating NUMERIC(3, 2) NOT NULL DEFAULT 5.00,
  review_count INT NOT NULL DEFAULT 0,
  is_online BOOLEAN NOT NULL DEFAULT FALSE,
  status doctor_status NOT NULL DEFAULT 'Offline',
  bio TEXT NOT NULL,
  education TEXT NOT NULL,
  languages JSONB NOT NULL DEFAULT '["Indonesia"]'::jsonb,
  photo_url TEXT,
  schedules JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_member_id UUID REFERENCES family_members(id) ON DELETE SET NULL,
  doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  channel consultation_channel NOT NULL,
  scheduled_date DATE NOT NULL,
  scheduled_time VARCHAR(20) NOT NULL,
  complaint TEXT NOT NULL,
  attachment_name VARCHAR(160),
  fee NUMERIC(12, 2) NOT NULL,
  status appointment_status NOT NULL DEFAULT 'Terkonfirmasi',
  payment_id UUID,
  cancel_reason TEXT,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE consultations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID UNIQUE NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES users(id),
  doctor_id UUID NOT NULL REFERENCES doctors(id),
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  doctor_summary TEXT,
  diagnosis TEXT
);

CREATE TABLE chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultation_id UUID NOT NULL REFERENCES consultations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id),
  sender_role user_role NOT NULL,
  sender_name VARCHAR(160) NOT NULL,
  text TEXT NOT NULL,
  attachment_url TEXT,
  attachment_type VARCHAR(20),
  attachment_name VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE medical_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_member_id UUID REFERENCES family_members(id) ON DELETE SET NULL,
  doctor_id UUID NOT NULL REFERENCES doctors(id),
  consultation_id UUID REFERENCES consultations(id),
  record_type VARCHAR(40) NOT NULL,
  title VARCHAR(200) NOT NULL,
  diagnosis TEXT NOT NULL,
  symptoms JSONB NOT NULL DEFAULT '[]'::jsonb,
  doctor_notes TEXT NOT NULL,
  encrypted_fields BOOLEAN NOT NULL DEFAULT TRUE,
  vitals_snapshot JSONB,
  lab_results JSONB,
  allergies JSONB DEFAULT '[]'::jsonb,
  chronic_conditions JSONB DEFAULT '[]'::jsonb,
  procedures JSONB DEFAULT '[]'::jsonb,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE prescriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES doctors(id),
  consultation_id UUID REFERENCES consultations(id),
  diagnosis TEXT NOT NULL,
  items JSONB NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Aktif',
  valid_until DATE NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE referral_letters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES doctors(id),
  consultation_id UUID REFERENCES consultations(id),
  target_facility VARCHAR(160) NOT NULL,
  target_specialty VARCHAR(120) NOT NULL,
  reason TEXT NOT NULL,
  clinical_summary TEXT NOT NULL,
  urgency urgency_level NOT NULL DEFAULT 'Rutin',
  valid_until DATE NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE lab_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES doctors(id),
  consultation_id UUID REFERENCES consultations(id),
  facility_name VARCHAR(160) NOT NULL,
  tests JSONB NOT NULL DEFAULT '[]'::jsonb,
  fasting_required BOOLEAN NOT NULL DEFAULT FALSE,
  clinical_indication TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Diminta',
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE medicines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  generic_name VARCHAR(160) NOT NULL,
  category VARCHAR(80) NOT NULL,
  price NUMERIC(12, 2) NOT NULL,
  unit VARCHAR(40) NOT NULL,
  stock INT NOT NULL DEFAULT 0,
  is_prescription_required BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT NOT NULL,
  ingredients JSONB NOT NULL DEFAULT '[]'::jsonb,
  drug_interactions JSONB NOT NULL DEFAULT '[]'::jsonb,
  benefits JSONB NOT NULL DEFAULT '[]'::jsonb,
  side_effects JSONB NOT NULL DEFAULT '[]'::jsonb,
  dosage_guide TEXT NOT NULL,
  manufacturer VARCHAR(120) NOT NULL,
  licensed_pharmacy VARCHAR(180) NOT NULL
);

CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  reference_type VARCHAR(30) NOT NULL,
  reference_id VARCHAR(80) NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  method VARCHAR(60) NOT NULL,
  status VARCHAR(20) NOT NULL,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES users(id),
  items JSONB NOT NULL,
  total_amount NUMERIC(12, 2) NOT NULL,
  shipping_address TEXT NOT NULL,
  courier VARCHAR(80) NOT NULL,
  tracking_code VARCHAR(80) NOT NULL,
  prescription_id UUID REFERENCES prescriptions(id),
  prescription_file_name TEXT,
  prescription_verified_by VARCHAR(160),
  status order_status NOT NULL DEFAULT 'Menunggu Verifikasi Apoteker',
  payment_id UUID REFERENCES payments(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE health_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  systolic INT,
  diastolic INT,
  heart_rate INT,
  weight_kg NUMERIC(5, 2),
  height_cm NUMERIC(5, 2),
  bmi NUMERIC(4, 1),
  blood_sugar_mg_dl NUMERIC(6, 1),
  spo2_percent INT,
  temperature_c NUMERIC(4, 1),
  sleep_hours NUMERIC(4, 1),
  sleep_quality VARCHAR(20),
  exercise_minutes INT,
  water_ml INT,
  source VARCHAR(60) NOT NULL DEFAULT 'Manual',
  notes TEXT
);

CREATE TABLE health_goals (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  target_weight_kg NUMERIC(5, 2) NOT NULL DEFAULT 60,
  daily_water_ml INT NOT NULL DEFAULT 2000,
  daily_exercise_minutes INT NOT NULL DEFAULT 30,
  target_sleep_hours NUMERIC(4, 1) NOT NULL DEFAULT 7.5,
  reminder_checkup_time VARCHAR(10) NOT NULL DEFAULT '08:00',
  reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE facilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(180) NOT NULL,
  type facility_type NOT NULL,
  city VARCHAR(100) NOT NULL,
  address TEXT NOT NULL,
  phone VARCHAR(40) NOT NULL,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 4.80,
  distance_km NUMERIC(5, 2) NOT NULL DEFAULT 3.00,
  coordinates JSONB NOT NULL,
  operating_hours VARCHAR(100) NOT NULL,
  services JSONB NOT NULL DEFAULT '[]'::jsonb,
  current_queue_count INT NOT NULL DEFAULT 0,
  estimated_wait_minutes INT NOT NULL DEFAULT 15,
  image_url TEXT
);

CREATE TABLE facility_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  service_name VARCHAR(140) NOT NULL,
  booking_date DATE NOT NULL,
  time_slot VARCHAR(20) NOT NULL,
  queue_number VARCHAR(30) NOT NULL,
  queue_status VARCHAR(20) NOT NULL DEFAULT 'Menunggu',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category VARCHAR(40) NOT NULL,
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  action_tab VARCHAR(40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(220) NOT NULL,
  category VARCHAR(60) NOT NULL,
  author_name VARCHAR(160) NOT NULL,
  author_role VARCHAR(120) NOT NULL,
  read_minutes INT NOT NULL DEFAULT 4,
  summary TEXT NOT NULL,
  content JSONB NOT NULL,
  image_url TEXT,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  appointment_id UUID UNIQUE NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ai_chat_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL,
  text TEXT NOT NULL,
  image_preview TEXT,
  attachment_name VARCHAR(160),
  is_emergency BOOLEAN DEFAULT FALSE,
  recommended_specialty VARCHAR(120),
  analysis JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  user_name VARCHAR(160) NOT NULL,
  role user_role NOT NULL,
  action VARCHAR(160) NOT NULL,
  target VARCHAR(200) NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sessions_user ON user_sessions(user_id, last_active_at DESC);
CREATE INDEX idx_family_user ON family_members(user_id);
CREATE INDEX idx_appointments_patient ON appointments(patient_id, scheduled_date);
CREATE INDEX idx_appointments_doctor ON appointments(doctor_id, scheduled_date);
CREATE INDEX idx_medical_records_patient ON medical_records(patient_id, recorded_at DESC);
CREATE INDEX idx_prescriptions_patient ON prescriptions(patient_id, issued_at DESC);
CREATE INDEX idx_referrals_patient ON referral_letters(patient_id, issued_at DESC);
CREATE INDEX idx_lab_requests_patient ON lab_requests(patient_id, requested_at DESC);
CREATE INDEX idx_health_metrics_patient ON health_metrics(patient_id, recorded_at DESC);
CREATE INDEX idx_facility_bookings_patient ON facility_bookings(patient_id, booking_date);
CREATE INDEX idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX idx_ai_history_user ON ai_chat_history(user_id, created_at DESC);
CREATE INDEX idx_activity_logs_time ON activity_logs(timestamp DESC);
