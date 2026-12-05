// ==============================================================================
// Appointly Client — Appointment Types (Sprint 2: F-009, F-010, F-013, F-014)
// ==============================================================================
// Reference: specs/sprints/sprint-2-contracts.md — camelCase DTOs of
//   GET /doctors/:doctorId/availability, POST /appointments, GET /appointments,
//   PATCH /appointments/:id/reschedule, PATCH /appointments/:id/cancel.
// ==============================================================================

export type AppointmentStatus = 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface Appointment {
  appointmentId: string;
  patientId: string;
  doctorId: string;
  serviceId: string;
  startDatetime: string;
  endDatetime: string;
  serviceNameSnapshot: string;
  durationMinutesSnapshot: number;
  status: AppointmentStatus;
  doctor: { doctorId: string; fullName: string; specialization: string };
}

export interface AppointmentPage {
  items: Appointment[];
  page: number;
  limit: number;
  total: number;
}

export type AppointmentScope = 'upcoming' | 'past';

export interface AvailabilitySlot {
  startDatetime: string;
  endDatetime: string;
  /** Clinic-local HH:MM. */
  localTime: string;
}

export interface Availability {
  doctorId: string;
  serviceId: string;
  date: string;
  timezone: string;
  durationMinutes: number;
  intervalMinutes: number;
  bookable: boolean;
  slots: AvailabilitySlot[];
}
