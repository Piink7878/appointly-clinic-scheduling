"""Builds the Deliverable 2 traceability matrix from specs/02-feature-inventory-traceability.md.
Result labels are deliberately conservative:
  PASS            executed and passed (authoring environment: unit, gate, SQL; team machine: 29 API+DB tests, 5 Dec 2026)
  NOT RUN         written but not executed anywhere yet
  PLANNED         no test written yet
  NOT BUILT       feature code does not exist yet
  S1 PASS         Sprint 1 requirement, passed in Lab 6/7 CI (team evidence); unit part re-run here
  TEAM TO VERIFY  can only be checked on the deployed system
"""
import re, sys, pathlib, subprocess
ROOT = pathlib.Path(__file__).resolve().parents[3]
inv = (ROOT / "specs/02-feature-inventory-traceability.md").read_text()
UNIT = "server/tests/sprint-2/unit/"
INT = "server/tests/sprint-2/integration/"
GATE = "server/tests/sprint-2/gates/route-guards.test.ts"
S3U = "server/tests/sprint-3/unit/"

# feature -> (AC range, planned STS, executed evidence, written-not-run evidence, result)
FEAT = {
 "F-001": ("AC-F001-05..08", "STS-S2-018/021", f"{UNIT}timezone-validation.test.ts (register/password schemas); {GATE}", f"{INT}account.test.ts (3 tests)", "PASS"),
 "F-002": ("AC-F002-04..05", "STS-S2-019/021", GATE + " (patient-status route 401/403)", f"{INT}account.test.ts (status toggle)", "PASS"),
 "F-008": ("AC-F008-01..04", "STS-S2-017", "—", f"{INT}schedule-conflicts.test.ts (4)", "PASS"),
 "F-009": ("AC-F009-01..04", "STS-S2-001/002/010", f"{UNIT}slotEngine.test.ts (34)", f"{INT}booking.test.ts (AC-F009-01, -04)", "PASS"),
 "F-010": ("AC-F010-01..03", "STS-S2-003/008/011/021", f"{UNIT}slotEngine.test.ts; {UNIT}timezone-validation.test.ts; {GATE}", f"{INT}booking.test.ts (AC-F010-01..03)", "PASS"),
 "F-011": ("AC-F011-01..03", "STS-S2-006/009/012", f"server/tests/sprint-2/sql/gist-exclusion.sql (19/19, PG16); {UNIT}policy.test.ts", f"{INT}concurrency.test.ts (3)", "PASS"),
 "F-012": ("AC-F012-01..02", "STS-S2-013/021", GATE + " (401/403)", f"{INT}booking.test.ts (AC-F012-01/02)", "PASS"),
 "F-013": ("AC-F013-01..02", "STS-S2-014/021", GATE + " (401, list validation)", f"{INT}booking.test.ts (AC-F013-02 ownership)", "PASS: ownership/404, validation and list scoping/filters/pagination (team run); AC-F013-01 PASS (list-and-access.test.ts, team run 21:07)"),
 "F-014": ("AC-F014-01..03", "STS-S2-004/015", f"{UNIT}policy.test.ts (cutoff); {GATE}", f"{INT}lifecycle.test.ts (AC-F014-01/02)", "PASS"),
 "F-015": ("AC-F015-01..03", "STS-S2-005/016/021", f"{UNIT}policy.test.ts (transitions); {GATE}", f"{INT}lifecycle.test.ts", "PASS (team run); unassigned-doctor 404 PASS (list-and-access.test.ts, 21:07)"),
 "F-016": ("AC-F016-01..03", "STS-S3-006", "—", "—", "NOT BUILT (planned)"),
 "F-017": ("AC-F017-01..03", "STS-S3-001/002", f"{S3U}reminderPolicy.test.ts (18)", "—", "PARTIAL: due/backoff rules PASS; worker NOT BUILT"),
 "F-018": ("AC-F018-01..03", "STS-S3-003/004", f"{S3U}reportAggregate.test.ts (6); {GATE} (403)", "—", "PARTIAL: aggregation + gate PASS; API test PLANNED"),
 "F-019": ("AC-F019-01..03", "STS-S3-003/005", f"{S3U}reportAggregate.test.ts (6); {S3U}reportRange.test.ts (7); {GATE} (403)", "—", "PARTIAL: aggregation, 366/367-day boundary (unit) and gate PASS; API test PLANNED"),
}
NFR = {
 "NFR-002": ("Gate tests extended to Sprint 2/3 routes", "STS-S2-021", GATE, "PASS (Sprint 2/3 routes); S1 PASS"),
 "NFR-003": ("Ownership on appointments", "STS-S2-014", f"{INT}booking.test.ts", "PASS"),
 "NFR-004": ("No enumeration of foreign appointments (404)", "STS-S2-014", f"{INT}booking.test.ts", "PASS"),
 "NFR-005": ("HTTPS on deployed URL", "Lab 5 check", "—", "TEAM TO VERIFY on deployed URL"),
 "NFR-006": ("History/audit rows hide internals; no stack traces", "STS-S2-016", f"{INT}lifecycle.test.ts", "PARTIAL: history/audit rows PASS; redaction of Sprint 2 logs and error bodies not asserted"),
 "NFR-009": ("p95 < 2 s timing test", "not yet written", "—", "PLANNED (no measurement taken)"),
 "NFR-010": ("Timed availability query", "not yet written", "—", "PLANNED (no measurement taken)"),
 "NFR-011": ("10 parallel POSTs, one winner", "STS-S2-012/009", f"{INT}concurrency.test.ts; sql/gist-exclusion.sql", "PASS"),
 "NFR-012": ("23P01 exclusion constraint", "STS-S2-009", "server/tests/sprint-2/sql/gist-exclusion.sql", "PASS (19/19 on PG16)"),
 "NFR-013": ("Failed reschedule leaves original", "STS-S2-015", f"{INT}lifecycle.test.ts", "PASS"),
 "NFR-014": ("Name/duration snapshots", "STS-S2-016", f"{INT}lifecycle.test.ts", "PASS"),
 "NFR-015": ("Immutable audit trail", "STS-S2-016/017", f"{INT}lifecycle.test.ts; schedule-conflicts.test.ts", "PASS"),
 "NFR-016": ("E-mail failure never rolls back booking", "STS-S3-006", "—", "NOT BUILT (planned)"),
 "NFR-017": ("Async retry, no duplicates", "STS-S3-002/006", f"{S3U}reminderPolicy.test.ts (backoff)", "PARTIAL: backoff rule PASS; worker NOT BUILT"),
 "NFR-018": ("Idempotency-Key replay", "STS-S2-012/006", f"{UNIT}policy.test.ts; {INT}concurrency.test.ts", "PASS"),
 "NFR-019": ("Guided UI", "STS-S2-020", "—", "PARTIAL: booking journey PASS in Playwright E2E (STS-S2-020, team run 22:36); no usability review"),
 "NFR-020": ("UI feedback states", "STS-S2-020", f"client/tests/sprint-2/appointments.test.tsx (15)", "PARTIAL: loading, empty and error states PASS (component tests); S1 UI per Lab 6 UAT"),
 "NFR-021": ("Slot state UI", "STS-S2-020", f"client/tests/sprint-2/appointments.test.tsx (15)", "PARTIAL: slot list, 409 message and reload PASS (component tests); 409 path not in E2E"),
 "NFR-022": ("Responsive layouts", "Playwright viewport check", "—", "PLANNED / S1 per Lab 6 UAT"),
 "NFR-024": ("Three-tier layout review", "review", "server/src/modules/*", "REVIEWED (no automated test)"),
 "NFR-025": ("Backend validation of all inputs", "STS-S2-008/021", f"{UNIT}timezone-validation.test.ts; {GATE}", "PASS (Sprint 2/3 schemas); S1 PASS"),
 "NFR-026": ("Cross-browser run", "Playwright", "—", "PARTIAL: Chromium only, 13/13 PASS (team run 22:36); other browsers not run"),
 "NFR-027": ("UTC storage / Bangkok conversion", "STS-S2-007", f"{UNIT}timezone-validation.test.ts", "PASS"),
}
S1_NOTE = "S1 PASS (Lab 6/7 CI; re-run on candidate 5 Dec: 574/575, fixed file 91/91, see E3)"

