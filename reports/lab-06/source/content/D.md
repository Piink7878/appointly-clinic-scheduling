> **Role in this part: Product Team (TH-017)**, with the **independent acceptance decision made by TH-045_P2** (D.7). Spec reference: Lab 6 §3.4 and §4.1 (Part D). Every claim below points at an evidence ID; where TH-045_P2 produced the evidence this is stated.

## D.1 The correction chain at a glance

| # | Step (Lab 6 §2 workflow) | What happened | Evidence |
| :-: | :--- | :--- | :--- |
| 1 | Defect report | TH-045_P2 reported DEF-AP-02, DEF-AP-03 (Major), DEF-AP-01 (Minor) on `6b73bfdb` — 24 Nov 2026 | EV-C-01 |
| 2 | Triage | Accepted both Majors as defects; DEF-AP-01 accepted as minor limitation (C.3) | EV-C-02, EV-D-01 |
| 3 | Issue + fix branch | Issue **#37** (`bug`, `lab6`), branch `fix/37-schedule-exception-validation` from `staging` `e87f840` | EV-D-01 |
| 4 | **RED** | New integration tests fail against the defective code: **1 passed / 3 failed** (commit `2d0dfab`) | EV-D-02 |
| 5 | **GREEN** | Fix commits `2375931` then `abfd142`; same test file now **7 passed / 0 failed** | EV-D-03, EV-D-05 |
| 6 | Regression | Server 25 files / **548** tests, client 10 files / **320** tests, lint + typecheck — all green | EV-D-04 |
| 7 | Review + CI + integration | PR **#38** into `staging`: teammate **CHANGES_REQUESTED** (race condition) → fixed → **APPROVED** → CI green → merged | EV-D-06, EV-D-25 |
| 8 | Reviewed release | Release PR **#39** `staging → main`: **APPROVED**, CI green, merged → `main` `10d4a3c6` | EV-D-07, EV-D-25 |
| 9 | Deployment | *Deploy demo* #11 succeeded; Cloud Run revision **`s96ba5182-00006-x6z`** serving 100% | EV-D-08, EV-D-09 |
| 10 | Post-deploy checks | Pipeline smoke test passed; our own read-only smoke (health, public settings, HTML) `200` | EV-D-08, EV-D-26 |
| 11 | Production clean-up | Test rows created before the fix removed (D.6) | Part D plan Step 6 |
| 12 | **Independent retest** | TH-045_P2 retested on the corrected revision: 14 captures, all PASS | EV-D-10 … EV-D-24 |
| 13 | **Decision** | **Accepted with explicitly documented minor limitations** — 27 Nov 2026 | EV-D-10 |

## D.2 The defects and their root cause

| ID | Where | Defective behaviour on `6b73bfdb` | Root cause (from the code) |
| :--- | :--- | :--- | :--- |
| DEF-AP-02 | `POST /api/v1/doctors/me/exceptions` and the mirrored `POST /api/v1/admin/doctors/:doctorId/exceptions` | A second full-day `HOLIDAY` on the same date, or a partial-day window on a date that already has a full-day exception, returned `201 Created` | `ScheduleService.createException()` validated only the *shape* of one exception, then inserted unconditionally; there was no check against the doctor's existing rows for that date |
| DEF-AP-03 | same endpoints | `exceptionDate: "2020-01-01"` returned `201 Created` and appeared on `/doctor/schedule` | `validateException()` checked that the string was a real calendar date but never compared it with today in `Asia/Bangkok`; only the HTML date picker stopped past dates |
| DEF-AP-01 | client session handling | `401` after idle expiry, no silent refresh or redirect | **Not fixed** (known limitation, C.4) |

Both endpoints call the **same** service method, so one change protects the doctor and the administrator route; no controller change was needed.

## D.3 RED — a meaningful test that fails on the defective code (EV-D-02)

**What the tests assert.** The new file `server/tests/sprint-1/integration/schedule-exception-defects.test.ts` logs in as the seeded doctor through the real Express app (Supertest, real PostgreSQL), creates a first exception, then submits the conflicting second one and asserts the **HTTP status and the error code**; a fourth test (two non-overlapping partials must both succeed) is a *guard against over-blocking* and passes from the start. Excerpt of the RED commit:

@include gen-test-excerpt.md

**Command, version and result** (`red-test.log`, run on 2026-11-26 01:52 ICT; base `staging` `e87f840`, test commit `2d0dfab`; **no fix applied**):

