# Lab 6 report — sources

Builds `../Appointly-Lab6-UAT-Report.pdf` (Parts A–D + appendices) with the same Markdown → HTML → Chromium pipeline as the Sprint 1 report.

```bash
cd reports/lab-06/source
npm install                # once: marked, highlight.js, IBM Plex fonts
node prepare-plan.mjs      # UAT plan from branch sprint-1-staging -> content/gen-A-plan.md (shared password replaced)
node prepare-record.mjs    # 7 console captures from docs/labs/lab-06/…equipflow.md -> content/gen-json-*.md
node build.mjs             # writes ../Appointly-Lab6-UAT-Report.pdf
```

* Hand-written text: `content/front.md A.md B.md C.md D.md app.md`. Files named `gen-*.md` are generated or wrapped logs and can be regenerated.
* `build.mjs` stops if an evidence ID used in a Part is missing from the index in `front.md`, an image is missing, or a secret-like string appears; it also checks the contents-table page numbers against the finished PDF (needs `pdftotext`).
* Figures: `../figures/` (`ui/` our EquipFlow screenshots, `partner/` TH-045_P2's retest captures, `evidence/` Cloud Run + CI, `logs/`, `code/`).
