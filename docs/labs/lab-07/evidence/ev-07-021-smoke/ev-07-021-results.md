# EV-07-021 — Post-deploy smoke evidence

**Status:** User-reported live smoke run; assistant did not run the script against production.  
**Date:** 2026-11-28 UTC (2026-11-29 Asia/Bangkok)  
**Deployed revision:** `s96ba5182-00007-6g2`  
**Live service:** `https://s96ba5182-4d7hbszvwq-as.a.run.app`  
**Credentials:** Not recorded. The supplied transcript's synthetic account identifiers are omitted and both password prompts remain redacted.

| ID | Time (UTC) | Action | Expected | Actual | Result / mode |
| :-: | :--- | :--- | :--- | :--- | :--- |
| setup | 2026-11-28T20:47:26Z | ADMIN login and role verification | HTTP 200; ADMIN role | HTTP 200; role verified | PASS — automated |
| a | 2026-11-28T20:47:26Z | GET `/api/v1/settings/public`; capture original interval | HTTP 200; original `15` | HTTP 200; original `15` | PASS — automated |
| b | 2026-11-28T20:47:26Z | ADMIN PATCH interval to `45` | HTTP 200; saved value `45` | HTTP 200; saved value `45` | PASS — automated |
| c | 2026-11-28T20:47:27Z | GET public settings; verify Admin Settings dropdown | HTTP 200; API and UI show `45` minutes | HTTP 200; API interval `45`; screenshot shows `45 minutes` | PASS — API automated; UI screenshot **Manual** |
| d | 2026-11-28T20:50:27Z | ADMIN PATCH unsupported interval `7` | HTTP 400; interval remains `45` | HTTP 400; interval remained `45` | PASS — automated |
| e | 2026-11-28T20:50:28Z | DOCTOR PATCH and anonymous PATCH | HTTP 403 and HTTP 401 | HTTP 403 and HTTP 401 | PASS — automated |
| f | 2026-11-28T20:50:28Z | Restore original interval and verify | HTTP 200; value returns to `15` | Restored and verified original `15` | PASS — automated cleanup in `finally` |

### Redacted output excerpt

```text
[2026-11-28T20:47:26Z] PASS setup: ADMIN login -> HTTP 200; role verified.
[2026-11-28T20:47:26Z] PASS a: public settings -> HTTP 200; original interval=15.
[2026-11-28T20:47:26Z] PASS b: ADMIN PATCH interval 45 -> HTTP 200; saved value=45.
[2026-11-28T20:47:27Z] PASS c: public settings -> HTTP 200; interval=45.
Manual browser check: Admin Settings dropdown showed "45 minutes"; screenshot captured before continuing.
[2026-11-28T20:50:27Z] PASS d: ADMIN PATCH interval 7 -> HTTP 400; interval remained 45.
[2026-11-28T20:50:28Z] PASS e: DOCTOR PATCH -> HTTP 403; anonymous PATCH -> HTTP 401.
[2026-11-28T20:50:28Z] PASS f: restored and verified original interval=15.
[2026-11-28 20:50:28  Z] PASS smoke: checks a-e completed and check f restored the original interval.
```

The final line is preserved with the extra whitespace before `Z` as it appeared in the user-provided transcript; its time is normalized to `2026-11-28T20:50:28Z` in the table. The screenshot for check c is [`ev-07-021c-admin-settings-45.png`](./ev-07-021c-admin-settings-45.png). The script is [`smoke.ps1`](./smoke.ps1).
