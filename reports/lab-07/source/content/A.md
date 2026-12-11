## A.1 Approved maintenance request - EV-07-004

**GitHub Issue #40:** `maint: allow 45-minute fixed start interval (MNT-LAB7-01)`  
**Labels:** `lab7`, `maintenance`  
**Created:** 2026-11-27 15:52:52 UTC  
**Approval recorded in the request:** "Team/self-approved (Piink7878 + Kamonnatt23), 2026-11-27 - no instructor/TA approval required for this lab."

The change modifies behavior that was correct under the Sprint 1 v1.0 contract. The accepted Sprint 1 baseline is tag `v0.1.0-sprint1` at `9808f9657a4200f5dddf49412a276fc874ff4175`. The accepted Lab 6 release is `main` PR #39 merge `10d4a3c664b6461c2ecb2a5b7b0591ab4fed1d4f`; the actual pre-change branch point for this maintenance work is `staging` commit `4c3b5d567ab52496c82d8a17548c005cda01973a`.

**Original rule (v1.0):** `fixedStartIntervalMinutes` accepted `{5, 10, 15, 20, 30, 60}`; `45` was rejected by the API validator, client validation, and database CHECK.  
**Approved new rule (v1.1):** accept `{5, 10, 15, 20, 30, 45, 60}`; keep default `15`. `ADMIN` may save 45, it persists as an integer, and public settings returns it. The user-facing reason is to configure 45-minute consultation slots without a per-clinic code hotfix.

**Contract excerpt, v1.0 -> v1.1:** v1.0 `AC-F007-03` treated `45` as unsupported under the old set. Version 1.1 adds `AC-F007-04`: an authenticated `ADMIN` PATCH with `45` or `"45"` returns 200, persists integer 45, and exposes integer 45 through the public settings GET; a changed value writes `CLINIC_SETTINGS_UPDATED` without altering other settings. Values `44`, `46`, `61`, `4.5`, `0`, `7`, `-45`, and `"abc"` still return 400, existing allowed values remain accepted, and DOCTOR/PATIENT/anonymous access remains 403/401. The unchanged `STS-S1-009` still covers existing settings behavior; new `STS-S1-010` covers API + DB + UI acceptance, persistence, audit, boundaries, and role controls.

**Approved acceptance conditions:** integer `45` and numeric string `"45"` return 200 and persist; public GET returns 45; changed settings produce the expected `CLINIC_SETTINGS_UPDATED` audit record and do not alter other settings. Values `44`, `46`, `61`, `4.5`, `0`, `7`, `-45`, and `"abc"` remain rejected with 400; the database CHECK still rejects 7. DOCTOR/PATIENT requests remain 403 and anonymous requests 401. The client dropdown and validation accept 45 while rejecting 44 and 46.

**Out of scope:** Sprint 2 candidate-slot generation (`F-009`, `FR-026`, `FR-050`, `BR-013`) is not implemented here. It must be checked for 45-minute intervals before the booking flow is integrated.

## A.2 Requirements-to-code traceability

