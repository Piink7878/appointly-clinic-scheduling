// ==============================================================================
// Appointly - CPE 334 Lab 7 report (Team TH-017) - PDF builder
// ==============================================================================
//   npm install            (once: marked, highlight.js, IBM Plex fonts)
//   node prepare-plan.mjs  (UAT plan from sprint-1-staging -> content/gen-*.md, password redacted)
//   node build.mjs         (writes ../Appointly-Lab7-Maintenance-Report.pdf; intermediate HTML stays in this folder)
//
// content/front.md, A.md ... D.md, app.md  ->  HTML  ->  PDF (Chromium from Playwright, same pipeline as the
// Sprint 1 report). Contents-table page ranges are measured, not typed. The build also checks that every evidence
// ID used in the text exists in the evidence index (front.md) and that every image file exists.
// ==============================================================================

import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Marked } from 'marked';
import hljs from 'highlight.js';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const { chromium } = createRequire(join(repo, 'package.json'))('playwright-core');
const OUT_HTML = join(here, 'Appointly-Lab7-Maintenance-Report.html');
const OUT_PDF = resolve(here, '../Appointly-Lab7-Maintenance-Report.pdf');
const warnings = [];
const errors = [];

// --- team data -----------------------------------------------------------------------------------------------------
const MEMBERS = [
  { no: 1, en: 'Benyapha Rattanakhunodom', id: '67070501030', gh: 'Piink7878' },
  { no: 2, en: 'Kamonnat Seetakhai', id: '67070501001', gh: 'Kamonnatt23' },
];
const FINAL_DECISION = 'READY for maintained Sprint 1 scope only; known limitations and follow-up are retained.';