```text
cd server && npx vitest run --reporter=verbose tests/sprint-1/integration/schedule-exception-defects.test.ts
Test Files  1 failed (1)
Tests       3 failed | 1 passed (4)         exit code 1
```

@include gen-red-log.md

Why this is a real RED and not a broken test: the three failures are **assertion** failures with the exact symptom the partner reported (`expected 201 to be 409`, `expected 201 to be 400`), not syntax errors, timeouts or database connection errors; the guard test passes, proving the fixture and login work.

## D.4 GREEN — the fix, the same tests passing, and regression (EV-D-03, EV-D-04, EV-D-05)

### D.4.1 The code change

Only two production files changed (full diff in Appendix C; `git diff e87f840 10d4a3c`):

| File | Change |
| :--- | :--- |
| `server/src/modules/schedules/scheduleValidator.ts` | `validateException()` now captures the normalized date and rejects `dateStr < toBangkokDateString(new Date())` with `400 VALIDATION_ERROR` (*"… is in the past. Only today or future dates are allowed."*); **today is allowed** |
| `server/src/modules/schedules/service.ts` | `createException()` runs the new `assertNoExceptionConflict()` **inside a `Serializable` transaction** with up to 4 retries on Prisma `P2034`; full-day vs anything on the same date → `409 SCHEDULE_EXCEPTION_CONFLICT`; two partial windows conflict only if they strictly overlap (`inStart < eEnd && eStart < inEnd`, so back-to-back windows such as `09:00–12:00` / `12:00–15:00` are allowed) |
| `server/tests/sprint-1/integration/timezone-handling.test.ts` (test only) | deletes each created `2099-12-25` exception between `it.each` iterations, because three consecutive cases for the same doctor/date now correctly hit the new `409` |

```diff
@@ validateException()
-  if (parseClinicCalendarDate(exception.exceptionDate) === null) {
+  const dateStr = parseClinicCalendarDate(exception.exceptionDate);
+  if (dateStr === null) {
@@
+  // DEF-AP-03: Reject past dates compared against today in clinic timezone (Asia/Bangkok)
+  const todayStr = toBangkokDateString(new Date());
+  if (dateStr < todayStr) {
+    throw AppError.badRequest(`exceptionDate "${dateStr}" is in the past. Only today or future dates are allowed.`, 'VALIDATION_ERROR');
+  }
```

```diff
@@ createException()  (service.ts)
+  await this.assertNoExceptionConflict(tx, doctorId, parsedDate, dateStr, input);   // inside the transaction
+  ...
+  { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }                   // + retry loop on P2034
@@ assertNoExceptionConflict()
+  if (incomingIsFullDay || hasFullDayConflict) throw AppError.conflict(..., 'SCHEDULE_EXCEPTION_CONFLICT');
+  return inStart < eEnd && eStart < inEnd;            // strict overlap; adjacent windows are accepted
```

### D.4.2 Why there are two fix commits and 4 → 7 tests

