import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { linesFromPdfItems, hasUsableText, type PdfTextItem } from './pdfText';
import { runScan, type ScanDeps } from './pipeline';

// The rules alone, no on-device model: the hardest case for a PDF.
const deps = { nanoAvailable: async () => false, nanoFindPii: async () => [] } as unknown as ScanDeps;

async function itemsOf(file: string): Promise<PdfTextItem[][]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)) }).promise;
  const pages: PdfTextItem[][] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const tc = await (await doc.getPage(n)).getTextContent();
    pages.push(tc.items.filter((i) => 'str' in i).map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], width: i.width })));
  }
  return pages;
}

describe('bills that arrive as PDFs', () => {
  it('rebuilds a portal statement into lines: each charge keeps its code, description and amount together', async () => {
    const text = (await itemsOf('eval/pdf/er-bill.pdf')).map(linesFromPdfItems).join('\n');
    expect(text).toMatch(/^Patient: Maria Alvarez DOB: 06\/14\/1982$/m);
    expect(text).toMatch(/^CPT 99285 +Emergency Dept Visit, Level 5 +\$2,450\.00$/m);
    expect(text).toMatch(/^CPT 99285 +Emergency Dept Physician Review, L5 +\$1,850\.00$/m);
    expect(text).toMatch(/^TOTAL BALANCE DUE +\$4,812\.00$/m);
    expect(hasUsableText(text)).toBe(true);
  });

  it('the covering step covers every detail from the PDF, keeps every charge and still finds the duplicate', async () => {
    const text = (await itemsOf('eval/pdf/er-bill.pdf')).map(linesFromPdfItems).join('\n');
    const p = await runScan.prepare(text, deps);
    for (const v of ['Maria', 'Alvarez', '06/14/1982', '914-00-2817', 'AET-441092', '742 Oak', '78701', '555-0194', 'maria.alvarez', 'MRH-882019']) {
      expect(p.safeText).not.toContain(v);
    }
    for (const v of ['CPT 99285', '$2,450.00', '$1,850.00', 'CPT 80053', '$420.00', '$4,812.00']) expect(p.safeText).toContain(v);
    expect(p.deviceFindings.some((f) => /twice|duplicate/i.test(f.issue))).toBe(true);
  });

  it('a scanned PDF has no text, so it goes the photo way', async () => {
    const text = (await itemsOf('eval/pdf/er-bill-scan.pdf')).map(linesFromPdfItems).join('\n');
    expect(hasUsableText(text)).toBe(false);
  });

  it('puts pieces on the same line in reading order, and separates columns', () => {
    const items: PdfTextItem[] = [
      { str: '$92.00', x: 500, y: 100, width: 30 },
      { str: 'RX 00045', x: 60, y: 100.6, width: 40 },
      { str: 'Acetaminophen', x: 160, y: 100, width: 70 },
      { str: 'Header', x: 60, y: 140, width: 40 },
      { str: '', x: 60, y: 100, width: 0 },
    ];
    expect(linesFromPdfItems(items)).toBe('Header\nRX 00045  Acetaminophen  $92.00');
  });
});
