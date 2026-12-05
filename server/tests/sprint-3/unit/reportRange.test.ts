// AC-F019-02 — report date-range boundary (review item 1 on PR #46).
// Range length is inclusive of both ends: 366 days allowed, 367 rejected.
import { describe, it, expect } from 'vitest';
import { reportRangeError, MAX_REPORT_RANGE_DAYS } from '../../../src/modules/reports/validation';

describe('reportRangeError (AC-F019-02)', () => {
  it('allows a single day', () => expect(reportRangeError('2026-01-01', '2026-01-01')).toBeNull());
  it('allows exactly 366 inclusive days (2026-01-01 .. 2027-01-01)', () => expect(reportRangeError('2026-01-01', '2027-01-01')).toBeNull());
  it('rejects 367 inclusive days (2026-01-01 .. 2027-01-02)', () => expect(reportRangeError('2026-01-01', '2027-01-02')).toMatch(/366 days/));
  it('allows 366 days across a leap year (2024-01-01 .. 2024-12-31)', () => expect(reportRangeError('2024-01-01', '2024-12-31')).toBeNull());
  it('rejects 367 days starting in a leap year (2024-01-01 .. 2025-01-02)', () => expect(reportRangeError('2024-01-01', '2025-01-02')).not.toBeNull());
  it('rejects from after to', () => expect(reportRangeError('2026-02-02', '2026-02-01')).toMatch(/must not be after/));
  it('exposes the limit as 366', () => expect(MAX_REPORT_RANGE_DAYS).toBe(366));
});
