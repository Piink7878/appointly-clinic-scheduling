import React, { useState } from 'react';
import { AlertBanner } from '../../shared/components/AlertBanner';
import { getAppointmentReport } from './api';
import { type AppointmentReport, type AppointmentStatus } from './types';

const STATUSES: AppointmentStatus[] = ['CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'];

export const AdminReportsPage: React.FC = () => {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [report, setReport] = useState<AppointmentReport | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setReport(null);
    if (!from || !to) {
      setError('Choose both a start date and an end date.');
      return;
    }
    if (from > to) {
      setError('The start date must be on or before the end date.');
      return;
    }

    setLoading(true);
    try {
      setReport(await getAppointmentReport(from, to));
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Unable to load the report.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="space-y-6" aria-labelledby="reports-title">
      <header>
        <h1 id="reports-title" className="text-2xl font-bold text-slate-900">Appointment Reports</h1>
        <p className="mt-1 text-sm text-slate-600">Choose a clinic-local date range of up to 366 days.</p>
      </header>

      {error && <AlertBanner variant="error" message={error} />}

      <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="flex min-w-48 flex-col gap-1 text-sm font-medium text-slate-700">
          From
          <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} required className="rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        <label className="flex min-w-48 flex-col gap-1 text-sm font-medium text-slate-700">
          To
          <input type="date" value={to} onChange={(event) => setTo(event.target.value)} required className="rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        <button type="submit" disabled={loading} className="rounded-lg bg-amber-700 px-4 py-2 font-semibold text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-60">
          {loading ? 'Loading report…' : 'Run report'}
        </button>
      </form>

      {loading && <p role="status" className="text-sm text-slate-600">Loading appointment report…</p>}

      {report && (
        <section className="space-y-4" aria-labelledby="report-results-title">
          <div>
            <h2 id="report-results-title" className="text-lg font-semibold text-slate-900">Results: {report.from} to {report.to}</h2>
            <p className="text-sm text-slate-600">Dates use {report.timezone}.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Metric label="Total appointments" value={report.total} />
            {STATUSES.map((status) => <Metric key={status} label={status.replace('_', ' ')} value={report.byStatus[status]} />)}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Breakdown title="By doctor" rows={report.byDoctor.map((row) => ({ label: row.doctorName, total: row.total }))} />
            <Breakdown title="By service" rows={report.byService.map((row) => ({ label: row.serviceName, total: row.total }))} />
          </div>
          <p className="text-sm text-slate-600">
            No-show rate: {formatRate(report.noShowRate)} · Cancellation rate: {formatRate(report.cancellationRate)}
          </p>
        </section>
      )}
    </section>
  );
};

function formatRate(rate: number | null): string {
  return rate === null ? 'N/A' : `${(rate * 100).toFixed(2)}%`;
}

const Metric: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <p className="text-sm text-slate-600">{label}</p>
    <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
  </div>
);

const Breakdown: React.FC<{ title: string; rows: Array<{ label: string; total: number }> }> = ({ title, rows }) => (
  <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
    <h3 className="font-semibold text-slate-900">{title}</h3>
    {rows.length === 0 ? (
      <p className="mt-3 text-sm text-slate-600">No appointments in this period.</p>
    ) : (
      <ul className="mt-3 divide-y divide-slate-100">
        {rows.map((row) => <li key={row.label} className="flex justify-between gap-4 py-2 text-sm"><span>{row.label}</span><span className="font-semibold">{row.total}</span></li>)}
      </ul>
    )}
  </section>
);
