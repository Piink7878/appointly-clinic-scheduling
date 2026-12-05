// ==============================================================================
// Appointly Client — Clinic-local calendar date (F-009, F-010, F-014)
// ==============================================================================
// Which calendar day it is "today" is decided by the clinic's IANA timezone
// (ClinicSetting.timezone, exposed by GET /settings/public), never by the browser's own
// timezone: a patient in another timezone must still be able to pick the clinic's today and
// must not be offered a day that has already ended at the clinic.
// ==============================================================================

/** Used until the public settings have loaded, and when they cannot be loaded (the server default). */
export const DEFAULT_CLINIC_TIMEZONE = 'Asia/Bangkok';

/** YYYY-MM-DD of `now` in the given IANA timezone. Falls back to the default zone for an invalid name. */
export function clinicToday(timeZone: string, now: Date = new Date()): string {
  const format = (tz: string) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  try {
    return format(timeZone);
  } catch {
    return format(DEFAULT_CLINIC_TIMEZONE);
  }
}