The first fix (`2375931`, 01:58) made the original four tests pass. During review the teammate pointed out that the check-then-insert was not safe for concurrent requests (D.5). The second commit (`abfd142`, 21:05) wrapped the check and the insert in one `Serializable` transaction with retry, **and** added three tests: overlapping partial windows, and two *concurrent* requests (full-day and overlapping partial) that must yield exactly one `201` and one `409`. The `GREEN` evidence below is for the final test file (**7 tests**); the separate pass-count of the first four tests alone (PR #38's first description said "4 passed") was not preserved as a distinct log because the same file was extended in place. The difference between 4 and 7 is therefore *added coverage*, not a changed test.

```ts
// concurrency test added after review (excerpt, abfd142)
const [resA, resB] = await Promise.all([ postException(payload), postException(payload) ]);
expect([resA.status, resB.status].sort()).toEqual([201, 409]);   // exactly one wins
expect(countAfter - countBefore).toBe(1);                         // exactly one row stored
```

### D.4.3 GREEN result (`green-test.log`, 2026-11-26 21:03:21 ICT, final test file)

```text
cd server && npx vitest run --reporter=verbose tests/sprint-1/integration/schedule-exception-defects.test.ts
Test Files  1 passed (1)
Tests       7 passed (7)         exit code 0
```

@include gen-green-log.md

### D.4.4 Regression (`regression-summary.log`)

| Suite | Command | Result |
| :--- | :--- | :--- |
| Server lint + typecheck | `cd server && npm run lint` (`eslint . && tsc -p tsconfig.lint.json`) | exit 0 |
| Server tests | `cd server && npm test` | **25 files, 548 passed / 0 failed / 0 skipped** |
| Client tests | `cd client && npm test` | **10 files, 320 passed / 0 failed / 0 skipped** |

(PR #38's first description quoted 545 server tests; the three additional tests of the review hardening bring it to 548 in the final release.)

@include gen-regress-log.md

## D.5 Review, CI, release and deployment

### D.5.1 Branch, issue, PRs (EV-D-01, EV-D-06, EV-D-07)

| Item | Detail |
| :--- | :--- |
| Issue **#37** | "fix: reject duplicate/overlapping and past-date schedule exceptions (DEF-AP-02, DEF-AP-03)"; labels `bug`, `lab6`; opened 2026-11-26 01:51 ICT; **closed** `completed` by the release; DEF-AP-01 recorded as a deferred minor limitation |
| Branch | `fix/37-schedule-exception-validation` (from `staging`) |
| **PR #38** → `staging` | author `Piink7878`; opened 2026-11-26 01:59 ICT ("Part of #37"); merged 21:47 ICT as `a56bc28` by `Kamonnatt23` |
| **PR #39** → `main` | "release: schedule exception validation fixes (DEF-AP-02, DEF-AP-03)", "Closes #37"; opened 22:04 ICT; merged 22:41 ICT as `10d4a3c6` |

### D.5.2 Substantive teammate review of PR #38 (EV-D-06)

The reviewer is the second team member (GitHub `Kamonnatt23`, a different person from the author). The first review, **2026-11-26 17:59 ICT, `CHANGES_REQUESTED`**, was written in Thai (the original is on the PR page on GitHub); our English translation follows.

> **Review (translated).** I reviewed this PR. Overall the fixes for DEF-AP-02 and DEF-AP-03 meet the goal — both preventing duplicate or overlapping schedule exceptions and preventing exceptions on dates that have passed — and CI, backend tests, frontend tests and the Docker build pass according to the attached results. But I found points to consider:
> 1. **Race condition in DEF-AP-02.** `createException()` checks existing exceptions before inserting but has no lock or protection against concurrent requests. If two requests create an exception for the same doctor on the same day at the same time, both may pass the check and both insert, leaving duplicate or overlapping data. I recommend a database lock or a `Serializable` transaction with retry handling, plus an integration test for concurrent requests.
> 2. **Test cleanup.** `cleanTestDateExceptions()` deletes the primary doctor's exceptions for fixed dates without limiting itself to what the test created, which may remove existing data from the test database. Keep the IDs of created records and delete only those.
> 3. **Test coverage.** No test directly covers two partial-day exceptions with overlapping time ranges; I recommend adding one to prove the overlap validation.
>
> Overall the PR fixes the problem precisely and has good test results, but I consider the race condition important because the system could still create conflicting data under concurrent use, so I would like it examined and fixed first.

| Review point | How the author resolved it (commit `abfd142`) |
| :--- | :--- |
| 1 Race condition | conflict check and insert in one `Serializable` transaction with `P2034` retry; two new concurrent-request tests |
| 2 Test cleanup | `cleanTestDateExceptions()` removed; `afterAll` deletes only `createdExceptionIds` |
| 3 Overlapping partials | new test "rejects partial 11:00–14:00 overlapping existing 09:00–12:00 … 409" |

The second review of the updated head `d394897` was **`APPROVED`** at **21:44 ICT**; the PR was merged three minutes later. The release PR #39 was reviewed on head `c037faf` (**APPROVED**, 22:40 ICT): *"Reviewed the changes in this commit. The Lab 06 documentation updates have been checked and passed. The checklist status, Staging PR reference, Release PR #39 reference, and Issue #37 linkage have been updated correctly. No issues found in the documentation changes. Passed."*

### D.5.3 CI runs for the chain (EV-D-25, GitHub check-runs API)

| Commit | Check | Result | Start → finish (ICT) |
| :--- | :--- | :---: | :--- |
| `8f6899c` (PR #38 first head) | `test-and-docker` | success | 2026-11-26 02:00 → 02:02 |
| `d394897` (PR #38 final head) | `test-and-docker` | success | 21:05:56 → 21:07:36 |
| `c037faf` (PR #39 head) | `test-and-docker` | success | 22:05:17 → 22:07:10 |
| `10d4a3c6` (`main`, release) | `test / test-and-docker` | success | 22:41:18 → 22:43:04 |
| `10d4a3c6` (`main`, release) | `deploy` | success | 22:43:08 → 22:45:06 |

### D.5.4 Deployment and post-deployment checks

![EV-D-08 — GitHub Actions "Deploy demo" run #11 for "Merge pull request #39 from Piink7878/staging": jobs test and deploy succeeded; commit image tag 10d4a3c664b6461c2ecb2a5b7b0591ab4fed1d4f; smoke test passed (health, readiness/DB, HTML, categories). Pushed by Kamonnatt23 to main. Manual capture of an automated run.](../figures/evidence/EV-D-08-deploy-ci-run11.jpg)

![EV-D-09 — Google Cloud Run service s96ba5182, Revision History: revision s96ba5182-00006-x6z receives 100% of traffic ("deployed 1 hour ago"); previous revision s96ba5182-00005-ch9 (the one first tested) now at 0%. Manual capture 2026-11-26 23:54 ICT.](../figures/evidence/EV-D-09-cloud-run-revision.jpg)

The pipeline's built-in smoke test (health, readiness/DB, HTML, categories) passed (EV-D-08). We also ran a **read-only** check ourselves after the deployment (EV-D-26): this is a *Product Team* sanity check, **not independent UAT**, and it deliberately avoids login and writes.

@include gen-smoke-log.md

## D.6 Partner clean-up, notification and independent retest

**Production clean-up (Part D plan, step 6).** The exploratory UAT had left rows on the live system: the invalid `2020-01-01` "Past date edge test" exception, a duplicate full-day `2026-12-31` holiday and an overlapping `13:00–17:00` row. We removed them through the administrator *Schedules* page, kept one valid `2026-12-31` holiday, and confirmed both doctors still show *Active* on `/admin/doctors`.

**Notification.** TH-045_P2 was given the production URL `https://s96ba5182-4d7hbszvwq-as.a.run.app`, the new revision `s96ba5182-00006-x6z`, the expected new behaviour for DEF-AP-02 (`409 SCHEDULE_EXCEPTION_CONFLICT`) and DEF-AP-03 (`400 VALIDATION_ERROR`), and the status of DEF-AP-01 as a known minor limitation. The failing cases to re-run are the reproduction steps in their own report (EV-C-01: `UAT-AP-09` / `UAT-AP-06`).

**Retest outcomes recorded by TH-045_P2 on `10d4a3c6` / `s96ba5182-00006-x6z`** (27 November 2026, 01:27–03:15 ICT and 18:27–18:32 ICT; 14 sanitized captures; *independent evidence, produced by TH-045_P2*):

| What was retested | Result | Capture |
| :--- | :---: | :--- |
| **DEF-AP-02 Path A** duplicate full-day `HOLIDAY` on `2026-12-31` → `409 SCHEDULE_EXCEPTION_CONFLICT` + UI alert | PASS | EV-D-11 |
| **DEF-AP-02 Path B** overlapping `13:00–17:00` on the same date → `409` | PASS | EV-D-12 |
| DEF-AP-02 extended edges (`2027-01-15`, `2027-01-18`): partial-over-partial `409`, full-day-over-partial `409`; disjoint (`13:00–18:07`) and adjacent (`12:00–15:00`) `201` | PASS | EV-D-18, EV-D-19 |
| **DEF-AP-03** `2020-01-01` → `400 VALIDATION_ERROR` | PASS | EV-D-13 |
| DEF-AP-03 boundary: yesterday `2026-11-26` `400`; today `2026-11-27` `201` (then deleted) | PASS | EV-D-14, EV-D-19 |
| `UAT-AP-06` sanity: holiday `2027-01-20` created and deleted | PASS | EV-D-15, EV-D-16 |
| Partial-over-partial overlap (`11:00–14:00` over `09:00–12:00`) rejected with UI alert and `409`; only one partial persisted | PASS | EV-D-17 |
| `UAT-AP-02` overlap `422` with `scheduleUnchanged: true`; service `481` min `400` with `serviceCountUnchanged: true` | PASS | EV-D-19, EV-D-24 |
| `UAT-AP-03` inactive login `403`; `/admin/doctors` → `/unauthorized`; `GET /admin/patients` `403`; clinic settings unchanged | PASS | EV-D-20, EV-D-21, EV-D-22 |
| `UAT-AP-05` positive assignment (Dr. Somchai Prasert Lead ↔ Consultation) `201`, directory filter, unassign `200` | PASS | EV-D-24 |
| `UAT-AP-07` (exploratory): blank name `400`, future date of birth `400`, positive profile round-trip `200` + restore | PASS | EV-D-22, EV-D-23 |
| F-007 invalid IANA timezone `Mars/Phobos` → `400 VALIDATION_ERROR` | PASS | EV-D-24 |

The captures follow. They are reproduced exactly as received from TH-045_P2 (downscaled; browser chrome is theirs) and carry the partner's wording in their own console output.

![EV-D-11 — Retest DEF-AP-02 Path A, TH-045_P2, s96ba5182-00006-x6z, 2026-11-27: POST /doctors/me/exceptions 409 (Conflict); UI alert "A schedule exception already exists for 2026-12-31. Remove the existing exception before adding a new one." Manual.](../figures/partner/EV-D-11.jpg)

![EV-D-12 — Retest DEF-AP-02 Path B: partial 01:00 PM–05:00 PM on 12/31/2026 → 409 and the same alert; the single full-day row remains. Manual.](../figures/partner/EV-D-12.jpg)

![EV-D-13 — Retest DEF-AP-03: console fetch with exceptionDate 2020-01-01 → "Retest DEF-AP-03 Status: 400", success:false. Manual.](../figures/partner/EV-D-13.jpg)

![EV-D-14 — DEF-AP-03 boundary: exceptionDate 2026-11-26 (yesterday in Asia/Bangkok) → "Yesterday Edge Status: 400". Manual.](../figures/partner/EV-D-14.jpg)

![EV-D-15 — UAT-AP-06 sanity: "Holiday added for Wed, 20 Jan 2027." with the holiday listed. Manual.](../figures/partner/EV-D-15.jpg)

![EV-D-16 — UAT-AP-06 sanity clean-up: banner "Holiday on Wed, 20 Jan 2027 removed."; only the 31 Dec 2026 holiday remains. Manual.](../figures/partner/EV-D-16.jpg)

![EV-D-17 — Partial-over-partial check on 2027-01-15: alert "The exception window 11:00–14:00 on 2027-01-15 overlaps an existing exception.", console 409, and only the 09:00–12:00 break plus the 31 Dec holiday are listed. Manual.](../figures/partner/EV-D-17.jpg)

![EV-D-18 — Non-overlapping partials accepted ("Break added for Fri, 15 Jan 2027"; 09:00–12:00 and 13:00–18:07 listed) while an overlapping attempt returns 409 in the console. Manual.](../figures/partner/EV-D-18.jpg)

![EV-D-19 — Closure run, 2026-11-27 18:31:15 ICT: console JSON with UAT-AP-02 overlap 422 INVALID_SCHEDULE_WINDOW (scheduleUnchanged true), duplicate full-day 409, yesterday 400 VALIDATION_ERROR, today 201, reverse full-day-over-partial 409, adjacent 12:00 201. Manual with console script.](../figures/partner/EV-D-19.jpg)

![EV-D-20 — Closure UAT-AP-03: inactive@appointly.local sign-in → 403 Forbidden, alert "Account Suspended: Your account is currently inactive." (password masked in the field). Response date 27 Nov 2026 11:27:06 GMT = 18:27:06 ICT. Manual.](../figures/partner/EV-D-20.jpg)

![EV-D-21 — Closure UAT-AP-03 protect-state check: patient session PATCH /admin/settings → 403 Forbidden; clinic name before and after "Appointly Executive Care Centre", unchanged true. Manual.](../figures/partner/EV-D-21.jpg)

![EV-D-22 — Closure, 2026-11-27 18:28:50 ICT: /unauthorized "403 — Access Denied" for a PATIENT; GET /admin/patients 403 FORBIDDEN; PUT /patients/me blank name 400 and future date of birth 400; positive profile round-trip 200. Manual.](../figures/partner/EV-D-22.jpg)

![EV-D-23 — F-002 (UAT-AP-07): the profile form shows "Full name is required." and a date picker with future dates disabled; the console shows PUT /patients/me with a blank name → 400 and with date of birth 2030-01-01 → 400. Manual.](../figures/partner/EV-D-23.jpg)

![EV-D-24 — Closure, 2026-11-27 18:32:47 ICT: admin session — service durationMinutes 481 → 400 (serviceCountUnchanged true); positive assignment 201, appearsInFilteredDoctors true, unassign 200; invalid timezone Mars/Phobos → 400, timezoneAfter Asia/Bangkok. Manual.](../figures/partner/EV-D-24.jpg)

## D.7 Independent UAT acceptance decision (EV-D-10)

> Only the UAT Team may confirm acceptance. The decision below is **TH-045_P2's**, received from them; we reproduce it unchanged and add nothing to it.

| Field | Value |
| :--- | :--- |
| **Decision** | **Accepted with explicitly documented minor limitations** |
| Decided by (independent testers) | **Norawit Mahaprom (67070501026)** and **Pawarisa Thongchua (67070501032)**, Team TH-045_P2 (EquipFlow) |
| Tested release | Appointly Sprint 1 — Cloud Run revision **`s96ba5182-00006-x6z`**, `main` **`10d4a3c664b6461c2ecb2a5b7b0591ab4fed1d4f`**, URL `https://s96ba5182-4d7hbszvwq-as.a.run.app` |
| Date / time | 27 November 2026 — 01:27–03:15 ICT and 18:27–18:32 ICT |
| Condition / known limitation | **DEF-AP-01** (idle `access_token` expiry requiring manual re-authentication) |
| Defects closed by retest | DEF-AP-02, DEF-AP-03 — both PASS; no Critical or Major defect open |
| Earlier decision (for the record) | 24 Nov 2026 on `6b73bfdb`: **Not Accepted** (two Major defects) |

@include gen-retest.md

*(Reproduced verbatim from the file we received. The archive path in the last line refers to TH-045_P2's own repository; we hold the 14 capture files they sent, shown in D.6.)* This message is not a signed document — it is the partner's written record delivered through the course handoff channel; the independent tester names, release, date and conditions required by the spec are all present in it.

## D.8 Checklist against the spec for Part D

| Lab 6 §3.4 / §4.1 requirement | Where met |
| :--- | :--- |
| Meaningful automated test fails first (RED) and passes after the fix (GREEN) with command, commit, output | D.3 (`2d0dfab`, 1 passed / 3 failed), D.4.3 (`abfd142`, 7 passed) |
| Relevant existing regression tests | D.4.4 (548 server, 320 client) |
| Issue → fix branch from sprint staging → teammate PR review → CI → integration → reviewed release to `main` → deployment | D.5.1–D.5.4 (Issue #37, PR #38, PR #39, Deploy demo #11) |
| Corrected deployed revision identified, post-deployment smoke checks | `s96ba5182-00006-x6z`; EV-D-08, EV-D-09, EV-D-26 |
| Original failed cases/steps given to the UAT team; independent retest with tester identity, version, result, evidence | D.6 table, EV-D-11…24, D.7 |
| Re-run affected UAT cases | `UAT-AP-02`, `-03`, `-05`, `-06`, `-07` re-run (D.6); `UAT-AP-04` **not** re-run (see D.10, L-1) |
| One final decision recorded; reasons; never accept with open Critical/Major | D.7 — decision, version, testers, date, condition; **0** open Critical/Major |
| Minor defect fixed or explicitly accepted as limitation | DEF-AP-01 accepted by TH-045_P2 (D.7, C.4) |
| Version table | Section 0.2 |

## D.9 Contributions, AI use and declaration

### D.9.1 Contribution table

Both students worked on every part and reviewed each other's work. The split below is **who led each item**. *Basis* tells the reader how each row can be checked: **GitHub** = visible in the repository history; **UAT record** = named in our Part B execution record; **Declaration** = stated jointly by the two students (no repository trace, because most commits were made from one GitHub account).

| Work item | Kamonnat Seetakhai (67070501001, GitHub `Kamonnatt23`) | Benyapha Rattanakhunodom (67070501030, GitHub `Piink7878`) | Basis |
| :--- | :--- | :--- | :--- |
| Part A — UAT cases | `UAT-AP-01`, `-02`, `-04` and the run-order logic | `UAT-AP-03`, `-05`, `-06`, account directory and reset procedure | Declaration (plan committed under `Piink7878`) |
| Part A — handoff message | co-author | co-author | Declaration |
| Part B — execution of EquipFlow | `UAT-EF-02`, `-03`, `-01A`, `-06` (steps 1–5) | `UAT-EF-04`, `-05`, `-01B`, `-06` (step 6) | **UAT record** (B.1.1) |
| Part C — outgoing reports | DEF-EF-02 (found in the borrower-side steps of `UAT-EF-06`) | DEF-EF-01 (found in `UAT-EF-04`) | **UAT record** (B.3, C.1) |
| Part C — triage of received findings | joint | joint (Issue #37 opened by `Piink7878`) | GitHub (Issue #37) + Declaration |
| Part D — RED tests, fix, regression, logs, PR #38/#39 authoring | – | **led** (all commits `2d0dfab` … `c037faf`) | **GitHub** |
| Part D — substantive review of PR #38 (found the race condition, test-cleanup and coverage gaps), approval of PR #38 and #39 | **led** | – | **GitHub** (reviews 2026-11-26 17:59 and 21:44 ICT; PR #39 review 22:40) |
| Part D — merge of PR #38 and #39, release deployment, Issue #37 closure | **led** (merge `a56bc28`, push of `10d4a3c6`, issue closed by `Kamonnatt23`) | – | **GitHub** |
| Part D — production data clean-up, partner notification, retest follow-up | joint | joint | Declaration |
| This PDF — structure, evidence collection, text | joint review of every Part by both students | joint review of every Part by both students | Declaration |

### D.9.2 AI-use declaration

* **Claude Code (Anthropic)** was used as a writing and automation assistant to read the Lab 6 specification, plan this report, assemble it from our own repository documents (UAT plan, handoff messages, execution record, defect reports, logs, screenshots), draft the connecting text, and generate the PDF build scripts. It also fetched Issue/PR/CI data from the public GitHub API.
* The facts, test results, identities and decisions in this report come from the repository, the partner's records and our own testing; the students reviewed and are responsible for the content. The partner's retest decision is theirs and was not produced by AI.
* The PDF is built from sources under `reports/lab-06/source/`; evidence is not edited, only downscaled, and one screenshot was cropped to remove a personal bookmarks bar (EV-TH017-04).
* In addition to Claude Code (used for assembling the PDF report), AI coding and writing assistants — the **VS Code AI agent** and **Gemini** — were also used to help plan the work, draft the automated tests and initial fix code in Part D, and format the Part B and Part C documentation.
* Both team members reviewed this AI-assisted work, conducted the PR reviews (D.5.2), and verified all actual test results against the logs and repository.
* **No full prompt transcripts** are included (not required by Lab 6 §4.2).

## D.10 Known limitations of this report and of the work

| ID | Limitation | Effect on the acceptance claim |
| :--- | :--- | :--- |
| **L-1** | TH-045_P2's retest record lists no re-run of `UAT-AP-04` (settings persistence across hard refresh, `AuditLog`, logout revocation). They accepted the `AuditLog` item as out of Sprint 1 observability, and the persistence / logout parts rest on our automated integration tests and the original 24 Nov run, not on a fresh independent re-run | The acceptance decision stands as written by TH-045_P2; we do not claim an independent re-run of `UAT-AP-04` |
| L-2 | The `AuditLog` row is verified by automated tests (`admin-settings.test.ts`, STS-S1-009), not observed by an independent tester | As L-1 |
| L-3 | DEF-AP-01 (idle `401`) is **not fixed** | Documented known minor limitation, accepted by TH-045_P2 |
| L-4 | The `409 SCHEDULE_EXCEPTION_CONFLICT` code for duplicate/overlapping exceptions is not literally in the Sprint 1 contract text; it was fixed as the rule in Issue #37 and retested against that rule | Stated in C.3; the rule is now part of the product behaviour |
| L-5 | The partner's captures (EV-D-11…24), their original defect report (EV-C-01) and their retest message (EV-D-10) are reproduced from what they supplied; their own evidence IDs (`EV-UAT-xx`, `EV-B-xx`) are cited, not reproduced | We state their provenance in every caption |
| L-6 | The first GREEN run of only the original four tests was not kept as a separate log (D.4.2) | Explained; the final 7-test GREEN and the RED are both preserved |
| L-7 | The RED/GREEN runs and the regression run were made on a developer machine (the logs show the local path), not on Cloud Run; the deployed behaviour is covered by the pipeline smoke test and the partner's independent retest | None for acceptance |
| L-8 | EquipFlow's disposition of DEF-EF-01/-02 and their final decision for their own product are outside this PDF | We make no claim about them |
| L-9 | Commit history is largely under one account (`Piink7878`); see the contribution table for what is traceable | Disclosed in D.9.1 |
