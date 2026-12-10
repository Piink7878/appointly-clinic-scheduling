## App.1 Submission checklist - CPE334 Lab 7 §5

| Required outcome | Evidence in this PDF | Status |
| :--- | :--- | :---: |
| Approved request changes behavior already implemented in Sprint 1; precise old/new rule and both baseline/pre-change versions are identified. | Part A request and contract; Part B version table (`v0.1.0-sprint1` / `9808f96`, `10d4a3c`, and actual pre-change `4c3b5d5`). | **PASS** |
| Impact analysis, revised contract, and teammate review precede implementation in recorded history. | Part A traceability, impact matrix, old/new excerpts, and pre-RED review; Part B ordered commit sequence and timestamps. | **PASS** |
| Meaningful test fails on old code and passes with the fix; relevant existing regression remains covered. | Part B setup/assertions, actual RED and GREEN summaries, revised expectation explanation, and full server/client regression outcomes. | **PASS** |
| Review, CI, release version, and deployment checks form one traceable sequence. | Part B PR #41 and #42 review text, CI/run identifiers, merge SHAs, migration result, deployed revision, and smoke checks. | **PASS** |
| Five metrics reconcile to embedded source tables; percentage numerator and denominator are stated; interpretation is at most 100 words. | Part C: dated definitions/windows and compact issue, PR, test, defect, and workflow tables; M5 `7/8 = 87.5%`; EV-07-035 is exactly 69 words. | **PASS** |
| Readiness is stated for the maintained Sprint 1 scope; all three retrospective answers and assessed evidence are in this PDF. | Part D READY verdict, defects and debt, three retrospective answers, contributions, AI-use declaration, and known limitations; appendices are embedded here. | **PASS** |

**Final §5 result: PASS (6/6 checklist rows).** This result applies to this self-contained PDF and the maintained Sprint 1 change only; it does not claim that later-sprint booking functionality is complete.

## App.2 PDF and evidence audit

The report was built with the Lab 6 Markdown-to-HTML-to-Chromium pipeline. The final PDF has 23 pages. An independent `pypdf` text extraction verified the rendered contents ranges: Part A 5–9, Part B 10–16, Part C 17–19, Part D 20–22, and Appendix 23. The embedded manual check-c screenshot appears on page 16. The builder's optional `pdftotext` executable was unavailable; the independent extraction and range comparison passed.

The included report-content Markdown and extracted-PDF scans found **0 matches** for the known seed-password marker, bearer/JWT-like token patterns, password assignments, or cookie-value assignments. No live credentials are included; the pre-existing synthetic test-fixture value was not reproduced. The source builder also verified that all cited EV IDs are indexed and that the screenshot exists. **Final CPE334 Lab 7 §5 checklist: PASS, 6/6 rows.**
