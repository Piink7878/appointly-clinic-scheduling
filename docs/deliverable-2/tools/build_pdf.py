#!/usr/bin/env python3
"""Builds the single self-contained Deliverable 2 PDF.

Usage: python3 docs/deliverable-2/tools/build_pdf.py OUT.pdf
Everything quoted below is read from the repository (specs, tests, evidence files, git log) at build time.
Items only the team can produce are rendered as TEAM TO COMPLETE boxes; nothing is invented.
"""
import html, pathlib, re, subprocess, sys, datetime
import markdown

ROOT = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import traceability as T  # noqa: E402

def sh(*a):
    return subprocess.run(a, cwd=ROOT, capture_output=True, text=True).stdout.strip()

HEAD = sh("git", "rev-parse", "HEAD")
SHORT = HEAD[:7]
BRANCH = sh("git", "rev-parse", "--abbrev-ref", "HEAD")
TODAY = "2026-12-06"
REPO = "https://github.com/Piink7878/appointly-clinic-scheduling"
TAG_PLANNED = "v0.2.0-sprint2"

def read(p):
    return (ROOT / p).read_text()

def evid(p, tail=None, head=None):
    t = read(p).rstrip("\n")
    lines = t.split("\n")
    if head:
        lines = lines[:head]
    if tail:
        lines = lines[-tail:]
    return "\n".join(lines)

def slice_md(path, start_pat, end_pat=None):
    t = read(path)
    i = t.index(start_pat)
    j = t.index(end_pat, i + 1) if end_pat else len(t)
    return t[i:j].rstrip() + "\n"

def demote(md, n=1):
    return re.sub(r"^(#+) ", lambda m: "#" * (len(m.group(1)) + n) + " ", md, flags=re.M)

def code(s, lang=""):
    return f"\n```{lang}\n{s}\n```\n"

def fig(name, caption, w=640):
    """Screenshot supplied by the team, stored in docs/evidence/deliverable-2/screenshots/."""
    path = ROOT / "docs/evidence/deliverable-2/screenshots" / name
    assert path.exists(), path
    cap = html.escape(caption, quote=True)
    return f'<p style="page-break-inside:avoid;margin:6pt 0"><img src="{path}" width="{w}" alt="{cap}"><br><i>{cap}</i></p>'

def tbc(text="TEAM TO COMPLETE"):
    return f'<span class="tbc">{text}</span>'

# ---------------------------------------------------------------- Part B helpers
AC_MAP = {  # AC -> (tests, result)
 "AC-F001-05": ("integration/account.test.ts", "PASS (team run)"),
 "AC-F001-06": ("unit/timezone-validation.test.ts (schema); integration/account.test.ts (409)", "PASS (unit + team run)"),
 "AC-F001-07": ("integration/account.test.ts", "PASS (team run)"),
 "AC-F001-08": ("integration/account.test.ts", "PASS (team run)"),
 "AC-F002-04": ("integration/account.test.ts", "PASS (team run)"),
 "AC-F002-05": ("gates/route-guards.test.ts (401/403, 400); integration/account.test.ts", "PASS (gate + team run)"),
 "AC-F008-01": ("integration/schedule-conflicts.test.ts", "PASS (team run)"),
 "AC-F008-02": ("integration/schedule-conflicts.test.ts", "PASS (team run)"),
 "AC-F008-03": ("integration/schedule-conflicts.test.ts", "PASS (team run)"),
 "AC-F008-04": ("integration/schedule-conflicts.test.ts", "PASS (team run, after test fix 56df50f)"),
 "AC-F009-01": ("unit/slotEngine.test.ts; integration/booking.test.ts", "PASS (unit + team run)"),
 "AC-F009-02": ("unit/slotEngine.test.ts", "PASS"),
 "AC-F009-03": ("unit/slotEngine.test.ts (180/181 min, interval 45, custom hours)", "PASS"),
 "AC-F009-04": ("integration/booking.test.ts", "PASS (team run)"),
 "AC-F010-01": ("integration/booking.test.ts", "PASS (team run)"),
 "AC-F010-02": ("unit/slotEngine.test.ts; unit/timezone-validation.test.ts; integration/booking.test.ts", "PASS (unit + team run)"),
 "AC-F010-03": ("gates/route-guards.test.ts; integration/booking.test.ts", "PASS (gate + team run)"),
 "AC-F011-01": ("integration/concurrency.test.ts", "PASS (team run)"),
 "AC-F011-02": ("sql/gist-exclusion.sql (19 scenarios on PG16)", "PASS"),
 "AC-F011-03": ("unit/policy.test.ts (replay comparison); integration/concurrency.test.ts", "PASS (unit + team run)"),
 "AC-F012-01": ("integration/booking.test.ts", "PASS (team run)"),
 "AC-F012-02": ("integration/booking.test.ts; gates/route-guards.test.ts (401)", "PASS (gate + team run)"),
 "AC-F013-01": ("integration/list-and-access.test.ts (scoping, filters, pagination, scope, invalid params)", "PASS (team run 21:07; added after PR #46 review)"),
 "AC-F013-02": ("integration/booking.test.ts; gates/route-guards.test.ts (limit=101, page=0 → 400)", "PASS (gate + team run)"),
 "AC-F014-01": ("integration/lifecycle.test.ts", "PASS (team run)"),
 "AC-F014-02": ("integration/lifecycle.test.ts; unit/policy.test.ts", "PASS (unit + team run)"),
 "AC-F014-03": ("unit/policy.test.ts (exactly 24 h, 1 min less, admin reason); integration/lifecycle.test.ts", "PASS (unit + team run)"),
 "AC-F015-01": ("integration/lifecycle.test.ts", "PASS (team run)"),
 "AC-F015-02": ("unit/policy.test.ts (all status pairs); gates/route-guards.test.ts; integration/lifecycle.test.ts", "PASS (unit + gate + team run); unassigned-doctor 404 PASS (list-and-access.test.ts, team run 21:07)"),
 "AC-F015-03": ("integration/lifecycle.test.ts (snapshot, NFR-014)", "PASS (team run)"),
 "AC-F016-01": ("STS-S3-006 (planned)", "PLANNED — feature not built"),
 "AC-F016-02": ("STS-S3-006 (planned)", "PLANNED — feature not built"),
 "AC-F016-03": ("STS-S3-006 (planned)", "PLANNED — feature not built"),
 "AC-F017-01": ("sprint-3/unit/reminderPolicy.test.ts", "PASS (rule)"),
 "AC-F017-02": ("sprint-3/unit/reminderPolicy.test.ts", "PASS (rule)"),
 "AC-F017-03": ("sprint-3/unit/reminderPolicy.test.ts", "PASS (rule); no worker yet"),
 "AC-F018-01": ("STS-S3-004 (planned)", "PLANNED — API written, no integration test"),
 "AC-F018-02": ("gates/route-guards.test.ts (patient 403, anonymous 401)", "PARTIAL: gate PASS, doctor-own scoping PLANNED"),
 "AC-F018-03": ("sprint-3/unit/reportAggregate.test.ts", "PASS (aggregation)"),
 "AC-F019-01": ("STS-S3-005 (planned)", "PLANNED — API written, no integration test"),
 "AC-F019-02": ("gates/route-guards.test.ts (403; impossible date 400); sprint-3/unit/reportRange.test.ts (366 ok, 367 rejected, leap year, from>to)", "PARTIAL: gate PASS; boundary rule PASS (unit); HTTP-level 400 PLANNED"),
 "AC-F019-03": ("sprint-3/unit/reportAggregate.test.ts", "PASS (aggregation)"),
}

def ac_table():
    txt = read("specs/sprints/sprint-2-contracts.md") + read("specs/sprints/sprint-3-contracts.md")
    rows = ["| AC | Type | Feature | Criterion | Test(s) | Result |", "| :-- | :-- | :-- | :-- | :-- | :-- |"]
    for m in re.finditer(r"^\| (AC-F\d{3}-\d{2}) \| ([^|]+) \| (F-\d{3}) \| (.*) \|$", txt, re.M):
        ac, typ, f, body = m.groups()
        t, r = AC_MAP[ac]
        rows.append(f"| {ac} | {typ.strip()} | {f} | {body.strip()} | {t} | **{r}** |")
    return "\n".join(rows)

def completion_table():
    rows = ["| Feature | Acceptance criteria | Implementation (files) | Executed verification | Result | Release |", "| :-- | :-- | :-- | :-- | :-- | :-- |"]
    impl = {
     "F-001": ("`auth/{validation,service,controller,index}.ts`", "AC-F001-05..08"),
     "F-002": ("`patients/*`, `routes/admin.ts`", "AC-F002-04..05"),
     "F-008": ("`schedules/scheduleConflicts.ts` + hooks in schedules service/controller", "AC-F008-01..04"),
     "F-009": ("`appointments/slotEngine.ts`, `service.ts`, `doctors/index.ts` (availability)", "AC-F009-01..04"),
     "F-010": ("`appointments/{service,controller,validation}.ts`", "AC-F010-01..03"),
     "F-011": ("migration `20261129090000_sprint2_appointments` (GiST), service advisory lock + idempotency", "AC-F011-01..03"),
     "F-012": ("`appointments/service.ts` (admin path)", "AC-F012-01..02"),
     "F-013": ("`appointments/service.ts` (list/get/history)", "AC-F013-01..02"),
     "F-014": ("`appointments/{policy,service}.ts`", "AC-F014-01..03"),
     "F-015": ("`appointments/{policy,service}.ts`, `AppointmentHistory`", "AC-F015-01..03"),
    }
    for f, (files, acs) in impl.items():
        ex, wr, res = T.FEAT[f][2], T.FEAT[f][3], T.FEAT[f][4]
        rows.append(f"| {f} | {acs} | {files} | {ex.replace('server/tests/', '')} | {res} | in {TAG_PLANNED} |")
    return "\n".join(rows)

def tdd_log():
    out = sh("git", "log", "--reverse", "--format=%h  %ad  %s", "--date=format:%Y-%m-%d %H:%M", f"8963357..{HEAD}")
    return "\n".join(l[:170] for l in out.split("\n"))

def matrix_table():
    L = T.build(SHORT)
    rows = ["| Req | Feature | Sprint | AC / NFR verification | Planned test | Actual file / test | Result | Version |", "| :-- | :-- | :-- | :-- | :-- | :-- | :-- | :-- |"]
    for r in L:
        cells = [c.replace("|", "/").replace("server/tests/", "").replace("sprint-2/", "s2/").replace("sprint-3/", "s3/") for c in r]
        rows.append("| " + " | ".join(cells) + " |")
    return "\n".join(rows), L

def count_results(L):
    from collections import Counter
    c = Counter()
    for r in L:
        parts = [x for x in r[6].split(" / ") if not x.startswith("S1 PASS")]
        res = " / ".join(parts) if parts else r[6]
        if not parts: c["Sprint 1 only (Lab 6/7 evidence)"] += 1
        elif "NOT BUILT" in res: c["Not built"] += 1
        elif "PARTIAL" in res: c["Partly verified (see row)"] += 1
        elif "PLANNED" in res: c["Planned, no test yet"] += 1
        elif "PASS" in res: c["Executed PASS"] += 1
        else: c["Other (review / team to verify)"] += 1
    return c

