import { apiClient, unwrapData } from '../../shared/api';
import { type ApiResponse } from '../../shared/types';
import { type NotificationList, type PatientNotification } from './types';

export const NOTIFICATION_PAGE_SIZE = 50;

function requireData<T>(response: ApiResponse<T> | T, name: string): T {
  const data = unwrapData(response);
  if (data === undefined || data === null) throw new Error(`The server returned no ${name} data.`);
  return data;
}

export async function listNotifications(page = 1, signal?: AbortSignal): Promise<NotificationList> {
  const response = await apiClient.get<ApiResponse<NotificationList>>(
    `/notifications?page=${page}&limit=${NOTIFICATION_PAGE_SIZE}`,
    { signal }
  );
  return requireData(response, 'notification');
}

export async function markNotificationRead(notificationId: string): Promise<PatientNotification> {
  const response = await apiClient.patch<ApiResponse<PatientNotification>>(
    `/notifications/${encodeURIComponent(notificationId)}/read`
  );
  return requireData(response, 'notification');
}
