ALTER TABLE "clinic_settings" DROP CONSTRAINT "chk_clinic_settings_interval";
ALTER TABLE "clinic_settings" ADD CONSTRAINT "chk_clinic_settings_interval"
  CHECK (fixed_start_interval_minutes IN (5, 10, 15, 20, 30, 45, 60));
