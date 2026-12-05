// ==============================================================================
// Appointly Server — Schedule change vs. existing appointments (F-008)
// ==============================================================================
// Reference: SRS BR-018, BR-021, FR-029; Sprint 2 Contracts F-008 (AC-F008-01..04)
// A proposed schedule change is evaluated against the doctor's future CONFIRMED appointments.
// Doctors are blocked (409 SCHEDULE_CONFLICT); administrators may acknowledge the conflict with a reason,
// and the affected appointment IDs are returned so they can be written to the audit log.
// ==============================================================================

import { type Prisma } from '@prisma/client';
import { AppError } from '../../shared/middleware/errorHandler';
import { toZonedDateString } from '../../shared/utils/timezone';
import { findAppointmentsOutsideAvailability, type ExceptionLike, type ShiftLike } from '../appointments/slotEngine';

export interface ProposedScheduleChange {
  /** Replacement weekly shifts (full replacement semantics, as in PUT). */
  shifts?: ShiftLike[];
  addException?: { date: string; exceptionType: string; startTime?: string | null; endTime?: string | null };
  removeExceptionId?: string;
}

export interface ConflictOptions { isAdmin: boolean; acknowledgeConflicts?: boolean; now?: Date }

/** Serialises with booking writes for this doctor (same lock as AppointmentService). */
export async function lockDoctorCalendar(tx: Prisma.TransactionClient, doctorId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${doctorId}))`;
}

/**
 * Returns the IDs of future confirmed appointments the change would strand.
 * Throws SCHEDULE_CONFLICT unless an administrator has acknowledged the conflict.
 */
export async function assertScheduleChangeAllowed(
  tx: Prisma.TransactionClient, doctorId: string, proposed: ProposedScheduleChange, options: ConflictOptions
): Promise<string[]> {
  const now = options.now ?? new Date();
  const setting = await tx.clinicSetting.findFirst();
  const timezone = setting?.timezone ?? 'Asia/Bangkok';

  const future = await tx.appointment.findMany({
    where: { doctorId, status: 'CONFIRMED', startDatetime: { gt: now } },
    select: { appointmentId: true, startDatetime: true, endDatetime: true },
  });
  if (future.length === 0) return [];

  const shifts: ShiftLike[] = proposed.shifts ?? (await tx.doctorSchedule.findMany({ where: { doctorId, isActive: true } }));
  const stored = await tx.scheduleException.findMany({ where: { doctorId } });

  const byDate = new Map<string, ExceptionLike[]>();
  const push = (date: string, e: ExceptionLike) => byDate.set(date, [...(byDate.get(date) ?? []), e]);
  for (const e of stored) {
    if (e.exceptionId === proposed.removeExceptionId) continue;
    push(e.exceptionDate.toISOString().slice(0, 10), e);
  }
  if (proposed.addException) push(proposed.addException.date, proposed.addException);

  const outside = findAppointmentsOutsideAvailability(
    future.map((a) => ({ appointmentId: a.appointmentId, start: a.startDatetime, end: a.endDatetime })),
    shifts, byDate, timezone, (utc) => toZonedDateString(utc, timezone)
  );
  const ids = outside.map((a) => a.appointmentId);
  if (ids.length === 0) return [];

  if (options.isAdmin && options.acknowledgeConflicts) return ids;
  throw AppError.conflict(
    `This change would leave ${ids.length} confirmed appointment(s) outside the doctor's availability. ` +
      (options.isAdmin ? 'Resolve them first or acknowledge the conflict with a reason.' : 'Ask the clinic administrator to resolve them first.'),
    'SCHEDULE_CONFLICT'
  );
}
