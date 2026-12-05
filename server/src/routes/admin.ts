// ==============================================================================
// Appointly Server — Administrator Route Handler (RBAC Protected)
// ==============================================================================
// Reference: System-Level SDS Section 5.2, 6.2 & Sprint 1 Contracts (F-001, F-003, F-005)
// Enforces authGuard + roleGuard('ADMIN') across all /api/v1/admin/* routes.
// ==============================================================================

import { Router } from 'express';
import { authGuard, roleGuard } from '../shared/middleware';
import { reportController } from '../modules/reports/controller';
import { patientController } from '../modules/patients';
import { doctorController } from '../modules/doctors';
import { serviceController } from '../modules/services';
import { scheduleController } from '../modules/schedules';
import { settingsController } from '../modules/settings';

export const adminRouter = Router();

// All /api/v1/admin routes require authenticated ADMIN role
adminRouter.use(authGuard, roleGuard('ADMIN'));

/**
 * GET /api/v1/admin/patients
 * Reference: System-Level SDS Section 5.2 & Sprint 1 Contracts (F-002)
 * Searches and lists patient accounts with pagination metadata.
 */
adminRouter.get('/patients', authGuard, roleGuard('ADMIN'), (req, res, next) =>
  patientController.getPatients(req, res, next)
);

adminRouter.patch('/patients/:patientId/status', (req, res, next) => patientController.updateStatus(req, res, next));

/**
 * Doctor Management Routes (F-003, F-005)
 * Reference: System-Level SDS Section 3.2C, 3.2L, 5.2, 6 & Sprint 1 Contracts (F-003, F-005)
 */
adminRouter.get('/doctors', (req, res, next) => doctorController.getDoctors(req, res, next));
adminRouter.post('/doctors', (req, res, next) => doctorController.createDoctor(req, res, next));
adminRouter.put('/doctors/:doctorId', (req, res, next) => doctorController.updateDoctor(req, res, next));
adminRouter.patch('/doctors/:doctorId/status', (req, res, next) =>
  doctorController.updateDoctorStatus(req, res, next)
);
adminRouter.post('/doctors/:doctorId/services', (req, res, next) =>
  doctorController.assignService(req, res, next)
);
adminRouter.delete('/doctors/:doctorId/services/:serviceId', (req, res, next) =>
  doctorController.unassignService(req, res, next)
);

/**
 * Doctor Schedule Governance Routes (F-006, F-007)
 * Reference: System-Level SDS Section 3.2F, 3.2G, 5.2, 6 & Sprint 1 Contracts (F-006, F-007)
 */
adminRouter.get('/doctors/:doctorId/schedule', (req, res, next) =>
  scheduleController.getDoctorScheduleAdmin(req, res, next)
);
adminRouter.put('/doctors/:doctorId/schedule', (req, res, next) =>
  scheduleController.updateDoctorScheduleAdmin(req, res, next)
);
adminRouter.get('/doctors/:doctorId/exceptions', (req, res, next) =>
  scheduleController.getDoctorExceptionsAdmin(req, res, next)
);
adminRouter.post('/doctors/:doctorId/exceptions', (req, res, next) =>
  scheduleController.createDoctorExceptionAdmin(req, res, next)
);
adminRouter.delete('/doctors/:doctorId/exceptions/:exceptionId', (req, res, next) =>
  scheduleController.deleteDoctorExceptionAdmin(req, res, next)
);

/**
 * Medical Service Catalog Management Routes (F-004)
 * Reference: System-Level SDS Section 3.2D, 3.2L, 5.2, 6 & Sprint 1 Contracts (F-004)
 */
adminRouter.get('/services', (req, res, next) => serviceController.getServices(req, res, next));
adminRouter.get('/services/:serviceId', (req, res, next) => serviceController.getServiceById(req, res, next));
adminRouter.post('/services', (req, res, next) => serviceController.createService(req, res, next));
adminRouter.put('/services/:serviceId', (req, res, next) => serviceController.updateService(req, res, next));
adminRouter.patch('/services/:serviceId/status', (req, res, next) =>
  serviceController.updateServiceStatus(req, res, next)
);

/**
 * Clinic Settings Management Routes (F-007)
 * Reference: System-Level SDS Section 3.2K, 3.2L, 5.2, 6 & Sprint 1 Contracts (F-007)
 */
adminRouter.get('/settings', (req, res, next) => settingsController.getSettings(req, res, next));
adminRouter.patch('/settings', (req, res, next) => settingsController.updateSettings(req, res, next));

/** Sprint 3 (F-018/F-019): operational dashboard and period summary. */
adminRouter.get('/dashboard', (req, res, next) => reportController.adminDashboard(req, res, next));
adminRouter.get('/reports/summary', (req, res, next) => reportController.summary(req, res, next));

export default adminRouter;
