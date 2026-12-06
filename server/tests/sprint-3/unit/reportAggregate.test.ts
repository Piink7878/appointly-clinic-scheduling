import { describe, expect, it } from 'vitest';
import { summarizeAppointments, type ReportRow } from '../../../src/modules/reports/aggregate';

const row = (status: ReportRow['status'], doctorId = 'd1', doctorName = 'Dr A', serviceName = 'Consult'): ReportRow => ({ status, doctorId, doctorName, serviceName });

describe('summarizeAppointments (STS-S3-003, F-018/F-019)', () => {
  it('returns zeros and null rates for no appointments', () => {
    const s = summarizeAppointments([]);
    expect(s.total).toBe(0);
    expect(s.byStatus).toEqual({ CONFIRMED: 0, COMPLETED: 0, CANCELLED: 0, NO_SHOW: 0 });
    expect(s.noShowRate).toBeNull();
    expect(s.cancellationRate).toBeNull();
    expect(s.byDoctor).toEqual([]);
  });
  it('counts by status', () => {
    const s = summarizeAppointments([row('CONFIRMED'), row('COMPLETED'), row('COMPLETED'), row('CANCELLED'), row('NO_SHOW')]);
    expect(s.total).toBe(5);
    expect(s.byStatus).toEqual({ CONFIRMED: 1, COMPLETED: 2, CANCELLED: 1, NO_SHOW: 1 });
  });
  it('no-show rate is over visits that were due (completed + no-show), not over all rows', () => {
    const s = summarizeAppointments([row('COMPLETED'), row('COMPLETED'), row('COMPLETED'), row('NO_SHOW'), row('CANCELLED'), row('CONFIRMED')]);
    expect(s.noShowRate).toBe(0.25);
  });
  it('no-show rate is null when nothing was due yet', () => expect(summarizeAppointments([row('CONFIRMED'), row('CANCELLED')]).noShowRate).toBeNull());
  it('cancellation rate is over all appointments, rounded to 4 places', () => {
    expect(summarizeAppointments([row('CANCELLED'), row('CONFIRMED'), row('CONFIRMED')]).cancellationRate).toBe(0.3333);
  });
  it('groups by doctor and service, busiest first, ties by name', () => {
    const s = summarizeAppointments([
      row('COMPLETED', 'd2', 'Dr B', 'X-Ray'), row('COMPLETED', 'd1', 'Dr A', 'Consult'), row('COMPLETED', 'd1', 'Dr A', 'Consult'), row('COMPLETED', 'd2', 'Dr B', 'Consult'),
    ]);
    expect(s.byDoctor).toEqual([{ doctorId: 'd1', doctorName: 'Dr A', total: 2 }, { doctorId: 'd2', doctorName: 'Dr B', total: 2 }]);
    expect(s.byService).toEqual([{ serviceName: 'Consult', total: 3 }, { serviceName: 'X-Ray', total: 1 }]);
  });
});
