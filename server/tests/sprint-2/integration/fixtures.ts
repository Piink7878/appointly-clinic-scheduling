// Shared fixtures for Sprint 2 API+DB integration tests. Run by the team on PostgreSQL 16, 5 Dec 2026 (39/39); not runnable in the authoring sandbox (no Prisma engine):
// they run in CI / on a developer machine with PostgreSQL 16 (see docs/evidence/deliverable-2/RUN-ME.md).
import request from 'supertest';
import { app } from '../../../src/app';
import { prisma } from '../../../src/shared/database';
import { hashPassword } from '../../../src/shared/utils/security';
import { addDaysToDateString, toZonedDateString, zonedLocalToUtc } from '../../../src/shared/utils/timezone';
import { cookiesOf } from '../../helpers';

export const PASSWORD = 'ChangeMe123!';
export const ADMIN_EMAIL = 'admin@appointly.local';

export interface Fixture {
  tag: string; timezone: string; cutoffHours: number;
  doctorId: string; doctorUserId: string; doctorEmail: string;
  otherDoctorId: string; otherDoctorEmail: string;
  serviceId: string; inactiveServiceId: string;
  patientA: { patientId: string; userId: string; email: string };
  patientB: { patientId: string; userId: string; email: string };
  adminUserId: string;
}

export async function login(email: string, password = PASSWORD): Promise<string[]> {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login ${email} failed: ${res.status} ${JSON.stringify(res.body)}`);
  return cookiesOf(res);
}

/** Clinic-local date `days` from today (never today, so "future" is unambiguous). */
export async function futureDate(days: number): Promise<string> {
  const tz = (await prisma.clinicSetting.findFirstOrThrow()).timezone;
  return addDaysToDateString(toZonedDateString(new Date(), tz), days);
}

/** UTC ISO instant of HH:MM (clinic-local) on a date. */
export async function at(date: string, hhmm: string): Promise<string> {
  const tz = (await prisma.clinicSetting.findFirstOrThrow()).timezone;
  const [h, m] = hhmm.split(':').map(Number);
  return zonedLocalToUtc(date, h * 3600 + m * 60, tz).toISOString();
}

export async function createFixture(): Promise<Fixture> {
  const tag = `s2-${Date.now()}-${Math.floor(Math.random() * 1e4)}`;
  const setting = await prisma.clinicSetting.findFirstOrThrow();
  const passwordHash = await hashPassword(PASSWORD);
  const mkUser = (role: 'DOCTOR' | 'PATIENT', n: string) =>
    prisma.user.create({ data: { email: `${tag}-${n}@test.local`, passwordHash, role, accountStatus: 'ACTIVE' } });

  const [du, du2, pu1, pu2] = await Promise.all([mkUser('DOCTOR', 'doc'), mkUser('DOCTOR', 'doc2'), mkUser('PATIENT', 'pa'), mkUser('PATIENT', 'pb')]);
  const doctor = await prisma.doctor.create({ data: { userId: du.userId, fullName: `Dr ${tag}`, specialization: 'GP' } });
  const doctor2 = await prisma.doctor.create({ data: { userId: du2.userId, fullName: `Dr2 ${tag}`, specialization: 'GP' } });
  const service = await prisma.medicalService.create({ data: { serviceName: `Svc ${tag}`, durationMinutes: 30 } });
  const inactive = await prisma.medicalService.create({ data: { serviceName: `Off ${tag}`, durationMinutes: 30, serviceStatus: 'INACTIVE' } });
  await prisma.doctorService.createMany({ data: [
    { doctorId: doctor.doctorId, serviceId: service.serviceId }, { doctorId: doctor.doctorId, serviceId: inactive.serviceId },
    { doctorId: doctor2.doctorId, serviceId: service.serviceId },
  ] });
  for (const d of [doctor, doctor2]) {
    await prisma.doctorSchedule.createMany({ data: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ doctorId: d.doctorId, dayOfWeek, startTime: '09:00', endTime: '17:00' })) });
  }
  const pa = await prisma.patient.create({ data: { userId: pu1.userId, fullName: `Pat A ${tag}`, phoneNumber: '0812345678' } });
  const pb = await prisma.patient.create({ data: { userId: pu2.userId, fullName: `Pat B ${tag}`, phoneNumber: '0898765432' } });
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: ADMIN_EMAIL } });

  return {
    tag, timezone: setting.timezone, cutoffHours: setting.cancellationCutoffHours,
    doctorId: doctor.doctorId, doctorUserId: du.userId, doctorEmail: du.email, otherDoctorId: doctor2.doctorId, otherDoctorEmail: du2.email,
    serviceId: service.serviceId, inactiveServiceId: inactive.serviceId,
    patientA: { patientId: pa.patientId, userId: pu1.userId, email: pu1.email },
    patientB: { patientId: pb.patientId, userId: pu2.userId, email: pu2.email },
    adminUserId: admin.userId,
  };
}

export async function destroyFixture(f: Fixture): Promise<void> {
  const userIds = [f.doctorUserId, f.patientA.userId, f.patientB.userId];
  const doctors = await prisma.doctor.findMany({ where: { OR: [{ doctorId: f.doctorId }, { doctorId: f.otherDoctorId }] }, select: { doctorId: true, userId: true } });
  const appts = await prisma.appointment.findMany({ where: { OR: [{ doctorId: { in: doctors.map((d) => d.doctorId) } }, { patientId: { in: [f.patientA.patientId, f.patientB.patientId] } }] }, select: { appointmentId: true } });
  const ids = appts.map((a) => a.appointmentId);
  await prisma.appointmentHistory.deleteMany({ where: { appointmentId: { in: ids } } });
  await prisma.appointment.deleteMany({ where: { appointmentId: { in: ids } } });
  await prisma.auditLog.deleteMany({ where: { OR: [{ entityId: { in: [f.doctorId, f.patientA.patientId, f.patientB.patientId] } }, { entityId: { in: ids } }] } });
  await prisma.scheduleException.deleteMany({ where: { doctorId: { in: doctors.map((d) => d.doctorId) } } });
  await prisma.doctorSchedule.deleteMany({ where: { doctorId: { in: doctors.map((d) => d.doctorId) } } });
  await prisma.doctorService.deleteMany({ where: { doctorId: { in: doctors.map((d) => d.doctorId) } } });
  await prisma.medicalService.deleteMany({ where: { serviceId: { in: [f.serviceId, f.inactiveServiceId] } } });
  await prisma.patient.deleteMany({ where: { patientId: { in: [f.patientA.patientId, f.patientB.patientId] } } });
  await prisma.doctor.deleteMany({ where: { doctorId: { in: doctors.map((d) => d.doctorId) } } });
  await prisma.user.deleteMany({ where: { userId: { in: [...userIds, ...doctors.map((d) => d.userId)] } } });
}

export const key = () => `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
export { request, app };
