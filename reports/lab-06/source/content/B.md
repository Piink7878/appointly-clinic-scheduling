> **Role in this part: independent UAT Team (TH-017 testing EquipFlow).** Spec reference: Lab 6 §3.2 and §4.1 (Part B). Mode of testing: **manual user-facing UAT** in the browser, with the sanitized DevTools-console snippets that EquipFlow's handoff supplied to read API state. Nothing here is a developer unit test. We make **no statement** about EquipFlow's own acceptance decision for their product; that belongs to them.

## B.1 System under test and testers

| Attribute | Details |
| :--- | :--- |
| Product Team (system owner) | **TH-045_P2 (EquipFlow)** — Norawit Mahaprom (67070501026), Pawarisa Thongchua (67070501032) |
| Independent UAT Team (us) | **TH-017 "2 auan"** — กมนนัทธ์ สีทาไข / Kamonnat Seetakhai (67070501001), เบญญาภา รัตนคุโณดม / Benyapha Rattanakhunodom (67070501030) |
| Product | EquipFlow — CPE hardware inventory & borrowing system; assessed scope Sprint 1 (`F-01`–`F-04`) |
| Assessed live URL | `https://equipflow-ddqo5fpv2a-as.a.run.app` |
| Tested release | `main` `8217beff7d33b2fc7657c36824d4a22a0df6bb94`, Cloud Run revision `equipflow-00009-kns` (100% traffic) |
| EquipFlow Sprint 1 tag | `v0.1.0-sprint1` → `e661a2090bf82c1bcef465d81a8513f0eb8be2cc` |
| Execution window | Tuesday **24 November 2026, 19:52:33 – 20:54:40 ICT**, run ID `R01` |
| Plan used | EquipFlow `UAT-PLAN-SPRINT-01` v1.1.0, with their private handoff message (below) |
| Accounts used | Labels `BORROWER_FULL` (3/3 quota), `BORROWER_FREE` (1/3 quota), `CUSTODIAN_STAFF` — passwords were delivered privately and are **not** reproduced |
| Records created on the live system | Request `cmwuq6uo10001s601j8qbjvk4`, Loan `cmwuqbdqb0003s601jm1zifq0` (asset `CPE-RPI-001`); notes carry the prefix `UAT-TH017-R01` |

### B.1.1 Pair participation (both students executed cases)

| Tester | Student ID | Cases executed |
| :--- | :---: | :--- |
| Kamonnat Seetakhai | 67070501001 | `UAT-EF-02` quota boundary · `UAT-EF-03` unavailable equipment · `UAT-EF-01A` borrower journey · `UAT-EF-06` steps 1–5 (refresh, re-login) |
| Benyapha Rattanakhunodom | 67070501030 | `UAT-EF-04` forbidden role · `UAT-EF-05` isolation & two-session logout · `UAT-EF-01B` custodian checkout · `UAT-EF-06` step 6 (custodian monitor) |

## B.2 Handoff received from EquipFlow

The handoff note we received (their sequence, accounts by label, rules). The shared password is blanked; it was delivered privately.

```text
[CPE334 Lab 6 — Part A UAT Handoff Package]  (TH-045_P2 -> TH-017)
Live URL: https://equipflow-ddqo5fpv2a-as.a.run.app
Cloud Run revision (100% traffic): equipflow-00009-kns
Assessed main release commit: 8217beff7d33b2fc7657c36824d4a22a0df6bb94
Sprint 1 tag v0.1.0-sprint1: e661a2090bf82c1bcef465d81a8513f0eb8be2cc
Accounts: BORROWER_FULL (3/3 active quota), BORROWER_FREE (1/3 active quota, 2 free slots),
          CUSTODIAN_STAFF (custodian role)   -- shared password: delivered privately
Required order:
  1st UAT-EF-02  quota 3/3 on CPE-RPI-001 using BORROWER_FULL while the item is still AVAILABLE
  2nd UAT-EF-03  unavailable items CPE-LOG-001 and CPE-RPI-002 using BORROWER_FREE
  3rd UAT-EF-04  forbidden role at /custodian/desk and read-only queue using BORROWER_FREE
  4th UAT-EF-05  cross-borrower isolation and 2-session logout revocation using BORROWER_FREE
  5th UAT-EF-01  borrow request then custodian checkout on CPE-RPI-001 (BORROWER_FREE -> CUSTODIAN_STAFF)
  6th UAT-EF-06  persistence across hard refresh, re-login and custodian monitor, using the requestId/loanId from EF-01
Rules: do NOT approve/checkout BORROWER_FULL's retained pending requests; each case ships a console snippet
printing sanitized JSON; ping them for a database reset if needed.
```

