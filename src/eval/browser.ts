// Rules + Gemini Nano run over the eval set, in Chrome. Local only: never calls the cloud.
import { nanoAvailable, nanoFindPii } from '../engine/firebase';
import { runScan } from '../engine/pipeline';
import { makeBills } from './bills';
import { makeHeldoutBills } from './heldout';
import { makeHeldout2Bills } from './heldout2';
import { scoreBill, summarize, type BillScore } from './score';
import heldRules from '../../eval/heldout-rules.json';
import heldNano from '../../eval/heldout-rules-nano.json';
import heldApple from '../../eval/heldout-rules-apple.json';
import devRules from '../../eval/results-rules.json';
import devNano from '../../eval/results-rules-nano.json';
import devApple from '../../eval/results-rules-apple.json';
import h2Rules from '../../eval/heldout2-rules.json';
import h2Apple from '../../eval/heldout2-rules-apple.json';
import h2RulesFixed from '../../eval/heldout2-rules.after-fixes.json';
import h2NanoFixed from '../../eval/heldout2-rules-nano.after-fixes.json';
import h2AppleFixed from '../../eval/heldout2-rules-apple.after-fixes.json';

// The committed results, exactly as the eval scripts wrote them.
interface Summary {
  engine: string; bills: number; piiValues: number; piiRecallPct: number; billsFullyProtected: number;
  chargeLinesIntactPct: number; medianLocalMs: number; generatedAt: string;
  deviceChecks: { duplicateRecall: string; totalMismatchRecall: string; falsePositives: number };
}
const NAMES: Record<string, string> = {
  rules: 'Rules only (any browser)',
  'rules+nano': 'Rules + Gemini Nano (Chrome)',
  'rules+apple-foundation-models (iPhone simulator)': "Rules + Apple's on-device model (iPhone)",
};
const ms = (v: number) => (v < 50 ? 'under 0.1 s' : `${(v / 1000).toFixed(1)} s`);
function table(el: HTMLElement, rows: Summary[]) {
  const head = ['Engine', 'Personal details covered', 'Bills fully protected', 'Charge lines intact', 'Median time on device', 'Duplicates found', 'Wrong totals found', 'False alarms'];
  const body = rows.map((s) => {
    const covered = Math.round((s.piiRecallPct / 100) * s.piiValues);
    return [
      NAMES[s.engine] ?? s.engine,
      `<span class="strong">${covered} of ${s.piiValues}</span> (${s.piiRecallPct}%)`,
      `${s.billsFullyProtected} of ${s.bills}`,
      `${s.chargeLinesIntactPct}%`,
      ms(s.medianLocalMs),
      s.deviceChecks.duplicateRecall.replace('/', ' of '),
      s.deviceChecks.totalMismatchRecall.replace('/', ' of '),
      String(s.deviceChecks.falsePositives),
    ];
  });
  el.innerHTML = `<table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${body
    .map((r) => `<tr>${r.map((c, i) => (i === 0 ? `<th scope="row">${c}</th>` : `<td class="num">${c}</td>`)).join('')}</tr>`)
    .join('')}</tbody></table>`;
}
table(document.getElementById('heldout-table')!, [heldRules.summary, heldNano.summary, heldApple.summary]);
table(document.getElementById('dev-table')!, [devRules.summary, devNano.summary, devApple.summary]);
table(document.getElementById('heldout2-first')!, [h2Rules.summary, h2Apple.summary]);
table(document.getElementById('heldout2-fixed')!, [h2RulesFixed.summary, h2NanoFixed.summary, h2AppleFixed.summary]);
document.getElementById('dev-note')!.textContent =
  'The rules were written while looking at the development bills, which is why the held-out sets are the fair test.';

const out = document.getElementById('out')!;
const dl = document.getElementById('dl') as HTMLAnchorElement;
const deps = { nanoAvailable, nanoFindPii, cloudAudit: async () => { throw new Error('eval never calls the cloud'); } };

type EvalSet = 'dev' | 'heldout' | 'heldout2';
// ?model=gemma4 saves a run on Chrome's Gemma 4 (Gemini Nano 4) model to its own files, next to the Nano v3 ones.
const q = new URLSearchParams(location.search);
const MODEL = q.get('model') === 'gemma4' ? (q.get('after') ? '-gemma4.after-fixes' : '-gemma4') : '';
const FILES: Record<EvalSet, string> = { dev: `results-rules-nano${MODEL}.json`, heldout: `heldout-rules-nano${MODEL}.json`, heldout2: `heldout2-rules-nano.after-fixes${MODEL}.json` };

async function run(set: EvalSet, keepLog = false): Promise<boolean> {
  if (!keepLog) out.textContent = '';
  out.textContent += `Running ${set}…\n`;
  out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (!(await nanoAvailable())) {
    out.textContent = 'Gemini Nano is not turned on in this browser, so the live run is unavailable here. The tables above are the committed results.';
    return false;
  }
  const bills = set === 'heldout2' ? makeHeldout2Bills() : set === 'heldout' ? makeHeldoutBills() : makeBills();
  const scores: BillScore[] = [];
  for (const b of bills) {
    const s = scoreBill(b, await runScan.prepare(b.text, deps));
    scores.push(s);
    out.textContent += `${s.id} [${s.layout}] ${s.piiCovered}/${s.piiTotal} covered, ${s.localMs} ms${s.missed.length ? ' MISSED ' + JSON.stringify(s.missed) : ''}${s.localError ? ' ERROR ' + s.localError : ''}\n`;
  }
  const summary = summarize(MODEL ? 'rules+nano4-gemma4' : 'rules+nano', bills, scores);
  out.textContent += `\n${set}: ${summary.piiRecallPct}% covered, ${summary.billsFullyProtected}/${summary.bills} bills\n\n`;
  console.log('[eval]', set, summary);
  const body = JSON.stringify({ summary, scores }, null, 2) + '\n';
  // On the dev server the result is written straight into eval/; elsewhere it is offered as a download.
  if (location.hostname === 'localhost') {
    const saved = await fetch(`/__save-eval?file=${FILES[set]}`, { method: 'POST', body }).then((r) => r.ok).catch(() => false);
    if (saved) { out.textContent += `Saved eval/${FILES[set]}\n`; return true; }
  }
  dl.href = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
  dl.download = FILES[set];
  dl.textContent = `Download ${dl.download}`;
  dl.style.display = 'inline';
  return true;
}

document.getElementById('run')!.addEventListener('click', () => run('dev'));
document.getElementById('heldout')!.addEventListener('click', () => run('heldout'));
document.getElementById('heldout2')?.addEventListener('click', () => run('heldout2'));
document.getElementById('all')?.addEventListener('click', async () => {
  out.textContent = '';
  for (const set of ['heldout', 'heldout2', 'dev'] as EvalSet[]) if (!(await run(set, true))) return;
  out.textContent += 'ALL DONE';
});
if (location.hostname === 'localhost') (document.getElementById('all') as HTMLElement).style.display = 'inline-block';
