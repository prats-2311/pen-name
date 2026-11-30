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
import heldRulesFixed from '../../eval/heldout-rules.after-fixes.json';
import heldAppleFixed from '../../eval/heldout-rules-apple.after-fixes.json';
import heldNano4 from '../../eval/heldout-rules-nano-gemma4.json';
import heldNano4Fixed from '../../eval/heldout-rules-nano-gemma4.after-fixes.json';
import h2Nano4Fixed from '../../eval/heldout2-rules-nano.after-fixes-gemma4.after-fixes.json';
import devNano4Fixed from '../../eval/results-rules-nano-gemma4.after-fixes.json';
import photoNano3 from '../../eval/photo-nano.json';
import photoNano3Fixed from '../../eval/photo-nano.after-fixes.json';
import photoNano4 from '../../eval/photo-nano-gemma4.json';
import photoNano4Fixed from '../../eval/photo-nano-gemma4.after-fixes.json';
import photoNano4Final from '../../eval/photo-nano-gemma4.final.json';
import pdfRules from '../../eval/pdf-rules.json';
import photoApple from '../../eval/photo-apple.json';
import photoAppleFixed from '../../eval/photo-apple.after-fixes.json';
import ab1 from '../../eval/context-ab.json';
import ab2 from '../../eval/context-ab2.json';

