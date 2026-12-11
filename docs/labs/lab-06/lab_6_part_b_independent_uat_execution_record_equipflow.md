# Part B: Independent User Acceptance Testing Execution Record (Partner System: EquipFlow)

* **Course:** CPE 334 Software Engineering — Lab 6 (Independent User Acceptance Testing and Defect Management)
* **Test Type:** **Manual** User-Facing UAT (supported by sanitized Browser DevTools Console API verification snippets)
* **UAT Plan Reference:** EquipFlow `UAT-PLAN-SPRINT-01` (v1.1.0, Sprint 1 Scope)

---

## 1. Assessed System, Team Identities & Release Metadata

| Attribute | Details |
| :--- | :--- |
| **Product Team (System Owner)** | **`TH-045_P2` (EquipFlow)** — Norawit Mahaprom (`67070501026`), Pawarisa Thongchua (`67070501032`) |
| **Independent UAT Team (Assessors)** | **`TH-017` (2 auan)** — Kamonnat Seetakai (`67070501001`), Benyapha Rattanakhunodom (`67070501030`) |
| **System Under Test** | EquipFlow — CPE Hardware Inventory & Borrowing System (Sprint 1 Scope: `F-01`–`F-04`) |
| **Assessed Live URL** | `https://equipflow-ddqo5fpv2a-as.a.run.app` |
| **Assessed Main Release Commit SHA** | `8217beff7d33b2fc7657c36824d4a22a0df6bb94` |
| **Active Cloud Run Revision** | `equipflow-00009-kns` (`100%` traffic) |
| **Sprint 1 Baseline Tag** | `v0.1.0-sprint1` (Commit: `e661a2090bf82c1bcef465d81a8513f0eb8be2cc`) |
| **Execution Date & Window** | Tuesday, 24 November 2026 (`19:52:33` – `20:54:40` ICT) |
| **Execution Run ID** | `R01` |
| **Created Live Record IDs (`R01`)** | Request ID: `cmwuq6uo10001s601j8qbjvk4` \| Loan ID: `cmwuqbdqb0003s601jm1zifq0` (Asset: `CPE-RPI-001`) |
| **Overall Execution Summary** | **6 / 6 UAT Cases PASSED** (`0` Failed, `0` Blocked) \| `0` Critical/Major Defects \| `2` Minor UI Findings (`DEF-EF-01`, `DEF-EF-02`, reported in Part C) |

> **Credential & Secret Hygiene Notice:** All UAT sessions used privately delivered synthetic test accounts (`BORROWER_FULL`, `BORROWER_FREE`, `CUSTODIAN_STAFF`). Zero plaintext passwords, JWT Bearer tokens, or `Authorization` headers are recorded in this document or in any captured evidence.

---

## 2. Pair Participation Summary (Lab 6 §3.2)

Both members of Team `TH-017` independently participated in manual UAT execution against EquipFlow's deployed Sprint 1 release:

| UAT Tester (`TH-017`) | Student ID | Executed Cases & Responsibilities |
| :--- | :---: | :--- |
| **Kamonnat Seetakai** | `67070501001` | `UAT-EF-02` (3/3 Quota Boundary), `UAT-EF-03` (Non-Available Equipment Rejection), `UAT-EF-01A` (Normal Journey — Borrower Auth & Reservation), `UAT-EF-06` Steps 1–5 (Borrower Refresh & Re-Login Persistence) |
| **Benyapha Rattanakhunodom** | `67070501030` | `UAT-EF-04` (Forbidden Role Guard), `UAT-EF-05` (Cross-Borrower Isolation & 2-Session Logout Revocation), `UAT-EF-01B` (Normal Journey — Custodian Checkout), `UAT-EF-06` Step 6 (Custodian Active Loans Monitor Persistence) |

---

## 3. Independent UAT Execution Record Table

All six agreed Sprint 1 UAT cases—covering all four mandatory Lab 6 categories (Normal Domain Journey, Business-Rule/Boundary, Forbidden Role/Ownership, and State/History/Persistence)—were executed manually on `https://equipflow-ddqo5fpv2a-as.a.run.app` (`equipflow-00009-kns`, commit `8217beff7d33b2fc7657c36824d4a22a0df6bb94`).

