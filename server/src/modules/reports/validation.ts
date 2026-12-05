import { z } from 'zod';
import { parseClinicCalendarDate } from '../../shared/utils/timezone';

const date = (label: string) =>
  z.string({ required_error: `${label} is required` }).trim()
    .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && parseClinicCalendarDate(v) !== null, `${label} must be a real calendar date (YYYY-MM-DD)`);

export const summaryQuerySchema = z.object({ from: date('from'), to: date('to') });
