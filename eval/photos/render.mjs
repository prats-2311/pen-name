// Renders every held-out bill as a "photo" for the photo-path eval: each bill gets one of four looks (printed
// statement, pharmacy receipt, faxed scan, phone photo of paper), then is saved as a low-quality JPEG like a phone
// upload. The text on each image is exactly the bill's known text, so the eval can score it.
// Usage: node eval/photos/render.mjs   (needs Google Chrome; writes eval/photos/<id>.jpg and manifest.json)
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const bills = JSON.parse(readFileSync(join(here, 'bills.json'), 'utf8'));
const STYLES = ['statement', 'receipt', 'fax', 'phone'];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function page(bill, style, i) {
  const lines = bill.text.split('\n');
  const [title, ...rest] = lines;
  const body = rest.map((l) => (l.trim() === '' ? '<div class="gap"></div>' : `<div class="ln${/\$[\d,]+\.\d{2}\s*$/.test(l) ? ' money' : ''}">${esc(l)}</div>`)).join('');
  const tilt = ((i * 37) % 7) - 3; // -3..3 degrees, varied per bill
  const css = {
    statement: `body{background:#e9e7e1} .paper{width:860px;background:#fff;font:17px/1.55 Arial,Helvetica,sans-serif;color:#1d2330;padding:46px 54px;box-shadow:0 2px 8px #0002}
      .hd{font:700 22px Arial;color:#1f3b73;border-bottom:3px solid #1f3b73;padding-bottom:10px;margin-bottom:14px} .money{border-top:1px solid #d5d9e0;padding:3px 0}`,
    receipt: `body{background:#cfcac0} .paper{width:520px;background:#fbfaf6;font:15px/1.45 'Courier New',monospace;color:#222;padding:30px 26px;box-shadow:0 2px 10px #0003}
      .hd{font:700 16px 'Courier New';text-align:center;border-bottom:1px dashed #555;padding-bottom:8px;margin-bottom:10px}`,
    fax: `body{background:#ddd} .paper{width:880px;background:#f2f2f2;font:17px/1.5 'Times New Roman',serif;color:#2a2a2a;padding:44px 50px;transform:rotate(${tilt * 0.6}deg);filter:grayscale(1) contrast(1.35) blur(0.6px)}
      .hd{font:700 21px 'Times New Roman';margin-bottom:12px} .paper::after{content:'';position:absolute;inset:0;background-image:radial-gradient(#0003 1px,transparent 1.2px);background-size:7px 9px;mix-blend-mode:multiply}`,
    phone: `body{background:linear-gradient(135deg,#5b4636,#3a2c22)} .paper{width:840px;background:#fffdf7;font:17px/1.55 Verdana,Geneva,sans-serif;color:#22252b;padding:44px 50px;
      transform:perspective(1400px) rotateX(${8 + (i % 3) * 3}deg) rotateY(${tilt * 2}deg) rotateZ(${tilt * 0.7}deg);filter:blur(0.7px) brightness(0.93) sepia(0.18);box-shadow:0 30px 60px #0007}
      .hd{font:700 21px Verdana;margin-bottom:12px} .paper::after{content:'';position:absolute;inset:0;background:linear-gradient(115deg,transparent 45%,#0003 60%,#0005 100%)}`,
  }[style];
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0} body{width:1100px;min-height:1300px;display:flex;justify-content:center;align-items:flex-start;padding:70px 0}
    .paper{position:relative} .gap{height:12px} .ln{white-space:pre-wrap;word-break:break-word} ${css}
  </style></head><body><div class="paper"><div class="hd">${esc(title)}</div>${body}</div></body></html>`;
}

const out = mkdtempSync(join(tmpdir(), 'penname-photos-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=9334', `--user-data-dir=${join(out, 'prof')}`, 'about:blank']);
await new Promise((r) => setTimeout(r, 1500));
const target = (await (await fetch('http://127.0.0.1:9334/json')).json()).find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
await send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 1300, deviceScaleFactor: 1, mobile: false });

const manifest = [];
for (const [i, bill] of bills.entries()) {
  const style = STYLES[i % STYLES.length];
  const html = join(out, `${bill.id}.html`);
  writeFileSync(html, page(bill, style, i));
  await send('Page.navigate', { url: `file://${html}` });
  await new Promise((r) => setTimeout(r, 400));
  // Crop to the paper plus a margin, so the page fills most of the frame like a real phone photo.
  const rect = JSON.parse((await send('Runtime.evaluate', { expression: 'JSON.stringify(document.querySelector(".paper").getBoundingClientRect())', returnByValue: true })).result.value);
  const m = style === 'phone' ? 70 : 36;
  const clip = { x: Math.max(0, rect.x - m), y: Math.max(0, rect.y - m), width: Math.min(1100, rect.width + 2 * m), height: rect.height + 2 * m, scale: 1 };
  const shot = await send('Page.captureScreenshot', { format: 'png', clip });
  const png = join(out, `${bill.id}.png`);
  writeFileSync(png, Buffer.from(shot.data, 'base64'));
  const jpg = join(here, `${bill.id}.jpg`);
  // Phone-upload quality: JPEG at 55%.
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '55', png, '--out', jpg], { stdio: 'ignore' });
  manifest.push({ id: bill.id, style, file: `${bill.id}.jpg` });
}
writeFileSync(join(here, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
ws.close();
chrome.kill();
console.log(`rendered ${manifest.length} photos`);
