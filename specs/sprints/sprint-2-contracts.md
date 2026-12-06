# Appointly — Sprint 2 Engineering Contracts

* **Product Name:** Appointly — Clinic Appointment & Scheduling Management System
* **Sprint Scope:** Sprint 2 — Availability & Appointment Management: `F-008` to `F-015` plus the Sprint 2 extensions of `F-001` and `F-002`
* **Document Version:** 0.2 (v0.1 written **before** implementation; v0.2 records post-implementation corrections)
* **Reference Documents:** SRS v1.0, Feature Inventory v1.0, System-Level SDS v1.0, Three-Sprint Plan v1.0, Sprint 1 Contracts v1.1

## Document & Contract Version History

| Version | Date | Author(s) | Summary of changes and justification |
| :--- | :--- | :--- | :--- |
| **v0.1** | 2026-12-05 | Appointly Team | Initial Sprint 2 contract set: data, API, UI, validation, permissions, numbered AC, STS and DoD for `F-001`/`F-002` extensions and `F-008`–`F-015`. Committed before any Sprint 2 code. |
| **v0.2** | 2026-12-05 | Appointly Team | Post-implementation revision (see §5). Corrects three things the first implementation pass showed: the delivered test files are fewer and differently named than planned; `AppointmentHistory` gained `actor_role` and `Appointment.idempotency_key` is `NOT NULL` (an auto key is generated when the header is absent); the availability response uses `bookable`. No acceptance criterion was weakened or removed. |

> Revisions after this point are appended as new rows and new commits; earlier rows are never rewritten.

---

## 0. Cross-cutting decisions for Sprint 2

| ID | Decision | Rationale |
| :--- | :--- | :--- |
| **S2-D1** | Interval convention is half-open `[start, end)`. Back-to-back appointments (10:00–10:30, 10:30–11:00) do not overlap. | Matches BR-008 and the GiST range `'[)'`. |
| **S2-D2** | Candidate start = `window.start + k × interval` for every active working window of the date (grid anchored per window, DEC-008/FR-050). Custom-hours exceptions replace the weekly windows of that date (BR-017). | Gives a deterministic, testable slot set. |
| **S2-D3** | The backend recomputes availability inside the booking transaction under a per-doctor PostgreSQL advisory lock; the exclusion constraint is the last line of defence (ASM-017, NFR-012). | Two defence layers: no false 409s in the common case, no double booking in any case. |
| **S2-D4** | `Idempotency-Key` uniqueness is **per creator** `(created_by, idempotency_key)`, not global. | A global unique key would let one user's key collide with, or reveal, another user's appointment (NFR-004). Revises SDS §3.2H (see CHG-003). |
| **S2-D5** | Out-of-scope or other-user appointment identifiers return `404 APPOINTMENT_NOT_FOUND`, never `403`. | Anti-enumeration (NFR-004). |
| **S2-D6** | All instants are exchanged as ISO 8601 with an explicit offset and stored as `TIMESTAMPTZ` (NFR-027). Clinic-local conversion uses the `ClinicSetting.timezone` IANA zone, not a hard-coded offset. | DEC-016. |
| **S2-D7** | **Password reset by e-mail** (FR-005, second half) needs the e-mail dispatcher of `F-016`/`F-017`. Sprint 2 delivers **password change** only; reset moves to Sprint 3 as **CHG-004** (approved by the team on 5 Dec 2026, approver Benyapha Rattanakhunodom; instructor confirmation not recorded — see Deliverable 2 Part D1). | Cannot be built without outbound e-mail. |

---

## 1. Feature-level contracts

### 1.1 F-001 (extension): self-registration and password change

* **Requirements:** FR-001, FR-005 (change part); NFR-001, NFR-006, NFR-025; DEC-017; BR-011.
* **Data:** no new table. `User` + `Patient` rows are created in one transaction; `role` is always `PATIENT`.
* **API:**
  * `POST /api/v1/auth/register` (public) `{ email, password, fullName, phoneNumber, dateOfBirth? }` → `201 { userId, patientId, email, role }`. `409 EMAIL_ALREADY_EXISTS`; `400 VALIDATION_ERROR`. Any `role` field in the body is ignored.
  * `PATCH /api/v1/auth/password` (authenticated) `{ currentPassword, newPassword }` → `200`; clears cookies; sets `refresh_token_hash = NULL`. `422 INVALID_CURRENT_PASSWORD`, `422 PASSWORD_UNCHANGED`, `400` for a weak new password, `401` unauthenticated.
