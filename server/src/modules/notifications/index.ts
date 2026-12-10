import { Router } from 'express';
import { authGuard } from '../../shared/middleware';
import { notificationController } from './controller';

export const notificationsRouter = Router();

notificationsRouter.use(authGuard);
notificationsRouter.get('/', (req, res, next) => notificationController.list(req, res, next));
notificationsRouter.patch('/:notificationId/read', (req, res, next) => notificationController.markRead(req, res, next));

export { notificationService, enqueueAppointmentNotifications } from './service';
