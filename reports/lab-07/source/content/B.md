## B.1 Versions, branch history, and test-first order

| Version role | Ref / SHA | Outcome |
| :--- | :--- | :--- |
| Accepted Sprint 1 baseline | Tag `v0.1.0-sprint1` / `9808f9657a4200f5dddf49412a276fc874ff4175` | Old v1.0 rule: 45 rejected |
| Accepted Lab 6 release | `main` PR #39 merge `10d4a3c664b6461c2ecb2a5b7b0591ab4fed1d4f` | Reference release for Sprint 1 maintenance |
| Actual pre-change branch point | `staging` `4c3b5d567ab52496c82d8a17548c005cda01973a` | Code tested for RED |
| PR #41 staging merge | `047c9e105dc311c09a32c18d57dee36b6959d91e` | Merge of maintenance branch into `staging` |
| PR #42 main release merge | `89633578fc0a2a1c88e997a4150db5d3bc36981e` | Merge into `main`; Deploy demo succeeded |
| Deployed revision | `s96ba5182-00007-6g2` | 100% of service traffic |

`4c3b5d5` and `10d4a3c` are distinct refs, not aliases. `git diff --stat 10d4a3c..4c3b5d5` identifies only `docs/labs/lab-06/part-d-plan.md` (12 insertions, 12 deletions): the intervening Lab 6 update was documentation-only. The main release merge `8963357` has parents `10d4a3c` and `047c9e1`; the staging merge `047c9e1` has parents `4c3b5d5` and `898cad8`. The different merge SHAs preserve the feature-branch history and do not replace the sequential commits below. PR #43 was closed without merging; its documentation commit is not part of the main release.

The verified feature-branch sequence is shown in commit order:

```text
git log --oneline --reverse 4c3b5d5..origin/maint/40-allow-45min-interval
7ad1241 docs(MNT-LAB7-01): revise F-007 contract to v1.1 (allow 45-min interval)
67dba80 docs(MNT-LAB7-01): address contract review feedback on OpenAPI and impact matrix
6fbed34 docs(MNT-LAB7-01): mark SDS CHECK drift as resolved in impact analysis
baa38b5 docs(MNT-LAB7-01): record contract review evidence
0feee13 test(MNT-LAB7-01): RED - assert 45-min interval accepted (STS-S1-010)
ed59f69 docs(MNT-LAB7-01): record RED output
9fd3a06 docs(MNT-LAB7-01): record RED evidence commit in progress log
4530170 feat(MNT-LAB7-01): allow 45-minute interval in API validator and DB CHECK
0423c08 feat(MNT-LAB7-01): offer 45-minute interval in admin settings UI
75c000d docs(MNT-LAB7-01): record GREEN and regression results
c9e4b90 docs(MNT-LAB7-01): record regression evidence commit
ff02ec4 docs(MNT-LAB7-01): record Step 7 review gate
898cad8 docs(MNT-LAB7-01): align plan status and impact analysis notes with PR #41 review
```

The GitHub contract approval on `67dba80` was submitted at `2026-11-27T16:48:07Z`, after contract corrections and before RED commit `0feee13`. Thus the documented order is contract revision -> teammate review -> RED test -> RED output -> implementation -> GREEN/regression. The subsequent PR merge commits are recorded separately above. **Evidence:** EV-07-003, EV-07-007, EV-07-012, EV-07-017, EV-07-019.

## B.2 Test setup and relevant assertions - EV-07-008

The integration test uses Vitest, Supertest against the real Express app, Prisma with PostgreSQL, and seeded ADMIN/DOCTOR/PATIENT identities. It captures the original singleton settings row, restores it after the run, and removes only audit rows created by this test. Credential literals and session values are intentionally omitted from this excerpt.

