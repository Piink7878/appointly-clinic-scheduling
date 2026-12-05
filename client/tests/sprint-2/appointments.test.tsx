// ==============================================================================
// Appointly Client — Booking and My Appointments UI Tests (Sprint 2, F-010, F-013, F-014)
// ==============================================================================
// Reference: Sprint 2 Contracts; STS-S2-020 (the browser journey is in e2e/booking.spec.ts).
// The appointment, service, doctor and settings API modules are mocked; these tests
// exercise UI behaviour only.
// ==============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ApiClientError } from '../../src/shared/api';
import { BookingPage } from '../../src/modules/appointments/BookingPage';
import { clinicToday } from '../../src/modules/appointments/clinicDate';
import { MyAppointmentsPage } from '../../src/modules/appointments/MyAppointmentsPage';
import type { Appointment, Availability } from '../../src/modules/appointments/types';

vi.mock('../../src/modules/appointments/api', () => ({
  getAvailability: vi.fn(),
  createAppointment: vi.fn(),
  listAppointments: vi.fn(),
  cancelAppointment: vi.fn(),
  rescheduleAppointment: vi.fn(),
  newIdempotencyKey: vi.fn(() => 'test-idempotency-key-1'),
}));
vi.mock('../../src/modules/services/api', () => ({ listServices: vi.fn() }));
vi.mock('../../src/modules/doctors/api', () => ({ listDoctors: vi.fn() }));
vi.mock('../../src/modules/settings/api', () => ({ getPublicSettings: vi.fn() }));

import { getAvailability, createAppointment, listAppointments, cancelAppointment, rescheduleAppointment, newIdempotencyKey } from '../../src/modules/appointments/api';
import { listServices } from '../../src/modules/services/api';
import { listDoctors } from '../../src/modules/doctors/api';
import { getPublicSettings } from '../../src/modules/settings/api';

const availability = (times: string[] = ['09:00', '09:30']): Availability => ({
  doctorId: 'd-1', serviceId: 's-1', date: '2030-01-10', timezone: 'Asia/Bangkok', durationMinutes: 30, intervalMinutes: 15, bookable: true,
  slots: times.map((t) => ({ startDatetime: `2030-01-10T${t}:00+07:00`, endDatetime: `2030-01-10T${t}:00+07:00`, localTime: t })),
});

const appt = (overrides: Partial<Appointment> = {}): Appointment => ({
  appointmentId: 'a-1', patientId: 'p-1', doctorId: 'd-1', serviceId: 's-1',
  startDatetime: '2030-01-10T02:00:00.000Z', endDatetime: '2030-01-10T02:30:00.000Z',
  serviceNameSnapshot: 'General Consultation', durationMinutesSnapshot: 30, status: 'CONFIRMED',
  doctor: { doctorId: 'd-1', fullName: 'Dr. Somchai', specialization: 'Cardiology' }, ...overrides,
});

const renderBooking = () =>
  render(
    <MemoryRouter initialEntries={['/patient/book']}>
      <Routes>
        <Route path="/patient/book" element={<BookingPage />} />
        <Route path="/patient/appointments" element={<h1>Appointments landing</h1>} />
      </Routes>
    </MemoryRouter>
  );

const renderList = (state?: unknown) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/patient/appointments', state }]}>
      <MyAppointmentsPage />
    </MemoryRouter>
  );

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.mocked(newIdempotencyKey).mockImplementation(() => 'test-idempotency-key-1');
  vi.mocked(listServices).mockResolvedValue([
    { serviceId: 's-1', serviceName: 'General Consultation', description: null, durationMinutes: 30, serviceStatus: 'ACTIVE' },
    { serviceId: 's-2', serviceName: 'Old Service', description: null, durationMinutes: 30, serviceStatus: 'INACTIVE' },
  ] as never);
  vi.mocked(listDoctors).mockResolvedValue([
    { doctorId: 'd-1', fullName: 'Dr. Somchai', specialization: 'Cardiology', profileStatus: 'ACTIVE' },
  ] as never);
  vi.mocked(getAvailability).mockResolvedValue(availability());
  vi.mocked(getPublicSettings).mockResolvedValue({ timezone: 'Asia/Bangkok' } as never);
  vi.mocked(listAppointments).mockResolvedValue({ items: [appt()], page: 1, limit: 10, total: 1 });
});