# ---------------------------------------------------------------- the document
def build_md(toc_pages=None):
    matrix_md, L = matrix_table()
    cnt = count_results(L)
    cnt_rows = "\n".join(f"| {k} | {v} |" for k, v in sorted(cnt.items(), key=lambda kv: -kv[1]))
    c = []
    A = c.append

    A(f"""# Part A — Sprint 1 continuity and change / defect register

## A1. Sprint 1 baseline carried into Sprint 2

| Item | Value | Source |
| :-- | :-- | :-- |
| Sprint 1 immutable tag | `v0.1.0-sprint1` → `9808f9657a4200f5dddf49412a276fc874ff4175` | Deliverable 1 |
| Lab 5 build on `main` | `6b73bfdbf029343e4af3268d72e9364fbab12f52` (Cloud Run revision `s96ba5182-00005-ch9`) | Lab 5 report |
| Lab 6 corrected release | `10d4a3c664b6461c2ecb2a5b7b0591ab4fed1d4f` (revision `s96ba5182-00006-x6z`), accepted by TH-045_P2 on 27 Nov 2026: *Accepted with documented minor limitations* | Lab 6 UAT report |
| Lab 7 release (Sprint 2 base) | `89633578fc0a2a1c88e997a4150db5d3bc36981e` (PR #42, revision `s96ba5182-00007-6g2`) | Lab 7 maintenance report |
| Deployed URL (last accepted) | https://s96ba5182-4d7hbszvwq-as.a.run.app | Lab 5–7 reports |
| Sprint 2 candidate | Merged into `staging` through PR #46, #48 and #49, and into `main` by release PR #50 (merge commit `6c80d64`); tag `{TAG_PLANNED}` created on `6c80d64` | this document |

Sprint 1 features F-001…F-007 stay in force. Sprint 2 only **extends** F-001 (self-registration, password change) and F-002 (patient status toggle); it does not change their Sprint 1 behaviour. The Sprint 1 regression evidence is in section E3.

## A2. Change and defect register

| ID | Source | Feature | Decision | Status | Fix release | Retest |
| :-- | :-- | :-- | :-- | :-- | :-- | :-- |
| DEF-AP-01 | Lab 6 UAT | F-001 | Minor: an idle session returns 401 instead of a friendly prompt | **Accepted limitation** (not fixed) | — | n/a |
| DEF-AP-02 | Lab 6 UAT | F-007 | Major: duplicate / overlapping schedule exceptions were accepted. Issue #37 → PR #38 → PR #39 | **Fixed** | `10d4a3c6` (rev `…00006-x6z`) | PASS, EV-D-11/12/19 |
| DEF-AP-03 | Lab 6 UAT | F-007 | Major: schedule exceptions in the past were accepted (same chain) | **Fixed** | `10d4a3c6` | PASS, EV-D-13/14/19 |
| OBS-AP-01 | Lab 6 UAT | F-006 | HH:MM wording / dirty-form guard | Not a defect | — | n/a |
| OBS-AP-02 | Lab 6 UAT | F-007 | No audit viewer | Not a defect (out of MVP scope) | — | n/a |
| BLK-AP-02, -03, -05 | Lab 6 UAT | test plan | Plan weaknesses E-1…E-6 corrected | Closed | `10d4a3c6` | PASS |
| BLK-AP-04 | Lab 6 UAT | test plan | Not re-run | Open, limitation L-1 | — | not re-run |
| MNT-LAB7-01 | Lab 7 maintenance | F-007 | Add 45-minute fixed start interval. Issue #40 → PR #41 (staging, `047c9e1`) → PR #42 (main, `8963357`) | **Closed** (closed manually after deploy) | `89633578` (rev `…00007-6g2`) | Lab 7 CI |
| DEF-S2-01 | Sprint 2 first real run (5 Dec) | F-009/F-010 | Major: availability and booking returned HTTP 500 — a string was passed to a `@db.Date` column | **Fixed** | candidate `b978502` | PASS: 29/29 team run |
| DEF-S2-03 | Sprint 1 regression run (5 Dec) | F-001 guard test | Minor: Sprint 1 route-protection matrix did not list the 10 new Sprint 2 routes | **Fixed** (routes classified in `route-guards.test.ts`) | candidate `86c9ffc` | PASS: `route-guards.test.ts` 91/91, team run 5 Dec 20:13 |
| DEF-S2-04 | PR #46 review (5 Dec) | F-019 | Minor: report range check `from + 366 < to` let a 367-day inclusive range through (AC-F019-02 allows at most 366) | **Fixed** (`reportRangeError`, limit `from + 365`) | candidate `cc036cf` | PASS: `reportRange.test.ts` 7/7; the 367-day case fails on the old rule (checked) |
| DEF-S2-05 | PR #48 review (5 Dec) | F-010 UI | Major (UI): the booking page kept one Idempotency-Key when the patient chose another time, so a lost reply for time A followed by a request for time B could reach the server as one key with two payloads | **Fixed**: one key per exact request (a retry of the same time reuses its key; a different time gets a new key; changing service, doctor or date starts over) | `7f1c7c5` | PASS: 2 new component tests (the key test fails on the old code, checked); Playwright re-run after the fix: 13/13 passed (team machine, 5 Dec, see `team-run-e2e-13of13.txt` run D) |
| DEF-S2-06 | PR #48 review (5/6 Dec) | F-009/F-010 UI | Minor (UI): the booking date input computed "today" from the browser's timezone, but the requirement is the clinic's timezone (`ClinicSetting.timezone`); a visitor in another zone could be offered an ended day or be unable to pick the clinic's today | **Fixed**: `clinicToday()` uses the clinic timezone from `GET /settings/public` (default `Asia/Bangkok` while loading or on failure); also applied to the reschedule dialog | `6a49a3a` | PASS: 6 new component tests with clinics ahead of and behind the browser (2 fail on the old logic, checked); pass under 4 host timezones; Playwright re-run after the fix: 13/13 passed (team machine, 6 Dec, run E) |
| DEF-S2-02 | Sprint 2 second run (5 Dec) | F-008 test | Minor (test only): AC-F008-04 depended on test order | **Fixed** | candidate `56df50f` | PASS: 29/29 team run |
| CHG-003 | Sprint 2 design | F-011 | `Idempotency-Key` unique **per creating user**, optional header (DEC-019) | Applied in SRS/SDS v1.1 | candidate `{SHORT}` | unit + SQL PASS; integration PASS (team run) |
| CHG-004 | Sprint 2 design | F-001 | Password **reset by e-mail** moved to Sprint 3 (DEC-020) | **Approved by the team, 5 Dec 2026** (approver Benyapha Rattanakhunodom); instructor confirmation not recorded | — | Decision text in D1 |
| CHG-005 | Lab 7 follow-up | F-009 | 45-minute interval added to the slot-engine test set (DEC-018) | Applied | candidate `{SHORT}` | `slotEngine.test.ts` PASS (interval 45 cases) |
| TD-01 | Lab 7 | F-009 | BR-013 45-min slot generation had no automated test | **Closed** by the executed slot-engine unit tests | candidate `{SHORT}` | PASS |
| TD-02 | Lab 7 | all | Playwright E2E never run | **Closed** (team run 5 Dec 22:36: 13/13 incl. Sprint 2 booking journey) | candidate | PASS: `team-run-e2e-13of13.txt` |
| TD-03 | Lab 7 | F-001 | Timing-sensitive login rate-limit test is flaky | **Open** | — | — |
| TD-04 | Lab 7 | process | Release PR must say `Closes #id` so Issues close automatically | **Open** (process) | — | — |

No new Sprint 1 defect was found while writing Sprint 2 (DEF-S2-01/02 are defects in Sprint 2 code and tests). The whole Sprint 1 server suite (575 tests, unit + database integration) was re-run on the candidate by the team: 574 passed and 1 failed — the Sprint 1 route-classification guard, which correctly demanded that the 10 new Sprint 2 routes be declared. That is a Sprint 2 omission (DEF-S2-03); it was fixed and the file re-run by the team at 20:13: 91/91 passed (E3).

# Part B — Sprint 2: contracts, implementation and verification

## B1. Contracts written before implementation

The Sprint 2 contract (features, acceptance criteria, test specification) was committed as `f965360` **before** any Sprint 2 code, test or schema existed (TDD trail in B5). It is reproduced here in full as v0.2: the v0.1 text is unchanged and every later change is in the revision log (§5), so reviewers can see exactly what moved.
""")
    A(demote(read("specs/sprints/sprint-2-contracts.md"), 2))

    A(f"""
## B2. Working increment and completion table

The increment is a backend feature set for F-008…F-015 plus the F-001/F-002 extensions, with a database migration, an OpenAPI 1.1.0 contract (41 paths) and tests. A **browser UI for booking** (`/patient/book`, `/patient/appointments`) and its Playwright E2E were added by PR #48 (branch `feat/sprint-2-booking-ui`, merged into `staging` as `6dd26d6`; PR #46 was backend only). "PASS" below means the test was actually run and the output saved. Unit, route-gate and SQL tests were run in the authoring environment; the 29 API+database tests could not be run there (Prisma engine binaries cannot be downloaded) and were **run by the team on their own Windows machine against PostgreSQL 16 on 5 Dec 2026: 29/29 passed** (`team-run-integration-29of29.txt`). That first real run found two problems, both fixed and disclosed in E4.

{completion_table()}

Release column: every row reads *in `{TAG_PLANNED}`*: the code is merged into `main` by release PR #50 (`6c80d64`), tagged `{TAG_PLANNED}` and deployed by Deploy demo run #13 (E5, E9). Only the post-deploy checks listed in E5 were run against the deployed system; the other rows were not checked there one by one. The previous deployed code was Lab 7 (`89633578`).

## B3. Acceptance criteria → tests

Every acceptance criterion from the contracts is listed with the tests that cover it and what actually happened. Result words: **PASS** = executed and passed (*team run* = on the team's machine, 5 Dec 2026); **NOT RUN** = written, not executed; **PLANNED** = no test exists; **GAP** = no test is written for this criterion.

{ac_table()}

Counts: 104 unit tests (73 Sprint 2 + 31 Sprint 3 rules) + 22 route-gate tests + 19 SQL scenarios executed and passed; 39 integration tests executed by the team (39/39; the first 29 on 5 Dec 19:5x–20:0x, the 10 added after the PR #46 review at 21:07).

## B4. Issue → branch → pull request → staging → release chains

The authoring environment cannot read GitHub (it has no API access to this repository), so every value below that comes from GitHub was **read by the team from the GitHub pages and given to the author in the working session** (screenshots of the PR pages and pasted terminal output). Nothing is invented; what the author could not see is stated as such. The two backend chains were delivered together in one pull request, PR #46, because the work was one branch; the UI was a second PR, #48.

| Link | Chains 1 and 2 — backend: F-011 double-booking prevention and F-014 reschedule / cancel cutoff (one PR) | Chain 3 — patient booking UI and Playwright E2E (STS-S2-020) |
| :-- | :-- | :-- |
| Issue | **#44** — F-011 double-booking prevention; **#45** — F-014 reschedule and cancel with cutoff (closed by PR #46) | **#47** — Sprint 2 Booking UI and Playwright E2E |
| Branch | `feat/sprint-2-appointments` | `feat/sprint-2-booking-ui` |
| Commits | `0118fc8` schema + migration + SQL test, `ef428cb` policy rules, `4f0774d` service, `5978513` integration tests, and the later fixes `b978502`, `56df50f`, `86c9ffc`, `cc036cf`; the PR was fast-forwarded to `1b17fc6` | `7b2e7d9`…`c20c980` on top of `1b17fc6`: feature, E2E fix, CHG-004 record, Idempotency-Key fix, clinic-timezone fix and evidence; the PR page shows 9 commits |
| PR into `staging` | **#46**, merged as `c1d8689` | **#48**, merged as `6dd26d6` |
| PR author | `Kamonnatt23` | `Kamonnatt23` |
| Review | `Piink7878` (Benyapha Rattanakhunodom): requested changes once (F-019 date-range boundary, missing tests, access-control / list behaviour), fixes submitted, then **approved** | `Piink7878`: requested changes twice (Idempotency-Key per request; clinic timezone for "today"), then **approved** |
| Merged by | `Piink7878` | `Piink7878` |
| CI on the PR (GitHub Actions) | **Passed** — run `47528984171` | **Passed** — run `47546758736`; Playwright E2E is *not* part of CI (13/13 was a team-machine run) |
| Staging deployment | None: `deploy.yml` runs only on pushes to `main`, so `staging` is never deployed | PR page: "This branch has not been deployed — No deployments" |
| Release PR into `main` and tag | Release PR **#50** (`staging` → `main`) merged, merge commit `6c80d64` (read by the author with `git fetch`). Tag `{TAG_PLANNED}` created on `6c80d64` (E9 Figure 19) | same release |

The course asks for a review by the **other** teammate: every pull request (#46, #48 and #49) was authored by `Kamonnatt23` and reviewed by `Piink7878`, which satisfies that rule; #46 and #48 were also approved and merged by `Piink7878`.

**Provenance.** The Issue, PR, author, review and CI-run values in this section were **checked by the team against the GitHub pages on 6 Dec 2026**. (The environment in which this document was generated cannot open GitHub, so the values were entered from the team's check.) The merge SHAs `c1d8689` and `6dd26d6` also appear in pasted `git log` output.

### Documentation and evidence PR — PR #49

| Item | Value |
| :-- | :-- |
| Branch | `docs/deliverable-2-final` |
| PR | **#49**, into `staging` |
| PR author | `Kamonnatt23` |
| Review | `Piink7878` (requested changes; review update under verification on `3bb15c3`) |
| CI (GitHub Actions) | **Passed** — latest run `47646742967` on `3bb15c3691acfc3794892a4e15fc92ee7597e6df` (https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/47646742967): backend 758/758 (39 test files incl. Prisma-backed integration), client 344/344 (11 test files) and Docker build succeeded; earlier commit `fa71827` passed run `47556065820` (with 39/39 Sprint 2 integration reported) |
| Note | This CI run belongs to the documentation PR. It must **not** be read as the CI run of the final Sprint 2 release candidate |

PR #46 delivered the Sprint 2 backend (availability, booking, double-booking protection with an advisory lock and GiST exclusion constraint, Idempotency-Key handling, reschedule, cancel, status transitions and history, schedule-conflict validation and the account extensions). PR #48 delivered the patient booking page and the appointment-management page (service, doctor, date and slot selection; booking with an Idempotency-Key; upcoming and past appointments; cancel and reschedule; clear errors for unavailable slots and cutoff violations). Both PRs were merged into `staging`. The Playwright E2E suite (13/13) ran on the team's Windows + PostgreSQL 16 machine and is separate from GitHub Actions.

**Release status.** PR #46, #48 and #49 are merged into `staging`; release PR #50 merged `staging` into `main` (`6c80d64`). The immutable tag `{TAG_PLANNED}` was created on that commit on 6 Dec 2026 (E9 Figure 19). Deploy demo run #13 succeeded and the service runs as Cloud Run revision `s96ba5182-00008-vpk` with 100% traffic (E9 Figures 12 and 20). All eight post-deploy checks have evidence (E5, E9).

**Evidence links (checked by the team).**

* PR #46: https://github.com/Piink7878/appointly-clinic-scheduling/pull/46 · approval: https://github.com/Piink7878/appointly-clinic-scheduling/pull/46#pullrequestreview-6203755848 · CI: https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/47528984171
* PR #48: https://github.com/Piink7878/appointly-clinic-scheduling/pull/48 · approval: https://github.com/Piink7878/appointly-clinic-scheduling/pull/48#pullrequestreview-6204612117 · CI: https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/47546758736
* PR #49: https://github.com/Piink7878/appointly-clinic-scheduling/pull/49 · latest CI (`3bb15c3`): https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/47646742967 (earlier commit `fa71827`: https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/47556065820)
* Issues: https://github.com/Piink7878/appointly-clinic-scheduling/issues/44 · https://github.com/Piink7878/appointly-clinic-scheduling/issues/45 · https://github.com/Piink7878/appointly-clinic-scheduling/issues/47

## B5. TDD evidence

The order of commits is the evidence: contract first, tests that fail, then the code that makes them pass.

{code(tdd_log())}

**RED** — `05e97b9`, the unit tests exist but the modules do not (`docs/evidence/deliverable-2/tdd-red-unit.txt`):
{code(evid("docs/evidence/deliverable-2/tdd-red-unit.txt", tail=9))}
**GREEN** — `ef428cb`, same tests after implementing the slot engine, policy, validation and timezone helpers (`tdd-green-unit.txt`):
{code(evid("docs/evidence/deliverable-2/tdd-green-unit.txt", tail=9))}
A limit of this evidence: the whole Sprint 2 work was done in one session on 5 Dec 2026, so the commit timestamps show order, not the original sprint calendar.

## B6. Test excerpts

**Excerpt 1 — domain rule: cancellation / reschedule cutoff (BR-022…BR-025, AC-F014-02/03)**. File `server/tests/sprint-2/unit/policy.test.ts`. Executed, passing (19/19 in the file).
{code(chr(10).join(read("server/tests/sprint-2/unit/policy.test.ts").split(chr(10))[22:37]), "ts")}
**Excerpt 2 — access restriction: forbidden role and anonymous caller (AC-F010-03, NFR-002)**. File `server/tests/sprint-2/gates/route-guards.test.ts`, run through the real Express app with the database module stubbed (authGuard → roleGuard reject before any query). Executed, passing (22/22).
{code(chr(10).join(read("server/tests/sprint-2/gates/route-guards.test.ts").split(chr(10))[37:48]), "ts")}
**Excerpt 3 — ownership**. `booking.test.ts`, test "AC-F013-02 (ownership): another patient gets 404 for a foreign appointment, and lists are scoped". It needs PostgreSQL, so it was run by the team on their machine (29/29 in `team-run-integration-29of29.txt`, 5 Dec 2026), not in the authoring environment.

## B7. Demonstrations

| # | Required demo | Evidence in this document | Status |
| :-- | :-- | :-- | :-- |
| D1 | Retrieval of saved data (book, reload, see it again) | **Executed on the deployed system** by the team: booking confirmed, still listed after F5, and read back together with two later bookings (E9 Figures 15b, 16a, 16b) | Executed (team screenshots) |
| D2 | A rule rejection | **Database-level overlap rejection executed on PostgreSQL 16**: overlapping `CONFIRMED` rows raise `23P01` (excerpt below). The API-level `409 SLOT_UNAVAILABLE` (booking.test.ts, AC-F010-02) and the 10-parallel-request test passed in the team run | Executed (DB level and API level) |
| D3 | Backend evidence for forbidden role / ownership | **Executed**: `DOCTOR → POST /appointments = 403`, anonymous = 401, patient on admin routes = 403 (excerpt below). Ownership `404` (booking.test.ts AC-F013-02) passed in the team run | Executed (role gate; ownership in team run) |

*Caption D2 — PostgreSQL rejects a second CONFIRMED appointment that overlaps the same doctor's time, while back-to-back, another doctor, and re-booking after cancellation are allowed. Output of `psql -f server/tests/sprint-2/sql/gist-exclusion.sql` on a clean database built from the three migrations, commit `{SHORT}`:*
{code(evid("docs/evidence/deliverable-2/sql-gist-exclusion-final.txt", tail=24))}
*Caption D3 — Backend role gate, `vitest --reporter=verbose`, commit `{SHORT}`:*
{code(chr(10).join(l for l in read("docs/evidence/deliverable-2/route-guards-executed.txt").split(chr(10)) if "403" in l or "401" in l or "Tests " in l)[:2800])}

## B8. Sprint 1 continuity demonstration

Sprint 1 login, schedule maintenance and the new Sprint 2 availability must work together on the deployed system.
**Done (team screenshots, E9):** on the deployed system the Sprint 1 seeded doctor *Dr. Somchai Prasert, General Practice* (`doctor@appointly.local`) logs in and his Sprint 1 schedule is present: Monday–Friday 09:00–12:00 and 13:00–17:00, Saturday and Sunday off (E9 Figures 8–9). The second seeded doctor, *Dr. Somchai Prasert (Lead)*, has no weekly hours (Figure 7), so the availability demonstration must use the General Practice doctor.

**Availability on a working day done (team screenshots, E9 Figures 15a and 15b).** Signed in as the seeded patient, for Dr. Somchai Prasert (General Practice) and the service Comprehensive Health Checkup (60 minutes), Thursday 10 Dec 2026: the availability response lists start times in 15-minute steps (the visible part shows `localTime` 09:30 to 10:30, with `startDatetime` on `2026-12-10`) and the booking page offers 09:00–11:00 and 13:00–16:00. That is the 09:00–12:00 and 13:00–17:00 schedule of Figures 8–9 for a 60-minute service: a visit cannot start after 11:00 or after 16:00, and the lunch hour has no slots. The request URL is cut off in the DevTools Name column, so the date is identified from the response values.

**Availability on a non-working day done (team screenshots, E9 Figures 25a and 25b).** Sunday 13 Dec 2026, Dr. Somchai Prasert (General Practice), Flu Vaccination (15 minutes): the booking page shows "No times are available on this date. Please try another day." and Confirm booking is disabled. The Network list for that page holds four availability requests (400, 400, 200, 304); the response body of the final request for 13 Dec 2026 was not captured.

**Observation.** The filtered request list in Figure 15b shows two of the four availability requests as failed (red). Figures 25a and 25b show the same on the Sunday test: two availability requests returned 400 with `VALIDATION_ERROR` ("date must be a real calendar date (YYYY-MM-DD)"), followed by 200 and 304. The team's Console also showed status 400 for dates with a year such as `0002` or `0020`, which is consistent with the year being typed digit by digit into the date field; the final date then loaded normally. The API rejects a malformed date with 400, as the contract says, but the booking page requests availability for the intermediate values too. This is a minor client-side robustness gap and was not changed in Sprint 2.

What *was* executed here for continuity: the 131 Sprint 1 unit tests pass on the Sprint 2 candidate, and the Sprint 2 migration applies on top of the two Sprint 1 migrations on a clean PostgreSQL 16 (E3).

# Part C — Sprint 3

## C1. Contracts, acceptance criteria and test specification
""")
    A(demote(read("specs/sprints/sprint-3-contracts.md"), 2))

    A(f"""
## C2. Implemented and tested workflow

| Workflow / rule | What exists | Executed verification |
| :-- | :-- | :-- |
| **Reminder due-ness and retry policy (F-017)** — `notifications/reminderPolicy.ts` | A reminder is due only when the appointment is CONFIRMED, not yet reminded, not started, and start − now ≤ lead hours (inclusive). Retry back-off is 5 then 10 minutes and stops after the third failure | 18 unit tests, **PASS** (`sprint-3/unit/reminderPolicy.test.ts`) |
| **Reports aggregation (F-018/F-019)** — `reports/aggregate.ts` | No-show rate = NO_SHOW / (COMPLETED + NO_SHOW); cancellation rate = CANCELLED / total; `null` when the denominator is 0; 4-decimal rounding; grouping by doctor and service | 6 unit tests, **PASS** (`reportAggregate.test.ts`) |
| **Dashboard and report API (F-018/F-019)** — `reports/*`, `routes/admin.ts`, `doctors/me/dashboard` | Endpoints written and typed; role gates executed | Role gate **PASS** (9 gate tests); data tests STS-S3-004/005 **PLANNED** |

## C3. Sprint 3 status

Status words: planned / in progress / implemented / tested / accepted. *Accepted* needs another team or the instructor; none is claimed.

| Feature | Status | What is true today |
| :-- | :-- | :-- |
| F-016 Appointment notifications | **planned** | Contract and STS-S3-006 written; no code |
| F-017 Delivery and reminders | **in progress** | Rules implemented and unit-tested; no outbox, worker or e-mail adapter |
| F-018 Clinic dashboard | **implemented (API); partly tested** | Endpoints exist; aggregation unit-tested; role gate executed; no database test |
| F-019 Appointment reports | **implemented (API); partly tested** | Same as F-018 |
| CHG-004 Password reset | **planned for Sprint 3; change approved by the team** | Needs the notification dispatcher (F-016/F-017) |

## C4. Remaining-work plan to 13 Dec 2026

Owners are **proposed** (Kamonnat = `Kamonnatt23`, Benyapha = `Piink7878`); the team should confirm or swap them.

| # | Feature / AC / defect | Owner | Depends on | Next action | Complete by |
| :-- | :-- | :-- | :-- | :-- | :-- |
| 1 | STS-S2-010…019 (39 integration tests) | both | — | **Done 5 Dec: 39/39 (29/29 first) on the team's PostgreSQL 16.** CI on PR #49: backend 758/758 passed on latest run `47646742967` (`3bb15c3`); earlier commit `fa71827` passed 39/39 Sprint 2 integration on run `47556065820`. Sprint 1 suite was run too (574/575, see E3) | 6 Dec |
| 2 | Issues, branch push, PR into staging | Kamonnat (author), Benyapha (reviewer) | #1 | **Done 5–6 Dec: completed and recorded in B4** (Issues #44, #45, #47; backend PR #46 merged into `staging` as `c1d8689`; Booking UI PR #48 merged into `staging` as `6dd26d6`; branches, reviews and CI evidence recorded in section B4) | 6 Dec |
| 3 | Release PR, tag `{TAG_PLANNED}`, deploy to Cloud Run | Benyapha | #2, CI green | **Done: release PR #50 merged; Deploy demo run #13 succeeded; tag `{TAG_PLANNED}` created; revision `s96ba5182-00008-vpk`; post-deploy checks 1–8 have evidence** | 7 Dec |
| 4 | Post-deploy checks, Sprint 1 continuity demo, screenshots D1/B8 | both | #3 | Capture with captions | 7 Dec |
| 5 | Booking and appointment UI; STS-S2-020 Playwright E2E; TD-02 | Kamonnat | #3 | **Done: Issue #47; PR #48 merged into `staging` (merge commit `6dd26d667f0c5399b77ea5a7113aea11e1ec40e2`); GitHub Actions CI run `47546758736` passed; Playwright E2E 13/13 passed on the team's Windows/PostgreSQL 16 environment (not GitHub Actions)** | 10 Dec |
| 6 | F-016 notifications (AC-F016-01…03, STS-S3-006) | Benyapha | #3 | Outbox table, in-app + e-mail adapter stub, test first | 11 Dec |
| 7 | F-017 dispatcher / retry worker (AC-F017-03 end to end) | Benyapha | #6 | Worker using `reminderPolicy.ts` | 12 Dec |
| 8 | F-018/F-019 integration tests (STS-S3-004/005), dashboard UI | Kamonnat | #1 | Seed data, assert counts and 403 | 12 Dec |
| 9 | AC-F013-01 and AC-F015-02 (unassigned doctor) tests | Kamonnat | #1 | **Done 5 Dec: written and run by the team, 10/10 (39/39 folder).** CI on PR #49: backend 758/758 passed on latest run `47646742967` (`3bb15c3`); earlier commit `fa71827` passed 39/39 on run `47556065820` | 6 Dec |
| 10 | CHG-004 password reset | Benyapha | #6 | **Approved by the team 5 Dec 2026**; implement after #6 (Sprint 3). Optional: ask the instructor to confirm | 13 Dec |
| 11 | TD-03 flaky rate-limit test, TD-04 release-PR rule | Benyapha | — | Make test deterministic with fake timers; add `Closes #id` to the template | 13 Dec |
| 12 | NFR-009/010 timing tests (not yet written) | Kamonnat | #1 | Timed availability + list calls, record p95 | 13 Dec |
| 13 | Final regression and refresh of this document | both | all | Re-run everything, re-issue the PDF | 13 Dec |

# Part D — Specification updates and traceability

## D1. What changed in the baseline

| Document | Version | Change |
| :-- | :-- | :-- |
| SRS & Product Scope | 1.0 → 1.1 | FR-001 and FR-005 (change) delivered in Sprint 2; FR-005 reset moved to Sprint 3 (CHG-004, approved by the team 5 Dec 2026); interval set includes 45 (DEC-018); idempotency scope per user (DEC-019); reset delivery (DEC-020) |
| Feature Inventory & Traceability | 1.0 → 1.1 | Sprint column points to Sprint 2/3 AC and STS ids; CHG-003…CHG-005 |
| System-level SDS | 1.0 → 1.1 | `appointments` and `appointment_history` tables, GiST exclusion, advisory lock, idempotency index, reports and reminder policy |
| Sprint 2 contracts | 0.1 → 0.2 | Revision log R1…R9: file consolidation, `idempotency_key NOT NULL` with `auto-<uuid>`, `actor_role` column, removed an invented NOT_STARTED rule, STS-S2-021 added |
| Sprint 3 contracts | 0.1 | New |
| OpenAPI | 1.1.0 | 41 paths |

**CHG-004 (password reset by e-mail moved to Sprint 3): approved by the team on 5 Dec 2026; approver Benyapha Rattanakhunodom (`Piink7878`), as stated by the team in the working session. Rationale: the approved baseline (v1.0, CHG-001) placed password change/recovery in Sprint 2, but reset by e-mail depends on the Sprint 3 e-mail dispatcher (F-016/F-017); Sprint 2 delivers password change (AC-F001-07/-08 passed in the team run, 39/39). The instructor's confirmation is not recorded, and no PR comment records this decision.** All others follow from the approved plan or from Lab 7.

## D2. Traceability matrix

One row per requirement (50 FR, 33 BR, 27 NFR = 110). The columns follow the brief: requirement → feature → sprint → AC/NFR verification → planned test → actual file/test → result → version. File paths are shortened (`s2/` = `server/tests/sprint-2/`, `s3/` = `server/tests/sprint-3/`). *Partial* means part of the cell's evidence was executed and the rest was not.

Result summary over the 110 rows:

| Result class | Rows |
| :-- | :-- |
{cnt_rows}

<div class="wide">

{matrix_md}

</div>

## D3. Coverage gaps and honesty notes

* The Sprint 2 API+database tests (29 at first, 39 after the PR #46 review) were **not** run in the authoring environment. They were run once by the team on their own machine (Windows, PostgreSQL 16, 5 Dec 2026): 29/29 passed after two fixes (E4). That output was pasted into the working session and saved as `team-run-integration-29of29.txt`; it is *not* a CI run. The suite later grew to 39 (same machine, 21:07). **GitHub Actions on PR #49** also shows the backend suite, frontend tests and Docker build green on the latest HEAD `3bb15c3691acfc3794892a4e15fc92ee7597e6df`: run `47646742967` (https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/47646742967) passed **758 / 758 backend tests** (39 test files including Prisma-backed integration), **344 / 344 client tests** and the Docker build (superseding the earlier run `47556065820` on `fa71827`, which also passed with 39/39 Sprint 2 integration tests reported). The two sources are kept apart in this document: *team machine* = Windows + PostgreSQL 16, output saved as evidence files; *GitHub Actions* = CI check verified against PR #49 metadata/logs (no local log file saved in `docs/evidence/`).
* AC-F013-01 (list scoping, filters, pagination) and AC-F015-02 (unassigned doctor → 404): tests were written after the PR #46 review (`list-and-access.test.ts`, 10 tests) and were run by the team on PostgreSQL 16 at 21:07: **10/10 passed** (39/39 for the whole integration folder, `team-run-integration-39of39.txt`).
* **Sprint 2 UI and Playwright E2E (STS-S2-020)** are not part of PR #46 (backend only). They were built in PR #48 (branch `feat/sprint-2-booking-ui`), reviewed twice and **merged into `staging` as `6dd26d6`**. Playwright E2E passed **13 / 13 on the team's machine** (first at 22:36 and again after each PR #48 fix); that is a team-machine result, **not a GitHub Actions run** (CI does not run Playwright). Only the patient booking journey exists: no admin booking UI, no doctor status-update UI.
* NFR-009 and NFR-010 (p95 < 2 s) have no timing test; no measurement exists.
* NFR-019…022 and NFR-026 (UI): only the patient booking journey is covered (component tests and one Chromium E2E); no usability review and no other browser.
* NFR-005 (HTTPS) was not re-checked on a live URL.
* FR-005 is half delivered: password change is in the candidate, reset is proposed for Sprint 3.
* F-016, F-017 (worker), CHG-004 are not built.
* Rows labelled *S1 PASS* rest on the team's Lab 6/7 evidence; this document re-ran only the Sprint 1 unit tests (131).

# Part E — Candidate, regression and release readiness

## E1. Candidate under review

| Item | Value |
| :-- | :-- |
| Repository | {REPO} |
| Branch | `{BRANCH}` (PRs #46, #48 and #49 are merged into `staging`; release PR #50 merged `staging` into `main` as `6c80d64`) |
| Candidate commit | `{HEAD}` |
| Release tag | `{TAG_PLANNED}` — created on `6c80d64` (E5, E9 Figure 19) |
| Base | `main` @ `8963357` (PR #42, Lab 7) |

## E2. Build, test and CI output

Everything in this section was produced by running the command in the authoring environment on commit `{SHORT}` (source: `docs/evidence/deliverable-2/final-run.txt`, `build-and-client.txt`, `lint-full.txt`, `sql-gist-exclusion-final.txt`).

| Check | Command | Result |
| :-- | :-- | :-- |
| Server unit + gate tests (Sprint 2 and 3) | `npx vitest run tests/sprint-2/unit tests/sprint-2/gates tests/sprint-3/unit` | **126 / 126 passed** (7 files) |
| Sprint 1 unit regression | `npx vitest run tests/sprint-1/unit` | **131 / 131 passed** (7 files) |
| SQL integrity on PostgreSQL 16 | `psql -f tests/sprint-2/sql/gist-exclusion.sql` after the 3 migrations | **19 / 19 passed**, constraint `no_overlapping_confirmed_appointments` present |
| Server type check and build | `npx tsc --noEmit`; `npx tsc --outDir …` | exit 0 |
| Server lint | `npm run lint` (`eslint . && tsc -p tsconfig.lint.json`) | exit 0 |
| Client type check | `npx tsc --noEmit` | exit 0 |
| Client tests (Sprint 1 UI regression + Sprint 2 booking UI) | `npx vitest run` | **344 / 344 passed** (11 files; 321 Sprint 1 + 23 Sprint 2) |
| Sprint 2 API+database tests (**team machine**, Windows + PostgreSQL 16, 5 Dec 2026 20:00) | `npx vitest run tests/sprint-2/integration` | **29 / 29 passed** (5 files); evidence `team-run-integration-29of29.txt` |
| CI (GitHub Actions) — PR #46 | — | **Passed**, run `47528984171` (https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/47528984171) |
| CI (GitHub Actions) — PR #48 | — | **Passed**, run `47546758736` (https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/47546758736). Playwright E2E 13/13 is a separate team-machine run |
| CI (GitHub Actions) — PR #49 (docs and tooling only) | — | **Passed**, latest run `47646742967` on `3bb15c3691acfc3794892a4e15fc92ee7597e6df` (https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/47646742967): backend 758/758 (39 test files), client 344/344 (11 test files), Docker build succeeded (earlier commit `fa71827` passed run `47556065820`). Not the CI run of the final release candidate |

Final run excerpt:
{code(chr(10).join(l for l in read("docs/evidence/deliverable-2/final-run.txt").split(chr(10)) if l.startswith((" ✓", " Test Files", "      Tests", "commit", "date", "node", "exit")))[:2500])}

## E3. Regression

| Area | Evidence | Verdict |
| :-- | :-- | :-- |
| Sprint 1 server unit tests | 131 / 131 on the candidate | No regression found |
| Sprint 1 client tests | 322 / 322 on the candidate | No regression found |
| Migrations stack (Sprint 1 ×2 + Sprint 2) on clean PostgreSQL 16 | applied without error, SQL test 19/19 | No regression found |
| Sprint 1 server suite, unit + database integration (26 files, 575 tests), team machine, 5 Dec 20:09 | `npx vitest run tests/sprint-1` | **574 passed, 1 failed**: the route-classification guard did not know the 10 new Sprint 2 routes (DEF-S2-03). The other 574 — including the login rate-limit suite — passed. Fixed by classifying the routes (`86c9ffc`); **re-run of that file at 20:13: 91 / 91 passed**. The other 25 files were not re-run after the fix (the fix touched only that test file) |
| Playwright E2E | **13 / 13 passed**, team machine, 5 Dec 22:36 and re-run after each PR #48 fix, last on 6 Dec (Sprint 1 journeys 11 + Sprint 2 booking 2) | `team-run-e2e-13of13.txt` |

## E4. Disclosure: failed, skipped and unrun work

* **Failed run 1 (5 Dec, 19:52, team machine):** First real run of the API+database tests: **17 of 29 failed and 4 did not start** — HTTP 500 on availability and booking. Cause: the availability query passed the string `"2026-12-15"` to a `@db.Date` column and Prisma rejects strings. **A real product defect (DEF-S2-01), invisible to the unit tests**, fixed in `b978502`.
* **Failed run 2 (19:58):** 28 passed, **1 failed** (AC-F008-04, 409 instead of 201). Cause: test-order dependency — AC-F008-02 left a BREAK on the same date and the Sprint 1 rule (DEF-AP-02) correctly refused a second exception that day. A defect in the test, not the product; fixed in `56df50f`.
* **Run 3 (20:00):** **29 / 29 passed**.
* **Earlier, in the authoring environment:** a SQL test syntax error and one unit expectation for the 45-minute shift were fixed; a Prisma dummy-engine rejection during the first gate-test run was removed by stubbing the database module in that file.
* **Failed run 4 (20:09, Sprint 1 suite, team machine):** 574 of 575 passed; 1 failed — the Sprint 1 route-classification guard (`route-guards.test.ts`) did not know the 10 new Sprint 2 routes (DEF-S2-03). Fixed by classifying them (`86c9ffc`).
* **Run 5 (20:13, `route-guards.test.ts` only, team machine):** **91 / 91 passed.**
* **Current state:** no executed test is known to be failing.
* **Failed run 6 (22:34, Playwright, team machine):** 12 of 13 passed; the cancel journey expected the cancelled row to vanish from Upcoming, but the API lists by start time and the row stays marked CANCELLED. Test expectation corrected, component test added. **Run 7 (22:36): 13 / 13 passed.**
* **GitHub Actions CI results:** PR #46 — passed, run `47528984171`; PR #48 — passed, run `47546758736`; PR #49 — passed, latest run `47646742967` on HEAD `3bb15c3691acfc3794892a4e15fc92ee7597e6df` (earlier commit `fa71827` passed run `47556065820`). The PR #48 Playwright E2E result of 13/13 was executed on the team's Windows + PostgreSQL 16 environment and is separate from GitHub Actions.
* **CI on PR #49:** latest GitHub Actions run `47646742967` on `3bb15c3` passed 758/758 backend tests (39 files incl. Prisma-backed integration), 344/344 client tests (11 files) and the Docker build (earlier run `47556065820` on `fa71827` also passed with 39/39 Sprint 2 integration tests reported). Both runs belong to a documentation and tooling PR, not to the final release candidate. CI does not run `build_pdf.py` or `build_docx.py`; the `.docx` was generated and rendered by the author (LibreOffice), not tested in CI.
* **Not run anywhere yet:** the whole Sprint 1 suite has not been re-run in one piece since the DEF-S2-03 fix (only the fixed file, 91/91). (The authoring environment cannot start Prisma, so database tests there were not possible; no workaround that bypasses the block was used.)
* **Skipped by design:** no `it.skip` / `describe.skip` was added; nothing is silently skipped.
* **Not written:** STS-S3-004/005/006, timing tests. (STS-S2-020, the booking E2E, is written and passed 13/13 in the team run.) `list-and-access.test.ts` (AC-F013-01, AC-F015-02) passed in the team run of 21:07.
* **Not built:** admin and doctor appointment UI, F-016, F-017 worker, CHG-004. (The patient booking UI is merged into `staging` by PR #48 and reached `main` through release PR #50. The deployed doctor page "My Appointments" still shows "Coming soon", see E9.)
* **Implementation decisions to review:** a doctor may mark COMPLETED/NO_SHOW before the appointment start (BR-032 has no time condition; an invented rule was removed).

## E5. GCP deployment (matched to tag, commit and CI run)

Nothing was deployed from the authoring environment. The last deployed and accepted version is Lab 7.

| Item | Value |
| :-- | :-- |
| Last deployed (Lab 7) | `89633578fc0a2a1c88e997a4150db5d3bc36981e`, revision `s96ba5182-00007-6g2`, deploy run 46183627671, https://s96ba5182-4d7hbszvwq-as.a.run.app |
| Release PR into `main` | **#50**, merge commit `6c80d64` (`Merge pull request #50 from Piink7878/staging`), read by the author with `git fetch` |
| Sprint 2 tag | `{TAG_PLANNED}` **created** on 6 Dec 2026, pointing at `6c80d64` (GitHub Tags page, E9 Figure 19); https://github.com/Piink7878/appointly-clinic-scheduling/releases/tag/v0.2.0-sprint2 |
| CI for the release | CI & Docker Build on release PR #50: https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/47654062507 — **success**, job `test-and-docker` 1m 42s (E9 Figure 13). `ci-docker.yml` runs on pull requests and when called by Deploy demo, so the push to `main` was tested by the `test / test-and-docker` job of Deploy demo run #13 (success, 1m 44s, Figure 12) |
| Deploy demo run on `main` | **Run #13**, "Merge pull request #50 from Piink7878/staging", push to `main`, commit `6c80d64`: **success**, 4m 0s (jobs `test / test-and-docker` 1m 44s, `deploy` 2m 10s). Summary (E9 Figure 12): commit image tag `6c80d64ac9cdc6c2d397651d3d148227934e7864`, digest `asia-southeast1-docker.pkg.dev/cpe-se-course-2026/s96ba5182/s96ba5182@sha256:f9c0e78e4e3795e49ba806a22d016636ba0159b98e31455099fb2c46c7e8f659`, Rollback: false, Smoke test: passed (health, readiness/DB, HTML, categories). Run URL: https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/47654710272 (visible in Figure 12) |
| Sprint 2 Cloud Run URL | https://s96ba5182-4d7hbszvwq-as.a.run.app (E9 Figure 1) |
| Sprint 2 Cloud Run revision | **`s96ba5182-00008-vpk`**, `latestReadyRevisionName`, traffic `latestRevision: true`, `percent: 100`, image `asia-southeast1-docker.pkg.dev/cpe-se-course-2026/s96ba5182/s96ba5182@sha256:f9c0e78e4e3795e49ba806a22d016636ba0159b98e31455099fb2c46c7e8f659` — the same digest as in the Deploy demo run #13 summary (E9 Figures 20 and 12). Previous accepted revision: `s96ba5182-00007-6g2` (Lab 7) |
| Version shown by the running service | The service has no version endpoint (`/api/health` returns only `{{"status":"ok"}}`), so the running version is identified by the image tag in the Deploy demo summary, `6c80d64ac9cdc6c2d397651d3d148227934e7864` (= merge commit `6c80d64`, E9 Figure 12), and by the revision that uses that image, `s96ba5182-00008-vpk` (Figure 20) |
| Tag = commit = CI run = revision? | **Yes.** Tag `{TAG_PLANNED}` → commit `6c80d64` (Figure 19) = image tag of Deploy demo run #13 (Figure 12) = digest of revision `s96ba5182-00008-vpk`, which has 100% traffic (Figure 20). CI for the release passed (Figure 13) and the test job also ran on the `main` push (Figure 12). Checked by comparing the commit SHA and the image digest in the screenshots; the service has no version endpoint |
| Migration applied on the deployed database (`20261129090000_sprint2_appointments`) | **Applied** according to the migrate job log, E9 Figure 2 ("Applying migration `20261129090000_sprint2_appointments`", "All migrations have been successfully applied", container exit 0). `gcloud run jobs executions list` (Figure 20): execution `s96ba5182-migrate-q4ffs`, COMPLETE 1 / 1, created 2026-12-06 13:26:34 UTC, the only execution on 6 Dec (the others are from 28 Nov and 26 Nov). Figure 2 carries no execution id, so its link to this execution rests on the date |

Post-deploy checks (record result and time for each):

| # | Check | Result |
| :-- | :-- | :-- |
| 1 | Health endpoint returns 200 over HTTPS | **Pass (pipeline smoke test).** Deploy demo run #13 reports "Smoke test: passed (health, readiness/DB, HTML, categories)" against the public URL (E9 Figure 12), and the landing page loads over HTTPS (Figure 1). A browser capture of `/api/health` itself was not taken |
| 2 | Sprint 1 login works (admin, doctor, patient) | **Pass for all three roles.** Admin: E9 Figures 3–6. Doctor: Figures 9–10. Patient: Figure 14 (Patient Portal, signed in as the seeded patient `patient@appointly.local`) and Figure 18 (second seeded patient `patient.arisa@appointly.local`). The login form and passwords are not shown |
| 3 | `GET /doctors/:id/availability` returns slots that respect the doctor's schedule | **Pass.** Working day: Thursday 10 Dec 2026, General Practice doctor, 60-minute service: the response and the booking page match the 09:00–12:00 and 13:00–17:00 schedule (Figures 15a, 15b; B8). Non-working day: Sunday 13 Dec 2026, same doctor, Flu Vaccination (15 mins): the page shows "No times are available on this date. Please try another day." and Confirm booking stays disabled (Figure 25a). The response body of that request was not captured; Figure 25b shows the body of a different request, a 400 for a half-typed date |
| 4 | Patient books a slot; reload shows it | **Pass.** Booking for 10 Dec 2026 09:00 confirmed ("Your appointment is confirmed", status CONFIRMED, Figure 15b); the row is still listed in the capture taken after F5 (Figure 16a); a separate capture without the confirmation banner shows it together with two further bookings, 12 Nov 2027 at 09:00 and 10:00 (Figure 16b). Demo D1 |
| 5 | Same slot booked again → `409 SLOT_UNAVAILABLE` | **Pass (sequential conflict).** Two browser windows signed in as the same patient, both with the same time selected: the first booked 12 Nov 2027 at 10:00; the second, whose page still offered that time, got status `409` (Figure 17a) with `"code": "SLOT_UNAVAILABLE"` (Figure 17b) and the message "That time was just taken. Please choose another time." The second request came after the first had finished, so this is the "already taken" path, not a simultaneous race; the 10-parallel-request test is in D2 |
| 6 | Doctor calls `POST /appointments` → `403` | **Pass.** Signed in as `doctor@appointly.local` (Dr. Somchai Prasert, Doctor Portal), the browser Console sent `POST /api/v1/appointments` with an empty JSON body and shows `POST https://s96ba5182-4d7hbszvwq-as.a.run.app/api/v1/appointments 403 (Forbidden)` (Figure 22) |
| 7 | Another patient opens a foreign appointment id → `404` | **Pass.** Appointment `a9ca553e-4868-4d1f-b606-94e32acb5c27` belongs to the first patient (it is the first item of that patient's list response, Figure 23a). Signed in as the second patient `patient.arisa@appointly.local`, the Console request `GET /api/v1/appointments/a9ca553e-4868-4d1f-b606-94e32acb5c27` returned `404 (Not Found)` (Figure 23b), not 403 and not 200, as contract rule S2-D5 requires. The second patient's own list is empty (Figure 18) |
| 8 | Cloud Run logs show no errors, no passwords or tokens | **Pass for the scope checked.** Cloud Shell, `gcloud logging read` for service `s96ba5182`, last 6 hours, severity ERROR or higher, limit 50: no entries were returned (Figure 20, the output after the executions list). The service's last 500 log entries of the same 6 hours, filtered with `grep -i -E "password|token|authorization|cookie"`, returned no lines (Figure 21). The same query counted with `wc -l` returns 340 entries for the six hours (Figure 24), so the empty keyword result does not come from empty logs. The filter covers four keywords only |

## E6. Setup summary

```
git clone {REPO} && cd appointly-clinic-scheduling
git checkout {BRANCH}
npm ci                                   # root workspaces: server + client
cp server/.env.example server/.env       # set DATABASE_URL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, CORS_ORIGIN
createdb appointly_test                  # PostgreSQL 16
cd server && npx prisma migrate deploy && npm run prisma:seed
npm test                                 # unit + gates + integration (needs DATABASE_URL)
bash ../scripts/collect-deliverable-2-evidence.sh   # saves all outputs under docs/evidence/deliverable-2/team-run-*
```

Requirements: Node 22, PostgreSQL 16 with the `btree_gist` extension (the migration creates it; the role needs permission to create extensions).

## E7. Readiness review

| Criterion | Met? | Note |
| :-- | :-- | :-- |
| Contracts and AC written before code | Yes | `f965360` precedes all code |
| Sprint 2 rules covered by executed tests | Yes | Slot engine, policy, validation, timezone, DB constraint, route gates |
| Sprint 2 backend implementation | Yes | PR #46 merged into `staging` |
| Sprint 2 API behaviour verified on a database | **Yes** | 39/39 on the team's PostgreSQL 16 (5 Dec 2026) and verified in GitHub Actions on PR #49 (latest run `47646742967` on `3bb15c3`: backend 758/758; earlier run `47556065820` on `fa71827`: 39/39 Sprint 2 integration) |
| Sprint 2 booking UI | Yes | PR #48 merged into `staging` (`6dd26d6`) |
| Playwright booking E2E | Yes | 13/13 passed on the team machine (not GitHub Actions) |
| GitHub Actions on PR #46 | Yes | Run 47528984171 passed |
| GitHub Actions on PR #48 | Yes | Run 47546758736 passed |
| GitHub Actions on PR #49 | Yes | Latest run `47646742967` on `3bb15c3` passed (earlier commit `fa71827` passed run `47556065820`); documentation PR, not the release candidate |
| Teammate review | Yes | PR #46, #48, #49 authored by `Kamonnatt23`, reviewed by `Piink7878`; #46 and #48 approved |
| Regression of Sprint 1 suite | **Yes (with one caveat)** | 574/575, the failing file then 91/91 after the fix; the full suite was not re-run in one piece afterwards by the team (CI backend 758/758 on PR #49 covers it) |
| Candidate on `main` | **Yes** | Release PR #50 merged, `6c80d64` |
| Immutable tag | **Yes** | `{TAG_PLANNED}` created on `6c80d64` (E9 Figure 19) |
| Sprint 2 deployed | **Yes** | Deploy demo run #13 on `6c80d64` succeeded: tests, deploy and smoke test (E9 Figure 12); revision `s96ba5182-00008-vpk` has 100% traffic and the digest built by that run (Figure 20); the migration log shows the Sprint 2 migration applied (Figure 2); the deployed booking page works (Figures 15–17) |
| Post-deploy verification | **Yes** | Checks 1–8 of E5 have evidence and pass (E9 Figures 12–25). They are single manual runs on the demo system; the test appointments remain in its database |
| Sprint 3 vertical slice | Partial | Rules and report API; no notifications |

**Updated readiness assessment.** The Sprint 2 backend and the patient booking UI are implemented, reviewed and merged into `staging`. PR #46 and PR #48 were approved by a teammate and their GitHub Actions checks passed; the booking E2E suite passed 13/13 on the team's machine. PR #49 (documentation and tooling) also passed CI, but it is not the CI run of the final release candidate. The candidate is on `main` (release PR #50, `6c80d64`) and was deployed to Cloud Run by Deploy demo run #13, whose test job, deploy job and smoke test passed. It is tagged `{TAG_PLANNED}` on `6c80d64`, runs as Cloud Run revision `s96ba5182-00008-vpk` with 100% traffic on the image built by that run, and all eight post-deploy checks of E5 have evidence (E9).

**Verdict: release-ready for the Sprint 2 scope that was built, with disclosed gaps.** The conditions set in the earlier version of this section now have evidence: tag `{TAG_PLANNED}` on `6c80d64`, revision `s96ba5182-00008-vpk` with 100% traffic on the image built by Deploy demo run #13, and all eight post-deploy checks of E5. The verdict covers only what was built. Not built: the admin and doctor appointment UI, F-016, the F-017 worker and CHG-004 (E4). The Playwright suite ran on a team machine, not in CI, and the post-deploy checks are single manual runs on the demo system.

## E8. Dated plan to 13 Dec 2026

| Date | Milestone | Exit evidence |
| :-- | :-- | :-- |
| 5 Dec | Booking UI + Playwright E2E: done, merged into `staging` by PR #48 (`6dd26d6`); E2E 13/13 on the team machine | `team-run-e2e-13of13.txt`; PR #48 page |
| 5–6 Dec | `list-and-access.test.ts` run by the team (39/39); PR #46 review items closed; PR #46 merged into `staging` (`c1d8689`) | Passing tests; PR #46 page |
| 6 Dec | PR #49 (documentation and tooling) under review; CI passed on HEAD `3bb15c3691acfc3794892a4e15fc92ee7597e6df` | PR #49 page; https://github.com/Piink7878/appointly-clinic-scheduling/actions/runs/47646742967 (earlier commit `fa71827`: run `47556065820`) |
| 6–7 Dec | Release PR #50 merged and deployed (done: Deploy demo run #13, E9); tag `{TAG_PLANNED}` created; revision `s96ba5182-00008-vpk`; post-deploy checks 1–8 and demos D1–D3 have evidence (E5, E9) | Run URL, revision, screenshots |
| 11–12 Dec | F-016 and F-017 worker; F-018/F-019 integration tests | Passing tests |
| 13 Dec | (CHG-004 approved 5 Dec;) flaky test fixed; final regression; refreshed PDF | Final run output |

## E9. Post-deploy evidence supplied by the team (6 Dec 2026)

The screenshots below were taken by the team on the deployed service https://s96ba5182-4d7hbszvwq-as.a.run.app on 6 Dec 2026 and given to the author in the working session; the author did not take them and cannot open the site. Figures 11–13 and 19 are GitHub pages (release PR, Deploy demo run, CI run, tags); Figures 20, 21 and 24 are Cloud Shell output; Figures 14–18, 22, 23 and 25 are browser captures of the post-deploy checks. The browser captures carry no timestamp, commit or Cloud Run revision, so they show what the deployed system does but do not by themselves identify the revision; the link to the commit is the image tag in Figure 12 and the image digest that Figures 12 and 20 share (E5 lists what is still missing).

| Figure | What it shows | Supports | Does not show |
| :-- | :-- | :-- | :-- |
| 1 | Public landing page over HTTPS at the Cloud Run URL | Check 1 (partly) | Health endpoint output |
| 2 | Migrate job log: Sprint 2 migration applied, seed completed, exit 0 | E5 migration row | Execution id and time |
| 3–6 | Admin pages: doctors, services, clinic settings (Asia/Bangkok, 15 minutes, 24 h cutoff), patients | Check 2 (admin), Sprint 1 continuity | Anything about appointments |
| 7 | Lead doctor has no weekly hours | B8 doctor choice | — |
| 8–9 | Sprint 1 schedule of the General Practice doctor, admin view and doctor view | B8 first half, check 2 (doctor) | Availability output |
| 10 | Doctor "My Appointments" page: "Coming soon" | E4 (not built) | — |
| 11 | Release PR #50 merged (`staging` → `main`, 51 commits), closes #44, #45, #47 | E5 release row | The deployment |
| 12 | Deploy demo run #13 on `6c80d64` (run URL visible): jobs green, image tag, digest, Rollback false, smoke test passed | E5 rows, check 1, E7 "Sprint 2 deployed" | — |
| 13 | CI & Docker Build on release PR #50: success | E5 CI row | The commit the run tested |
| 14 | Patient Portal, signed in as `patient@appointly.local` | Check 2 (patient) | The login form |
| 15a–15b | Booking page with slots for 10 Dec 2026; DevTools availability response; booking confirmed | Checks 3 (working day) and 4, B8, D1 | The full request URL |
| 16a–16b | My Appointments after F5; later load with three bookings | Check 4, D1 | The time of the reload |
| 17a–17b | `409` on the second booking, error code `SLOT_UNAVAILABLE`, page message | Check 5 | Two different patients; simultaneous requests |
| 18 | Second patient has no appointments | Check 7 (list scope) | The direct request for a foreign id (Figure 23b) |
| 19 | GitHub Tags: `v0.2.0-sprint2` on `6c80d64` | Tag row, E7 | — |
| 20 | Cloud Shell: revision `s96ba5182-00008-vpk` at 100% with the run #13 digest; migrate job executions; ERROR log query with no output | E5 revision, version, migration rows; check 8 | Time of the revision |
| 21 | Cloud Shell: keyword search in the last 500 log entries, no output | Check 8 | Number of entries searched |
| 22 | Doctor Console: `POST /api/v1/appointments` → 403 Forbidden | Check 6, D3 on the deployed system | — |
| 23a–23b | First patient's appointment id; second patient's `GET` of that id returns 404 | Check 7 | — |
| 24 | Cloud Shell: 340 log entries in the last 6 hours | Check 8 | — |
| 25a–25b | Sunday: "No times are available"; availability requests 400, 400, 200, 304; body of a 400 `VALIDATION_ERROR` | Check 3 (non-working day), B8 observation | The body of the Sunday request itself |

**What this establishes:** release PR #50 is merged into `main` and tagged `{TAG_PLANNED}`; Deploy demo run #13 built the image tagged with that commit, deployed it and passed its smoke test; Cloud Run revision `s96ba5182-00008-vpk` serves 100% of traffic on the digest that run built; the Sprint 2 migration was applied on top of the Sprint 1 data; administrator, doctor and patient sign-in work; the Sprint 1 doctors, services, settings, patients and schedules are intact; and on the deployed system a patient sees availability that follows the doctor's schedule, books a slot, finds it again after a reload, is refused with `409 SLOT_UNAVAILABLE` when the time has just been taken, a doctor is refused with `403` when calling `POST /appointments`, a patient who asks for another patient's appointment id gets `404`, and a day off (Sunday) offers no times. Six hours of Cloud Run logs (340 entries) showed no ERROR entries and no matches for four secret-related keywords.

**What it does not establish:** a conflict between two different patients or two simultaneous requests (covered by the backend tests, D2); the response body of the Sunday availability request; and that the logs hold no secrets of any other kind (the check used four keywords over six hours). Everything was run once, by hand, on the demo system.

{fig('pd-01-landing-page-cloud-run-url.png', 'Figure 1 — Landing page at https://s96ba5182-4d7hbszvwq-as.a.run.app (team screenshot, 6 Dec 2026).', 420)}
{fig('pd-02-migrate-job-log-sprint2-migration.png', 'Figure 2 — Cloud Shell, gcloud logging read for job s96ba5182-migrate (newest lines first): Applying migration 20261129090000_sprint2_appointments, All migrations have been successfully applied, container exit 0 (team screenshot).', 640)}
{fig('pd-03-admin-doctors.png', 'Figure 3 — Admin, Doctors: two active doctors (team screenshot, deployed system).')}
{fig('pd-04-admin-services.png', 'Figure 4 — Admin, Services: four active services including Consultation created in Lab 5 (team screenshot).')}
{fig('pd-05-admin-clinic-settings.png', 'Figure 5 — Admin, Clinic Settings: timezone Asia/Bangkok, fixed start interval 15 minutes, cancellation cutoff 24 hours (team screenshot).')}
{fig('pd-06-admin-patients.png', 'Figure 6 — Admin, Patients: two seeded patients (team screenshot).')}
{fig('pd-07-admin-schedule-lead-doctor-no-hours.png', 'Figure 7 — Admin, Schedules for Dr. Somchai Prasert (Lead): no weekly working hours (team screenshot).')}
{fig('pd-08a-admin-schedule-gp-sun-wed.png', 'Figure 8a — Admin, Schedules for Dr. Somchai Prasert, General Practice: Sunday off, Monday to Wednesday 09:00-12:00 and 13:00-17:00 (team screenshot).', 560)}
{fig('pd-08b-admin-schedule-gp-wed-sat.png', 'Figure 8b — Same schedule, Wednesday to Saturday: Saturday off, no holidays recorded (team screenshot).', 540)}
{fig('pd-09a-doctor-schedule-mon-wed.png', 'Figure 9a — Doctor portal, My Schedule, signed in as doctor@appointly.local: Monday to Wednesday (team screenshot).')}
{fig('pd-09b-doctor-schedule-thu-sat.png', 'Figure 9b — Doctor portal, My Schedule: Thursday, Friday, Saturday and Holidays and Time Off (team screenshot).')}
{fig('pd-10-doctor-my-appointments-coming-soon.png', 'Figure 10 — Doctor portal, My Appointments: Coming soon. The doctor appointment dashboard is not built (E4).')}
{fig('pd-11-release-pr-50-merged.png', 'Figure 11 — Release PR #50 "Release Sprint 2 (v0.2.0-sprint2)": merged into main from staging, 51 commits, 84 files changed; closes #44, #45 and #47 (team screenshot, 6 Dec 2026).', 480)}
{fig('pd-12-deploy-demo-run-13-summary.png', 'Figure 12 — Deploy demo run #13 (address bar: github.com/Piink7878/appointly-clinic-scheduling/actions/runs/47654710272) for the push to main, commit 6c80d64: status Success (4m 0s); test-and-docker and deploy jobs green; summary with commit image tag 6c80d64ac9cdc6c2d397651d3d148227934e7864, digest, Rollback: false and Smoke test: passed (team screenshot).', 680)}
{fig('pd-13-ci-run-pr-50.png', 'Figure 13 — CI & Docker Build run on release PR #50 (pull_request event): Success, test-and-docker 1m 42s (team screenshot).', 480)}
{fig('pd-14-patient-login-services.png', 'Figure 14 — Patient Portal after sign-in: Arisa Wongsuwan, patient@appointly.local, page /patient/services at the Cloud Run URL (team screenshot).')}
{fig('pd-15a-patient-book-slots-2026-12-10.png', 'Figure 15a — Book an Appointment: Comprehensive Health Checkup (60 mins), Dr. Somchai Prasert, General Practice, date 12/10/2026 (10 Dec 2026, a Thursday): start times 09:00 to 11:00 and 13:00 to 16:00 in 15-minute steps (team screenshot).')}
{fig('pd-15b-availability-response-and-confirmed.png', 'Figure 15b — My Appointments after booking ("Your appointment is confirmed", CONFIRMED, 10 Dec 2026, 09:00) with DevTools Network filtered on "availability": the response body lists startDatetime 2026-12-10T02:30:00.000Z = localTime 09:30 and the following slots. Two of the four requests are listed as failed (see the observation in B8) (team screenshot).', 680)}
{fig('pd-16a-patient-appointments-after-f5.png', 'Figure 16a — My Appointments after pressing F5: the CONFIRMED appointment 10 Dec 2026, 09:00 is still listed; the confirmation banner is still shown in this capture (team screenshot).')}
{fig('pd-16b-patient-appointments-three-bookings.png', 'Figure 16b — My Appointments loaded again, without the confirmation banner: three CONFIRMED appointments, 10 Dec 2026 09:00, 12 Nov 2027 09:00 and 12 Nov 2027 10:00 (team screenshot).', 440)}
{fig('pd-17a-409-two-windows.png', 'Figure 17a — Two windows signed in as the same patient. Left: three appointments are listed, the newest 12 Nov 2027 10:00. Right: the second window shows "That time was just taken. Please choose another time." and DevTools lists the request appointments with status 409, type fetch (team screenshot).', 680)}
{fig('pd-17b-409-response-slot-unavailable.png', 'Figure 17b — Response body of that 409: "success": false, error code "SLOT_UNAVAILABLE" (team screenshot).', 680)}
{fig('pd-18-second-patient-no-appointments.png', 'Figure 18 — Second seeded patient (patient.arisa@appointly.local) on My Appointments: "You have no upcoming appointments"; DevTools Network filtered on "appointments" (team screenshot). This is not the 404 test of check 7.', 680)}
{fig('pd-19-tags-v0.2.0-sprint2.png', 'Figure 19 — GitHub Tags: v0.2.0-sprint2 at commit 6c80d64 next to v0.1.0-sprint1 at 9808f96 (team screenshot, 6 Dec 2026).', 560)}
{fig('pd-20-cloud-shell-revision-and-migrate-executions.png', 'Figure 20 — Cloud Shell (project cpe-se-course-2026). Three commands were pasted together: gcloud run services describe (revision s96ba5182-00008-vpk, 100% traffic, image digest sha256:f9c0e78e...f659), gcloud run jobs executions list (s96ba5182-migrate-q4ffs, COMPLETE 1 / 1, created 2026-12-06 13:26:34 UTC) and gcloud logging read for severity ERROR, which printed nothing (team screenshot).', 680)}
{fig('pd-21-cloud-shell-log-keyword-search.png', 'Figure 21 — Cloud Shell: gcloud logging read for service s96ba5182 (last 6 hours, limit 500) piped to grep -i -E "password|token|authorization|cookie": no output (team screenshot).', 680)}
{fig('pd-22-doctor-post-appointments-403.png', 'Figure 22 — Doctor Portal signed in as doctor@appointly.local, DevTools Console: fetch POST /api/v1/appointments returns 403 (Forbidden) (team screenshot).', 680)}
{fig('pd-23a-first-patient-appointment-id.png', 'Figure 23a — Signed in as the first patient (patient@appointly.local), DevTools Preview of the appointments list: total 3, first item appointmentId a9ca553e-4868-4d1f-b606-94e32acb5c27 (team screenshot).', 680)}
{fig('pd-23b-second-patient-get-404.png', 'Figure 23b — Signed in as the second patient (patient.arisa@appointly.local), Console: fetch GET /api/v1/appointments/a9ca553e-4868-4d1f-b606-94e32acb5c27 returns 404 (Not Found). The two "allow pasting" lines are Console input that Chrome read as code and rejected; the fetch after them is the check (team screenshot).', 680)}
{fig('pd-24-cloud-shell-log-entry-count.png', 'Figure 24 — Cloud Shell: the log query of Figure 21 with --format="value(timestamp)" piped to wc -l: 340 entries in the last 6 hours (team screenshot).', 680)}
{fig('pd-25a-sunday-no-times.png', 'Figure 25a — Book an Appointment for Sunday 12/13/2026 (13 Dec 2026), Dr. Somchai Prasert, Flu Vaccination (15 mins): "No times are available on this date. Please try another day." Confirm booking is disabled. DevTools lists four availability requests: 400, 400, 200, 304 (team screenshot).', 680)}
{fig('pd-25b-availability-400-validation-error.png', 'Figure 25b — Response body of one of the two failed requests of Figure 25a: success false, code VALIDATION_ERROR, message "date: date must be a real calendar date (YYYY-MM-DD)" (team screenshot).', 680)}

# Appendix — Evidence index

| ID | File in repository | What it shows |
| :-- | :-- | :-- |
| E-1 | `docs/evidence/deliverable-2/tdd-red-unit.txt` | RED run |
| E-2 | `docs/evidence/deliverable-2/tdd-green-unit.txt` | GREEN run (73/73) |
| E-3 | `docs/evidence/deliverable-2/unit-all-green.txt` | 97/97 unit tests |
| E-4 | `docs/evidence/deliverable-2/route-guards-executed.txt` | 22/22 gate tests |
| E-5 | `docs/evidence/deliverable-2/sql-gist-exclusion-final.txt` | 19/19 SQL scenarios on PG16 |
| E-6 | `docs/evidence/deliverable-2/regression-sprint1-unit.txt` | 131/131 Sprint 1 unit |
| E-7 | `docs/evidence/deliverable-2/final-run.txt`, `build-and-client.txt`, `lint-full.txt` | Final build/test run |
| E-11 | `docs/evidence/deliverable-2/team-run-sprint1-regression.txt` | Sprint 1 suite on the candidate: 574/575, the 1 failure and its cause |
| E-10 | `docs/evidence/deliverable-2/team-run-integration-29of29.txt` | 29/29 API+DB tests on the team's machine, with the history of the 3 runs |
| E-12 | `docs/evidence/deliverable-2/team-run-integration-39of39.txt` | 39/39 after adding `list-and-access.test.ts`, team machine 21:07 |
| E-13 | `docs/evidence/deliverable-2/team-run-e2e-13of13.txt` | Playwright E2E 13/13, team machine 22:36, and again after the two PR #48 fixes (runs D and E); includes the failed 12/13 run 22:34 |
| E-8 | `docs/deliverable-2/traceability-matrix.md` | Matrix source |
| E-9 | `scripts/collect-deliverable-2-evidence.sh`, `docs/deliverable-2/RUN-ME.md` | What the team must run |
""")
    return "\n".join(c)

