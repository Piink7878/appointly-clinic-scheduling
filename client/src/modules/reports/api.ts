import { apiClient, unwrapData } from '../../shared/api';
import { type ApiResponse } from '../../shared/types';
import { type AppointmentReport, type DashboardData } from './types';

function requireData<T>(response: ApiResponse<T> | T, name: string): T {
  const data = unwrapData(response);
  if (data === undefined || data === null) {
    throw new Error(`The server returned no ${name} data.`);
  }
  return data;
}

export async function getAdminDashboard(signal?: AbortSignal): Promise<DashboardData> {
  const response = await apiClient.get<ApiResponse<DashboardData>>('/admin/dashboard', { signal });
  return requireData(response, 'dashboard');
}

export async function getDoctorDashboard(signal?: AbortSignal): Promise<DashboardData> {
  const response = await apiClient.get<ApiResponse<DashboardData>>('/doctors/me/dashboard', { signal });
  return requireData(response, 'dashboard');
}

export async function getAppointmentReport(from: string, to: string, signal?: AbortSignal): Promise<AppointmentReport> {
  const query = new URLSearchParams({ from, to });
  const response = await apiClient.get<ApiResponse<AppointmentReport>>(`/admin/reports/summary?${query}`, { signal });
  return requireData(response, 'report');
}
