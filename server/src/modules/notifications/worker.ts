import { Prisma } from '@prisma/client';
import { prisma } from '../../shared/database';
import { isReminderDue, MAX_REMINDER_ATTEMPTS, nextRetryDelayMs } from './reminderPolicy';
import { enqueueAppointmentNotifications } from './service';
import { SmtpDeliveryError, type OutboundEmail } from './smtp';
import { z } from 'zod';

const EMAIL_BATCH_SIZE = 10;
const STALE_CLAIM_MS = 15 * 60_000;

const emailPayloadSchema = z.object({
  serviceName: z.string().min(1),
  doctorName: z.string().min(1),
  timezone: z.string().min(1),
  startDatetime: z.string().datetime(),
  previousStartDatetime: z.string().datetime().optional(),
});

export type EmailDeliveryTask = Prisma.NotificationGetPayload<{
  include: { user: { select: { email: true } } };
}>;

export interface NotificationRepository {
  markStaleSendingAsUncertain(before: Date): Promise<number>;
  enqueueDueReminders(now: Date): Promise<number>;
  suppressIneligibleReminders(now: Date): Promise<number>;
  claimEmailBatch(now: Date, limit: number): Promise<EmailDeliveryTask[]>;
  markEmailSent(notificationId: string, sentAt: Date): Promise<void>;
  markEmailFailure(
    notificationId: string,
    nextAttemptAt: Date | null,
    uncertain: boolean,
    lastError: string,
    terminal?: boolean
  ): Promise<void>;
}

export interface EmailAdapter {
  send(message: OutboundEmail): Promise<void>;
}

class UnsupportedNotificationKindError extends Error {}

export interface NotificationRunSummary {
  staleClaims: number;
  remindersQueued: number;
  remindersSuppressed: number;
  claimed: number;
  sent: number;
  retried: number;
  exhausted: number;
  uncertain: number;
}

export class PrismaNotificationRepository implements NotificationRepository {
  constructor(private readonly database = prisma) {}

  async markStaleSendingAsUncertain(before: Date): Promise<number> {
    const result = await this.database.notification.updateMany({
      where: { channel: 'EMAIL', status: 'SENDING', claimedAt: { lt: before } },
      data: {
        status: 'UNCERTAIN',
        claimedAt: null,
        lastError: 'The worker stopped during delivery; automatic retry was suppressed to prevent a duplicate.',
      },
    });
    return result.count;
  }

