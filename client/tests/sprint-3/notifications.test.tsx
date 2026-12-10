import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NotificationsPage } from '../../src/modules/notifications/NotificationsPage';
import { type NotificationList, type PatientNotification } from '../../src/modules/notifications/types';

vi.mock('../../src/modules/notifications/api', () => ({
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
}));

import { listNotifications, markNotificationRead } from '../../src/modules/notifications/api';

const unreadNotification: PatientNotification = {
  notificationId: 'notification-1',
  appointmentId: 'appointment-1',
  kind: 'BOOKED',
  payload: {
    serviceName: 'Consultation',
    doctorName: 'Dr Ada',
    timezone: 'Asia/Bangkok',
    startDatetime: '2030-01-10T02:00:00.000Z',
  },
  readAt: null,
  createdAt: '2030-01-09T10:00:00.000Z',
};

const notificationList: NotificationList = {
  items: [unreadNotification],
  page: 1,
  limit: 50,
  total: 1,
  unreadCount: 1,
};

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.mocked(listNotifications).mockResolvedValue(notificationList);
  vi.mocked(markNotificationRead).mockResolvedValue({ ...unreadNotification, readAt: '2030-01-09T11:00:00.000Z' });
});

describe('NotificationsPage', () => {
  it('displays appointment notification details and marks an item as read', async () => {
    render(<NotificationsPage />);

    expect(await screen.findByRole('heading', { name: 'Notifications' })).toBeDefined();
    expect(await screen.findByText('1 unread')).toBeDefined();
    expect(screen.getByText('Appointment confirmed')).toBeDefined();
    expect(screen.getByText(/Consultation with Dr Ada/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Mark as read' }));

    await waitFor(() => expect(markNotificationRead).toHaveBeenCalledWith('notification-1'));
    expect(await screen.findByText('0 unread')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Mark as read' })).toBeNull();
  });

  it('shows load errors and allows retrying', async () => {
    vi.mocked(listNotifications)
      .mockRejectedValueOnce(new Error('Notifications unavailable'))
      .mockResolvedValueOnce({ ...notificationList, items: [], unreadCount: 0 });
    render(<NotificationsPage />);

    expect(await screen.findByText('Notifications unavailable')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(listNotifications).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('No notifications yet.')).toBeDefined();
  });

  it('loads the next page of older notifications', async () => {
    const olderNotification = {
      ...unreadNotification,
      notificationId: 'notification-2',
      kind: 'REMINDER' as const,
      createdAt: '2030-01-08T10:00:00.000Z',
    };
    vi.mocked(listNotifications)
      .mockResolvedValueOnce({ ...notificationList, total: 2 })
      .mockResolvedValueOnce({ ...notificationList, items: [olderNotification], page: 2, total: 2 });

    render(<NotificationsPage />);
    expect(await screen.findByText('Appointment confirmed')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Load more notifications' }));

    expect(await screen.findByText('Appointment reminder')).toBeDefined();
    expect(listNotifications).toHaveBeenNthCalledWith(2, 2);
    expect(screen.queryByRole('button', { name: 'Load more notifications' })).toBeNull();
  });
});
