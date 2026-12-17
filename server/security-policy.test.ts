import assert from "node:assert/strict";
import test from "node:test";

import type {
  Appointment,
  MedicalRecord,
  Order,
  Prescription,
  User,
} from "../src/shared/types.ts";
import {
  canAccessConsultation,
  canCompleteConsultation,
  canReadFamilyMemberRecords,
  canRespondToAppointment,
  hasDoctorScheduleConflict,
  isDoctorScheduleSlotValid,
  canUpdateOrderStatus,
  canUpdateAppointmentStatus,
  doctorHasPatientRelationship,
  getMedicalRecordsForPrincipal,
  hasRequiredRole,
  hasValidDigitalPrescription,
  isAppointmentStatus,
  prescriptionHasOutstandingOrder,
} from "./security-policy.ts";

const patient: Pick<User, "id" | "role"> = {
  id: "patient-1",
  role: "patient",
};
const otherPatient: Pick<User, "id" | "role"> = {
  id: "patient-2",
  role: "patient",
};
const doctorUser: Pick<User, "id" | "role"> = {
  id: "doctor-user-1",
  role: "doctor",
};

const appointment: Appointment = {
  id: "appointment-1",
  patientId: patient.id,
  patientName: "Patient",
  doctorId: "doctor-1",
  doctorName: "Doctor",
  specialtyName: "General",
  channel: "chat",
  scheduledDate: "2026-12-17",
  scheduledTime: "10:00",
  complaint: "Consultation",
  fee: 100,
  status: "Terkonfirmasi",
  createdAt: "2026-12-17T00:00:00.000Z",
};

const consultation = {
  id: "consultation-1",
  appointmentId: appointment.id,
  patientId: patient.id,
  doctorId: "doctor-1",
  status: "active",
  startedAt: "2026-12-17T00:00:00.000Z",
} as const;

type TestDb = Parameters<typeof getMedicalRecordsForPrincipal>[0];

function makeDb(overrides: Partial<TestDb> = {}): TestDb {
  return {
    users: [patient, otherPatient, doctorUser],
    familyMembers: [],
    appointments: [appointment],
    consultations: [consultation],
    medicalRecords: [],
    ...overrides,
  };
}

function makeRecord(
  overrides: Partial<MedicalRecord> & Pick<MedicalRecord, "id" | "patientId">,
): MedicalRecord {
  return {
    doctorId: "doctor-1",
    doctorName: "Doctor",
    specialtyName: "General",
    recordType: "Diagnosis",
    title: "Record",
    diagnosis: "Diagnosis",
    symptoms: [],
    doctorNotes: "Notes",
    recordedAt: "2026-12-17T00:00:00.000Z",
    ...overrides,
  };
}

test("doctor with a valid assigned consultation can issue a prescription", () => {
  assert.equal(doctorHasPatientRelationship(makeDb(), "doctor-1", patient.id), true);
});

test("doctor cannot issue a prescription for a patient without a care relationship", () => {
  assert.equal(doctorHasPatientRelationship(makeDb(), "doctor-1", otherPatient.id), false);
  assert.equal(
    doctorHasPatientRelationship(makeDb(), "doctor-1", patient.id, "unrelated-consultation"),
    false,
  );
});

test("doctor cannot create a referral for an unrelated patient", () => {
  assert.equal(doctorHasPatientRelationship(makeDb(), "doctor-1", otherPatient.id), false);
});

test("doctor cannot create a lab request for an unrelated patient", () => {
  assert.equal(doctorHasPatientRelationship(makeDb(), "doctor-1", otherPatient.id), false);
});

test("patient cannot set an appointment or consultation to completed", () => {
  assert.equal(
    canUpdateAppointmentStatus({
      role: "patient",
      userId: patient.id,
      appointment,
      consultationStatus: "active",
      nextStatus: "Selesai",
    }),
    false,
  );
  assert.equal(
    canCompleteConsultation({
      role: "patient",
      consultation,
      appointment,
    }),
    false,
  );
});

test("admin cannot complete consultations or access consultation rooms", () => {
  assert.equal(
    canCompleteConsultation({
      role: "admin",
      consultation,
      appointment,
    }),
    false,
  );
  assert.equal(
    canAccessConsultation(makeDb(), { id: "admin-1", role: "admin" }, consultation),
    false,
  );
  assert.equal(
    canAccessConsultation(
      makeDb(),
      { id: "doctor-user-1", role: "doctor" },
      consultation,
      "doctor-2",
    ),
    false,
  );
  assert.equal(
    canAccessConsultation(
      makeDb(),
      { id: "doctor-user-1", role: "doctor" },
      consultation,
      "doctor-1",
    ),
    true,
  );
  assert.equal(
    canAccessConsultation(
      makeDb(),
      { id: patient.id, role: "patient" },
      consultation,
    ),
    true,
  );
});

