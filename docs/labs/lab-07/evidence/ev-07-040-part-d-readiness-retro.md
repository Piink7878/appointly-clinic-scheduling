# EV-07-040 — Part D readiness and retrospective draft

**Draft for confirmation.** This verdict concerns only the maintained Sprint 1 change MNT-LAB7-01 / F-007, not completeness of the whole product or later-sprint work.

## Readiness checklist

| Area | Evidence and observed result | Status |
| :--- | :--- | :---: |
| Deployed version | PR #42 merge commit `89633578fc0a2a1c88e997a4150db5d3bc36981e`; Cloud Run revision `s96ba5182-00007-6g2` receives 100% traffic. | READY |
| Change and migration | `Deploy demo` run `46183627671` passed; migration execution `s96ba5182-migrate-h522b` completed successfully. | READY |
| Release review and CI | Kamonnatt23 approved PR #42; release `test / test-and-docker` passed on the merge commit. | READY |
| Automated regression | Release CI server suite: 569 passed, 0 failed, 0 skipped; client suite: 322 passed; client build passed. Local full server suite had one initial timing-sensitive login-test failure, then isolated retry and full rerun passed. | READY with limitation recorded |
| Browser E2E | Playwright E2E was not run locally because no disposable `_test` database was configured. This is not represented as a pass; the local browser-E2E gap remains. | FOLLOW-UP |
| Existing UAT defects | DEF-AP-02 and DEF-AP-03 are major and resolved under the merged-fix + independent-retest definition. DEF-AP-01 remains a known minor accepted limitation: idle access-token expiry requires manual re-login. | READY with limitation recorded |
| Post-deploy smoke | EV-07-021 checks a–f passed per the user's redacted output; unsupported `7` returned 400, DOCTOR/anonymous returned 403/401, and cleanup restored `15`. Check-c screenshot is explicitly **Manual**. | READY |
| Configuration and secrets | No new application configuration or secrets were introduced for this release. Smoke credentials are supplied by one-off environment variables and are not present in the evidence. | READY |
| Run instructions | Existing build/test/deploy instructions are unchanged. The production migration was applied by the deployment workflow; the smoke script documents its environment inputs. | READY |

### Defect status

| Defect | Severity | Status | Disposition |
| :--- | :--- | :--- | :--- |
| DEF-AP-02 — duplicate/overlapping schedule exceptions | Major | Resolved | Corrective PR #38 and release PR #39 merged; independent TH-017 retest passed. |
| DEF-AP-03 — past-date exception API bypass | Major | Resolved | Corrective PR #38 and release PR #39 merged; independent TH-017 retest passed. |
| DEF-AP-01 — idle access-token expiry without silent refresh | Minor | Known limitation, accepted | Manual re-login restores access; Lab 6 retest recorded no data/security leak. Not part of MNT-LAB7-01. |

## Technical debt

| Item | Impact | Priority | Disposition / action |
| :--- | :--- | :---: | :--- |
| Future appointment-slot generation must honor configured 45-minute intervals under BR-013. | The maintenance change enables the setting; incomplete candidate-slot support in later booking work could expose inconsistent availability. | High before Sprint 2 booking integration | Proposed owners: Benyapha and Kamonnat. Add 45-minute slot-generation and boundary tests before integrating the Sprint 2 booking flow. |
| Local Playwright E2E not run; no disposable `_test` DB was configured. | Browser rendering and end-to-end flows were not verified locally, despite API smoke and the manual UI screenshot. | Medium before final product release | Proposed owner: Benyapha; have Kamonnat review. Provision an isolated test DB and run the Playwright suite before final release. |
| Timing-sensitive login rate-limit test failed on the first local full-suite run. | A flaky test can obscure genuine regressions or make verification less repeatable. Isolated retry and full rerun passed; release CI passed. | Medium | Proposed owners: team. Investigate test timing/isolation and make the rate-limit test deterministic before the next full regression cycle. |
| F-007 SDS CHECK wording drift (`CHECK > 0`) was present in the baseline. | Stale documentation could mislead future schema changes. | Closed | Corrected to the actual allowed-interval constraint in commit `7ad1241`; resolved, not outstanding debt. Preserve this history in the final report. |

## Verdict

**READY — maintained Sprint 1 scope only.** The approved 45-minute interval change is deployed, the migration and release CI passed, the server/client regression results are green, and the live checks verified the changed value, invalid-value rejection, access control, and cleanup. This verdict does not claim that all product features are complete. DEF-AP-01 remains an accepted minor limitation, local Playwright E2E remains unverified, the timing-sensitive test needs follow-up, and the broader BR-013 slot-generation work must be confirmed before Sprint 2 booking integration.

## Retrospective

**What helped?** Revising and reviewing the contract before implementation, then keeping the contract, RED tests, implementation, and GREEN/regression work in the required commit order, made the database constraint impact visible before release. Kamonnatt23's review and the independent UAT retest provided separate checks beyond the author's tests.

**What hurt?** The first full local server run hit one timing-sensitive login-rate-limit test failure, and the local environment had no disposable `_test` database for Playwright. The isolated retry and full rerun passed, but the browser-E2E gap remains explicit.

**What will change?** Before the next release, the team will provision a disposable test database, run the Playwright suite, and stabilize the timing-sensitive rate-limit test. Before Sprint 2 booking integration, Benyapha and Kamonnat will add coverage confirming that candidate slots honor the configured 45-minute interval.

## Contributions

| Student | Observed contribution |
| :--- | :--- |
| Benyapha Rattanakhunodom (`67070501030`, `Piink7878`) | Authored the MNT-LAB7-01 change request and PR #41 implementation sequence; maintained the test/evidence trail; supplied the post-deploy smoke results and check-c screenshot. |
| Kamonnat Seetakhai (`67070501001`, `Kamonnatt23`) | Reviewed the contract before implementation; reviewed/approved PR #41 and approved release PR #42; requested description corrections before final approval. |

## AI-use declaration

AI assistance was used for repository analysis, implementation/test and documentation support, smoke-script drafting, and evidence organization. Human decisions and review are identified above; the live smoke run and screenshot were supplied by the user. No live passwords, cookies, or tokens are included in this draft; credentials remain environment-only. AI-assisted changes and any generated text must be reviewed by both students before the final PDF submission.

## Known limitations

- DEF-AP-01 remains an accepted minor limitation: an idle access token can expire without silent refresh; manual re-login restores access.
- The first local full server run had one timing-sensitive login-test failure; isolated retry and full rerun passed, and the release CI server suite passed.
- Playwright E2E was not run locally because no disposable `_test` database was configured.
- The independent UAT record also notes OBS-AP-01 (dirty-form guard / HH:mm wording); this maintenance change did not address or reclassify that observation.
- Sprint 2 candidate-slot generation must be checked against BR-013 for the 45-minute interval before booking-flow integration.
