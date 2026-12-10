// ==============================================================================
// Reads the Part A UAT plan exactly as committed on `sprint-1-staging`, redacts the shared test password,
// and writes the two generated Markdown fragments that build.mjs includes:
//   content/gen-A-plan.md      sections 2-5 of uat-plan.md  (scope, accounts, run order, executable cases)
//   content/gen-App-template.md section 6 (execution log, defect template, sign-off template)
// Nothing is retyped, so the PDF cannot drift from the handoff document the UAT team received.
//   node prepare-plan.mjs [path-to-uat-plan.md]
// ==============================================================================
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const arg = process.argv[2];
const raw = arg
  ? readFileSync(arg, 'utf8')
  : execFileSync('git', ['show', 'sprint-1-staging:docs/labs/lab-06/uat-plan.md'], { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 24 });

let text = raw.replace(/\r\n/g, '\n');

// --- redact the shared password (Lab 6 spec 4.2: no secrets in the PDF) -------------------------------------------
const REDACTED = '<PASSWORD - delivered privately>';
text = text.replace(/<ChangeMe123!>/g, REDACTED).replace(/ChangeMe123!/g, REDACTED);
if (/ChangeMe/i.test(text)) throw new Error('password redaction incomplete');

// --- split on level-2 headings ----------------------------------------------------------------------------------
const parts = text.split(/\n(?=## )/);
const sec = (n) => {
  const s = parts.find((p) => p.startsWith(`## ${n}. `));
  if (!s) throw new Error(`section ${n} not found`);
  return s.replace(/\n---\s*$/, '').trim();
};

// the mermaid run-order diagram becomes a plain-text one (the PDF has no mermaid renderer)
const ORDER = [
  '```text',
  '1. UAT-AP-03  Forbidden role + inactive-account denial   (negative RBAC first, baseline untouched)',
  '      |',
  '2. UAT-AP-02  Schedule overlap 422 + service 481 min 400  (invalid input must not change state)',
  '      |',
  '3. UAT-AP-01  Doctor split-shift journey                   (normal journey, creates the clean schedule)',
  '      |',
  '4. UAT-AP-06  Doctor holiday exception                     (builds on the schedule from step 3)',
  '      |',
  '5. UAT-AP-05  Doctor-service assignment + patient filter   (admin -> patient cross-entity journey)',
  '      |',
  '6. UAT-AP-04  Persistence, audit trail, token revocation   (settings write last, ends with logout)',
  '```',
].join('\n');

const renum = (s) =>
  s
    .replace(/```mermaid[\s\S]*?```/g, ORDER)
    .replace(/^## (\d+)\. /gm, '## A.$1 ')
    .replace(/^### (\d+\.\d+) /gm, '### A.$1 ')
    .replace(/^#### (Case ID)/gm, '#### $1');

const body = ['2', '3', '4', '5'].map((n) => renum(sec(n))).join('\n\n');
writeFileSync(join(here, 'content', 'gen-A-plan.md'), body + '\n');

const tmpl = renum(sec('6')).replace(/^## A\.6 /m, '## ').replace(/^### A\.(6\.\d) /gm, '### $1 ');
writeFileSync(join(here, 'content', 'gen-App-template.md'), tmpl + '\n');

console.log(`gen-A-plan.md ${body.length} chars, gen-App-template.md ${tmpl.length} chars, password redacted`);