// --- segments -------------------------------------------------------------------------------------------------------
const PARTS = [
  { id: 'front', letter: '', title: 'Report scope and evidence index', file: 'front.md', toc: 'Front matter' },
  { id: 'a', letter: 'A', title: 'Change impact and updated contract', file: 'A.md', toc: 'Part A' },
  { id: 'b', letter: 'B', title: 'Implementation and regression-safe delivery', file: 'B.md', toc: 'Part B' },
  { id: 'c', letter: 'C', title: 'Objective engineering metrics', file: 'C.md', toc: 'Part C' },
  { id: 'd', letter: 'D', title: 'Release readiness and retrospective', file: 'D.md', toc: 'Part D' },
  { id: 'app', letter: '', title: 'Evidence appendices and §5 checklist', file: 'app.md', toc: 'Appendix' },
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const EVID = /EV-07-\d{3}[a-z]?/g;

// --- markdown ---------------------------------------------------------------------------------------------------------
const marked = new Marked({ gfm: true, breaks: false });
const BOX = /[─-╿▲-▼]/;
const highlight = (text, lang) => (lang && hljs.getLanguage(lang) ? hljs.highlight(text, { language: lang }).value : esc(text));

marked.use({
  renderer: {
    code({ text, lang }) {
      const language = (lang || '').trim().split(/\s+/)[0];
      const lines = text.replace(/\n$/, '').split('\n');
      const longest = Math.max(...lines.map((l) => [...l].length));
      const keep = lines.length <= 58 ? ' keep' : '';
      // long plain-text blocks (logs, quoted messages) wrap normally; only real diagrams stay unwrapped and shrink to fit
      if (language === 'text' && longest > 96) return `<pre class="${keep.trim()}"><code>${esc(text)}</code></pre>\n`;
      if (language === 'text' || (!language && (BOX.test(text) || /^\+-/m.test(text)))) {
        const size = Math.min(7.6, Math.floor((462 / (longest * 0.61)) * 10) / 10);
        if (size < 5.2) warnings.push(`diagram line of ${longest} chars needs ${size}pt`);
        return `<pre class="diagram${keep}" style="font-size:${size}pt"><code>${esc(text)}</code></pre>\n`;
      }
      return `<pre class="${keep.trim()}"><code class="hljs">${highlight(text, language)}</code></pre>\n`;
    },
    // ![caption](path)  ->  figure with caption; several comma-less images may be stacked with the "stack" title
    image({ href, title, text }) {
      const file = resolve(here, href);
      if (!existsSync(file)) {
        errors.push(`image missing: ${href}`);
        return '';
      }
      const plain = text.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
      return `<figure class="figure${title === 'stack' ? ' stack' : ''}"><img src="${pathToFileURL(file).href}" alt="${esc(plain)}"><figcaption>${esc(plain)}</figcaption></figure>`;
    },
  },
});

function renderMarkdown(source) {
  let html = marked.parse(source.replace(/^﻿/, '').replace(/\r\n/g, '\n'));
  html = html.replace(/<table>([\s\S]*?)<\/table>/g, (_, inner) => {
    const cols = (inner.match(/<th[ >]/g) || []).length;
    return `<table class="md${cols >= 6 ? ' dense' : ''}">${inner}</table>`;
  });
  html = html.replace(
    /<blockquote>\s*<p>\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(?:<br\s*\/?>)?\s*/g,
    (_, kind) => `<blockquote class="${kind.toLowerCase()}"><p><span class="callout-title">${kind}</span><br>`,
  );
  // evidence IDs in the first column never wrap
  html = html.replace(/<td>(EV-(?:[ACD]-\d\d|TH017-\d\d[AB]?))<\/td>/g, '<td class="nw">$1</td>');
  // images inside a paragraph break layout: unwrap <p><figure>..</figure></p>
  html = html.replace(/<p>\s*(<figure[\s\S]*?<\/figure>)\s*<\/p>/g, '$1');
  return html;
}

// "@include name.md" lines are replaced by the content of that file (generated fragments)
function loadMarkdown(name, seen = new Set()) {
  const path = join(here, 'content', name);
  if (!existsSync(path)) {
    errors.push(`content file missing: ${name} (run node prepare-plan.mjs?)`);
    return '';
  }
  if (seen.has(name)) throw new Error(`include cycle: ${name}`);
  const next = new Set(seen).add(name);
  return readFileSync(path, 'utf8')
    .replace(/\r\n/g, '\n')
    .replace(/^@include (\S+)\s*$/gm, (_, inc) => loadMarkdown(inc, next));
}

const sources = Object.fromEntries(PARTS.map((p) => [p.id, loadMarkdown(p.file)]));

// --- consistency checks: evidence IDs <-> index ----------------------------------------------------------------------
const indexIds = new Set((sources.front.match(/^\|\s*(EV-07-\d{3}[a-z]?)\s*\|/gm) || []).map((l) => l.replace(/[|\s]/g, '')));
const usedIds = new Map();
for (const p of PARTS) {
  if (p.id === 'front') continue;
  const ids = new Set(sources[p.id].match(EVID) || []);
  usedIds.set(p.id, [...ids].sort());
}
const allUsed = new Set([...usedIds.values()].flat());
for (const id of allUsed) if (!indexIds.has(id)) errors.push(`evidence ID ${id} used in text but missing from the evidence index`);
for (const id of indexIds) if (!allUsed.has(id)) warnings.push(`evidence ID ${id} is in the index but never cited in a Part`);

// --- secret scan on the source text ---------------------------------------------------------------------------------
for (const p of PARTS) {
  for (const re of [/ChangeMe\d*/i, /Bearer\s+[A-Za-z0-9._-]{12,}/, /eyJ[A-Za-z0-9_-]{15,}\./, /access_token=[A-Za-z0-9]/, /refresh_token=[A-Za-z0-9]/])
    if (re.test(sources[p.id])) errors.push(`possible secret in ${p.file}: ${re}`);
}

// --- fonts ------------------------------------------------------------------------------------------------------------------
function fontCss() {
  const list = [
    ...[400, 500, 600, 700].map((w) => ['@fontsource/ibm-plex-sans-thai', `${w}.css`]),
    ...[400, 600].map((w) => ['@fontsource/ibm-plex-mono', `${w}.css`]),
  ];
  return list
    .map(([pkg, file]) => {
      const dir = join(here, 'node_modules', pkg);
      const base = pathToFileURL(join(dir, 'files')).href;
      return readFileSync(join(dir, file), 'utf8').replaceAll('url(./files/', `url(${base}/`);
    })
    .join('\n');
}

// --- document -------------------------------------------------------------------------------------------------------------
function compactIds(ids) {
  return ids.length ? ids.join(', ') : '–';
}

function buildHtml(pageInfo) {
  const css = fontCss() + '\n' + readFileSync(join(here, 'style.css'), 'utf8');
  const bodies = PARTS.map((p) => {
    const title = p.letter ? `Part ${p.letter}: ${p.title}` : p.title;
    return `<section class="part" id="part-${p.id}" data-seg="${p.id}">
<h1 class="part-title">${esc(title)}</h1>
<div class="part-source">${esc(p.id === 'front' ? 'Team TH-017 · Appointly · CPE 334 Lab 7' : `Source: content/${p.file}`)}</div>
${renderMarkdown(sources[p.id])}</section>`;
  });
  const navRows = PARTS.map((p) => {
    const range = pageInfo ? (pageInfo[p.id].count > 1 ? `${pageInfo[p.id].start}–${pageInfo[p.id].start + pageInfo[p.id].count - 1}` : `${pageInfo[p.id].start}`) : '–';
    const ids = p.id === 'front' ? 'index of all EV-IDs' : compactIds(usedIds.get(p.id) || []);
    return `<tr><td class="part">${p.toc}</td><td><a href="#part-${p.id}">${esc(p.title)}</a><small class="plain">${esc(ids)}</small></td><td class="pg">${range}</td></tr>`;
  }).join('');
  const memberRows = MEMBERS.map((m) => `<tr><td>${m.no}</td><td>${m.en}</td><td>${m.id}</td></tr>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Appointly — CPE 334 Lab 7 Maintenance Report (TH-017)</title>
<style>${css}
.cover table.info th { width: 40mm; } .cover .en { color: #4b5563; font-size: 8.6pt; }
.cover .decision { margin: 0 0 4mm; padding: 5pt 8pt; border: 1pt solid var(--accent); background: #eff3fb; font-size: 9.6pt; color: var(--ink-strong); text-align: left; }
.nav td small.plain { font-family: var(--font); line-height: 1.35; }
figure.figure { margin: 0 0 5mm; } .figure img { max-height: 190mm; }
</style></head><body>
<section class="cover" data-seg="cover">
  <div class="course">CPE 334 Software Engineering · Lab 7</div>
  <h1>Appointly</h1>
  <div class="subtitle">Software Maintenance and Release Readiness</div>
  <div class="subtitle-th">Clinic Appointment &amp; Scheduling Management System · Team TH-017</div>
  <div class="deliverable">MNT-LAB7-01 · Allow 45-minute fixed start intervals</div>
  <div class="details">
    <p class="caption-line">Product team members</p>
    <table><thead><tr><th style="width:12mm">No.</th><th>Name</th><th style="width:34mm">Student ID</th></tr></thead><tbody>${memberRows}</tbody></table>
    <table class="info"><tbody>
      <tr><th>Theme / context</th><td>Clinic appointment and scheduling; maintained Sprint 1 F-007 clinic configuration behavior.</td></tr>
      <tr><th>Repository</th><td>https://github.com/Piink7878/appointly-clinic-scheduling</td></tr>
      <tr><th>Accepted Sprint 1 baseline</th><td>Tag v0.1.0-sprint1 / commit 9808f96</td></tr>
      <tr><th>Pre-change references</th><td>Lab 6 accepted main release 10d4a3c; staging pre-change branch point 4c3b5d5 (intervening Lab 6 documentation-only update).</td></tr>
      <tr><th>Main release</th><td>Merge commit 89633578fc0a2a1c88e997a4150db5d3bc36981e</td></tr>
      <tr><th>Deployed service</th><td>Cloud Run s96ba5182 · revision s96ba5182-00007-6g2 · 100% traffic</td></tr>
      <tr><th>Live URL</th><td>https://s96ba5182-4d7hbszvwq-as.a.run.app</td></tr>
    </tbody></table>
    <p class="decision"><strong>Readiness:</strong> ${esc(FINAL_DECISION)} See Part D for the checklist, limitations, and follow-up.</p>
  </div>
</section>
<section class="nav" data-seg="nav">
  <h1>Table of Contents</h1>
  <table><thead><tr><th>Section</th><th>Title and evidence IDs cited</th><th class="pg">Pages</th></tr></thead><tbody>${navRows}</tbody></table>
  <p class="legend">Evidence IDs are listed under each Part in this contents table and in the evidence index. All assessed findings, review text, test results, source tables, and smoke evidence are reproduced in this PDF; repository links are supplementary.</p>
</section>
${bodies.join('\n')}
</body></html>`;
}

// --- print ----------------------------------------------------------------------------------------------------------------
const pageCount = (buf) => (buf.toString('latin1').match(/\/Type\s*\/Page(?![\w])/g) || []).length;


// Page numbers of the contents table are verified against the finished PDF (pdftotext), because a segment printed
// alone can paginate differently from the same segment inside the full document.
function detectStarts(pdfPath, total) {
  const starts = {};
  try {
    for (let pg = 3; pg <= total; pg += 1) {
      const text = execFileSync('pdftotext', ['-f', String(pg), '-l', String(pg), '-layout', pdfPath, '-'], { encoding: 'utf8', maxBuffer: 1 << 26 });
      const lines = text.split('\n').map((l) => l.trim());
      for (const part of PARTS) {
        const heading = (part.letter ? `Part ${part.letter}: ` : part.title).slice(0, 28);
        if (!(part.id in starts) && lines.some((l) => l.startsWith(heading) && l.length < 140)) starts[part.id] = pg;
      }
    }
    return starts;
  } catch {
    return null;
  }
}

async function load(page) {
  await page.goto(pathToFileURL(OUT_HTML).href);
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(async () => {
    await Promise.all([...document.fonts].map((f) => f.load().catch(() => null)));
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => (img.complete ? null : new Promise((r) => { img.onload = r; img.onerror = r; }))));
  });
  const broken = await page.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src));
  if (broken.length) throw new Error(`images failed to load: ${broken.join(', ')}`);
}

