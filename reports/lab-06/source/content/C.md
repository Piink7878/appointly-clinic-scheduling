> **Roles in this part:** C.1 — TH-017 as *UAT Team* reporting on EquipFlow; C.2–C.6 — TH-017 as *Product Team* triaging what TH-045_P2 reported on Appointly. Spec reference: Lab 6 §3.3 and §4.1 (Part C). Findings are recorded as they were; none was removed or relabelled to look better.

## C.1 Outgoing reports (TH-017 → TH-045_P2, product EquipFlow) — EV-C-03

Two findings, both **Minor**. Neither blocks acceptance. Both are defects against EquipFlow's own specified behaviour, **not** enhancement requests: the expected result in each report is quoted from EquipFlow's UI contract or acceptance criteria.

### DEF-EF-01 — No unauthorized notice when a borrower opens the custodian desk

| Field | Details |
| :--- | :--- |
| Issue ID | **DEF-EF-01** |
| Product Team / owner | TH-045_P2 (EquipFlow) — Norawit Mahaprom (67070501026), Pawarisa Thongchua (67070501032) |
| Reporter | Benyapha Rattanakhunodom (67070501030), TH-017 |
| Tested version | EquipFlow `main` `8217beff7d33b2fc7657c36824d4a22a0df6bb94`, revision `equipflow-00009-kns` |
| Linked case / requirement | `UAT-EF-04` · FR-04, BR-03 · AC-AUTH-06, AC-AUTH-07 · EquipFlow UI-SPEC §3.1 and STS E2E-01-03 |
| Preconditions / data | Account `BORROWER_FREE` signed in; anonymous session for the API check; no data modified |
| Steps to reproduce | 1. Sign in as `BORROWER_FREE`. 2. Type `/custodian/desk` into the address bar. 3. Observe the page. 4. In DevTools run the supplied snippet (`GET /api/v1/custodian/requests` anonymously and as the borrower) |
| Expected result | Custodian desk not shown; no custodian data; API `401` (anonymous) and `403` (borrower); **and an unauthorized redirect notice** as required by UI-SPEC §3.1 / E2E-01-03 |
| Actual result | Desk not mounted, no data disclosed, `401 UNAUTHENTICATED` / `403 FORBIDDEN_ROLE` — all correct. But the borrower catalog is rendered with **no toast or banner** (`unauthorizedNoticeRendered: false`) |
| Severity and user impact | **Minor.** Access control and confidentiality are intact; only the explanation to the user is missing, so a student who mistypes the URL sees an unexplained redirect |
| Evidence | **EV-TH017-04** (URL `/custodian/desk`, console JSON), 2026-11-24 19:52:33 ICT |
| Notification / outcome | Reported to TH-045_P2 with our Part B record (24 Nov 2026). **EquipFlow's disposition and any fix are not in our records**; we make no claim about them |

### DEF-EF-02 — Approved requests are listed as "Pending Requests"

| Field | Details |
| :--- | :--- |
| Issue ID | **DEF-EF-02** |
| Product Team / owner | TH-045_P2 (EquipFlow) |
| Reporter | Kamonnat Seetakhai (67070501001), TH-017 (borrower-side steps of `UAT-EF-06`) |
| Tested version | EquipFlow `8217beff…`, revision `equipflow-00009-kns` |
| Linked case / requirement | `UAT-EF-06` · FR-10, BR-05, BR-08 · AC-REQ-05, AC-CHK-03/04 |
| Preconditions / data | `UAT-EF-01` completed: request `cmwuq6uo10001s601j8qbjvk4` approved and checked out as loan `cmwuqbdqb0003s601jm1zifq0` for `BORROWER_FREE` |
| Steps to reproduce | 1. Sign in as `BORROWER_FREE`. 2. Open *My Requests* (also after `Ctrl+F5` and after a fresh sign-in). 3. Read the section headings and badges. 4. Run the snapshot snippet and compare with the page |
| Expected result | Requests whose API status is `APPROVED` are not presented as pending; the page agrees with `quota.pendingRequestsCount = 0` |
| Actual result | The lower table is headed **"Pending Requests (2)"** and each row carries a static *"⏳ Pending Approval"* badge although `apiStatus` is `APPROVED` and `pendingRequestsCount` is `0`. Backend state is correct |
| Severity and user impact | **Minor.** Data and rules are right; the label can mislead a borrower into thinking the request still awaits approval |
| Evidence | **EV-TH017-06A**, 2026-11-24 20:32:58 ICT |
| Notification / outcome | Reported to TH-045_P2 with our Part B record. EquipFlow's response is not in our records |

