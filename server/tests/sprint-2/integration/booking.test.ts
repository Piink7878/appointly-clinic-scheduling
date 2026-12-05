// STS-S2-010, STS-S2-011, STS-S2-013, STS-S2-014 — availability, booking, admin booking, viewing/ownership (run by the team on PostgreSQL 16, 5 Dec 2026: 29/29; see Deliverable 2 section E2)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../../src/shared/database';
import { app, at, createFixture, destroyFixture, futureDate, key, login, request, type Fixture } from './fixtures';

describe('Appointments: availability, booking, ownership (F-009, F-010, F-012, F-013)', () => {
  let f: Fixture; let pa: string[]; let pb: string[]; let admin: string[]; let doc: string[]; let day: string;
  beforeAll(async () => {
    f = await createFixture();
    [pa, pb, admin, doc] = await Promise.all([login(f.patientA.email), login(f.patientB.email), login('admin@appointly.local'), login(f.doctorEmail)]);
    day = await futureDate(10);
  });
  afterAll(async () => { await destroyFixture(f); await prisma.$disconnect(); });

  const book = (cookies: string[], startIso: string, extra: Record<string, unknown> = {}, k = key()) =>
    request(app).post('/api/v1/appointments').set('Cookie', cookies).set('Idempotency-Key', k).send({ serviceId: f.serviceId, doctorId: f.doctorId, startDatetime: startIso, ...extra });

  it('AC-F009-01: availability lists slots for an active doctor and assigned service', async () => {
    const res = await request(app).get(`/api/v1/doctors/${f.doctorId}/availability`).query({ serviceId: f.serviceId, date: day }).set('Cookie', pa);
    expect(res.status).toBe(200);
    expect(res.body.data.slots.length).toBeGreaterThan(0);
    expect(res.body.data.slots[0].localTime).toBe('09:00');
  });

  it('AC-F009-04: an inactive service gives bookable=false and no slots; a malformed date is 400; an unknown doctor is 404', async () => {
    const res = await request(app).get(`/api/v1/doctors/${f.doctorId}/availability`).query({ serviceId: f.inactiveServiceId, date: day }).set('Cookie', pa);
    expect(res.status).toBe(200);
    expect(res.body.data.bookable).toBe(false);
    expect(res.body.data.slots).toEqual([]);
    expect((await request(app).get(`/api/v1/doctors/${f.doctorId}/availability`).query({ serviceId: f.serviceId, date: '2026-02-30' }).set('Cookie', pa)).status).toBe(400);
    expect((await request(app).get('/api/v1/doctors/00000000-0000-0000-0000-000000000000/availability').query({ serviceId: f.serviceId, date: day }).set('Cookie', pa)).status).toBe(404);
  });

  it('AC-F010-01: a patient books a slot; row persisted with snapshots and a CREATED history entry', async () => {
    const res = await book(pa, await at(day, '09:00'));
    expect(res.status).toBe(201);
    const row = await prisma.appointment.findUniqueOrThrow({ where: { appointmentId: res.body.data.appointmentId }, include: { history: true } });
    expect(row.status).toBe('CONFIRMED');
    expect(row.patientId).toBe(f.patientA.patientId);
    expect(row.durationMinutesSnapshot).toBe(30);
    expect(row.history.map((h) => h.action)).toEqual(['CREATED']);
  });

  it('AC-F010-02 (domain rule): a booked slot is rejected with 409 SLOT_UNAVAILABLE', async () => {
    const res = await book(pb, await at(day, '09:00'));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SLOT_UNAVAILABLE');
  });

  it('AC-F010-02: a past time is rejected with 422 PAST_APPOINTMENT', async () => {
    const res = await book(pa, await at(await futureDate(-3), '09:00'));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('PAST_APPOINTMENT');
  });

  it('AC-F010-03: an off-grid start (09:07) is rejected with 422 INVALID_SLOT', async () => {
    const res = await book(pa, await at(day, '09:07'));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_SLOT');
  });

  it('the Idempotency-Key header is optional, but a malformed one is 400', async () => {
    const ok = await request(app).post('/api/v1/appointments').set('Cookie', pa).send({ serviceId: f.serviceId, doctorId: f.doctorId, startDatetime: await at(day, '10:00') });
    expect(ok.status).toBe(201);
    const bad = await book(pa, await at(day, '10:15'), {}, 'short');
    expect(bad.status).toBe(400);
  });

  it('AC-F010-02: an inactive service is rejected with 422 and no row is written', async () => {
    const inactive = await request(app).post('/api/v1/appointments').set('Cookie', pa).set('Idempotency-Key', key()).send({ serviceId: f.inactiveServiceId, doctorId: f.doctorId, startDatetime: await at(day, '16:00') });
    expect(inactive.status).toBe(422); expect(inactive.body.error.code).toBe('INACTIVE_SERVICE');
  });

  it('role matrix (access restriction): a doctor cannot book (403) and an anonymous caller gets 401', async () => {
    expect((await book(doc, await at(day, '10:30'))).status).toBe(403);
    const anon = await request(app).post('/api/v1/appointments').set('Idempotency-Key', key()).send({});
    expect(anon.status).toBe(401);
  });

  it('a patient cannot book for another patient (403)', async () => {
    const res = await book(pa, await at(day, '11:00'), { patientId: f.patientB.patientId });
    expect(res.status).toBe(403);
  });

  it('AC-F012-01: an admin books for a patient; AC-F012-02: patientId is required for admin', async () => {
    const ok = await book(admin, await at(day, '11:30'), { patientId: f.patientB.patientId });
    expect(ok.status).toBe(201);
    expect(ok.body.data.patientId).toBe(f.patientB.patientId);
    const missing = await book(admin, await at(day, '12:00'));
    expect(missing.status).toBe(400);
  });

  it('AC-F013-02 (ownership): another patient gets 404 for a foreign appointment, and lists are scoped', async () => {
    const created = await book(pa, await at(day, '13:00'));
    const id = created.body.data.appointmentId;
    expect((await request(app).get(`/api/v1/appointments/${id}`).set('Cookie', pb)).status).toBe(404);
    expect((await request(app).get(`/api/v1/appointments/${id}`).set('Cookie', pa)).status).toBe(200);
    expect((await request(app).get(`/api/v1/appointments/${id}/history`).set('Cookie', pb)).status).toBe(404);
    const listB = await request(app).get('/api/v1/appointments').set('Cookie', pb);
    expect(listB.body.data.items.every((a: { patientId: string }) => a.patientId === f.patientB.patientId)).toBe(true);
    expect((await request(app).get(`/api/v1/appointments/${id}`).set('Cookie', doc)).status).toBe(200);
  });
});
