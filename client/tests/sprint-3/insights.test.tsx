import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AdminReportsPage } from '../../src/modules/reports/AdminReportsPage';
import { DashboardPage } from '../../src/modules/reports/DashboardPage';
import { type AppointmentReport, type DashboardData } from '../../src/modules/reports/types';

vi.mock('../../src/modules/reports/api', () => ({
  getAdminDashboard: vi.fn(),
  getDoctorDashboard: vi.fn(),
  getAppointmentReport: vi.fn(),
}));

import { getAdminDashboard, getAppointmentReport, getDoctorDashboard } from '../../src/modules/reports/api';

const summary = {
  total: 2,
  byStatus: { CONFIRMED: 1, COMPLETED: 1, CANCELLED: 0, NO_SHOW: 0 },
  noShowRate: 0,
  cancellationRate: 0,
  byDoctor: [{ doctorId: 'doctor-1', doctorName: 'Dr Ada', total: 2 }],
  byService: [{ serviceName: 'Consultation', total: 2 }],
};

const dashboard: DashboardData = {
  today: '2030-01-10',
  timezone: 'Asia/Bangkok',
  todaySummary: summary,
  upcoming: [{
    appointmentId: 'appointment-1',
    startDatetime: '2030-01-10T02:00:00.000Z',
    endDatetime: '2030-01-10T02:30:00.000Z',
    serviceNameSnapshot: 'Consultation',
    doctor: { fullName: 'Dr Ada' },
    patient: { fullName: 'Pat One' },
  }],
};

const report: AppointmentReport = {
  from: '2030-01-01',
  to: '2030-01-10',
  timezone: 'Asia/Bangkok',
  ...summary,
};

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.mocked(getAdminDashboard).mockResolvedValue(dashboard);
  vi.mocked(getDoctorDashboard).mockResolvedValue(dashboard);
  vi.mocked(getAppointmentReport).mockResolvedValue(report);
});

describe('DashboardPage', () => {
  it('loads the admin dashboard and renders persisted summaries and upcoming appointments', async () => {
    render(<MemoryRouter><DashboardPage role="ADMIN" /></MemoryRouter>);

    expect(await screen.findByRole('heading', { name: 'Clinic Dashboard' })).toBeDefined();
    expect(screen.getByText('Total today')).toBeDefined();
    expect(await screen.findAllByText('Dr Ada')).toHaveLength(2);
    expect(screen.getByText('Pat One')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Appointment reports' })).toBeDefined();
    expect(getAdminDashboard).toHaveBeenCalledOnce();
    expect(getDoctorDashboard).not.toHaveBeenCalled();
  });

  it('loads the doctor-scoped dashboard and shows an empty upcoming state', async () => {
    vi.mocked(getDoctorDashboard).mockResolvedValue({ ...dashboard, upcoming: [] });
    render(<MemoryRouter><DashboardPage role="DOCTOR" /></MemoryRouter>);

    expect(await screen.findByRole('heading', { name: 'My Appointments' })).toBeDefined();
    expect(await screen.findByText('There are no upcoming appointments.')).toBeDefined();
    expect(getDoctorDashboard).toHaveBeenCalledOnce();
    expect(screen.queryByRole('link', { name: 'Appointment reports' })).toBeNull();
  });

  it('shows an explicit load error and retries the request', async () => {
    vi.mocked(getAdminDashboard)
      .mockRejectedValueOnce(new Error('Dashboard unavailable'))
      .mockResolvedValueOnce(dashboard);
    render(<MemoryRouter><DashboardPage role="ADMIN" /></MemoryRouter>);

    expect(await screen.findByText('Dashboard unavailable')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(getAdminDashboard).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Pat One')).toBeDefined();
  });
});

describe('AdminReportsPage', () => {
  it('loads and displays report results for the selected date range', async () => {
    render(<MemoryRouter><AdminReportsPage /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2030-01-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2030-01-10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run report' }));

    expect(await screen.findByRole('heading', { name: 'Results: 2030-01-01 to 2030-01-10' })).toBeDefined();
    expect(screen.getByText('Total appointments')).toBeDefined();
    expect(screen.getByText('Dr Ada')).toBeDefined();
    expect(getAppointmentReport).toHaveBeenCalledWith('2030-01-01', '2030-01-10');
  });

  it('rejects a reversed date range without making a request', async () => {
    render(<MemoryRouter><AdminReportsPage /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2030-01-11' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2030-01-10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run report' }));

    expect((await screen.findByRole('alert')).textContent).toContain('The start date must be on or before the end date.');
    expect(getAppointmentReport).not.toHaveBeenCalled();
  });

  it('shows a server error instead of presenting a failed report as successful', async () => {
    vi.mocked(getAppointmentReport).mockRejectedValue(new Error('Report request failed'));
    render(<MemoryRouter><AdminReportsPage /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2030-01-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2030-01-10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run report' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Report request failed');
    expect(screen.queryByRole('heading', { name: /Results:/ })).toBeNull();
  });
});