```ts
const patchAsAdmin = (body: object) =>
  request(app).patch('/api/v1/admin/settings').set('Cookie', adminCookies).send(body);

it('R1: ADMIN sets 45, persists it, and public GET returns 45', async () => {
  const patch = await patchAsAdmin({ fixedStartIntervalMinutes: 45 });
  expect(patch.status).toBe(200);
  expect(patch.body.data.fixedStartIntervalMinutes).toBe(45);
  expect((await prisma.clinicSetting.findUniqueOrThrow({ where: { settingId: original.settingId } }))
    .fixedStartIntervalMinutes).toBe(45);
  const publicResponse = await request(app).get('/api/v1/settings/public');
  expect(publicResponse.body.data.fixedStartIntervalMinutes).toBe(45);
});

it.each([44, 46, 61, 4.5, 0, 7, -45, 'abc'])(
  'P1: rejects unsupported interval %s and leaves the row unchanged',
  async (value) => {
    const response = await patchAsAdmin({ fixedStartIntervalMinutes: value });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect((await prisma.clinicSetting.findUniqueOrThrow({ where: { settingId: original.settingId } }))
      .fixedStartIntervalMinutes).toBe(15);
  }
);
```

The rest of the same suite checks numeric-string `"45"`, the audit snapshot, direct database acceptance of 45, continued rejection of 7 by the CHECK, role responses, and preservation of other settings.

## B.3 RED on the actual pre-change implementation - EV-07-009

**Tested version:** pre-change `4c3b5d5`, before applying the migration.  
**Commands:** `cd server && npx vitest run tests/sprint-1/integration/fixed-interval-45.test.ts --reporter=verbose`; `cd client && npx vitest run tests/sprint-1/admin-settings.test.tsx`.

```text
SERVER RED
× R1: ADMIN sets 45, persists it, and public GET returns 45
  expected 400 to be 200
× R2: numeric-string "45" returned 400 instead of 200
× R3: audit case returned 400 instead of 200
× R4: direct database write failed with PostgreSQL check violation 23514
× R5: changing interval case returned 400 instead of 200
Test Files  1 failed (1)
Tests       5 failed | 16 passed (21)

CLIENT RED
× accepts interval 45: received old validation error
× allowed-values assertion: expected [5, 10, 15, 20, 30, 45, 60], actual omitted 45
× dropdown assertion: expected "45 minutes", actual options omitted it
Test Files  1 failed (1)
Tests       3 failed | 38 passed (41)
```

All three client failures were directly related to the approved new behavior. One old validation outcome was legitimately revised: `'45'` moved from the rejected-value set to the accepted-value set. Related allowed-values and dropdown expectations were extended to include 45, and 44/46 were added as rejected neighbors. No test was deleted or disabled.

## B.4 Implementation, migration, and GREEN - EV-07-011, EV-07-012, EV-07-013

**Production diff excerpt (EV-07-012):**

```diff
-export const ALLOWED_FIXED_START_INTERVALS = [5, 10, 15, 20, 30, 60] as const;
+export const ALLOWED_FIXED_START_INTERVALS = [5, 10, 15, 20, 30, 45, 60] as const;

-message: 'fixedStartIntervalMinutes must be one of: 5, 10, 15, 20, 30, 60',
+message: 'fixedStartIntervalMinutes must be one of: 5, 10, 15, 20, 30, 45, 60',

ALTER TABLE "clinic_settings" DROP CONSTRAINT "chk_clinic_settings_interval";
ALTER TABLE "clinic_settings" ADD CONSTRAINT "chk_clinic_settings_interval"
  CHECK (fixed_start_interval_minutes IN (5, 10, 15, 20, 30, 45, 60));

-export const FIXED_START_INTERVALS = [5, 10, 15, 20, 30, 60] as const;
+export const FIXED_START_INTERVALS = [5, 10, 15, 20, 30, 45, 60] as const;
```

Separate implementation commits were used: `4530170` for server validator, database migration, and Prisma comment; `0423c08` for client interval options/comments. Local `npx prisma migrate deploy` applied `20261127120000_lab7_allow_45min_interval` successfully. Root lint (including client/server TypeScript checks) and client production build passed.