test("clinical role guards reject admin and patient for doctor-only actions", () => {
  assert.equal(hasRequiredRole("admin", ["doctor"]), false);
  assert.equal(hasRequiredRole("patient", ["doctor"]), false);
  assert.equal(hasRequiredRole("doctor", ["doctor"]), true);
});

test("only pharmacists can process pharmacy order status", () => {
  assert.equal(hasRequiredRole("pharmacist", ["pharmacist"]), true);
  assert.equal(hasRequiredRole("admin", ["pharmacist"]), false);
});

test("admin retains operational appointment updates but cannot mark a consultation complete", () => {
  assert.equal(
    canUpdateAppointmentStatus({
      role: "admin",
      userId: "admin-1",
      appointment,
      nextStatus: "Dibatalkan",
    }),
    true,
  );
  assert.equal(
    canUpdateAppointmentStatus({
      role: "admin",
      userId: "admin-1",
      appointment,
      nextStatus: "Berlangsung",
    }),
    false,
  );
  assert.equal(
    canUpdateAppointmentStatus({
      role: "admin",
      userId: "admin-1",
      appointment,
      nextStatus: "Selesai",
    }),
    false,
  );
});

test("pending and inactive consultations cannot enter chat or RTC", () => {
  const pendingAppointment = {
    ...appointment,
    status: "Menunggu Konfirmasi" as const,
  };
  const pendingConsultation = {
    ...consultation,
    status: "pending" as const,
  };
  const pendingDb = makeDb({
    appointments: [pendingAppointment],
    consultations: [pendingConsultation],
  });

  assert.equal(
    canAccessConsultation(
      pendingDb,
      { id: patient.id, role: "patient" },
      pendingConsultation,
    ),
    false,
  );
  assert.equal(
    canAccessConsultation(
      pendingDb,
      { id: doctorUser.id, role: "doctor" },
      pendingConsultation,
      "doctor-1",
    ),
    false,
  );

  const cancelledDb = makeDb({
    appointments: [{ ...appointment, status: "Ditolak" }],
    consultations: [{ ...consultation, status: "cancelled" }],
  });
  assert.equal(
    canAccessConsultation(
      cancelledDb,
      { id: patient.id, role: "patient" },
      { ...consultation, status: "cancelled" },
    ),
    false,
  );
});

test("doctor can accept or reject only an assigned pending booking", () => {
  const pendingAppointment = {
    ...appointment,
    status: "Menunggu Konfirmasi" as const,
  };
  const pendingConsultation = {
    ...consultation,
    status: "pending" as const,
  };

  assert.equal(
    canRespondToAppointment({
      role: "doctor",
      doctorProfileId: "doctor-1",
      appointment: pendingAppointment,
      consultation: pendingConsultation,
    }),
    true,
  );
  assert.equal(
    canRespondToAppointment({
      role: "doctor",
      doctorProfileId: "doctor-2",
      appointment: pendingAppointment,
      consultation: pendingConsultation,
    }),
    false,
  );
  assert.equal(
    canRespondToAppointment({
      role: "admin",
      doctorProfileId: "doctor-1",
      appointment: pendingAppointment,
      consultation: pendingConsultation,
    }),
    false,
  );
});

test("doctor schedule slot and exact appointment conflicts are validated", () => {
  const schedules = [
    { day: "Senin - Jumat", times: ["10:00", "14:00"] },
  ];
  assert.equal(
    isDoctorScheduleSlotValid(schedules, "2026-12-17", "10:00"),
    true,
  );
  assert.equal(
    isDoctorScheduleSlotValid(schedules, "2026-12-17", "11:00"),
    false,
  );
  assert.equal(
    hasDoctorScheduleConflict(
      [appointment],
      "doctor-1",
      "2026-12-17",
      "10:00",
    ),
    true,
  );
  assert.equal(
    hasDoctorScheduleConflict(
      [{ ...appointment, status: "Dibatalkan" }],
      "doctor-1",
      "2026-12-17",
      "10:00",
    ),
    false,
  );
  assert.equal(
    hasDoctorScheduleConflict(
      [appointment],
      "doctor-1",
      "2026-12-17",
      "10:00",
      appointment.id,
    ),
    false,
  );
});

test("patient cannot update another patient's appointment", () => {
  assert.equal(
    canUpdateAppointmentStatus({
      role: "patient",
      userId: otherPatient.id,
      appointment,
      nextStatus: "Dibatalkan",
    }),
    false,
  );
});