/** Walks the form to the point where times are shown. */
async function chooseServiceDoctorDate() {
  await screen.findByRole('option', { name: /General Consultation/ });
  fireEvent.change(screen.getByLabelText('Service'), { target: { value: 's-1' } });
  await screen.findByRole('option', { name: /Dr\. Somchai/ });
  fireEvent.change(screen.getByLabelText('Doctor'), { target: { value: 'd-1' } });
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2030-01-10' } });
}

describe('BookingPage (F-009, F-010)', () => {
  it('lists only active services and starts with the confirm button disabled', async () => {
    renderBooking();
    await screen.findByRole('option', { name: /General Consultation/ });
    expect(screen.queryByRole('option', { name: /Old Service/ })).toBeNull();
    expect((screen.getByRole('button', { name: 'Confirm booking' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('only offers doctors for the chosen service and loads times for the chosen date', async () => {
    renderBooking();
    await chooseServiceDoctorDate();
    expect(listDoctors).toHaveBeenCalledWith(expect.objectContaining({ serviceId: 's-1' }));
    const group = await screen.findByRole('group', { name: 'Available times' });
    expect(within(group).getByRole('button', { name: '09:00' })).toBeDefined();
    expect(getAvailability).toHaveBeenCalledWith('d-1', 's-1', '2030-01-10', expect.anything());
  });

  it('books the chosen time with an Idempotency-Key and goes to My Appointments', async () => {
    vi.mocked(createAppointment).mockResolvedValue(appt());
    renderBooking();
    await chooseServiceDoctorDate();
    fireEvent.click(await screen.findByRole('button', { name: '09:30' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));
    await waitFor(() =>
      expect(createAppointment).toHaveBeenCalledWith(
        { serviceId: 's-1', doctorId: 'd-1', startDatetime: '2030-01-10T09:30:00+07:00' },
        'test-idempotency-key-1'
      )
    );
    expect(await screen.findByRole('heading', { name: 'Appointments landing' })).toBeDefined();
  });

  it('uses a different Idempotency-Key for a different slot, and the same key when the same slot is retried', async () => {
    let n = 0;
    vi.mocked(newIdempotencyKey).mockImplementation(() => `key-${++n}-abcdefgh`);
    // Every attempt fails with an unknown outcome (network error): the request may have reached the server.
    vi.mocked(createAppointment).mockRejectedValue(new Error('Network error'));
    renderBooking();
    await chooseServiceDoctorDate();
    const book = () => fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));

    fireEvent.click(await screen.findByRole('button', { name: '09:00' }));
    book();
    await waitFor(() => expect(createAppointment).toHaveBeenCalledTimes(1));
    await screen.findByText('Network error');

    // Slot B: a different payload must never reuse A's key.
    fireEvent.click(screen.getByRole('button', { name: '09:30' }));
    book();
    await waitFor(() => expect(createAppointment).toHaveBeenCalledTimes(2));
    await waitFor(() => expect((screen.getByRole('button', { name: 'Confirm booking' }) as HTMLButtonElement).disabled).toBe(false));

    // Retry slot A: the key of the first A attempt is reused.
    fireEvent.click(screen.getByRole('button', { name: '09:00' }));
    book();
    await waitFor(() => expect(createAppointment).toHaveBeenCalledTimes(3));

    const calls = vi.mocked(createAppointment).mock.calls;
    expect(calls[0][0].startDatetime).toBe('2030-01-10T09:00:00+07:00');
    expect(calls[1][0].startDatetime).toBe('2030-01-10T09:30:00+07:00');
    expect(calls[1][1]).not.toBe(calls[0][1]);
    expect(calls[2][0].startDatetime).toBe(calls[0][0].startDatetime);
    expect(calls[2][1]).toBe(calls[0][1]);
  });

  it('starts over with new keys when the date changes', async () => {
    let n = 0;
    vi.mocked(newIdempotencyKey).mockImplementation(() => `key-${++n}-abcdefgh`);
    vi.mocked(createAppointment).mockRejectedValue(new Error('Network error'));
    renderBooking();
    await chooseServiceDoctorDate();
    fireEvent.click(await screen.findByRole('button', { name: '09:00' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));
    await screen.findByText('Network error');
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2030-01-11' } });
    fireEvent.click(await screen.findByRole('button', { name: '09:00' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));
    await waitFor(() => expect(createAppointment).toHaveBeenCalledTimes(2));
    expect(vi.mocked(createAppointment).mock.calls[1][1]).not.toBe(vi.mocked(createAppointment).mock.calls[0][1]);
  });

  it('shows a clear message and reloads the times when the slot was just taken (409)', async () => {
    vi.mocked(createAppointment).mockRejectedValue(new ApiClientError('Slot taken', 'SLOT_UNAVAILABLE', 409));
    renderBooking();
    await chooseServiceDoctorDate();
    fireEvent.click(await screen.findByRole('button', { name: '09:00' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));
    expect(await screen.findByText('That time was just taken. Please choose another time.')).toBeDefined();
    await waitFor(() => expect(getAvailability).toHaveBeenCalledTimes(2));
    expect((screen.getByRole('button', { name: 'Confirm booking' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the API message for other failures and stays on the page', async () => {
    vi.mocked(createAppointment).mockRejectedValue(new ApiClientError('The selected doctor is not active.', 'INACTIVE_DOCTOR', 422));
    renderBooking();
    await chooseServiceDoctorDate();
    fireEvent.click(await screen.findByRole('button', { name: '09:00' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));
    expect(await screen.findByText('The selected doctor is not active.')).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Appointments landing' })).toBeNull();
  });

  it('says so when no times are available on the chosen date', async () => {
    vi.mocked(getAvailability).mockResolvedValue(availability([]));
    renderBooking();
    await chooseServiceDoctorDate();
    expect(await screen.findByText(/No times are available/)).toBeDefined();
  });
});

describe('MyAppointmentsPage (F-013, F-014)', () => {
  it('shows the appointment with doctor, service and clinic-local time', async () => {
    renderList();
    const row = await screen.findByTestId('appointment-row');
    expect(within(row).getByText('General Consultation')).toBeDefined();
    expect(within(row).getByText(/Dr\. Somchai/)).toBeDefined();
    expect(within(row).getByText(/09:00/)).toBeDefined(); // 02:00Z = 09:00 Asia/Bangkok
    expect(listAppointments).toHaveBeenCalledWith('upcoming', 1, 10, expect.anything());
  });

  it('shows a confirmation after booking and an empty state with no appointments', async () => {
    vi.mocked(listAppointments).mockResolvedValue({ items: [], page: 1, limit: 10, total: 0 });
    renderList({ booked: true });
    expect(await screen.findByText('Your appointment is confirmed.')).toBeDefined();
    expect(await screen.findByText('You have no upcoming appointments.')).toBeDefined();
  });

  it('switches to Past and hides Reschedule/Cancel for past rows', async () => {
    renderList();
    await screen.findByTestId('appointment-row');
    vi.mocked(listAppointments).mockResolvedValue({ items: [appt({ status: 'COMPLETED' })], page: 1, limit: 10, total: 1 });
    fireEvent.click(screen.getByRole('tab', { name: 'Past' }));
    await waitFor(() => expect(listAppointments).toHaveBeenLastCalledWith('past', 1, 10, expect.anything()));
    await screen.findByText('COMPLETED');
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  });

  it('cancels after confirmation and reloads the list', async () => {
    vi.mocked(cancelAppointment).mockResolvedValue(appt({ status: 'CANCELLED' }));
    renderList();
    await screen.findByTestId('appointment-row');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const dialog = await screen.findByRole('dialog');
    vi.mocked(listAppointments).mockResolvedValue({ items: [], page: 1, limit: 10, total: 0 });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel appointment' }));
    await waitFor(() => expect(cancelAppointment).toHaveBeenCalledWith('a-1'));
    expect(await screen.findByText('Your appointment was cancelled.')).toBeDefined();
    expect(await screen.findByText('You have no upcoming appointments.')).toBeDefined();
  });

  it('keeps a cancelled upcoming appointment visible as CANCELLED without actions', async () => {
    vi.mocked(listAppointments).mockResolvedValue({ items: [appt({ status: 'CANCELLED' })], page: 1, limit: 10, total: 1 });
    renderList();
    const row = await screen.findByTestId('appointment-row');
    expect(within(row).getByText('CANCELLED')).toBeDefined();
    expect(within(row).queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(within(row).queryByRole('button', { name: 'Reschedule' })).toBeNull();
  });

  it('shows the cutoff message when the API answers 422 CUTOFF_EXCEEDED', async () => {
    vi.mocked(cancelAppointment).mockRejectedValue(new ApiClientError('cutoff', 'CUTOFF_EXCEEDED', 422));
    renderList();
    await screen.findByTestId('appointment-row');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel appointment' }));
    expect(await within(dialog).findByText(/too close to its start time/)).toBeDefined();
  });

  it('reschedules to the chosen new time', async () => {
    vi.mocked(rescheduleAppointment).mockResolvedValue(appt());
    renderList();
    await screen.findByTestId('appointment-row');
    fireEvent.click(screen.getByRole('button', { name: 'Reschedule' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('New date'), { target: { value: '2030-01-10' } });
    fireEvent.click(await within(dialog).findByRole('button', { name: '09:30' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm new time' }));
    await waitFor(() => expect(rescheduleAppointment).toHaveBeenCalledWith('a-1', '2030-01-10T09:30:00+07:00'));
    expect(await screen.findByText('Your appointment was rescheduled.')).toBeDefined();
    expect(getAvailability).toHaveBeenCalledWith('d-1', 's-1', '2030-01-10', expect.anything());
  });

  it('shows an error banner with Retry when the list cannot be loaded', async () => {
    vi.mocked(listAppointments).mockRejectedValueOnce(new Error('Network down'));
    renderList();
    expect(await screen.findByText('Network down')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByTestId('appointment-row');
  });

  it('paginates when there are more appointments than one page', async () => {
    vi.mocked(listAppointments).mockResolvedValue({ items: [appt()], page: 1, limit: 10, total: 25 });
    renderList();
    await screen.findByText('Page 1 of 3');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(listAppointments).toHaveBeenLastCalledWith('upcoming', 2, 10, expect.anything()));
  });
});

// The clinic's timezone, not the browser's, decides which day is "today" (PR #48 review).
// The instants and zones are chosen so the clinic date differs from the date in UTC and in
// Asia/Bangkok, i.e. from the browser date on this sandbox as well as on the team's machines.
describe('clinic-local "today" (F-009, F-010, F-014)', () => {
  afterEach(() => vi.useRealTimers());

  const freeze = (iso: string) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(iso));
  };

  it('clinicToday uses the given timezone, not the host timezone', () => {
    const instant = new Date('2030-01-10T12:00:00Z');
    expect(clinicToday('Pacific/Kiritimati', instant)).toBe('2030-01-11'); // UTC+14: already the 11th
    expect(clinicToday('Pacific/Pago_Pago', new Date('2030-01-10T03:00:00Z'))).toBe('2030-01-09'); // UTC-11: still the 9th
    expect(clinicToday('Asia/Bangkok', new Date('2030-01-10T20:00:00Z'))).toBe('2030-01-11'); // UTC+7
    expect(clinicToday('America/Los_Angeles', new Date('2030-01-10T03:00:00Z'))).toBe('2030-01-09'); // UTC-8
  });

  it('clinicToday falls back to Asia/Bangkok for an invalid timezone name', () => {
    expect(clinicToday('Not/AZone', new Date('2030-01-10T20:00:00Z'))).toBe('2030-01-11');
  });

  it('the booking date input starts at the clinic date when the clinic is ahead of the browser', async () => {
    freeze('2030-01-10T12:00:00Z');
    vi.mocked(getPublicSettings).mockResolvedValue({ timezone: 'Pacific/Kiritimati' } as never);
    renderBooking();
    await waitFor(() => expect(screen.getByLabelText('Date').getAttribute('min')).toBe('2030-01-11'));
  });

  it('the booking date input still offers the clinic date when the clinic is behind the browser', async () => {
    freeze('2030-01-10T03:00:00Z');
    vi.mocked(getPublicSettings).mockResolvedValue({ timezone: 'Pacific/Pago_Pago' } as never);
    renderBooking();
    await waitFor(() => expect(screen.getByLabelText('Date').getAttribute('min')).toBe('2030-01-09'));
  });

  it('uses the default clinic zone when the public settings cannot be loaded', async () => {
    freeze('2030-01-10T20:00:00Z'); // Asia/Bangkok: 11 Jan 03:00
    vi.mocked(getPublicSettings).mockRejectedValue(new Error('offline'));
    renderBooking();
    await waitFor(() => expect(screen.getByLabelText('Date').getAttribute('min')).toBe('2030-01-11'));
  });

  it('the reschedule date input also starts at the clinic date', async () => {
    freeze('2030-01-10T12:00:00Z');
    vi.mocked(getPublicSettings).mockResolvedValue({ timezone: 'Pacific/Kiritimati' } as never);
    renderList();
    await screen.findByTestId('appointment-row');
    fireEvent.click(screen.getByRole('button', { name: 'Reschedule' }));
    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(within(dialog).getByLabelText('New date').getAttribute('min')).toBe('2030-01-11'));
  });
});
