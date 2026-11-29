// Dev-only: the full photo path in Chrome. Gemini Nano reads each photo on the device, then the same engine covers
// the details. Never calls the cloud.
import { nanoAvailable, nanoFindPii, nanoReadImage } from '../engine/firebase';
import { runScan } from '../engine/pipeline';
import { makeHeldoutBills } from './heldout';
import { makeHeldout2Bills } from './heldout2';
import { scorePhoto, summarizePhotos, type PhotoScore } from './photoScore';
import manifest from '../../eval/photos/manifest.json';

// ?final=1 (with model=gemma4) saves the run on today's engine; ?after=1 saves to the after-fixes file, so the committed first run is never overwritten.
const params = new URLSearchParams(location.search);
const FILE = params.get('model') === 'gemma4' ? (params.get('final') ? 'photo-nano-gemma4.final.json' : params.get('after') ? 'photo-nano-gemma4.after-fixes.json' : 'photo-nano-gemma4.json') : params.get('after') ? 'photo-nano.after-fixes.json' : 'photo-nano.json';
const log = (s: string) => { (document.getElementById('log') as HTMLElement).textContent += s + '\n'; };
const deps = { nanoAvailable, nanoFindPii, cloudAudit: async () => { throw new Error('the photo eval never calls the cloud'); } };
const bills = new Map([...makeHeldoutBills(), ...makeHeldout2Bills()].map((b) => [b.id, b]));

async function toBase64(url: string): Promise<string> {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

document.getElementById('run')?.addEventListener('click', async () => {
  if (!(await nanoAvailable())) return log('Gemini Nano is not turned on in this browser.');
  log('Running…');
  const scores: PhotoScore[] = [];
  const rows: { id: string; transcript: string; safeText: string }[] = [];
  for (const m of manifest) {
    const bill = bills.get(m.id)!;
    const t0 = performance.now();
    let transcript = '';
    let safeText = '';
    let error: string | undefined;
    try {
      transcript = await nanoReadImage(await toBase64(`/eval/photos/${m.file}`), 'image/jpeg');
      safeText = (await runScan.prepare(transcript, deps)).safeText;
    } catch (e) {
      error = String((e as Error).message ?? e);
    }
    const s = scorePhoto(bill, m.style, transcript, safeText, Math.round(performance.now() - t0), error);
    scores.push(s);
    rows.push({ id: m.id, transcript, safeText });
    log(`${m.id} [${m.style}] ${s.piiTotal - s.leaked.length}/${s.piiTotal} covered, read ${s.readCount}/${s.piiTotal}, ${s.readMs} ms${s.leaked.length ? ' LEAKED ' + JSON.stringify(s.leaked) : ''}${error ? ' ERROR ' + error : ''}`);
  }
  const summary = summarizePhotos(FILE.includes('gemma4') ? 'gemma4-photo+rules+gemma4' : 'nano-photo+rules+nano', scores);
  log('\n' + JSON.stringify(summary, null, 2));
  const saved = await fetch(`/__save-eval?file=${FILE}`, { method: 'POST', body: JSON.stringify({ summary, scores, rows }) }).then((r) => r.ok).catch(() => false);
  log(saved ? `DONE: saved to eval/${FILE}` : 'DONE (not saved)');
});