test("doctor cannot update an appointment assigned to another doctor", () => {
  assert.equal(
    canUpdateAppointmentStatus({
      role: "doctor",
      userId: doctorUser.id,
      doctorProfileId: "doctor-2",
      appointment,
      consultationStatus: "active",
      nextStatus: "Berlangsung",
    }),
    false,
  );
  assert.equal(
    canCompleteConsultation({
      role: "doctor",
      doctorProfileId: "doctor-2",
      consultation,
      appointment,
    }),
    false,
  );
});

test("patient sees only their own and consented family medical records", () => {
  const ownRecord = makeRecord({ id: "record-own", patientId: patient.id });
  const otherRecord = makeRecord({ id: "record-other", patientId: otherPatient.id });
  const familyRecord = makeRecord({
    id: "record-family",
    patientId: patient.id,
    familyMemberId: "family-1",
  });
  const db = makeDb({
    familyMembers: [
      {
        id: "family-1",
        userId: patient.id,
        consentGranted: true,
      },
      {
        id: "family-2",
        userId: patient.id,
        consentGranted: false,
      },
    ],
    medicalRecords: [
      ownRecord,
      otherRecord,
      familyRecord,
      makeRecord({
        id: "record-family-no-consent",
        patientId: patient.id,
        familyMemberId: "family-2",
      }),
    ],
  });

  assert.deepEqual(
    getMedicalRecordsForPrincipal(db, { id: patient.id, role: "patient" }).map((record) => record.id),
    ["record-own", "record-family"],
  );
});

test("pharmacist and admin do not receive clinical medical records", () => {
  const db = makeDb({
    medicalRecords: [makeRecord({ id: "record-1", patientId: patient.id })],
  });

  assert.deepEqual(
    getMedicalRecordsForPrincipal(db, { id: "pharmacist-1", role: "pharmacist" }),
    [],
  );
  assert.deepEqual(getMedicalRecordsForPrincipal(db, { id: "admin-1", role: "admin" }), []);
});

test("family medical records require owner identity and explicit consent", () => {
  const member = { userId: patient.id, consentGranted: true };

  assert.equal(canReadFamilyMemberRecords(member, { id: patient.id, role: "patient" }), true);
  assert.equal(
    canReadFamilyMemberRecords(member, { id: otherPatient.id, role: "patient" }),
    false,
  );
  assert.equal(canReadFamilyMemberRecords(member, { id: "admin-1", role: "admin" }), false);
  assert.equal(
    canReadFamilyMemberRecords(
      { userId: patient.id, consentGranted: false },
      { id: patient.id, role: "patient" },
    ),
    false,
  );
});

test("admin role access remains allowed for admin-only operations", () => {
  assert.equal(hasRequiredRole("admin", ["admin"]), true);
  assert.equal(hasRequiredRole("patient", ["admin"]), false);
});

test("doctor records are limited to the exact assigned consultation and subject", () => {
  const ownRecord = makeRecord({
    id: "record-own",
    patientId: patient.id,
    doctorId: "doctor-1",
    consultationId: consultation.id,
  });
  const otherDoctorRecord = makeRecord({
    id: "record-other-doctor",
    patientId: patient.id,
    doctorId: "doctor-2",
    consultationId: consultation.id,
  });
  const unrelatedRecord = makeRecord({
    id: "record-unrelated",
    patientId: patient.id,
    doctorId: "doctor-1",
    consultationId: "consultation-other",
  });
  const db = makeDb({ medicalRecords: [ownRecord, otherDoctorRecord, unrelatedRecord] });

  assert.deepEqual(
    getMedicalRecordsForPrincipal(db, { id: doctorUser.id, role: "doctor" }, "doctor-1").map(
      (record) => record.id,
    ),
    ["record-own"],
  );
});

test("doctor care access remains tied to the assigned family subject", () => {
  const familyAppointment = { ...appointment, familyMemberId: "family-1" };
  const familyConsultation = {
    ...consultation,
    appointmentId: familyAppointment.id,
  };
  const familyRecord = makeRecord({
    id: "record-family",
    patientId: patient.id,
    familyMemberId: "family-1",
    consultationId: consultation.id,
  });
  const db = makeDb({
    appointments: [familyAppointment],
    consultations: [familyConsultation],
    familyMembers: [
      { id: "family-1", userId: patient.id, consentGranted: false },
    ],
    medicalRecords: [familyRecord],
  });

  assert.equal(doctorHasPatientRelationship(db, "doctor-1", patient.id), true);
  assert.deepEqual(
    getMedicalRecordsForPrincipal(db, { id: doctorUser.id, role: "doctor" }, "doctor-1"),
    [familyRecord],
  );
  assert.deepEqual(
    getMedicalRecordsForPrincipal(db, { id: patient.id, role: "patient" }),
    [],
  );
});

