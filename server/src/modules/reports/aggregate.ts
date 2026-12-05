// Appointly Server — Pure report aggregation (F-018/F-019). No database: rows in, numbers out.
export type StatusName = 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
export interface ReportRow { status: StatusName; doctorId: string; doctorName: string; serviceName: string }

export interface StatusCounts { CONFIRMED: number; COMPLETED: number; CANCELLED: number; NO_SHOW: number }
export interface Summary {
  total: number;
  byStatus: StatusCounts;
  /** NO_SHOW / (COMPLETED + NO_SHOW): of the visits that were due, how many did not show. null when none were due. */
  noShowRate: number | null;
  /** CANCELLED / total. null when there are no appointments. */
  cancellationRate: number | null;
  byDoctor: Array<{ doctorId: string; doctorName: string; total: number }>;
  byService: Array<{ serviceName: string; total: number }>;
}

const round4 = (n: number) => Math.round(n * 10_000) / 10_000;

export function summarizeAppointments(rows: ReportRow[]): Summary {
  const byStatus: StatusCounts = { CONFIRMED: 0, COMPLETED: 0, CANCELLED: 0, NO_SHOW: 0 };
  const doctors = new Map<string, { doctorId: string; doctorName: string; total: number }>();
  const services = new Map<string, number>();
  for (const r of rows) {
    byStatus[r.status] += 1;
    const d = doctors.get(r.doctorId) ?? { doctorId: r.doctorId, doctorName: r.doctorName, total: 0 };
    d.total += 1; doctors.set(r.doctorId, d);
    services.set(r.serviceName, (services.get(r.serviceName) ?? 0) + 1);
  }
  const due = byStatus.COMPLETED + byStatus.NO_SHOW;
  return {
    total: rows.length,
    byStatus,
    noShowRate: due === 0 ? null : round4(byStatus.NO_SHOW / due),
    cancellationRate: rows.length === 0 ? null : round4(byStatus.CANCELLED / rows.length),
    byDoctor: [...doctors.values()].sort((a, b) => b.total - a.total || a.doctorName.localeCompare(b.doctorName)),
    byService: [...services.entries()].map(([serviceName, total]) => ({ serviceName, total })).sort((a, b) => b.total - a.total || a.serviceName.localeCompare(b.serviceName)),
  };
}
