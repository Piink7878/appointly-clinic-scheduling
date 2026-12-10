// Extracts the seven sanitized JSON console captures from our Part B execution record verbatim, so they are
// never retyped:  node prepare-record.mjs  ->  content/gen-json-<case>.md (one fenced block each)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const rec = readFileSync(join(repo, 'docs/labs/lab-06/lab_6_part_b_independent_uat_execution_record_equipflow.md'), 'utf8').replace(/\r\n/g, '\n');
const blocks = [...rec.matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => m[1]);
const names = ['02', '03', '04', '05', '01A', '01B', '06'];
if (blocks.length !== names.length) throw new Error(`expected ${names.length} JSON blocks, found ${blocks.length}`);
blocks.forEach((b, i) => {
  if (/"password"|bearers|eyJ[A-Za-z0-9_-]{10,}|authorization"|access_token=/i.test(b)) throw new Error(`sensitive word in block ${names[i]}`);
  writeFileSync(join(here, 'content', `gen-json-${names[i]}.md`), '```json\n' + b + '\n```\n');
});
console.log('wrote', names.map((n) => `gen-json-${n}.md`).join(', '));