* **Validation:** email trimmed, lower-cased, ≤ 255; password 8–128 chars with ≥ 1 letter and ≥ 1 digit; phone per Sprint 1 rule; DOB strictly in the past.
* **UI:** `/register` form with inline errors; `/account/password` form; after success the user is returned to `/login`.
* **Workflow:** register → login (Sprint 1) → change password → all sessions revoked → login with the new password.

### 1.2 F-002 (extension): patient account status

* **Requirements:** FR-008; NFR-015; BR-019.
* **API:** `PATCH /api/v1/admin/patients/:patientId/status` (ADMIN) `{ status: "ACTIVE" | "INACTIVE" }` → `200 { patientId, status, changed }`. `403` non-admin; `404 PATIENT_NOT_FOUND`; `400` invalid status. Deactivation revokes the refresh token and writes `AuditLog PATIENT_STATUS_UPDATED { previousStatus, newStatus }`. Existing confirmed appointments are **not** touched (BR-019).
* **UI:** Activate/Deactivate button with confirmation modal in `/admin/patients`.

### 1.3 F-008: Schedule Conflict Management

* **Requirements:** FR-024, FR-048; BR-018, BR-019, BR-021; NFR-014, NFR-015.
* **Rule:** a proposed change (weekly shifts, new exception, removal of custom hours) is evaluated **as it would be after the change** against the doctor's future `CONFIRMED` appointments. An appointment conflicts when its `[start, end)` is not fully inside one effective working window (weekly or custom hours, minus breaks/holidays/unavailable blocks). Past, cancelled, completed and no-show appointments are ignored.
* **API (existing endpoints gain behaviour):**
  * `PUT /api/v1/doctors/me/schedule`, `POST /api/v1/doctors/me/exceptions`, `DELETE …/exceptions/:id` (custom hours) → `409 SCHEDULE_CONFLICT` naming the affected appointment IDs; nothing is changed.
  * `PUT /api/v1/admin/doctors/:id/schedule`, `POST /api/v1/admin/doctors/:id/exceptions` accept `acknowledgeConflicts: true` **and** the existing mandatory `reason`; the change then proceeds and the `AuditLog` row records `conflictOverride: true, affectedAppointmentIds`. The appointments stay `CONFIRMED` for the clinic to resolve (BR-019).
* **Concurrency:** evaluated under the same per-doctor advisory lock as booking, in the same transaction as the change.
* **UI:** schedule editor shows the blocking banner with the affected appointments; admin sees an "Override with reason" checkbox.

### 1.4 F-009: Availability & Hybrid Time Slot Engine

* **Requirements:** FR-023, FR-026, FR-050; BR-001, BR-005, BR-006, BR-007, BR-013, BR-014, BR-017; NFR-009, NFR-010, NFR-021, NFR-025, NFR-027.
* **API:** `GET /api/v1/doctors/:doctorId/availability?serviceId=<uuid>&date=YYYY-MM-DD` (PATIENT, DOCTOR, ADMIN) → `200 { doctorId, serviceId, date, timezone, durationMinutes, intervalMinutes, bookable, slots: [{ startDatetime, endDatetime, localTime }] }`. `bookable=false` and `slots=[]` when the doctor or service is inactive or the doctor is not assigned. `404 DOCTOR_NOT_FOUND | SERVICE_NOT_FOUND`; `400` for a malformed or non-existent date (`2026-02-30`).
* **Algorithm:** see S2-D1/S2-D2. A slot is offered iff start > now, the whole duration fits in one working window, it touches no blocked interval and no confirmed appointment.
* **UI:** slot picker distinguishing available / selected / unavailable / past (NFR-021).

### 1.5 F-010: Patient Appointment Booking

