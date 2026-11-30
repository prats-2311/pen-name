// Makes the PDF test files from the "Emergency room visit" sample: a portal-style statement with a text layer
// (er-bill.pdf) and a scanned one that is only an image (er-bill-scan.pdf, from the demo photo).
// Usage: npx tsx eval/pdf/render.ts   (needs Google Chrome)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { SAMPLE_BILLS } from '../../src/samples/bills';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const bill = SAMPLE_BILLS.find((b) => b.id === 'er-visit')!;
const [title, ...rest] = bill.lines;
const head = rest.slice(0, rest.indexOf(''));
const charges = rest.filter((l) => /^(CPT|RX)\b/.test(l)).map((l) => l.match(/^(\S+ \S+)\s+(.*?)\s+(\$[\d,]+\.\d\d)$/)!);
const total = rest.find((l) => l.startsWith('TOTAL'))!.match(/^(.*?)\s+(\$[\d,]+\.\d\d)$/)!;

// A statement laid out the way portals print them: a header block, then a table with code, description and amount columns.
const statement = `<!doctype html><html><head><meta charset="utf-8"><style>
  body{font:13px Arial,sans-serif;color:#1d2330;margin:48px} h1{font-size:18px;color:#1f3b73;border-bottom:2px solid #1f3b73;padding-bottom:6px}
  .meta div{margin:3px 0} table{width:100%;border-collapse:collapse;margin-top:22px} th,td{text-align:left;padding:6px 4px;border-bottom:1px solid #d5d9e0}
  td.amt,th.amt{text-align:right} tr.total td{font-weight:700;border-top:2px solid #1d2330}
</style></head><body><h1>${esc(title)}</h1><div class="meta">${head.map((l) => `<div>${esc(l)}</div>`).join('')}</div>
<table><tr><th>Code</th><th>Description</th><th class="amt">Amount</th></tr>
${charges.map(([, code, desc, amt]) => `<tr><td>${esc(code)}</td><td>${esc(desc)}</td><td class="amt">${amt}</td></tr>`).join('')}
<tr class="total"><td colspan="2">${esc(total[1])}</td><td class="amt">${total[2]}</td></tr></table></body></html>`;

const photo = resolve('docs/video/er-bill-photo.jpg');
const scan = `<!doctype html><html><body style="margin:0"><img src="file://${photo}" style="width:100%"></body></html>`;

const out = mkdtempSync(join(tmpdir(), 'penname-pdf-'));
for (const [name, html] of [['er-bill', statement], ['er-bill-scan', scan]] as const) {
  const f = join(out, `${name}.html`);
  writeFileSync(f, html);
  execFileSync(CHROME, ['--headless=new', '--no-pdf-header-footer', `--print-to-pdf=${resolve('eval/pdf', name + '.pdf')}`, `file://${f}`], { stdio: 'ignore' });
}
console.log('wrote eval/pdf/er-bill.pdf and eval/pdf/er-bill-scan.pdf');
