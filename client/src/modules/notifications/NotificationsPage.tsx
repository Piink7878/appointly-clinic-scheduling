import React, { useEffect, useState } from 'react';
import { AlertBanner, Skeleton } from '../../shared/components';
import { listNotifications, markNotificationRead } from './api';
import { type NotificationList, type PatientNotification } from './types';

const KIND_LABELS: Record<PatientNotification['kind'], string> = {
  BOOKED: 'Appointment confirmed',
  RESCHEDULED: 'Appointment rescheduled',
  CANCELLED: 'Appointment cancelled',
  REMINDER: 'Appointment reminder',
  PASSWORD_RESET: 'Password reset is not available',
};

function payloadText(notification: PatientNotification): string {
  const serviceName = typeof notification.payload.serviceName === 'string' ? notification.payload.serviceName : 'appointment';
  const doctorName = typeof notification.payload.doctorName === 'string' ? ` with ${notification.payload.doctorName}` : '';
  const start = typeof notification.payload.startDatetime === 'string' ? notification.payload.startDatetime : null;
  const timezone = typeof notification.payload.timezone === 'string' ? notification.payload.timezone : null;
  let dateText = '';
  if (start && Number.isFinite(Date.parse(start))) {
    try {
      dateText = ` for ${new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
        ...(timezone ? { timeZone: timezone } : {}),
      }).format(new Date(start))}`;
    } catch {
      dateText = ' (time unavailable)';
    }
  }
  return `${serviceName}${doctorName}${dateText}.`;
}

export const NotificationsPage: React.FC = () => {
  const [data, setData] = useState<NotificationList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    listNotifications(1, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load notifications.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry]);

  const loadMore = async () => {
    if (!data || loadingMore || data.items.length >= data.total) return;
    setLoadingMore(true);
    setError('');
    try {
      const nextPage = await listNotifications(data.page + 1);
      setData((current) => current && ({
        ...current,
        page: nextPage.page,
        total: nextPage.total,
        unreadCount: nextPage.unreadCount,
        items: [
          ...current.items,
          ...nextPage.items.filter((item) => !current.items.some((currentItem) => currentItem.notificationId === item.notificationId)),
        ],
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load older notifications.');
    } finally {
      setLoadingMore(false);
    }
  };

  const markRead = async (notification: PatientNotification) => {
    setWorkingId(notification.notificationId);
    setError('');
    try {
      const updated = await markNotificationRead(notification.notificationId);
      setData((current) => current && ({
        ...current,
        unreadCount: Math.max(0, current.unreadCount - (notification.readAt ? 0 : 1)),
        items: current.items.map((item) => item.notificationId === updated.notificationId ? updated : item),
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to mark the notification as read.');
    } finally {
      setWorkingId(null);
    }
  };

  return (
    <section className="space-y-6" aria-labelledby="notifications-title">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="notifications-title" className="text-2xl font-bold text-slate-900">Notifications</h1>
          {data && <p className="mt-1 text-sm text-slate-600">{data.unreadCount} unread</p>}
        </div>
      </header>

      {error && (
        <AlertBanner
          variant="error"
          message={error}
          action={<button className="font-semibold underline" onClick={() => setRetry((value) => value + 1)}>Retry</button>}
        />
      )}

      {loading && (
        <div className="space-y-3" aria-label="Loading notifications">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}

      {!loading && data && (data.items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          No notifications yet.
        </div>
      ) : (
        <>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
            {data.items.map((notification) => (
              <li key={notification.notificationId} className={`flex flex-wrap items-start justify-between gap-4 p-5 ${notification.readAt ? '' : 'bg-sky-50/60'}`}>
                <div>
                  <h2 className="font-semibold text-slate-900">
                    {!notification.readAt && <span className="sr-only">Unread: </span>}
                    {KIND_LABELS[notification.kind]}
                  </h2>
                  <p className="mt-1 text-sm text-slate-700">{payloadText(notification)}</p>
                  <time className="mt-2 block text-xs text-slate-500" dateTime={notification.createdAt}>
                    {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(notification.createdAt))}
                  </time>
                </div>
                {!notification.readAt && (
                  <button
                    type="button"
                    className="rounded-lg border border-sky-700 px-3 py-1.5 text-sm font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
                    disabled={workingId === notification.notificationId}
                    onClick={() => void markRead(notification)}
                  >
                    {workingId === notification.notificationId ? 'Saving…' : 'Mark as read'}
                  </button>
                )}
              </li>
            ))}
          </ul>
          {data.items.length < data.total && (
            <button
              type="button"
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              disabled={loadingMore}
              onClick={() => void loadMore()}
            >
              {loadingMore ? 'Loading older notifications…' : 'Load more notifications'}
            </button>
          )}
        </>
      ))}
    </section>
  );
};
