// STS-S2-001..003  F-009 Availability & Hybrid Time Slot Engine (pure unit tests)
import { describe, expect, it } from 'vitest';
import {
  buildDayModel,
  classifyRequestedStart,
  computeAvailableSlots,
  effectiveWindows,
  findAppointmentsOutsideAvailability,
  type AvailabilityParams,
  type ExceptionLike,
  type ShiftLike,
} from '../../../src/modules/appointments/slotEngine';

const TZ = 'Asia/Bangkok';
const MONDAY = '2026-12-14';
const at = (time: string, date = MONDAY) => new Date(`${date}T${time}:00+07:00`);
const longAgo = new Date('2026-01-01T00:00:00Z');
const monday = (startTime: string, endTime: string, isActive = true): ShiftLike => ({ dayOfWeek: 1, startTime, endTime, isActive });

function params(o: Partial<AvailabilityParams> = {}): AvailabilityParams {
  return { date: MONDAY, timezone: TZ, shifts: [monday('09:00', '12:00')], exceptions: [], durationMinutes: 30, intervalMinutes: 15, booked: [], now: longAgo, ...o };
}
const times = (p: AvailabilityParams) => computeAvailableSlots(p).map((s) => s.localTime);

describe('STS-S2-001 candidate generation (FR-026, FR-050, BR-013, BR-014)', () => {
  it('generates 15-minute candidates and keeps the whole service inside the shift', () => {
    const t = times(params());
    expect(t[0]).toBe('09:00');
    expect(t[t.length - 1]).toBe('11:30');
    expect(t).toHaveLength(11);
  });
  it('a longer service has fewer candidates (BR-014)', () => {
    const t = times(params({ durationMinutes: 60 }));
    expect(t[t.length - 1]).toBe('11:00');
    expect(t).toHaveLength(9);
  });
  it('a service as long as the shift yields exactly one candidate', () => {
    expect(times(params({ durationMinutes: 180 }))).toEqual(['09:00']);
  });
  it('a service longer than the shift yields none', () => {
    expect(times(params({ durationMinutes: 181 }))).toEqual([]);
  });
  it('honours the 45-minute interval added in Lab 7', () => {
    expect(times(params({ intervalMinutes: 45 }))).toEqual(['09:00', '09:45', '10:30', '11:15']);
  });
  it('anchors the grid to each shift, not to the clock hour (DEC-018)', () => {
    expect(times(params({ shifts: [monday('09:30', '11:30')], intervalMinutes: 45 }))).toEqual(['09:30', '10:15', '11:00']);
  });
  it('split shifts produce no candidates during the gap', () => {
    const t = times(params({ shifts: [monday('09:00', '12:00'), monday('13:00', '15:00')] }));
    expect(t).toContain('11:30');
    expect(t).not.toContain('12:00');
    expect(t).not.toContain('12:30');
    expect(t).toContain('13:00');
  });
  it('adjacent shifts (09-12 and 12-13) are both usable (AC-F006-03)', () => {
    const t = times(params({ shifts: [monday('09:00', '12:00'), monday('12:00', '13:00')] }));
    expect(t).toContain('11:30');
    expect(t).toContain('12:00');
  });
  it('ignores inactive shifts and shifts of other weekdays', () => {
    expect(times(params({ shifts: [monday('09:00', '12:00', false)] }))).toEqual([]);
    expect(times(params({ shifts: [{ dayOfWeek: 2, startTime: '09:00', endTime: '12:00' }] }))).toEqual([]);
  });
  it('returns the UTC instant for the clinic-local time (NFR-027)', () => {
    const [first] = computeAvailableSlots(params());
    expect(first.start.toISOString()).toBe('2026-12-14T02:00:00.000Z');
    expect(first.end.toISOString()).toBe('2026-12-14T02:30:00.000Z');
  });
  it('rejects a non-positive duration or interval', () => {
    expect(() => computeAvailableSlots(params({ durationMinutes: 0 }))).toThrow(RangeError);
    expect(() => computeAvailableSlots(params({ intervalMinutes: -15 }))).toThrow(RangeError);
  });
});

describe('STS-S2-002 exclusions (FR-023, BR-001, BR-007, BR-008, BR-017)', () => {
  it('a break removes every candidate that touches it', () => {
    const t = times(params({ exceptions: [{ exceptionType: 'BREAK', startTime: '10:00', endTime: '10:30' }] }));
    expect(t).toContain('09:30');
    expect(t).not.toContain('09:45');
    expect(t).not.toContain('10:00');
    expect(t).not.toContain('10:15');
    expect(t).toContain('10:30');
  });
  it('a full-day HOLIDAY removes the whole date', () => {
    expect(times(params({ exceptions: [{ exceptionType: 'HOLIDAY', startTime: null, endTime: null }] }))).toEqual([]);
  });
  it('a partial UNAVAILABLE block only removes its window', () => {
    expect(times(params({ exceptions: [{ exceptionType: 'UNAVAILABLE', startTime: '09:00', endTime: '11:00' }] }))[0]).toBe('11:00');
  });
  it('CUSTOM_HOURS replace the weekly hours for that date (BR-017)', () => {
    expect(times(params({ exceptions: [{ exceptionType: 'CUSTOM_HOURS', startTime: '14:00', endTime: '15:00' }] }))).toEqual(['14:00', '14:15', '14:30']);
  });
  it('CUSTOM_HOURS open a weekday that has no weekly shift', () => {
    expect(times(params({ shifts: [], exceptions: [{ exceptionType: 'CUSTOM_HOURS', startTime: '10:00', endTime: '10:30' }] }))).toEqual(['10:00']);
  });
  it('a confirmed appointment blocks overlapping candidates but not adjacent ones (BR-008)', () => {
    const t = times(params({ booked: [{ start: at('10:00').getTime(), end: at('10:30').getTime() }] }));
    expect(t).toContain('09:30');
    expect(t).not.toContain('09:45');
    expect(t).not.toContain('10:00');
    expect(t).not.toContain('10:15');
    expect(t).toContain('10:30');
  });
  it('never offers a start in the past (BR-001)', () => {
    expect(times(params({ now: at('10:10') }))[0]).toBe('10:15');
  });
  it('does not offer a start equal to now', () => {
    expect(times(params({ now: at('10:15') }))[0]).toBe('10:30');
  });
  it('a date entirely in the past has no slots', () => {
    expect(times(params({ now: at('18:00') }))).toEqual([]);
  });
});