# ---------------------------------------------------------------- HTML + PDF
CSS = """
@page { size: A4; margin: 16mm 14mm 18mm 14mm; }
@page wide { size: A4 landscape; margin: 12mm 8mm 14mm 8mm; }
body { font-family: 'Loma','Garuda','DejaVu Sans',sans-serif; font-size: 9.2pt; line-height: 1.38; color: #1c1c1c; }
h1 { font-size: 17pt; margin: 0 0 6pt; border-bottom: 2px solid #1f4e79; padding-bottom: 3pt; page-break-before: always; color:#1f4e79 }
h1.first { page-break-before: avoid; }
h2 { font-size: 12.5pt; margin: 14pt 0 4pt; color:#1f4e79; page-break-after: avoid; }
h3 { font-size: 10.5pt; margin: 10pt 0 3pt; page-break-after: avoid; }
h4 { font-size: 9.6pt; margin: 8pt 0 2pt; page-break-after: avoid; }
table { border-collapse: collapse; width: 100%; margin: 5pt 0 9pt; font-size: 8pt; }
th, td { border: 0.6pt solid #9aa5b1; padding: 2.5pt 4pt; vertical-align: top; overflow-wrap: break-word; }
th { background: #e8eef5; text-align: left; }
tr { page-break-inside: avoid; }
img { max-width: 100%; border: 0.6pt solid #c9d1dc; }
code { font-family: 'DejaVu Sans Mono','Liberation Mono',monospace; font-size: 7.8pt; background:#f3f4f6; padding: 0 1pt; }
pre { background: #f6f8fa; border: 0.6pt solid #d0d7de; padding: 5pt; font-size: 7.2pt; line-height: 1.25; white-space: pre-wrap; overflow-wrap: break-word; page-break-inside: auto; }
pre code { background: none; font-size: 7.2pt; }
.tbc { background: #fff3cd; border: 0.8pt dashed #b58105; padding: 0 3pt; font-weight: bold; color:#7a5600; }
.cover { text-align:left; padding-top: 30mm; page-break-after: always; }
.cover h1 { border:none; page-break-before: avoid; font-size: 24pt; }
.banner { border: 1.2pt solid #b58105; background:#fff8e1; padding: 6pt 9pt; margin: 10pt 0; }
.wide { page: wide; }
.wide table { font-size: 6.4pt; }
.wide table { table-layout: fixed; }
.wide th, .wide td { padding: 1.6pt 2.5pt; }
.wide td:first-child, .wide th:first-child { white-space: nowrap; }
.wide th:nth-child(1){width:5.5%}.wide th:nth-child(2){width:6%}.wide th:nth-child(3){width:10%}.wide th:nth-child(4){width:12%}.wide th:nth-child(5){width:9%}.wide th:nth-child(6){width:30%}.wide th:nth-child(7){width:21%}.wide th:nth-child(8){width:6.5%}
.toc { page-break-after: always; }
.toc h1 { page-break-before: avoid; }
.toc table { font-size: 8.6pt; }
.toc td { border: none; border-bottom: 0.4pt dotted #aaa; padding: 1.2pt 3pt; }
.toc td.pg { text-align: right; width: 28pt; }
.toc tr.l1 td { font-weight: bold; padding-top: 4pt; }
.toc tr.l2 td:first-child { padding-left: 12pt; }
"""

