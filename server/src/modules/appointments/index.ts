// Appointly Server — Appointments router, mounted at /api/v1/appointments
// Gates: authGuard (identity) -> roleGuard (role) -> service ownership (404 for foreign IDs) -> domain rules.
import { Router } from 'express';
import { authGuard, roleGuard } from '../../shared/middleware';
import { appointmentController as c } from './controller';

export const appointmentsRouter = Router();

appointmentsRouter.post('/', authGuard, roleGuard('PATIENT', 'ADMIN'), (req, res, next) => c.create(req, res, next));
appointmentsRouter.get('/', authGuard, roleGuard('PATIENT', 'DOCTOR', 'ADMIN'), (req, res, next) => c.list(req, res, next));
appointmentsRouter.get('/:appointmentId', authGuard, roleGuard('PATIENT', 'DOCTOR', 'ADMIN'), (req, res, next) => c.getById(req, res, next));
appointmentsRouter.get('/:appointmentId/history', authGuard, roleGuard('PATIENT', 'DOCTOR', 'ADMIN'), (req, res, next) => c.history(req, res, next));
appointmentsRouter.patch('/:appointmentId/reschedule', authGuard, roleGuard('PATIENT', 'ADMIN'), (req, res, next) => c.reschedule(req, res, next));
appointmentsRouter.patch('/:appointmentId/cancel', authGuard, roleGuard('PATIENT', 'ADMIN'), (req, res, next) => c.cancel(req, res, next));
appointmentsRouter.patch('/:appointmentId/status', authGuard, roleGuard('DOCTOR', 'ADMIN'), (req, res, next) => c.updateStatus(req, res, next));

export { appointmentService } from './service';
export * from './validation';
