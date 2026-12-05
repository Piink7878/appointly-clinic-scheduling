// STS-S2-017 — F-008 schedule edits vs confirmed appointments (executed on PostgreSQL 16 by the team, 5 Dec 2026; see Deliverable 2 section E2)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../../src/shared/database';
import { app, at, createFixture, destroyFixture, futureDate, key, login, request, type Fixture } from './fixtures';

describe('Schedule changes vs confirmed appointments (F-008)', () => {
  let f: Fixture; let pa: string[]; let admin: string[]; let doc: string[]; let day: string; let apptId: string;
  beforeAll(async () => {
    f = await createFixture();
    [pa, admin, doc] = await Promise.all([login(f.patientA.email), login('admin@appointly.local'), login(f.doctorEmail)]);
    day = await futureDate(9);
    const res = await request(app).post('/api/v1/appointments').set('Cookie', pa).set('Idempotency-Key', key())
      .send({ serviceId: f.serviceId, doctorId: f.doctorId, startDatetime: await at(day, '10:00') });
    expect(res.status).toBe(201); apptId = res.body.data.appointmentId;
  });
  afterAll(async () => { await destroyFixture(f); await prisma.$disconnect(); });

  it('AC-F008-01: a doctor cannot add a full-day HOLIDAY over a confirmed appointment (409) and nothing is saved', async () => {
    const res = await request(app).post('/api/v1/doctors/me/exceptions').set('Cookie', doc).send({ exceptionDate: day, exceptionType: 'HOLIDAY', reason: 'Trip' });
    expect(res.status).toBe(409); expect(res.body.error.code).toBe('SCHEDULE_CONFLICT');
    expect(await prisma.scheduleException.count({ where: { doctorId: f.doctorId } })).toBe(0);
  });

  it('AC-F008-02: a break that does not touch the appointment is allowed', async () => {
    const res = await request(app).post('/api/v1/doctors/me/exceptions').set('Cookie', doc).send({ exceptionDate: day, exceptionType: 'BREAK', startTime: '12:00', endTime: '13:00', reason: 'Lunch' });
    expect(res.status).toBe(201);
  });

  it('AC-F008-03: a weekly schedule that drops the appointment time is blocked for the doctor (409)', async () => {
    const res = await request(app).put('/api/v1/doctors/me/schedule').set('Cookie', doc).send({ shifts: [{ dayOfWeek: 1, startTime: '13:00', endTime: '17:00' }] });
    expect(res.status).toBe(409);
    expect(await prisma.doctorSchedule.count({ where: { doctorId: f.doctorId } })).toBe(7);
  });

  it('AC-F008-04: an admin must acknowledge; the audit log lists the affected appointment id', async () => {
    // AC-F008-02 left a BREAK on this date; Sprint 1 (DEF-AP-02) rightly refuses a second exception on the same day, so start clean.
    await prisma.scheduleException.deleteMany({ where: { doctorId: f.doctorId } });
    const body = { exceptionDate: day, exceptionType: 'HOLIDAY', reason: 'Hospital closure' };
    const blocked = await request(app).post(`/api/v1/admin/doctors/${f.doctorId}/exceptions`).set('Cookie', admin).send(body);
    expect(blocked.status).toBe(409);
    const ok = await request(app).post(`/api/v1/admin/doctors/${f.doctorId}/exceptions`).set('Cookie', admin).send({ ...body, acknowledgeConflicts: true });
    expect(ok.status).toBe(201);
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityId: ok.body.data.exceptionId, actionType: 'ADMIN_SCHEDULE_EXCEPTION_CREATED' } });
    expect((audit.details as { affectedAppointmentIds: string[] }).affectedAppointmentIds).toContain(apptId);
    expect((await prisma.appointment.findUniqueOrThrow({ where: { appointmentId: apptId } })).status).toBe('CONFIRMED');
  });
});
