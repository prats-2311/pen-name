// Rules + Gemini Nano run over the eval set, in Chrome. Local only: never calls the cloud.
import { nanoAvailable, nanoFindPii } from '../engine/firebase';
import { runScan } from '../engine/pipeline';
import { makeBills } from './bills';
import { makeHeldoutBills } from './heldout';
import { scoreBill, summarize, type BillScore } from './score';

const out = document.getElementById('out')!;
const dl = document.getElementById('dl') as HTMLAnchorElement;
const deps = { nanoAvailable, nanoFindPii, cloudAudit: async () => { throw new Error('eval never calls the cloud'); } };

async function run(heldout: boolean) {
  out.textContent = '';
  if (!(await nanoAvailable())) {
    out.textContent = 'Gemini Nano is not available in this browser.';
    return;
  }
  const bills = heldout ? makeHeldoutBills() : makeBills();
  const scores: BillScore[] = [];
  for (const b of bills) {
    const s = scoreBill(b, await runScan.prepare(b.text, deps));
    scores.push(s);
    out.textContent += `${s.id} [${s.layout}] ${s.piiCovered}/${s.piiTotal} covered, ${s.localMs} ms${s.missed.length ? ' MISSED ' + JSON.stringify(s.missed) : ''}${s.localError ? ' ERROR ' + s.localError : ''}\n`;
  }
  const summary = summarize('rules+nano', bills, scores);
  out.textContent += '\n' + JSON.stringify(summary, null, 2);
  console.log('[eval]', summary);
  dl.href = URL.createObjectURL(new Blob([JSON.stringify({ summary, scores }, null, 2) + '\n'], { type: 'application/json' }));
  dl.download = heldout ? 'heldout-rules-nano.json' : 'results-rules-nano.json';
  dl.textContent = `Download ${dl.download}`;
  dl.style.display = 'inline';
}

document.getElementById('run')!.addEventListener('click', () => run(false));
document.getElementById('heldout')!.addEventListener('click', () => run(true));
