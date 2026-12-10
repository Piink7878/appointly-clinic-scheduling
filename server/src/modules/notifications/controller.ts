import { type NextFunction, type Request, type Response } from 'express';
import { AppError } from '../../shared/middleware/errorHandler';
import { sendSuccess } from '../../shared/utils/response';
import { notificationService } from './service';
import { notificationIdSchema, notificationListQuerySchema } from './validation';

export class NotificationController {
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const query = notificationListQuerySchema.parse(req.query);
      sendSuccess(res, await notificationService.list(req.user.userId, query.page, query.limit), 'Notifications retrieved successfully.');
    } catch (error) {
      next(error);
    }
  }

  async markRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      const notificationId = notificationIdSchema.parse(req.params.notificationId);
      sendSuccess(res, await notificationService.markRead(req.user.userId, notificationId), 'Notification marked as read.');
    } catch (error) {
      next(error);
    }
  }
}

export const notificationController = new NotificationController();
