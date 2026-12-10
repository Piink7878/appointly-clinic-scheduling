import type { NotificationKind, Prisma } from '@prisma/client';
import { prisma } from '../../shared/database';
import { AppError } from '../../shared/middleware/errorHandler';

type NotificationTx = Prisma.TransactionClient;

const notificationResponseSelect = {
  notificationId: true,
  appointmentId: true,
  kind: true,
  payload: true,
  readAt: true,
  createdAt: true,
} satisfies Prisma.NotificationSelect;

export interface AppointmentNotificationInput {
  userId: string;
  appointmentId: string;
  kind: Extract<NotificationKind, 'BOOKED' | 'RESCHEDULED' | 'CANCELLED' | 'REMINDER'>;
  eventKey: string;
  serviceName: string;
  doctorName: string;
  timezone: string;
  startDatetime: Date;
  previousStartDatetime?: Date;
}

export async function enqueueAppointmentNotifications(tx: NotificationTx, input: AppointmentNotificationInput): Promise<void> {
  const payload: Prisma.InputJsonObject = {
    serviceName: input.serviceName,
    doctorName: input.doctorName,
    timezone: input.timezone,
    startDatetime: input.startDatetime.toISOString(),
    ...(input.previousStartDatetime ? { previousStartDatetime: input.previousStartDatetime.toISOString() } : {}),
  };
  const now = new Date();

  await tx.notification.createMany({
    data: [
      {
        userId: input.userId,
        appointmentId: input.appointmentId,
        channel: 'IN_APP',
        kind: input.kind,
        status: 'SENT',
        deduplicationKey: `${input.eventKey}:IN_APP`,
        payload,
        sentAt: now,
      },
      {
        userId: input.userId,
        appointmentId: input.appointmentId,
        channel: 'EMAIL',
        kind: input.kind,
        status: 'PENDING',
        deduplicationKey: `${input.eventKey}:EMAIL`,
        payload,
      },
    ],
    skipDuplicates: true,
  });
}

export class NotificationService {
  async list(userId: string, page: number, limit: number) {
    const where = { userId, channel: 'IN_APP' as const };
    const [items, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { notificationId: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          notificationId: true,
          appointmentId: true,
          kind: true,
          payload: true,
          readAt: true,
          createdAt: true,
        },
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { ...where, readAt: null } }),
    ]);

    return { items, page, limit, total, unreadCount };
  }

  async markRead(userId: string, notificationId: string) {
    const where = { notificationId, userId, channel: 'IN_APP' as const };
    const existing = await prisma.notification.findFirst({ where, select: notificationResponseSelect });
    if (!existing) throw AppError.notFound('Notification not found.', 'NOTIFICATION_NOT_FOUND');
    if (existing.readAt) return existing;

    return prisma.notification.update({
      where: { notificationId },
      data: { readAt: new Date() },
      select: notificationResponseSelect,
    });
  }
}

export const notificationService = new NotificationService();
