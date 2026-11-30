// PDF eval: every held-out bill (the same 27 as the photo eval) is printed to a real PDF by Chrome, in two layouts
// (plain lines, and a statement table with amounts in their own right-hand column). Pen Name opens each PDF with
// pdf.js, rebuilds its lines and covers it with the rules only (no on-device model, the floor). The same bills as
// plain text go through the same rules, so the table shows whether reading a PDF loses anything.
// Usage: npx tsx eval/pdf/run.ts   (needs Google Chrome; writes eval/pdf-rules.json)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeHeldoutBills } from '../../src/eval/heldout';
import { makeHeldout2Bills } from '../../src/eval/heldout2';
import { scorePhoto, summarizePhotos } from '../../src/eval/photoScore';
import { linesFromPdfItems, hasUsableText } from '../../src/engine/pdfText';
import { runScan, type ScanDeps } from '../../src/engine/pipeline';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const deps = { nanoAvailable: async () => false, nanoFindPii: async () => [] } as unknown as ScanDeps;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const MONEY = /^(.*?)\s+(\$[\d,]+\.\d{2})\s*$/;

function html(text: string, layout: 'lines' | 'table') {
  const rows = text.split('\n').map((l) => {
    if (!l.trim()) return '<div class="gap"></div>';
    const m = layout === 'table' ? l.match(MONEY) : null;
    return m ? `<div class="row"><span>${esc(m[1])}</span><span>${m[2]}</span></div>` : `<div class="ln">${esc(l)}</div>`;
  });
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font:13px Arial,sans-serif;color:#1d2330;margin:48px} .ln{white-space:pre} .gap{height:10px}
    .row{display:flex;justify-content:space-between;border-bottom:1px solid #d5d9e0;padding:3px 0}
  </style></head><body>${rows.join('')}</body></html>`;
}

const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const out = mkdtempSync(join(tmpdir(), 'penname-pdfeval-'));
const bills = [...makeHeldoutBills(), ...makeHeldout2Bills()];
const pdfScores = [];
const textScores = [];
for (const [i, bill] of bills.entries()) {
  const layout = i % 2 ? 'table' : 'lines';
  const src = join(out, `${bill.id}.html`);
  const pdf = join(out, `${bill.id}.pdf`);
  writeFileSync(src, html(bill.text, layout));
  execFileSync(CHROME, ['--headless=new', '--no-pdf-header-footer', `--print-to-pdf=${pdf}`, `file://${src}`], { stdio: 'ignore' });

  const t0 = performance.now();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdf)) }).promise;
  const pages: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const tc = await (await doc.getPage(n)).getTextContent();
    pages.push(linesFromPdfItems(tc.items.flatMap((it) => ('str' in it ? [{ str: it.str, x: it.transform[4], y: it.transform[5], width: it.width }] : []))));
  }
  const transcript = pages.join('\n\n');
  const p = await runScan.prepare(transcript, deps);
  const ms = Math.round(performance.now() - t0);
  pdfScores.push({ ...scorePhoto(bill, layout, transcript, p.safeText, ms, hasUsableText(transcript) ? undefined : 'no text layer'), planted: bill.planted.duplicate, duplicateFound: p.deviceFindings.some((f) => /twice|duplicate/i.test(f.issue)) });

  const q = await runScan.prepare(bill.text, deps);
  textScores.push(scorePhoto(bill, 'text', bill.text, q.safeText, 0));
}
const pdfSummary = { ...summarizePhotos('pdf.js text layer + rules only (no on-device model)', pdfScores), plantedDuplicatesFound: `${pdfScores.filter((s) => s.planted && s.duplicateFound).length}/${pdfScores.filter((s) => s.planted).length}`, falseDuplicates: pdfScores.filter((s) => !s.planted && s.duplicateFound).length };
const textSummary = summarizePhotos('same bills as plain text + rules only', textScores);
writeFileSync('eval/pdf-rules.json', JSON.stringify({ summary: pdfSummary, sameBillsAsText: textSummary, scores: pdfScores }, null, 2) + '\n');
const pick = (s: ReturnType<typeof summarizePhotos>) => ({ covered: `${s.covered}/${s.piiValues}`, fully: s.photosFullyProtected, detailsRead: s.detailsReadPct, chargesRead: s.chargesReadPct, damaged: s.chargesDamagedByCovering, errors: s.errors, byStyle: s.byStyle });
console.log('PDF ', JSON.stringify({ ...pick(pdfSummary), dup: pdfSummary.plantedDuplicatesFound, falseDup: pdfSummary.falseDuplicates, medianMs: pdfSummary.medianReadMs }));
console.log('TEXT', JSON.stringify(pick(textSummary)));