* **Requirements:** FR-025, FR-027, FR-028, FR-029; BR-001–BR-004, BR-009, BR-010, BR-028, BR-029; NFR-014, NFR-019, NFR-020, NFR-021, NFR-025.
* **Data (`Appointment`):** `appointment_id` UUID PK; `patient_id`, `doctor_id`, `service_id` FK (`ON DELETE RESTRICT`); `service_name_snapshot VARCHAR(150)`; `duration_minutes_snapshot INT CHECK (1..480)`; `start_datetime`, `end_datetime TIMESTAMPTZ CHECK (end > start)`; `status ENUM(CONFIRMED, COMPLETED, CANCELLED, NO_SHOW) DEFAULT CONFIRMED`; `idempotency_key VARCHAR(128) NULL`; `created_by` FK; timestamps. `UNIQUE (created_by, idempotency_key)`.
* **API:** `POST /api/v1/appointments` (PATIENT) `{ serviceId, doctorId, startDatetime }`, optional header `Idempotency-Key` → `201 { appointmentId, status: "CONFIRMED", … }`.
  Errors: `400 VALIDATION_ERROR`; `403` doctor role, or `patientId` of another patient; `404 DOCTOR_NOT_FOUND|SERVICE_NOT_FOUND`; `422 PAST_APPOINTMENT | INACTIVE_DOCTOR | INACTIVE_SERVICE | DOCTOR_NOT_ASSIGNED | INVALID_SLOT`; `409 SLOT_UNAVAILABLE`.
* **Workflow:** service → assigned active doctor → date → slot → summary → submit. The backend re-checks everything in one transaction (S2-D3) and writes `AppointmentHistory CREATED`.
* **UI:** 4-step wizard with summary screen and an emergency disclaimer.

### 1.6 F-011: Double Booking Prevention

* **Requirements:** FR-029, FR-030; BR-008, BR-009; NFR-011, NFR-012, NFR-018; ASM-017.
* **Data:** migration adds `btree_gist` and constraint `no_overlapping_confirmed_appointments EXCLUDE USING gist (doctor_id WITH =, tstzrange(start_datetime, end_datetime, '[)') WITH &&) WHERE (status = 'CONFIRMED')`.
* **Behaviour:** SQLSTATE `23P01` → `409 SLOT_UNAVAILABLE`. Same `Idempotency-Key` + same creator + same request → `200` with the original appointment (no second row). Same key, different request → `422 IDEMPOTENCY_KEY_REUSED`. Header must be 8–128 printable characters.
* **UI:** conflict toast "That time slot has just been taken" and slot list refresh.

### 1.7 F-012: Administrator-Assisted Booking

* **Requirements:** FR-037, FR-049; BR-001–BR-009, BR-012–BR-014, BR-028; NFR-003, NFR-011, NFR-012; ASM-016, ASM-017.
* **API:** same `POST /api/v1/appointments` as ADMIN with `patientId` (required). `400` when missing; `404 PATIENT_NOT_FOUND` for an unknown or inactive patient; `created_by` = administrator; identical validation and concurrency path.
* **UI:** admin wizard with patient search (uses `GET /admin/patients`).

### 1.8 F-013: Appointment Viewing & Management

* **Requirements:** FR-031, FR-035, FR-046; BR-011; NFR-003, NFR-004, NFR-009, NFR-019, NFR-022.
* **API:** `GET /api/v1/appointments?status&doctorId&patientId&from&to&scope=upcoming|past&page&limit` and `GET /api/v1/appointments/:id` and `GET /api/v1/appointments/:id/history`. PATIENT → own; DOCTOR → assigned; ADMIN → all (filters honoured only for ADMIN). `limit` 1–100 (default 20). Patients never receive other patients' data; doctors receive patient name and phone only; the history `changedBy`/`overrideReason` are visible to ADMIN only.
* **UI:** My Appointments (patient), Assigned Schedule (doctor), All Appointments (admin) with responsive cards (NFR-022).

### 1.9 F-014: Rescheduling & Cancellation

* **Requirements:** FR-032, FR-033; BR-022–BR-027; NFR-003, NFR-013, NFR-015, NFR-020, NFR-025.
* **API:** `PATCH /api/v1/appointments/:id/reschedule` `{ startDatetime, overrideReason? }`; `PATCH /api/v1/appointments/:id/cancel` `{ overrideReason? }` (PATIENT own, ADMIN all).
  * Cutoff: allowed when `start − now ≥ cutoffHours` (equality allowed; `0` = until start).
  * PATIENT after cutoff → `422 CUTOFF_EXCEEDED` (a reason does not help).
  * ADMIN after cutoff without reason → `422 OVERRIDE_REASON_REQUIRED`; with reason → allowed + `AppointmentHistory ADMIN_OVERRIDE`.
  * Reschedule runs every booking rule (BR-024); on any failure the original row is unchanged (BR-025, NFR-013); status stays `CONFIRMED` (BR-031); duration uses the booking snapshot.
  * Non-`CONFIRMED` appointment → `422 INVALID_STATUS_TRANSITION`.
