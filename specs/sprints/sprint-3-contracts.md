# Appointly — Sprint 3 Engineering Contracts (F-016 – F-019)

* **Product Name:** Appointly — Clinic Appointment & Scheduling Management System
* **Sprint Scope:** Sprint 3 — Notifications & Clinic Insights: `F-016`, `F-017`, `F-018`, `F-019`
* **Document Version:** 0.5 (implementation verification and shared-environment limitation)
* **Reference Documents:** SRS v1.1, Feature Inventory v1.1, System-Level SDS v1.1, Sprint 2 Contracts v0.2

## Document & Contract Version History

| Version | Date | Author(s) | Summary |
| :--- | :--- | :--- | :--- |
| **v0.1** | 2026-12-05 | Appointly Team | Contracts, acceptance criteria, STS and DoD for F-016..F-019. Also carries the Sprint 3 half of **CHG-004** (password reset by e-mail, FR-005). |
| **v0.2** | 2026-12-10 | Appointly Team | F-018/F-019 dashboard and report UI completed; added API+DB coverage for dashboard scoping, report aggregation, invalid ranges, and role restrictions. |
| **v0.3** | 2026-12-10 | Appointly Team | Implemented notification outbox, authenticated patient inbox, SMTP worker/retry policy, and Cloud Run Job/Scheduler deployment updates; recorded external provisioning gates. |
| **v0.4** | 2026-12-11 | Appointly Team | Made reminder resources mandatory for releases, standardized mark-read responses, handled malformed email tasks, added inbox pagination, and clarified that password reset is not delivered. |
| **v0.5** | 2026-12-11 | Appointly Team | Superseded the temporary required-resource release gate: restored migration/service-only deployment because the shared course environment has no provisioned Reminder Job or Cloud Scheduler; recorded that live email/reminders are unavailable there. |

---

## 0. Cross-cutting decisions

| ID | Decision | Rationale |
| :--- | :--- | :--- |
| **S3-D1** | Appointment notifications are written by a **transactional outbox**: each event inserts one immediately-readable `IN_APP` row and one `EMAIL` row in the same appointment transaction. Email delivery occurs after commit; its failure cannot roll back an appointment. | NFR-016, FR-038 |
| **S3-D2** | *When* a reminder is due and *how long to wait before a retry* are **pure functions** (`notifications/reminderPolicy.ts`), unit-tested independently of the SMTP provider. | Keeps reminder timing and retry policy deterministic |
| **S3-D3** | Reports are computed from `Appointment` rows in the clinic time zone; aggregation is a pure function (`reports/aggregate.ts`) so the arithmetic is unit-tested separately from the query. | NFR-009, NFR-027 |
| **S3-D4** | Rates are defined exactly: **no-show rate = NO_SHOW ÷ (COMPLETED + NO_SHOW)**; **cancellation rate = CANCELLED ÷ all appointments**; both are `null` when the denominator is 0 and are rounded to 4 decimals. | Avoids a 0/0 and avoids counting future CONFIRMED appointments as "attended" |
| **S3-D5** | Password reset (second half of FR-005) is not implemented or claimed as delivered by F-016/F-017. The appointment worker rejects `PASSWORD_RESET` events because there is no reset-token workflow; future delivery requires completing the approved scope and any required instructor confirmation. | Prevents sending a password-reset message without a valid single-use token |

---

## 1. Feature-level contracts

### 1.1 F-016 Appointment Notifications
* **Requirements:** FR-038, FR-039; NFR-016, NFR-020, NFR-027; ASM-010.
* **Data (implemented):** `Notification(notification_id, user_id FK, appointment_id FK NULL, channel ENUM(IN_APP, EMAIL), kind ENUM(BOOKED, RESCHEDULED, CANCELLED, REMINDER, PASSWORD_RESET), status ENUM(PENDING, SENDING, SENT, FAILED, UNCERTAIN), deduplication_key UNIQUE, payload, attempts, next_attempt_at, claimed_at, sent_at, read_at, last_error, created_at)`. `PASSWORD_RESET` is a reserved enum value only; no reset flow or email is implemented.
* **API (implemented):** `GET /api/v1/notifications` (own, paged), `PATCH /api/v1/notifications/:id/read` (own only; foreign id → `404`, consistent safe response shape). The patient portal exposes these records at `/patient/notifications` and loads older entries in 50-item pages.
* **Workflow:** Booking, rescheduling, cancellation, and due reminders enqueue both channels inside the event transaction. The worker claims email rows atomically; in-app rows are readable immediately.
* **Status:** Notification outbox, API, patient UI, worker, and SMTP adapter are implemented and verified with unit/client/PostgreSQL integration tests. SMTP tests use a fake transport; live delivery is not verified because the shared course environment does not provide the Reminder Job, Scheduler, or configured SMTP secret.

