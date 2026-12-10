export type AppointmentStatus = 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface StatusCounts {
  CONFIRMED: number;
  COMPLETED: number;
  CANCELLED: number;
  NO_SHOW: number;
}

export interface AppointmentSummary {
  total: number;
  byStatus: StatusCounts;
  noShowRate: number | null;
  cancellationRate: number | null;
  byDoctor: Array<{ doctorId: string; doctorName: string; total: number }>;
  byService: Array<{ serviceName: string; total: number }>;
}

export interface DashboardAppointment {
  appointmentId: string;
  startDatetime: string;
  endDatetime: string;
  serviceNameSnapshot: string;
  doctor: { fullName: string };
  patient: { fullName: string };
}

export interface DashboardData {
  today: string;
  timezone: string;
  todaySummary: AppointmentSummary;
  upcoming: DashboardAppointment[];
}

export interface AppointmentReport extends AppointmentSummary {
  from: string;
  to: string;
  timezone: string;
}