* **UI:** confirmation modal; admin modal requires a reason after the cutoff.

### 1.10 F-015: Appointment Status & History

* **Requirements:** FR-034, FR-036; BR-026–BR-028, BR-030–BR-033; NFR-003, NFR-006, NFR-014, NFR-015.
* **Data (`AppointmentHistory`):** `history_id`, `appointment_id` FK RESTRICT, `changed_by` FK, `action_type ENUM(CREATED, RESCHEDULED, CANCELLED, STATUS_UPDATED, ADMIN_OVERRIDE)`, `previous_status`, `new_status`, `previous_start_datetime`, `new_start_datetime`, `override_reason`, `changed_at`.
* **API:** `PATCH /api/v1/appointments/:id/status` `{ status: "COMPLETED" | "NO_SHOW" }` (assigned DOCTOR, ADMIN). `CONFIRMED` → only. `403` patient; `404` doctor not assigned; `422 INVALID_STATUS_TRANSITION` from a terminal status; `400` other values.
* **Behaviour:** every create/reschedule/cancel/status change writes exactly one history row (two for an override) in the same transaction. Historical `service_name_snapshot` / `duration_minutes_snapshot` are unaffected by later service edits (NFR-014).

---

## 2. Acceptance Criteria

| AC | Type | Feature | Statement (Given / When / Then) |
| :--- | :--- | :--- | :--- |
| AC-F001-05 | Positive | F-001 | Valid registration returns `201`, creates one `PATIENT` user + patient profile with an Argon2id hash, and the new patient can log in. |
| AC-F001-06 | Negative/Boundary | F-001 | Duplicate email → `409 EMAIL_ALREADY_EXISTS` (case-insensitive); password of 7 chars or without a digit → `400`; 8 chars with letter+digit accepted; a body `role: "ADMIN"` still yields `PATIENT`. |
| AC-F001-07 | Positive | F-001 | Password change with the right current password returns `200`, clears cookies, revokes the refresh token; the old password no longer logs in, the new one does. |
| AC-F001-08 | Negative | F-001 | Wrong current password → `422 INVALID_CURRENT_PASSWORD`; new = current → `422 PASSWORD_UNCHANGED`; unauthenticated → `401`. |
| AC-F002-04 | Positive | F-002 | Admin deactivates a patient: `200`, login returns `403 ACCOUNT_INACTIVE`, refresh token revoked, `AuditLog` row written; reactivation restores login. |
| AC-F002-05 | Negative | F-002 | Patient/doctor calling the endpoint → `403`; unknown or malformed id → `404`; `status: "SUSPENDED"` → `400`. |
| AC-F008-01 | Positive | F-008 | A schedule change that leaves every future confirmed appointment inside working time is applied immediately. |
| AC-F008-02 | Negative | F-008 | A doctor change that would strand a confirmed appointment (shorter shift, holiday, break over it) → `409 SCHEDULE_CONFLICT` with the IDs; stored schedule unchanged. |
| AC-F008-03 | Boundary | F-008 | A break that only *touches* an appointment's end, and cancelled/past appointments, do not conflict. |
| AC-F008-04 | Positive | F-008 | Admin with `acknowledgeConflicts=true` and a reason proceeds; `AuditLog.details` lists `affectedAppointmentIds`; appointments stay `CONFIRMED`. |
| AC-F009-01 | Positive | F-009 | For a 09:00–12:00 shift, 30-min service, 15-min interval the slots are 09:00 … 11:30 (11 slots); the response carries UTC instants and clinic-local `localTime`. |
| AC-F009-02 | Negative | F-009 | Breaks, full-day holidays, unavailable blocks, confirmed appointments and times ≤ now remove every slot they touch; adjacent slots remain. |
| AC-F009-03 | Boundary | F-009 | A 180-min service in a 180-min shift gives exactly one slot; 181 min gives none; interval 45 gives 09:00, 09:45, 10:30, 11:15; custom hours replace weekly hours for that date. |
| AC-F009-04 | Negative | F-009 | Inactive doctor, inactive service or unassigned pair → `bookable=false`, `slots=[]`; malformed/impossible date → `400`; unknown doctor → `404`. |
| AC-F010-01 | Positive | F-010 | Booking a listed slot returns `201`, status `CONFIRMED`, snapshot name/duration stored, `end = start + duration`, row retrievable afterwards. |
| AC-F010-02 | Negative | F-010 | Past time → `422 PAST_APPOINTMENT`; off-grid or outside-hours → `422 INVALID_SLOT`; inactive doctor/service, unassigned pair → `422`; invalid payload → `400`; no row is written. |
| AC-F010-03 | Boundary/Security | F-010 | The last slot ending exactly at shift end is accepted; one minute later is rejected; a patient sending another patient's `patientId` → `403`; a doctor → `403`; unauthenticated → `401`. |
| AC-F011-01 | Positive | F-011 | Ten parallel requests for one slot → exactly one `201`, nine `409 SLOT_UNAVAILABLE`, exactly one confirmed row. |
| AC-F011-02 | Negative | F-011 | At database level overlapping `CONFIRMED` rows of one doctor raise `23P01`; back-to-back, other-doctor, `CANCELLED`/`COMPLETED` overlaps and a re-booking after cancellation are allowed. |
| AC-F011-03 | Boundary | F-011 | Same `Idempotency-Key` and request twice → second call `200`, same `appointmentId`, one row; same key with another slot → `422 IDEMPOTENCY_KEY_REUSED`; another user may reuse the key text. |
| AC-F012-01 | Positive | F-012 | Admin books for an active patient: `201`, `patientId` = target, `createdBy` = admin, same rules and `409` on conflict. |
| AC-F012-02 | Negative | F-012 | Missing `patientId` → `400`; unknown or inactive patient → `404 PATIENT_NOT_FOUND`. |
| AC-F013-01 | Positive | F-013 | Patient lists only own, doctor only assigned, admin all with working filters, pagination and `upcoming/past` scope. |
| AC-F013-02 | Negative/Security | F-013 | Another user's appointment id (detail and history) → `404`; patient response never contains other patients; `limit=101` or `page=0` → `400`. |
| AC-F014-01 | Positive | F-014 | Patient reschedules ≥ 24 h ahead: new times saved, status `CONFIRMED`, `RESCHEDULED` history row, old slot becomes free. Cancel sets `CANCELLED` and frees the slot. |
| AC-F014-02 | Negative | F-014 | Patient within the cutoff → `422 CUTOFF_EXCEEDED`; reschedule to a taken or invalid slot → `409`/`422` and the original row is **unchanged**; reschedule of a non-confirmed appointment → `422`. |
| AC-F014-03 | Boundary | F-014 | Exactly 24 h before start is allowed, 1 minute less is not; admin after the cutoff needs a reason (`422 OVERRIDE_REASON_REQUIRED`), with a reason succeeds and logs `ADMIN_OVERRIDE`. |
| AC-F015-01 | Positive | F-015 | Assigned doctor marks `COMPLETED`/`NO_SHOW`; `STATUS_UPDATED` history row with actor and UTC time. |
| AC-F015-02 | Negative/Security | F-015 | Patient → `403`; unassigned doctor → `404`; second transition from a terminal status → `422 INVALID_STATUS_TRANSITION`; `CONFIRMED`/`CANCELLED` as target → `400`. |
| AC-F015-03 | Boundary | F-015 | History is ordered, one row per action, visible to the owner and assigned doctor, with `changedBy`/`overrideReason` only for admin; editing the service duration after booking leaves the appointment snapshot unchanged. |

