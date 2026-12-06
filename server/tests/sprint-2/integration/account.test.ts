// STS-S2-018, STS-S2-019 — register, change password, admin patient status (run by the team on PostgreSQL 16, 5 Dec 2026: 29/29; see Deliverable 2 section E2)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../../src/shared/database';
import { app, createFixture, destroyFixture, login, request, PASSWORD, type Fixture } from './fixtures';

describe('Account features (F-001 ext., F-002 ext.)', () => {
  let f: Fixture; let admin: string[];
  const email = `reg-${Date.now()}@test.local`;
  beforeAll(async () => { f = await createFixture(); admin = await login('admin@appointly.local'); });
  afterAll(async () => {
    const u = await prisma.user.findUnique({ where: { email } });
    if (u) { await prisma.patient.deleteMany({ where: { userId: u.userId } }); await prisma.user.delete({ where: { userId: u.userId } }); }
    await destroyFixture(f); await prisma.$disconnect();
  });

  it('AC-F001-05: registration creates an ACTIVE PATIENT; role in the body is ignored', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({ email, password: 'Passw0rdOK', fullName: 'Reg Test', phoneNumber: '0811111111', role: 'ADMIN' });
    expect(res.status).toBe(201);
    expect(res.body.data.role).toBe('PATIENT');
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).accountStatus).toBe('ACTIVE');
  });
  it('AC-F001-06: duplicate email is 409; weak password is 400', async () => {
    expect((await request(app).post('/api/v1/auth/register').send({ email, password: 'Passw0rdOK', fullName: 'X', phoneNumber: '0811111111' })).status).toBe(409);
    expect((await request(app).post('/api/v1/auth/register').send({ email: `w-${email}`, password: 'short', fullName: 'X', phoneNumber: '0811111111' })).status).toBe(400);
  });
  it('AC-F001-07/08: change password needs the current one; afterwards only the new one logs in', async () => {
    const cookies = await login(email, 'Passw0rdOK');
    expect((await request(app).patch('/api/v1/auth/password').set('Cookie', cookies).send({ currentPassword: 'wrong-Pass1', newPassword: 'NewPassw0rd1' })).status).toBe(422);
    expect((await request(app).patch('/api/v1/auth/password').set('Cookie', cookies).send({ currentPassword: 'Passw0rdOK', newPassword: 'NewPassw0rd1' })).status).toBe(200);
    expect((await request(app).post('/api/v1/auth/login').send({ email, password: 'Passw0rdOK' })).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/login').send({ email, password: 'NewPassw0rd1' })).status).toBe(200);
  });
  it('AC-F002-04/05: an admin deactivates a patient (login blocked, audited) and reactivates; a patient cannot use the route', async () => {
    const patientCookies = await login(f.patientA.email);
    expect((await request(app).patch(`/api/v1/admin/patients/${f.patientA.patientId}/status`).set('Cookie', patientCookies).send({ status: 'INACTIVE' })).status).toBe(403);
    expect((await request(app).patch(`/api/v1/admin/patients/${f.patientA.patientId}/status`).set('Cookie', admin).send({ status: 'INACTIVE' })).status).toBe(200);
    const blocked = await request(app).post('/api/v1/auth/login').send({ email: f.patientA.email, password: PASSWORD });
    expect(blocked.status).toBe(403); expect(blocked.body.error.code).toBe('ACCOUNT_INACTIVE');
    expect(await prisma.auditLog.count({ where: { entityId: f.patientA.patientId, actionType: 'PATIENT_STATUS_UPDATED' } })).toBe(1);
    expect((await request(app).patch(`/api/v1/admin/patients/${f.patientA.patientId}/status`).set('Cookie', admin).send({ status: 'ACTIVE' })).status).toBe(200);
    expect((await request(app).post('/api/v1/auth/login').send({ email: f.patientA.email, password: PASSWORD })).status).toBe(200);
  });
});
