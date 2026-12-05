import { z } from 'zod';
import { addDaysToDateString, parseClinicCalendarDate } from '../../shared/utils/timezone';

const date = (label: string) =>
  z.string({ required_error: `${label} is required` }).trim()
    .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && parseClinicCalendarDate(v) !== null, `${label} must be a real calendar date (YYYY-MM-DD)`);

export const summaryQuerySchema = z.object({ from: date('from'), to: date('to') });

/** AC-F019-02: the longest permitted report range, counted inclusively (from and to both included). */
export const MAX_REPORT_RANGE_DAYS = 366;

/**
 * Returns an error message when [from, to] is not an allowed report range, otherwise null.
 * A range of N inclusive days spans from .. from+(N-1), so 366 days is allowed and 367 is not.
 */
export function reportRangeError(from: string, to: string): string | null {
  if (from > to) return 'from must not be after to.';
  if (addDaysToDateString(from, MAX_REPORT_RANGE_DAYS - 1) < to) return `The date range must not exceed ${MAX_REPORT_RANGE_DAYS} days.`;
  return null;
}