test("invalid appointment statuses are rejected and a patient may cancel a pending appointment", () => {
  assert.equal(isAppointmentStatus("Selesai"), true);
  assert.equal(isAppointmentStatus("not-a-status"), false);
  assert.equal(
    canUpdateAppointmentStatus({
      role: "patient",
      userId: patient.id,
      appointment: { ...appointment, status: "Menunggu Konfirmasi" },
      nextStatus: "Dibatalkan",
    }),
    true,
  );
});

test("only the assigned doctor can start a confirmed active appointment", () => {
  assert.equal(
    canUpdateAppointmentStatus({
      role: "doctor",
      userId: doctorUser.id,
      doctorProfileId: "doctor-1",
      appointment,
      consultationStatus: "active",
      nextStatus: "Berlangsung",
    }),
    true,
  );
  assert.equal(
    canUpdateAppointmentStatus({
      role: "doctor",
      userId: doctorUser.id,
      doctorProfileId: "doctor-1",
      appointment: { ...appointment, status: "Dibatalkan" },
      consultationStatus: "active",
      nextStatus: "Berlangsung",
    }),
    false,
  );
});

test("only a valid active consultation can be completed", () => {
  assert.equal(
    canCompleteConsultation({
      role: "doctor",
      doctorProfileId: "doctor-1",
      consultation,
      appointment,
    }),
    true,
  );
  assert.equal(
    canCompleteConsultation({
      role: "doctor",
      doctorProfileId: "doctor-1",
      consultation: { ...consultation, status: "completed" },
      appointment,
    }),
    false,
  );
});

test("digital prescription must be active, unexpired, and cover each required medicine", () => {
  const prescription: Prescription = {
    id: "rx-1",
    patientId: patient.id,
    doctorId: "doctor-1",
    doctorName: "Doctor",
    status: "Aktif",
    validUntil: "2026-12-31",
    diagnosis: "Diagnosis",
    items: [
      {
        medicineId: "medicine-1",
        medicineName: "Medicine One",
        dosage: "1 tablet",
        frequency: "1x sehari",
        duration: "3 hari",
      },
    ],
    issuedAt: "2026-12-17T00:00:00.000Z",
  };
  const orderItems: Order["items"] = [
    {
      medicineId: "medicine-1",
      medicineName: "Medicine One",
      quantity: 1,
      price: 100,
      isPrescriptionRequired: true,
    },
  ];

  assert.equal(hasValidDigitalPrescription(prescription, patient.id, orderItems, "2026-12-17"), true);
  assert.equal(hasValidDigitalPrescription(prescription, otherPatient.id, orderItems, "2026-12-17"), false);
  assert.equal(hasValidDigitalPrescription(prescription, patient.id, orderItems, "2027-01-01"), false);
  assert.equal(hasValidDigitalPrescription(undefined, patient.id, orderItems, "2026-12-17"), false);
  assert.equal(
    hasValidDigitalPrescription(
      { ...prescription, validUntil: "2026-02-31" },
      patient.id,
      orderItems,
      "2026-02-01",
    ),
    false,
  );
  assert.equal(
    hasValidDigitalPrescription(prescription, patient.id, [{ ...orderItems[0], medicineId: "medicine-2" }], "2026-12-17"),
    false,
  );
});

test("a digital prescription cannot be reserved by multiple non-rejected orders", () => {
  const orders: Array<Pick<Order, "id" | "prescriptionId" | "status">> = [
    { id: "order-1", prescriptionId: "rx-1", status: "Menunggu Verifikasi Apoteker" },
    { id: "order-2", prescriptionId: "rx-2", status: "Ditolak" },
  ];

  assert.equal(prescriptionHasOutstandingOrder(orders, "rx-1"), true);
  assert.equal(prescriptionHasOutstandingOrder(orders, "rx-1", "order-1"), false);
  assert.equal(prescriptionHasOutstandingOrder(orders, "rx-2"), false);
});

test("pharmacy order status follows verification and delivery order", () => {
  assert.equal(canUpdateOrderStatus("Menunggu Verifikasi Apoteker", "Diproses Apotek"), true);
  assert.equal(canUpdateOrderStatus("Menunggu Verifikasi Apoteker", "Dalam Pengiriman"), false);
  assert.equal(canUpdateOrderStatus("Diproses Apotek", "Ditolak"), false);
  assert.equal(canUpdateOrderStatus("Diproses Apotek", "Selesai"), false);
  assert.equal(canUpdateOrderStatus("Dalam Pengiriman", "Selesai"), true);
});