All state-mutating and dependent cases ran in strict sequence (UAT-EF-02 → 03 → 01A → 01B → 06); non-mutating read-only checks UAT-EF-04 (19:52) and UAT-EF-05 (20:54) were executed separately by the second tester without affecting preconditions or baseline state. (EquipFlow's full `uat-plan.md` is theirs; this report quotes the case IDs, inputs and expected results as they appear in our execution record.)

## B.3 Execution record — all agreed cases (6 of 6 executed)

`Actual result` is what we **observed**; it is not copied from expected results. A `PASS*` means the core behaviour passed and a **minor** contract discrepancy was observed and reported (Part C).

| Order · Case | Mandatory category | Tester | Time (ICT) | Tested version | Verdict | Evidence |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| 1 · `UAT-EF-02` | Business-rule / boundary (BR-04, AC-REQ-03) | Kamonnat | 2026-11-24 20:15:54 | `8217beff` / `equipflow-00009-kns` | **PASS** | EV-TH017-02 |
| 2 · `UAT-EF-03` | Business-rule / boundary (BR-01, AC-REQ-02) | Kamonnat | 2026-11-24 20:19:14 | same | **PASS** | EV-TH017-03 |
| 3 · `UAT-EF-04` | **Forbidden role** (FR-04, BR-03, AC-AUTH-06/07) | Benyapha | 2026-11-24 19:52:33 | same | **PASS\*** (DEF-EF-01) | EV-TH017-04 |
| 4 · `UAT-EF-05` | **Ownership isolation** + logout revocation (FR-11, FR-03, AC-REQ-06, AC-AUTH-04/05) | Benyapha | 2026-11-24 20:54:40 | same | **PASS** | EV-TH017-05 |
| 5a · `UAT-EF-01A` | **Normal domain journey** — borrower auth and request (FR-01/02/05/06/09, AC-AUTH-01–03, AC-CAT-01/02, AC-REQ-01) | Kamonnat | 2026-11-24 20:24:48 | same | **PASS** | EV-TH017-01A |
| 5b · `UAT-EF-01B` | **Normal domain journey** — custodian checkout (FR-13/14, BR-05, BR-08, AC-CHK-01–04) | Benyapha | 2026-11-24 20:27:34 | same | **PASS** | EV-TH017-01B |
| 6 · `UAT-EF-06` | **State / history / persistence** (FR-10, BR-05, BR-08, AC-REQ-05, AC-CHK-03/04) | Kamonnat (1–5), Benyapha (6) | 2026-11-24 20:32:58 | same | **PASS\*** (DEF-EF-02) | EV-TH017-06A, EV-TH017-06B |

**Result: 6 PASS (2 with minor findings), 0 FAIL, 0 BLOCKED.** Both students executed cases; the four mandatory Lab 6 categories are all covered; no case was blocked.

> [!NOTE]
> The order is not the case numbering: EquipFlow required the quota test first (while `CPE-RPI-001` is still `AVAILABLE`) and the persistence test last, because `UAT-EF-06` reuses the IDs created by `UAT-EF-01`.

## B.4 Case-by-case actual results and evidence

### B.4.1 `UAT-EF-02` — combined quota limit 3/3 (business rule) · EV-TH017-02

* **Tester / time:** Kamonnat Seetakhai · 2026-11-24 20:15:54 ICT · `8217beff` / `equipflow-00009-kns` · manual UI + console check.
* **Inputs:** account `BORROWER_FULL` (3/3); target `CPE-RPI-001` (`AVAILABLE`); note `UAT-TH017-R01-QUOTA-BREACH`.
* **Expected (EquipFlow):** request button disabled (*Limit Reached (3/3)*); API rejects with `400 EXCEEDS_ACTIVE_QUOTA`; no state change.
* **Actual:** The catalog showed `CPE-RPI-001` as `AVAILABLE` but with a disabled *Limit Reached (3/3)* button. `POST /api/v1/requests` returned **HTTP 400 `EXCEEDS_ACTIVE_QUOTA`** ("active loans and requests combined cannot exceed 3").
* **Protected state not changed:** before and after, quota stayed 3 (pending 2, active 1), the same three request IDs, item still `AVAILABLE` → `stateUnchanged: true`.

![EV-TH017-02 — UAT-EF-02, 2026-11-24 20:15:54 ICT, EquipFlow equipflow-00009-kns: disabled "Limit Reached (3/3)" button with the console result (HTTP 400, stateUnchanged true). Manual.](../figures/ui/EV-TH017-02.jpg)

@include gen-json-02.md

### B.4.2 `UAT-EF-03` — non-available equipment rejected (business rule) · EV-TH017-03

* **Tester / time:** Kamonnat Seetakhai · 2026-11-24 20:19:14 ICT · manual UI + console.
* **Inputs:** `BORROWER_FREE` (1/3); API targets `CPE-LOG-001` (`MAINTENANCE`) and `CPE-RPI-002` (`CHECKED_OUT`).
* **Expected:** disabled action buttons on all non-available items; `400 ITEM_NOT_AVAILABLE`; inventory and history unchanged.
* **Actual:** all five non-available cards showed disabled buttons (*Maintenance*, *Checked Out*, *Reserved*). Both API calls returned **HTTP 400 `ITEM_NOT_AVAILABLE`**.
* **Protected state not changed:** quota stayed 1/3; `inventoryUnchanged: true`, `historyUnchanged: true`.

![EV-TH017-03 — UAT-EF-03, 2026-11-24 20:19:14 ICT: catalog cards with disabled Maintenance / Checked Out / Reserved buttons and the console JSON (two HTTP 400 ITEM_NOT_AVAILABLE, inventory unchanged). Manual.](../figures/ui/EV-TH017-03.jpg)

@include gen-json-03.md

### B.4.3 `UAT-EF-04` — forbidden role: borrower tries the custodian desk (negative / access case) · EV-TH017-04

* **Tester / time:** Benyapha Rattanakhunodom · 2026-11-24 19:52:33 ICT · manual navigation + console.
* **Inputs:** signed in as `BORROWER_FREE`, direct navigation to `/custodian/desk`; read-only `GET /api/v1/custodian/requests` anonymously and as the borrower.
* **Expected:** custodian desk not mounted, no data shown, `401` for anonymous, `403` for borrower, **and** an unauthorized notice (EquipFlow's UI-SPEC §3.1 / E2E-01-03).
* **Actual:** the custodian desk was **not** mounted (`custodianDeskMounted: false`); the page showed the borrower *Department Equipment Catalog*. API: anonymous `401 UNAUTHENTICATED`, borrower `403 FORBIDDEN_ROLE` ("Access denied for role BORROWER"); `dataDisclosed: false` for both. **No unauthorized toast/banner was rendered** (`unauthorizedNoticeRendered: false`).
* **Protected state:** nothing was disclosed or modified. Access control passed; the missing notice is a UI-contract gap reported as **DEF-EF-01 (Minor)** in Part C. Verdict **PASS\***.

![EV-TH017-04 — UAT-EF-04, 2026-11-24 19:52:33 ICT: URL /custodian/desk showing the borrower catalog (no custodian desk, no notice) and console JSON with 401 and 403, dataDisclosed false. Manual. (Browser bookmarks bar cropped for privacy.)](../figures/ui/EV-TH017-04.jpg)

@include gen-json-04.md

### B.4.4 `UAT-EF-05` — cross-borrower isolation and per-session logout (ownership case) · EV-TH017-05

* **Tester / time:** Benyapha Rattanakhunodom · 2026-11-24 20:54:40 ICT · manual UI (*My Requests*) + console.
* **Inputs:** `BORROWER_FREE`; `GET /api/v1/requests/my`; two disposable sessions A and B; `POST /api/v1/auth/logout`.
* **Expected:** own records only, zero leakage of `BORROWER_FULL` assets; logging out session A revokes A (`401 TOKEN_REVOKED`) while B stays valid.
* **Actual:** `GET /requests/my` returned `200` with the borrower's own records (`ownLoanCount 2`, `ownRequestCount 2`) and **zero** records of `BORROWER_FULL` (`leakedBorrowerFullAssetCount 0`, `isolationPassed true`). Session A logout `200`, then A → `401 TOKEN_REVOKED`; session B still `200`; B then logged out cleanly (`200` → `401`).
* **Protected state:** no foreign data was returned; only the disposable sessions were created and removed.

![EV-TH017-05 — UAT-EF-05, 2026-11-24 20:54:40 ICT: My Requests view as BORROWER_FREE with console JSON showing isolationPassed true and TOKEN_REVOKED for session A. Manual.](../figures/ui/EV-TH017-05.jpg)

@include gen-json-05.md

### B.4.5 `UAT-EF-01A` — normal journey, part 1: borrower login and request · EV-TH017-01A

* **Tester / time:** Kamonnat Seetakhai · 2026-11-24 20:24:48 ICT · manual UI journey + console snapshot.
* **Inputs:** a wrong password first; then `BORROWER_FREE`; item `CPE-RPI-001` (`RPI4-4GB-001`); note `UAT-TH017-R01-REQ: Raspberry Pi 4B embedded lab verification`.
* **Expected:** wrong password rejected; valid login works; request creates a `PENDING` request, item becomes `RESERVED`, quota 2/3.
* **Actual:** wrong password was rejected; valid login succeeded (student tag `67070501002`); the detail modal showed the item; the request produced a green confirmation, `createdRequestId cmwuq6uo10001s601j8qbjvk4`, status `PENDING`, item `RESERVED`, quota 2/3 (pending 1, active 1).

![EV-TH017-01A — UAT-EF-01A, 2026-11-24 20:24:48 ICT: CPE-RPI-001 modal showing RESERVED and the green success banner, with the console snapshot. Manual.](../figures/ui/EV-TH017-01A.jpg)

@include gen-json-01A.md

### B.4.6 `UAT-EF-01B` — normal journey, part 2: custodian checkout · EV-TH017-01B

* **Tester / time:** Benyapha Rattanakhunodom · 2026-11-24 20:27:34 ICT · manual UI journey + console snapshot.
* **Inputs:** `CUSTODIAN_STAFF`; the `CPE-RPI-001` request above; staff note `UAT-TH017-R01-CHK: Verified student ID 67070501002; handed over CPE-RPI-001.`
* **Expected:** request leaves the pending queue; item `CHECKED_OUT`; exactly one `ACTIVE` loan attributed to the custodian; due date exactly 7 days (`604800000` ms).
* **Actual:** *Approve & Checkout* removed the request from the queue (`stillInPendingQueueCount 0`); the desk confirmed "Checkout recorded for CPE-RPI-001."; item `CHECKED_OUT`; one loan `cmwuqbdqb0003s601jm1zifq0` for custodian `STAFF-001`; `checkedOutAt 2026-11-24T13:27:11.170Z`, `dueDate 2026-12-01T13:27:11.170Z` → `isExactlySevenDays true`.

![EV-TH017-01B — UAT-EF-01B, 2026-11-24 20:27:34 ICT: Custodian Triage and Checkout Desk with the checkout confirmation and Active Loans Monitor (3). Manual.](../figures/ui/EV-TH017-01B.jpg)

@include gen-json-01B.md

### B.4.7 `UAT-EF-06` — state and persistence across refresh, re-login and custodian monitor · EV-TH017-06A, EV-TH017-06B

* **Testers / time:** Kamonnat Seetakhai (steps 1–5) and Benyapha Rattanakhunodom (step 6) · 2026-11-24 20:32:58 ICT · manual UI + console.
* **Inputs:** the exact IDs from `UAT-EF-01`; `Ctrl+F5`; sign-out and fresh re-login as `BORROWER_FREE`; then the custodian *Active Loans Monitor*.
* **Expected:** `CPE-RPI-001` stays `CHECKED_OUT`; quota 2/3 (pending 0, active 2); the request shows `APPROVED`; the 7-day `ACTIVE` loan and the pre-seeded loan for `CPE-RPI-002` persist; the custodian monitor lists the loan.
* **Actual:** across initial load, hard refresh and re-login all of this held (`apiStatus APPROVED`, loan `ACTIVE`, 7 days, seeded `seed_loan_checked_out` intact, monitor *Active Loans (3)* lists `CPE-RPI-001`). The UI, however, listed both `APPROVED` requests under **"Pending Requests (2)"** with a static "Pending Approval" badge even though the API reported `pendingRequestsCount 0` — reported as **DEF-EF-02 (Minor)**. Verdict **PASS\***.

![EV-TH017-06A — UAT-EF-06, 2026-11-24 20:32:58 ICT: borrower My Requests after hard refresh and fresh re-login, with the console JSON (APPROVED request, ACTIVE loan, quota 2/3). Manual.](../figures/ui/EV-TH017-06A.jpg)

![EV-TH017-06B — UAT-EF-06 step 6: custodian Active Loans Monitor (3) showing the persisted CPE-RPI-001 loan, 24 Nov to 01 Dec 2026. Manual.](../figures/ui/EV-TH017-06B.jpg)

@include gen-json-06.md

## B.5 What the evidence demonstrates

| Lab 6 §3.2 expectation | Shown by |
| :--- | :--- |
| Normal journey clearly demonstrated | `UAT-EF-01A` + `UAT-EF-01B`: a borrower request becomes a custodian-approved loan; IDs, statuses, quota and 7-day due date verified (EV-TH017-01A, -01B) |
| Negative / access case clearly demonstrated | `UAT-EF-04` (EV-TH017-04): `401`/`403`, desk not mounted, no data disclosed; `UAT-EF-05` (EV-TH017-05): zero foreign records; `UAT-EF-02/03` (EV-TH017-02, -03): rejected operations |
| Rejected operations: rejection shown **and** protected state checked | EF-02: `stateUnchanged true`; EF-03: `inventoryUnchanged`, `historyUnchanged true`; EF-04: `dataDisclosed false`; EF-05: `leaked… 0` |
| Both students participated | B.1.1; Kamonnat executed EF-02, EF-03, EF-01A, EF-06 (1–5); Benyapha executed EF-04, EF-05, EF-01B, EF-06 (6) |
| Actual results not copied from expected | each case states the observed values (IDs, timestamps, status codes) separately from the expectation |
| Version recorded for every case | `8217beff` / `equipflow-00009-kns` (B.3) |

## B.6 Findings from this part

Two **minor** findings were observed and reported to TH-045_P2; no Critical or Major defect was found. Full reports and the outcome record are in Part C, section C.1 (**EV-C-03**).

| ID | Linked case | Severity | One-line summary |
| :--- | :--- | :---: | :--- |
| DEF-EF-01 | `UAT-EF-04` | Minor | Access is denied correctly but no unauthorized notice is shown, contrary to EquipFlow's UI-SPEC §3.1 |
| DEF-EF-02 | `UAT-EF-06` | Minor | Approved requests are listed under "Pending Requests" with a "Pending Approval" badge |

## B.7 Limits of this part

* EquipFlow's own acceptance decision for their release, and any fix they made after our report, are **not** claimed here.
* The two testers used different browsers on their own machines, so the screenshots differ in appearance (a bookmarks bar in EV-TH017-04 was cropped for privacy). The 24 November 2026 timestamps come from the sanitized console snapshots and our record, not from screenshot metadata.
* The case wording (inputs, expected results) is taken from EquipFlow's plan as recorded in our execution record; their plan file itself is not reproduced.
