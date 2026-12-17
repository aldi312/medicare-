import type {
  Appointment,
  AppointmentStatus,
  Consultation,
  FamilyMember,
  MedicalRecord,
  Order,
  Prescription,
  User,
  UserRole,
  DoctorScheduleSlot,
} from "../src/shared/types.ts";

type CareData = {
  appointments: readonly Pick<
    Appointment,
    | "id"
    | "patientId"
    | "doctorId"
    | "status"
    | "familyMemberId"
    | "scheduledDate"
    | "scheduledTime"
  >[];
  consultations: readonly Pick<
    Consultation,
    "id" | "appointmentId" | "patientId" | "doctorId" | "status"
  >[];
  familyMembers: readonly Pick<FamilyMember, "id" | "userId" | "consentGranted">[];
  users: readonly Pick<User, "id" | "role">[];
};

type MedicalRecordsData = CareData & { medicalRecords: readonly MedicalRecord[] };

export function hasRequiredRole(role: UserRole, allowed: readonly UserRole[]): boolean {
  return allowed.includes(role);
}

export function canReadFamilyMemberRecords(
  member: { userId: string; consentGranted?: boolean } | undefined,
  principal: { id: string; role: UserRole },
): boolean {
  return Boolean(
    member &&
      principal.role === "patient" &&
      member.userId === principal.id &&
      member.consentGranted === true,
  );
}

export function canAccessConsultation(
  db: CareData,
  principal: { id: string; role: UserRole },
  consultation: Pick<
    Consultation,
    "id" | "appointmentId" | "patientId" | "doctorId" | "status"
  >,
  doctorProfileId?: string,
): boolean {
  if (consultationStatus(db, consultation.id) !== "active") return false;

  const appointment = db.appointments.find(
    (candidate) => candidate.id === consultation.appointmentId,
  );
  if (
    !appointment ||
    appointment.patientId !== consultation.patientId ||
    appointment.doctorId !== consultation.doctorId ||
    !["Terkonfirmasi", "Berlangsung"].includes(appointment.status)
  ) {
    return false;
  }

  if (principal.role === "patient") {
    return consultation.patientId === principal.id;
  }
  if (principal.role !== "doctor" || !doctorProfileId) return false;

  const doctorConsultations = getValidDoctorConsultations(db, doctorProfileId);
  return doctorConsultations.some(
    (validConsultation) =>
      validConsultation.id === consultation.id &&
      validConsultation.doctorId === consultation.doctorId &&
      validConsultation.patientId === consultation.patientId,
  );
}

function consultationStatus(
  db: CareData,
  consultationId: string,
): Consultation["status"] | undefined {
  return db.consultations.find(
    (consultation) => consultation.id === consultationId,
  )?.status;
}

export function isDoctorScheduleSlotValid(
  schedules: readonly DoctorScheduleSlot[],
  scheduledDate: string,
  scheduledTime: string,
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) return false;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(scheduledTime)) return false;
  if (schedules.length === 0) return true;

  const [year, month, dayOfMonth] = scheduledDate
    .split("-")
    .map((part) => Number(part));
  const date = new Date(Date.UTC(year, month - 1, dayOfMonth));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== dayOfMonth
  ) {
    return false;
  }

  const indonesianDays = [
    "Minggu",
    "Senin",
    "Selasa",
    "Rabu",
    "Kamis",
    "Jumat",
    "Sabtu",
  ];
  const day = indonesianDays[date.getUTCDay()];

  return schedules.some((slot) => {
    if (!slot.times.includes(scheduledTime)) return false;
    if (slot.day === day) return true;

    const range = slot.day.match(/^(.+?)\s+-\s+(.+)$/);
    if (!range) return false;
    const orderedDays = [
      "Senin",
      "Selasa",
      "Rabu",
      "Kamis",
      "Jumat",
      "Sabtu",
      "Minggu",
    ];
    const start = orderedDays.indexOf(range[1]);
    const end = orderedDays.indexOf(range[2]);
    const current = orderedDays.indexOf(day);
    return start >= 0 && end >= 0 && current >= start && current <= end;
  });
}

