# Lab 07 — Execution Plan (Parts A–D)
## Appointly: Allow a 45-minute `fixedStartIntervalMinutes` (MNT-LAB7-01)

> **Status:** ✅ STEPS 0–12 COMPLETE — [PR #42](https://github.com/Piink7878/appointly-clinic-scheduling/pull/42) merged to `main` via merge commit `8963357`; migration and deployment succeeded, and post-deploy smoke checks a–f passed with the original interval restored to `15`. The user approved Steps 10–11; the 22-page PDF passed pagination, secret-hygiene, and §5 audits. LEB2 submission remains for the user.
> **Prepared:** 2026-11-27 | **Due:** 2026-11-29 23:59 (Asia/Bangkok) | **Repo:** `Piink7878/appointly-clinic-scheduling`
> **Spec:** `cpe334_lab_7_software_maintenance_metrics_and_release_readiness.md` (§3 work, §4 PDF, §5 checklist)
> **Supersedes:** the first draft of this file. It assumed *"no SQL CHECK constraint exists → code-only change"*. That is **false** (see §1.2) and would have produced a `500` on deploy. Corrected here.
> **How to track progress:** tick a box only after the artefact exists on disk/GitHub and was checked. Update the **Progress Log (§9)** at the end of every step. `⛔` = a human must act; I stop there and do not continue.

---

## 1. The selected change

### 1.1 Why this rule (picked to be low-risk but not trivial-looking)

| Criterion in spec | How this change meets it |
| :--- | :--- |
| Already implemented in Sprint 1 | Yes — F-007 / AC-F007-03 / STS-S1-009; allowed-values rule for `fixedStartIntervalMinutes`. |
| *Changes previously correct behavior* (not a bug fix) | Old: `45` → `400`. New: `45` → `200`. The old behavior was correct under the old requirement. |
| Exact boundaries + permitted roles | Allowed set `{5,10,15,20,30,45,60}`; neighbours `44`/`46`/`61`/`4.5` stay rejected. `ADMIN` only; `DOCTOR`/`PATIENT` → `403`; no cookie → `401`. |
| Multi-layer, so it is a real maintenance job | **API validator + DB CHECK migration + client dropdown/validation + OpenAPI + contracts/SDS + an old client test whose expectation legitimately flips.** |
| Not a big subsystem, saves time | ~6 production lines + 1 SQL migration; no Sprint 2 code touched; no data backfill. |

**Old rule (Sprint 1, v1.0):** `fixedStartIntervalMinutes ∈ {5, 10, 15, 20, 30, 60}`; anything else → `400 VALIDATION_ERROR` (and DB `CHECK chk_clinic_settings_interval` rejects it).
**New rule (v1.1):** `fixedStartIntervalMinutes ∈ {5, 10, 15, 20, 30, 45, 60}`. **Reason:** clinic wants 45-minute consultation slots (follow-ups / physio) without a hotfix per clinic.

### 1.2 Facts verified in the code today (these drive the plan)

| # | Fact (file:line) | Consequence |
| :-: | :--- | :--- |
| F1 | `server/prisma/migrations/20261113172926_init_sprint1/migration.sql:185` — `CHECK (fixed_start_interval_minutes IN (5, 10, 15, 20, 30, 60))` | **A new Prisma migration is REQUIRED.** Code-only change → Zod passes, Postgres rejects → `500`. |
| F2 | `server/src/modules/settings/validation.ts:12` constant + `:67` error message string `"…one of: 5, 10, 15, 20, 30, 60"` | Change **both** (message is asserted by users/UI). |
| F3 | `client/src/modules/settings/validation.ts:15` `FIXED_START_INTERVALS` feeds the `<select>` in `AdminSettingsPage.tsx:~236` | Dropdown + inline validation need `45`; comments in both files mention the old list. |
| F4 | `client/tests/sprint-1/admin-settings.test.tsx:90` asserts **`'45'` is rejected** | The one legitimately-flipping old test. Revise (move `45` to the accept list, add `44`/`46` to reject list), explain and version it — do **not** delete. |
| F5 | `specs/api/openapi.yaml:964` enum `[5,10,15,20,30,60]` | Update. |
| F6 | `specs/sprints/sprint-1-contracts.md` §1.7 (line 112), §2.7 AC-F007-03 (l.161), §3.2 STS-S1-009 (l.185); version table l.12–17 (v1.0 is latest) | Revise to v1.1; add AC-F007-04 + STS-S1-010. |
| F7 | `specs/03-system-level-sds.md:407` says `CHECK > 0` (already inconsistent with the contract) | Align wording in same contract commit; note as pre-existing doc debt. |
| F8 | Nothing in `schedules/`, `appointments/` reads the interval (Sprint 2 not built) | No runtime caller affected. Sprint 2 risk noted: `BR-013`/`FR-026` slot generation must handle 45 (does not divide 60). |
| F9 | `server/dist/` is git-ignored | Never edit/commit `dist`. |
| F10 | Prod migration runs in `deploy/release.sh` via Cloud Run job **before** the service update; a failed migration stops the release | Loosening a CHECK is backward-compatible with the old revision → safe ordering. |
| F11 | Local Postgres is listening on `:5432`; `gh` CLI is **not installed**; Docker Desktop is not running | Tests can run locally; GitHub work uses the GitHub MCP tools (or you click). |
| F12 | `main` is protected: 1 approving review + required check `test-and-docker` (`protect-main.ruleset.json`) | Teammate must approve the release PR. I cannot self-approve. |
| F13 | `ClinicSetting` is a **singleton shared by all tests and by production** | Every test restores the original value; production smoke restores `15` (see §7 risks). |

### 1.3 Version table (to be filled and embedded in the PDF)

| Role | Ref | SHA | Status |
| :--- | :--- | :--- | :--- |
| Accepted Sprint 1 baseline | tag `v0.1.0-sprint1` | `9808f96` (tag obj `04b6f2d`) | known |
| Accepted Lab 6 release (behaviour the change modifies, on `main`) | PR #39 merge | `10d4a3c` | known |
| Actual pre-change commit (branch point = `staging`) | `staging` HEAD | `4c3b5d5` | known — differs from `10d4a3c` only by Lab 6 docs commits; Lab 6 DEF-AP-02/03 fixes are the "intervening development" |
| Contract-revision commit(s) | `maint/40-allow-45min-interval` | `7ad1241`, `67dba80`, `6fbed34` | ✅ pushed (draft PR #41; `Kamonnatt23` approved `67dba80`) |
| RED test commit | — | _TBD_ | ⬜ |
| Implementation commit(s) | — | _TBD_ | ⬜ |
| Staging merge / Release merge (main) | PR #41 (draft) / #? | _TBD_ | ⬜ |
| Deployed Cloud Run revision | — | _TBD_ | ⬜ |

---

## 2. Decisions recorded (your answers) and one open item

| # | Topic | Decision |
| :-: | :--- | :--- |
| Q1 | Rule | ✅ **Confirmed:** add `45` to `fixedStartIntervalMinutes`; plan includes the Prisma migration **and** the client UI/validation updates (already Steps 5a/5b). |
| Q2 | Teammate reviewer | ✅ GitHub login **`Kamonnatt23`** — reviews the contract commit (Step 3) and approves the staging PR and release PR (Steps 7–8). |
| Q3 | Instructor/TA approval | ✅ **Not required.** Team is allowed to decide scope. Approval is recorded in the Issue as **"Team/self-approved (Piink7878 + Kamonnatt23), 2026-11-27 — no instructor/TA approval required for this lab"**. The ⛔ TA gate is **removed**; only the teammate contract-review gate remains. |
| Q4 | Release tag | ✅ **No tag.** The release is identified by the `main` merge-commit SHA (EV-07-019) + Cloud Run revision. |
| Q5 | Prod admin credentials | ✅ **Never stored** (not in files, git, logs, PDF, or my context). At Step 9 I give you the exact script/commands; you run them yourself or export the credentials as **one-off shell env vars** for that terminal session only, and paste back only the redacted output. |
| Q6 | Contribution split + AI-use declaration (Part D) | ✅ User confirmed the EV-07-040 draft; included in the final PDF. |

---

## 3. Safeguards (read this if you read nothing else)

1. **Migration, not just code.** New migration `server/prisma/migrations/20261127120000_lab7_allow_45min_interval/migration.sql`:
   ```sql
   ALTER TABLE "clinic_settings" DROP CONSTRAINT "chk_clinic_settings_interval";
   ALTER TABLE "clinic_settings" ADD CONSTRAINT "chk_clinic_settings_interval"
     CHECK (fixed_start_interval_minutes IN (5, 10, 15, 20, 30, 45, 60));
   ```
   Idempotent against existing rows (all existing values ∈ old set ⊂ new set → `ADD CONSTRAINT` validates instantly). Timestamp sorts after the init migration. Hand-written (no `migrate dev`, avoids shadow-DB/drift prompts against the hand-added CHECKs); applied locally with `prisma migrate deploy`.
2. **Defence in depth is kept.** App validator **and** DB CHECK both updated; DB-level tests prove 45 is now accepted and `7` is still rejected *by the database* (bypassing Zod).
3. **RED is genuine.** RED runs on `4c3b5d5` with the *pre-change DB schema* → failure = `expected 200, received 400` (+ DB check-violation for the DB-level case). Not a compile error, not a broken fixture. I verify the output text before saving it.
4. **Order of history is enforced** (spec §3.1/§5): contract commit → teammate review → RED test commit → RED output → implementation → GREEN/regression. I check `git log --oneline --reverse` before opening the PR and **merge with a merge-commit, never squash/rebase**, so the order survives.
5. **No weakened tests.** Only one old assertion flips (F4). Every other old test is untouched; the diff of `tests/` is reviewed line-by-line for deletions (`git diff --stat` must show 0 deleted `it(` lines except the single reworded title).
6. **Shared singleton hygiene.** New server tests capture the original `ClinicSetting` row in `beforeAll`, restore it in `afterAll`, delete only audit rows they created (filter `entityId` + `createdAt >= startedAt`), and never assume the current value is `15`. Idempotent PATCH (same value twice → no audit) is accounted for by starting each audit-asserting case from a *different* value.
7. **Prod smoke is self-cleaning.** Record the live value first; after smoke, PATCH back to the recorded value (expected `15`) and re-GET to prove it. Synthetic/seeded admin only; no credentials in files, logs, PDF or git.
8. **Rollback plan written down.** App rollback = `deploy.yml` manual rollback input (no migration needed; old app tolerates a stored `45` because it never re-validates on read). DB rollback (only if needed): `UPDATE clinic_settings SET fixed_start_interval_minutes=15 WHERE fixed_start_interval_minutes=45;` **then** re-add the old CHECK — never the reverse.
9. **Stop conditions.** If baseline tests are red before I start, if the RED output is a compile/500/DB-connect error, if CI fails, or if migration fails locally → I stop and report; I do not patch around it.
10. **Secrets.** Existing tests hard-code the seed password; I copy that pattern in new tests (already in git) but the **PDF/evidence files redact it**.

---

## 4. Execution steps

### Step 0 — Pre-flight (no repo changes)
- [x] `git status` clean for tracked files (untracked Lab 6 docs left alone; **not** committed by me).
- [x] `git fetch`; confirm `staging` = `4c3b5d5`; create branch `maint/<issue#>-allow-45min-interval` from it (after Step 1 gives the issue #). *(Fetched & confirmed `staging` = `4c3b5d5`; created branch `maint/40-allow-45min-interval` from `4c3b5d5`.)*
- [x] Local DB reachable; `cd server && npx prisma migrate status` → up to date; `npm run prisma:seed` if needed. *(Verified `Database schema is up to date!`; `ClinicSetting` row has `fixedStartIntervalMinutes: 15`.)*
- [x] **Baseline regression on pre-change code:** `cd server && npx vitest run` and `cd client && npm test`; record pass/fail/skip → `docs/labs/lab-07/evidence/ev-07-000-baseline-{server,client}.txt`. If anything is red → STOP (safeguard 9). *(Server: 25 files, 548 passed / 0 failed / 0 skipped; Client: 10 files, 320 passed / 0 failed / 0 skipped.)*
- [x] Save fact evidence: migration CHECK line (EV-07-001), grep of all usages (EV-07-002).

### Step 1 — GitHub Issue = approved change request (Part A)  *(GitHub MCP)*
- [x] Create Issue `maint: allow 45-minute fixed start interval (MNT-LAB7-01)`, labels `lab7`,`maintenance`. Body: original requirement (F-007, AC-F007-03, STS-S1-009), old rule, new rule, reason, scope (API, DB, client, OpenAPI, contracts), acceptance criteria with boundaries (`45`→200; `44,46,61,4.5,"abc"`→400; `7,0`→400; roles 401/403), baseline/pre-change SHAs, out-of-scope (slot generation = Sprint 2), approval line "Team/self-approved (Piink7878 + Kamonnatt23), 2026-11-27 — no instructor/TA approval required" (Q3). *(Created Issue [#40](https://github.com/Piink7878/appointly-clinic-scheduling/issues/40).)*
- [x] Record issue # (EV-07-004).

### Step 2 — Impact analysis (Part A) → `docs/labs/lab-07/impact-analysis.md`
- [x] Table: Req ID (`FR-011?` — I will look up the exact FR/BR IDs for "configure system parameters" in the SRS) → feature F-007 → SRS/Feature-SDS/System-SDS sections → AC → STS → code module, covering **callers, UI/API validation, roles/ownership, persistence, historical data, migrations**, each with *affected / N-A + reason*. *(Verified `FR-011` is `F-005`; mapped `ACT-03`, `DEC-008`, `ASM-015`, `FR-047`, `FR-048`, `BR-023`, `NFR-015`, `NFR-025`, `NFR-027` + Sprint 2 downstream `FR-026`/`FR-050`/`BR-013`.)*
- [x] "Must remain unchanged" list + regression mapping:

| Unchanged behaviour | Protected by |
| :--- | :--- |
| `0`, `7` → 400; `5,10,15,20,30,60` → 200 | `admin-settings.test.ts` (STS-S1-009, existing) + new PASS cases |
| `cancellationCutoffHours` 0 → 200, −1 → 400; timezone invalid → 400 | existing `admin-settings.test.ts` |
| `DOCTOR`/`PATIENT` PATCH → 403; anon → 401 | `admin-settings.test.ts`, `route-guards.test.ts`, `auth.test.ts:261` |
| Audit row `CLINIC_SETTINGS_UPDATED` with previous/current | `admin-settings.test.ts`, `audit-coverage.test.ts`, `api-robustness.test.ts` |
| Public GET returns 4 fields only | `admin-settings.test.ts` |
| Other settings fields unchanged when only interval is patched | new test |
| Seed default stays `15` | `seed-*.test.ts` |

### Step 3 — Contract revision + commit (Part A, **before any test/code**)
- [x] Edit `specs/sprints/sprint-1-contracts.md`: header version 1.0→1.1; add **v1.1** row (date 2026-11-27, author, summary); §1.7 CHECK list; §2.7 AC-F007-03 note; add **AC-F007-04** (`45`→200, persisted, public GET returns 45, `44/46`→400, non-admin 403/401); §3.2 add **STS-S1-010**; mark STS-S1-009 "unchanged".
- [x] Edit `specs/api/openapi.yaml` (`:467` public response enum, `:964` PATCH `oneOf` integer/numeric-string enum, `:1327` `ClinicSettings` schema enum); `specs/03-system-level-sds.md:407` align CHECK wording (F7).
- [x] Save old→new excerpts to `docs/labs/lab-07/evidence/contract-diff.txt` (`git diff` of the three spec files) — embedded in PDF.
- [x] Commit: `docs(MNT-LAB7-01): revise F-007 contract to v1.1 (allow 45-min interval)` → record SHA (EV-07-007). *(SHA: `7ad1241ad25f7cb9beaa37d188d3f7e36696da2a`.)*
- [x] Push branch; open **draft PR → `staging`** so the teammate can review this commit. *(Draft PR [#41](https://github.com/Piink7878/appointly-clinic-scheduling/pull/41) open against `staging`.)*
- [x] Record **team/self-approval** in the Issue (text in §2 Q3) — no external gate; EV-07-003a = that Issue comment. *([Issue #40 comment](https://github.com/Piink7878/appointly-clinic-scheduling/issues/40#issuecomment-7222642784).)*
- [x] **Teammate `Kamonnatt23` reviewed the contract commit** (PR review covered the schema corrections and unchanged-test distinction; approval recorded below). Review text + date saved to `evidence/contract-review.md` (EV-07-003).
- **I do not write test or production code until the teammate review is recorded.**

### Step 4 — RED (Part B)
- [x] New `server/tests/sprint-1/integration/fixed-interval-45.test.ts` (STS-S1-010), committed as `0feee13`. Cases:

| ID | Assertion | On old code |
| :-: | :--- | :--- |
| R1 | PATCH `{fixedStartIntervalMinutes:45}` as ADMIN → `200`, row = 45, public GET = 45 | **FAIL** (400) |
| R2 | PATCH `"45"` (string, form-style) → 200, stored as number 45 | **FAIL** |
| R3 | Audit row has `previous` ≠ 45 and `current` = 45, `updatedFields:['fixedStartIntervalMinutes']`, admin userId | **FAIL** |
| R4 | DB level: `prisma.clinicSetting.update(… 45)` resolves | **FAIL** (CHECK violation) |
| P1 | `44, 46, 61, 4.5, 0, 7, -45, 'abc'` → 400 `VALIDATION_ERROR`, row unchanged | pass |
| P2 | each of `5,10,15,20,30,60` → 200 (`it.each`) | pass |
| P3 | DB level: update to `7` still rejected by CHECK | pass |
| P4 | `DOCTOR`/`PATIENT` with 45 → 403; no cookie → 401; row unchanged | pass |
| R5 | PATCH 45 does not alter `clinicName`/`timezone`/`cancellationCutoffHours`/`reminderLeadHours` | **FAIL** (400) |

- [x] Revise client test F4 in `client/tests/sprint-1/admin-settings.test.tsx`: accept list gains `'45'`; reject list loses `'45'`, gains `'44','46'`; title text updated; add comment `// MNT-LAB7-01 / contract v1.1: 45 is now valid (was rejected under v1.0)`.
- [x] Commit tests: `test(MNT-LAB7-01): RED — assert 45-min interval accepted (STS-S1-010)` → `0feee13` (EV-07-008).
- [x] Run on **unmodified production code + unmigrated DB**: `cd server && npx vitest run tests/sprint-1/integration/fixed-interval-45.test.ts --reporter=verbose` and `cd client && npx vitest run tests/sprint-1/admin-settings.test.tsx`; saved to `evidence/ev-07-009-red-{server,client}.txt`. Prisma reports the existing database schema is up to date.
- [x] **Verify** failures are exactly R1–R5 on the server and 45-acceptance/list expectations on the client; the P1–P4 server cases pass; no compile/import/connection failures. Server: 5 failed / 16 passed, with the direct DB write rejected by `chk_clinic_settings_interval`; client: 3 failed / 38 passed.
- [x] Commit outputs: `docs(MNT-LAB7-01): record RED output` → `ed59f69`.

### Step 5 — Implementation (Part B), small separate commits
- [x] **5a (server):** `validation.ts` adds `45` to `ALLOWED_FIXED_START_INTERVALS` and to the error message; adds migration (§3.1); updates the CHECK comment in `schema.prisma:176`. Commit `4530170` (`feat(MNT-LAB7-01): allow 45-minute interval in API validator and DB CHECK`).
- [x] **5b (client):** `FIXED_START_INTERVALS` adds `45`; header comments updated in `validation.ts`/`AdminSettingsPage.tsx`. Commit `0423c08` (`feat(MNT-LAB7-01): offer 45-minute interval in admin settings UI`).
- [x] Apply migration locally: `cd server && npx prisma migrate deploy`; log saved to `evidence/ev-07-011-migrate.txt`.
- [x] Static gates: root `npm run lint` and `cd server && npx tsc --noEmit` both passed; outputs in `evidence/ev-07-011-lint.txt` and `evidence/ev-07-011-tsc.txt`. `npx prisma validate` also passed.
- [x] Capture the code diff from RED commit `0feee13` to implementation HEAD (`git diff 0feee13..HEAD -- server/src server/prisma client/src`) in `evidence/code-diff.patch` for the PDF.

### Step 6 — GREEN + regression (Part B)
- [x] Same two commands as RED, now all pass → `evidence/ev-07-013-green-{server,client}.txt` (server 21/21, client 41/41). The initial parallel server run hit the 10-second setup-hook timeout; the isolated rerun passed.
- [x] **Full server suite:** `cd server && npx vitest run`; rerun passed 569/569 across 26 files. The first run had one unrelated timing-sensitive login-rate-limit assertion fail; the isolated retry passed and the full rerun was green.
- [x] **Full client suite:** `cd client && npm test` passed 322/322; `npm run build` passed. Evidence: `evidence/ev-07-015-client.txt` and `evidence/ev-07-015-client-build.txt`.
- [x] Playwright e2e was not run locally because no disposable `_test` database is configured; the config refuses to run against the current non-test database.
- [x] **Test-pollution check:** reran the new fixed-interval suite, then `admin-settings.test.ts`; the database query confirmed `fixedStartIntervalMinutes` returned to `15`. Evidence: `evidence/ev-07-015-pollution-*.txt`.
- [x] Commit evidence: `docs(MNT-LAB7-01): record GREEN and regression results` → `75c000d`.

### Step 7 — PR to `staging` → ⛔ review/merge (Part B)
- [x] Push the completed branch, update PR #41 body with Issue #40, contract/RED/implementation SHAs, version table, and GREEN/regression summaries; mark PR ready for review.
- [x] Verify `git log --oneline --reverse staging..HEAD` order = contract/review → RED → RED-out → implementation → GREEN/regression; the final progress-log-only commit does not change this functional order.
- [x] `Kamonnatt23` substantive review, green `test-and-docker`, and merge commit (not squash) recorded for PR #41 (EV-07-017).

### Step 8 — Release PR `staging → main` → ⛔ deploy (Part B)
- [x] Open release PR #42 with the planned title and scope statement; identify `4c3b5d5` as the intervening Lab 6 documentation-only update (EV-07-018).
- [x] `Kamonnatt23` approval and green CI recorded; PR #42 merged to `main` via merge commit. `Deploy demo` succeeded, including migration and built-in smoke test (EV-07-019..020).
- [x] Migration and deployment succeeded; rollback was not required. If a later deployment or migration fails, STOP and use rollback in §3.8.

### Step 9 — Post-deploy checks on the live URL (Part B)  — evidence `EV-07-021a–f`
| ID | Action (synthetic admin) | Expected |
| :-: | :--- | :--- |
| a | GET `/api/v1/settings/public` → record original value | `15` |
| b | **Changed:** PATCH `{fixedStartIntervalMinutes:45}` as ADMIN | `200`, value 45 |
| c | **Changed:** GET public → `45`; UI dropdown shows "45 minutes" (screenshot) | 45 |
| d | **Preserved:** PATCH `7` | `400` |
| e | **Preserved access:** PATCH as DOCTOR → `403`; anonymous → `401` | 403 / 401 |
| f | **Cleanup:** PATCH back to `15`, re-GET proves `15` | 15 |
Each row: time, action, expected/actual, revision. The check-c browser UI screenshot is explicitly **Manual**; credentials are never recorded. See `evidence/ev-07-021-smoke/ev-07-021-results.md`.

**Credential handling (Q5):** The local `docs/labs/lab-07/evidence/ev-07-021-smoke/smoke.ps1` contains **no** secrets and reads `$env:SMOKE_URL`, `$env:SMOKE_ADMIN_EMAIL`, `$env:SMOKE_ADMIN_PASSWORD`, `$env:SMOKE_DOCTOR_EMAIL`, and `$env:SMOKE_DOCTOR_PASSWORD`. Set them only in your own terminal using the commands provided with the handoff; the script uses in-memory cookie sessions, never prints or persists cookies, tokens, or passwords, and reports only HTTP statuses and interval values. It pauses after check **c** so you can capture the Admin Settings screenshot while 45 minutes is active. Its `finally` block attempts check **f** (restore the interval recorded by check **a**) even if an earlier check fails. Return only the redacted output and screenshot.

### Step 10 — Part C metrics (collect **after** deploy; snapshot time stamped)
Window = Issue creation → release deploy. Every value gets a source table embedded in the PDF.

| # | Metric | Source | Reconcile-able by TA |
| :-: | :--- | :--- | :--- |
| M1 | Completed Issues in window (IDs + close dates; Lab 7 issue separate from others) | GitHub Issues API (MCP) | list of IDs |
| M2 | Merged PRs in window (IDs, dates, target branch) | GitHub PRs API | list of IDs |
| M3 | Server suite pass/fail/skip on the release commit (command + SHA) | `ev-07-015` | summary line |
| M4 | UAT defect status at snapshot (open/closed DEF-AP-01/02/03 etc., definition of "resolved") | Issues + Lab 6 docs | list |
| M5 | CI runs on `staging`/`main`/`maint/*` in window (success/fail/cancelled, run IDs) | Actions API | run table |

- [x] Five metrics have compact reconcilable source tables; derived percentages show numerator/denominator. No activity is inferred; zero is reported where the source supports it.
- [x] Interpretation is an evidence-based risk + action + owner/milestone, 69 words (EV-07-035; under the 100-word limit).

### Step 11 — Part D readiness + retrospective
- [x] Checklist covers deployed version, defect severity/status (including DEF-AP-01), test results and skips, technical debt (including resolved SDS wording drift, BR-013 follow-up, and local Playwright gap), configuration/secrets, run instructions, migration, and smoke status.
- [x] Draft verdict is **READY** for the *maintained Sprint 1 scope* only, with evidence and limitations.
- [x] Three retrospective answers are 1–2 sentences each and tied to observed work.
- [x] Contribution table, AI-use declaration, and known limitations are in EV-07-040.

### Step 12 — PDF `reports/lab-07/Appointly-Lab7-Maintenance-Report.pdf`
- [x] Reuse the Lab 6 pipeline (`reports/lab-06/source`: `build.mjs`, `style.css`, markdown → HTML → Playwright PDF, two-pass TOC), copied/adapted under `reports/lab-07/source/`; all report sections are included.
- [x] Cover includes both students + IDs, theme, baseline/pre-change/release SHAs, repo + deployed URL/revision; contents table lists Parts A–D with page ranges and evidence IDs.
- [x] Embedded assessed evidence: old/new contract excerpts, impact table, teammate review text, RED/GREEN output, code diff, regression counts, PR reviews + CI, deploy + smoke evidence, and metrics source tables.
- [x] Credential hygiene scan: 0 matches in included report-content Markdown and extracted PDF for the known seed-password marker, bearer/JWT-like token patterns, password assignments, or cookie-value assignments; the pre-existing synthetic test-fixture value was not reproduced.
- [x] Render check: 23-page PDF. Independent `pypdf` extraction verified ranges (A 5–9, B 10–16, C 17–19, D 20–22, Appendix 23); check-c screenshot is embedded on page 16. The builder's optional `pdftotext` was unavailable.
- [x] Final Lab 7 §5 checklist: **PASS (6/6 rows)**. Final sources/PDF secret audit: 0 matches. EV-07-035 is exactly 69 whitespace-delimited words. PDF SHA-256: `64bb21eb14a616c03d848d1294cd7168c9092985d269aa38eb4a2442e35f14be`.
- [ ] ⛔ User submits the PDF to LEB2; no submission was made by the agent.

---

## 5. Test file contract (so the implementer has one reasonable interpretation)

`server/tests/sprint-1/integration/fixed-interval-45.test.ts` — imports follow `admin-settings.test.ts` (`request`, `app` from `../../../src/app`, `prisma` from `../../../src/shared/database`, `cookiesOf` from `../../helpers`). Logins: `admin@appointly.local`, `doctor@appointly.local`, `patient.arisa@appointly.local` with the existing seed password pattern. `beforeAll`: log in 3 roles, snapshot `clinicSetting.findFirstOrThrow()`, set `startedAt = new Date()`. `afterAll`: `prisma.clinicSetting.update(original values)`; `auditLog.deleteMany({ entityId: settingId, actionType: 'CLINIC_SETTINGS_UPDATED', createdAt: { gte: startedAt } })`. `beforeEach`: force interval to `15` via prisma (so "same value" idempotence cannot hide a failure). Run-order independent.

---

## 6. Evidence registry

| ID | What | File |
| :-- | :--- | :--- |
| EV-07-000 | Baseline regression on pre-change code (server+client) | `evidence/ev-07-000-baseline-*.txt` |
| EV-07-001 | DB CHECK proof (migration line) | `evidence/ev-07-001-check-constraint.txt` |
| EV-07-002 | Usage grep | `evidence/ev-07-002-usages.txt` |
| EV-07-003 / 003a | Teammate (`Kamonnatt23`) review / team self-approval record | `evidence/contract-review.md`, [PR #41 approval](https://github.com/Piink7878/appointly-clinic-scheduling/pull/41#pullrequestreview-6091178665), [Issue #40 comment](https://github.com/Piink7878/appointly-clinic-scheduling/issues/40#issuecomment-7222642784) |
| EV-07-004 | Issue # | GitHub Issue [#40](https://github.com/Piink7878/appointly-clinic-scheduling/issues/40) |
| EV-07-005/006 | Baseline tag SHA / pre-change SHA | `v0.1.0-sprint1` (`9808f96`) / `staging` (`4c3b5d5`) |
| EV-07-007/008 | Contract commit(s) / RED commit | `7ad1241`, `67dba80`, `6fbed34` / _TBD_ |
| EV-07-009 | RED output (server+client) | `evidence/ev-07-009-red-*.txt` |
| EV-07-011 | Migration run + lint/tsc | `evidence/ev-07-011-*.txt` |
| EV-07-012 | Implementation commit(s) | git |
| EV-07-013 | GREEN output | `evidence/ev-07-013-green-*.txt` |
| EV-07-015/016 | Full server / client regression | `evidence/ev-07-015-*.txt` |
| EV-07-017 | Staging PR #41 review, CI, and merge | [PR #41](https://github.com/Piink7878/appointly-clinic-scheduling/pull/41), CI run `46178612215` |
| EV-07-018 | Release PR #42 approval review text | `evidence/ev-07-018-release-review.md` |
| EV-07-019 | Main merge SHA and `Deploy demo` run | `evidence/ev-07-019-release-merge.md` |
| EV-07-020 | Migration outcome and Cloud Run revision | `evidence/ev-07-020-deploy.md` |
| EV-07-021a–f | Post-deploy checks | `evidence/ev-07-021-smoke/` |
| EV-07-021 | Redacted post-deploy results and expected/actual table | `evidence/ev-07-021-smoke/ev-07-021-results.md` |
| EV-07-030–035 | Part C metrics, source tables, and counted interpretation | `evidence/metrics/ev-07-030-part-c-metrics.md` |
| EV-07-040 | Part D readiness and retrospective draft | `evidence/ev-07-040-part-d-readiness-retro.md` |

(All under `docs/labs/lab-07/evidence/`.)

---

## 7. Risk register

| Risk | Likelihood | Mitigation |
| :--- | :-: | :--- |
| Code-only change → prod `500` (DB CHECK) | **Was certain in draft v1** | Migration (§3.1) + DB-level tests R4/P3. |
| Local DB already has CHECK from init; RED run accidentally on migrated DB | Med | Run RED **before** applying the migration; assert output text. |
| Test leaves `ClinicSetting` at 45 → other tests/UI/prod drift | Med | §3.6; pollution check in Step 6; prod cleanup Step 9f. |
| Old client test flips and reviewer calls it "weakened" | Med | Documented in contract v1.1 + issue + PR description; only that assertion changes. |
| Teammate review slow → blocks implementation (due in 2 days) | **High** | Ask `Kamonnatt23` **today**; Step 3 review is the only critical-path gate; I prepare PR text and test code in the meantime *without committing them* (draft in scratch). |
| Branch protection blocks release merge | Low | Needs 1 approval + `test-and-docker`; plan for it. |
| CI Postgres lacks migration | Low | CI runs `prisma migrate deploy` before tests (`ci-docker.yml:134`). |
| Squash merge destroys evidence order | Low | Merge-commit only (§3.4). |
| 45 vs. Sprint 2 slot generation (`BR-013`) | Future | Out of scope; recorded as technical debt with owner. |
| Real password leaks into PDF/git | Med | Redaction + grep gate (Step 12). |
| `gh` missing | Certain | GitHub MCP tools / you click; no workaround via other hosts. |

---

## 8. Spec §5 submission checklist (final gate)

- [x] Request changes Sprint 1 behaviour; old/new rule precise; baseline + pre-change versions identified
- [x] Impact analysis, revised contract and review precede implementation in history (`git log --reverse` pasted in PDF)
- [x] Meaningful RED on old code → GREEN; relevant regression still covered
- [x] Review, CI, release version, deployment checks = one traceable chain
- [x] Five metrics reconcilable from embedded sources; interpretation ≤ 100 words
- [x] Readiness stated for maintained Sprint 1 scope; 3 retrospective answers; everything inside one PDF
- [x] No credential values in the PDF or new report assets; pre-existing synthetic test-fixture value not reproduced; failures/skips disclosed

---

## 9. Progress Log (update after every step)

| Step | Status | Date/time | Evidence / SHA / link | Notes |
| :-: | :-: | :-- | :-- | :-- |
| 0 Pre-flight + baseline | ✅ | 2026-11-27 22:52 | `ev-07-000-baseline-{server,client}.txt`, `ev-07-001`, `ev-07-002` | Clean tracked tree (`staging`=`4c3b5d5`), DB up to date, server 25/548 pass, client 10/320 pass, branch `maint/40-allow-45min-interval` created |
| 1 Issue | ✅ | 2026-11-27 22:52 | [Issue #40](https://github.com/Piink7878/appointly-clinic-scheduling/issues/40) | Created `maint: allow 45-minute fixed start interval (MNT-LAB7-01)` (`lab7`, `maintenance`) with team/self-approval recorded |
| 2 Impact analysis | ✅ | 2026-11-27 22:53 | `docs/labs/lab-07/impact-analysis.md` | Mapped exact SRS IDs, 6 dimensions (callers/validation/RBAC/persistence/history/migrations), and must-remain-unchanged matrix |
| 3 Contract + ⛔ teammate review (`Kamonnatt23`) | ✅ | 2026-11-28 23:50 | `7ad1241`, `67dba80`, `6fbed34`, `evidence/contract-review.md`, [PR #41](https://github.com/Piink7878/appointly-clinic-scheduling/pull/41), [Approval](https://github.com/Piink7878/appointly-clinic-scheduling/pull/41#pullrequestreview-6091178665) | `Kamonnatt23` approved `67dba80`; the contract review evidence was recorded before Step 4. PR #41 was later marked ready, reviewed, and merged to `staging` in Step 7. |
| 4 RED | ✅ | 2026-11-29 00:13 | `0feee13`, `ed59f69`, `ev-07-009-red-{server,client}.txt` | Server: expected R1–R5 fail (including DB CHECK violation), P1–P4 pass (5 failed / 16 passed). Client: the new 45 acceptance and option expectations fail (3 failed / 38 passed). Implementation remains unchanged. |
| 5 Implementation | ✅ | 2026-11-29 00:29 | `4530170`, `0423c08`, `ev-07-011-{migrate,lint,tsc}.txt`, `code-diff.patch` | Server validator and DB CHECK migration plus client options implemented in separate commits; migration applied; Prisma validation, lint, and server typecheck passed. |
| 6 GREEN + regression | ✅ | 2026-11-29 00:34 | `75c000d`, `ev-07-013-green-{server,client}.txt`, `ev-07-015-{server,server-rerun,login-timing-retry,client,client-build}.txt`, `ev-07-015-pollution-*.txt` | Focused tests green; full suites 569 server / 322 client pass; client build passes; DB restored to 15. First server run had one timing-sensitive login test failure, then isolated retry and full rerun passed. Playwright not run (no disposable `_test` DB). |
| 7 Staging PR | ✅ | 2026-11-29 02:15 | [PR #41](https://github.com/Piink7878/appointly-clinic-scheduling/pull/41), merge `047c9e105dc311c09a32c18d57dee36b6959d91e`, CI run `46178612215` | `Kamonnatt23` approved the implementation; `test-and-docker` passed on `898cad8`. Merged to `staging` with a merge commit (not squash). |
| 8 Release PR + deploy | ✅ | 2026-11-29 02:58 | [PR #42](https://github.com/Piink7878/appointly-clinic-scheduling/pull/42), `89633578fc0a2a1c88e997a4150db5d3bc36981e`, workflow run `46183627671`, `ev-07-018..020` | `Kamonnatt23` approved at 02:54:42; merged by merge commit at 02:54:55. `Deploy demo` succeeded; migration execution `s96ba5182-migrate-h522b` completed successfully; Cloud Run revision `s96ba5182-00007-6g2` serves 100% of traffic. |
| 9 Post-deploy checks | ✅ | 2026-11-29 03:50 | `evidence/ev-07-021-smoke/ev-07-021-results.md`, `ev-07-021c-admin-settings-45.png`, revision `s96ba5182-00007-6g2` | User-reported checks a–f passed: baseline 15, saved/read 45, invalid 7 rejected, DOCTOR 403, anonymous 401, and cleanup restored/verified 15. The UI screenshot for c is labeled Manual; no credentials are included. |
| 10 Metrics | ✅ | 2026-11-29 04:38 | `evidence/metrics/ev-07-030-part-c-metrics.md`, EV-07-030–035 | Five source-backed metrics retained; Issue #40 is CLOSED at `2026-11-28T21:12:44Z`, after the window, so M1 remains 0; PR #43 was closed without merge. The revised 69-word interpretation is included in the PDF. |
| 11 Readiness + retro | ✅ | 2026-11-29 04:01 | `evidence/ev-07-040-part-d-readiness-retro.md` | User approved READY for maintained Sprint 1 scope only, including debt/defects, limitations, contributions, AI-use, and retrospective answers; included in the PDF. |
| 12 PDF | ✅ | 2026-11-29 04:43 +07 | `reports/lab-07/Appointly-Lab7-Maintenance-Report.pdf`, SHA-256 `64bb21eb14a616c03d848d1294cd7168c9092985d269aa38eb4a2442e35f14be` | 23 pages; TOC ranges independently verified (A 5–9, B 10–16, C 17–19, D 20–22, Appendix 23); screenshot on page 16; EV-07-035 is 69 words; source/PDF secret scans 0 matches; §5 PASS 6/6. LEB2 submission remains the user's action. |

*End of plan — MNT-LAB7-01, 2026-11-27.*