### 1.2 F-017 Notification Delivery & Reminders
* **Requirements:** FR-040, FR-041; NFR-016, NFR-017, NFR-018, NFR-027.
* **Rule:** a reminder is due when the appointment is `CONFIRMED`, has no in-app reminder yet, has not started, and `start − now ≤ reminderLeadHours` (boundary inclusive). The worker rechecks eligibility under the doctor's calendar lock before enqueueing.
* **Retry:** explicit SMTP rejection waits 5 minutes after attempt 1 and 10 minutes after attempt 2; attempt 3 is terminal (`FAILED`). A network/ambiguous result becomes `UNCERTAIN` and is held for manual review without automatic retry. Stale claims also become `UNCERTAIN`.
* **Status:** reminder policy, worker, table, SMTP adapter, and retry handling are implemented and covered by unit/DB tests. The shared course environment has not provisioned `s96ba5182-reminder` or `s96ba5182-reminder-schedule`, and students cannot create these resources. The release pipeline therefore deploys only the migration job and main service; scheduled reminder execution and live email delivery are not deployed or verified in that environment. Provisioning is an external team/TA dependency.

### 1.3 F-018 Clinic Dashboard
* **Requirements:** FR-042, FR-043, FR-044, FR-046 (doctor view); NFR-019, NFR-022.
* **API (implemented):** `GET /api/v1/admin/dashboard` (ADMIN) and `GET /api/v1/doctors/me/dashboard` (DOCTOR) → `{ today, timezone, todaySummary{ total, byStatus, noShowRate, cancellationRate, byDoctor, byService }, upcoming[10] }`; the doctor variant is restricted to that doctor's appointments. Patient → `403`, anonymous → `401`.
* **UI (implemented):** Admin dashboard at `/admin/dashboard` shows today's totals/statuses, appointment rates, doctor/service breakdowns, and upcoming confirmed appointments. Doctor dashboard at `/doctor/appointments` shows the authenticated doctor's upcoming appointments and today's summary.
* **Status:** API, role scoping, UI, client tests, and API+DB integration tests **implemented and executed**; see `client/tests/sprint-3/insights.test.tsx` and `server/tests/sprint-3/integration/reports.test.ts`.

### 1.4 F-019 Appointment Reports
* **Requirements:** FR-045; NFR-009, NFR-019, NFR-022, NFR-027.
* **API (implemented):** `GET /api/v1/admin/reports/summary?from=YYYY-MM-DD&to=YYYY-MM-DD` (ADMIN). `from > to` → `400`; non-existent date → `400`; range > 366 days → `400`. Dates are clinic-local calendar days, both ends inclusive.
* **UI (implemented):** Admin date-range report at `/admin/reports` displays totals by status, doctor, and service, plus no-show/cancellation rates and clinic timezone. CSV export remains a *Could* item and is not included.
* **Status:** API, range validation, aggregation, UI, client tests, and API+DB integration tests **implemented and executed**; see `client/tests/sprint-3/insights.test.tsx` and `server/tests/sprint-3/integration/reports.test.ts`.

### 1.5 CHG-004 Password reset (FR-005, second half)
* `POST /auth/forgot-password`, `POST /auth/reset-password` with a single-use, expiring token are **not implemented**. FR-005 is only partially delivered (password change in Sprint 2); password reset by email is excluded from this release and is not claimed complete. Although CHG-004 is recorded as team-approved in the baseline, reset delivery still requires the reset-token workflow and any required instructor confirmation. The appointment dispatcher rejects `PASSWORD_RESET` events.

---

## 2. Acceptance Criteria

