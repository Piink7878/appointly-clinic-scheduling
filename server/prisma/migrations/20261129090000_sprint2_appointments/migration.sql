-- Sprint 2: appointments + immutable history + double-booking exclusion constraint (F-009..F-015, NFR-017)
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TYPE "AppointmentStatus" AS ENUM ('CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');
CREATE TYPE "AppointmentAction" AS ENUM ('CREATED', 'RESCHEDULED', 'CANCELLED', 'STATUS_UPDATED', 'ADMIN_OVERRIDE');

CREATE TABLE "appointments" (
    "appointment_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "start_datetime" TIMESTAMPTZ(6) NOT NULL,
    "end_datetime" TIMESTAMPTZ(6) NOT NULL,
    "service_name_snapshot" VARCHAR(150) NOT NULL,
    "duration_minutes_snapshot" INTEGER NOT NULL,
    "status" "AppointmentStatus" NOT NULL DEFAULT 'CONFIRMED',
    "idempotency_key" VARCHAR(128) NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "appointments_pkey" PRIMARY KEY ("appointment_id"),
    CONSTRAINT "chk_appointments_duration" CHECK ("duration_minutes_snapshot" > 0 AND "duration_minutes_snapshot" <= 480),
    CONSTRAINT "chk_appointments_range" CHECK ("end_datetime" > "start_datetime"),
    CONSTRAINT "no_overlapping_confirmed_appointments" EXCLUDE USING gist (
        "doctor_id" WITH =,
        tstzrange("start_datetime", "end_datetime", '[)') WITH &&
    ) WHERE ("status" = 'CONFIRMED')
);

CREATE TABLE "appointment_history" (
    "history_id" UUID NOT NULL,
    "appointment_id" UUID NOT NULL,
    "action_type" "AppointmentAction" NOT NULL,
    "changed_by" UUID NOT NULL,
    "actor_role" "Role" NOT NULL,
    "previous_status" "AppointmentStatus",
    "new_status" "AppointmentStatus",
    "previous_start_datetime" TIMESTAMPTZ(6),
    "new_start_datetime" TIMESTAMPTZ(6),
    "override_reason" VARCHAR(500),
    "changed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "appointment_history_pkey" PRIMARY KEY ("history_id")
);

CREATE UNIQUE INDEX "appointments_created_by_idempotency_key_key" ON "appointments"("created_by", "idempotency_key");
CREATE INDEX "appointments_doctor_id_start_datetime_idx" ON "appointments"("doctor_id", "start_datetime");
CREATE INDEX "appointments_patient_id_start_datetime_idx" ON "appointments"("patient_id", "start_datetime");
CREATE INDEX "appointments_status_start_datetime_idx" ON "appointments"("status", "start_datetime");
CREATE INDEX "appointment_history_appointment_id_changed_at_idx" ON "appointment_history"("appointment_id", "changed_at");

ALTER TABLE "appointments" ADD CONSTRAINT "appointments_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("patient_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctors"("doctor_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "medical_services"("service_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "appointment_history" ADD CONSTRAINT "appointment_history_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("appointment_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "appointment_history" ADD CONSTRAINT "appointment_history_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;
