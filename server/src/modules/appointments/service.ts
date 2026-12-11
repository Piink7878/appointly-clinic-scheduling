// ==============================================================================
// Appointly Server — Appointment Service (F-009..F-015)
// ==============================================================================
// Reference: SRS FR-023..FR-040, BR-001..BR-033, NFR-014, NFR-017, NFR-018; Sprint 2 Contracts S2-D1..S2-D7
// Concurrency: every write takes a per-doctor advisory lock, re-validates inside the transaction, and the
// database GiST exclusion constraint `no_overlapping_confirmed_appointments` is the final guard.
// ==============================================================================

import { randomUUID } from 'node:crypto';
import { Prisma, type Appointment, type AppointmentHistory } from '@prisma/client';
import { prisma } from '../../shared/database';
import { AppError } from '../../shared/middleware/errorHandler';
import { type AuthUserPayload } from '../../shared/types';
import { isValidUuid } from '../../shared/utils/uuid';
import { toZonedDateString, zonedLocalToUtc, addDaysToDateString } from '../../shared/utils/timezone';
import { classifyRequestedStart, computeAvailableSlots, type AvailabilityParams, type StartRejection } from './slotEngine';
import { assertConfirmed, assertStatusUpdateAllowed, decideCutoff, isExclusionViolation, isSameBookingRequest } from './policy';
import { enqueueAppointmentNotifications } from '../notifications/service';
import type {
  AvailabilityQueryInput, CancelAppointmentInput, CreateAppointmentInput,
  ListAppointmentsQueryInput, RescheduleAppointmentInput, UpdateAppointmentStatusInput,
} from './validation';

type Tx = Prisma.TransactionClient;

interface ClinicPolicy { timezone: string; intervalMinutes: number; cutoffHours: number }

const REJECTION_ERRORS: Record<StartRejection, () => AppError> = {
  PAST: () => AppError.unprocessable('The requested start time is in the past.', 'PAST_APPOINTMENT'),
  NOT_A_CANDIDATE: () => AppError.unprocessable('The requested start time is not an offered slot for this doctor.', 'INVALID_SLOT'),
  BLOCKED_BY_SCHEDULE: () => AppError.unprocessable('The doctor is unavailable at the requested time.', 'DOCTOR_UNAVAILABLE'),
  BOOKED: () => AppError.conflict('The requested time slot is no longer available.', 'SLOT_UNAVAILABLE'),
};

