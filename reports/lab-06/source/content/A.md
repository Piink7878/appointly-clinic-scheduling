> **Role in this part: Product Team (TH-017, Appointly).** Spec reference: Lab 6 §3.1 and §4.1 (Part A). Everything in sections A.2–A.5 below is the UAT plan **exactly as handed to TH-045_P2** (`docs/labs/lab-06/uat-plan.md` on branch `sprint-1-staging`, commit `853e6a7`, evidence **EV-A-01**). The only change is that the shared test password, which appears in the original, is replaced by `<PASSWORD - delivered privately>`; the real value was sent through the private channel. Plan weaknesses that were discovered during execution are disclosed in Part C, section C.5.

## A.1 Handoff summary

| Item | Value |
| :--- | :--- |
| Product / team | **Appointly** — clinic appointment & scheduling; Product Team **TH-017 "2 auan"** |
| Independent UAT Team | **TH-045_P2 (EquipFlow)** — Norawit Mahaprom (67070501026), Pawarisa Thongchua (67070501032) |
| Accepted-for-test scope | Sprint 1 Engineering Contracts **F-001 … F-007** (DEC-017 baseline). Sprint 2 (booking, slots) and Sprint 3 (notifications, reports) are explicitly **out of scope**; their links show *Coming Soon* placeholders |
| Sprint 1 release tag | `v0.1.0-sprint1` → `9808f9657a4200f5dddf49412a276fc874ff4175` |
| Tested release (main) | `6b73bfdbf029343e4af3268d72e9364fbab12f52` (differs from the tag only by Lab 5 cloud-readiness; see 0.2) |
| Deployed service / revision | Cloud Run `s96ba5182`, revision `s96ba5182-00005-ch9`, 100% traffic, region `asia-southeast1` |
| URL | `https://s96ba5182-4d7hbszvwq-as.a.run.app` |
| Repository | `https://github.com/Piink7878/appointly-clinic-scheduling` |
| Test data | Synthetic, created by the idempotent seed `server/prisma/seed.ts`; six account labels (A.3) |
| Credentials | Delivered privately; **not** in Git or this PDF |
| Reset / clean-up | Option A: `gcloud run jobs execute s96ba5182-migrate --wait`; Option B: message TH-017 *"Please reset database for Appointly UAT"* (A.4.2) |
| Order of execution | Declared and justified in A.4.1 (cases are not fully independent) |
| Handoff message | Reproduced in A.6 (**EV-A-02**) |

### How the plan meets Lab 6 Part A

| Lab 6 §3.1 requirement | Where it is satisfied |
| :--- | :--- |
| ≥ 4 executable cases with ID, requirement/AC reference, purpose, role, preconditions, synthetic inputs, numbered actions, specific expected results | Six cases `UAT-AP-01` … `UAT-AP-06`, each with all fields (A.5) |
| **Normal domain journey** | `UAT-AP-01` — doctor builds a split-shift weekly schedule, persisted and read back |
| **Business-rule / boundary** | `UAT-AP-02` — overlapping shifts `422 INVALID_SCHEDULE_WINDOW`; service duration `481` min `400` (limit `1…480`) |
| **Forbidden role / ownership** | `UAT-AP-03` — patient denied admin pages/API (`403`), inactive account cannot log in (`403 ACCOUNT_INACTIVE`) |
| **State / history / persistence** | `UAT-AP-04` — settings persist across hard refresh, audit entry, logout revokes tokens (`401`) |
| Cases beyond the minimum for important ACs | `UAT-AP-05` (cross-entity: doctor-service assignment, duplicate `409`, patient directory filter) and `UAT-AP-06` (date exception/holiday) |
| Not a login-only checklist | Login is only a precondition; every case ends in a business assertion |
| Safe handoff: tag/commit/revision, URL, scope, roles, data setup, reset | Table above + A.3 (accounts) + A.4 (rules, reset) |
| Credentials given privately; labels and roles in the PDF | A.3.1 lists labels/roles/emails only |

### Coverage of the Sprint 1 scope by the six cases