export function hasDoctorScheduleConflict(
  appointments: CareData["appointments"],
  doctorId: string,
  scheduledDate: string,
  scheduledTime: string,
  exceptAppointmentId?: string,
): boolean {
  const activeStatuses = new Set<AppointmentStatus>([
    "Menunggu Konfirmasi",
    "Menunggu Pembayaran",
    "Terkonfirmasi",
    "Berlangsung",
  ]);
  return appointments.some(
    (appointment) =>
      appointment.id !== exceptAppointmentId &&
      appointment.doctorId === doctorId &&
      appointment.scheduledDate === scheduledDate &&
      appointment.scheduledTime === scheduledTime &&
      activeStatuses.has(appointment.status),
  );
}

export function canRespondToAppointment(input: {
  role: UserRole;
  doctorProfileId?: string;
  appointment: Appointment;
  consultation?: Consultation;
}): boolean {
  if (input.role !== "doctor" || !input.doctorProfileId) return false;
  if (
    input.appointment.status !== "Menunggu Konfirmasi" ||
    input.appointment.doctorId !== input.doctorProfileId
  ) {
    return false;
  }
  return Boolean(
    input.consultation &&
      input.consultation.appointmentId === input.appointment.id &&
      input.consultation.patientId === input.appointment.patientId &&
      input.consultation.doctorId === input.appointment.doctorId &&
      input.consultation.status === "pending",
  );
}

export function getValidDoctorConsultations(
  db: CareData,
  doctorId: string,
): CareData["consultations"][number][] {
  return db.consultations.filter((consultation) => {
    if (
      consultation.doctorId !== doctorId ||
      (consultation.status !== "active" && consultation.status !== "completed")
    ) {
      return false;
    }

    const appointment = db.appointments.find(
      (candidate) => candidate.id === consultation.appointmentId,
    );
    const patient = db.users.find((candidate) => candidate.id === consultation.patientId);
    if (
      !appointment ||
      appointment.doctorId !== doctorId ||
      appointment.patientId !== consultation.patientId ||
      !["Terkonfirmasi", "Berlangsung", "Selesai"].includes(appointment.status) ||
      patient?.role !== "patient"
    ) {
      return false;
    }

    if (
      appointment.familyMemberId &&
      !db.familyMembers.some(
        (member) =>
          member.id === appointment.familyMemberId &&
          member.userId === appointment.patientId,
      )
    ) {
      return false;
    }

    return true;
  });
}

export function doctorHasPatientRelationship(
  db: CareData,
  doctorId: string,
  patientId: string,
  consultationId?: string,
): boolean {
  return getValidDoctorConsultations(db, doctorId).some(
    (consultation) =>
      consultation.patientId === patientId &&
      (!consultationId || consultation.id === consultationId),
  );
}

export function getMedicalRecordsForPrincipal(
  db: MedicalRecordsData,
  principal: { id: string; role: UserRole },
  doctorProfileId?: string,
): MedicalRecord[] {
  if (principal.role === "patient") {
    const consentedFamilyIds = new Set(
      db.familyMembers
        .filter((member) => member.userId === principal.id && member.consentGranted === true)
        .map((member) => member.id),
    );
    return db.medicalRecords.filter(
      (record) =>
        record.patientId === principal.id &&
        (!record.familyMemberId || consentedFamilyIds.has(record.familyMemberId)),
    );
  }

  if (principal.role !== "doctor" || !doctorProfileId) return [];

  const validConsultations = getValidDoctorConsultations(db, doctorProfileId);
  return db.medicalRecords.filter((record) => {
    if (record.doctorId !== doctorProfileId) return false;

    return validConsultations.some((consultation) => {
      if (consultation.patientId !== record.patientId) return false;

      const appointment = db.appointments.find(
        (candidate) => candidate.id === consultation.appointmentId,
      );
      if (!appointment || appointment.familyMemberId !== record.familyMemberId) {
        return false;
      }

      if (record.familyMemberId) {
        if (appointment.familyMemberId !== record.familyMemberId) return false;
      }

      return record.consultationId
        ? record.consultationId === consultation.id
        : !record.familyMemberId;
    });
  });
}

const APPOINTMENT_STATUSES: readonly AppointmentStatus[] = [
  "Menunggu Konfirmasi",
  "Menunggu Pembayaran",
  "Terkonfirmasi",
  "Berlangsung",
  "Selesai",
  "Dibatalkan",
  "Ditolak",
];
const APPOINTMENT_STATUS_SET = new Set<string>(APPOINTMENT_STATUSES);

