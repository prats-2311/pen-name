// Renders the "Emergency room visit" sample bill as a phone photo of paper, for the demo video's iPhone shot.
// The text is exactly the sample's, so the photo and the web demo tell the same story (Maria, $4,812, 99285 twice).
// Usage: npx tsx docs/video/render-demo-photo.ts   (needs Google Chrome; writes docs/video/er-bill-photo.jpg)
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SAMPLE_BILLS } from '../../src/samples/bills';

const bill = SAMPLE_BILLS.find((b) => b.id === 'er-visit')!;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const [title, ...rest] = bill.lines;
const body = rest.map((l) => (l.trim() === '' ? '<div class="gap"></div>' : `<div class="ln">${esc(l)}</div>`)).join('');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0} body{width:1200px;height:1040px;display:flex;justify-content:center;align-items:center;background:linear-gradient(135deg,#6b5442,#3a2c22)}
  .paper{position:relative;width:1110px;background:#fffdf7;font:25px/1.6 'Courier New',monospace;color:#22252b;padding:56px 54px;
    transform:perspective(1600px) rotateX(6deg) rotateZ(-1.2deg);filter:blur(0.4px) brightness(0.95) sepia(0.12);box-shadow:0 30px 60px #0007}
  .paper::after{content:'';position:absolute;inset:0;background:linear-gradient(115deg,transparent 50%,#0002 70%,#0003 100%)}
  .hd{font:700 30px Arial;margin-bottom:16px;letter-spacing:.5px} .gap{height:16px} .ln{white-space:pre}
</style></head><body><div class="paper"><div class="hd">${esc(title)}</div>${body}</div></body></html>`;

const out = mkdtempSync(join(tmpdir(), 'penname-demo-'));
writeFileSync(join(out, 'er.html'), html);
const png = join(out, 'er.png');
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--hide-scrollbars', '--window-size=1200,1040', `--screenshot=${png}`, `file://${join(out, 'er.html')}`]);
await new Promise((r) => chrome.on('exit', r));
execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '70', png, '--out', 'docs/video/er-bill-photo.jpg'], { stdio: 'ignore' });
console.log('wrote docs/video/er-bill-photo.jpg');