| Feature | Acceptance criteria referenced in the plan | Case(s) |
| :--- | :--- | :--- |
| F-001 Auth & RBAC | AC-F001-01, -03, -04 | `UAT-AP-01` (login), `UAT-AP-03` (RBAC, inactive), `UAT-AP-04` (logout/revocation) |
| F-002 Patient profile | AC-F002-02 | `UAT-AP-03` (isolation/forbidden). *Profile field validation was not a separate case in the plan; TH-045_P2 added it as exploratory `UAT-AP-07` — see C.3.* |
| F-003 Doctor management | AC-F003-02 | `UAT-AP-05` (patient directory shows only active doctors) |
| F-004 Service catalog | AC-F004-03 | `UAT-AP-02` (duration bounds), `UAT-AP-05` |
| F-005 Doctor-service assignment | AC-F005-01, -02 | `UAT-AP-05` |
| F-006 Doctor self-schedule | AC-F006-01, -02, -03 | `UAT-AP-01`, `UAT-AP-02`, `UAT-AP-06` |
| F-007 Clinic settings & audit | AC-F007-01 | `UAT-AP-04` |

The plan text follows unchanged.

@include gen-A-plan.md

## A.6 Handoff message sent to TH-045_P2 (EV-A-02)

The message below is the private handoff note delivered with the plan on 24 November 2026 (file time 18:56 ICT). Password fields were already blank in the repository copy; the real values went through the private channel.

```text
[CPE334 Lab 6 — Part A UAT Handoff Package]
Product Team: TH-017 (2 auan — Kamonnat 67070501001, Benyapha 67070501030)
Independent UAT Team: TH-045_P2 (EquipFlow — Norawit 67070501026, Pawarisa 67070501032)

1) Assessed Live Deployment & Baseline:
- Live URL: https://s96ba5182-4d7hbszvwq-as.a.run.app
- Active Cloud Run Revision (100% traffic): s96ba5182-00005-ch9
- Assessed Main Release Commit: 6b73bfdbf029343e4af3268d72e9364fbab12f52
- Sprint 1 Release Tag (v0.1.0-sprint1): 9808f9657a4200f5dddf49412a276fc874ff4175
- UAT Plan & Execution Template: docs/labs/lab-06/uat-plan.md (attached / on sprint-1-staging)

2) Test Accounts (Private Delivery — Do NOT commit password to Git or PDF):
- ADMIN_USER (Full Clinic & Doctor Governance): admin@appointly.local
- DOCTOR_USER (Primary Doctor - Dr. Somchai Prasert): doctor@appointly.local
- DOCTOR_SEC (Secondary Doctor - Dr. Somchai Prasert Lead): doctor.somchai@appointly.local
- PATIENT_USER (Primary Patient - Arisa Wongsuwan): patient@appointly.local
- PATIENT_SEC (Secondary Patient): patient.arisa@appointly.local
- INACTIVE_USER (Deactivated Account for 403 test): inactive@appointly.local
  (passwords: delivered privately — omitted here)

3) Important Execution Rules (See Section 4.1 of uat-plan.md):
- Execute in this exact sequence so no case gets blocked or invalidates baseline data:
  1st UAT-AP-03 · 2nd UAT-AP-02 · 3rd UAT-AP-01 · 4th UAT-AP-06 · 5th UAT-AP-05 · 6th UAT-AP-04
- Out-of-Scope Sprint 2/3 Notice: appointment booking, slot selection and reports are planned for
  Sprint 2/3. "Coming Soon" placeholders are expected and compliant.
- DevTools Automation Snippets: every case in uat-plan.md includes a ready-to-paste Browser DevTools
  Console (F12) snippet that tests the API and prints sanitized JSON (no tokens/passwords).
- Database Reset: if you need the database reset to pristine baseline at any time, ping us in chat
  and we will trigger the scoped seed reset job immediately.
```

## A.7 Readiness statement

* Each case lists role, preconditions, literal inputs, numbered UI steps, a ready-to-paste console snippet and the exact expected UI/API result, so no verbal explanation was needed to start.
* The plan was executed by TH-045_P2 on 24 November 2026 against exactly this release. **It was not flawless:** four of the six supplied cases were first recorded as `BLOCKED` (unobservable `AuditLog`, read-back steps and one unexecuted positive assignment). Those weaknesses of *our plan* are analysed honestly in Part C, section C.5, and the blocked checks were closed by the retest in Part D.
* The deployed release, revision, tag and commit are identified here and in the version table (section 0.2). The corrected release that followed is tracked in Part D.