```text
FOCUSED GREEN
Server fixed-interval suite: 21 passed / 21; exit code 0
Client admin-settings suite: 41 passed / 41; exit code 0

SERVER ASSERTION EXCERPT
✓ R1: ADMIN sets 45, persists it, and public GET returns 45
✓ R2: accepts numeric-string "45" and persists it as number 45
✓ R3: records previous/current interval in the audit row
✓ R4: allows 45 at the database level
✓ P1: rejects unsupported boundaries and leaves the row unchanged
✓ P3: database CHECK continues to reject 7
✓ P4: DOCTOR/PATIENT 403, anonymous 401
✓ R5: other clinic settings are unchanged
```

## B.5 Full regression and test-pollution check - EV-07-015

| Run | Command / evidence | Outcome |
| :--- | :--- | :--- |
| Pre-change baseline (EV-07-000) | Server and client suites on old behavior | Server 25 files, 548 passed / 0 failed / 0 skipped; client 10 files, 320 passed / 0 failed / 0 skipped |
| First full server attempt | `cd server && npx vitest run` | 25 files passed; 568 passed, 1 failed. The timing-sensitive unknown-email/login timing assertion failed (`304.6` was not greater than `469.9`). |
| Isolated retry | `npx vitest run tests/sprint-1/integration/login-rate-limit.test.ts` | 7/7 passed |
| Full server rerun | `cd server && npx vitest run` | 26/26 files passed; 569/569 passed; 0 failed, 0 skipped |
| Full client suite | `cd client && npm test` | 10/10 files passed; 322/322 passed; 0 failed, 0 skipped |
| Client build | `cd client && npm run build` (`tsc && vite build`) | Passed |
| Pollution check | Re-ran focused interval/settings tests; queried `ClinicSetting` | Value restored to `15` |
| Playwright E2E | Not run locally | No disposable `_test` database was configured; local configuration prevents running against the non-test database |

The complete suites were selected to cover settings validation, RBAC, audit persistence, seed behavior, and schedule/domain dependencies; both ran against application commit `0423c080ece1df6bd7aae649f98cdadef2c22f36`. The full server rerun passed 569/569 with **0 failed, 0 skipped**; the full client suite passed 322/322 with **0 failed, 0 skipped**.

The client test diff changes the old accept/reject data sets, adds 44/46 as explicit rejected boundaries, updates the allowed-values constant expectation, and adds `45 minutes` to the rendered dropdown expectation. This is the one requirement-driven revision to the old 45-rejection behavior; it is not a broad weakening of the suite.

These are not presented as an uninterrupted first-pass green result: the timing-sensitive failure, passing retry, and successful full rerun are all retained. The test-pollution query returned `{"fixedStartIntervalMinutes":15}`.

## B.6 Teammate reviews, CI, staging, and release - EV-07-017, EV-07-018, EV-07-019, EV-07-020

### PR #41 implementation review (Kamonnatt23)

**Review submitted:** `2026-11-28T19:10:31Z` · **State:** APPROVED.

> Implementation Review: Approved
>
> The implementation and verification evidence have been reviewed. The previously requested contract, implementation, and documentation issues have been addressed.
>
> Verified results:
>
> * Focused server tests: 21/21 passed.
> * Focused client tests: 41/41 passed.
> * Full server regression: 569/569 passed across 26 test files.
> * Full client regression: 322/322 passed across 10 test files.
> * Lint, TypeScript check, client build, and CI passed.
> * The forward Prisma migration successfully updates the database CHECK constraint to allow 45-minute intervals.
> * Numeric and numeric-string inputs are handled consistently, while invalid values and existing RBAC behavior are covered by tests.
> * The pollution check confirms that the setting is restored to the default value of 15.
> * GitHub Actions `test-and-docker` passed on the latest commit `898cad8`.
>
> The documentation has also been updated to reflect the completed implementation and test results.
>
> Note: Playwright E2E tests were not run locally because a disposable `_test` database was unavailable. The project configuration correctly prevents running E2E tests against the non-test database.
>
> No outstanding blocking issues were found.
>
> Approved.

PR #41 merged to `staging` by merge commit `047c9e1` at `2026-11-28T19:15:33Z`. `test-and-docker` passed on implementation head `898cad8` (run `46178612215`).

### PR #42 release reviews (Kamonnatt23)