async function main() {
  if (errors.length) {
    for (const e of errors) console.error('ERROR:', e);
    process.exit(1);
  }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    writeFileSync(OUT_HTML, buildHtml(null));
    await load(page);
    const segs = ['cover', 'nav', ...PARTS.map((p) => p.id)];
    // every segment starts on a fresh page, so each one is printed alone and its pages are counted
    const counts = {};
    for (const seg of segs) {
      await page.evaluate((only) => document.querySelectorAll('[data-seg]').forEach((e) => (e.style.display = e.dataset.seg === only ? '' : 'none')), seg);
      await page.evaluate(() => document.fonts.ready);
      counts[seg] = pageCount(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
    }
    const info = {};
    let next = 1;
    for (const seg of segs) {
      info[seg] = { start: next, count: counts[seg] };
      next += counts[seg];
    }
    if (info.cover.count !== 1 || info.nav.count !== 1) warnings.push(`cover=${info.cover.count} nav=${info.nav.count} pages (expected 1 each)`);

    writeFileSync(OUT_HTML, buildHtml(info));
    await load(page);
    let pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, outline: true, tagged: true });
    writeFileSync(OUT_PDF, pdf);
    let measured = pageCount(pdf);
    // verify / correct the table of contents against the real PDF
    for (let round = 0; round < 3; round += 1) {
      const found = detectStarts(OUT_PDF, measured);
      if (!found) { warnings.push('pdftotext not available: contents-table page numbers are measured, not verified'); break; }
      const ids = PARTS.map((p) => p.id);
      const missing = ids.filter((id) => !(id in found));
      if (missing.length) { warnings.push(`could not locate start page of: ${missing.join(', ')}`); break; }
      const same = ids.every((id) => found[id] === info[id].start);
      if (same) break;
      let nextStart = 3;
      ids.forEach((id, k) => {
        const end = k + 1 < ids.length ? found[ids[k + 1]] : measured + 1;
        info[id] = { start: found[id], count: end - found[id] };
        nextStart = end;
      });
      writeFileSync(OUT_HTML, buildHtml(info));
      await load(page);
      pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, outline: true, tagged: true });
      writeFileSync(OUT_PDF, pdf);
      measured = pageCount(pdf);
      void nextStart;
    }
    console.log('segments:', JSON.stringify(info));
    console.log(`total pages: ${measured}`);
  } finally {
    await browser.close();
  }
  for (const w of warnings) console.warn('WARNING:', w);
  console.log('written:', OUT_PDF);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
