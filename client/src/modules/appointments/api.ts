// ==============================================================================
// Appointly Client — Appointment API Calls (Sprint 2)
// ==============================================================================
//   GET   /api/v1/doctors/:doctorId/availability?serviceId&date
//   POST  /api/v1/appointments                  (Idempotency-Key header)
//   GET   /api/v1/appointments?scope&page&limit
//   PATCH /api/v1/appointments/:id/reschedule   { startDatetime }
//   PATCH /api/v1/appointments/:id/cancel
// The backend wraps payloads as { success, data, message }; we read `data`.
// ==============================================================================

import { apiClient, unwrapData } from '../../shared/api';
import { type ApiResponse } from '../../shared/types';
import { type Appointment, type AppointmentPage, type AppointmentScope, type Availability } from './types';

/** A fresh Idempotency-Key (8-128 printable characters, NFR-018). */
export function newIdempotencyKey(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return c?.randomUUID ? c.randomUUID() : `k-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export async function getAvailability(
  doctorId: string,
  serviceId: string,
  date: string,
  signal?: AbortSignal
): Promise<Availability> {
  const params = new URLSearchParams({ serviceId, date });
  const res = await apiClient.get<ApiResponse<Availability>>(
    `/doctors/${encodeURIComponent(doctorId)}/availability?${params.toString()}`,
    { signal }
  );
  return unwrapData(res);
}

export async function createAppointment(
  input: { serviceId: string; doctorId: string; startDatetime: string },
  idempotencyKey: string
): Promise<Appointment> {
  const res = await apiClient.post<ApiResponse<Appointment>>('/appointments', input, {
    headers: { 'Idempotency-Key': idempotencyKey },
  });
  return unwrapData(res);
}

export async function listAppointments(
  scope: AppointmentScope,
  page: number,
  limit: number,
  signal?: AbortSignal
): Promise<AppointmentPage> {
  const params = new URLSearchParams({ scope, page: String(page), limit: String(limit) });
  const res = await apiClient.get<ApiResponse<AppointmentPage>>(`/appointments?${params.toString()}`, { signal });
  return unwrapData(res);
}

export async function cancelAppointment(appointmentId: string): Promise<Appointment> {
  const res = await apiClient.patch<ApiResponse<Appointment>>(
    `/appointments/${encodeURIComponent(appointmentId)}/cancel`,
    {}
  );
  return unwrapData(res);
}

export async function rescheduleAppointment(appointmentId: string, startDatetime: string): Promise<Appointment> {
  const res = await apiClient.patch<ApiResponse<Appointment>>(
    `/appointments/${encodeURIComponent(appointmentId)}/reschedule`,
    { startDatetime }
  );
  return unwrapData(res);
}