def cover(head_pages=None):
    return f"""
<div class="cover">
<h1>Appointly — Deliverable 2</h1>
<p style="font-size:13pt">Sprint 2 implementation, Sprint 3 progress, updated specifications and release-readiness review</p>
<p>Course CPE 334 — Team TH-017 “2 auan” — clinic appointment scheduling system</p>
<table style="width:100%;font-size:9.5pt">
<tr><th style="width:30%">Student</th><td>Kamonnat Seetakhai — 67070501001 — GitHub <code>Kamonnatt23</code></td></tr>
<tr><th>Student</th><td>Benyapha Rattanakhunodom — 67070501030 — GitHub <code>Piink7878</code></td></tr>
<tr><th>Repository</th><td>{REPO}</td></tr>
<tr><th>Candidate commit</th><td>Sprint 2 is merged into <code>staging</code> (PR #46, #48, #49) and into <code>main</code> by release PR #50, merge commit <code>6c80d64</code>.</td></tr>
<tr><th>Immutable tag</th><td><code>{TAG_PLANNED}</code> — created on <code>6c80d64</code> (E9 Figure 19)</td></tr>
<tr><th>Deployed URL and version</th><td>Last accepted deployment: https://s96ba5182-4d7hbszvwq-as.a.run.app, commit <code>89633578</code>, revision <code>s96ba5182-00007-6g2</code> (Lab 7). Sprint 2 deployment: Deploy demo run #13 on <code>6c80d64</code> succeeded, smoke test passed (E9 Figure 12); Cloud Run revision <code>s96ba5182-00008-vpk</code> at 100% traffic (E9 Figure 20)</td></tr>
<tr><th>Document date</th><td>{TODAY}</td></tr>
</table>
<div class="banner"><b>Status of this document — read first.</b><br>
<b>Executed and passing (output saved):</b> 126 server unit and route-gate tests, 131 Sprint 1 unit tests, 344 client tests, 19 SQL scenarios on PostgreSQL 16, type check, lint and build — and the 29 Sprint 2 API+database tests, which the team ran on their own machine (PostgreSQL 16) on 5 Dec 2026: 29/29 after fixing one real defect and one test bug (section E4).<br>
<b>Sprint 1 regression (team machine):</b> 574 of 575 tests passed; the 1 failure (a guard test that did not know the new Sprint 2 routes) was fixed and that file re-run: 91/91.<br>
<b>Playwright E2E:</b> 13/13 on the team machine (not on GitHub Actions). <b>CI (GitHub Actions):</b> passed on PR #46 (run 47528984171), PR #48 (47546758736) and PR #49 (latest run 47646742967 on `3bb15c3`: backend 758/758, client 344/344, Docker build; earlier commit `fa71827`: run 47556065820); run IDs checked against GitHub Actions. The PR #49 run is a documentation PR, not the final release candidate.<br>
<b>Not built:</b> admin/doctor appointment UI, notifications (F-016), reminder worker (F-017), password reset (CHG-004).<br>
<b>Evidence supplied by the team:</b> the GitHub, Cloud Shell and browser evidence in E5 and E9 comes from screenshots and text the team gave the author; the author did not take them and cannot open the site. Nothing was invented, and what the evidence does not show is listed in E9. No TEAM TO COMPLETE boxes remain.</div>
</div>
"""