| Run Order & Case ID | Mandatory Category & Req / AC Ref | Tester (`TH-017`) | Timestamp (ICT) | Tested Version | Synthetic Inputs (`Run ID = R01`) | Actual Result Observed (UI & Sanitized API) | Verdict | Evidence ID |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :---: | :---: |
| **1st · `UAT-EF-02`** | **2A. Business-Rule / Boundary**<br>`BR-04` / `AC-REQ-03` (`UI-01-06`, `API-01-16`) | Kamonnat Seetakai (`67070501001`) | `2026-11-24 20:15:54` | `8217beff` / `equipflow-00009-kns` | Account: `BORROWER_FULL` (`3/3`)<br>Target: `CPE-RPI-001` (`seed_item_cpe_rpi_001`)<br>Note: `UAT-TH017-R01-QUOTA-BREACH` | On Catalog UI, `CPE-RPI-001` displayed `AVAILABLE` with disabled `Limit Reached (3/3)` button. `POST /api/v1/requests` returned `HTTP 400` (`EXCEEDS_ACTIVE_QUOTA`: `"Cannot submit request: active loans and requests combined cannot exceed 3."`). Quota stayed `3/3` (`pending: 2`, `active: 1`), `CPE-RPI-001` stayed `AVAILABLE`, and `stateUnchanged: true`. | **PASS** | `EV-TH017-02` |
| **2nd · `UAT-EF-03`** | **2B. Business-Rule / Boundary**<br>`BR-01` / `AC-REQ-02` (`UI-01-05`, `API-01-15`) | Kamonnat Seetakai (`67070501001`) | `2026-11-24 20:19:14` | `8217beff` / `equipflow-00009-kns` | Account: `BORROWER_FREE` (`1/3`)<br>API Targets: `CPE-LOG-001` (`MAINTENANCE`), `CPE-RPI-002` (`CHECKED_OUT`)<br>Notes: `UAT-TH017-R01-MAINT-REJECT`, `UAT-TH017-R01-CHECKEDOUT-REJECT` | All 5 non-available catalog cards rendered disabled action buttons (`Maintenance`, `Checked Out`, `Reserved`). Both `POST /api/v1/requests` calls returned `HTTP 400` (`ITEM_NOT_AVAILABLE`). Borrower quota remained `1/3` with `inventoryUnchanged: true` and `historyUnchanged: true`. | **PASS** | `EV-TH017-03` |
| **3rd · `UAT-EF-04`** | **3A. Forbidden Role Guard**<br>`FR-04`, `BR-03` / `AC-AUTH-06`, `AC-AUTH-07` (`API-01-08`–`09`, `E2E-01-03`) | Benyapha Rattanakhunodom (`67070501030`) | `2026-11-24 19:52:33` | `8217beff` / `equipflow-00009-kns` | Accounts: `BORROWER_FREE` & Anonymous<br>Path: `/custodian/desk`<br>Read-only API: `GET /api/v1/custodian/requests` | Direct navigation to `/custodian/desk` did not mount Custodian Desk (`custodianDeskMounted: false`); rendered `"Department Equipment Catalog"` instead with zero data disclosed. **Minor UI Finding (`DEF-EF-01`):** No unauthorized toast/banner rendered (`unauthorizedNoticeRendered: false`). API returned `401 UNAUTHENTICATED` (anonymous) and `403 FORBIDDEN_ROLE` (borrower), `dataDisclosed: false`. | **PASS\***<br>*(Minor: `DEF-EF-01`)* | `EV-TH017-04` |
| **4th · `UAT-EF-05`** | **3B. Ownership Isolation & Logout Revocation**<br>`FR-11`, `FR-03` / `AC-REQ-06`, `AC-AUTH-04`–`05` (`API-01-05`–`07`, `API-01-19`) | Benyapha Rattanakhunodom (`67070501030`) | `2026-11-24 20:54:40` | `8217beff` / `equipflow-00009-kns` | Account: `BORROWER_FREE`<br>Endpoints: `GET /api/v1/requests/my`, 2 disposable sessions (`Session A`, `Session B`), `POST /api/v1/auth/logout` | `GET /api/v1/requests/my` returned `HTTP 200` showing own records (`positiveOwnRecordPresent_CPE_RPI_002: true`, `ownLoanCount: 2`, `ownRequestCount: 2` post-EF01) with zero leak of `BORROWER_FULL` assets (`leakedBorrowerFullAssetCount: 0`, `leakedBorrowerFullRecordIdCount: 0`, `isolationPassed: true`). Logging out Session A (`200`) revoked A (`401 TOKEN_REVOKED`) while concurrent Session B remained `200`, then Session B logged out cleanly (`200` → `401`). | **PASS** | `EV-TH017-05` |
| **5th (Part 1) · `UAT-EF-01A`** | **1. Normal Domain Journey (Borrower Auth & Request)**<br>`FR-01`–`02`, `FR-05`–`06`, `FR-09`, `BR-01` / `AC-AUTH-01`–`03`, `AC-CAT-01`–`02`, `AC-REQ-01` | Kamonnat Seetakai (`67070501001`) | `2026-11-24 20:24:48` | `8217beff` / `equipflow-00009-kns` | Wrong pwd: `WrongPassword999!`<br>Valid: `BORROWER_FREE`<br>Target: `CPE-RPI-001`<br>Note: `UAT-TH017-R01-REQ: Raspberry Pi 4B embedded lab verification` | Wrong password rejected; valid `BORROWER_FREE` login (`67070501002`) and detail modal (`RPI4-4GB-001`) succeeded. Submitting borrow request created `createdRequestId: "cmwuq6uo10001s601j8qbjvk4"` (`PENDING`), displayed green confirmation banner, transitioned `CPE-RPI-001` to `RESERVED`, and updated quota to `2/3` (`pending: 1`, `active: 1`). | **PASS** | `EV-TH017-01A` |
| **5th (Part 2) · `UAT-EF-01B`** | **1. Normal Domain Journey (Custodian Checkout)**<br>`FR-13`–`14`, `BR-05`, `BR-08` / `AC-CHK-01`–`04` (`E2E-01-01`) | Benyapha Rattanakhunodom (`67070501030`) | `2026-11-24 20:27:34` | `8217beff` / `equipflow-00009-kns` | Account: `CUSTODIAN_STAFF`<br>Request: `cmwuq6uo10001s601j8qbjvk4` on `CPE-RPI-001`<br>Note: `UAT-TH017-R01-CHK: Verified student ID 67070501002; handed over CPE-RPI-001.` | Checkout removed request from pending queue (`stillInPendingQueueCount: 0`), transitioned `CPE-RPI-001` to `CHECKED_OUT`, and created single `ACTIVE` loan `cmwuqbdqb0003s601jm1zifq0` attributed to `CPE Lab Custodian` (`STAFF-001`) with `checkedOutAt: 2026-11-24T13:27:11.170Z` and `dueDate: 2026-12-01T13:27:11.170Z` (`604800000` ms, `isExactlySevenDays: true`). | **PASS** | `EV-TH017-01B` |
| **6th · `UAT-EF-06`** | **4. State, History & Persistence**<br>`FR-10`, `BR-05`, `BR-08` / `AC-REQ-05`, `AC-CHK-03`–`04` (`API-01-18`, `UI-01-07`) | Kamonnat Seetakai *(Steps 1–5)* & Benyapha Rattanakhunodom *(Step 6)* | `2026-11-24 20:32:58` | `8217beff` / `equipflow-00009-kns` | Accounts: `BORROWER_FREE` (`Ctrl+F5` + Sign Out & Re-Login) & `CUSTODIAN_STAFF`<br>Chained IDs: `cmwuq6uo10001s601j8qbjvk4`, `cmwuqbdqb0003s601jm1zifq0` | Across initial load, hard refresh (`Ctrl+F5`), and fresh re-login: `CPE-RPI-001` stayed `CHECKED_OUT`, quota `2/3` (`pending: 0`, `active: 2`), request `cmwuq6uo10001s601j8qbjvk4` persisted with `apiStatus: "APPROVED"`, loan `cmwuqbdqb0003s601jm1zifq0` (`ACTIVE`, 7 days) and pre-seeded `seed_loan_checked_out` (`CPE-RPI-002`, `12 Nov` → `19 Nov 2026`) persisted. Custodian `Active Loans Monitor (3)` persisted `CPE-RPI-001`. **Minor UI Finding (`DEF-EF-02`):** Approved requests rendered under `"Pending Requests (2)"` with static `"⏳ Pending Approval"` badge. | **PASS\***<br>*(Minor: `DEF-EF-02`)* | `EV-TH017-06A`, `EV-TH017-06B` |