// The committed results, exactly as the eval scripts wrote them.
interface Summary {
  engine: string; bills: number; piiValues: number; piiRecallPct: number; billsFullyProtected: number;
  chargeLinesIntactPct: number; medianLocalMs: number; generatedAt: string;
  deviceChecks: { duplicateRecall: string; totalMismatchRecall: string; falsePositives: number };
}
const NAMES: Record<string, string> = {
  rules: 'Rules only (any browser)',
  'rules+nano': 'Rules + Gemini Nano v3 (Chrome)',
  'rules+nano4-gemma4': 'Rules + Gemini Nano 4 / Gemma 4 (Chrome)',
  'rules+apple-foundation-models (iPhone simulator)': "Rules + Apple's on-device model (iPhone)",
};
const ms = (v: number) => (v < 50 ? 'under 0.1 s' : `${(v / 1000).toFixed(1)} s`);
function table(el: HTMLElement, input: (Summary | [Summary, string])[]) {
  const rows = input.map((x) => (Array.isArray(x) ? { ...x[0], label: x[1] } : { ...x, label: '' }));
  const head = ['Engine', 'Personal details covered', 'Bills fully protected', 'Charge lines intact', 'Median time on device', 'Duplicates found', 'Wrong totals found', 'False alarms'];
  const body = rows.map((s) => {
    const covered = Math.round((s.piiRecallPct / 100) * s.piiValues);
    return [
      (NAMES[s.engine] ?? s.engine) + (s.label ? `<br><span class="note">${s.label}</span>` : ''),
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
const S = (x: { summary: unknown }) => x.summary as Summary;
table(document.getElementById('heldout-table')!, [
  [S(heldRules), 'first run'], [S(heldRulesFixed), 'today’s engine'],
  [S(heldNano), 'first run'], [S(heldNano4), 'first run'], [S(heldNano4Fixed), 'today’s engine'],
  [S(heldApple), 'first run'], [S(heldAppleFixed), 'today’s engine'],
]);
table(document.getElementById('dev-table')!, [S(devRules), S(devNano), [S(devNano4Fixed), 'today’s engine'], S(devApple)]);
table(document.getElementById('heldout2-first')!, [S(h2Rules), S(h2Apple)]);
table(document.getElementById('heldout2-fixed')!, [[S(h2RulesFixed), 'today’s engine'], S(h2NanoFixed), [S(h2Nano4Fixed), 'today’s engine'], [S(h2AppleFixed), 'today’s engine']]);

// Photo path: the same held-out bills rendered as photos, read on the device.
interface PhotoSummary { photos: number; piiValues: number; covered: number; photosFullyProtected: number; detailsReadPct: number; chargesReadPct: number; chargesDamagedByCovering: number; medianReadMs: number }
const photoRows: [string, string, PhotoSummary][] = [
  ['Chrome · Gemini Nano v3', 'first run', S(photoNano3) as unknown as PhotoSummary],
  ['Chrome · Gemini Nano v3', 'after fixes', S(photoNano3Fixed) as unknown as PhotoSummary],
  ['Chrome · Gemini Nano 4 / Gemma 4', 'first run', S(photoNano4) as unknown as PhotoSummary],
  ['Chrome · Gemini Nano 4 / Gemma 4', 'after fixes (before the dotted-leader fix)', S(photoNano4Fixed) as unknown as PhotoSummary],
  ['Chrome · Gemini Nano 4 / Gemma 4', 'today’s engine', S(photoNano4Final) as unknown as PhotoSummary],
  ['iPhone · Apple Vision + Apple model', 'first run', S(photoApple) as unknown as PhotoSummary],
  ['iPhone · Apple Vision + Apple model', 'today’s engine', S(photoAppleFixed) as unknown as PhotoSummary],
];
document.getElementById('photo-table')!.innerHTML = `<table><thead><tr>${['Reader + engine', 'Personal details covered', 'Photos fully protected', 'Details read exactly', 'Charge lines read exactly', 'Charge lines damaged by covering', 'Median time per photo']
  .map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${photoRows
  .map(([name, run, p]) => `<tr><th scope="row">${name}<br><span class="note">${run}</span></th><td class="num"><span class="strong">${p.covered} of ${p.piiValues}</span></td><td class="num">${p.photosFullyProtected} of ${p.photos}</td><td class="num">${p.detailsReadPct}%</td><td class="num">${p.chargesReadPct}%</td><td class="num">${p.chargesDamagedByCovering}</td><td class="num">${ms(p.medianReadMs)}</td></tr>`)
  .join('')}</tbody></table>`;

// PDF path: the same held-out bills printed to PDF, read with pdf.js, covered by the rules alone.
const pdfRows: [string, PhotoSummary & { plantedDuplicatesFound?: string; falseDuplicates?: number }][] = [
  ['From PDF (pdf.js text layer + rules only)', pdfRules.summary as unknown as PhotoSummary & { plantedDuplicatesFound?: string }],
  ['Same bills as plain text (rules only)', pdfRules.sameBillsAsText as unknown as PhotoSummary],
];
document.getElementById('pdf-table')!.innerHTML = `<table><thead><tr>${['Input', 'Personal details covered', 'Bills fully protected', 'Details read exactly', 'Charge lines read exactly', 'Charge lines damaged by covering', 'Planted duplicates found on the device (false alarms)']
  .map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${pdfRows
  .map(([name, p]) => `<tr><th scope="row">${name}</th><td class="num"><span class="strong">${p.covered} of ${p.piiValues}</span></td><td class="num">${p.photosFullyProtected} of ${p.photos}</td><td class="num">${p.detailsReadPct}%</td><td class="num">${p.chargesReadPct}%</td><td class="num">${p.chargesDamagedByCovering}</td><td class="num">${p.plantedDuplicatesFound ? `${p.plantedDuplicatesFound.replace('/', ' of ')} (${(p as { falseDuplicates?: number }).falseDuplicates ?? 0})` : '—'}</td></tr>`)
  .join('')}</tbody></table>`;

// "Share a little" A/B tests: the same bills through the real cloud review, with and without age, state and sex.
type Arm = { cloudFreeScreeningsCaught: string; cloudSexMismatchCaught: string; deviceFreeScreeningsCaught: string; controlsDuplicateCaught: string };
const a1 = ab1.summary as unknown as Record<string, Arm>;
const a2 = ab2.summary as unknown as Record<string, Arm>;
const inLetter = (cloud: string, device: string) => (device.startsWith('12/') ? device : cloud).replace('/', ' of ');
const abRows: [string, string, string][] = [
  ['Free screenings in the letter (Gemini + device check)', `${inLetter(a1['A-nothing'].cloudFreeScreeningsCaught, a1['A-nothing'].deviceFreeScreeningsCaught)} → ${inLetter(a1['B-age-state-sex'].cloudFreeScreeningsCaught, a1['B-age-state-sex'].deviceFreeScreeningsCaught)}`, `${inLetter(a2['A-nothing'].cloudFreeScreeningsCaught, a2['A-nothing'].deviceFreeScreeningsCaught)} → ${inLetter(a2['B-age-state-sex'].cloudFreeScreeningsCaught, a2['B-age-state-sex'].deviceFreeScreeningsCaught)}`],
  ['Free screenings flagged by Gemini alone', `${a1['A-nothing'].cloudFreeScreeningsCaught} → ${a1['B-age-state-sex'].cloudFreeScreeningsCaught}`.replace(/\//g, ' of '), `${a2['A-nothing'].cloudFreeScreeningsCaught} → ${a2['B-age-state-sex'].cloudFreeScreeningsCaught}`.replace(/\//g, ' of ')],
  ['Codes that don’t match the patient’s sex', `${a1['A-nothing'].cloudSexMismatchCaught} → ${a1['B-age-state-sex'].cloudSexMismatchCaught}`.replace(/\//g, ' of '), `${a2['A-nothing'].cloudSexMismatchCaught} → ${a2['B-age-state-sex'].cloudSexMismatchCaught}`.replace(/\//g, ' of ')],
];
document.getElementById('ab-table')!.innerHTML = `<table><thead><tr><th scope="col">Nothing shared → age, state, sex shared</th><th scope="col">Test 1 (15 bills, 60 reviews)</th><th scope="col">Test 2, fresh bills (16 bills, 128 reviews)</th></tr></thead><tbody>${abRows
  .map((r) => `<tr><th scope="row">${r[0]}</th><td class="num"><span class="strong">${r[1]}</span></td><td class="num"><span class="strong">${r[2]}</span></td></tr>`).join('')}</tbody></table>`;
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