def render(md_text, toc_html):
    body = markdown.markdown(md_text, extensions=["tables", "fenced_code", "sane_lists"])
    body = body.replace("TEAM TO COMPLETE", "TEAM TO COMPLETE")  # no-op, marker kept
    # raw <span class="tbc"> inside markdown tables survives; plain 'TEAM TO COMPLETE' inside code is left alone
    # wrap the wide matrix: markdown does not parse inside <div>, so convert the table separately
    return body

def headings(html_body):
    hs = []
    for m in re.finditer(r"<h([12])(?: [^>]*)?>(.*?)</h\1>", html_body, re.S):
        txt = re.sub(r"<[^>]+>", "", m.group(2))
        hs.append((int(m.group(1)), html.unescape(txt).strip()))
    return hs

def toc_html(hs, pages):
    rows = []
    for lvl, t in hs:
        pg = pages.get(t, "")
        rows.append(f'<tr class="l{lvl}"><td>{html.escape(t)}</td><td class="pg">{pg}</td></tr>')
    return '<div class="toc"><h1>Contents</h1><table>' + "".join(rows) + "</table></div>"

def full_html(md_text, pages):
    # markdown does not process markdown inside raw <div>; split the wide block out
    parts = re.split(r'(<div class="wide">.*?</div>)', md_text, flags=re.S)
    out = []
    for p in parts:
        if p.startswith('<div class="wide">'):
            inner = p[len('<div class="wide">'):-len("</div>")]
            out.append('<div class="wide">' + markdown.markdown(inner, extensions=["tables"]) + "</div>")
        else:
            out.append(markdown.markdown(p, extensions=["tables", "fenced_code", "sane_lists"]))
    body = "\n".join(out)
    hs = headings(body)
    # H1 of the document are the five parts; promote the first one
    toc = toc_html(hs, pages)
    return f"<!doctype html><html><head><meta charset='utf-8'><title>Appointly Deliverable 2</title><style>{CSS}</style></head><body>{cover()}{toc}{body}</body></html>", hs