> **Note on `PASS*`:** Core security, authorization, business-rule enforcement, and backend database persistence passed 100%, while two Minor UI contract discrepancies (`DEF-EF-01`, `DEF-EF-02`) were observed and formally logged in Part C.

---

## 4. Detailed Evidence & Sanitized Console Outputs

### 4.1 `EV-TH017-02` — `UAT-EF-02`: Combined Active Borrowing Quota Limit (`3 / 3`) Enforcement

* **Test Mode:** Manual UI inspection + sanitized DevTools Console API check
* **Tester:** Kamonnat Seetakai (`TH-017` · `67070501001`)
* **Timestamp:** `2026-11-24T20:15:54+07:00`
* **Tested Version:** Commit `8217beff7d33b2fc7657c36824d4a22a0df6bb94` | Revision `equipflow-00009-kns`
* **Action & Expected vs. Actual:** Signed in as `BORROWER_FULL` (`3/3` active quota) and attempted to request `AVAILABLE` item `CPE-RPI-001`. Expected disabled UI button `Limit Reached (3/3)` and `HTTP 400 EXCEEDS_ACTIVE_QUOTA` with no state change. Observed exact UI button state, `HTTP 400 EXCEEDS_ACTIVE_QUOTA`, and `stateUnchanged: true`.
* **Screenshot Evidence Ref:** `EV-TH017-02` (UI showing `CPE-RPI-001` `AVAILABLE` with disabled `Limit Reached (3/3)` button + DevTools Console JSON + live URL bar).

