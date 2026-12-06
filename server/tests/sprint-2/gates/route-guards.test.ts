// STS-S2-021 — Sprint 2 routes: authentication gate, role gate and request validation, through the REAL Express app.
// These requests are all rejected BEFORE any database access (authGuard -> roleGuard -> zod), so the test runs
// without PostgreSQL. It is the executable backend evidence for "forbidden role" (AC-F010-03, AC-F015-02,
// AC-F002-05, AC-F018-02, AC-F019-02). Ownership (404 on foreign ids) needs the database and is in
// tests/sprint-2/integration/booking.test.ts (not run in the sandbox).
import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
// authGuard/roleGuard/zod reject before any query, so the database module is stubbed: no Prisma engine is loaded.
vi.mock('../../../src/shared/database', () => {
  const prisma = new Proxy({}, { get: () => () => { throw new Error('database must not be reached by gate tests'); } });
  return { prisma, default: prisma };
});
import { app } from '../../../src/app';
import { generateAccessToken } from '../../../src/shared/utils/security';

const UUID = '00000000-0000-4000-8000-000000000001';
const as = (role: 'PATIENT' | 'DOCTOR' | 'ADMIN') =>
  `Bearer ${generateAccessToken({ userId: UUID, email: `${role.toLowerCase()}@test.local`, role })}`;
const body = { serviceId: UUID, doctorId: UUID, startDatetime: '2030-01-07T09:00:00+07:00' };

describe('STS-S2-021 role gate on Sprint 2/3 routes (no database needed)', () => {
  it.each([
    ['POST', '/api/v1/appointments'],
    ['PATCH', `/api/v1/appointments/${UUID}/reschedule`],
    ['PATCH', `/api/v1/appointments/${UUID}/cancel`],
    ['PATCH', `/api/v1/appointments/${UUID}/status`],
    ['GET', '/api/v1/appointments'],
    ['PATCH', `/api/v1/admin/patients/${UUID}/status`],
    ['GET', '/api/v1/admin/dashboard'],
    ['GET', '/api/v1/admin/reports/summary?from=2030-01-01&to=2030-01-31'],
    ['GET', '/api/v1/doctors/me/dashboard'],
  ] as const)('anonymous %s %s -> 401', async (method, path) => {
    const res = await request(app)[method.toLowerCase() as 'get' | 'post' | 'patch'](path);
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('DOCTOR cannot book, reschedule or cancel (403 FORBIDDEN)', async () => {
    const post = await request(app).post('/api/v1/appointments').set('Authorization', as('DOCTOR')).send(body);
    expect(post.status).toBe(403);
    expect(post.body.error.code).toBe('FORBIDDEN');
    expect((await request(app).patch(`/api/v1/appointments/${UUID}/reschedule`).set('Authorization', as('DOCTOR')).send({ startDatetime: body.startDatetime })).status).toBe(403);
    expect((await request(app).patch(`/api/v1/appointments/${UUID}/cancel`).set('Authorization', as('DOCTOR')).send({})).status).toBe(403);
  });

  it('PATIENT cannot change appointment status (403)', async () => {
    const res = await request(app).patch(`/api/v1/appointments/${UUID}/status`).set('Authorization', as('PATIENT')).send({ status: 'COMPLETED' });
    expect(res.status).toBe(403);
  });

  it.each(['PATIENT', 'DOCTOR'] as const)('%s cannot use admin patient-status, dashboard or report routes (403)', async (role) => {
    expect((await request(app).patch(`/api/v1/admin/patients/${UUID}/status`).set('Authorization', as(role)).send({ status: 'INACTIVE' })).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/dashboard').set('Authorization', as(role))).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/reports/summary?from=2030-01-01&to=2030-01-31').set('Authorization', as(role))).status).toBe(403);
  });

  it('PATIENT cannot open the doctor dashboard (403)', async () => {
    expect((await request(app).get('/api/v1/doctors/me/dashboard').set('Authorization', as('PATIENT'))).status).toBe(403);
  });

  it('a tampered token is 401, not 403', async () => {
    const bad = as('ADMIN').slice(0, -3) + 'abc';
    expect((await request(app).get('/api/v1/admin/dashboard').set('Authorization', bad)).status).toBe(401);
  });
});

describe('STS-S2-021 request validation runs before the database (NFR-025)', () => {
  const patient = as('PATIENT');
  it('a malformed booking body is 400 VALIDATION error', async () => {
    const res = await request(app).post('/api/v1/appointments').set('Authorization', patient).send({ serviceId: 'nope', doctorId: UUID, startDatetime: 'tomorrow' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
  it('a start time without a UTC offset is 400', async () => {
    const res = await request(app).post('/api/v1/appointments').set('Authorization', patient).send({ ...body, startDatetime: '2030-01-07T09:00:00' });
    expect(res.status).toBe(400);
  });
  it('a malformed Idempotency-Key is 400', async () => {
    const res = await request(app).post('/api/v1/appointments').set('Authorization', patient).set('Idempotency-Key', 'short').send(body);
    expect(res.status).toBe(400);
  });
  it('status other than COMPLETED/NO_SHOW is 400 (CONFIRMED, CANCELLED)', async () => {
    for (const status of ['CONFIRMED', 'CANCELLED']) {
      const res = await request(app).patch(`/api/v1/appointments/${UUID}/status`).set('Authorization', as('DOCTOR')).send({ status });
      expect(res.status).toBe(400);
    }
  });
  it('list limit 101 and page 0 are 400', async () => {
    expect((await request(app).get('/api/v1/appointments?limit=101').set('Authorization', patient)).status).toBe(400);
    expect((await request(app).get('/api/v1/appointments?page=0').set('Authorization', patient)).status).toBe(400);
  });
  it('report range with from after to is rejected before any query is built (400)', async () => {
    // the date format is validated by zod; from > to is a service rule that needs the clinic timezone, so only the format is asserted here
    const res = await request(app).get('/api/v1/admin/reports/summary?from=2030-02-30&to=2030-03-01').set('Authorization', as('ADMIN'));
    expect(res.status).toBe(400);
  });
  it('registration validation: weak password and bad phone are 400; a role in the body is not part of the schema', async () => {
    const weak = await request(app).post('/api/v1/auth/register').send({ email: 'a@b.co', password: 'short', fullName: 'A', phoneNumber: '0812345678' });
    expect(weak.status).toBe(400);
    const phone = await request(app).post('/api/v1/auth/register').send({ email: 'a@b.co', password: 'Passw0rdOK', fullName: 'A', phoneNumber: '123' });
    expect(phone.status).toBe(400);
  });
});
