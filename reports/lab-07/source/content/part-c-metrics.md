# EV-07-030–035 — Part C metrics and interpretation

**Repository:** `Piink7878/appointly-clinic-scheduling`  
**Observation window:** `2026-11-27T15:52:52Z` (Issue #40 created) through `2026-11-28T19:58:54Z` (Deploy demo completed).  
**GitHub snapshot:** `2026-11-29T04:38:06+07:00`.  
**Evidence basis:** GitHub Issues, Pull Requests, Actions runs, local regression logs, and the Lab 6 independent retest record.

## EV-07-030 / M1 — Completed Issues

**Definition:** Issues with a `closedAt` timestamp within the observation window.  
**Value:** **0 completed Issues.**

| Issue | Created (UTC) | Closed (UTC) | Snapshot status | Counted |
| :--- | :--- | :--- | :--- | :---: |
| [#40 — MNT-LAB7-01](https://github.com/Piink7878/appointly-clinic-scheduling/issues/40) | 2026-11-27T15:52:52Z | 2026-11-28T21:12:44Z | CLOSED | No; closed after the window |
| [#37 — DEF-AP-02 / DEF-AP-03](https://github.com/Piink7878/appointly-clinic-scheduling/issues/37) | 2026-11-25T18:51:14Z | 2026-11-26T15:41:14Z | CLOSED | No; closed before window |

No other Issue closure was found in the repository during the window. Issue #40 closed 1 hour, 13 minutes, and 50 seconds after the observation window ended, so the actual CLOSED snapshot status does not change M1's in-window value of 0.

## EV-07-031 / M2 — Merged Pull Requests

**Definition:** Pull Requests merged during the observation window; a closed unmerged PR is excluded.

| PR | Merge/close time (UTC) | Target | Outcome | Counted |
| :--- | :--- | :--- | :--- | :---: |
| [#41 — maintenance implementation](https://github.com/Piink7878/appointly-clinic-scheduling/pull/41) | 2026-11-28T19:15:33Z | `staging` | Merged; merge SHA `047c9e105dc311c09a32c18d57dee36b6959d91e` | Yes |
| [#43 — progress documentation](https://github.com/Piink7878/appointly-clinic-scheduling/pull/43) | Closed 2026-11-28T19:25:36Z | — | Closed without merging | No |
| [#42 — release](https://github.com/Piink7878/appointly-clinic-scheduling/pull/42) | 2026-11-28T19:54:55Z | `main` | Merged; merge SHA `89633578fc0a2a1c88e997a4150db5d3bc36981e` | Yes |

**Value:** **2 merged PRs** (`#41`, `#42`). PR #43 is explicitly excluded.

## EV-07-032 / M3 — Release-commit server test results

**Definition:** Server test suite outcome on the deployed release commit.  
**Value:** **569 passed / 569 total; 0 failed; 0 skipped.**

| Workflow/run | Commit | Job and command | Test result |
| :--- | :--- | :--- | :--- |
| [Deploy demo #46183627671](https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/46183627671) | `89633578fc0a2a1c88e997a4150db5d3bc36981e` | `test / test-and-docker`; server `npm test` (`vitest run`) | 26 test files passed; 569 passed, 0 failed, 0 skipped |

The server package's `test` script is `vitest run` (`server/package.json`). The same workflow's test job passed before deployment.

## EV-07-033 / M4 — UAT defect status

**Snapshot:** `2026-11-29T04:01:09+07:00`.  
**Resolution definition:** A defect is resolved when its corrective change is merged to `main` and the independent Lab 6 retest passes on the released version. An issue being closed alone is not sufficient.

| Defect | Severity | Status at snapshot | Evidence / disposition |
| :--- | :--- | :--- | :--- |
| DEF-AP-02 — duplicate/overlapping schedule exceptions | Major | Resolved | Issue #37 closed; fix PR #38 merged to `staging`, release PR #39 merged to `main`; independent TH-017 retest on revision `s96ba5182-00006-x6z` passed. |
| DEF-AP-03 — past-date exception API bypass | Major | Resolved | Same corrective release chain as DEF-AP-02; independent retest returned expected validation failures and passed. |
| DEF-AP-01 — idle access-token expiry without silent refresh | Minor | Known and accepted limitation | Independent retest says manual re-login restores access and no data/security leak was observed; remains documented, not fixed by MNT-LAB7-01. |

**Value:** 2 major defects resolved; 1 known minor limitation remains accepted.  
**Sources:** [Issue #37](https://github.com/Piink7878/appointly-clinic-scheduling/issues/37), [PR #38](https://github.com/Piink7878/appointly-clinic-scheduling/pull/38), [PR #39](https://github.com/Piink7878/appointly-clinic-scheduling/pull/39), and `docs/labs/lab-06/Retest-Acceptance-Decision-TH-017.md`.

## EV-07-034 / M5 — GitHub Actions workflow outcomes

**Definition:** Runs created within the observation window whose head branch is `staging`, `main`, or `maint/*`. Includes `Deploy demo` because it runs the release test job.  
**Value:** **7 success / 8 total (87.5%); 0 failed; 1 cancelled.** The cancelled run is not counted as a failure.

| Run | Created (UTC) | Workflow | Branch | Head SHA | Outcome |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [46029143703](https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/46029143703) | 2026-11-27T15:55:24Z | CI & Docker Build | `maint/40-allow-45min-interval` | `7ad1241` | success |
| [46034527746](https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/46034527746) | 2026-11-27T16:32:51Z | CI & Docker Build | `maint/40-allow-45min-interval` | `67dba80` | success |
| [46037275063](https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/46037275063) | 2026-11-27T16:52:44Z | CI & Docker Build | `maint/40-allow-45min-interval` | `6fbed34` | success |
| [46171490451](https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/46171490451) | 2026-11-28T17:37:40Z | CI & Docker Build | `maint/40-allow-45min-interval` | `c9e4b90` | cancelled |
| [46171591099](https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/46171591099) | 2026-11-28T17:38:50Z | CI & Docker Build | `maint/40-allow-45min-interval` | `ff02ec4` | success |
| [46178612215](https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/46178612215) | 2026-11-28T18:57:28Z | CI & Docker Build | `maint/40-allow-45min-interval` | `898cad8` | success |
| [46180489215](https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/46180489215) | 2026-11-28T19:18:38Z | CI & Docker Build | `staging` | `047c9e1` | success |
| [46183627671](https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/46183627671) | 2026-11-28T19:54:58Z | Deploy demo | `main` | `8963357` | success |

Run [46180558772](https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/46180558772) succeeded on `docs/MNT-LAB7-01-step8-progress`, but is outside the defined branch scope. It relates to PR #43, which closed without merging, and is therefore excluded from the 8-run total.

## EV-07-035 — Evidence-based interpretation

> Issue #40 missed automatic closure during the release window and required manual post-deploy closure at 2026-11-28T21:12:44Z, after the 19:58:54Z deployment cutoff; M1 remains 0. This creates a risk that releases go untracked. Before the next release / Final Delivery, Benyapha will add explicit `Closes #<id>` keywords to the `staging -> main` release PR checklist; Kamonnat will verify closure links before approving. Retain the cancelled CI run separately from failures.

**Word count:** 69 (whitespace-delimited; interpretation only).  
**Action owners/milestone:** Benyapha and Kamonnat, before the next release / Final Delivery. Issue #40 was closed manually after deployment.
