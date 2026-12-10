> Appendices are part of this PDF so that no assessed material depends on an external link. Material is included once and referenced from the Parts.

## App.A  Applicable Sprint 1 contract sections

@include gen-contract.md

## App.B  Recording and acceptance template given to the UAT team (from the plan, section 6)

This is section 6 of `uat-plan.md`, the blank form TH-045_P2 used to record results, file defects and sign off. It is part of the handoff (EV-A-01).

@include gen-App-template.md

## App.C  Complete fix diff (EV-D-05)

`git diff e87f840 10d4a3c -- server/src/modules/schedules/scheduleValidator.ts server/src/modules/schedules/service.ts` — the two production files changed for DEF-AP-02 and DEF-AP-03 (the new test file is excerpted in D.3 and D.4.2; `timezone-handling.test.ts` gained two lines of clean-up).

@include gen-fix-diff.md

## App.D  Concurrency test excerpt added after the teammate review (abfd142)

@include gen-concurrency-excerpt.md

## App.E  How this PDF was built

* Sources: `reports/lab-06/source/` (`content/*.md`, `build.mjs`, `prepare-plan.mjs`, `prepare-record.mjs`, `style.css`). `prepare-plan.mjs` reads the UAT plan from branch `sprint-1-staging` and replaces the shared password; `prepare-record.mjs` extracts the seven console captures from our Part B execution record; neither retypes content.
* `build.mjs` prints the PDF with Chromium (Playwright) and measures the contents-table page ranges; it **fails** if an evidence ID used in a Part is missing from the index in section 0.4, if an image file is missing, or if a secret-like string appears in the text.
* Screenshots were downscaled to ≤ 1900 px wide JPEG; EV-TH017-04 had a personal bookmarks bar cropped out. No other pixel was edited.
