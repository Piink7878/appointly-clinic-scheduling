// ==============================================================================
// Appointly Server — Appointment Service (F-009..F-015)
// ==============================================================================
// Reference: SRS FR-023..FR-040, BR-001..BR-033, NFR-014, NFR-017, NFR-018; Sprint 2 Contracts S2-D1..S2-D7
// Concurrency: every write takes a per-doctor advisory lock, re-validates inside the transaction, and the
// database GiST exclusion constraint `no_overlapping_confirmed_appointments` is the final guard.
// ==============================================================================

import { Prisma, type Appointment } from '@prisma/client';
import { prisma } from '../../shared/database';
import { AppError } from '../../shared/middleware/errorHandler';
import { type AuthUserPayload } from '../../shared/types';
import { isValidUuid } from '../../shared/utils/uuid';
import { parseClinicCalendarDate, toZonedDateString, zonedLocalToUtc, addDaysToDateString } from '../../shared/utils/timezone';
import { classifyRequestedStart, computeAvailableSlots, type AvailabilityParams, type StartRejection } from './slotEngine';
import { assertConfirmed, assertStatusUpdateAllowed, decideCutoff, isExclusionViolation, isSameBookingRequest } from './policy';
import type {
  AvailabilityQueryInput, CancelAppointmentInput, CreateAppointmentInput,
  ListAppointmentsQueryInput, RescheduleAppointmentInput, UpdateAppointmentStatusInput,
} from './validation';

type Tx = Prisma.TransactionClient;

interface ClinicPolicy { timezone: string; intervalMinutes: number; cutoffHours: number }

const REJECTION_ERRORS: Record<StartRejection, () => AppError> = {
  PAST: () => AppError.unprocessable('The requested start time is in the past.', 'SLOT_IN_PAST'),
  NOT_A_CANDIDATE: () => AppError.unprocessable('The requested start time is not an offered slot for this doctor.', 'INVALID_SLOT'),
  BLOCKED_BY_SCHEDULE: () => AppError.unprocessable('The doctor is unavailable at the requested time.', 'DOCTOR_UNAVAILABLE'),
  BOOKED: () => AppError.conflict('The requested time slot is no longer available.', 'SLOT_UNAVAILABLE'),
};

const appointmentInclude = {
  doctor: { select: { doctorId: true, fullName: true, specialization: true } },
  patient: { select: { patientId: true, fullName: true } },
} satisfies Prisma.AppointmentInclude;

