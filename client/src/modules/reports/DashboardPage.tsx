import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertBanner } from '../../shared/components/AlertBanner';
import { Skeleton } from '../../shared/components/Skeleton';
import { getAdminDashboard, getDoctorDashboard } from './api';
import { type AppointmentStatus, type DashboardData } from './types';

const STATUSES: AppointmentStatus[] = ['CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'];

interface DashboardPageProps {
  role: 'ADMIN' | 'DOCTOR';
}

function displayDateTime(value: string, timezone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: timezone,
  }).format(new Date(value));
}

function rateLabel(value: number | null): string {
  return value === null ? 'N/A' : `${(value * 100).toFixed(2)}%`;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ role }) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setError('');

    const load = role === 'ADMIN' ? getAdminDashboard : getDoctorDashboard;
    load(controller.signal)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((cause: unknown) => {
        if (active && !(cause instanceof DOMException && cause.name === 'AbortError')) {
          setError(cause instanceof Error ? cause.message : 'Unable to load the dashboard.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [role, retry]);

  const title = role === 'ADMIN' ? 'Clinic Dashboard' : 'My Appointments';

  return (
    <section className="space-y-6" aria-labelledby="dashboard-title">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 id="dashboard-title" className="text-2xl font-bold text-slate-900">{title}</h1>
          {data && <p className="mt-1 text-sm text-slate-600">Today: {data.today} ({data.timezone})</p>}
        </div>
        {role === 'ADMIN' && (
          <Link to="/admin/reports" className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800">
            Appointment reports
          </Link>
        )}
      </header>

      {error && (
        <AlertBanner
          variant="error"
          message={error}
          action={<button className="font-semibold underline" onClick={() => setRetry((value) => value + 1)}>Retry</button>}
        />
      )}

      {loading && (
        <div className="space-y-3" aria-label="Loading dashboard">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      )}

      {!loading && data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <MetricCard label="Total today" value={data.todaySummary.total} />
            {STATUSES.map((status) => (
              <MetricCard key={status} label={status.replace('_', ' ')} value={data.todaySummary.byStatus[status]} />
            ))}
          </div>

          {role === 'ADMIN' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <MetricCard label="No-show rate" value={rateLabel(data.todaySummary.noShowRate)} />
              <MetricCard label="Cancellation rate" value={rateLabel(data.todaySummary.cancellationRate)} />
            </div>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="upcoming-title">
            <h2 id="upcoming-title" className="text-lg font-semibold text-slate-900">Upcoming confirmed appointments</h2>
            {data.upcoming.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">There are no upcoming appointments.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead>
                    <tr className="text-slate-600">
                      <th className="px-3 py-2 font-semibold">Date and time</th>
                      <th className="px-3 py-2 font-semibold">Service</th>
                      {role === 'ADMIN' && <th className="px-3 py-2 font-semibold">Doctor</th>}
                      <th className="px-3 py-2 font-semibold">Patient</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.upcoming.map((appointment) => (
                      <tr key={appointment.appointmentId}>
                        <td className="whitespace-nowrap px-3 py-3">{displayDateTime(appointment.startDatetime, data.timezone)}</td>
                        <td className="px-3 py-3">{appointment.serviceNameSnapshot}</td>
                        {role === 'ADMIN' && <td className="px-3 py-3">{appointment.doctor.fullName}</td>}
                        <td className="px-3 py-3">{appointment.patient.fullName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {role === 'ADMIN' && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Breakdown title="Appointments by doctor" rows={data.todaySummary.byDoctor.map((row) => ({ label: row.doctorName, total: row.total }))} />
              <Breakdown title="Appointments by service" rows={data.todaySummary.byService.map((row) => ({ label: row.serviceName, total: row.total }))} />
            </div>
          )}
        </>
      )}
    </section>
  );
};

const MetricCard: React.FC<{ label: string; value: string | number }> = ({ label, value }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <p className="text-sm text-slate-600">{label}</p>
    <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
  </div>
);

const Breakdown: React.FC<{ title: string; rows: Array<{ label: string; total: number }> }> = ({ title, rows }) => (
  <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
    <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
    {rows.length === 0 ? (
      <p className="mt-3 text-sm text-slate-600">No appointments today.</p>
    ) : (
      <ul className="mt-3 divide-y divide-slate-100">
        {rows.map((row) => (
          <li key={row.label} className="flex justify-between gap-4 py-2 text-sm">
            <span>{row.label}</span><span className="font-semibold">{row.total}</span>
          </li>
        ))}
      </ul>
    )}
  </section>
);