---

## 3. Software Test Specification (STS)

| Test ID | Level | Linked AC / NFR | Input / precondition | Expected outcome | Planned file |
| :--- | :--- | :--- | :--- | :--- | :--- |
| STS-S2-001 | Unit | AC-F009-01, AC-F009-03 | Shift 09–12, durations 30/60/180/181, intervals 15/45, split and adjacent shifts | Slot lists as in AC | `tests/sprint-2/unit/slotEngine.test.ts` |
| STS-S2-002 | Unit | AC-F009-02 | Break, holiday, unavailable, custom hours, booked ranges, `now` | Touching slots removed, adjacent kept | same |
| STS-S2-003 | Unit | AC-F010-02, AC-F010-03 | Requested start in past / off-grid / outside / over a break / booked | `PAST`, `NOT_A_CANDIDATE`, `BLOCKED_BY_SCHEDULE`, `BOOKED`, or ok | same |
| STS-S2-004 | Unit | AC-F014-02, AC-F014-03 | Roles × time before start × reason | Allow / `CUTOFF_EXCEEDED` / `OVERRIDE_REASON_REQUIRED` / override | `tests/sprint-2/unit/policy.test.ts` |
| STS-S2-005 | Unit | AC-F015-02 | All status pairs | Only `CONFIRMED → COMPLETED/NO_SHOW` allowed | same |
| STS-S2-006 | Unit | AC-F011-02, AC-F011-03 | Replay comparison; error shapes of `23P01` | Replay detected; exclusion recognised | same |
| STS-S2-007 | Unit | NFR-027 | Bangkok and DST zones, midnight crossing | Correct UTC instants / local dates | `tests/sprint-2/unit/timezone-validation.test.ts` |
| STS-S2-008 | Unit | NFR-025, AC-F001-06, AC-F010-02 | Malformed payloads for every Sprint 2 schema | Rejected; valid accepted | same |
| STS-S2-009 | DB (psql, PostgreSQL 16) | AC-F011-02, NFR-012 | 19 insert/update scenarios on `appointments` | Constraint outcomes as in AC | `tests/sprint-2/sql/gist-exclusion.sql` |
| STS-S2-010 | API+DB | AC-F009-04 | Availability for active/inactive/unassigned | `bookable` and slots | `tests/sprint-2/integration/availability.test.ts` |
| STS-S2-011 | API+DB | AC-F010-01..03 | Booking positive/negative/boundary and role matrix | Status codes and persisted rows | `…/booking.test.ts` |
| STS-S2-012 | API+DB | AC-F011-01, AC-F011-03, NFR-011, NFR-018 | 10 parallel POSTs; idempotent replays | One winner; replay returns same id | `…/concurrency.test.ts` |
| STS-S2-013 | API+DB | AC-F012-01, AC-F012-02 | Admin booking cases | As in AC | `…/admin-booking.test.ts` |
| STS-S2-014 | API+DB | AC-F013-01, AC-F013-02, NFR-003, NFR-004 | Three users, cross-access attempts | Scoped lists, `404` on foreign ids | `…/viewing.test.ts` |
| STS-S2-015 | API+DB | AC-F014-01..03, NFR-013 | Reschedule/cancel, cutoff edges, failed reschedule | Rollback verified in DB | `…/reschedule-cancel.test.ts` |
| STS-S2-016 | API+DB | AC-F015-01..03, NFR-014, NFR-015 | Status updates, history, service edit after booking | History rows, snapshot immutability | `…/status-history.test.ts` |
| STS-S2-017 | API+DB | AC-F008-01..04 | Schedule edits vs confirmed appointments | `409`, unchanged DB, admin override audit | `…/schedule-conflicts.test.ts` |
| STS-S2-018 | API+DB | AC-F001-05..08 | Register, duplicate, weak pw, change pw | As in AC | `…/account.test.ts` |
| STS-S2-019 | API+DB | AC-F002-04, AC-F002-05 | Admin toggles patient | Login blocked/restored, audit | `…/patient-status.test.ts` |
| STS-S2-020 | E2E (Playwright) | NFR-019, NFR-021 | Patient books through the UI and reloads | Appointment persisted and shown | `client/tests/sprint-2/e2e/booking.spec.ts` |
| STS-S2-021 | API gate (no DB) | AC-F010-03, AC-F012-02, AC-F015-02, AC-F002-05, AC-F018-02, AC-F019-02, NFR-002, NFR-025 | Anonymous / wrong-role / tampered-token calls and malformed bodies against Sprint 2–3 routes through the real Express app (database module stubbed) | `401`, `403`, `400` before any query | `tests/sprint-2/gates/route-guards.test.ts` |