def to_pdf(html_text, out):
    from playwright.sync_api import sync_playwright
    tmp = pathlib.Path("/tmp/d2_report.html")
    tmp.write_text(html_text)
    footer = ("<div style=\"font-size:7pt;width:100%;text-align:center;color:#555\">"
              f"Appointly Deliverable 2 — TH-017 — commit {SHORT} — page <span class='pageNumber'></span> / <span class='totalPages'></span></div>")
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page()
        pg.goto(f"file://{tmp}")
        pg.pdf(path=str(out), prefer_css_page_size=True, display_header_footer=True,
               header_template="<div></div>", footer_template=footer, print_background=True)
        b.close()

def page_texts(pdf):
    n = int(re.search(r"Pages:\s+(\d+)", subprocess.run(["pdfinfo", str(pdf)], capture_output=True, text=True).stdout).group(1))
    return [subprocess.run(["pdftotext", "-f", str(i), "-l", str(i), "-layout", str(pdf), "-"], capture_output=True, text=True).stdout for i in range(1, n + 1)]

def main(out):
    out = pathlib.Path(out)
    md_text = build_md()
    html1, hs = full_html(md_text, {})
    to_pdf(html1, out)
    texts = page_texts(out)
    # contents occupy page 2; body starts at page 3
    def find(title):
        key = re.sub(r"\s+", " ", title)[:60]
        for i, t in enumerate(texts[2:], start=3):
            if key in re.sub(r"\s+", " ", t):
                return i
        return ""
    pages = {t: find(t) for _, t in hs}
    html2, _ = full_html(md_text, pages)
    to_pdf(html2, out)
    texts2 = page_texts(out)
    ok = len(texts2) == len(texts)
    print("pages:", len(texts2), "toc stable:", ok, "missing toc pages:", [t for t, p in pages.items() if not p])

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "/tmp/Deliverable2.pdf")
