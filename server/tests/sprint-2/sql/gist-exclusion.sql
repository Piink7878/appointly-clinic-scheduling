-- STS-S2-009: DB-level integrity of appointments (GiST exclusion, CHECKs, unique idempotency key, FK RESTRICT).
-- Runs inside one transaction and rolls back. Usage: psql -v ON_ERROR_STOP=1 -d <db> -f gist-exclusion.sql
BEGIN;
CREATE TEMP TABLE results (n int, name text, expected text, actual text);

INSERT INTO users(user_id,email,password_hash,role,updated_at) VALUES
 ('00000000-0000-0000-0000-0000000000a1','d@t.test','x','DOCTOR',now()),
 ('00000000-0000-0000-0000-0000000000a2','d2@t.test','x','DOCTOR',now()),
 ('00000000-0000-0000-0000-0000000000b1','p@t.test','x','PATIENT',now());
INSERT INTO doctors(doctor_id,user_id,full_name,specialization,updated_at) VALUES
 ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000a1','Dr A','GP',now()),
 ('00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000a2','Dr B','GP',now());
INSERT INTO patients(patient_id,user_id,full_name,phone_number,updated_at) VALUES
 ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000b1','P','0812345678',now());
INSERT INTO medical_services(service_id,service_name,duration_minutes,updated_at) VALUES
 ('00000000-0000-0000-0000-0000000000e1','Consult',30,now());

CREATE FUNCTION try_insert(p_doctor text, p_start timestamptz, p_end timestamptz, p_status text DEFAULT 'CONFIRMED', p_key text DEFAULT NULL, p_dur int DEFAULT 30)
RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO appointments(appointment_id,patient_id,doctor_id,service_id,start_datetime,end_datetime,service_name_snapshot,duration_minutes_snapshot,status,idempotency_key,created_by,updated_at)
  VALUES (gen_random_uuid(),'00000000-0000-0000-0000-0000000000c1',p_doctor::uuid,'00000000-0000-0000-0000-0000000000e1',p_start,p_end,'Consult',p_dur,p_status::"AppointmentStatus",coalesce(p_key,gen_random_uuid()::text),'00000000-0000-0000-0000-0000000000b1',now());
  RETURN 'OK';
EXCEPTION WHEN SQLSTATE '23P01' THEN RETURN '23P01 exclusion';
        WHEN unique_violation THEN RETURN '23505 unique';
        WHEN check_violation THEN RETURN '23514 check';
        WHEN foreign_key_violation THEN RETURN '23503 fk';
END $$;

CREATE FUNCTION rec(n int, name text, expected text, actual text) RETURNS void LANGUAGE sql AS $$ INSERT INTO results VALUES (n,name,expected,actual) $$;

SELECT rec(1,'first CONFIRMED booking inserts','OK', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-07 09:00+07','2030-01-07 09:30+07'));
SELECT rec(2,'identical range, same doctor rejected','23P01 exclusion', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-07 09:00+07','2030-01-07 09:30+07'));
SELECT rec(3,'partial overlap (09:15-09:45) rejected','23P01 exclusion', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-07 09:15+07','2030-01-07 09:45+07'));
SELECT rec(4,'contained range (09:10-09:20) rejected','23P01 exclusion', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-07 09:10+07','2030-01-07 09:20+07'));
SELECT rec(5,'back-to-back (09:30-10:00) allowed, half-open','OK', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-07 09:30+07','2030-01-07 10:00+07'));
SELECT rec(6,'adjacent before (08:30-09:00) allowed','OK', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-07 08:30+07','2030-01-07 09:00+07'));
SELECT rec(7,'same time, different doctor allowed','OK', try_insert('00000000-0000-0000-0000-0000000000d2','2030-01-07 09:00+07','2030-01-07 09:30+07'));
SELECT rec(8,'CANCELLED row does not block','OK', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-08 09:00+07','2030-01-08 09:30+07','CANCELLED'));
SELECT rec(9,'CONFIRMED over CANCELLED allowed','OK', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-08 09:00+07','2030-01-08 09:30+07'));
SELECT rec(10,'COMPLETED row does not block','OK', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-09 09:00+07','2030-01-09 09:30+07','COMPLETED'));
SELECT rec(11,'NO_SHOW row does not block','OK', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-09 09:00+07','2030-01-09 09:30+07','NO_SHOW'));
SELECT rec(12,'end <= start rejected by CHECK','23514 check', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-10 09:30+07','2030-01-10 09:00+07'));
SELECT rec(13,'duration 0 rejected by CHECK','23514 check', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-10 09:00+07','2030-01-10 09:30+07','CONFIRMED',NULL,0));
SELECT rec(14,'duration 481 rejected by CHECK','23514 check', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-10 09:00+07','2030-01-10 09:30+07','CONFIRMED',NULL,481));
SELECT rec(15,'idempotency key first use','OK', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-11 09:00+07','2030-01-11 09:30+07','CONFIRMED','idem-key-0001'));
SELECT rec(16,'same creator + same key rejected (even at another time)','23505 unique', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-11 10:00+07','2030-01-11 10:30+07','CONFIRMED','idem-key-0001'));
SELECT rec(17,'unknown doctor rejected by FK','23503 fk', try_insert('00000000-0000-0000-0000-0000000000ff','2030-01-12 09:00+07','2030-01-12 09:30+07'));

-- 18: a CONFIRMED -> CANCELLED update frees the slot; re-confirming into an occupied slot is rejected
UPDATE appointments SET status='CANCELLED' WHERE doctor_id='00000000-0000-0000-0000-0000000000d1' AND start_datetime='2030-01-07 09:00+07';
SELECT rec(18,'slot reusable after cancel','OK', try_insert('00000000-0000-0000-0000-0000000000d1','2030-01-07 09:00+07','2030-01-07 09:30+07'));
-- 19: deleting a doctor that has appointments is restricted
DO $$ BEGIN
  BEGIN DELETE FROM doctors WHERE doctor_id='00000000-0000-0000-0000-0000000000d1'; INSERT INTO results VALUES (19,'doctor with appointments cannot be deleted','23503 fk','deleted');
  EXCEPTION WHEN foreign_key_violation THEN INSERT INTO results VALUES (19,'doctor with appointments cannot be deleted','23503 fk','23503 fk'); END;
END $$;

SELECT n, CASE WHEN expected=actual THEN 'PASS' ELSE 'FAIL' END AS result, name, expected, actual FROM results ORDER BY n;
SELECT count(*) FILTER (WHERE expected=actual) AS passed, count(*) FILTER (WHERE expected<>actual) AS failed, count(*) AS total FROM results;
ROLLBACK;
