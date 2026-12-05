// Appointly Server — Appointment request schemas (NFR-025: 100% backend validation)
import { z } from 'zod';
import { parseClinicCalendarDate } from '../../shared/utils/timezone';

const uuid = (label: string) => z.string({ required_error: `${label} is required` }).uuid(`${label} must be a UUID`);

/** Absolute instant with an explicit offset, e.g. 2026-12-14T09:00:00+07:00 or ...Z. */
const instant = z
  .string({ required_error: 'startDatetime is required' })
  .trim()
  .datetime({ offset: true, message: 'startDatetime must be an ISO 8601 timestamp with a UTC offset' })
  .transform((v) => new Date(v));

const reason = z.string().trim().min(1).max(500).optional();

export const createAppointmentSchema = z.object({
  serviceId: uuid('serviceId'),
  doctorId: uuid('doctorId'),
  startDatetime: instant,
  /** Administrator only: the registered patient the appointment is booked for (BR-012). */
  patientId: uuid('patientId').optional(),
});
export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;

export const rescheduleAppointmentSchema = z.object({ startDatetime: instant, overrideReason: reason });
export type RescheduleAppointmentInput = z.infer<typeof rescheduleAppointmentSchema>;

export const cancelAppointmentSchema = z.object({ overrideReason: reason });
export type CancelAppointmentInput = z.infer<typeof cancelAppointmentSchema>;

export const updateAppointmentStatusSchema = z.object({
  status: z.enum(['COMPLETED', 'NO_SHOW'], { errorMap: () => ({ message: 'status must be COMPLETED or NO_SHOW' }) }),
});
export type UpdateAppointmentStatusInput = z.infer<typeof updateAppointmentStatusSchema>;

const calendarDate = (label: string) =>
  z.string({ required_error: `${label} is required` }).trim().refine(
    (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && parseClinicCalendarDate(v) !== null,
    { message: `${label} must be a real calendar date (YYYY-MM-DD)` }
  );

export const availabilityQuerySchema = z.object({ serviceId: uuid('serviceId'), date: calendarDate('date') });
export type AvailabilityQueryInput = z.infer<typeof availabilityQuerySchema>;

export const listAppointmentsQuerySchema = z.object({
  status: z.enum(['CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']).optional(),
  doctorId: z.string().uuid().optional(),
  patientId: z.string().uuid().optional(),
  from: calendarDate('from').optional(),
  to: calendarDate('to').optional(),
  scope: z.enum(['upcoming', 'past']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListAppointmentsQueryInput = z.infer<typeof listAppointmentsQuerySchema>;

/** Idempotency-Key header (NFR-018): 8-128 printable ASCII characters, no spaces. */
export const idempotencyKeySchema = z.string().trim().regex(/^[\x21-\x7e]{8,128}$/, 'Idempotency-Key must be 8-128 printable characters without spaces');
