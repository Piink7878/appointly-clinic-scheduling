# Appointly — Sprint 3 Engineering Contracts (F-016 – F-019)

* **Product Name:** Appointly — Clinic Appointment & Scheduling Management System
* **Sprint Scope:** Sprint 3 — Notifications & Clinic Insights: `F-016`, `F-017`, `F-018`, `F-019`
* **Document Version:** 0.2 (implementation and verification update)
* **Reference Documents:** SRS v1.1, Feature Inventory v1.1, System-Level SDS v1.1, Sprint 2 Contracts v0.2

## Document & Contract Version History

| Version | Date | Author(s) | Summary |
| :--- | :--- | :--- | :--- |
| **v0.1** | 2026-12-05 | Appointly Team | Contracts, acceptance criteria, STS and DoD for F-016..F-019. Also carries the Sprint 3 half of **CHG-004** (password reset by e-mail, FR-005). |
| **v0.2** | 2026-12-10 | Appointly Team | F-018/F-019 dashboard and report UI completed; added API+DB coverage for dashboard scoping, report aggregation, invalid ranges, and role restrictions. |

---

## 0. Cross-cutting decisions

| ID | Decision | Rationale |
| :--- | :--- | :--- |
| **S3-D1** | Notifications are written by a **transactional outbox**: the booking transaction inserts a `Notification` row (`PENDING`); a worker sends it afterwards. A send failure can never roll back an appointment. | NFR-016, FR-038 |
| **S3-D2** | *When* a reminder is due and *how long to wait before a retry* are **pure functions** (`notifications/reminderPolicy.ts`), unit-tested without any e-mail provider. | Lets the rule be proven before the provider (SMTP/SendGrid) is chosen |
| **S3-D3** | Reports are computed from `Appointment` rows in the clinic time zone; aggregation is a pure function (`reports/aggregate.ts`) so the arithmetic is unit-tested separately from the query. | NFR-009, NFR-027 |
| **S3-D4** | Rates are defined exactly: **no-show rate = NO_SHOW ÷ (COMPLETED + NO_SHOW)**; **cancellation rate = CANCELLED ÷ all appointments**; both are `null` when the denominator is 0 and are rounded to 4 decimals. | Avoids a 0/0 and avoids counting future CONFIRMED appointments as "attended" |
| **S3-D5** | Password reset (second half of FR-005) is delivered with F-016/F-017 because it needs the same e-mail dispatcher. | CHG-004 |

---

## 1. Feature-level contracts

### 1.1 F-016 Appointment Notifications
* **Requirements:** FR-038, FR-039; NFR-016, NFR-020, NFR-027; ASM-010.
* **Data (planned):** `Notification(notification_id, user_id FK, appointment_id FK NULL, channel ENUM(IN_APP, EMAIL), kind ENUM(BOOKED, RESCHEDULED, CANCELLED, REMINDER, PASSWORD_RESET), status ENUM(PENDING, SENT, FAILED), attempts INT, next_attempt_at, sent_at, read_at, created_at)`; `UNIQUE (appointment_id, kind, channel)` for BOOKED/REMINDER so a replay cannot duplicate.
* **API (planned):** `GET /api/v1/notifications` (own, paged), `PATCH /api/v1/notifications/:id/read` (own only; foreign id → `404`).
* **Workflow:** F-010/F-012/F-014 insert outbox rows inside their transaction → worker sends e-mail and marks `SENT`; in-app rows are readable immediately.
* **Status:** **planned** (no code yet).

### 1.2 F-017 Notification Delivery & Reminders
* **Requirements:** FR-040, FR-041; NFR-016, NFR-017, NFR-018, NFR-027.
* **Rule (implemented as a pure function):** a reminder is due when the appointment is `CONFIRMED`, has no reminder yet, has not started, and `start − now ≤ reminderLeadHours` (boundary inclusive).
* **Retry (implemented as a pure function):** after failed attempt *n* wait 5·2^(n−1) minutes (5, 10) ; after **3** failed attempts give up (`null`) and leave the row `FAILED`; never retry after the appointment has started or when it is no longer `CONFIRMED`.
* **Status:** rules **implemented and unit-tested**; worker, table and e-mail adapter **planned**.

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
* `POST /auth/forgot-password`, `POST /auth/reset-password` with a single-use, expiring token (planned). Depends on F-016/F-017 dispatcher. **Needs team/instructor approval** because it moves a Sprint 2 baseline item to Sprint 3.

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
| STS-S3-004 | API+DB | AC-F018-01, -02 | Persisted appointments, admin and two doctors | clinic counts, doctor scoping, role rejection | `server/tests/sprint-3/integration/reports.test.ts` | **executed - pass (2 tests)** |
| STS-S3-005 | API+DB | AC-F019-01, -02 | Persisted records and valid/invalid ranges, admin and patient | totals, validation 400s, role rejection | same | **executed - pass (2 tests)** |
| STS-S3-006 | API+DB | AC-F016-01..03 | Booking with provider stub failing | appointment confirmed, row `FAILED` then retried | `…/notifications.test.ts` | **planned** |

---

## 4. Sprint 3 Definition of Done

1. F-016..F-019 have API, data and UI against PostgreSQL; the outbox worker runs in the deployed service.
2. Every AC maps to an **executed, passing** test; unexecuted tests are reported as "not run".
3. CHG-004 approved (team, 5 Dec 2026) and delivered, or formally dropped.
4. Deployed, post-deploy smoke recorded, final report by **13 Dec 2026**.
