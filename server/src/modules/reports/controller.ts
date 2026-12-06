// Appointly Server — Reports controller (F-018/F-019)
import { type NextFunction, type Request, type Response } from 'express';
import { AppError } from '../../shared/middleware/errorHandler';
import { sendSuccess } from '../../shared/utils/response';
import { reportService } from './service';
import { summaryQuerySchema } from './validation';

export class ReportController {
  async adminDashboard(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try { sendSuccess(res, await reportService.dashboard(), 'Dashboard retrieved successfully.'); } catch (e) { next(e); }
  }

  async doctorDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw AppError.unauthorized();
      sendSuccess(res, await reportService.dashboard(req.user.userId), 'Dashboard retrieved successfully.');
    } catch (e) { next(e); }
  }

  async summary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const q = summaryQuerySchema.parse(req.query);
      sendSuccess(res, await reportService.summary(q.from, q.to), 'Report retrieved successfully.');
    } catch (e) { next(e); }
  }
}
export const reportController = new ReportController();
