// STS-S2-012 — concurrent booking and idempotency (run by the team on PostgreSQL 16, 5 Dec 2026: 29/29; see Deliverable 2 section E2)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../../src/shared/database';
import { app, at, createFixture, destroyFixture, futureDate, key, login, request, type Fixture } from './fixtures';

describe('Concurrency and idempotency (F-010, NFR-011, NFR-017, NFR-018)', () => {
  let f: Fixture; let pa: string[]; let pb: string[]; let day: string;
  beforeAll(async () => { f = await createFixture(); pa = await login(f.patientA.email); pb = await login(f.patientB.email); day = await futureDate(12); });
  afterAll(async () => { await destroyFixture(f); await prisma.$disconnect(); });

  const post = (cookies: string[], start: string, k: string) =>
    request(app).post('/api/v1/appointments').set('Cookie', cookies).set('Idempotency-Key', k).send({ serviceId: f.serviceId, doctorId: f.doctorId, startDatetime: start });

  it('AC-F011-01: 10 parallel requests for one slot produce exactly one booking and nine 409s', async () => {
    const start = await at(day, '09:00');
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => post(i % 2 ? pa : pb, start, key())));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409 && r.body.error.code === 'SLOT_UNAVAILABLE')).toHaveLength(9);
    expect(await prisma.appointment.count({ where: { doctorId: f.doctorId, startDatetime: new Date(start), status: 'CONFIRMED' } })).toBe(1);
  });

  it('AC-F011-03: replaying the same key returns 200 and the same appointment, no second row', async () => {
    const start = await at(day, '10:00'); const k = key();
    const first = await post(pa, start, k);
    const replay = await post(pa, start, k);
    expect(first.status).toBe(201);
    expect(replay.status).toBe(200);
    expect(replay.body.data.appointmentId).toBe(first.body.data.appointmentId);
    expect(await prisma.appointment.count({ where: { doctorId: f.doctorId, startDatetime: new Date(start) } })).toBe(1);
  });

  it('the same key with a different slot is 422 IDEMPOTENCY_KEY_REUSED', async () => {
    const k = key();
    expect((await post(pa, await at(day, '11:00'), k)).status).toBe(201);
    const res = await post(pa, await at(day, '11:30'), k);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
  });
});