| Requirement IDs | Feature | SRS / SDS trace | Acceptance criteria | STS | Affected modules |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ACT-03`, `DEC-008`, `ASM-015`, `FR-047`, `FR-048`, `BR-023`, `NFR-015`, `NFR-025`, `NFR-027` | F-007 Administrator Schedule and Clinic Configuration | SRS `ACT-03`, scope boundary #7, `DEC-008`, `ASM-015`, §4.5, §5.3, §6.3, §6.5, §7.1-7.2; Feature Inventory F-007 §§2.2, 4.1-4.3; System SDS §§1.4, 2.3-2.4, 3.2K-L, 4.2, 5.2-5.3, 6; Sprint 1 Contract §1.7 | Existing `AC-F007-01..03`; new `AC-F007-04` | Existing `STS-S1-009`; new `STS-S1-010` | `server/src/modules/settings`; `server/src/routes/admin.ts`; `server/prisma/schema.prisma` and migration; `client/src/modules/settings`; OpenAPI; Sprint 1 contract |
| `FR-026`, `FR-050`, `BR-013` | F-009 availability and slot engine (downstream) | SRS §§4.6, 5.1; Feature Inventory F-009 §§2.2, 3.2, 4.1-4.2; System SDS §§1.4, 5.2 | Deferred to Sprint 2 | Deferred to Sprint 2 | Appointment modules are empty Sprint 1 placeholders; no Sprint 1 runtime caller was changed. Slot generation remains a documented follow-up. |

### Six-dimension impact assessment

| Dimension | Status | Evidence and N/A reason |
| :--- | :--- | :--- |
| Callers | Partially affected | Admin Settings UI and public/settings API consume the value. Appointment and schedule modules do not read it in Sprint 1; downstream slot generation is deferred and tracked under BR-013. |
| UI/API validation | Affected | Server allowed-values list and error text, client allowed-values list/dropdown, and OpenAPI request/response enums must include 45. |
| Roles/ownership | Unchanged | `/api/v1/admin/*` remains protected by `authGuard` and `roleGuard('ADMIN')`; public settings remains read-only. DOCTOR/PATIENT 403 and anonymous 401 behavior is retained. |
| Persistence | Affected | PostgreSQL `chk_clinic_settings_interval` must include 45 or the database rejects an otherwise valid request. The Prisma schema comment is aligned. Seed default remains 15. |
| Historical data | N/A - no backfill | Existing allowed values are a subset of the new set. Existing singleton settings and audit JSON remain valid. |
| Migration | Required | Forward migration replaces the CHECK with the expanded set. Existing values validate unchanged; a rollback would first restore any 45 value to 15 before reinstating the old CHECK. |

**Pre-change fact (EV-07-001):** the existing constraint was `CHECK (fixed_start_interval_minutes IN (5, 10, 15, 20, 30, 60))`. The repository usage inventory is EV-07-002. These facts ruled out a code-only change.

### Must-remain-unchanged behavior

| Behavior preserved | Regression protection |
| :--- | :--- |
| Invalid values, including 7, remain rejected; existing values 5, 10, 15, 20, 30, 60 remain accepted | Existing admin-settings and API robustness suites; new STS-S1-010 boundary tests |
| Admin-only mutation remains enforced | Existing RBAC suites and new DOCTOR/PATIENT 403 + anonymous 401 assertions |
| Public settings returns only the established public fields | Existing exact response-shape assertion and new public GET assertion |
| Audit records and idempotent update behavior remain correct | Existing audit coverage and new changed-value audit assertion |
| Other clinic settings and seed default 15 remain unchanged | New field-preservation assertion, seed regression, and database pollution check |

## A.3 Old/new contract excerpts - EV-07-007

The excerpt below is from the versioned Sprint 1 contract and migration/schema changes; unchanged SRS sections are not reproduced.

```text
v1.0 / old database CHECK:
fixedStartIntervalMinutes IN (5, 10, 15, 20, 30, 60)
PATCH with 45 -> 400; client validation rejects 45.

v1.1 / new database CHECK:
fixedStartIntervalMinutes IN (5, 10, 15, 20, 30, 45, 60)
PATCH with 45 or "45" as ADMIN -> 200; persist/return integer 45.
Default remains 15. Values 44 and 46 remain invalid.
```

`AC-F007-03` and `STS-S1-009` remain in force for existing bounds. New `AC-F007-04` and `STS-S1-010` define the 45-minute behavior, persistence, audit, RBAC, invalid boundaries, and UI option.

### Versioned acceptance-criteria excerpt

**v1.0 — AC-F007-03 (Boundary — Interval & Cutoff Lower Bounds):**

> Setting `fixedStartIntervalMinutes = 0` or unsupported interval `7` returns `400 Bad Request`. Setting `cancellationCutoffHours = 0` is accepted (`200 OK`); `-1` is rejected (`400 Bad Request`).

**v1.1 — AC-F007-03 (preserved, exact contract excerpt):**

> Setting `fixedStartIntervalMinutes = 0` or unsupported interval `7` returns `400 Bad Request`. Setting `cancellationCutoffHours = 0` is accepted (`200 OK`); `-1` is rejected (`400 Bad Request`). *(Lower-bound and unsupported-interval rejections remain unchanged in v1.1; the allowed interval set is expanded to `{5, 10, 15, 20, 30, 45, 60}` in `AC-F007-04`.)*

**v1.1 — AC-F007-04 (exact contract excerpt):**

> Given an authenticated `ADMIN`, when submitting `PATCH /api/v1/admin/settings` with `fixedStartIntervalMinutes = 45` (integer `45` or matching numeric string `"45"`), then the API returns `200 OK`, PostgreSQL persists integer `45` (accepted by `chk_clinic_settings_interval`), `GET /api/v1/settings/public` returns integer `45`, an `AuditLog` entry (`CLINIC_SETTINGS_UPDATED`) is recorded when the value changed, and other `ClinicSetting` fields remain unaltered. Invalid and boundary values (`44`, `46`, `61`, `4.5`, `0`, `7`, `-45`, `"abc"`) are rejected (`400 Bad Request` / `VALIDATION_ERROR`) with the DB row unchanged, existing values `{5, 10, 15, 20, 30, 60}` (or matching numeric strings) remain accepted (`200 OK`), and non-admin requests remain rejected (`403 Forbidden` for `DOCTOR`/`PATIENT`, `401 Unauthorized` if unauthenticated).

### STS-S1-010 excerpt (v1.1)

- **Test ID:** STS-S1-010
- **Linked AC:** AC-F007-04
- **Preconditions:** Authenticated ADMIN, DOCTOR, and PATIENT identities plus an unauthenticated client; PostgreSQL `clinic_settings` row and the Admin Settings UI are available.
- **Inputs:** ADMIN PATCHes `45` and `"45"`; existing values `{5, 10, 15, 20, 30, 60}`; invalid boundaries `44`, `46`, `61`, `4.5`, `0`, `7`, `-45`, and `"abc"`; DOCTOR, PATIENT, and anonymous PATCH requests; Admin Settings form input.
- **Expected results:** Both 45 forms return 200 and persist/return integer 45; audit is recorded when the value changes and other settings remain unchanged. Existing values and matching numeric strings remain accepted; invalid values return 400 and direct DB write of 7 violates the CHECK. DOCTOR/PATIENT receive 403, anonymous receives 401, and the UI offers 45 minutes while accepting `'45'` and rejecting `'44'`/`'46'`.

## A.4 Teammate contract review before RED/code - EV-07-003

On PR #41, Kamonnatt23 first requested changes on commit `7ad1241` at `2026-11-27T16:19:11Z`: (1) specify integer and numeric-string inputs accurately in the OpenAPI PATCH schema, (2) add the allowed enum to the public-settings response, and (3) distinguish planned tests from tests already present. The reviewer also called out the database CHECK and forward-migration analysis.

**Earlier review text (English rendering of the GitHub review):**

> Three points should be corrected or clarified before approval:
>
> 1. **OpenAPI request schema - Integer and String types:** The contract accepts both `45` and `"45"` with 200, but OpenAPI defined the field only as integer. Specify the supported types in the API specification or change the contract to accept only numeric values.
> 2. **Public Settings API enum:** The public response schema defined `fixedStartIntervalMinutes` as a general integer. Consider adding the allowed set `{5, 10, 15, 20, 30, 45, 60}` so the endpoint schemas agree.
> 3. **Separate planned from existing tests:** The impact matrix referred to `fixed-interval-45.test.ts` as if it already existed, although it was not implemented in the Part A commit. Mark it as planned for RED, not as existing or already passing coverage.
>
> The contract revision, impact analysis, and baseline evidence are good, especially the database CHECK discovery and forward migration plan. After the three points are clarified, the reviewer can re-review and consider approval of Part A before RED.
>
> Current status: not approved pending the requested corrections.

The contract was revised in commit `67dba80d276cd45e8c4a4c311f400f4f8170f91b`. Kamonnatt23 approved that commit at `2026-11-27T16:48:07Z`, before RED test commit `0feee13`.

**Approval text (original Thai, reproduced from the GitHub review):**

> เรา Re-review Commit 67dba80 แล้วนะ ทั้ง 3 ประเด็นที่แจ้งไว้ได้รับการแก้ไขครบถ้วนแล้ว โดยเฉพาะการปรับ OpenAPI ให้รองรับทั้ง Integer และ Numeric String รวมถึงการแยก Existing Tests กับ Planned Tests ให้ชัดเจน และ CI ผ่านเรียบร้อย  
>  
> เรา approveee ~

**English rendering:** Re-review of commit `67dba80` confirmed all three requested points were resolved: OpenAPI now covers integer and numeric-string inputs, existing versus planned tests are distinguished, and CI passed. Approved.

This was approval of the contract gate before RED, not approval of implementation. The review and changes are embedded here; the PR link is supplementary.