const appointmentInclude = {
  doctor: { select: { doctorId: true, fullName: true, specialization: true } },
  patient: { select: { patientId: true, fullName: true, phoneNumber: true } },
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
      tx.scheduleException.findMany({ where: { doctorId, exceptionDate: new Date(`${date}T00:00:00.000Z`) } }),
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

  /**
   * Resolves the doctor/service pair. Unknown ids are 404 (DOCTOR_NOT_FOUND / SERVICE_NOT_FOUND); a pair that exists but
   * cannot be booked carries a `problem` so booking can answer 422 and availability can answer bookable=false (AC-F009-04).
   */
  private async resolveBookingTarget(tx: Tx | typeof prisma, doctorId: string, serviceId: string) {
    const doctor = isValidUuid(doctorId) ? await tx.doctor.findUnique({ where: { doctorId }, include: { user: true } }) : null;
    if (!doctor) throw AppError.notFound('Doctor not found.', 'DOCTOR_NOT_FOUND');
    const service = isValidUuid(serviceId) ? await tx.medicalService.findUnique({ where: { serviceId } }) : null;
    if (!service) throw AppError.notFound('Service not found.', 'SERVICE_NOT_FOUND');
    let problem: 'INACTIVE_DOCTOR' | 'INACTIVE_SERVICE' | 'DOCTOR_NOT_ASSIGNED' | null = null;
    if (doctor.profileStatus !== 'ACTIVE' || doctor.user.accountStatus !== 'ACTIVE') problem = 'INACTIVE_DOCTOR';
    else if (service.serviceStatus !== 'ACTIVE') problem = 'INACTIVE_SERVICE';
    else if (!(await tx.doctorService.findUnique({ where: { doctorId_serviceId: { doctorId, serviceId } } }))) problem = 'DOCTOR_NOT_ASSIGNED';
    return { doctor, service, problem };
  }

  private async loadBookableDoctorAndService(tx: Tx | typeof prisma, doctorId: string, serviceId: string) {
    const target = await this.resolveBookingTarget(tx, doctorId, serviceId);
    if (target.problem) {
      const messages = {
        INACTIVE_DOCTOR: 'The selected doctor is not active.',
        INACTIVE_SERVICE: 'The selected service is not active.',
        DOCTOR_NOT_ASSIGNED: 'This doctor does not provide the selected service.',
      } as const;
      throw AppError.unprocessable(messages[target.problem], target.problem);
    }
    return target;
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

  private async recordHistory(tx: Tx, data: Prisma.AppointmentHistoryUncheckedCreateInput): Promise<AppointmentHistory> {
    return tx.appointmentHistory.create({ data });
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
    const { doctor, service, problem } = await this.resolveBookingTarget(prisma, doctorId, query.serviceId);
    const policy = await this.loadClinicPolicy(prisma);
    const base = {
      doctorId: doctor.doctorId, serviceId: service.serviceId, date: query.date, timezone: policy.timezone,
      durationMinutes: service.durationMinutes, intervalMinutes: policy.intervalMinutes,
    };
    if (problem) return { ...base, bookable: false, slots: [] };
    const params = await this.loadAvailability(prisma, doctor.doctorId, query.date, policy, service.durationMinutes, now);
    return {
      ...base, bookable: true,
      slots: computeAvailableSlots(params).map((s) => ({ startDatetime: s.start.toISOString(), endDatetime: s.end.toISOString(), localTime: s.localTime })),
    };
  }

  // --------------------------------------------------------------------------
  // F-010 create (idempotent)
  // --------------------------------------------------------------------------
  async create(actor: AuthUserPayload, input: CreateAppointmentInput, providedKey: string | undefined, now = new Date()) {
    // The header is optional (S2-F011): without it every request is a distinct booking attempt.
    const idempotencyKey = providedKey ?? `auto-${randomUUID()}`;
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
        const patient = await tx.patient.findUniqueOrThrow({ where: { patientId: appt.patientId }, select: { userId: true } });
        await enqueueAppointmentNotifications(tx, {
          userId: patient.userId,
          appointmentId: appt.appointmentId,
          kind: 'BOOKED',
          eventKey: `appointment:${appt.appointmentId}:created`,
          serviceName: appt.serviceNameSnapshot,
          doctorName: appt.doctor.fullName,
          timezone: policy.timezone,
          startDatetime: appt.startDatetime,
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
        const history = await this.recordHistory(tx, {
          appointmentId, action: cutoff.overrideUsed ? 'ADMIN_OVERRIDE' : 'RESCHEDULED', actorUserId: actor.userId, actorRole: actor.role,
          fromStatus: 'CONFIRMED', toStatus: 'CONFIRMED', oldStart: fresh.startDatetime, newStart: input.startDatetime, reason: cutoff.overrideReason,
        });
        await enqueueAppointmentNotifications(tx, {
          userId: current.patient.userId,
          appointmentId,
          kind: 'RESCHEDULED',
          eventKey: `appointment:${appointmentId}:history:${history.historyId}`,
          serviceName: updated.serviceNameSnapshot,
          doctorName: current.doctor.fullName,
          timezone: policy.timezone,
          startDatetime: updated.startDatetime,
          previousStartDatetime: fresh.startDatetime,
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
      const history = await this.recordHistory(tx, {
        appointmentId, action: cutoff.overrideUsed ? 'ADMIN_OVERRIDE' : 'CANCELLED', actorUserId: actor.userId, actorRole: actor.role,
        fromStatus: 'CONFIRMED', toStatus: 'CANCELLED', oldStart: fresh.startDatetime, reason: cutoff.overrideReason,
      });
      await enqueueAppointmentNotifications(tx, {
        userId: current.patient.userId,
        appointmentId,
        kind: 'CANCELLED',
        eventKey: `appointment:${appointmentId}:history:${history.historyId}`,
        serviceName: updated.serviceNameSnapshot,
        doctorName: current.doctor.fullName,
        timezone: policy.timezone,
        startDatetime: fresh.startDatetime,
      });
      return updated;
    });
  }

  /** F-015: the assigned doctor or an admin marks a CONFIRMED appointment COMPLETED or NO_SHOW (BR-030, BR-032). */
  async updateStatus(actor: AuthUserPayload, appointmentId: string, input: UpdateAppointmentStatusInput) {
    if (actor.role === 'PATIENT') throw AppError.forbidden('Patients cannot update appointment status.', 'FORBIDDEN');
    return prisma.$transaction(async (tx) => {
      const current = await this.loadVisible(tx, appointmentId, actor);
      await this.lockDoctorCalendar(tx, current.doctorId);
      const fresh = await tx.appointment.findUniqueOrThrow({ where: { appointmentId } });
      assertStatusUpdateAllowed(fresh.status, input.status);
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

  /** Owner and assigned doctor see the trail; `changedBy` and `overrideReason` are administrator-only (AC-F015-03). */
  async getHistory(actor: AuthUserPayload, appointmentId: string) {
    await this.loadVisible(prisma, appointmentId, actor);
    const rows = await prisma.appointmentHistory.findMany({ where: { appointmentId }, orderBy: { createdAt: 'asc' } });
    return rows.map((h) => ({
      historyId: h.historyId, actionType: h.action, previousStatus: h.fromStatus, newStatus: h.toStatus,
      previousStartDatetime: h.oldStart, newStartDatetime: h.newStart, changedAt: h.createdAt,
      ...(actor.role === 'ADMIN' ? { changedBy: h.actorUserId, changedByRole: h.actorRole, overrideReason: h.reason } : {}),
    }));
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
