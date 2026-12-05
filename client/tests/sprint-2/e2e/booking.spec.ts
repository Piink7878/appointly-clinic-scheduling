// ==============================================================================
// Appointly — Sprint 2 End-to-End Journey: patient books through the UI (Playwright)
// ==============================================================================
// Reference: Sprint 2 Contracts STS-S2-020 (NFR-019, NFR-021): a patient books through the
// UI, reloads the page, and the appointment is still shown. Cancel is covered as well.
//
// Real browser -> real API -> real PostgreSQL. The journey creates its own doctor, service,
// schedule and patient (it does not depend on Sprint 1 data) and removes them in `afterAll`,
// which Playwright runs even when a test fails, so the suite can be re-run.
// STATUS: run by the team on Windows + PostgreSQL 16, 5 Dec 2026 22:36: 13/13 passed with the Sprint 1
// journeys (evidence: docs/evidence/deliverable-2/team-run-e2e-13of13.txt). See
// client/tests/sprint-1/e2e/README.md for the environment; DATABASE_URL must point at a database
// whose name ends in "_test".
// ==============================================================================

import { test, expect } from '@playwright/test';
import { ACCOUNTS, PASSWORD, openDb, signIn, type Db } from '../../sprint-1/e2e/support';

test.describe('Sprint 2 — patient booking journey (STS-S2-020)', () => {
  test.describe.configure({ mode: 'serial' });

  let db: Db;
  const tag = `s2e2e-${Date.now()}`;
  const ids = { doctorId: '', doctorUserId: '', patientId: '', patientUserId: '', serviceId: '' };
  const serviceName = `E2E Service ${tag}`;
  const patientEmail = `${tag}-patient@test.local`;
  let bookingDate = '';

  test.beforeAll(async () => {
    db = openDb();
    const settings = await db.clinicSetting.findFirst();
    const timezone: string = settings?.timezone ?? 'Asia/Bangkok';
    // A clinic-local date one week ahead: far enough from the cancellation cutoff.
    bookingDate = new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date(Date.now() + 7 * 24 * 3600_000));

    // Reuse the seeded patient's password hash so the new patient signs in with PASSWORD.
    const seeded = await db.user.findUnique({ where: { email: ACCOUNTS.patient } });
    const passwordHash: string = seeded.passwordHash;

    const doctorUser = await db.user.create({ data: { email: `${tag}-doctor@test.local`, passwordHash, role: 'DOCTOR', accountStatus: 'ACTIVE' } });
    const patientUser = await db.user.create({ data: { email: patientEmail, passwordHash, role: 'PATIENT', accountStatus: 'ACTIVE' } });
    const doctor = await db.doctor.create({ data: { userId: doctorUser.userId, fullName: `Dr E2E ${tag}`, specialization: 'General Practice' } });
    const service = await db.medicalService.create({ data: { serviceName, durationMinutes: 30 } });
    await db.doctorService.create({ data: { doctorId: doctor.doctorId, serviceId: service.serviceId } });
    await db.doctorSchedule.createMany({
      data: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ doctorId: doctor.doctorId, dayOfWeek, startTime: '09:00', endTime: '17:00' })),
    });
    const patient = await db.patient.create({ data: { userId: patientUser.userId, fullName: `Pat E2E ${tag}`, phoneNumber: '0812345678' } });
    Object.assign(ids, {
      doctorId: doctor.doctorId, doctorUserId: doctorUser.userId,
      patientId: patient.patientId, patientUserId: patientUser.userId, serviceId: service.serviceId,
    });
  });

  test.afterAll(async () => {
    const appts = await db.appointment.findMany({ where: { OR: [{ doctorId: ids.doctorId }, { patientId: ids.patientId }] }, select: { appointmentId: true } });
    const apptIds = appts.map((a: { appointmentId: string }) => a.appointmentId);
    await db.appointmentHistory.deleteMany({ where: { appointmentId: { in: apptIds } } });
    await db.appointment.deleteMany({ where: { appointmentId: { in: apptIds } } });
    await db.auditLog.deleteMany({ where: { entityId: { in: [ids.doctorId, ids.patientId, ...apptIds] } } });
    await db.doctorSchedule.deleteMany({ where: { doctorId: ids.doctorId } });
    await db.doctorService.deleteMany({ where: { doctorId: ids.doctorId } });
    await db.medicalService.deleteMany({ where: { serviceId: ids.serviceId } });
    await db.patient.deleteMany({ where: { patientId: ids.patientId } });
    await db.doctor.deleteMany({ where: { doctorId: ids.doctorId } });
    await db.user.deleteMany({ where: { userId: { in: [ids.doctorUserId, ids.patientUserId] } } });
    await db.$disconnect();
  });

  test('STS-S2-020: the patient books through the UI and the appointment survives a reload', async ({ page }) => {
    await signIn(page, patientEmail, PASSWORD);

    await page.goto('/patient/book');
    await page.getByLabel('Service').selectOption(ids.serviceId);
    await expect(page.getByLabel('Doctor')).toBeEnabled();
    await page.getByLabel('Doctor').selectOption(ids.doctorId);
    await page.getByLabel('Date', { exact: true }).fill(bookingDate);

    const times = page.getByRole('group', { name: 'Available times' }).getByRole('button');
    await expect(times.first()).toBeVisible();
    await times.first().click();
    await page.getByRole('button', { name: 'Confirm booking' }).click();

    // After booking the patient lands on My Appointments and sees the confirmation.
    await expect(page).toHaveURL(/\/patient\/appointments/);
    const row = page.getByTestId('appointment-row').filter({ hasText: serviceName });
    await expect(row).toBeVisible();
    await expect(row).toContainText('CONFIRMED');

    // Reload: the appointment is read back from the API/database, not from page state.
    await page.reload();
    await expect(page.getByTestId('appointment-row').filter({ hasText: serviceName })).toBeVisible();

    // And it really is in PostgreSQL.
    const stored = await db.appointment.findMany({ where: { patientId: ids.patientId, doctorId: ids.doctorId } });
    expect(stored).toHaveLength(1);
    expect(stored[0].status).toBe('CONFIRMED');
  });

  test('the patient cancels the appointment through the UI', async ({ page }) => {
    await signIn(page, patientEmail, PASSWORD);
    await page.goto('/patient/appointments');
    const row = page.getByTestId('appointment-row').filter({ hasText: serviceName });
    await expect(row).toBeVisible();

    await row.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel appointment' }).click();

    await expect(page.getByText('Your appointment was cancelled.')).toBeVisible();
    // GET /appointments?scope=upcoming filters by start time only, so the cancelled visit stays in
    // the list, marked CANCELLED and without Reschedule/Cancel actions.
    const cancelledRow = page.getByTestId('appointment-row').filter({ hasText: serviceName });
    await expect(cancelledRow).toContainText('CANCELLED');
    await expect(cancelledRow.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
    await expect(cancelledRow.getByRole('button', { name: 'Reschedule' })).toHaveCount(0);

    const stored = await db.appointment.findMany({ where: { patientId: ids.patientId } });
    expect(stored).toHaveLength(1);
    expect(stored[0].status).toBe('CANCELLED');
  });
});
