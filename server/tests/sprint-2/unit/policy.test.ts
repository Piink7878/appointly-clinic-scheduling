// STS-S2-004..006  cutoff, status transitions, idempotency (pure unit tests)
import { describe, expect, it } from 'vitest';
import {
  assertConfirmed, assertStatusUpdateAllowed, decideCutoff, isBeforeCutoff, isExclusionViolation, isSameBookingRequest,
} from '../../../src/modules/appointments/policy';
import { type AppError } from '../../../src/shared/middleware/errorHandler';

const start = new Date('2026-12-20T09:00:00+07:00');
const hoursBefore = (h: number) => new Date(start.getTime() - h * 3_600_000);
function codeOf(fn: () => unknown): string | undefined {
  try { fn(); } catch (e) { return (e as AppError).code; }
  return undefined;
}

describe('STS-S2-004 cutoff policy (BR-022, BR-023, BR-027)', () => {
  it('allows a change exactly at the cutoff and blocks one minute later', () => {
    expect(isBeforeCutoff(hoursBefore(24), start, 24)).toBe(true);
    expect(isBeforeCutoff(new Date(hoursBefore(24).getTime() + 60_000), start, 24)).toBe(false);
  });
  it('cutoff 0 means "until it starts"', () => {
    expect(isBeforeCutoff(new Date(start.getTime() - 1), start, 0)).toBe(true);
    expect(isBeforeCutoff(new Date(start.getTime() + 1), start, 0)).toBe(false);
  });
  it('PATIENT before the cutoff: allowed, no override', () => {
    expect(decideCutoff({ role: 'PATIENT', now: hoursBefore(48), start, cutoffHours: 24 })).toEqual({ overrideUsed: false, overrideReason: null });
  });
  it('PATIENT after the cutoff: CUTOFF_EXCEEDED, even with a reason', () => {
    expect(codeOf(() => decideCutoff({ role: 'PATIENT', now: hoursBefore(2), start, cutoffHours: 24 }))).toBe('CUTOFF_EXCEEDED');
    expect(codeOf(() => decideCutoff({ role: 'PATIENT', now: hoursBefore(2), start, cutoffHours: 24, overrideReason: 'please' }))).toBe('CUTOFF_EXCEEDED');
  });
  it('ADMIN after the cutoff without a reason: OVERRIDE_REASON_REQUIRED', () => {
    expect(codeOf(() => decideCutoff({ role: 'ADMIN', now: hoursBefore(2), start, cutoffHours: 24 }))).toBe('OVERRIDE_REASON_REQUIRED');
    expect(codeOf(() => decideCutoff({ role: 'ADMIN', now: hoursBefore(2), start, cutoffHours: 24, overrideReason: '   ' }))).toBe('OVERRIDE_REASON_REQUIRED');
  });
  it('ADMIN after the cutoff with a reason: allowed and recorded', () => {
    expect(decideCutoff({ role: 'ADMIN', now: hoursBefore(2), start, cutoffHours: 24, overrideReason: ' patient phoned ' })).toEqual({ overrideUsed: true, overrideReason: 'patient phoned' });
  });
  it('ADMIN before the cutoff never records an override', () => {
    expect(decideCutoff({ role: 'ADMIN', now: hoursBefore(72), start, cutoffHours: 24, overrideReason: 'unneeded' }).overrideUsed).toBe(false);
  });
});

describe('STS-S2-005 status transitions (BR-028..BR-033)', () => {
  it('CONFIRMED may become COMPLETED or NO_SHOW', () => {
    expect(() => assertStatusUpdateAllowed('CONFIRMED', 'COMPLETED')).not.toThrow();
    expect(() => assertStatusUpdateAllowed('CONFIRMED', 'NO_SHOW')).not.toThrow();
  });
  it.each(['COMPLETED', 'CANCELLED', 'NO_SHOW'] as const)('%s is terminal (BR-030)', (from) => {
    expect(codeOf(() => assertStatusUpdateAllowed(from, 'COMPLETED'))).toBe('INVALID_STATUS_TRANSITION');
    expect(codeOf(() => assertStatusUpdateAllowed(from, 'NO_SHOW'))).toBe('INVALID_STATUS_TRANSITION');
    expect(codeOf(() => assertConfirmed(from))).toBe('INVALID_STATUS_TRANSITION');
  });
  it('a status update cannot target CONFIRMED or CANCELLED', () => {
    expect(codeOf(() => assertStatusUpdateAllowed('CONFIRMED', 'CONFIRMED'))).toBe('VALIDATION_ERROR');
    expect(codeOf(() => assertStatusUpdateAllowed('CONFIRMED', 'CANCELLED'))).toBe('VALIDATION_ERROR');
  });
});

describe('STS-S2-006 idempotency and conflict detection (NFR-012, NFR-018)', () => {
  const a = { patientId: 'p', doctorId: 'd', serviceId: 's', startDatetime: start };
  it('treats an identical request as a replay', () => {
    expect(isSameBookingRequest(a, { ...a, startDatetime: new Date(start.getTime()) })).toBe(true);
  });
  it.each([
    ['patient', { patientId: 'x' }], ['doctor', { doctorId: 'x' }], ['service', { serviceId: 'x' }],
    ['time', { startDatetime: new Date(start.getTime() + 60_000) }],
  ])('a different %s is not a replay', (_l, change) => {
    expect(isSameBookingRequest(a, { ...a, ...change })).toBe(false);
  });
  it('recognises the PostgreSQL exclusion violation however Prisma reports it', () => {
    expect(isExclusionViolation({ code: 'P2010', meta: { code: '23P01' } })).toBe(true);
    expect(isExclusionViolation(new Error('conflicting key value violates exclusion constraint "no_overlapping_confirmed_appointments"'))).toBe(true);
    expect(isExclusionViolation({ message: 'Raw query failed. Code: `23P01`' })).toBe(true);
  });
  it('does not mistake other errors for an exclusion violation', () => {
    expect(isExclusionViolation(new Error('connection reset'))).toBe(false);
    expect(isExclusionViolation({ code: 'P2002' })).toBe(false);
    expect(isExclusionViolation(null)).toBe(false);
    expect(isExclusionViolation('23p01-ish string')).toBe(false);
  });
});
