import { describe, expect, it } from 'vitest';
import { isReminderDue, MAX_REMINDER_ATTEMPTS, nextRetryDelayMs, shouldRetry } from '../../../src/modules/notifications/reminderPolicy';

const now = new Date('2026-12-10T09:00:00Z');
const at = (h: number) => new Date(now.getTime() + h * 3_600_000);

describe('isReminderDue (STS-S3-001, F-016)', () => {
  it('is due exactly at the lead boundary (inclusive)', () => expect(isReminderDue({ status: 'CONFIRMED', startDatetime: at(24) }, now, 24)).toBe(true));
  it('is not due one minute outside the lead window', () => expect(isReminderDue({ status: 'CONFIRMED', startDatetime: new Date(at(24).getTime() + 60_000) }, now, 24)).toBe(false));
  it('is due well inside the window', () => expect(isReminderDue({ status: 'CONFIRMED', startDatetime: at(2) }, now, 24)).toBe(true));
  it('is not due once the appointment has started', () => expect(isReminderDue({ status: 'CONFIRMED', startDatetime: now }, now, 24)).toBe(false));
  it.each(['CANCELLED', 'COMPLETED', 'NO_SHOW'])('is not due for a %s appointment', (status) => expect(isReminderDue({ status, startDatetime: at(2) }, now, 24)).toBe(false));
  it('is not due when a reminder was already sent (no duplicates)', () => expect(isReminderDue({ status: 'CONFIRMED', startDatetime: at(2), reminderSentAt: now }, now, 24)).toBe(false));
  it('honours a different lead time', () => {
    expect(isReminderDue({ status: 'CONFIRMED', startDatetime: at(30) }, now, 48)).toBe(true);
    expect(isReminderDue({ status: 'CONFIRMED', startDatetime: at(30) }, now, 24)).toBe(false);
  });
});

describe('nextRetryDelayMs / shouldRetry (STS-S3-002, F-017)', () => {
  it('backs off 5, 10 minutes after failures 1 and 2', () => {
    expect(nextRetryDelayMs(1)).toBe(5 * 60_000);
    expect(nextRetryDelayMs(2)).toBe(10 * 60_000);
  });
  it('gives up after the maximum attempts', () => {
    expect(MAX_REMINDER_ATTEMPTS).toBe(3);
    expect(nextRetryDelayMs(3)).toBeNull();
    expect(nextRetryDelayMs(9)).toBeNull();
  });
  it.each([0, -1, 1.5])('rejects invalid attempt count %s', (n) => expect(() => nextRetryDelayMs(n)).toThrow(RangeError));
  it('retries a confirmed future appointment', () => expect(shouldRetry({ status: 'CONFIRMED', startDatetime: at(2) }, 1, now)).toBe(true));
  it('does not retry after the start time', () => expect(shouldRetry({ status: 'CONFIRMED', startDatetime: at(-1) }, 1, now)).toBe(false));
  it('does not retry a cancelled appointment', () => expect(shouldRetry({ status: 'CANCELLED', startDatetime: at(2) }, 1, now)).toBe(false));
  it('does not retry when attempts are exhausted', () => expect(shouldRetry({ status: 'CONFIRMED', startDatetime: at(2) }, 3, now)).toBe(false));
});
