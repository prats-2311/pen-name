// Bills from patient portals and insurers usually arrive as PDFs. Most carry a text layer; pdf.js hands it back as
// positioned pieces, which we rebuild into the same lines a printed bill has, so the covering rules read it like
// any other bill. A scanned PDF has no text layer and goes the photo way instead.

export interface PdfTextItem {
  str: string;
  x: number;
  /** PDF y grows upwards: a larger y is higher on the page. */
  y: number;
  width: number;
}

const SAME_LINE = 2; // points
const COLUMN_GAP = 12; // points: a wider gap than a space means a new column

export function linesFromPdfItems(items: PdfTextItem[]): string {
  const rows: { y: number; items: PdfTextItem[] }[] = [];
  for (const it of items) {
    if (!it.str.trim()) continue;
    const row = rows.find((r) => Math.abs(r.y - it.y) <= SAME_LINE);
    if (row) row.items.push(it);
    else rows.push({ y: it.y, items: [it] });
  }
  return rows
    .sort((a, b) => b.y - a.y)
    .map((r) => {
      const sorted = r.items.sort((a, b) => a.x - b.x);
      let line = '';
      let end = -Infinity;
      for (const it of sorted) {
        if (line) line += it.x - end > COLUMN_GAP ? '  ' : ' ';
        line += it.str.trim();
        end = it.x + it.width;
      }
      return line;
    })
    .join('\n');
}

/** True when a PDF's text layer has enough to check: words and at least one amount or number. */
export function hasUsableText(text: string): boolean {
  return text.replace(/\s/g, '').length >= 20 && /\d/.test(text);
}
