## 0.1 Two teams, two products, two roles each

Lab 6 pairs two teams who swap roles. This PDF covers **both** responsibilities of team **TH-017** and keeps them apart:

| | **Product Team role** (our product: Appointly) | **UAT Team role** (partner's product: EquipFlow) |
| :--- | :--- | :--- |
| Team | **TH-017 "2 auan"** — กมนนัทธ์ สีทาไข (67070501001), เบญญาภา รัตนคุโณดม (67070501030) | **TH-017 "2 auan"** — the same two students |
| Counterpart | **TH-045_P2 (EquipFlow)** tests us — Norawit Mahaprom (67070501026), Pawarisa Thongchua (67070501032) | **TH-045_P2 (EquipFlow)** owns the product we test |
| Lab parts | **A** (we prepare and hand off UAT), **C** (we triage what we *received*), **D** (we fix, redeploy, get retested) | **B** (we execute their UAT), **C** (we *send* findings to them) |
| Who may accept | Only **TH-045_P2** can accept Appointly (Part D, section D.7) | Only TH-017 (as independent UAT Team) may confirm acceptance for EquipFlow; our initial run passed 6/6 cases with 2 minor findings (DEF-EF-01, DEF-EF-02), and final sign-off awaits EquipFlow's triage/disposition. |

**Who produced which evidence.** Every evidence row in section 0.4 carries a *Source* label:

* **Ours / independent** — executed by TH-017 against EquipFlow (Part B). These are the only results that count as our independent UAT.
* **Ours / product** — produced by TH-017 on our own repository (RED/GREEN logs, diff, PRs, CI, deployment, our own post-deploy smoke check). These support the fix but are **not** independent acceptance.
* **Partner** — produced by TH-045_P2 and handed to us (their defect report, retest captures, retest decision). We reproduce them as received and cite their evidence IDs; we do not claim to have produced them.

All data is synthetic. **No password, token or cookie value appears anywhere in this PDF**; accounts are identified by label and role only, and the shared test password was delivered privately.

## 0.2 Version table (tested Sprint 1 baseline → corrected release)

| Step | Git object | Date (ICT) | What it is | Cloud Run revision |
| :--- | :--- | :--- | :--- | :--- |
| Sprint 1 baseline | tag `v0.1.0-sprint1` → `9808f9657a4200f5dddf49412a276fc874ff4175` | 2026-11-15 | Sprint 1 feature release (F-001…F-007), contract frozen here | – |
| **First assessed release** | `main` `6b73bfdbf029343e4af3268d72e9364fbab12f52` (merge of PR #35) | 2026-11-21 | Lab 5 cloud-ready build handed to EquipFlow for UAT | `s96ba5182-00005-ch9` |
| Defective behaviour | same `6b73bfdb` | – | `POST …/exceptions` accepts duplicate/overlapping and past-date exceptions (DEF-AP-02, DEF-AP-03) | `…-00005-ch9` |
| Base of the fix branch | `staging` `e87f8405e2746c4cbb616fc6d2e891f4eb036938` | 2026-11-21 | `fix/37-schedule-exception-validation` branched here | – |
| RED test commit | `2d0dfab7a291f075d66c30a76c02a637aa48db3e` | 2026-11-26 01:52 | New failing regression tests (no code fix yet) | – |
| First fix | `237593115deca5c207184932f5f2ea529bf0d4da` | 2026-11-26 01:58 | Past-date guard + overlap/duplicate guard | – |
| Review hardening | `abfd14244311f9d24a6b1558e4ce9297cf13664b` | 2026-11-26 21:05 | Serializable transaction + retry, more tests (answers teammate review) | – |
| Staging merge (PR #38) | `a56bc2887d3819720e6cf6c7113f5cdf45d7f61e` | 2026-11-26 21:47 | Merge into `staging` | – |
| **Corrected release (PR #39)** | `main` `10d4a3c664b6461c2ecb2a5b7b0591ab4fed1d4f` | 2026-11-26 22:41 | Merge of `staging` into `main`; Deploy demo run #11 | **`s96ba5182-00006-x6z`** |

*Why `6b73bfdb` is not the tag commit.* The tag was cut at the Sprint 1 release; between the tag and `6b73bfdb` only Lab 5 cloud-readiness work was merged. The only difference in application source is `client/src/modules/auth/LoginPage.tsx` (production login hints hidden); no Sprint 1 feature code changed (checked with `git diff --stat 9808f96 6b73bfd -- server/src client/src`). The Sprint 1 contract and acceptance criteria were therefore unchanged for UAT. Merge commits explain every other SHA difference in the table: a pull request produces a merge commit whose SHA differs from its feature-branch head.

## 0.3 Final outcome in one table

| Question | Answer |
| :--- | :--- |
| Initial independent decision on `6b73bfdb` (24 Nov 2026) | **Not Accepted** — 2 Major release-blocking defects (DEF-AP-02, DEF-AP-03) |
| Defects corrected | DEF-AP-02 (Major), DEF-AP-03 (Major) — RED → GREEN → PR review → CI → release → retest, Part D |
| Defect left open | DEF-AP-01 (Minor) — recorded as a known limitation, accepted by the UAT team |
| Final independent decision (27 Nov 2026) | **Accepted with explicitly documented minor limitations**, tested release `10d4a3c6` / `s96ba5182-00006-x6z` |
| Our independent UAT of EquipFlow | 6 / 6 cases **PASS** (2 with minor findings), 0 FAIL, 0 BLOCKED; 2 minor findings reported (DEF-EF-01, DEF-EF-02) |

## 0.4 Evidence index

Each evidence ID is cited in the Part named in the last column. *Mode*: **M** = manual (human at the browser), **A** = automated test/CI output, **D** = document or record.

| ID | Source | Mode | What it shows | Time (ICT) | Tested version | Part |
| :--- | :--- | :---: | :--- | :--- | :--- | :---: |
| EV-A-01 | Ours / product | D | Executable UAT plan `uat-plan.md` (6 cases, accounts, run order, reset), as committed on `sprint-1-staging` | 2026-11-24 | `6b73bfdb` / `…-00005-ch9` | A |
| EV-A-02 | Ours / product | D | Private handoff message to TH-045_P2 (URL, revision, tag, account labels, run order, reset) | 2026-11-24 18:56 | `6b73bfdb` / `…-00005-ch9` | A |
| EV-TH017-01A | Ours / independent | M | EquipFlow UAT-EF-01A normal journey: borrower login, request `CPE-RPI-001` → `RESERVED`, quota 2/3 | 2026-11-24 20:24:48 | EquipFlow `8217beff` / `equipflow-00009-kns` | B |
| EV-TH017-01B | Ours / independent | M | UAT-EF-01B custodian checkout: loan created, item `CHECKED_OUT`, due date exactly 7 days | 2026-11-24 20:27:34 | same | B |
| EV-TH017-02 | Ours / independent | M | UAT-EF-02 business-rule: quota 3/3 blocks a new request (`400 EXCEEDS_ACTIVE_QUOTA`), state unchanged | 2026-11-24 20:15:54 | same | B |
| EV-TH017-03 | Ours / independent | M | UAT-EF-03 business-rule: `MAINTENANCE` / `CHECKED_OUT` items rejected (`400 ITEM_NOT_AVAILABLE`), inventory unchanged | 2026-11-24 20:19:14 | same | B |
| EV-TH017-04 | Ours / independent | M | UAT-EF-04 forbidden role: borrower at `/custodian/desk`, `401`/`403`, no data disclosed; DEF-EF-01 | 2026-11-24 19:52:33 | same | B, C |
| EV-TH017-05 | Ours / independent | M | UAT-EF-05 ownership isolation + per-session logout revocation (`TOKEN_REVOKED`) | 2026-11-24 20:54:40 | same | B |
| EV-TH017-06A | Ours / independent | M | UAT-EF-06 persistence after hard refresh and re-login; DEF-EF-02 | 2026-11-24 20:32:58 | same | B, C |
| EV-TH017-06B | Ours / independent | M | UAT-EF-06 custodian *Active Loans Monitor* shows the persisted loan | 2026-11-24 20:32:58 | same | B |
| EV-C-01 | Partner | D | TH-045_P2 execution and defect report on Appointly (v1.4.1, PR #49): 11 cases, 3 defects, 2 observations | 2026-11-24 22:16–23:44 | `6b73bfdb` / `…-00005-ch9` | C |
| EV-C-02 | Ours / product | D | Our triage and fix-commitment record, GitHub Issue #37 (`bug`, `lab6`) | 2026-11-26 01:51 | – | C, D |
| EV-C-03 | Ours / independent | D | Our outgoing findings DEF-EF-01 and DEF-EF-02 to EquipFlow | 2026-11-24 | EquipFlow `8217beff` | C |
| EV-D-01 | Ours / product | D | Issue #37 text, state `closed`/`completed` | 2026-11-26 15:41Z | – | D |
| EV-D-02 | Ours / product | A | **RED** — command, base/RED commit, 1 passed / 3 failed, assertion output | 2026-11-26 01:52 | `2d0dfab` | D |
| EV-D-03 | Ours / product | A | **GREEN** — same test file, 7 passed / 0 failed | 2026-11-26 21:03 | `abfd142` | D |
| EV-D-04 | Ours / product | A | Regression: server 25 files / 548 tests, lint+typecheck, client 10 files / 320 tests, 0 failed | 2026-11-26 | `abfd142` | D |
| EV-D-05 | Ours / product | D | Code diff of the fix (`scheduleValidator.ts`, `service.ts`) | 2026-11-26 | `e87f840`→`10d4a3c` | D |
| EV-D-06 | Ours / product | D | PR #38 and its two reviews (CHANGES_REQUESTED → APPROVED), full review text | 2026-11-26 | head `d394897` | D |
| EV-D-07 | Ours / product | D | Release PR #39 and its review (APPROVED) | 2026-11-26 | head `c037faf` | D |
| EV-D-08 | Ours / product | M | GitHub Actions *Deploy demo* #11: `test` ✓, `deploy` ✓, smoke test passed, image tag `10d4a3c6…` | 2026-11-26 ~22:41 | `10d4a3c6` | D |
| EV-D-09 | Ours / product | M | Cloud Run Revision History: `s96ba5182-00006-x6z` receives 100% traffic | 2026-11-26 23:54 | `…-00006-x6z` | D |
| EV-D-10 | Partner | D | Retest and final acceptance decision received from TH-045_P2 | 2026-11-27 01:27–03:15 and 18:27–18:32 | `10d4a3c6` / `…-00006-x6z` | D |
| EV-D-11 | Partner | M | Retest DEF-AP-02 Path A: duplicate full-day `HOLIDAY` → `409`, UI conflict alert | 2026-11-27 | `…-00006-x6z` | D |
| EV-D-12 | Partner | M | Retest DEF-AP-02 Path B: partial `13:00–17:00` over full-day → `409`, UI alert | 2026-11-27 | `…-00006-x6z` | D |
| EV-D-13 | Partner | M | Retest DEF-AP-03: `exceptionDate 2020-01-01` → `400` | 2026-11-27 | `…-00006-x6z` | D |
| EV-D-14 | Partner | M | Retest DEF-AP-03 boundary: yesterday `2026-11-26` → `400` | 2026-11-27 | `…-00006-x6z` | D |
| EV-D-15 | Partner | M | UAT-AP-06 sanity: `Holiday added for Wed, 20 Jan 2027` | 2026-11-27 | `…-00006-x6z` | D |
| EV-D-16 | Partner | M | UAT-AP-06 sanity: the same holiday deleted again (clean-up) | 2026-11-27 | `…-00006-x6z` | D |
| EV-D-17 | Partner | M | Partial-over-partial overlap rejected (UI alert, `409`); only one partial persisted | 2026-11-27 | `…-00006-x6z` | D |
| EV-D-18 | Partner | M | Non-overlapping partials accepted (`09:00–12:00`, `13:00–18:07`) while overlap blocked (`409`) | 2026-11-27 | `…-00006-x6z` | D |
| EV-D-19 | Partner | M | Closure: UAT-AP-02 overlap `422`, dup `409`, past `400`, today `201`, reverse full-over-partial `409`, adjacent `201` | 2026-11-27 18:31:15 | `…-00006-x6z` | D |
| EV-D-20 | Partner | M | Closure UAT-AP-03: inactive login `403`, "Account Suspended" alert | 2026-11-27 18:27:06 | `…-00006-x6z` | D |
| EV-D-21 | Partner | M | Closure UAT-AP-03: patient `PATCH /admin/settings` → `403`, clinic name unchanged | 2026-11-27 | `…-00006-x6z` | D |
| EV-D-22 | Partner | M | Closure UAT-AP-03/UAT-AP-07: `/unauthorized` page, `403` on admin patients, blank-name / future-DOB `400`, profile round-trip `200` | 2026-11-27 18:28:50 | `…-00006-x6z` | D |
| EV-D-23 | Partner | M | F-002 validation (UAT-AP-07): blank name `400`, future date of birth `400`, form message and disabled future dates | 2026-11-27 | `…-00006-x6z` | D |
| EV-D-24 | Partner | M | Closure UAT-AP-02/05: service 481 min `400`, assignment `201` + filter + unassign `200`, invalid timezone `400` | 2026-11-27 18:32:47 | `…-00006-x6z` | D |
| EV-D-25 | Ours / product | A | GitHub check-runs for the commits in the chain (`test-and-docker` success, `deploy` success) | 2026-11-26 | see table | D |
| EV-D-26 | Ours / product | A | Read-only post-deploy smoke from our side (health, public settings, HTML) — **not independent** | 2026-11-27 21:26 | `…-00006-x6z` | D |
