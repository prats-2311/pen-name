// Rules-only baseline, runs in Node: npx tsx eval/run-rules.ts [heldout]
import { writeFileSync } from 'node:fs';
import { makeBills } from '../src/eval/bills';
import { makeHeldoutBills } from '../src/eval/heldout';
import { scoreBill, summarize } from '../src/eval/score';
import { runScan } from '../src/engine/pipeline';

const deps = { nanoAvailable: async () => false, nanoFindPii: async () => [], cloudAudit: async () => { throw new Error('not used'); } };
const heldout = process.argv[2] === 'heldout';
const bills = heldout ? makeHeldoutBills() : makeBills();
const scores = [];
for (const b of bills) scores.push(scoreBill(b, await runScan.prepare(b.text, deps)));
const summary = summarize('rules', bills, scores);
writeFileSync(new URL(heldout ? './heldout-rules.json' : './results-rules.json', import.meta.url), JSON.stringify({ summary, scores }, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
