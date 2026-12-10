## Report scope

This report documents MNT-LAB7-01, a bounded maintenance change to previously accepted Sprint 1 behavior: allowing the clinic administrator to configure a 45-minute `fixedStartIntervalMinutes`. The report covers the approved change, impact analysis and reviewed contract, test-first implementation and release, five evidence-backed metrics, and readiness for this maintained Sprint 1 scope.

The deployed release is `main` merge `89633578fc0a2a1c88e997a4150db5d3bc36981e`, revision `s96ba5182-00007-6g2`. This is not a declaration that all later-sprint product work is complete. `BR-013` slot generation remains a follow-up before the Sprint 2 booking flow is integrated.

### Evidence and scope conventions

- Evidence output is reproduced in this PDF; links to GitHub and repository files are supplementary corroboration.
- Passwords, session cookies, bearer tokens, and JWTs are not reproduced. Test code is excerpted with credential values omitted.
- RED results include both expected interval-related failures and any unrelated failure visible in that run. Later GREEN and regression outcomes are reported separately.
- The post-deploy smoke checks were run by the user. The check-c screenshot of the Admin Settings dropdown is explicitly classified as **Manual**.

## Evidence index

| ID | Evidence embedded in this report | Part |
| :--- | :--- | :---: |
| EV-07-001 | Pre-change PostgreSQL CHECK constraint and data precondition | A |
| EV-07-002 | Usage inventory for interval configuration | A |
| EV-07-003 | Kamonnatt23 contract review, feedback, and pre-implementation approval | A |
| EV-07-004 | Approved Issue #40 request, scope, acceptance criteria, and approval | A |
| EV-07-000 | Pre-change server and client regression baseline | B |
| EV-07-007 | Contract v1.1 revision and old/new excerpts | A |
| EV-07-008 | RED test setup and assertion excerpts | B |
| EV-07-009 | Actual server and client RED output | B |
| EV-07-011 | Local migration, lint, typecheck, and validation results | B |
| EV-07-012 | Implementation diff and ordered commit history | B |
| EV-07-013 | Focused server and client GREEN output | B |
| EV-07-015 | Full server/client regression, build, pollution, and retry outcomes | B |
| EV-07-017 | PR #41 implementation review, CI, and staging merge | B |
| EV-07-018 | PR #42 final teammate review | B |
| EV-07-019 | Main merge commit and Deploy demo run | B |
| EV-07-020 | Migration job and deployed Cloud Run revision | B |
| EV-07-021 | Live post-deploy smoke checks a-f | B |
| EV-07-021c | Manual Admin Settings screenshot showing 45 minutes | B |
| EV-07-030 | M1 - completed Issues | C |
| EV-07-031 | M2 - merged Pull Requests | C |
| EV-07-032 | M3 - release server suite | C |
| EV-07-033 | M4 - UAT defect status | C |
| EV-07-034 | M5 - scoped workflow outcomes | C |
| EV-07-035 | Evidence-based interpretation, 69 words | C |
| EV-07-040 | Readiness checklist, debt, retrospective, contributions, AI-use, limitations | D |