## C.2 What TH-045_P2 reported on Appointly — EV-C-01

TH-045_P2 executed our plan on **24 November 2026, 22:16–23:44 ICT** (their report v1.4.1 / PR #49) on `6b73bfdb` / `s96ba5182-00005-ch9`, 11 cases in total:

| Group | Cases | Result recorded by TH-045_P2 |
| :--- | :--- | :--- |
| Supplied by us | `UAT-AP-01` … `UAT-AP-06` | **2 PASS** (`-01`, `-06`) · **4 BLOCKED** (`-02`, `-03`, `-04`, `-05`) · **0 FAIL** |
| Exploratory (theirs) | `UAT-AP-07` … `UAT-AP-11` | **4 scoped PASS** (`-07`, `-08`, `-10`, `-11`) · **1 FAIL** (`-09`) |
| Initial decision | – | **Not Accepted**, pending fix and independent retest of the Major defects |

`BLOCKED` is not a pass and we did not treat it as one: the four blocked cases were closed only when TH-045_P2 re-ran them (C.4, D.6). Findings produced: **2 Major** (DEF-AP-02, DEF-AP-03), **1 Minor** (DEF-AP-01) and **2 minor observations** (OBS-AP-01, OBS-AP-02).

## C.3 Triage register — every finding received on Appointly

Classification vocabulary (Lab 6 §3.3): `accepted defect`, `duplicate`, `not-defect`, `enhancement`. Product owner/team for all rows: **TH-017**. Reporter for all rows: **TH-045_P2** (Norawit Mahaprom 67070501026, Pawarisa Thongchua 67070501032). Tested version for all rows: `6b73bfdb` / `s96ba5182-00005-ch9`.

| ID | Linked case / requirement | Severity (user impact) | Classification and reason | Owner · fix status | Disposition · evidence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **DEF-AP-02** | `UAT-AP-09` (exploratory) / `UAT-AP-06`; F-006 `POST /doctors/me/exceptions`; FR-022, BR-017, AC-F006-03 | **Major — release-blocking.** Duplicate full-day `HOLIDAY` rows and overlapping partial-day rows on one date: the doctor must delete several rows to reopen a day, and ambiguous overrides would corrupt Sprint 2 slot generation | **Accepted defect.** FR-022/BR-017 say an exception *overrides* the weekly hours for its date; AC-F006-03 says a full-day holiday "blocks the entire date". Repeating or overlapping it contradicts that single, unambiguous override. *Honest note:* the contract does not spell out the `409 SCHEDULE_EXCEPTION_CONFLICT` code; TH-017 fixed that rule in Issue #37 and TH-045_P2 retested against it — it is a defect in the specified override behaviour, not a new feature | TH-017 (Issue #37 → PR #38 → #39) · **Fixed** in `10d4a3c6` | **Closed** — independent retest PASS 27 Nov 2026 (EV-D-11, -12, -19). Ref: EV-C-01, EV-C-02 |
| **DEF-AP-03** | `UAT-AP-09` / `UAT-AP-06`; same endpoint; NFR-025 | **Major — release-blocking.** Past dates (e.g. `2020-01-01`) can be persisted by calling the API directly, because only the HTML date picker blocked them | **Accepted defect.** NFR-025: *100% of client inputs shall be validated on the backend regardless of client-side validation*; the same Sprint 1 rule is already enforced for date of birth (`F-002`). A server-side check is required, not an enhancement | TH-017 · **Fixed** in `10d4a3c6` | **Closed** — independent retest PASS (EV-D-13, -14, -19), including the `Asia/Bangkok` boundary |
| **DEF-AP-01** | `UAT-AP-06`; F-001 session cookies, F-006 | **Minor.** After ~15–20 min idle on `/doctor/schedule`, *Add Exception* fails with `401` and the page neither refreshes the token silently nor redirects to `/login`. Nothing is leaked or corrupted; reloading/re-login restores access | **Accepted defect (minor), kept as a known limitation.** It is a UX gap in session handling: a `refresh_token` cookie exists, but no Sprint 1 acceptance criterion requires the client to refresh silently or to redirect on `401` | TH-017 · **Not fixed** (decision recorded in Issue #37 and PR bodies) | **Closed as documented known limitation**, explicitly accepted by TH-045_P2 on 27 Nov 2026 (EV-D-10) |
| **OBS-AP-01** | `UAT-AP-01`; F-006; AC-F006-01 | **Minor observation.** (a) API returns `HH:MM` (`"09:00"`) while our plan and an OpenAPI example say `HH:MM:SS`. (b) The seeded Monday schedule already equals the case input, so *Save Schedule* stays disabled until something is edited | **Not-defect (product).** AC-F006-01 requires the "exact saved windows" `09:00–12:00` and `13:00–17:00`, which the system returns. The inconsistency is in our **documentation** (plan wording, `openapi.yaml` `ScheduleShift` example) and the disabled-until-edited button is the intended dirty-form guard | TH-017 · no code change; plan erratum E-2 below | **Closed — noted.** TH-045_P2 recorded the dirty-form guard / `HH:mm` wording as noted (EV-D-10). Ref: EV-C-01 |
| **OBS-AP-02** | `UAT-AP-04`; F-007 `AuditLog`; AC-F007-01 | **Minor observation.** The plan asked testers to inspect the `AuditLog` row; Sprint 1 has no audit-log viewer, so the step was unobservable → `BLOCKED` | **Not-defect (product).** AC-F007-01 requires the *record to be inserted*, which Sprint 1 tests verify (`admin-settings.test.ts`, STS-S1-009); it does not require a viewer UI/API. The fault is the **plan step**, plan erratum E-1 | TH-017 · no code change | **Closed — noted.** TH-045_P2 confirmed an audit viewer is outside Sprint 1 scope and the entry is covered by our automated integration tests (EV-D-10). *The `AuditLog` row itself was not independently observed.* |
| **BLK-AP-02, -03, -04, -05** (four `BLOCKED` supplied cases) | `UAT-AP-02`, `-03`, `-04`, `-05` | Not product failures: unverified read-back after a rejection (`-02`, `-03`), an unexecuted positive assignment (`-05`), unobservable `AuditLog` (`-04`) | **Not-defect** — weaknesses of our test plan; each tied to an erratum in C.5. They are **not** counted as passes until re-run | TH-017 · plan weaknesses acknowledged | **Closed by retest** on `…-00006-x6z`: `-02`, `-03`, `-05` PASS (D.6). `-04`: the `AuditLog` part was accepted by TH-045_P2 as outside Sprint 1 observability; **their retest record lists no re-run of `UAT-AP-04`** (settings persistence / logout revocation), see limitation L-1 in D.10 |

Nothing was classified `duplicate` or `enhancement`; DEF-AP-02 and DEF-AP-03 were **not** relabelled as enhancements even though the `409` code was not literally in the contract.

## C.4 Per-finding resolution status

| Finding | Severity | Blocks acceptance? | Resolution | Retest by | Status on 27 Nov 2026 |
| :--- | :---: | :---: | :--- | :--- | :--- |
| DEF-AP-02 | Major | **Yes** | Code fix + 7 automated tests (RED→GREEN), reviewed, released | TH-045_P2 | **Fixed and independently retested — PASS** |
| DEF-AP-03 | Major | **Yes** | Code fix + automated test, reviewed, released | TH-045_P2 | **Fixed and independently retested — PASS** |
| DEF-AP-01 | Minor | No | Documented known limitation | TH-045_P2 (acceptance of the limitation) | **Accepted as known minor limitation** |
| OBS-AP-01 | Minor obs. | No | Documentation noted | – | Noted, no change |
| OBS-AP-02 | Minor obs. | No | Out of Sprint 1 scope; covered by automated tests | – | Noted, no change |
| Four `BLOCKED` cases | – | Not accepted until re-run | Re-run on the corrected release | TH-045_P2 | `-02`, `-03`, `-05` PASS; `-04` AuditLog accepted as out of scope, **no re-run recorded** (D.10, L-1) |

### Documented known minor limitation (carried into the acceptance decision)

> **DEF-AP-01 — idle access-token expiry.** After roughly 15–20 minutes without activity on the doctor schedule page, the next write returns `401 Unauthorized` and the page does not refresh the session silently or redirect to the login page. **Workaround:** reload the page or sign in again; no data is lost, exposed or corrupted. **Impact:** inconvenience only; no Sprint 1 requirement is violated. **Status:** not fixed in this lab; accepted by TH-045_P2 as a known limitation for the Sprint 1 acceptance (EV-D-10).

## C.5 Weaknesses in our own UAT plan revealed by the findings

These are *our* errors as authors of the handoff (Part A) and are disclosed rather than left to the partner's wording.

| # | Plan weakness | Consequence in UAT | Correction we would apply |
| :--- | :--- | :--- | :--- |
| E-1 | `UAT-AP-04` required inspecting an `AuditLog` row in PostgreSQL, which a UI/API tester cannot do | Audit part recorded `BLOCKED` (OBS-AP-02) | State that the audit insert is proven by automated tests (`admin-settings.test.ts`), or expose an observable check |
| E-2 | Wording used `HH:MM:SS` and assumed the seeded Monday schedule differs from the inputs | OBS-AP-01 | Say `HH:MM`; instruct testers to change then restore the schedule; fix the `ScheduleShift` example in `openapi.yaml` |
| E-3 | `UAT-AP-02` / `-03` had no explicit read-back after a *rejected* operation | `BLOCKED` until read-backs were added (`scheduleUnchanged`, `serviceCountUnchanged`, clinic settings unchanged) | Add "re-read the protected state" as a numbered step |
| E-4 | `UAT-AP-05` tested only the *duplicate* rejection, not a successful assignment | `BLOCKED`; positive assignment was run only at retest | Add a positive assign → filter → unassign sequence |
| E-5 | No case for profile field validation (F-002) | TH-045_P2 added exploratory `UAT-AP-07` | Add a validation case for blank name, future date of birth |
| E-6 | No case for date-specific exception edge cases (duplicates, past dates) | DEF-AP-02/-03 were found only by exploratory `UAT-AP-09` | Add duplicate/overlap/past-date steps to `UAT-AP-06` |

Gaps E-5 and E-6 are the clearest lesson of this lab: the Sprint 1 *code* had two gaps (DEF-AP-02, DEF-AP-03) that our own plan did not probe, and an independent tester found them.

## C.6 Summary

| Count | Value |
| :--- | :--- |
| Findings received | 3 defects + 2 observations (+ 4 `BLOCKED` supplied cases) |
| Critical / Major | 0 / **2** — both fixed and independently retested |
| Minor | 1 defect, accepted as a known limitation; 2 observations, noted |
| Unresolved release-blocking items | **0** |
| Outgoing findings | 2 minor (DEF-EF-01, DEF-EF-02); EquipFlow's response not recorded here |