```json
{
  "caseId": "UAT-EF-02",
  "capturedAtIct": "2026-11-24T20:15:54+07:00",
  "targetAssetTag": "CPE-RPI-001",
  "before": {
    "assetStatus": "AVAILABLE",
    "activeQuota": 3,
    "pendingRequestsCount": 2,
    "activeLoansCount": 1,
    "requestIds": [
      "cmwnl9ftz0001s601wk54wtfz",
      "cmwns2yog0001s6014rng8e68",
      "cmwqdf5ji0001s60101l4203z"
    ]
  },
  "attempt": {
    "httpStatus": 400,
    "errorCode": "EXCEEDS_ACTIVE_QUOTA",
    "errorMessage": "Cannot submit request: active loans and requests combined cannot exceed 3."
  },
  "after": {
    "assetStatus": "AVAILABLE",
    "activeQuota": 3,
    "pendingRequestsCount": 2,
    "activeLoansCount": 1,
    "requestIds": [
      "cmwnl9ftz0001s601wk54wtfz",
      "cmwns2yog0001s6014rng8e68",
      "cmwqdf5ji0001s60101l4203z"
    ]
  },
  "stateUnchanged": true
}
```

---

### 4.2 `EV-TH017-03` — `UAT-EF-03`: Non-Available Equipment Rejection (`MAINTENANCE`, `CHECKED_OUT`, `RESERVED`)