  async enqueueDueReminders(now: Date): Promise<number> {
    const settings = await this.database.clinicSetting.findFirst({ select: { timezone: true, reminderLeadHours: true } });
    const timezone = settings?.timezone ?? 'Asia/Bangkok';
    const leadHours = settings?.reminderLeadHours ?? 24;
    const candidates = await this.database.appointment.findMany({
      where: {
        status: 'CONFIRMED',
        startDatetime: { gt: now, lte: new Date(now.getTime() + leadHours * 3_600_000) },
        notifications: { none: { kind: 'REMINDER', channel: 'IN_APP' } },
      },
      orderBy: { startDatetime: 'asc' },
      take: 100,
      select: {
        appointmentId: true,
        doctorId: true,
        startDatetime: true,
        serviceNameSnapshot: true,
        patient: { select: { userId: true } },
        doctor: { select: { fullName: true } },
      },
    });

    let queued = 0;
    for (const candidate of candidates) {
      if (!isReminderDue({
        status: 'CONFIRMED',
        startDatetime: candidate.startDatetime,
      }, now, leadHours)) continue;

      const created = await this.database.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${candidate.doctorId}))`;
        const fresh = await tx.appointment.findUnique({
          where: { appointmentId: candidate.appointmentId },
          select: {
            appointmentId: true,
            status: true,
            doctorId: true,
            startDatetime: true,
            serviceNameSnapshot: true,
            patient: { select: { userId: true } },
            doctor: { select: { fullName: true } },
            notifications: {
              where: { kind: 'REMINDER', channel: 'IN_APP' },
              select: { sentAt: true, createdAt: true },
              take: 1,
            },
          },
        });
        if (!fresh) return false;
        const prior = fresh.notifications[0];
        if (!isReminderDue({
          status: fresh.status,
          startDatetime: fresh.startDatetime,
          reminderSentAt: prior?.sentAt ?? prior?.createdAt ?? null,
        }, now, leadHours)) return false;

        await enqueueAppointmentNotifications(tx, {
          userId: fresh.patient.userId,
          appointmentId: fresh.appointmentId,
          kind: 'REMINDER',
          eventKey: `appointment:${fresh.appointmentId}:reminder`,
          serviceName: fresh.serviceNameSnapshot,
          doctorName: fresh.doctor.fullName,
          timezone,
          startDatetime: fresh.startDatetime,
        });
        return true;
      });
      if (created) queued += 1;
    }

    return queued;
  }

  async claimEmailBatch(now: Date, limit: number): Promise<EmailDeliveryTask[]> {
    return this.database.$transaction(async (tx) => {
      const claims = await tx.$queryRaw<Array<{ notification_id: string }>>(Prisma.sql`
        WITH candidates AS (
          SELECT n.notification_id
          FROM notifications n
          WHERE n.channel = 'EMAIL'::"NotificationChannel"
            AND n.status IN ('PENDING'::"NotificationStatus", 'FAILED'::"NotificationStatus")
            AND n.attempts < ${MAX_REMINDER_ATTEMPTS}
            AND (n.next_attempt_at IS NULL OR n.next_attempt_at <= ${now})
            AND (
              n.kind <> 'REMINDER'::"NotificationKind"
              OR EXISTS (
                SELECT 1 FROM appointments a
                WHERE a.appointment_id = n.appointment_id
                  AND a.status = 'CONFIRMED'::"AppointmentStatus"
                  AND a.start_datetime > ${now}
              )
            )
          ORDER BY n.created_at ASC, n.notification_id ASC
          FOR UPDATE SKIP LOCKED
          LIMIT ${limit}
        )
        UPDATE notifications n
        SET status = 'SENDING'::"NotificationStatus",
            attempts = n.attempts + 1,
            claimed_at = ${now},
            last_error = NULL
        FROM candidates c
        WHERE n.notification_id = c.notification_id
        RETURNING n.notification_id
      `);

      if (claims.length === 0) return [];
      return tx.notification.findMany({
        where: { notificationId: { in: claims.map((claim) => claim.notification_id) } },
        include: { user: { select: { email: true } } },
        orderBy: [{ createdAt: 'asc' }, { notificationId: 'asc' }],
      });
    });
  }

  async suppressIneligibleReminders(now: Date): Promise<number> {
    return this.database.$executeRaw`
      UPDATE notifications n
      SET status = 'FAILED'::"NotificationStatus",
          next_attempt_at = NULL,
          last_error = 'Reminder appointment is no longer eligible.'
      WHERE n.channel = 'EMAIL'::"NotificationChannel"
        AND n.kind = 'REMINDER'::"NotificationKind"
        AND n.status IN ('PENDING'::"NotificationStatus", 'FAILED'::"NotificationStatus")
        AND NOT EXISTS (
          SELECT 1 FROM appointments a
          WHERE a.appointment_id = n.appointment_id
            AND a.status = 'CONFIRMED'::"AppointmentStatus"
            AND a.start_datetime > ${now}
        )
    `;
  }

  async markEmailSent(notificationId: string, sentAt: Date): Promise<void> {
    const result = await this.database.notification.updateMany({
      where: { notificationId, channel: 'EMAIL', status: 'SENDING' },
      data: { status: 'SENT', sentAt, claimedAt: null, nextAttemptAt: null, lastError: null },
    });
    if (result.count !== 1) throw new Error('The claimed email notification changed state before it could be marked SENT.');
  }

  async markEmailFailure(
    notificationId: string,
    nextAttemptAt: Date | null,
    uncertain: boolean,
    lastError: string,
    terminal = false
  ): Promise<void> {
    const result = await this.database.notification.updateMany({
      where: { notificationId, channel: 'EMAIL', status: 'SENDING' },
      data: {
        status: uncertain ? 'UNCERTAIN' : 'FAILED',
        claimedAt: null,
        nextAttemptAt,
        lastError,
        ...(terminal ? { attempts: MAX_REMINDER_ATTEMPTS } : {}),
      },
    });
    if (result.count !== 1) throw new Error('The claimed email notification changed state before failure could be recorded.');
  }
}

function formatAppointmentTime(value: string, timezone: string): string {
  return new Intl.DateTimeFormat('en', { dateStyle: 'long', timeStyle: 'short', timeZone: timezone }).format(new Date(value));
}

function buildEmail(task: EmailDeliveryTask): OutboundEmail {
  const payload = emailPayloadSchema.parse(task.payload);
  const when = formatAppointmentTime(payload.startDatetime, payload.timezone);
  let subject: string;
  let text: string;

  switch (task.kind) {
    case 'BOOKED':
      subject = 'Appointment confirmed';
      text = `Your ${payload.serviceName} appointment with ${payload.doctorName} is confirmed for ${when}.`;
      break;
    case 'RESCHEDULED':
      subject = 'Appointment rescheduled';
      text = `Your ${payload.serviceName} appointment with ${payload.doctorName} has been rescheduled to ${when}.`;
      if (payload.previousStartDatetime) {
        text += ` The previous time was ${formatAppointmentTime(payload.previousStartDatetime, payload.timezone)}.`;
      }
      break;
    case 'CANCELLED':
      subject = 'Appointment cancelled';
      text = `Your ${payload.serviceName} appointment with ${payload.doctorName} for ${when} has been cancelled.`;
      break;
    case 'REMINDER':
      subject = 'Upcoming appointment reminder';
      text = `Reminder: your ${payload.serviceName} appointment with ${payload.doctorName} is scheduled for ${when}.`;
      break;
    case 'PASSWORD_RESET':
      throw new UnsupportedNotificationKindError('Password-reset email requires the approved reset-token workflow.');
  }

  return {
    to: task.user.email,
    subject,
    text,
    messageId: `<${task.notificationId}@appointly.local>`,
  };
}

export class NotificationWorker {
  constructor(
    private readonly repository: NotificationRepository,
    private readonly emailAdapter: EmailAdapter,
    private readonly batchSize = EMAIL_BATCH_SIZE,
    private readonly staleClaimMs = STALE_CLAIM_MS,
  ) {}

  async run(now = new Date()): Promise<NotificationRunSummary> {
    const staleClaims = await this.repository.markStaleSendingAsUncertain(new Date(now.getTime() - this.staleClaimMs));
    const remindersQueued = await this.repository.enqueueDueReminders(now);
    const remindersSuppressed = await this.repository.suppressIneligibleReminders(now);
    const tasks = await this.repository.claimEmailBatch(now, this.batchSize);
    const summary: NotificationRunSummary = {
      staleClaims,
      remindersQueued,
      remindersSuppressed,
      claimed: tasks.length,
      sent: 0,
      retried: 0,
      exhausted: 0,
      uncertain: 0,
    };

    for (const task of tasks) {
      let email: OutboundEmail;
      try {
        email = buildEmail(task);
      } catch (error) {
        if (!(error instanceof z.ZodError) && !(error instanceof RangeError) && !(error instanceof UnsupportedNotificationKindError)) {
          throw error;
        }
        await this.repository.markEmailFailure(
          task.notificationId,
          null,
          false,
          'Email could not be constructed from notification data.',
          true
        );
        summary.exhausted += 1;
        continue;
      }

      try {
        await this.emailAdapter.send(email);
      } catch (error) {
        const deliveryError = error instanceof SmtpDeliveryError ? error : null;
        const uncertain = deliveryError?.definitive !== true;
        const retryDelay = uncertain ? null : nextRetryDelayMs(task.attempts);
        const nextAttemptAt = retryDelay === null ? null : new Date(now.getTime() + retryDelay);
        const lastError = uncertain
          ? 'SMTP delivery outcome is unknown; automatic retry was suppressed.'
          : 'SMTP rejected the message.';
        await this.repository.markEmailFailure(task.notificationId, nextAttemptAt, uncertain, lastError);
        if (uncertain) summary.uncertain += 1;
        else if (retryDelay === null) summary.exhausted += 1;
        else summary.retried += 1;
        continue;
      }

      await this.repository.markEmailSent(task.notificationId, now);
      summary.sent += 1;
    }

    return summary;
  }
}
