import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../../src/shared/database';
import { addDaysToDateString, toZonedDateString, zonedLocalToUtc } from '../../../src/shared/utils/timezone';
import { at, createFixture, destroyFixture, futureDate, key, login, request, app, type Fixture } from '../../sprint-2/integration/fixtures';

describe('Dashboard and appointment reports (F-018, F-019)', () => {
  let fixture: Fixture;
  let admin: string[];
  let doctor: string[];
  let otherDoctor: string[];
  let patient: string[];
  let today: string;
  let reportEnd: string;

  beforeAll(async () => {
    fixture = await createFixture();
    [admin, doctor, otherDoctor, patient] = await Promise.all([
      login('admin@appointly.local'),
      login(fixture.doctorEmail),
      login(fixture.otherDoctorEmail),
      login(fixture.patientA.email),
    ]);

    today = toZonedDateString(new Date(), fixture.timezone);
    const futureDay = await futureDate(2);
    reportEnd = await futureDate(3);

    const createAppointment = async (doctorId: string, patientId: string, startDatetime: Date, status: 'CONFIRMED' | 'COMPLETED') => {
      await prisma.appointment.create({
        data: {
          patientId,
          doctorId,
          serviceId: fixture.serviceId,
          startDatetime,
          endDatetime: new Date(startDatetime.getTime() + 30 * 60_000),
          serviceNameSnapshot: 'Consultation',
          durationMinutesSnapshot: 30,
          status,
          idempotencyKey: key(),
          createdBy: fixture.patientA.userId,
        },
      });
    };

    await createAppointment(
      fixture.doctorId,
      fixture.patientA.patientId,
      zonedLocalToUtc(today, 0, fixture.timezone),
      'COMPLETED'
    );
    await createAppointment(
      fixture.doctorId,
      fixture.patientA.patientId,
      new Date(await at(futureDay, '09:00')),
      'CONFIRMED'
    );
    await createAppointment(
      fixture.otherDoctorId,
      fixture.patientB.patientId,
      new Date(await at(reportEnd, '09:00')),
      'CONFIRMED'
    );
  });

  afterAll(async () => {
    if (fixture) await destroyFixture(fixture);
    await prisma.$disconnect();
  });

  it('AC-F018-01: admin dashboard includes clinic-wide counts and upcoming appointments', async () => {
    const response = await request(app).get('/api/v1/admin/dashboard').set('Cookie', admin);

    expect(response.status).toBe(200);
    expect(response.body.data.today).toBe(today);
    expect(response.body.data.todaySummary.byStatus.COMPLETED).toBe(1);
    expect(response.body.data.upcoming).toHaveLength(2);
    expect(response.body.data.upcoming.map((row: { doctor: { fullName: string } }) => row.doctor.fullName)).toContain(`Dr2 ${fixture.tag}`);
  });

  it('AC-F018-02: doctor dashboard scopes upcoming records to the authenticated doctor', async () => {
    const own = await request(app).get('/api/v1/doctors/me/dashboard').set('Cookie', doctor);
    const other = await request(app).get('/api/v1/doctors/me/dashboard').set('Cookie', otherDoctor);

    expect(own.status).toBe(200);
    expect(own.body.data.upcoming).toHaveLength(1);
    expect(own.body.data.upcoming[0].doctor.fullName).toBe(`Dr ${fixture.tag}`);
    expect(other.status).toBe(200);
    expect(other.body.data.upcoming).toHaveLength(1);
    expect(other.body.data.upcoming[0].doctor.fullName).toBe(`Dr2 ${fixture.tag}`);
  });

  it('AC-F019-01: admin report aggregates persisted records over clinic-local inclusive dates', async () => {
    const response = await request(app)
      .get('/api/v1/admin/reports/summary')
      .query({ from: today, to: reportEnd })
      .set('Cookie', admin);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      from: today,
      to: reportEnd,
      timezone: fixture.timezone,
      total: 3,
      byStatus: { CONFIRMED: 2, COMPLETED: 1, CANCELLED: 0, NO_SHOW: 0 },
    });
  });

  it('AC-F019-02: invalid ranges and unauthorized roles are rejected', async () => {
    const reversed = await request(app).get('/api/v1/admin/reports/summary').query({ from: reportEnd, to: today }).set('Cookie', admin);
    const impossible = await request(app).get('/api/v1/admin/reports/summary').query({ from: '2030-02-30', to: '2030-03-01' }).set('Cookie', admin);
    const tooLong = await request(app)
      .get('/api/v1/admin/reports/summary')
      .query({ from: '2030-01-01', to: addDaysToDateString('2030-01-01', 366) })
      .set('Cookie', admin);

    expect(reversed.status).toBe(400);
    expect(impossible.status).toBe(400);
    expect(tooLong.status).toBe(400);
    expect((await request(app).get('/api/v1/admin/dashboard')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/dashboard').set('Cookie', doctor)).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/reports/summary').query({ from: today, to: today }).set('Cookie', patient)).status).toBe(403);
    expect((await request(app).get('/api/v1/doctors/me/dashboard').set('Cookie', patient)).status).toBe(403);
  });
});
