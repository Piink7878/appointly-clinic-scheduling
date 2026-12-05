// ==============================================================================
// Appointly Server — Availability & Hybrid Time Slot Engine (pure functions)
// ==============================================================================
// Reference: SRS FR-023, FR-026, FR-050, BR-001, BR-005..BR-007, BR-013, BR-014, BR-017, NFR-027
//            Sprint 2 Contracts F-008, F-009 (decisions S2-D1, S2-D2)
// No database, clock or HTTP in this file: everything is passed in, so the rules are unit-testable.
// Intervals are half-open [start, end): back-to-back appointments do not overlap.
// ==============================================================================

import { addDaysToDateString, dayOfWeekOf, zonedLocalToUtc } from '../../shared/utils/timezone';
import { parseTimeToSeconds } from '../schedules/scheduleValidator';

export type SlotExceptionType = 'HOLIDAY' | 'BREAK' | 'UNAVAILABLE' | 'CUSTOM_HOURS';

export interface ShiftLike { dayOfWeek: number; startTime: string; endTime: string; isActive?: boolean }
export interface ExceptionLike { exceptionType: SlotExceptionType | string; startTime?: string | null; endTime?: string | null }
/** Half-open interval in epoch milliseconds. */
export interface Interval { start: number; end: number }
export interface DayModel { windows: Interval[]; blocked: Interval[] }

export interface AvailabilityParams {
  date: string;
  timezone: string;
  shifts: ShiftLike[];
  exceptions: ExceptionLike[];
  durationMinutes: number;
  intervalMinutes: number;
  booked: Interval[];
  now: Date;
}
export interface Slot { start: Date; end: Date; localTime: string }
export type StartRejection = 'PAST' | 'NOT_A_CANDIDATE' | 'BLOCKED_BY_SCHEDULE' | 'BOOKED';
export type StartClassification = { ok: true } | { ok: false; reason: StartRejection };

const MINUTE_MS = 60_000;

export function intervalsOverlap(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

function toInterval(date: string, timezone: string, startTime: string, endTime: string): Interval {
  return {
    start: zonedLocalToUtc(date, parseTimeToSeconds(startTime), timezone).getTime(),
    end: zonedLocalToUtc(date, parseTimeToSeconds(endTime), timezone).getTime(),
  };
}

function hasTimes(e: ExceptionLike): e is ExceptionLike & { startTime: string; endTime: string } {
  return Boolean(e.startTime) && Boolean(e.endTime);
}

/** Working windows and blocked intervals of one clinic-local date (BR-017: exceptions take precedence). */
export function buildDayModel(date: string, timezone: string, shifts: ShiftLike[], exceptions: ExceptionLike[]): DayModel {
  const weekday = dayOfWeekOf(date);
  const custom = exceptions
    .filter((e) => e.exceptionType === 'CUSTOM_HOURS' && hasTimes(e))
    .map((e) => toInterval(date, timezone, e.startTime as string, e.endTime as string));
  const windows = custom.length > 0
    ? custom
    : shifts.filter((s) => s.dayOfWeek === weekday && s.isActive !== false).map((s) => toInterval(date, timezone, s.startTime, s.endTime));

  const dayStart = zonedLocalToUtc(date, 0, timezone).getTime();
  const dayEnd = zonedLocalToUtc(addDaysToDateString(date, 1), 0, timezone).getTime();
  const blocked: Interval[] = [];
  for (const e of exceptions) {
    if (e.exceptionType === 'CUSTOM_HOURS') continue;
    blocked.push(hasTimes(e) ? toInterval(date, timezone, e.startTime, e.endTime) : { start: dayStart, end: dayEnd });
  }
  return { windows: windows.sort((a, b) => a.start - b.start), blocked };
}

/** Working windows with breaks / holidays removed: where a doctor can actually see patients. */
export function effectiveWindows(model: DayModel): Interval[] {
  let result = model.windows;
  for (const block of model.blocked) {
    const next: Interval[] = [];
    for (const w of result) {
      if (!intervalsOverlap(w, block)) { next.push(w); continue; }
      if (w.start < block.start) next.push({ start: w.start, end: block.start });
      if (block.end < w.end) next.push({ start: block.end, end: w.end });
    }
    result = next;
  }
  return result;
}

function formatLocalTime(utcMs: number, timezone: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(utcMs));
}