---

## 4. Sprint 2 Definition of Done

1. Every feature above has its API, data and (where stated) UI implemented against real PostgreSQL persistence, with no mock stubs.
2. Migration `20261129090000_sprint2_appointments` applies on a clean PostgreSQL 16 database and creates the exclusion constraint.
3. `tsc`, ESLint and the production build pass with no errors.
4. Every AC maps to at least one **executed, passing** test; unexecuted tests are reported as "not run", never as "done".
5. Each feature has an Issue, a feature branch, a teammate-reviewed PR into the staging branch, a CI run, and a release PR into `main` with an immutable tag.
6. `README.md`, `.env.example`, OpenAPI contract and these specs match the code.
7. Known limitations and unexecuted checks are disclosed in the deliverable.

---

## 5. Revision log v0.2 (written after implementation; v0.1 text above is unchanged)

| # | Item in v0.1 | What was delivered | Why |
| :--- | :--- | :--- | :--- |
| R1 | STS-S2-010..019 planned in ten separate integration files | Consolidated into `tests/sprint-2/integration/{booking,concurrency,lifecycle,schedule-conflicts,account}.test.ts` sharing `fixtures.ts`: STS-S2-010/011/013/014 → `booking`, 012 → `concurrency`, 015/016 → `lifecycle`, 017 → `schedule-conflicts`, 018/019 → `account` | One fixture per file group avoids creating the same doctor/service set ten times; AC coverage is unchanged (see traceability matrix) |
| R2 | `idempotency_key VARCHAR(128) NULL` | `NOT NULL`; when the optional header is absent the server stores `auto-<uuid>` | The unique `(created_by, idempotency_key)` index then never has to reason about NULLs; behaviour for callers is the same |
| R3 | `AppointmentHistory` columns `changed_by, action_type, previous_status, new_status, previous_start_datetime, new_start_datetime, override_reason, changed_at` | Same names, plus `actor_role` (role of the actor at the time) | Roles can change later; the ledger must keep the role that authorised the action (NFR-006). Only `ADMIN` is shown `changedBy`, `changedByRole`, `overrideReason` |
| R4 | F-008 audit detail `conflictOverride, affectedAppointmentIds` | Implemented as written | — |
| R5 | `POST /auth/register` returns `{ userId, patientId, email, role }` | Implemented as written | — |
| R6 | Not specified: may a doctor mark an appointment COMPLETED before it starts? | **Allowed** (BR-032 has no time condition); a first draft added an `APPOINTMENT_NOT_STARTED` rule, which was removed again because the SRS does not require it | Contract/SRS are the baseline; the code must not invent rules |
| R7 | STS-S2-020 Playwright E2E | **Written and run by the team** (5 Dec 2026 22:36): `client/tests/sprint-2/e2e/booking.spec.ts` (book, reload, cancel) passed; whole Playwright suite 13/13. A first run (22:34) failed 12/13 because the cancel test expected the row to disappear from the upcoming list; test corrected. | Booking UI merged into `staging` by PR #48 (`6dd26d6`); evidence `docs/evidence/deliverable-2/team-run-e2e-13of13.txt` |
| R8 | DoD item 5 (Issue → branch → teammate-reviewed PR → CI → tag) | Could not be produced by the authoring sandbox (no GitHub access); the chain was left to the team and is now recorded in the deliverable (B4, E2, E4, E5, E7, E9) from the team's GitHub, Cloud Shell and browser evidence | An invented PR number would be fabricated evidence |
| R9 | STS-S2-021 did not exist in v0.1 | Added after implementation: 22 gate tests (401/403/400) that run without PostgreSQL | Gives an *executed* access-restriction proof in an environment where Prisma engines cannot be downloaded; ownership (`404`) still needs the database and stays in `booking.test.ts` (not run) |
| R10 | Contract text for F-009/F-010 | Unchanged. First real run on PostgreSQL 16 (5 Dec 2026) found that the availability query passed a string to a `@db.Date` column (HTTP 500); fixed in `b978502`. A test-order dependency in AC-F008-04 was fixed in `56df50f`. | The contract was right; the code and one test were wrong. Recorded as DEF-S2-01/02 in Deliverable 2 Part A |
| R11 | AC-F019-02 (Sprint 3 contract reference) and test coverage for AC-F013-01 / AC-F015-02 | Contract text unchanged. PR #46 review: the 366-day cap was implemented as 367 inclusive days; fixed (`reportRangeError`) with unit tests for 366/367 days. Added `list-and-access.test.ts` for AC-F013-01 and the unassigned-doctor 404 of AC-F015-02 (written, not yet run). | The contract was right; the code and the test coverage were incomplete. Recorded as DEF-S2-04 in Deliverable 2 Part A |
| R12 | S2-D7 / CHG-004 | Status change only: CHG-004 (password reset by e-mail moves to Sprint 3) approved by the team on 5 Dec 2026, approver Benyapha Rattanakhunodom. the approved baseline (v1.0, CHG-001) placed password change/recovery in Sprint 2, but reset by e-mail depends on the Sprint 3 e-mail dispatcher (F-016/F-017); Sprint 2 delivers password change (AC-F001-07/-08 passed in the team run, 39/39). | The reset is covered by Sprint 3 (S3-D5); instructor confirmation is not recorded |
