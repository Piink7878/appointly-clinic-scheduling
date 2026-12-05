// STS-S2-015, STS-S2-016 — reschedule, cancel (cutoff), status updates, history, snapshots (NOT RUN in sandbox)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../../src/shared/database';
import { app, at, createFixture, destroyFixture, futureDate, key, login, request, type Fixture } from './fixtures';

describe('Appointment lifecycle (F-011, F-014, F-015)', () => {
  let f: Fixture; let pa: string[]; let pb: string[]; let admin: string[]; let doc: string[];
  beforeAll(async () => {
    f = await createFixture();
    [pa, pb, admin, doc] = await Promise.all([login(f.patientA.email), login(f.patientB.email), login('admin@appointly.local'), login(f.doctorEmail)]);
  });
  afterAll(async () => { await destroyFixture(f); await prisma.$disconnect(); });

  const bookAt = async (date: string, hhmm: string, cookies = pa) => {
    const res = await request(app).post('/api/v1/appointments').set('Cookie', cookies).set('Idempotency-Key', key())
      .send({ serviceId: f.serviceId, doctorId: f.doctorId, startDatetime: await at(date, hhmm) });
    expect(res.status).toBe(201);
    return res.body.data.appointmentId as string;
  };

  it('AC-F014-01: a patient reschedules beyond the cutoff; history records old and new start', async () => {
    const day = await futureDate(15); const id = await bookAt(day, '09:00');
    const res = await request(app).patch(`/api/v1/appointments/${id}/reschedule`).set('Cookie', pa).send({ startDatetime: await at(day, '14:00') });
    expect(res.status).toBe(200);
    const h = await prisma.appointmentHistory.findMany({ where: { appointmentId: id }, orderBy: { createdAt: 'asc' } });
    expect(h.map((x) => x.action)).toEqual(['CREATED', 'RESCHEDULED']);
    expect(h[1].oldStart?.toISOString()).toBe(await at(day, '09:00'));
  });

  it('AC-F014-01: a failed reschedule (target booked) leaves the original untouched', async () => {
    const day = await futureDate(16); const a = await bookAt(day, '09:00'); await bookAt(day, '10:00', pb);
    const res = await request(app).patch(`/api/v1/appointments/${a}/reschedule`).set('Cookie', pa).send({ startDatetime: await at(day, '10:00') });
    expect(res.status).toBe(409);
    expect((await prisma.appointment.findUniqueOrThrow({ where: { appointmentId: a } })).startDatetime.toISOString()).toBe(await at(day, '09:00'));
  });

  it('AC-F014-02: after the cutoff a patient gets 422 CUTOFF_EXCEEDED; admin needs a reason then succeeds with ADMIN_OVERRIDE', async () => {
    const day = await futureDate(20); const id = await bookAt(day, '09:00');
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { appointmentId: id } });
    // Move the appointment inside the cutoff window directly in the DB (test setup only).
    const soon = new Date(Date.now() + 60 * 60_000);
    await prisma.appointment.update({ where: { appointmentId: id }, data: { startDatetime: soon, endDatetime: new Date(soon.getTime() + appt.durationMinutesSnapshot * 60_000) } });
    const denied = await request(app).patch(`/api/v1/appointments/${id}/cancel`).set('Cookie', pa).send({});
    expect(denied.status).toBe(422); expect(denied.body.error.code).toBe('CUTOFF_EXCEEDED');
    const noReason = await request(app).patch(`/api/v1/appointments/${id}/cancel`).set('Cookie', admin).send({});
    expect(noReason.status).toBe(422); expect(noReason.body.error.code).toBe('OVERRIDE_REASON_REQUIRED');
    const ok = await request(app).patch(`/api/v1/appointments/${id}/cancel`).set('Cookie', admin).send({ overrideReason: 'Patient called, emergency' });
    expect(ok.status).toBe(200); expect(ok.body.data.status).toBe('CANCELLED');
    expect((await prisma.appointmentHistory.findMany({ where: { appointmentId: id } })).some((h) => h.action === 'ADMIN_OVERRIDE' && h.reason === 'Patient called, emergency')).toBe(true);
  });

  it('a cancelled slot can be booked again', async () => {
    const day = await futureDate(22); const id = await bookAt(day, '09:00');
    expect((await request(app).patch(`/api/v1/appointments/${id}/cancel`).set('Cookie', pa).send({})).status).toBe(200);
    await bookAt(day, '09:00', pb);
  });

  it('AC-F015: status update needs a started appointment; only CONFIRMED may move; terminal is final', async () => {
    const day = await futureDate(25); const id = await bookAt(day, '09:00');
    expect((await request(app).patch(`/api/v1/appointments/${id}/status`).set('Cookie', doc).send({ status: 'COMPLETED' })).body.error.code).toBe('APPOINTMENT_NOT_STARTED');
    const past = new Date(Date.now() - 60 * 60_000);
    await prisma.appointment.update({ where: { appointmentId: id }, data: { startDatetime: past, endDatetime: new Date(past.getTime() + 30 * 60_000) } });
    expect((await request(app).patch(`/api/v1/appointments/${id}/status`).set('Cookie', pa).send({ status: 'COMPLETED' })).status).toBe(403);
    const done = await request(app).patch(`/api/v1/appointments/${id}/status`).set('Cookie', doc).send({ status: 'COMPLETED' });
    expect(done.status).toBe(200);
    const again = await request(app).patch(`/api/v1/appointments/${id}/status`).set('Cookie', admin).send({ status: 'NO_SHOW' });
    expect(again.status).toBe(422); expect(again.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('NFR-014: editing the service afterwards does not change the appointment snapshot', async () => {
    const day = await futureDate(27); const id = await bookAt(day, '09:00');
    await prisma.medicalService.update({ where: { serviceId: f.serviceId }, data: { serviceName: `Renamed ${f.tag}`, durationMinutes: 60 } });
    const row = await prisma.appointment.findUniqueOrThrow({ where: { appointmentId: id } });
    expect(row.serviceNameSnapshot).toBe(`Svc ${f.tag}`);
    expect(row.durationMinutesSnapshot).toBe(30);
  });
});