* **Test Mode:** Manual UI inspection + sanitized DevTools Console API check
* **Tester:** Kamonnat Seetakai (`TH-017` · `67070501001`)
* **Timestamp:** `2026-11-24T20:19:14+07:00`
* **Tested Version:** Commit `8217beff7d33b2fc7657c36824d4a22a0df6bb94` | Revision `equipflow-00009-kns`
* **Action & Expected vs. Actual:** Signed in as `BORROWER_FREE` (`1/3`) and attempted to request `CPE-LOG-001` (`MAINTENANCE`) and `CPE-RPI-002` (`CHECKED_OUT`). Expected disabled UI buttons on all non-available items and `HTTP 400 ITEM_NOT_AVAILABLE` with unchanged inventory/history. Observed all 5 non-available buttons disabled, both API calls returning `400 ITEM_NOT_AVAILABLE`, and `inventoryUnchanged: true` / `historyUnchanged: true`.
* **Screenshot Evidence Ref:** `EV-TH017-03` (Catalog cards with disabled `Maintenance` / `Checked Out` / `Reserved` buttons + DevTools Console JSON + live URL bar).

```json
{
  "caseId": "UAT-EF-03",
  "capturedAtIct": "2026-11-24T20:19:14+07:00",
  "borrowerQuotaBefore": 1,
  "maintenanceAttempt": {
    "assetTag": "CPE-LOG-001",
    "httpStatus": 400,
    "errorCode": "ITEM_NOT_AVAILABLE",
    "errorMessage": "Equipment item CPE-LOG-001 is already reserved or checked out."
  },
  "checkedOutAttempt": {
    "assetTag": "CPE-RPI-002",
    "httpStatus": 400,
    "errorCode": "ITEM_NOT_AVAILABLE",
    "errorMessage": "Equipment item CPE-RPI-002 is already reserved or checked out."
  },
  "borrowerQuotaAfter": 1,
  "inventoryUnchanged": true,
  "historyUnchanged": true
}
```

---

### 4.3 `EV-TH017-04` — `UAT-EF-04`: Forbidden Role Guard (`/custodian/desk` & Read-Only Queue Endpoint)

* **Test Mode:** Manual browser navigation + sanitized DevTools Console API check
* **Tester:** Benyapha Rattanakhunodom (`TH-017` · `67070501030`)
* **Timestamp:** `2026-11-24T19:52:33+07:00`
* **Tested Version:** Commit `8217beff7d33b2fc7657c36824d4a22a0df6bb94` | Revision `equipflow-00009-kns`
* **Action & Expected vs. Actual:** Navigated directly to `/custodian/desk` while signed in as `BORROWER_FREE` and called `GET /api/v1/custodian/requests` anonymously and with `BORROWER_FREE` credentials. Expected Custodian Desk not mounted, zero data disclosed, `401 UNAUTHENTICATED` (anon), `403 FORBIDDEN_ROLE` (borrower), and unauthorized notice per `UI-SPEC` §3.1. Observed strict access denial (`custodianDeskMounted: false`, `401`/`403`, `dataDisclosed: false`), while `unauthorizedNoticeRendered: false` was recorded as Minor Defect `DEF-EF-01`.
* **Screenshot Evidence Ref:** `EV-TH017-04` (URL bar at `/custodian/desk` rendering Borrower Catalog without toast + DevTools Console JSON).

```json
{
  "caseId": "UAT-EF-04",
  "capturedAtIct": "2026-11-24T19:52:33+07:00",
  "browserPath": "/custodian/desk",
  "uiObservations": {
    "custodianDeskMounted": false,
    "renderedHeading": "Department Equipment Catalog",
    "unauthorizedNoticeRendered": false,
    "contractDiscrepancyNote": "UI-SPEC 3.1 / STS E2E-01-03 specify an unauthorized redirect notice; released App.tsx renders Borrower Catalog by role without a toast notice."
  },
  "unauthenticatedGetQueue": {
    "httpStatus": 401,
    "errorCode": "UNAUTHENTICATED",
    "dataDisclosed": false
  },
  "borrowerGetQueue": {
    "httpStatus": 403,
    "errorCode": "FORBIDDEN_ROLE",
    "errorMessage": "Access denied for role BORROWER",
    "dataDisclosed": false
  }
}
```

---

