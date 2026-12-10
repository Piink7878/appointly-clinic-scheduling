# EV-07-020 — Migration and Cloud Run deployment

- Source: [Deploy demo run 46183627671](https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/46183627671)
- Workflow result: `success`
- Migration/deploy step `Verify image, migrate and deploy`: `success`
- Cloud Run migration job: `s96ba5182-migrate`
- Migration execution: `s96ba5182-migrate-h522b` — successfully completed
- Cloud Run service: `s96ba5182`
- Deployed revision: `s96ba5182-00007-6g2`
- Traffic after deployment: 100% to the latest revision
- Live service URL: https://s96ba5182-4d7hbszvwq-as.a.run.app
- Workflow built-in smoke test: passed for health, readiness/database, HTML, and public settings; optional login check was skipped because optional smoke credentials were not configured.

Sanitized workflow log excerpts:

```text
2026-11-28T19:58:22Z Execution [s96ba5182-migrate-h522b] has successfully completed.
2026-11-28T19:58:40Z Service [s96ba5182] revision [s96ba5182-00007-6g2] has been deployed and is serving 100 percent of traffic.
2026-11-28T19:58:44Z Traffic: 100% LATEST (currently s96ba5182-00007-6g2)
```
