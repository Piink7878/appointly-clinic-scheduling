# Deliverable 2 — what was executed, and what the team must run

This file separates three kinds of statements. Nothing in the second or third group is claimed as passing.

## 1. Executed in the authoring sandbox (output saved in `docs/evidence/deliverable-2/`)

| What | Command | Result | File |
| :--- | :--- | :--- | :--- |
| RED unit tests (modules missing) | `npx vitest run tests/sprint-2/unit` @ `05e97b9` | 3 suites failed to load | `tdd-red-unit.txt` |
| GREEN unit tests | same @ `ef428cb` | 73 / 73 passed | `tdd-green-unit.txt` |
| All new unit tests (Sprint 2 + 3) | `npx vitest run tests/sprint-2/unit tests/sprint-3/unit` | 97 / 97 passed | `unit-all-green.txt` |
| Sprint 1 unit regression (no DB needed) | `npx vitest run tests/sprint-1/unit` | 131 / 131 passed | `regression-sprint1-unit.txt` |
| SQL integrity test on **real PostgreSQL 16** | `psql -f tests/sprint-2/sql/gist-exclusion.sql` on a database built by the three migrations | 19 / 19 passed | `sql-gist-exclusion.txt` |
| Type check + ESLint | `tsc --noEmit`, `eslint src tests/sprint-2 tests/sprint-3` | 0 errors | (re-run by the script below) |

## 2. Run by the team on their own machine (not in the sandbox)

`server/tests/sprint-2/integration/*.test.ts` — 29 API+DB cases — **29/29 passed** on 5 Dec 2026 20:00 (Windows, PostgreSQL 16). Output saved as `team-run-integration-29of29.txt`. The first run failed 17/29 (a real defect, fixed in `b978502`) and the second failed 1/29 (a test-order bug, fixed in `56df50f`) — both disclosed in the PDF, section E4.

**Sprint 1 suite on the candidate (team machine, 20:09):** 574/575 passed; the 1 failure was the route-classification guard missing the 10 new Sprint 2 routes (DEF-S2-03), fixed, and the file re-run: 91/91 (20:13). **Still not run anywhere:** Playwright E2E.

## 3. Only the team can produce

GitHub Issues/PR chains with a teammate review, the CI run, the immutable tag on `origin`, the GCP deployment (URL, revision, post-deploy smoke), UI screenshots, the Playwright E2E, and the Sprint 1 demo on the deployed system.

## How to produce group 2 and 3

```bash
git fetch && git checkout feat/sprint-2-appointments          # or apply the bundle, see README in the hand-off
createdb appointly_test
export DATABASE_URL=postgresql://USER:PASS@localhost:5432/appointly_test
bash scripts/collect-deliverable-2-evidence.sh                # everything in one go; output in docs/evidence/deliverable-2/team-run-*/
```

Then: open the Issues, push the branch, open the PR into `staging` (teammate review), wait for CI, open the release PR into `main`, tag `v0.2.0-sprint2`, let *Deploy demo* run, and fill the **TEAM TO COMPLETE** boxes in the PDF's Part E.
