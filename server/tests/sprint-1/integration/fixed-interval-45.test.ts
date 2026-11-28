// ==============================================================================
// Appointly Server — 45-minute fixed start interval contract tests (MNT-LAB7-01)
// ==============================================================================

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../../../src/app';
import { prisma } from '../../../src/shared/database';
import { cookiesOf } from '../../helpers';

describe('45-minute fixed start interval (STS-S1-010)', () => {
  const validPassword = 'ChangeMe123!';
  let adminCookies: string[];
  let doctorCookies: string[];
  let patientCookies: string[];
  let adminUserId: string;
  let original: Awaited<ReturnType<typeof prisma.clinicSetting.findFirstOrThrow>>;
  let startedAt: Date;

  const patchAsAdmin = (body: object) =>
    request(app).patch('/api/v1/admin/settings').set('Cookie', adminCookies).send(body);

  beforeAll(async () => {
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@appointly.local', password: validPassword });
    expect(adminLogin.status).toBe(200);
    adminCookies = cookiesOf(adminLogin);
    adminUserId = adminLogin.body.data.userId;

    const doctorLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'doctor@appointly.local', password: validPassword });
    expect(doctorLogin.status).toBe(200);
    doctorCookies = cookiesOf(doctorLogin);

    const patientLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'patient.arisa@appointly.local', password: validPassword });
    expect(patientLogin.status).toBe(200);
    patientCookies = cookiesOf(patientLogin);

    original = await prisma.clinicSetting.findFirstOrThrow();
    startedAt = new Date();
  });

  beforeEach(async () => {
    await prisma.clinicSetting.update({
      where: { settingId: original.settingId },
      data: {
        clinicName: original.clinicName,
        timezone: original.timezone,
        fixedStartIntervalMinutes: 15,
        cancellationCutoffHours: original.cancellationCutoffHours,
        reminderLeadHours: original.reminderLeadHours,
      },
    });
  });

  afterAll(async () => {
    if (!original) return;

    await prisma.clinicSetting.update({
      where: { settingId: original.settingId },
      data: {
        clinicName: original.clinicName,
        timezone: original.timezone,
        fixedStartIntervalMinutes: original.fixedStartIntervalMinutes,
        cancellationCutoffHours: original.cancellationCutoffHours,
        reminderLeadHours: original.reminderLeadHours,
      },
    });
    await prisma.auditLog.deleteMany({
      where: {
        entityId: original.settingId,
        actionType: 'CLINIC_SETTINGS_UPDATED',
        createdAt: { gte: startedAt },
      },
    });
  });

  it('R1: ADMIN sets 45, persists it, and public GET returns 45', async () => {
    const patch = await patchAsAdmin({ fixedStartIntervalMinutes: 45 });
    expect(patch.status).toBe(200);
    expect(patch.body.data.fixedStartIntervalMinutes).toBe(45);

    expect((await prisma.clinicSetting.findUniqueOrThrow({ where: { settingId: original.settingId } })).fixedStartIntervalMinutes).toBe(45);

    const publicResponse = await request(app).get('/api/v1/settings/public');
    expect(publicResponse.status).toBe(200);
    expect(publicResponse.body.data.fixedStartIntervalMinutes).toBe(45);
  });

  it('R2: accepts numeric-string "45" and persists it as number 45', async () => {
    const response = await patchAsAdmin({ fixedStartIntervalMinutes: '45' });
    expect(response.status).toBe(200);
    expect(response.body.data.fixedStartIntervalMinutes).toBe(45);
    expect(typeof response.body.data.fixedStartIntervalMinutes).toBe('number');
    expect((await prisma.clinicSetting.findUniqueOrThrow({ where: { settingId: original.settingId } })).fixedStartIntervalMinutes).toBe(45);
  });

  it('R3: records the previous/current interval and changed field in the admin audit row', async () => {
    const response = await patchAsAdmin({ fixedStartIntervalMinutes: 45 });
    expect(response.status).toBe(200);

    const audit = await prisma.auditLog.findFirst({
      where: {
        entityId: original.settingId,
        userId: adminUserId,
        actionType: 'CLINIC_SETTINGS_UPDATED',
        createdAt: { gte: startedAt },
      },
      orderBy: { createdAt: 'desc' },
    });
    expect(audit).not.toBeNull();
    expect(audit?.details).toMatchObject({
      updatedFields: ['fixedStartIntervalMinutes'],
      previous: { fixedStartIntervalMinutes: 15 },
      current: { fixedStartIntervalMinutes: 45 },
    });
  });

  it('R4: allows 45 at the database level without going through API validation', async () => {
    await expect(
      prisma.clinicSetting.update({
        where: { settingId: original.settingId },
        data: { fixedStartIntervalMinutes: 45 },
      })
    ).resolves.toMatchObject({ fixedStartIntervalMinutes: 45 });
  });

  it.each([44, 46, 61, 4.5, 0, 7, -45, 'abc'])('P1: rejects unsupported interval %s and leaves the row unchanged', async (value) => {
    const response = await patchAsAdmin({ fixedStartIntervalMinutes: value });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect((await prisma.clinicSetting.findUniqueOrThrow({ where: { settingId: original.settingId } })).fixedStartIntervalMinutes).toBe(15);
  });

  it.each([5, 10, 15, 20, 30, 60])('P2: continues to accept the existing interval %s', async (value) => {
    const response = await patchAsAdmin({ fixedStartIntervalMinutes: value });
    expect(response.status).toBe(200);
    expect(response.body.data.fixedStartIntervalMinutes).toBe(value);
    expect((await prisma.clinicSetting.findUniqueOrThrow({ where: { settingId: original.settingId } })).fixedStartIntervalMinutes).toBe(value);
  });

  it('P3: continues to reject unsupported value 7 at the database level', async () => {
    await expect(
      prisma.clinicSetting.update({
        where: { settingId: original.settingId },
        data: { fixedStartIntervalMinutes: 7 },
      })
    ).rejects.toThrow();
    expect((await prisma.clinicSetting.findUniqueOrThrow({ where: { settingId: original.settingId } })).fixedStartIntervalMinutes).toBe(15);
  });

  it('P4: rejects DOCTOR and PATIENT with 403, anonymous with 401, and preserves the setting', async () => {
    const doctor = await request(app)
      .patch('/api/v1/admin/settings')
      .set('Cookie', doctorCookies)
      .send({ fixedStartIntervalMinutes: 45 });
    const patient = await request(app)
      .patch('/api/v1/admin/settings')
      .set('Cookie', patientCookies)
      .send({ fixedStartIntervalMinutes: 45 });
    const anonymous = await request(app).patch('/api/v1/admin/settings').send({ fixedStartIntervalMinutes: 45 });

    expect(doctor.status).toBe(403);
    expect(patient.status).toBe(403);
    expect(anonymous.status).toBe(401);
    expect((await prisma.clinicSetting.findUniqueOrThrow({ where: { settingId: original.settingId } })).fixedStartIntervalMinutes).toBe(15);
  });

  it('R5: changing the interval does not change other clinic settings', async () => {
    const response = await patchAsAdmin({ fixedStartIntervalMinutes: 45 });
    expect(response.status).toBe(200);

    const setting = await prisma.clinicSetting.findUniqueOrThrow({ where: { settingId: original.settingId } });
    expect(setting).toMatchObject({
      clinicName: original.clinicName,
      timezone: original.timezone,
      fixedStartIntervalMinutes: 45,
      cancellationCutoffHours: original.cancellationCutoffHours,
      reminderLeadHours: original.reminderLeadHours,
    });
  });
});
