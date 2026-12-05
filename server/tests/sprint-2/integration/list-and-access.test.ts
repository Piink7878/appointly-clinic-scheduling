// AC-F013-01 (list scoping, filters, pagination, scope) and AC-F015-02 (unassigned doctor -> 404).
// Added after the PR #46 review. STATUS: written, NOT RUN in the authoring sandbox (no Prisma engine);
// the team must run it on PostgreSQL 16: npx vitest run tests/sprint-2/integration/list-and-access.test.ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../../src/shared/database';
import { app, at, createFixture, destroyFixture, futureDate, key, login, request, type Fixture } from './fixtures';

describe('Appointment list and access (F-013, F-015)', () => {
  let f: Fixture; let pa: string[]; let pb: string[]; let admin: string[]; let doc: string[]; let doc2: string[];
  const ids = { a1: '', a2: '', a3: '', b1: '' };

  const bookAt = async (date: string, hhmm: string, cookies: string[]) => {
    const res = await request(app).post('/api/v1/appointments').set('Cookie', cookies).set('Idempotency-Key', key())
      .send({ serviceId: f.serviceId, doctorId: f.doctorId, startDatetime: await at(date, hhmm) });
    expect(res.status).toBe(201);
    return res.body.data.appointmentId as string;
  };
  const list = (cookies: string[], qs = '') => request(app).get(`/api/v1/appointments${qs}`).set('Cookie', cookies);
  const idsOf = (res: { body: { data: { items: { appointmentId: string }[] } } }) => res.body.data.items.map((i) => i.appointmentId);

  beforeAll(async () => {
    f = await createFixture();
    [pa, pb, admin, doc, doc2] = await Promise.all([
      login(f.patientA.email), login(f.patientB.email), login('admin@appointly.local'), login(f.doctorEmail), login(`${f.tag}-doc2@test.local`),
    ]);
    // Three upcoming bookings for patient A (distinct days), one for patient B; one A booking becomes CANCELLED.
    ids.a1 = await bookAt(await futureDate(30), '09:00', pa);
    ids.a2 = await bookAt(await futureDate(31), '09:00', pa);
    ids.a3 = await bookAt(await futureDate(32), '09:00', pa);
    ids.b1 = await bookAt(await futureDate(33), '09:00', pb);
    expect((await request(app).patch(`/api/v1/appointments/${ids.a3}/cancel`).set('Cookie', pa).send({})).status).toBe(200);
    // A past COMPLETED appointment for patient A, inserted directly (the API rejects past bookings).
    const start = new Date(Date.now() - 3 * 24 * 3600_000); const end = new Date(start.getTime() + 30 * 60_000);
    await prisma.appointment.create({ data: {
      patientId: f.patientA.patientId, doctorId: f.doctorId, serviceId: f.serviceId, startDatetime: start, endDatetime: end,
      serviceNameSnapshot: 'Past visit', durationMinutesSnapshot: 30, status: 'COMPLETED', idempotencyKey: key(), createdBy: f.patientA.userId,
    } });
  });
  afterAll(async () => { await destroyFixture(f); await prisma.$disconnect(); });

  it('AC-F013-01: a patient sees only their own appointments (never the other patient\'s)', async () => {
    const res = await list(pa, '?limit=100');
    expect(res.status).toBe(200);
    const got = idsOf(res);
    expect(got).toEqual(expect.arrayContaining([ids.a1, ids.a2, ids.a3]));
    expect(got).not.toContain(ids.b1);
    expect(res.body.data.total).toBe(4); // a1, a2, a3 (cancelled) + 1 past
  });

  it('AC-F013-01: a doctor sees only appointments assigned to them; the other doctor sees none of them', async () => {
    const mine = await list(doc, '?limit=100');
    expect(mine.status).toBe(200);
    expect(idsOf(mine)).toEqual(expect.arrayContaining([ids.a1, ids.b1]));
    const other = await list(doc2, '?limit=100');
    expect(other.status).toBe(200);
    expect(other.body.data.total).toBe(0);
  });

  it('AC-F013-01: admin can filter by doctorId and patientId', async () => {
    const byDoctor = await list(admin, `?doctorId=${f.doctorId}&limit=100`);
    expect(byDoctor.body.data.total).toBe(5);
    const byPatient = await list(admin, `?doctorId=${f.doctorId}&patientId=${f.patientB.patientId}&limit=100`);
    expect(idsOf(byPatient)).toEqual([ids.b1]);
    const byOtherDoctor = await list(admin, `?doctorId=${f.otherDoctorId}&limit=100`);
    expect(byOtherDoctor.body.data.total).toBe(0);
  });

  it('AC-F013-01: status filter returns only that status', async () => {
    const cancelled = await list(pa, '?status=CANCELLED');
    expect(idsOf(cancelled)).toEqual([ids.a3]);
    const completed = await list(pa, '?status=COMPLETED');
    expect(completed.body.data.total).toBe(1);
  });

  it('AC-F013-01: from/to filter is inclusive of the clinic-local end date', async () => {
    const d1 = await futureDate(30);
    const one = await list(pa, `?from=${d1}&to=${d1}`);
    expect(idsOf(one)).toEqual([ids.a1]);
    const two = await list(pa, `?from=${d1}&to=${await futureDate(31)}`);
    expect(idsOf(two).sort()).toEqual([ids.a1, ids.a2].sort());
  });

  it('AC-F013-01: scope=upcoming excludes the past row; scope=past returns only it', async () => {
    const up = await list(pa, '?scope=upcoming&limit=100');
    expect(up.body.data.total).toBe(3);
    const past = await list(pa, '?scope=past&limit=100');
    expect(past.body.data.total).toBe(1);
    expect(past.body.data.items[0].status).toBe('COMPLETED');
  });

  it('AC-F013-01: pagination returns page/limit/total and non-overlapping pages in start order', async () => {
    const p1 = await list(pa, '?scope=upcoming&limit=2&page=1');
    const p2 = await list(pa, '?scope=upcoming&limit=2&page=2');
    expect(p1.body.data).toMatchObject({ page: 1, limit: 2, total: 3 });
    expect(p2.body.data).toMatchObject({ page: 2, limit: 2, total: 3 });
    expect(p1.body.data.items).toHaveLength(2);
    expect(p2.body.data.items).toHaveLength(1);
    expect(idsOf(p1)).toEqual([ids.a1, ids.a2]);
    expect(idsOf(p2)).toEqual([ids.a3]);
    const beyond = await list(pa, '?scope=upcoming&limit=2&page=3');
    expect(beyond.body.data.items).toHaveLength(0);
  });

  it('AC-F013-01: invalid query parameters are rejected with 400', async () => {
    expect((await list(pa, '?limit=1000')).status).toBe(400);
    expect((await list(pa, '?status=NOPE')).status).toBe(400);
  });

  it('AC-F015-02: a doctor not assigned to the appointment gets 404 on detail, history and status update', async () => {
    expect((await request(app).get(`/api/v1/appointments/${ids.a1}`).set('Cookie', doc2)).status).toBe(404);
    expect((await request(app).get(`/api/v1/appointments/${ids.a1}/history`).set('Cookie', doc2)).status).toBe(404);
    const patch = await request(app).patch(`/api/v1/appointments/${ids.a1}/status`).set('Cookie', doc2).send({ status: 'COMPLETED' });
    expect(patch.status).toBe(404);
    // and the appointment was not changed
    expect((await prisma.appointment.findUniqueOrThrow({ where: { appointmentId: ids.a1 } })).status).toBe('CONFIRMED');
  });

  it('AC-F015-02: the assigned doctor can read the same appointment (control case)', async () => {
    expect((await request(app).get(`/api/v1/appointments/${ids.a1}`).set('Cookie', doc)).status).toBe(200);
  });
});