describe('STS-S2-003 classifying a requested start (FR-029, BR-009)', () => {
  const base = () => params({ now: at('08:00') });
  it('accepts a free candidate', () => {
    expect(classifyRequestedStart(base(), at('09:15'))).toEqual({ ok: true });
  });
  it('rejects the past first', () => {
    expect(classifyRequestedStart(params({ now: at('10:00') }), at('09:00'))).toEqual({ ok: false, reason: 'PAST' });
  });
  it('rejects an off-grid start', () => {
    expect(classifyRequestedStart(base(), at('09:10'))).toEqual({ ok: false, reason: 'NOT_A_CANDIDATE' });
  });
  it('rejects a start outside working hours', () => {
    expect(classifyRequestedStart(base(), at('08:45'))).toEqual({ ok: false, reason: 'NOT_A_CANDIDATE' });
  });
  it('accepts the last slot that ends exactly at shift end and rejects one more step', () => {
    expect(classifyRequestedStart(base(), at('11:30'))).toEqual({ ok: true });
    expect(classifyRequestedStart(base(), at('11:45'))).toEqual({ ok: false, reason: 'NOT_A_CANDIDATE' });
  });
  it('rejects a weekday without a shift', () => {
    expect(classifyRequestedStart(base(), at('09:00', '2026-12-15'))).toEqual({ ok: false, reason: 'NOT_A_CANDIDATE' });
  });
  it('rejects a start that overlaps a break', () => {
    const p = params({ now: at('08:00'), exceptions: [{ exceptionType: 'BREAK', startTime: '10:00', endTime: '10:30' }] });
    expect(classifyRequestedStart(p, at('10:00'))).toEqual({ ok: false, reason: 'BLOCKED_BY_SCHEDULE' });
  });
  it('rejects a start that overlaps an existing appointment (the 409 case)', () => {
    const p = params({ now: at('08:00'), booked: [{ start: at('10:00').getTime(), end: at('10:30').getTime() }] });
    expect(classifyRequestedStart(p, at('10:15'))).toEqual({ ok: false, reason: 'BOOKED' });
    expect(classifyRequestedStart(p, at('10:30'))).toEqual({ ok: true });
  });
});

describe('effective windows and schedule conflicts (F-008, BR-018, BR-021)', () => {
  const appt = (id: string, start: string, end: string) => ({ appointmentId: id, start: at(start), end: at(end) });
  const dateOf = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);

  it('breaks split a working window', () => {
    const model = buildDayModel(MONDAY, TZ, [monday('09:00', '12:00')], [{ exceptionType: 'BREAK', startTime: '10:00', endTime: '10:30' }]);
    const w = effectiveWindows(model);
    expect(w).toHaveLength(2);
    expect(w[0].end).toBe(at('10:00').getTime());
    expect(w[1].start).toBe(at('10:30').getTime());
  });
  it('an appointment inside the new hours is not a conflict', () => {
    expect(findAppointmentsOutsideAvailability([appt('a', '10:00', '10:30')], [monday('09:00', '12:00')], new Map(), TZ, dateOf)).toEqual([]);
  });
  it('shortening the shift strands later appointments', () => {
    const out = findAppointmentsOutsideAvailability([appt('a', '10:00', '10:30'), appt('b', '11:00', '11:30')], [monday('09:00', '11:00')], new Map(), TZ, dateOf);
    expect(out.map((o) => o.appointmentId)).toEqual(['b']);
  });
  it('a holiday on the date strands the appointment', () => {
    const byDate = new Map<string, ExceptionLike[]>([[MONDAY, [{ exceptionType: 'HOLIDAY', startTime: null, endTime: null }]]]);
    expect(findAppointmentsOutsideAvailability([appt('a', '10:00', '10:30')], [monday('09:00', '12:00')], byDate, TZ, dateOf)).toHaveLength(1);
  });
  it('a break that only touches the appointment end is fine', () => {
    const byDate = new Map<string, ExceptionLike[]>([[MONDAY, [{ exceptionType: 'BREAK', startTime: '10:30', endTime: '11:00' }]]]);
    expect(findAppointmentsOutsideAvailability([appt('a', '10:00', '10:30')], [monday('09:00', '12:00')], byDate, TZ, dateOf)).toEqual([]);
  });
  it('removing all shifts strands everything', () => {
    expect(findAppointmentsOutsideAvailability([appt('a', '10:00', '10:30')], [], new Map(), TZ, dateOf)).toHaveLength(1);
  });
});