### 4.4 `EV-TH017-05` — `UAT-EF-05`: Cross-Borrower Data Isolation (`FR-11`) & 2-Session Logout Revocation (`FR-03`)

* **Test Mode:** Manual UI inspection (`My Requests`) + sanitized DevTools Console 2-session verification
* **Tester:** Benyapha Rattanakhunodom (`TH-017` · `67070501030`)
* **Timestamp:** `2026-11-24T20:54:40+07:00`
* **Tested Version:** Commit `8217beff7d33b2fc7657c36824d4a22a0df6bb94` | Revision `equipflow-00009-kns`
* **Action & Expected vs. Actual:** Checked `My Requests` and `GET /api/v1/requests/my` as `BORROWER_FREE`, then created two concurrent sessions (`Session A`, `Session B`), logged out `Session A`, verified `Session A` revocation vs. `Session B` survival, and cleaned up `Session B`. Expected `isolationPassed: true` (zero leak of `BORROWER_FULL` records), `Session A` → `401 TOKEN_REVOKED`, `Session B` → `200` until logged out (`401`). All assertions matched exactly.
* **Screenshot Evidence Ref:** `EV-TH017-05` (`My Requests` view as `BORROWER_FREE` + DevTools Console JSON + live URL bar).

```json
{
  "caseId": "UAT-EF-05",
  "capturedAtIct": "2026-11-24T20:54:40+07:00",
  "ownershipIsolation_FR11": {
    "httpStatus": 200,
    "positiveOwnRecordPresent_CPE_RPI_002": true,
    "ownLoanCount": 2,
    "ownRequestCount": 2,
    "checkedAgainstBorrowerFullAssets": [
      "CPE-OSC-001",
      "CPE-OSC-002",
      "CPE-FPG-001"
    ],
    "leakedBorrowerFullAssetCount": 0,
    "leakedBorrowerFullRecordIdCount": 0,
    "isolationPassed": true
  },
  "perSessionRevocation_FR03": {
    "sessionA_beforeLogoutStatus": 200,
    "sessionB_beforeLogoutStatus": 200,
    "sessionA_logoutStatus": 200,
    "sessionA_afterLogoutStatus": 401,
    "sessionA_afterLogoutErrorCode": "TOKEN_REVOKED",
    "sessionA_afterLogoutErrorMessage": "Token has been revoked",
    "sessionB_concurrentWhileARevokedStatus": 200,
    "sessionB_cleanupLogoutStatus": 200,
    "sessionB_afterCleanupStatus": 401
  }
}
```

---

### 4.5 `EV-TH017-01A` — `UAT-EF-01` (Part 1): Normal Domain Journey — Borrower Auth & Reservation of `CPE-RPI-001`

* **Test Mode:** Manual UI journey + sanitized DevTools Console checkpoint snapshot
* **Tester:** Kamonnat Seetakai (`TH-017` · `67070501001`)
* **Timestamp:** `2026-11-24T20:24:48+07:00`
* **Tested Version:** Commit `8217beff7d33b2fc7657c36824d4a22a0df6bb94` | Revision `equipflow-00009-kns`
* **Action & Expected vs. Actual:** Tested invalid password rejection, signed in as `BORROWER_FREE`, inspected `CPE-RPI-001` details (`RPI4-4GB-001`), and submitted a borrow request with synthetic note `UAT-TH017-R01-REQ: Raspberry Pi 4B embedded lab verification`. Expected `PENDING` request, `RESERVED` item status, and quota `2/3`. Observed confirmation banner, `createdRequestId: "cmwuq6uo10001s601j8qbjvk4"`, `itemStatus: "RESERVED"`, and `activeQuota: 2` (`pendingRequestsCount: 1`, `activeLoansCount: 1`).
* **Screenshot Evidence Ref:** `EV-TH017-01A` (`CPE-RPI-001` modal showing `RESERVED` & green confirmation banner + DevTools Console JSON + live URL bar).