export function isAppointmentStatus(value: unknown): value is AppointmentStatus {
  return typeof value === "string" && APPOINTMENT_STATUS_SET.has(value);
}

export function canUpdateAppointmentStatus(input: {
  role: UserRole;
  userId: string;
  doctorProfileId?: string;
  appointment: Appointment;
  consultationStatus?: Consultation["status"];
  nextStatus: AppointmentStatus;
}): boolean {
  const { role, userId, doctorProfileId, appointment, consultationStatus, nextStatus } = input;

  if (nextStatus === "Selesai") return false;
  if (role === "admin") {
    return ["Menunggu Konfirmasi", "Menunggu Pembayaran", "Dibatalkan", "Ditolak"].includes(
      nextStatus,
    );
  }

  if (role === "patient") {
    return (
      appointment.patientId === userId &&
      nextStatus === "Dibatalkan" &&
      ["Menunggu Konfirmasi", "Menunggu Pembayaran", "Terkonfirmasi"].includes(
        appointment.status,
      )
    );
  }

  return (
    role === "doctor" &&
    Boolean(doctorProfileId) &&
    appointment.doctorId === doctorProfileId &&
    appointment.status === "Terkonfirmasi" &&
    consultationStatus === "active" &&
    nextStatus === "Berlangsung"
  );
}

export function canCompleteConsultation(input: {
  role: UserRole;
  doctorProfileId?: string;
  consultation: Consultation;
  appointment?: Appointment;
  familyMemberExists?: boolean;
}): boolean {
  const { role, doctorProfileId, consultation, appointment, familyMemberExists } = input;
  if (
    consultation.status !== "active" ||
    !appointment ||
    appointment.id !== consultation.appointmentId ||
    appointment.doctorId !== consultation.doctorId ||
    appointment.patientId !== consultation.patientId ||
    !["Terkonfirmasi", "Berlangsung"].includes(appointment.status) ||
    (appointment.familyMemberId && familyMemberExists !== true)
  ) {
    return false;
  }

  return role === "doctor" && doctorProfileId === consultation.doctorId;
}

export function hasValidDigitalPrescription(
  prescription: Prescription | undefined,
  patientId: string,
  orderItems: Order["items"],
  today = new Date().toISOString().slice(0, 10),
): prescription is Prescription {
  const validUntil = prescription
    ? Date.parse(`${prescription.validUntil}T23:59:59.999Z`)
    : Number.NaN;
  const todayStart = Date.parse(`${today}T00:00:00.000Z`);
  const normalizedValidUntil = Number.isFinite(validUntil)
    ? new Date(validUntil).toISOString().slice(0, 10)
    : "";
  if (
    !prescription ||
    prescription.patientId !== patientId ||
    prescription.status !== "Aktif" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(prescription.validUntil) ||
    normalizedValidUntil !== prescription.validUntil ||
    !Number.isFinite(validUntil) ||
    !Number.isFinite(todayStart) ||
    validUntil < todayStart
  ) {
    return false;
  }

  const requiredItems = orderItems.filter((item) => item.isPrescriptionRequired);
  if (requiredItems.length === 0) return true;

  return requiredItems.every((orderItem) =>
    prescription.items.some((prescriptionItem) =>
      prescriptionItem.medicineId
        ? prescriptionItem.medicineId === orderItem.medicineId
        : prescriptionItem.medicineName.trim().toLocaleLowerCase() ===
          orderItem.medicineName.trim().toLocaleLowerCase(),
    ),
  );
}

export function prescriptionHasOutstandingOrder(
  orders: readonly Pick<Order, "id" | "prescriptionId" | "status">[],
  prescriptionId: string,
  exceptOrderId?: string,
): boolean {
  return orders.some(
    (order) =>
      order.id !== exceptOrderId &&
      order.prescriptionId === prescriptionId &&
      order.status !== "Ditolak",
  );
}

export function canUpdateOrderStatus(
  currentStatus: Order["status"],
  nextStatus: Order["status"],
): boolean {
  if (currentStatus === "Menunggu Verifikasi Apoteker") {
    return nextStatus === "Diproses Apotek" || nextStatus === "Ditolak";
  }
  if (currentStatus === "Diproses Apotek") {
    return nextStatus === "Dalam Pengiriman";
  }
  if (currentStatus === "Dalam Pengiriman") {
    return nextStatus === "Selesai";
  }
  return false;
}
