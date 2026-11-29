// Scores the iPhone runner's output with the same scorer as the web eval.
// Usage: npx tsx eval/score-ios.ts <log file> <dev|heldout|heldout2>
import { readFileSync, writeFileSync } from 'node:fs';
import { makeBills } from '../src/eval/bills';
import { makeHeldoutBills } from '../src/eval/heldout';
import { makeHeldout2Bills } from '../src/eval/heldout2';
import { scoreBill, summarize } from '../src/eval/score';
import type { Prepared } from '../src/engine/pipeline';

const [log, set] = process.argv.slice(2);
const bills = set === 'heldout2' ? makeHeldout2Bills() : set === 'heldout' ? makeHeldoutBills() : makeBills();
const rows = new Map(
  readFileSync(log, 'utf8').split('\n').filter((l) => l.startsWith('[eval] ')).map((l) => JSON.parse(l.slice(7))).map((r) => [r.id, r]),
);
const scores = bills.map((b) => {
  const r = rows.get(b.id);
  if (!r) throw new Error(`missing iPhone result for ${b.id}`);
  const p = { safeText: r.safeText, localEngine: r.localEngine === 'rules+model' ? 'rules+nano' : 'rules', localError: r.localError ?? undefined, localMs: r.localMs } as Prepared;
  return { ...scoreBill(b, p), localEngine: r.localEngine };
});
const summary = { ...summarize('rules+apple-foundation-models (iPhone simulator)', bills, scores), platform: 'iOS 27.2 simulator on Apple silicon Mac' };
const file = new URL(set === 'heldout2' ? './heldout2-rules-apple.json' : set === 'heldout' ? './heldout-rules-apple.json' : './results-rules-apple.json', import.meta.url);
writeFileSync(file, JSON.stringify({ summary, scores }, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
