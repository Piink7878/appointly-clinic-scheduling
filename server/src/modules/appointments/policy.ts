// ==============================================================================
// Appointly Server — Appointment Policy Rules (pure functions)
// ==============================================================================
// Reference: SRS BR-011, BR-022..BR-027, BR-028..BR-033; Sprint 2 Contracts F-011, F-014, F-015
// ==============================================================================

import { AppError } from '../../shared/middleware/errorHandler';
import { type UserRole } from '../../shared/types';

export type AppointmentStatusValue = 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
const HOUR_MS = 3_600_000;

/** BR-022/BR-023: a change is allowed while at least `cutoffHours` remain before the start (equality allowed). */
export function isBeforeCutoff(now: Date, start: Date, cutoffHours: number): boolean {
  return start.getTime() - now.getTime() >= cutoffHours * HOUR_MS;
}

export interface CutoffDecision { overrideUsed: boolean; overrideReason: string | null }

/**
 * PATIENT after cutoff -> CUTOFF_EXCEEDED; ADMIN after cutoff needs a reason (BR-027); before cutoff nothing to record.
 */
export function decideCutoff(params: { role: UserRole; now: Date; start: Date; cutoffHours: number; overrideReason?: string | null }): CutoffDecision {
  const reason = params.overrideReason?.trim() || null;
  if (isBeforeCutoff(params.now, params.start, params.cutoffHours)) return { overrideUsed: false, overrideReason: null };
  if (params.role === 'ADMIN') {
    if (!reason) {
      throw AppError.unprocessable('The cancellation/rescheduling cutoff has passed: an administrator must give a reason to override it.', 'OVERRIDE_REASON_REQUIRED');
    }
    return { overrideUsed: true, overrideReason: reason };
  }
  throw AppError.unprocessable(`Appointments can only be changed at least ${params.cutoffHours} hour(s) before they start.`, 'CUTOFF_EXCEEDED');
}

/** BR-030/BR-032: only a CONFIRMED appointment may move on, and a status update may only target COMPLETED or NO_SHOW. */
export function assertStatusUpdateAllowed(from: AppointmentStatusValue, to: AppointmentStatusValue): void {
  if (to !== 'COMPLETED' && to !== 'NO_SHOW') {
    throw AppError.badRequest('Status must be COMPLETED or NO_SHOW (use the cancel action to cancel).', 'VALIDATION_ERROR');
  }
  assertConfirmed(from);
}

export function assertConfirmed(status: AppointmentStatusValue): void {
  if (status !== 'CONFIRMED') {
    throw AppError.unprocessable(`A ${status} appointment can no longer change status.`, 'INVALID_STATUS_TRANSITION');
  }
}

/** NFR-018: two requests with the same Idempotency-Key are the same booking only if they describe the same slot. */
export function isSameBookingRequest(
  a: { patientId: string; doctorId: string; serviceId: string; startDatetime: Date },
  b: { patientId: string; doctorId: string; serviceId: string; startDatetime: Date }
): boolean {
  return a.patientId === b.patientId && a.doctorId === b.doctorId && a.serviceId === b.serviceId && a.startDatetime.getTime() === b.startDatetime.getTime();
}

/** Detects PostgreSQL exclusion violation (SQLSTATE 23P01) however Prisma surfaces it. */
export function isExclusionViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as { code?: unknown; message?: unknown; meta?: unknown };
  const haystack = [typeof e.code === 'string' ? e.code : '', typeof e.message === 'string' ? e.message : '', e.meta ? JSON.stringify(e.meta) : ''].join(' ');
  return haystack.includes('23P01') || haystack.includes('no_overlapping_confirmed_appointments') || /exclusion constraint/i.test(haystack);
}
