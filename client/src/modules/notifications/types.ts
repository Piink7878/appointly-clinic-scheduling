export type NotificationKind = 'BOOKED' | 'RESCHEDULED' | 'CANCELLED' | 'REMINDER' | 'PASSWORD_RESET';

export interface PatientNotification {
  notificationId: string;
  appointmentId: string | null;
  kind: NotificationKind;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationList {
  items: PatientNotification[];
  page: number;
  limit: number;
  total: number;
  unreadCount: number;
}