def rows():
    out = []
    for m in re.finditer(r"^\| \*\*((?:FR|BR|NFR)-\d+)\*\* \|(.*)$", inv, re.M):
        rid, rest = m.group(1), [c.strip() for c in m.group(2).split("|")]
        if rid.startswith("NFR"):
            feats = re.findall(r"F-\d{3}", rest[1]); sprint = rest[2]
        else:
            feats = re.findall(r"F-\d{3}", rest[1]); sprint = rest[2]
        out.append((rid, feats, sprint))
    return out

def build(version):
    lines = []
    for rid, feats, sprint in rows():
        s1 = "Sprint 1" in sprint or "Lab 5" in sprint
        s23 = bool(re.search(r"Sprint [23]|Sprint 1[–&]3|Sprint 1 & 2|Sprint 2 & 3|Lab 5 / Sprint 3|1–3", sprint)) and not re.fullmatch(r"Sprint 1\s*", sprint.strip())
        ac = re.findall(r"AC-F\d{3}-\d{2}(?:`, `-\d{2})?", sprint)
        s1sts = re.findall(r"STS-S1-\d{3}", sprint)
        if rid.startswith("NFR") and rid in NFR:
            n = NFR[rid]; act = n[2]; res = n[3]; planned = n[1]; ver = n[0]
            ac_s = n[0]
            line = (rid, ", ".join(feats[:4]) + ("…" if len(feats) > 4 else ""), sprint, ac_s, planned, act, res, version)
        elif rid.startswith("NFR"):
            line = (rid, ", ".join(feats[:4]) + ("…" if len(feats) > 4 else ""), sprint, "Sprint 1 verification (see SRS)", ", ".join(s1sts) or "STS-S1", "Lab 6/7 CI evidence", S1_NOTE, "v0.1.0-sprint1 → Lab 7 8963357")
        else:
            s23feats = [f for f in feats if f in FEAT and (f not in ("F-001","F-002","F-006","F-007","F-003","F-004","F-005") or "Sprint 2" in sprint or "Sprint 3" in sprint)]
            if "Sprint 2" not in sprint and "Sprint 3" not in sprint:
                s23feats = []
            parts_ac, parts_sts, parts_act, parts_res = [], [], [], []
            if s1 and ("Sprint 1" in sprint):
                parts_ac.append("S1: " + (", ".join(re.findall(r"AC-F\d{3}-\d{2}", sprint)) or "see Sprint 1 contract"))
                parts_sts.append("S1: " + (", ".join(s1sts) or "STS-S1"))
                parts_act.append("Sprint 1 CI suite (Lab 6/7)")
                parts_res.append(S1_NOTE)
            for f in s23feats:
                a, sts, ex, wr, rs = FEAT[f]
                parts_ac.append(a); parts_sts.append(sts)
                parts_act.append(ex + ("" if wr == "—" else f" | integration (team run 5 Dec): {wr}"))
                parts_res.append(f"{f}: {rs}")
            if not parts_ac:
                parts_ac, parts_sts, parts_act, parts_res = ["—"], ["—"], ["—"], ["GAP: no mapping"]
            line = (rid, ", ".join(feats), sprint, "; ".join(dict.fromkeys(parts_ac)), "; ".join(dict.fromkeys(parts_sts)), "; ".join(dict.fromkeys(parts_act)), " / ".join(dict.fromkeys(parts_res)), version if s23feats or rid in NFR else "v0.1.0-sprint1 → Lab 7 8963357")
        lines.append(line)
    return lines

if __name__ == "__main__":
    ver = sys.argv[1] if len(sys.argv) > 1 else "candidate"
    L = build(ver)
    md = ["| Req | Feature | Sprint | AC / NFR verification | Planned test | Actual file / test | Result | Version |", "| :-- | :-- | :-- | :-- | :-- | :-- | :-- | :-- |"]
    for r in L:
        md.append("| " + " | ".join(c.replace("|", "/") for c in r) + " |")
    (ROOT / "docs/deliverable-2/traceability-matrix.md").write_text("\n".join(md) + "\n")
    from collections import Counter
    c = Counter()
    for r in L:
        t = r[6]
        c["GAP"] += "GAP" in t
    print(len(L), "rows;", dict(c))
