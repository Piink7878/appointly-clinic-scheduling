# Part C (Incoming Findings): Defect Reports & Observations on Appointly

* **Source Document:** `UAT-Execution-and-Defect-Report-TH045_P2-to-TH017-Appointly` (v1.4.1 / PR #49)
* **Product Team (System Owner):** `TH-017` (**2 auan**) — Kamonnat Seetakai (`67070501001`), Benyapha Rattanakhunodom (`67070501030`)
* **Reporting UAT Team (Assessors):** `TH-045_P2` (**EquipFlow**) — Norawit Mahaprom (`67070501026`), Pawarisa Thongchua (`67070501032`)
* **Assessed Live URL:** `https://s96ba5182-4d7hbszvwq-as.a.run.app`
* **Assessed Release & Revision:** Main Commit `6b73bfdbf029343e4af3268d72e9364fbab12f52` | Cloud Run Revision `s96ba5182-00005-ch9` (`100%` traffic)
* **Sprint 1 Baseline Tag:** `v0.1.0-sprint1` (Commit `9808f9657a4200f5dddf49412a276fc874ff4175`, Scope: `F-001`–`F-007`, `DEC-017`)
* **Initial UAT Execution Date:** Tuesday, 24 November 2026 (`22:16`–`23:44` ICT)

---

## 1. Initial UAT Execution Context & Summary (24 Nov 2026)

During independent manual UAT execution on Cloud Run revision `s96ba5182-00005-ch9` (commit `6b73bfdbf029343e4af3268d72e9364fbab12f52`), Team `TH-045_P2` executed 11 cases in total:
* **Supplied Cases (`UAT-AP-01`–`06`):** `2 PASS` (`UAT-AP-01`, `UAT-AP-06`) / `4 BLOCKED` (`UAT-AP-02`, `UAT-AP-03`, `UAT-AP-04`, `UAT-AP-05` — marked `BLOCKED` due to unverified post-rejection read-backs, unexecuted positive assignment, or unobservable `AuditLog` in Sprint 1 UI/API) / `0 FAIL`
* **Exploratory Edge Cases (`UAT-AP-07`–`11`):** `4 scoped PASS` (`UAT-AP-07`, `UAT-AP-08`, `UAT-AP-10`, `UAT-AP-11`) / `1 FAIL` (`UAT-AP-09`)
* **Findings Reported:** `2` Major release-blocking defects (`DEF-AP-02`, `DEF-AP-03`, rules confirmed by Team `TH-017` in Issue `#37`), `1` Minor defect (`DEF-AP-01`), and `2` minor test-plan/observability observations (`OBS-AP-01`, `OBS-AP-02`).

---

## 2. Detailed Defect Reports (Submitted by Team TH-045_P2 → Appointly TH-017)

### Defect Report 1 — `DEF-AP-02`: Duplicate Full-Day & Overlapping Partial-Day Holidays Allowed on Same Date

| Field | Details |
| :--- | :--- |
| **Issue ID** | **`DEF-AP-02`** |
| **Severity & User Impact** | **Major (Blocks Acceptance)** — Partner Confirmed Rule: `TH-017` Issue `#37`. Allows persisting duplicate full-day `HOLIDAY` entries AND overlapping partial-day exceptions on the same calendar date (`2026-12-31`), cluttering the doctor UI, requiring deletion of multiple redundant rows to reopen one day, and risking ambiguous override evaluation in Sprint 2 slot generation. |
| **Product Team / Owner** | `TH-017` (2 auan) — Kamonnat Seetakai (`67070501001`), Benyapha Rattanakhunodom (`67070501030`) |
| **Reporting UAT Team** | `TH-045_P2` (EquipFlow) — Norawit Mahaprom (`67070501026`), Pawarisa Thongchua (`67070501032`) |
| **Tested Version** | Commit `6b73bfdbf029343e4af3268d72e9364fbab12f52` \| Cloud Run Revision: `s96ba5182-00005-ch9` |
| **Linked Case & Rule** | `UAT-AP-09` (Exploratory) / `UAT-AP-06` (`F-006` `POST /api/v1/doctors/me/exceptions`, `AC-F006-03`); expected `409 SCHEDULE_EXCEPTION_CONFLICT` confirmed in `TH-017` `#37` |
| **Classification** | Defect against schedule-exception conflict rule confirmed by Team `TH-017` (`#37`) (not an enhancement request) |
| **Preconditions** | Signed in as `DOCTOR_USER` (`doctor@appointly.local`) on `/doctor/schedule` with `Thu, 31 Dec 2026 Holiday Full day` already saved from `UAT-AP-06`. |
| **Reproduction Steps** | **Path A (Duplicate Full-Day):** Re-select Date `2026-12-31`, Type `Holiday`, keep `Full day` checked, Reason `New Year Holiday - Clinic Closed`, click `Add Exception`.<br>**Path B (Overlapping Partial-Day):** Select Date `2026-12-31`, Type `Holiday`, uncheck `Full day`, set `13:00`–`17:00`, Reason `UAT-F-006-Test`, click `Add Exception`. |
| **Expected Result** | System rejects both duplicate full-day and overlapping partial-day exceptions on an already full-day-blocked date with HTTP `409 Conflict` (`SCHEDULE_EXCEPTION_CONFLICT`) and a clear UI error banner, preserving one canonical row. |
| **Actual Result** | Both submissions succeeded (`"Holiday added for Thu, 31 Dec 2026."`), persisting 3 conflicting rows for `Thu, 31 Dec 2026` (two full-day rows plus one `13:00`–`17:00` row). |
| **Supporting Evidence** | `EV-UAT-09A` / `EV-B-15` (`2026-11-24 23:18:06` ICT) & `EV-UAT-09E` / `EV-B-19` (`2026-11-24 23:39:20` ICT) |

---

### Defect Report 2 — `DEF-AP-03`: Backend API Bypass Allows Persisting Past-Date Schedule Exceptions

| Field | Details |
| :--- | :--- |
| **Issue ID** | **`DEF-AP-03`** |
| **Severity & User Impact** | **Major (Blocks Acceptance)** — Partner Confirmed Rule: `TH-017` Issue `#37`. Unlike `PUT /api/v1/patients/me` (`F-002`) which validates dates server-side, `POST /api/v1/doctors/me/exceptions` relies solely on the HTML date picker disabling past dates. Direct API calls or timezone-boundary submissions persist historical dates (e.g., `2020-01-01`) in PostgreSQL and display them on `/doctor/schedule`. |
| **Product Team / Owner** | `TH-017` (2 auan) — Kamonnat Seetakai (`67070501001`), Benyapha Rattanakhunodom (`67070501030`) |
| **Reporting UAT Team** | `TH-045_P2` (EquipFlow) — Norawit Mahaprom (`67070501026`), Pawarisa Thongchua (`67070501032`) |
| **Tested Version** | Commit `6b73bfdbf029343e4af3268d72e9364fbab12f52` \| Cloud Run Revision: `s96ba5182-00005-ch9` |
| **Linked Case & Rule** | `UAT-AP-09` (Exploratory) / `UAT-AP-06` (`F-006` `POST /api/v1/doctors/me/exceptions`, `AC-F006-03`); expected `400 VALIDATION_ERROR` confirmed in `TH-017` `#37` |
| **Classification** | Defect against server-side past-date validation rule confirmed by Team `TH-017` (`#37`) (`NFR-025`) |
| **Preconditions** | Signed in as `DOCTOR_USER` (`doctor@appointly.local`) on `https://s96ba5182-4d7hbszvwq-as.a.run.app/doctor/schedule`. |
| **Reproduction Steps** | 1. Open DevTools Console (`F12`) and execute:<br>```javascript<br>fetch('/api/v1/doctors/me/exceptions', {<br>  method: 'POST',<br>  headers: { 'Content-Type': 'application/json' },<br>  credentials: 'include',<br>  body: JSON.stringify({ exceptionDate: '2020-01-01', exceptionType: 'HOLIDAY', startTime: null, endTime: null, reason: 'Past date edge test' })<br>})<br>```<br>2. Reload `/doctor/schedule`. |
| **Expected Result** | Backend rejects past `exceptionDate` with HTTP `400 Bad Request` (`VALIDATION_ERROR`) without persisting any database row. |
| **Actual Result** | Backend returned HTTP `201 Created` (`"Schedule exception created successfully."`) and persisted `Wed, 1 Jan 2020 Holiday Full day Past date edge test` on `/doctor/schedule`. |
| **Supporting Evidence** | `EV-UAT-09C` / `EV-B-17` (`2026-11-24 23:36:43` ICT) & `EV-UAT-09D` / `EV-B-18` (`2026-11-24 23:37:12` ICT) |

---

### Defect Report 3 — `DEF-AP-01`: Idle Access-Token Expiry Without Silent Refresh or Redirect

| Field | Details |
| :--- | :--- |
| **Issue ID** | **`DEF-AP-01`** |
| **Severity & User Impact** | **Minor** — Users remaining idle ~15–20 min on `/doctor/schedule` experience silent HTTP `401 (Unauthorized)` failures when clicking `Add Exception` without automatic silent refresh via `refresh_token` or redirect to `/login` (workaround: manually reload/re-login). |
| **Product Team / Owner** | `TH-017` (Appointly) |
| **Reporting UAT Team** | Pawarisa Thongchua (`67070501032`) & Norawit Mahaprom (`67070501026`) (`TH-045_P2`) |
| **Tested Version** | Commit `6b73bfdbf029343e4af3268d72e9364fbab12f52` \| Cloud Run Revision: `s96ba5182-00005-ch9` |
| **Linked Case & Req** | `UAT-AP-06` \| `F-001` (`access_token` + `refresh_token` cookies), `F-006` (`POST /api/v1/doctors/me/exceptions`) |
| **Reproduction & Actual** | Leave `/doctor/schedule` open ~15–20 min as `DOCTOR_USER`, then submit `Add Exception`. Both `POST /exceptions` and `GET /schedule` return HTTP `401` at `2026-11-24 22:44:52` ICT without token refresh or login redirect. |
| **Supporting Evidence** | `EV-UAT-06` / `EV-B-06` (`2026-11-24 22:44:52` ICT) |

---

## 3. Additional Minor Observations (`OBS-AP-01`, `OBS-AP-02`)

| Observation ID | Linked Case & Req | Severity | Observed Discrepancy & Recommendation | Evidence Ref |
| :--- | :--- | :---: | :--- | :---: |
| **`OBS-AP-01`** | `UAT-AP-01` (`F-006`) | Minor | Seeded Monday schedule defaults to `09:00`–`12:00` & `13:00`–`17:00`, keeping `Save Schedule` disabled until edited; API returns `HH:MM` (`"09:00"`) rather than `HH:MM:SS` (`"09:00:00"`) stated in the UAT spec. | `EV-UAT-01` / `EV-B-05` |
| **`OBS-AP-02`** | `UAT-AP-04` (`F-007` `AuditLog` `BLOCKED`) | Minor | `UAT-AP-04` specifies checking the `AuditLog` entry (`CLINIC_SETTINGS_UPDATED`), but Appointly Sprint 1 exposes no UI or API endpoint for independent UAT testers to inspect audit logs, leaving that assertion `BLOCKED`. | `EV-UAT-04A` / `EV-B-09` |

---

## 4. Partner Initial Acceptance Decision Status (24 Nov 2026)

| Item | Status / Details |
| :--- | :--- |
| **Initial UAT Execution Status** | Completed by Team `TH-045_P2` on 24 November 2026 (`22:16`–`23:44` ICT; PR `#49` v1.4.1). Supplied 6 cases: `2 PASS` / `4 BLOCKED` / `0 FAIL` (`BLOCKED` is not a pass); exploratory 5 cases: `4 scoped PASS` / `1 FAIL` (`UAT-AP-09` with 2 Major Defects `DEF-AP-02`, `DEF-AP-03` confirmed in `TH-017` `#37` and 1 Minor Defect `DEF-AP-01`). |
| **Required Action for `TH-017`** | Triage `DEF-AP-02`, `DEF-AP-03`, and `DEF-AP-01`; resolve release-blocking Major defects `DEF-AP-02` & `DEF-AP-03` via `RED` → `GREEN` automated tests, PR review, CI, and Cloud Run redeploy (and reset exploratory test mutations on `doctor@appointly.local`), then notify Team `TH-045_P2` for independent retest & closure of remaining checks. |
| **Initial UAT Decision (24 Nov)** | **`Not Accepted`** *(Pending Fix & Independent Retest of Major Defects `DEF-AP-02` and `DEF-AP-03` and verification of blocked checks)*. |