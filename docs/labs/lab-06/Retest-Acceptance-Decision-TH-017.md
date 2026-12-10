[CPE334 Lab 6 — Part D Independent Retest & Final Sprint 1 Acceptance Decision]
Product Team: TH-017 (2 auan — Kamonnat Seetakai 67070501001, Benyapha Rattanakhunodom 67070501030)
Independent UAT Team: TH-045_P2 (EquipFlow — Norawit Mahaprom 67070501026, Pawarisa Thongchua 67070501032)

1) Tested Release & Revision Verified:
- Live URL: https://s96ba5182-4d7hbszvwq-as.a.run.app
- Active Cloud Run Revision: s96ba5182-00006-x6z (100% traffic)
- Main Release Commit SHA: 10d4a3c664b6461c2ecb2a5b7b0591ab4fed1d4f
- Retest & Closure Date/Time (ICT): 27 November 2026 (01:27–03:15 ICT & 18:27–18:32 ICT)
- Independent Testers: Norawit Mahaprom (67070501026) & Pawarisa Thongchua (67070501032)

2) Retest & Verification Outcomes (14 Sanitized Captures — All PASS):
- DEF-AP-02 (Schedule exception duplicate/overlap): PASS
  * Duplicate full-day HOLIDAY & overlapping partial-day (13:00–17:00) on 2026-12-31 both returned HTTP 409 (SCHEDULE_EXCEPTION_CONFLICT) with UI conflict alert.
  * Extended edge checks on 2027-01-15 & 2027-01-18 confirmed partial-over-partial overlap -> 409, reverse full-day over existing partial -> 409, while disjoint (13:00–18:07) and adjacent touching (12:00–15:00) succeeded cleanly (201) and temporary rows were removed.
- DEF-AP-03 (Past-date exception API bypass): PASS
  * Both 2020-01-01 and yesterday boundary 2026-11-26 (Asia/Bangkok) returned HTTP 400 (VALIDATION_ERROR: "is in the past. Only today or future dates are allowed."); today 2026-11-27 succeeded (201) and was cleaned up.
- UAT-AP-06 Sanity Check (2027-01-20 Holiday create & delete): PASS
  * Created ("Holiday added for Wed, 20 Jan 2027.") and removed cleanly.
- Regression & Follow-Up Closure Checks: PASS
  * UAT-AP-02 (overlap 422 + scheduleUnchanged: true; service 481 -> 400 + serviceCountUnchanged: true)
  * UAT-AP-03 (inactive login 403 Forbidden; /admin/doctors -> /unauthorized; GET /admin/patients 403 FORBIDDEN; pre/post clinic settings unchanged: true)
  * UAT-AP-05 (positive assignment Dr. Somchai Prasert Lead <-> Consultation -> 201 + directory filter + 200 unassign restore)
  * UAT-AP-07 (isolated blankNameOnly 400, futureDobOnly 400, positive profile round-trip 200 & restore)
  * F-007 Invalid IANA timezone ("Mars/Phobos") -> 400 VALIDATION_ERROR

3) Confirmation of DEF-AP-01 & Observability Notes:
- DEF-AP-01 (Minor — Idle access_token 401 without silent refresh): Confirmed acceptable as an explicitly documented Known Minor Limitation for Sprint 1 (no data/security leak; manual re-login restores access).
- UAT-AP-04 AuditLog / OBS-AP-02 & OBS-AP-01: Confirmed AuditLog viewer UI/API is outside Sprint 1 scope (covered by Team TH-017 automated integration tests), and OBS-AP-01 dirty-form guard / HH:mm wording noted.

4) Official Final Sprint 1 UAT Acceptance Decision:
- Decision: "Accepted with explicitly documented minor limitations"
- Accepted Version: Appointly Sprint 1 — Revision s96ba5182-00006-x6z / Commit 10d4a3c664b6461c2ecb2a5b7b0591ab4fed1d4f
- Condition / Known Minor Limitation: DEF-AP-01 (idle session expiration requiring manual re-authentication).

All 14 sanitized captures are archived in docs/evidence/lab-06/l6-5-retest-appointly/ (temporary test fixtures cleaned up and baseline verified intact). Well done!