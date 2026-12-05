// STS-S2-007..008  timezone helpers (NFR-027) and request validation (NFR-025)
import { describe, expect, it } from 'vitest';
import { addDaysToDateString, dayOfWeekOf, toZonedDateString, zonedLocalToUtc } from '../../../src/shared/utils/timezone';
import {
  availabilityQuerySchema, cancelAppointmentSchema, createAppointmentSchema, idempotencyKeySchema,
  listAppointmentsQuerySchema, rescheduleAppointmentSchema, updateAppointmentStatusSchema,
} from '../../../src/modules/appointments/validation';
import { changePasswordSchema, registerSchema } from '../../../src/modules/auth/validation';
import { updatePatientStatusSchema } from '../../../src/modules/patients/validation';

const UUID = '3f1c2b7e-9a4d-4c55-8e0a-1b2c3d4e5f60';

describe('STS-S2-007 timezone helpers', () => {
  it('converts a Bangkok local time to UTC (+07:00)', () => {
    expect(zonedLocalToUtc('2026-12-14', 9 * 3600, 'Asia/Bangkok').toISOString()).toBe('2026-12-14T02:00:00.000Z');
  });
  it('works for a zone with daylight saving (America/New_York)', () => {
    expect(zonedLocalToUtc('2026-01-15', 9 * 3600, 'America/New_York').toISOString()).toBe('2026-01-15T14:00:00.000Z');
    expect(zonedLocalToUtc('2026-07-15', 9 * 3600, 'America/New_York').toISOString()).toBe('2026-07-15T13:00:00.000Z');
  });
  it('maps a UTC instant to the clinic-local date across midnight', () => {
    expect(toZonedDateString(new Date('2026-12-14T18:30:00Z'), 'Asia/Bangkok')).toBe('2026-12-15');
    expect(toZonedDateString(new Date('2026-12-14T16:59:00Z'), 'Asia/Bangkok')).toBe('2026-12-14');
  });
  it('computes weekday and next day from a plain date string', () => {
    expect(dayOfWeekOf('2026-12-14')).toBe(1);
    expect(dayOfWeekOf('2026-12-20')).toBe(0);
    expect(addDaysToDateString('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysToDateString('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('STS-S2-008 request validation (NFR-025)', () => {
  const valid = { serviceId: UUID, doctorId: UUID, startDatetime: '2026-12-14T09:00:00+07:00' };
  it('accepts a booking with an offset timestamp and converts it to a Date', () => {
    expect(createAppointmentSchema.parse(valid).startDatetime.toISOString()).toBe('2026-12-14T02:00:00.000Z');
  });
  it.each([
    ['timestamp without offset', { ...valid, startDatetime: '2026-12-14T09:00:00' }],
    ['date only', { ...valid, startDatetime: '2026-12-14' }],
    ['garbage timestamp', { ...valid, startDatetime: 'tomorrow' }],
    ['bad service id', { ...valid, serviceId: 'abc' }],
    ['missing doctor', { serviceId: UUID, startDatetime: valid.startDatetime }],
    ['bad patient id', { ...valid, patientId: '123' }],
  ])('rejects %s', (_l, body) => {
    expect(createAppointmentSchema.safeParse(body).success).toBe(false);
  });
  it('reschedule needs a start; override reason is optional but not blank', () => {
    expect(rescheduleAppointmentSchema.safeParse({ startDatetime: valid.startDatetime }).success).toBe(true);
    expect(rescheduleAppointmentSchema.safeParse({}).success).toBe(false);
    expect(rescheduleAppointmentSchema.safeParse({ startDatetime: valid.startDatetime, overrideReason: '' }).success).toBe(false);
    expect(cancelAppointmentSchema.safeParse({}).success).toBe(true);
  });
  it('status accepts only COMPLETED and NO_SHOW', () => {
    expect(updateAppointmentStatusSchema.safeParse({ status: 'COMPLETED' }).success).toBe(true);
    expect(updateAppointmentStatusSchema.safeParse({ status: 'NO_SHOW' }).success).toBe(true);
    for (const status of ['CONFIRMED', 'CANCELLED', 'completed', '', undefined]) {
      expect(updateAppointmentStatusSchema.safeParse({ status }).success).toBe(false);
    }
  });
  it('availability query needs a real calendar date', () => {
    expect(availabilityQuerySchema.safeParse({ serviceId: UUID, date: '2026-12-14' }).success).toBe(true);
    expect(availabilityQuerySchema.safeParse({ serviceId: UUID, date: '2026-02-30' }).success).toBe(false);
    expect(availabilityQuerySchema.safeParse({ serviceId: UUID, date: '14/12/2026' }).success).toBe(false);
    expect(availabilityQuerySchema.safeParse({ date: '2026-12-14' }).success).toBe(false);
  });
  it('list query defaults and bounds', () => {
    expect(listAppointmentsQuerySchema.parse({})).toMatchObject({ page: 1, limit: 20 });
    expect(listAppointmentsQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
    expect(listAppointmentsQuerySchema.safeParse({ page: '0' }).success).toBe(false);
    expect(listAppointmentsQuerySchema.safeParse({ status: 'PENDING' }).success).toBe(false);
    expect(listAppointmentsQuerySchema.safeParse({ scope: 'upcoming', status: 'CONFIRMED' }).success).toBe(true);
  });
  it('Idempotency-Key: 8-128 printable characters, no spaces', () => {
    expect(idempotencyKeySchema.safeParse('key-12345678').success).toBe(true);
    expect(idempotencyKeySchema.safeParse(UUID).success).toBe(true);
    expect(idempotencyKeySchema.safeParse('short').success).toBe(false);
    expect(idempotencyKeySchema.safeParse('has space in it').success).toBe(false);
    expect(idempotencyKeySchema.safeParse('x'.repeat(129)).success).toBe(false);
  });
  it('registration: password policy, phone and date of birth (AC-F001-06)', () => {
    const ok = { email: ' New.Patient@Appointly.local ', password: 'Passw0rdOK', fullName: ' Nok ', phoneNumber: '0812345678' };
    const parsed = registerSchema.parse(ok);
    expect(parsed.email).toBe('new.patient@appointly.local');
    expect(parsed.fullName).toBe('Nok');
    expect(registerSchema.safeParse({ ...ok, password: 'short1' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, password: 'Passw0rd' }).success).toBe(true);
    expect(registerSchema.safeParse({ ...ok, password: 'Pass0rd' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, password: 'allletters' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, password: '123456789' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, email: 'not-an-email' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, phoneNumber: '12345' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, fullName: '   ' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, dateOfBirth: '2999-01-01' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, dateOfBirth: '1990-05-17' }).success).toBe(true);
  });
  it('registration never accepts a role from the client', () => {
    const parsed = registerSchema.parse({ email: 'a@b.co', password: 'Passw0rdOK', fullName: 'A', phoneNumber: '0812345678', role: 'ADMIN' });
    expect(parsed).not.toHaveProperty('role');
  });
  it('change password needs both fields and a policy-compliant new password', () => {
    expect(changePasswordSchema.safeParse({ currentPassword: 'x', newPassword: 'Another1Pass' }).success).toBe(true);
    expect(changePasswordSchema.safeParse({ currentPassword: '', newPassword: 'Another1Pass' }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ currentPassword: 'x', newPassword: 'weak' }).success).toBe(false);
  });
  it('patient status accepts only ACTIVE / INACTIVE', () => {
    expect(updatePatientStatusSchema.safeParse({ status: 'INACTIVE' }).success).toBe(true);
    expect(updatePatientStatusSchema.safeParse({ status: 'SUSPENDED' }).success).toBe(false);
  });
});