export class AppointmentService {
  // --------------------------------------------------------------------------
  // helpers
  // --------------------------------------------------------------------------
  /** Serialises all writes for one doctor's calendar for the duration of the transaction (NFR-017). */
  private async lockDoctorCalendar(tx: Tx, doctorId: string): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${doctorId}))`;
  }

  private async loadClinicPolicy(tx: Tx | typeof prisma): Promise<ClinicPolicy> {
    const s = await tx.clinicSetting.findFirst();
    return {
      timezone: s?.timezone ?? 'Asia/Bangkok',
      intervalMinutes: s?.fixedStartIntervalMinutes ?? 15,
      cutoffHours: s?.cancellationCutoffHours ?? 24,
    };
  }

  /** Everything the slot engine needs for one doctor on one clinic-local date. */
  private async loadAvailability(
    tx: Tx | typeof prisma, doctorId: string, date: string, policy: ClinicPolicy,
    durationMinutes: number, now: Date, ignoreAppointmentId?: string
  ): Promise<AvailabilityParams> {
    const dayStart = zonedLocalToUtc(date, 0, policy.timezone);
    const dayEnd = zonedLocalToUtc(addDaysToDateString(date, 1), 0, policy.timezone);
    const [shifts, exceptions, booked] = await Promise.all([
      tx.doctorSchedule.findMany({ where: { doctorId, isActive: true } }),
      tx.scheduleException.findMany({ where: { doctorId, exceptionDate: parseClinicCalendarDate(date) ?? undefined } }),
      tx.appointment.findMany({
        where: {
          doctorId, status: 'CONFIRMED',
          startDatetime: { lt: dayEnd }, endDatetime: { gt: dayStart },
          ...(ignoreAppointmentId ? { appointmentId: { not: ignoreAppointmentId } } : {}),
        },
        select: { startDatetime: true, endDatetime: true },
      }),
    ]);
    return {
      date, timezone: policy.timezone, durationMinutes, intervalMinutes: policy.intervalMinutes, now,
      shifts, exceptions,
      booked: booked.map((b) => ({ start: b.startDatetime.getTime(), end: b.endDatetime.getTime() })),
    };
  }

  private async loadBookableDoctorAndService(tx: Tx | typeof prisma, doctorId: string, serviceId: string) {
    const doctor = await tx.doctor.findUnique({ where: { doctorId }, include: { user: true } });
    if (!doctor || doctor.profileStatus !== 'ACTIVE' || doctor.user.accountStatus !== 'ACTIVE') {
      throw AppError.unprocessable('The selected doctor is not available for booking.', 'DOCTOR_NOT_BOOKABLE');
    }
    const service = await tx.medicalService.findUnique({ where: { serviceId } });
    if (!service || service.serviceStatus !== 'ACTIVE') {
      throw AppError.unprocessable('The selected service is not available for booking.', 'SERVICE_NOT_BOOKABLE');
    }
    const link = await tx.doctorService.findUnique({ where: { doctorId_serviceId: { doctorId, serviceId } } });
    if (!link) throw AppError.unprocessable('This doctor does not provide the selected service.', 'DOCTOR_SERVICE_MISMATCH');
    return { doctor, service };
  }

  /** Re-checks the full rule set at the instant of writing (SDS 1.5: the backend is the authority). */
  private async assertBookable(
    tx: Tx, doctorId: string, durationMinutes: number, start: Date, policy: ClinicPolicy, now: Date, ignoreAppointmentId?: string
  ): Promise<void> {
    const date = toZonedDateString(start, policy.timezone);
    const params = await this.loadAvailability(tx, doctorId, date, policy, durationMinutes, now, ignoreAppointmentId);
    const verdict = classifyRequestedStart(params, start);
    if (!verdict.ok) throw REJECTION_ERRORS[verdict.reason]();
  }

  private async recordHistory(tx: Tx, data: Prisma.AppointmentHistoryUncheckedCreateInput): Promise<void> {
    await tx.appointmentHistory.create({ data });
  }

  /** Resolves who the actor may see; anything not visible is reported as 404 (anti-enumeration, BR-028). */
  private async loadVisible(tx: Tx | typeof prisma, appointmentId: string, actor: AuthUserPayload) {
    if (!isValidUuid(appointmentId)) throw AppError.notFound('Appointment not found.', 'APPOINTMENT_NOT_FOUND');
    const appt = await tx.appointment.findUnique({
      where: { appointmentId },
      include: { ...appointmentInclude, doctor: { select: { doctorId: true, userId: true, fullName: true, specialization: true } }, patient: { select: { patientId: true, userId: true, fullName: true } } },
    });
    const visible = appt && (actor.role === 'ADMIN' || (actor.role === 'PATIENT' && appt.patient.userId === actor.userId) || (actor.role === 'DOCTOR' && appt.doctor.userId === actor.userId));
    if (!appt || !visible) throw AppError.notFound('Appointment not found.', 'APPOINTMENT_NOT_FOUND');
    return appt;
  }

  private present(a: Appointment & { doctor?: unknown; patient?: unknown }) {
    const { doctor, patient, ...rest } = a as Appointment & { doctor?: { userId?: string }; patient?: { userId?: string } };
    const strip = (o?: { userId?: string }) => (o ? Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'userId')) : undefined);
    return { ...rest, doctor: strip(doctor), patient: strip(patient) };
  }

  private async resolvePatientId(tx: Tx | typeof prisma, actor: AuthUserPayload, requested?: string): Promise<string> {
    if (actor.role === 'PATIENT') {
      const p = await tx.patient.findUnique({ where: { userId: actor.userId } });
      if (!p) throw AppError.notFound('Patient profile not found.', 'PATIENT_NOT_FOUND');
      if (requested && requested !== p.patientId) throw AppError.forbidden('Patients can only book for themselves.', 'FORBIDDEN');
      return p.patientId;
    }
    if (actor.role === 'ADMIN') {
      if (!requested) throw AppError.badRequest('patientId is required when an administrator books an appointment.', 'VALIDATION_ERROR');
      const p = await tx.patient.findUnique({ where: { patientId: requested }, include: { user: true } });
      if (!p || p.user.accountStatus !== 'ACTIVE') throw AppError.unprocessable('The patient is not active.', 'PATIENT_NOT_BOOKABLE');
      return p.patientId;
    }
    throw AppError.forbidden('Doctors cannot create appointments.', 'FORBIDDEN');
  }

  // --------------------------------------------------------------------------
  // F-009 availability
  // --------------------------------------------------------------------------
  async getAvailability(doctorId: string, query: AvailabilityQueryInput, now = new Date()) {
    if (!isValidUuid(doctorId)) throw AppError.notFound('Doctor profile not found.', 'DOCTOR_NOT_FOUND');
    const { doctor, service } = await this.loadBookableDoctorAndService(prisma, doctorId, query.serviceId);
    const policy = await this.loadClinicPolicy(prisma);
    const params = await this.loadAvailability(prisma, doctor.doctorId, query.date, policy, service.durationMinutes, now);
    const slots = computeAvailableSlots(params);
    return {
      doctorId, serviceId: service.serviceId, date: query.date, timezone: policy.timezone,
      durationMinutes: service.durationMinutes, intervalMinutes: policy.intervalMinutes,
      slots: slots.map((s) => ({ start: s.start.toISOString(), end: s.end.toISOString(), localTime: s.localTime })),
    };
  }

  // --------------------------------------------------------------------------
  // F-010 create (idempotent)
  // --------------------------------------------------------------------------
  async create(actor: AuthUserPayload, input: CreateAppointmentInput, idempotencyKey: string, now = new Date()) {
    const policy = await this.loadClinicPolicy(prisma);
    const patientId = await this.resolvePatientId(prisma, actor, input.patientId);

    const existing = await prisma.appointment.findUnique({
      where: { createdBy_idempotencyKey: { createdBy: actor.userId, idempotencyKey } }, include: appointmentInclude,
    });
    if (existing) return { replayed: true, appointment: this.replayOrReject(existing, { ...input, patientId }) };

    const { doctor, service } = await this.loadBookableDoctorAndService(prisma, input.doctorId, input.serviceId);

    try {
      const created = await prisma.$transaction(async (tx) => {
        await this.lockDoctorCalendar(tx, doctor.doctorId);
        await this.assertBookable(tx, doctor.doctorId, service.durationMinutes, input.startDatetime, policy, now);
        const appt = await tx.appointment.create({
          data: {
            patientId, doctorId: doctor.doctorId, serviceId: service.serviceId,
            startDatetime: input.startDatetime,
            endDatetime: new Date(input.startDatetime.getTime() + service.durationMinutes * 60_000),
            serviceNameSnapshot: service.serviceName, durationMinutesSnapshot: service.durationMinutes,
            status: 'CONFIRMED', idempotencyKey, createdBy: actor.userId,
          },
          include: appointmentInclude,
        });
        await this.recordHistory(tx, {
          appointmentId: appt.appointmentId, action: 'CREATED', actorUserId: actor.userId, actorRole: actor.role,
          toStatus: 'CONFIRMED', newStart: appt.startDatetime,
        });
        return appt;
      });
      return { replayed: false, appointment: created };
    } catch (error) {
      if (isExclusionViolation(error)) throw AppError.conflict('The requested time slot is no longer available.', 'SLOT_UNAVAILABLE');
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        // concurrent duplicate of the same Idempotency-Key: treat as a replay
        const raced = await prisma.appointment.findUnique({
          where: { createdBy_idempotencyKey: { createdBy: actor.userId, idempotencyKey } }, include: appointmentInclude,
        });
        if (raced) return { replayed: true, appointment: this.replayOrReject(raced, { ...input, patientId }) };
      }
      throw error;
    }
  }

  private replayOrReject(existing: Appointment, input: CreateAppointmentInput & { patientId: string }): Appointment {
    if (!isSameBookingRequest(existing, input)) {
      throw AppError.unprocessable('This Idempotency-Key was already used for a different booking.', 'IDEMPOTENCY_KEY_REUSED');
    }
    return existing;
  }

  // --------------------------------------------------------------------------
  // F-011 reschedule, F-012 cancel, F-014/F-015 status
  // --------------------------------------------------------------------------
  async reschedule(actor: AuthUserPayload, appointmentId: string, input: RescheduleAppointmentInput, now = new Date()) {
    if (actor.role === 'DOCTOR') throw AppError.forbidden('Doctors cannot reschedule appointments.', 'FORBIDDEN');
    const policy = await this.loadClinicPolicy(prisma);
    try {
      return await prisma.$transaction(async (tx) => {
        const current = await this.loadVisible(tx, appointmentId, actor);
        await this.lockDoctorCalendar(tx, current.doctorId);
        const fresh = await tx.appointment.findUniqueOrThrow({ where: { appointmentId } });
        assertConfirmed(fresh.status);
        const cutoff = decideCutoff({ role: actor.role, now, start: fresh.startDatetime, cutoffHours: policy.cutoffHours, overrideReason: input.overrideReason });
        await this.assertBookable(tx, fresh.doctorId, fresh.durationMinutesSnapshot, input.startDatetime, policy, now, fresh.appointmentId);
        const updated = await tx.appointment.update({
          where: { appointmentId },
          data: { startDatetime: input.startDatetime, endDatetime: new Date(input.startDatetime.getTime() + fresh.durationMinutesSnapshot * 60_000) },
          include: appointmentInclude,
        });
        await this.recordHistory(tx, {
          appointmentId, action: cutoff.overrideUsed ? 'ADMIN_OVERRIDE' : 'RESCHEDULED', actorUserId: actor.userId, actorRole: actor.role,
          fromStatus: 'CONFIRMED', toStatus: 'CONFIRMED', oldStart: fresh.startDatetime, newStart: input.startDatetime, reason: cutoff.overrideReason,
        });
        return updated;
      });
    } catch (error) {
      if (isExclusionViolation(error)) throw AppError.conflict('The requested time slot is no longer available.', 'SLOT_UNAVAILABLE');
      throw error;
    }
  }

  async cancel(actor: AuthUserPayload, appointmentId: string, input: CancelAppointmentInput, now = new Date()) {
    if (actor.role === 'DOCTOR') throw AppError.forbidden('Doctors cannot cancel appointments.', 'FORBIDDEN');
    const policy = await this.loadClinicPolicy(prisma);
    return prisma.$transaction(async (tx) => {
      const current = await this.loadVisible(tx, appointmentId, actor);
      await this.lockDoctorCalendar(tx, current.doctorId);
      const fresh = await tx.appointment.findUniqueOrThrow({ where: { appointmentId } });
      assertConfirmed(fresh.status);
      const cutoff = decideCutoff({ role: actor.role, now, start: fresh.startDatetime, cutoffHours: policy.cutoffHours, overrideReason: input.overrideReason });
      const updated = await tx.appointment.update({ where: { appointmentId }, data: { status: 'CANCELLED' }, include: appointmentInclude });
      await this.recordHistory(tx, {
        appointmentId, action: cutoff.overrideUsed ? 'ADMIN_OVERRIDE' : 'CANCELLED', actorUserId: actor.userId, actorRole: actor.role,
        fromStatus: 'CONFIRMED', toStatus: 'CANCELLED', oldStart: fresh.startDatetime, reason: cutoff.overrideReason,
      });
      return updated;
    });
  }

  /** F-014 (doctor, own appointments) and F-015 (admin, any): mark COMPLETED or NO_SHOW once the appointment has started. */
  async updateStatus(actor: AuthUserPayload, appointmentId: string, input: UpdateAppointmentStatusInput, now = new Date()) {
    if (actor.role === 'PATIENT') throw AppError.forbidden('Patients cannot update appointment status.', 'FORBIDDEN');
    return prisma.$transaction(async (tx) => {
      const current = await this.loadVisible(tx, appointmentId, actor);
      await this.lockDoctorCalendar(tx, current.doctorId);
      const fresh = await tx.appointment.findUniqueOrThrow({ where: { appointmentId } });
      assertStatusUpdateAllowed(fresh.status, input.status);
      if (fresh.startDatetime.getTime() > now.getTime()) {
        throw AppError.unprocessable('An appointment that has not started cannot be marked COMPLETED or NO_SHOW.', 'APPOINTMENT_NOT_STARTED');
      }
      const updated = await tx.appointment.update({ where: { appointmentId }, data: { status: input.status }, include: appointmentInclude });
      await this.recordHistory(tx, {
        appointmentId, action: 'STATUS_UPDATED', actorUserId: actor.userId, actorRole: actor.role, fromStatus: 'CONFIRMED', toStatus: input.status,
      });
      return updated;
    });
  }

  // --------------------------------------------------------------------------
  // F-013 read
  // --------------------------------------------------------------------------
  async getById(actor: AuthUserPayload, appointmentId: string) {
    return this.present(await this.loadVisible(prisma, appointmentId, actor));
  }

  async getHistory(actor: AuthUserPayload, appointmentId: string) {
    await this.loadVisible(prisma, appointmentId, actor);
    return prisma.appointmentHistory.findMany({
      where: { appointmentId }, orderBy: { createdAt: 'asc' },
      select: { historyId: true, action: true, actorRole: true, fromStatus: true, toStatus: true, oldStart: true, newStart: true, reason: true, createdAt: true },
    });
  }

  async list(actor: AuthUserPayload, q: ListAppointmentsQueryInput, now = new Date()) {
    const policy = await this.loadClinicPolicy(prisma);
    const where: Prisma.AppointmentWhereInput = {};
    if (actor.role === 'PATIENT') where.patient = { userId: actor.userId };
    else if (actor.role === 'DOCTOR') where.doctor = { userId: actor.userId };
    else {
      if (q.doctorId) where.doctorId = q.doctorId;
      if (q.patientId) where.patientId = q.patientId;
    }
    if (q.status) where.status = q.status;
    const range: Prisma.DateTimeFilter = {};
    if (q.from) range.gte = zonedLocalToUtc(q.from, 0, policy.timezone);
    if (q.to) range.lt = zonedLocalToUtc(addDaysToDateString(q.to, 1), 0, policy.timezone);
    if (q.scope === 'upcoming') range.gte = range.gte && range.gte > now ? range.gte : now;
    if (q.scope === 'past') range.lt = range.lt && range.lt < now ? range.lt : now;
    if (Object.keys(range).length) where.startDatetime = range;

    const [total, rows] = await Promise.all([
      prisma.appointment.count({ where }),
      prisma.appointment.findMany({
        where, include: appointmentInclude, skip: (q.page - 1) * q.limit, take: q.limit,
        orderBy: { startDatetime: q.scope === 'past' ? 'desc' : 'asc' },
      }),
    ]);
    return { items: rows, page: q.page, limit: q.limit, total };
  }
}

export const appointmentService = new AppointmentService();
