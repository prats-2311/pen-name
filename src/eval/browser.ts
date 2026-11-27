// Rules + Gemini Nano run over the eval set, in Chrome. Local only: never calls the cloud.
import { nanoAvailable, nanoFindPii } from '../engine/firebase';
import { runScan } from '../engine/pipeline';
import { makeBills } from './bills';
import { scoreBill, summarize, type BillScore } from './score';

const out = document.getElementById('out')!;
const dl = document.getElementById('dl') as HTMLAnchorElement;
const deps = { nanoAvailable, nanoFindPii, cloudAudit: async () => { throw new Error('eval never calls the cloud'); } };

document.getElementById('run')!.addEventListener('click', async () => {
  out.textContent = '';
  if (!(await nanoAvailable())) {
    out.textContent = 'Gemini Nano is not available in this browser.';
    return;
  }
  const bills = makeBills();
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
  dl.download = 'results-rules-nano.json';
  dl.style.display = 'inline';
});
