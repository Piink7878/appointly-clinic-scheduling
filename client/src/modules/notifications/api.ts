import { apiClient, unwrapData } from '../../shared/api';
import { type ApiResponse } from '../../shared/types';
import { type NotificationList, type PatientNotification } from './types';

function requireData<T>(response: ApiResponse<T> | T, name: string): T {
  const data = unwrapData(response);
  if (data === undefined || data === null) throw new Error(`The server returned no ${name} data.`);
  return data;
}

export async function listNotifications(signal?: AbortSignal): Promise<NotificationList> {
  const response = await apiClient.get<ApiResponse<NotificationList>>('/notifications?page=1&limit=50', { signal });
  return requireData(response, 'notification');
}

export async function markNotificationRead(notificationId: string): Promise<PatientNotification> {
  const response = await apiClient.patch<ApiResponse<PatientNotification>>(
    `/notifications/${encodeURIComponent(notificationId)}/read`
  );
  return requireData(response, 'notification');
}