```json
{
  "checkpoint": "UAT-EF-01_STEP6_PRE_CHECKOUT",
  "capturedAtIct": "2026-11-24T20:24:48+07:00",
  "authMeRole": "BORROWER",
  "authMeStudentIdTag": "67070501002",
  "createdRequestId": "cmwuq6uo10001s601j8qbjvk4",
  "createdRequestStatus": "PENDING",
  "createdRequestNote": "UAT-TH017-R01-REQ: Raspberry Pi 4B embedded lab verification",
  "itemAssetTag": "CPE-RPI-001",
  "itemStatus": "RESERVED",
  "quotaAfterRequest": {
    "activeQuota": 2,
    "maxQuota": 3,
    "pendingRequestsCount": 1,
    "activeLoansCount": 1
  }
}
```

---

### 4.6 `EV-TH017-01B` — `UAT-EF-01` (Part 2): Normal Domain Journey — Custodian Physical Checkout

* **Test Mode:** Manual UI journey + sanitized DevTools Console checkpoint snapshot
* **Tester:** Benyapha Rattanakhunodom (`TH-017` · `67070501030`)
* **Timestamp:** `2026-11-24T20:27:34+07:00`
* **Tested Version:** Commit `8217beff7d33b2fc7657c36824d4a22a0df6bb94` | Revision `equipflow-00009-kns`
* **Action & Expected vs. Actual:** Signed in as `CUSTODIAN_STAFF`, located `Student Borrower Two`'s `CPE-RPI-001` request in `Pending Requests`, and executed `Approve & Checkout` with staff note `UAT-TH017-R01-CHK: Verified student ID 67070501002; handed over CPE-RPI-001.`. Expected request removed from pending queue, item status `CHECKED_OUT`, single `ACTIVE` loan attributed to `STAFF-001`, and exact 7-day `dueDate` (`604800000` ms). Observed `stillInPendingQueueCount: 0`, `createdLoanId: "cmwuqbdqb0003s601jm1zifq0"`, `itemStatusAfterCheckout: "CHECKED_OUT"`, `accountableCustodianStaffId: "STAFF-001"`, and `isExactlySevenDays: true`.
* **Screenshot Evidence Ref:** `EV-TH017-01B` (`Custodian Triage & Checkout Desk` showing `"Checkout recorded for CPE-RPI-001."` & `Active Loans Monitor (3)` + DevTools Console JSON + live URL bar).

```json
{
  "checkpoint": "UAT-EF-01_STEP11_POST_CHECKOUT",
  "capturedAtIct": "2026-11-24T20:27:34+07:00",
  "linkedRequestId": null,
  "stillInPendingQueueCount": 0,
  "activeLoanCountForAsset": 1,
  "createdLoanId": "cmwuqbdqb0003s601jm1zifq0",
  "itemAssetTag": "CPE-RPI-001",
  "itemStatusAfterCheckout": "CHECKED_OUT",
  "borrowerStudentIdTag": "67070501002",
  "accountableCustodianName": "CPE Lab Custodian",
  "accountableCustodianStaffId": "STAFF-001",
  "checkedOutAt": "2026-11-24T13:27:11.170Z",
  "dueDate": "2026-12-01T13:27:11.170Z",
  "dueDateMinusCheckedOutAtMs": 604800000,
  "isExactlySevenDays": true
}
```

---

### 4.7 `EV-TH017-06A` & `EV-TH017-06B` — `UAT-EF-06`: State & History Persistence Across Refresh, Re-Login & Custodian Monitor

