// Appointly Server — Reports service (F-018/F-019, Sprint 3 progress)
import { prisma } from '../../shared/database';
import { AppError } from '../../shared/middleware/errorHandler';
import { addDaysToDateString, toZonedDateString, zonedLocalToUtc } from '../../shared/utils/timezone';
import { summarizeAppointments } from './aggregate';

async function clinicTimezone(): Promise<string> {
  return (await prisma.clinicSetting.findFirst())?.timezone ?? 'Asia/Bangkok';
}

export class ReportService {
  /** Summary over the clinic-local date range [from, to] inclusive; capped at 366 days. */
  async summary(from: string, to: string, doctorUserId?: string) {
    if (from > to) throw AppError.badRequest('from must not be after to.', 'VALIDATION_ERROR');
    if (addDaysToDateString(from, 366) < to) throw AppError.badRequest('The date range must not exceed 366 days.', 'VALIDATION_ERROR');
    const tz = await clinicTimezone();
    const rows = await prisma.appointment.findMany({
      where: {
        startDatetime: { gte: zonedLocalToUtc(from, 0, tz), lt: zonedLocalToUtc(addDaysToDateString(to, 1), 0, tz) },
        ...(doctorUserId ? { doctor: { userId: doctorUserId } } : {}),
      },
      select: { status: true, doctorId: true, serviceNameSnapshot: true, doctor: { select: { fullName: true } } },
    });
    return {
      from, to, timezone: tz,
      ...summarizeAppointments(rows.map((r) => ({ status: r.status, doctorId: r.doctorId, doctorName: r.doctor.fullName, serviceName: r.serviceNameSnapshot }))),
    };
  }

  /** Today's (clinic-local) counts plus the next confirmed appointments. */
  async dashboard(doctorUserId?: string, now = new Date()) {
    const tz = await clinicTimezone();
    const today = toZonedDateString(now, tz);
    const scope = doctorUserId ? { doctor: { userId: doctorUserId } } : {};
    const [todaySummary, upcoming] = await Promise.all([
      this.summary(today, today, doctorUserId),
      prisma.appointment.findMany({
        where: { status: 'CONFIRMED', startDatetime: { gt: now }, ...scope },
        orderBy: { startDatetime: 'asc' }, take: 10,
        select: { appointmentId: true, startDatetime: true, endDatetime: true, serviceNameSnapshot: true, doctor: { select: { fullName: true } }, patient: { select: { fullName: true } } },
      }),
    ]);
    return { today, timezone: tz, todaySummary, upcoming };
  }
}
export const reportService = new ReportService();
