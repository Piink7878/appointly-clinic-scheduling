import { describe, expect, it } from 'vitest';
import type { Notification } from '@prisma/client';
import {
  NotificationWorker,
  type EmailAdapter,
  type EmailDeliveryTask,
  type NotificationRepository,
} from '../../../src/modules/notifications/worker';
import { SmtpDeliveryError } from '../../../src/modules/notifications/smtp';

const now = new Date('2026-12-10T09:00:00.000Z');

function task(attempts: number, kind: EmailDeliveryTask['kind'] = 'BOOKED'): EmailDeliveryTask {
  const notification: Notification = {
    notificationId: '00000000-0000-4000-8000-000000000001',
    userId: '00000000-0000-4000-8000-000000000002',
    appointmentId: '00000000-0000-4000-8000-000000000003',
    channel: 'EMAIL',
    kind,
    status: 'SENDING',
    deduplicationKey: 'appointment:test:BOOKED:EMAIL',
    payload: {
      serviceName: 'Consultation',
      doctorName: 'Dr Example',
      timezone: 'Asia/Bangkok',
      startDatetime: '2026-12-11T09:00:00.000Z',
    },
    attempts,
    nextAttemptAt: null,
    claimedAt: now,
    sentAt: null,
    readAt: null,
    lastError: null,
    createdAt: now,
  };
  return { ...notification, user: { email: 'patient@example.test' } };
}

class FakeRepository implements NotificationRepository {
  task: EmailDeliveryTask | null = null;
  additionalTasks: EmailDeliveryTask[] = [];
  failure?: { nextAttemptAt: Date | null; uncertain: boolean; lastError: string; terminal: boolean };
  failureCalls: Array<{ notificationId: string; nextAttemptAt: Date | null; uncertain: boolean; lastError: string; terminal: boolean }> = [];
  sentIds: string[] = [];
  sentAt?: Date;

  async markStaleSendingAsUncertain(): Promise<number> { return 0; }
  async enqueueDueReminders(): Promise<number> { return 0; }
  async suppressIneligibleReminders(): Promise<number> { return 0; }
  async claimEmailBatch(): Promise<EmailDeliveryTask[]> {
    return [...(this.task ? [this.task] : []), ...this.additionalTasks];
  }
  async markEmailSent(notificationId: string, sentAt: Date): Promise<void> {
    this.sentIds.push(notificationId);
    this.sentAt = sentAt;
  }
  async markEmailFailure(
    notificationId: string,
    nextAttemptAt: Date | null,
    uncertain: boolean,
    lastError: string,
    terminal = false
  ): Promise<void> {
    this.failure = { nextAttemptAt, uncertain, lastError, terminal };
    this.failureCalls.push({ notificationId, nextAttemptAt, uncertain, lastError, terminal });
  }
}

describe('NotificationWorker', () => {
  it('sends a claimed event and persists success', async () => {
    const repository = new FakeRepository();
    repository.task = task(1);
    let deliveredTo: string | undefined;
    const adapter: EmailAdapter = {
      send: async (message) => { deliveredTo = message.to; },
    };

    const result = await new NotificationWorker(repository, adapter).run(now);

    expect(deliveredTo).toBe('patient@example.test');
    expect(repository.sentAt).toBe(now);
    expect(result).toMatchObject({ claimed: 1, sent: 1, retried: 0, uncertain: 0 });
  });

  it.each([
    [1, 5],
    [2, 10],
  ])('retries explicit SMTP rejection after %s attempt at %s minutes', async (attempts, delayMinutes) => {
    const repository = new FakeRepository();
    repository.task = task(attempts);
    const adapter: EmailAdapter = {
      send: async () => { throw new SmtpDeliveryError('SMTP rejected the message.', true); },
    };

    const result = await new NotificationWorker(repository, adapter).run(now);

    expect(repository.failure?.nextAttemptAt).toEqual(new Date(now.getTime() + delayMinutes * 60_000));
    expect(repository.failure?.uncertain).toBe(false);
    expect(result.retried).toBe(1);
  });

  it('does not retry after the third explicit failure', async () => {
    const repository = new FakeRepository();
    repository.task = task(3);
    const adapter: EmailAdapter = {
      send: async () => { throw new SmtpDeliveryError('SMTP rejected the message.', true); },
    };

    const result = await new NotificationWorker(repository, adapter).run(now);

    expect(repository.failure?.nextAttemptAt).toBeNull();
    expect(repository.failure?.uncertain).toBe(false);
    expect(result.exhausted).toBe(1);
  });

  it('sends ambiguous outcomes to manual review without retrying', async () => {
    const repository = new FakeRepository();
    repository.task = task(1);
    const adapter: EmailAdapter = {
      send: async () => { throw new SmtpDeliveryError('SMTP delivery outcome is unknown.', false); },
    };

    const result = await new NotificationWorker(repository, adapter).run(now);

    expect(repository.failure?.nextAttemptAt).toBeNull();
    expect(repository.failure?.uncertain).toBe(true);
    expect(result.uncertain).toBe(1);
  });

  it('fails malformed and unsupported notifications without stopping the rest of the batch', async () => {
    const repository = new FakeRepository();
    const malformed = task(1);
    malformed.payload = {};
    const unsupported = task(1, 'PASSWORD_RESET');
    const valid = task(1);
    repository.task = malformed;
    repository.additionalTasks = [unsupported, valid];
    const delivered: string[] = [];
    const adapter: EmailAdapter = {
      send: async (message) => { delivered.push(message.messageId); },
    };

    const result = await new NotificationWorker(repository, adapter).run(now);

    expect(repository.failureCalls.map((failure) => failure.notificationId)).toEqual([
      malformed.notificationId,
      unsupported.notificationId,
    ]);
    expect(repository.failureCalls.every((failure) => failure.nextAttemptAt === null && !failure.uncertain && failure.terminal)).toBe(true);
    expect(repository.sentIds).toEqual([valid.notificationId]);
    expect(delivered).toEqual([`<${valid.notificationId}@appointly.local>`]);
    expect(result).toMatchObject({ claimed: 3, sent: 1, exhausted: 2 });
  });
});
