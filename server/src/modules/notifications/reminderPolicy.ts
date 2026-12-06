// ==============================================================================
// Appointly Server — Reminder policy (F-016/F-017, Sprint 3 pure rules)
// ==============================================================================
// Reference: SRS FR-041..FR-044, BR-034..BR-036; Sprint 3 Contracts F-016, F-017
// Decides WHEN a reminder is due and HOW LONG to wait before retrying a failed send. No I/O here: the (planned)
// worker feeds it appointments and the clock, so the rule is testable before any e-mail provider exists.
// ==============================================================================

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

export interface ReminderCandidate { status: string; startDatetime: Date; reminderSentAt?: Date | null; attempts?: number }

/**
 * A reminder is due when the appointment is still CONFIRMED, has not been reminded, has not started, and the
 * start is within `leadHours` from now (boundary inclusive).
 */
export function isReminderDue(a: ReminderCandidate, now: Date, leadHours: number): boolean {
  if (a.status !== 'CONFIRMED' || a.reminderSentAt) return false;
  const untilStart = a.startDatetime.getTime() - now.getTime();
  return untilStart > 0 && untilStart <= leadHours * HOUR_MS;
}

export const MAX_REMINDER_ATTEMPTS = 3;
const BASE_BACKOFF_MINUTES = 5;

/** Wait before attempt N+1 after N failures: 5, 10, 20 minutes; null once attempts are exhausted. */
export function nextRetryDelayMs(failedAttempts: number): number | null {
  if (!Number.isInteger(failedAttempts) || failedAttempts < 1) throw new RangeError('failedAttempts must be a positive integer');
  if (failedAttempts >= MAX_REMINDER_ATTEMPTS) return null;
  return BASE_BACKOFF_MINUTES * 2 ** (failedAttempts - 1) * MINUTE_MS;
}

/** Whether a retry should still be attempted: not after the appointment has started. */
export function shouldRetry(a: ReminderCandidate, failedAttempts: number, now: Date): boolean {
  return nextRetryDelayMs(failedAttempts) !== null && a.status === 'CONFIRMED' && a.startDatetime.getTime() > now.getTime();
}
