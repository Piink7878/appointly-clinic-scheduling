// Appointly Server — Appointment Controller (F-009..F-015)
import { type NextFunction, type Request, type Response } from 'express';
import { AppError } from '../../shared/middleware/errorHandler';
import { sendSuccess } from '../../shared/utils/response';
import { appointmentService } from './service';
import {
  availabilityQuerySchema, cancelAppointmentSchema, createAppointmentSchema, idempotencyKeySchema,
  listAppointmentsQuerySchema, rescheduleAppointmentSchema, updateAppointmentStatusSchema,
} from './validation';

function actorOf(req: Request) {
  if (!req.user) throw AppError.unauthorized();
  return req.user;
}

export class AppointmentController {
  async availability(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = availabilityQuerySchema.parse(req.query);
      sendSuccess(res, await appointmentService.getAvailability(req.params.doctorId, query), 'Availability retrieved successfully.', 200);
    } catch (e) { next(e); }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const keyHeader = req.header('Idempotency-Key');
      if (!keyHeader) throw AppError.badRequest('The Idempotency-Key header is required.', 'IDEMPOTENCY_KEY_REQUIRED');
      const key = idempotencyKeySchema.parse(keyHeader);
      const input = createAppointmentSchema.parse(req.body);
      const { replayed, appointment } = await appointmentService.create(actorOf(req), input, key);
      sendSuccess(res, appointment, replayed ? 'Appointment already created (idempotent replay).' : 'Appointment booked successfully.', replayed ? 200 : 201);
    } catch (e) { next(e); }
  }

  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      sendSuccess(res, await appointmentService.list(actorOf(req), listAppointmentsQuerySchema.parse(req.query)), 'Appointments retrieved successfully.', 200);
    } catch (e) { next(e); }
  }

  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      sendSuccess(res, await appointmentService.getById(actorOf(req), req.params.appointmentId), 'Appointment retrieved successfully.', 200);
    } catch (e) { next(e); }
  }

  async history(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      sendSuccess(res, await appointmentService.getHistory(actorOf(req), req.params.appointmentId), 'Appointment history retrieved successfully.', 200);
    } catch (e) { next(e); }
  }

  async reschedule(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = rescheduleAppointmentSchema.parse(req.body);
      sendSuccess(res, await appointmentService.reschedule(actorOf(req), req.params.appointmentId, input), 'Appointment rescheduled successfully.', 200);
    } catch (e) { next(e); }
  }

  async cancel(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = cancelAppointmentSchema.parse(req.body ?? {});
      sendSuccess(res, await appointmentService.cancel(actorOf(req), req.params.appointmentId, input), 'Appointment cancelled successfully.', 200);
    } catch (e) { next(e); }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = updateAppointmentStatusSchema.parse(req.body);
      sendSuccess(res, await appointmentService.updateStatus(actorOf(req), req.params.appointmentId, input), 'Appointment status updated successfully.', 200);
    } catch (e) { next(e); }
  }
}

export const appointmentController = new AppointmentController();