| AC | Type | Feature | Statement |
| :--- | :--- | :--- | :--- |
| AC-F016-01 | Positive | F-016 | Booking creates one in-app and one e-mail notification row in the same transaction; the appointment stays `CONFIRMED` even if the e-mail provider is down. |
| AC-F016-02 | Negative/Security | F-016 | A user listing notifications sees only their own; another user's id → `404`. |
| AC-F016-03 | Boundary | F-016 | A replayed booking (same `Idempotency-Key`) creates no second notification. |
| AC-F017-01 | Positive | F-017 | A `CONFIRMED` appointment exactly `reminderLeadHours` ahead is due; one minute further is not. |
| AC-F017-02 | Negative | F-017 | Cancelled/completed/no-show, already-reminded, or started appointments are never due. |
| AC-F017-03 | Boundary | F-017 | Retry delays are 5 then 10 minutes; the 3rd failure ends retrying; no retry after start or cancellation. |
| AC-F018-01 | Positive | F-018 | Admin dashboard returns today's counts by status and the next ≤ 10 confirmed appointments in start order. |
| AC-F018-02 | Negative/Security | F-018 | Patient → `403`; doctor dashboard contains only the doctor's own appointments. |
| AC-F018-03 | Boundary | F-018 | A day with no appointments returns zeros and `null` rates, not an error. |
| AC-F019-01 | Positive | F-019 | Summary over a range returns correct totals by status, by doctor and by service. |
| AC-F019-02 | Negative | F-019 | `from` after `to`, an impossible date, or a range of 367 days → `400`; patient/doctor → `403`. |
| AC-F019-03 | Boundary | F-019 | No-show rate = NO_SHOW/(COMPLETED+NO_SHOW); with only CONFIRMED/CANCELLED rows it is `null`; cancellation rate rounds to 4 decimals (1/3 → 0.3333). |

---

## 3. Software Test Specification (STS)

| Test ID | Level | Linked AC | Input | Expected | File | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| STS-S3-001 | Unit | AC-F017-01, -02 | 7 reminder-due cases (boundary, +1 min, started, 3 terminal statuses, already sent, 48 h lead) | as AC | `server/tests/sprint-3/unit/reminderPolicy.test.ts` | **executed – pass** |
| STS-S3-002 | Unit | AC-F017-03 | Backoff 1..9 attempts, invalid counts, started/cancelled | 5 min, 10 min, `null`; `RangeError` | same | **executed – pass** |
| STS-S3-003 | Unit | AC-F019-03, AC-F018-03 | empty, mixed, rounding, grouping and tie-breaking | as AC | `server/tests/sprint-3/unit/reportAggregate.test.ts` | **executed – pass** |
| STS-S3-004 | API+DB | AC-F018-01, -02 | Persisted appointments, admin and two doctors | clinic counts, doctor scoping, role rejection | `server/tests/sprint-3/integration/reports.test.ts` | **executed – pass (2 tests)** |
| STS-S3-005 | API+DB | AC-F019-01, -02 | Persisted records and valid/invalid ranges, admin and patient | totals, validation 400s, role rejection | same | **executed – pass (2 tests)** |
| STS-S3-006 | API+DB | AC-F016-01..03 | Booking/replay/reschedule/cancel; own/foreign inbox; read state | paired outbox rows, no duplicates on replay, owner-only inbox/read | `server/tests/sprint-3/integration/notifications.test.ts` | **executed – pass** |
| STS-S3-007 | Unit | AC-F017-03 | Valid/invalid SMTP config, accepted/rejected/unknown send, explicit failures 1..3 | configuration validation; 5/10 retries; terminal third failure; ambiguous outcome → `UNCERTAIN` | `server/tests/sprint-3/unit/smtpAdapter.test.ts`, `notificationsWorker.test.ts` | **executed – pass** |
| STS-S3-008 | API+DB | AC-F017-01..03 | Due reminder, duplicate enqueue, cancelled appointment, overlapping claims | one reminder; ineligible email suppressed; no outbox id claimed twice | `server/tests/sprint-3/integration/notifications.test.ts` | **executed – pass** |
| STS-S3-009 | Unit | AC-F017-03 | Malformed payload, unsupported `PASSWORD_RESET` event, valid notification in same batch | malformed rows become terminal `FAILED`; later valid task still sends | `server/tests/sprint-3/unit/notificationsWorker.test.ts` | **executed – pass** |

---

## 4. Sprint 3 Definition of Done

1. F-016/F-017 application code and tests are implemented; live worker delivery/reminders are not available in the shared course environment because the Reminder Job and Scheduler are not provisioned and students cannot create them. The current release pipeline deploys only the migration job and main service.
2. Acceptance criteria have targeted unit and PostgreSQL tests; live SMTP delivery is **not run** until credentials and cloud resources are provisioned.
3. Password reset is not implemented and is not claimed as satisfying FR-005; CHG-004 remains outside this release.
4. Deployment, post-deploy smoke, final report, and submission evidence remain pending for the final delivery gate.