**Preliminary review:** `2026-11-28T19:31:08Z` · **State:** CHANGES_REQUESTED.

> Release PR Review — Preliminary Review
>
> The release scope and implementation have been reviewed.
>
> Verified:
>
> * PR #41 was successfully merged into staging.
> * The 45-minute interval is supported by the server validator, database CHECK constraint, Prisma migration, and Admin Settings UI.
> * Focused tests, regression evidence, and contract documentation are included.
> * GitHub Actions `test-and-docker` passed on commit `047c9e1` (run `46180489215`).
> * The deployment workflow correctly runs CI, builds the image, executes the database migration, updates Cloud Run, and performs smoke tests after merging into main.
> * The migration failure guard prevents the service update from proceeding when the migration fails.
>
> Minor documentation corrections requested before approval:
>
> 1. Update the PR description because CI has passed; only teammate approval remains pending.
> 2. Clarify the unrelated-commit statement: commit `4c3b5d5` is included as a Lab 6 documentation-only update, so the statement that no unrelated commits were identified should be corrected.
>
> No implementation-blocking issues were identified.
>
> Please update the PR description so final release approval can proceed.

**Final review:** `2026-11-28T19:54:42Z` · **State:** APPROVED.

> Final Release Review — Approved
>
> The requested PR description corrections have been completed:
>
> * CI status is correctly updated to passed (`test-and-docker`, run `46180489215` on commit `047c9e1`).
> * Commit `4c3b5d5` is explicitly identified as a Lab 6 documentation-only update.
>
> The release implementation, database migration, validation logic, Admin Settings UI, tests, and contract documentation have been reviewed.
>
> GitHub Actions CI passed, and no implementation-blocking issues were identified.
>
> Approved for merge into main using a merge commit.

PR #42 merged to `main` by merge commit `8963357` at `2026-11-28T19:54:55Z`. Deploy demo run `46183627671` completed successfully at `2026-11-28T19:58:54Z`; both `test / test-and-docker` and `deploy` jobs succeeded. Migration execution `s96ba5182-migrate-h522b` completed successfully. Cloud Run revision `s96ba5182-00007-6g2` serves 100% of traffic. The workflow built-in health/readiness/HTML/public-settings checks passed; its optional login check was skipped because optional smoke credentials were not configured.

## B.7 Post-deploy checks - EV-07-021

**User-run smoke script:** `docs/labs/lab-07/evidence/ev-07-021-smoke/smoke.ps1`. The timestamped transcript and expected/actual results are recorded below. Account details and password prompts are redacted; the script used environment-only credentials. All checks target revision `s96ba5182-00007-6g2`.

| Check | Time (UTC) | Expected | Actual | Result |
| :---: | :--- | :--- | :--- | :--- |
| setup | 2026-11-28 20:47:26 | ADMIN login 200; role verified | 200; ADMIN verified | PASS |
| a | 2026-11-28 20:47:26 | Public settings 200; original interval 15 | 200; original 15 | PASS |
| b | 2026-11-28 20:47:26 | ADMIN sets 45; 200 | 200; saved 45 | PASS |
| c | 2026-11-28 20:47:27 | API reads 45; Admin Settings shows 45 minutes | API 200 and 45; screenshot shows 45 minutes | PASS; UI check **Manual** |
| d | 2026-11-28 20:50:27 | Unsupported 7 returns 400; value remains 45 | 400; value remained 45 | PASS |
| e | 2026-11-28 20:50:28 | DOCTOR 403; anonymous 401 | 403; 401 | PASS |
| f | 2026-11-28 20:50:28 | Restore original interval 15 and re-read | Restored and verified 15 in `finally` | PASS |

The visual check was performed manually while 45 was selected; the screenshot is embedded below and is not described as an automated browser test.

![EV-07-021c - Manual browser screenshot of Admin Settings with the Fixed start interval dropdown showing 45 minutes, captured during the live smoke test on revision s96ba5182-00007-6g2.](../../../docs/labs/lab-07/evidence/ev-07-021-smoke/ev-07-021c-admin-settings-45.png)