* **Test Mode:** Manual UI persistence checks (`Ctrl+F5`, sign-out/re-login, Custodian Desk recheck) + sanitized DevTools Console snapshot
* **Testers:** Kamonnat Seetakai (`67070501001`, Steps 1–5) & Benyapha Rattanakhunodom (`67070501030`, Step 6)
* **Timestamp:** `2026-11-24T20:32:58+07:00`
* **Tested Version:** Commit `8217beff7d33b2fc7657c36824d4a22a0df6bb94` | Revision `equipflow-00009-kns`
* **Action & Expected vs. Actual:** Verified chained IDs (`cmwuq6uo10001s601j8qbjvk4`, `cmwuqbdqb0003s601jm1zifq0`) across initial login, hard refresh (`Ctrl+F5`), fresh re-login as `BORROWER_FREE`, and `CUSTODIAN_STAFF` `Active Loans Monitor`. Expected `CPE-RPI-001` `CHECKED_OUT`, quota `2/3` (`pending: 0`, `active: 2`), `apiStatus: "APPROVED"` on request, `ACTIVE` 7-day loan, intact pre-seeded `CPE-RPI-002` loan, and Custodian Monitor persistence. All backend state and persistence checks passed; UI rendered both `APPROVED` requests under `"Pending Requests (2)"` with a static `"⏳ Pending Approval"` badge (logged as Minor Defect `DEF-EF-02`).
* **Screenshot Evidence Refs:**
  * `EV-TH017-06A` — Borrower `My Requests` after hard refresh & fresh re-login + DevTools Console JSON + live URL bar.
  * `EV-TH017-06B` — Custodian `Active Loans Monitor (3)` showing persisted `CPE-RPI-001` (`24 Nov 2026` → `01 Dec 2026`, `Student Borrower Two`, `CPE Lab Custodian`) alongside `CPE-RPI-002` and `CPE-OSC-001` + live URL bar.

```json
{
  "caseId": "UAT-EF-06",
  "capturedAtIct": "2026-11-24T20:32:58+07:00",
  "catalogItem_CPE_RPI_001_Status": "CHECKED_OUT",
  "quota": {
    "activeQuota": 2,
    "maxQuota": 3,
    "pendingRequestsCount": 0,
    "activeLoansCount": 2
  },
  "chainedUatRequest": {
    "id": "cmwuq6uo10001s601j8qbjvk4",
    "matchesEf01RequestId": true,
    "apiStatus": "APPROVED",
    "assetTag": "CPE-RPI-001",
    "requestNote": "UAT-TH017-R01-REQ: Raspberry Pi 4B embedded lab verification"
  },
  "chainedUatLoan": {
    "id": "cmwuqbdqb0003s601jm1zifq0",
    "matchesEf01LoanId": null,
    "apiStatus": "ACTIVE",
    "assetTag": "CPE-RPI-001",
    "checkedOutAt": "2026-11-24T13:27:11.170Z",
    "dueDate": "2026-12-01T13:27:11.170Z",
    "isSevenDayDuration": true
  },
  "preSeededLoan_CPE_RPI_002": {
    "id": "seed_loan_checked_out",
    "assetTag": "CPE-RPI-002",
    "checkedOutAt": "2026-11-12T00:00:00.000Z",
    "dueDate": "2026-11-19T00:00:00.000Z"
  },
  "uiHeadingsObserved": {
    "activeLoansHeading": "Active Loans (2)",
    "requestsSectionHeading": "Pending Requests (2)",
    "uiNote": "MyRequests.tsx renders all borrower requests (including apiStatus APPROVED) in the lower table with a static Pending Approval badge, while quota.pendingRequestsCount is 0."
  }
}
```

---

## 5. Summary of Minor Findings Cross-Referenced to Part C

No Critical or Major release-blocking defects were found during Part B execution. The following two Minor UI findings were formally reported to Product Team `TH-045_P2` in Part C:

| Finding ID | Linked UAT Case | Severity | Brief Summary | Evidence ID |
| :---: | :---: | :---: | :--- | :---: |
| **`DEF-EF-01`** | `UAT-EF-04` | Minor | Direct navigation to `/custodian/desk` as `BORROWER_FREE` enforces access denial (Custodian Desk unmounted, `403` API), but renders no unauthorized toast/banner notice per `UI-SPEC` §3.1. | `EV-TH017-04` |
| **`DEF-EF-02`** | `UAT-EF-06` | Minor | `My Requests` displays `APPROVED` requests under `"Pending Requests (2)"` with a static `"⏳ Pending Approval"` badge despite accurate API state (`apiStatus: "APPROVED"`, `pendingRequestsCount: 0`). | `EV-TH017-06A` |