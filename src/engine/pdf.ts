// Opens a PDF bill in the browser with pdf.js. Nothing leaves the device: the file is read locally.
// A PDF with a text layer (portal downloads, emailed statements) gives its text straight to the covering step;
// a scanned PDF has no text, so its first page becomes an image for the photo path (Gemini Nano reads it).
import { linesFromPdfItems, hasUsableText } from './pdfText';

const MAX_PAGES = 5;

export async function readPdf(file: File): Promise<{ text?: string; image?: File }> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: string[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n++) {
    const tc = await (await doc.getPage(n)).getTextContent();
    pages.push(linesFromPdfItems(tc.items.flatMap((i) => ('str' in i ? [{ str: i.str, x: i.transform[4], y: i.transform[5], width: i.width }] : []))));
  }
  const text = pages.join('\n\n');
  if (hasUsableText(text)) return { text };

  const page = await doc.getPage(1);
  const viewport = page.getViewport({ scale: 2 });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvas, viewport }).promise;
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('could not draw the PDF page');
  return { image: new File([blob], 'page-1.png', { type: 'image/png' }) };
}
