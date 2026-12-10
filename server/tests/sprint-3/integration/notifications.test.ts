import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../../src/shared/database';
import { PrismaNotificationRepository } from '../../../src/modules/notifications/worker';
import { at, createFixture, destroyFixture, futureDate, key, login, request, app, type Fixture } from '../../sprint-2/integration/fixtures';

describe('Notification outbox and patient inbox (F-016, F-017)', () => {
  let fixture: Fixture;
  let patient: string[];
  let otherPatient: string[];

  beforeAll(async () => {
    fixture = await createFixture();
    [patient, otherPatient] = await Promise.all([
      login(fixture.patientA.email),
      login(fixture.patientB.email),
    ]);
  });

  afterAll(async () => {
    if (fixture) await destroyFixture(fixture);
    await prisma.$disconnect();
  });

  const bookAppointment = async (date: string, time: string, idempotencyKey = key(), expectedStatus = 201): Promise<string> => {
    const response = await request(app)
      .post('/api/v1/appointments')
      .set('Cookie', patient)
      .set('Idempotency-Key', idempotencyKey)
      .send({
        serviceId: fixture.serviceId,
        doctorId: fixture.doctorId,
        startDatetime: await at(date, time),
      });
    expect(response.status).toBe(expectedStatus);
    return response.body.data.appointmentId as string;
  };

  it('enqueues transactional notifications for booking, reschedule, and cancellation and scopes the inbox to its owner', async () => {
    const date = await futureDate(12);
    const idempotencyKey = key();
    const appointmentId = await bookAppointment(date, '09:00', idempotencyKey);
    expect(await bookAppointment(date, '09:00', idempotencyKey, 200)).toBe(appointmentId);
    let rows = await prisma.notification.findMany({ where: { appointmentId }, orderBy: { createdAt: 'asc' } });
    expect(rows.map((row) => `${row.kind}:${row.channel}:${row.status}`).sort()).toEqual([
      'BOOKED:EMAIL:PENDING',
      'BOOKED:IN_APP:SENT',
    ]);

    const rescheduled = await request(app)
      .patch(`/api/v1/appointments/${appointmentId}/reschedule`)
      .set('Cookie', patient)
      .send({ startDatetime: await at(date, '14:00') });
    expect(rescheduled.status).toBe(200);
    const cancelled = await request(app)
      .patch(`/api/v1/appointments/${appointmentId}/cancel`)
      .set('Cookie', patient)
      .send({});
    expect(cancelled.status).toBe(200);

    rows = await prisma.notification.findMany({ where: { appointmentId } });
    expect(rows).toHaveLength(6);
    expect(new Set(rows.map((row) => row.deduplicationKey)).size).toBe(6);

    const inbox = await request(app).get('/api/v1/notifications').set('Cookie', patient);
    expect(inbox.status).toBe(200);
    expect(inbox.body.data.total).toBe(3);
    expect(inbox.body.data.unreadCount).toBe(3);
    expect(inbox.body.data.items.map((row: { kind: string }) => row.kind).sort()).toEqual(['BOOKED', 'CANCELLED', 'RESCHEDULED']);

    const notificationId = inbox.body.data.items[0].notificationId as string;
    expect((await request(app).get('/api/v1/notifications').set('Cookie', otherPatient)).body.data.total).toBe(0);
    expect((await request(app).patch(`/api/v1/notifications/${notificationId}/read`).set('Cookie', otherPatient)).status).toBe(404);
    const firstRead = await request(app).patch(`/api/v1/notifications/${notificationId}/read`).set('Cookie', patient);
    expect(firstRead.status).toBe(200);
    expect(Object.keys(firstRead.body.data).sort()).toEqual([
      'appointmentId',
      'createdAt',
      'kind',
      'notificationId',
      'payload',
      'readAt',
    ]);
    const repeatedRead = await request(app).patch(`/api/v1/notifications/${notificationId}/read`).set('Cookie', patient);
    expect(repeatedRead.status).toBe(200);
    expect(repeatedRead.body.data).toEqual(firstRead.body.data);

    const updatedInbox = await request(app).get('/api/v1/notifications').set('Cookie', patient);
    expect(updatedInbox.body.data.unreadCount).toBe(2);
  });

  it('marks malformed email data terminal so the worker cannot reclaim it', async () => {
    const appointmentId = await bookAppointment(await futureDate(13), '09:00');
    const email = await prisma.notification.findFirstOrThrow({
      where: { appointmentId, channel: 'EMAIL' },
      select: { notificationId: true },
    });
    await prisma.notification.update({
      where: { notificationId: email.notificationId },
      data: { status: 'SENDING', attempts: 1, payload: {}, claimedAt: new Date() },
    });

    const repository = new PrismaNotificationRepository(prisma);
    await repository.markEmailFailure(
      email.notificationId,
      null,
      false,
      'Email could not be constructed from notification data.',
      true
    );

    const failed = await prisma.notification.findUniqueOrThrow({
      where: { notificationId: email.notificationId },
      select: { status: true, attempts: true, nextAttemptAt: true, claimedAt: true },
    });
    expect(failed).toEqual({ status: 'FAILED', attempts: 3, nextAttemptAt: null, claimedAt: null });
    const claimed = await repository.claimEmailBatch(new Date(), 1000);
    expect(claimed.some((task) => task.notificationId === email.notificationId)).toBe(false);
  });

  it('creates one due reminder and suppresses its email if the appointment is no longer eligible', async () => {
    const now = new Date();
    const settings = await prisma.clinicSetting.findFirstOrThrow({ select: { reminderLeadHours: true } });
    const leadHours = settings.reminderLeadHours;
    const startDatetime = new Date(now.getTime() + Math.min(1, leadHours / 2) * 3_600_000);
    const appointment = await prisma.appointment.create({
      data: {
        patientId: fixture.patientA.patientId,
        doctorId: fixture.doctorId,
        serviceId: fixture.serviceId,
        startDatetime,
        endDatetime: new Date(startDatetime.getTime() + 30 * 60_000),
        serviceNameSnapshot: 'Reminder consultation',
        durationMinutesSnapshot: 30,
        idempotencyKey: key(),
        createdBy: fixture.patientA.userId,
      },
    });
    const repository = new PrismaNotificationRepository(prisma);

    expect(await repository.enqueueDueReminders(now)).toBe(1);
    expect(await repository.enqueueDueReminders(now)).toBe(0);
    await prisma.appointment.update({ where: { appointmentId: appointment.appointmentId }, data: { status: 'CANCELLED' } });
    expect(await repository.suppressIneligibleReminders(now)).toBe(1);

    const reminders = await prisma.notification.findMany({ where: { appointmentId: appointment.appointmentId } });
    expect(reminders.map((row) => `${row.channel}:${row.status}`).sort()).toEqual(['EMAIL:FAILED', 'IN_APP:SENT']);
  });

  it('claims email outbox rows atomically across overlapping worker invocations', async () => {
    const date = await futureDate(14);
    await bookAppointment(date, '09:00');
    const repository = new PrismaNotificationRepository(prisma);

    const [first, second] = await Promise.all([
      repository.claimEmailBatch(new Date(), 1000),
      repository.claimEmailBatch(new Date(), 1000),
    ]);
    const combined = [...first, ...second];
    const ids = combined.map((row) => row.notificationId);

    expect(combined.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    const claimed = await prisma.notification.findMany({
      where: { notificationId: { in: ids } },
      select: { status: true, attempts: true },
    });
    expect(claimed.every((row) => row.status === 'SENDING' && row.attempts === 1)).toBe(true);
  });
});