function assertPositive(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${name} must be a positive number, got ${value}`);
}

/** FR-023 / FR-026 / FR-050: every bookable start time of the date, ascending. */
export function computeAvailableSlots(p: AvailabilityParams): Slot[] {
  assertPositive('durationMinutes', p.durationMinutes);
  assertPositive('intervalMinutes', p.intervalMinutes);
  const model = buildDayModel(p.date, p.timezone, p.shifts, p.exceptions);
  const durationMs = p.durationMinutes * MINUTE_MS;
  const intervalMs = p.intervalMinutes * MINUTE_MS;
  const nowMs = p.now.getTime();

  const seen = new Set<number>();
  const slots: Slot[] = [];
  for (const window of model.windows) {
    for (let start = window.start; start + durationMs <= window.end; start += intervalMs) {
      if (seen.has(start) || start <= nowMs) continue;
      const candidate: Interval = { start, end: start + durationMs };
      if (model.blocked.some((b) => intervalsOverlap(candidate, b))) continue;
      if (p.booked.some((b) => intervalsOverlap(candidate, b))) continue;
      seen.add(start);
      slots.push({ start: new Date(start), end: new Date(candidate.end), localTime: formatLocalTime(start, p.timezone) });
    }
  }
  return slots.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/**
 * Why a requested start cannot be booked, or { ok: true }. The backend, not the UI, is the authority (SDS 1.5).
 * Order: past (BR-001) -> off-grid / outside hours (BR-006, BR-013) -> blocked (BR-007) -> booked (BR-008).
 */
export function classifyRequestedStart(p: AvailabilityParams, startUtc: Date): StartClassification {
  assertPositive('durationMinutes', p.durationMinutes);
  assertPositive('intervalMinutes', p.intervalMinutes);
  const startMs = startUtc.getTime();
  if (startMs <= p.now.getTime()) return { ok: false, reason: 'PAST' };

  const model = buildDayModel(p.date, p.timezone, p.shifts, p.exceptions);
  const intervalMs = p.intervalMinutes * MINUTE_MS;
  const candidate: Interval = { start: startMs, end: startMs + p.durationMinutes * MINUTE_MS };

  const onGrid = model.windows.some((w) => startMs >= w.start && candidate.end <= w.end && (startMs - w.start) % intervalMs === 0);
  if (!onGrid) return { ok: false, reason: 'NOT_A_CANDIDATE' };
  if (model.blocked.some((b) => intervalsOverlap(candidate, b))) return { ok: false, reason: 'BLOCKED_BY_SCHEDULE' };
  if (p.booked.some((b) => intervalsOverlap(candidate, b))) return { ok: false, reason: 'BOOKED' };
  return { ok: true };
}

// ------------------------------------------------------------------------------
// F-008 Schedule conflict detection
// ------------------------------------------------------------------------------
export interface AppointmentRange { appointmentId: string; start: Date; end: Date }

/** BR-018 / BR-021: confirmed appointments that a proposed schedule would leave outside effective working time. */
export function findAppointmentsOutsideAvailability(
  appointments: AppointmentRange[],
  shifts: ShiftLike[],
  exceptionsByDate: Map<string, ExceptionLike[]>,
  timezone: string,
  dateOf: (utc: Date) => string
): AppointmentRange[] {
  return appointments.filter((a) => {
    const date = dateOf(a.start);
    const windows = effectiveWindows(buildDayModel(date, timezone, shifts, exceptionsByDate.get(date) ?? []));
    return !windows.some((w) => a.start.getTime() >= w.start && a.end.getTime() <= w.end);
  });
}
