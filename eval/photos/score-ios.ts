// Scores the iPhone photo run (Apple Vision + on-device engine) with the same loose scorer as the Chrome run.
// Usage: npx tsx eval/photos/score-ios.ts <log file>
import { readFileSync, writeFileSync } from 'node:fs';
import { makeHeldoutBills } from '../../src/eval/heldout';
import { makeHeldout2Bills } from '../../src/eval/heldout2';
import { scorePhoto, summarizePhotos } from '../../src/eval/photoScore';
import manifest from './manifest.json';

const bills = new Map([...makeHeldoutBills(), ...makeHeldout2Bills()].map((b) => [b.id, b]));
const rows = new Map(readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => l.startsWith('[photo] ')).map((l) => JSON.parse(l.slice(8))).map((r) => [r.id, r]));
const scores = manifest.map((m) => {
  const r = rows.get(m.id);
  if (!r) throw new Error(`missing iPhone result for ${m.id}`);
  return scorePhoto(bills.get(m.id)!, m.style, r.transcript ?? '', r.safeText ?? '', r.readMs, r.error);
});
const summary = { ...summarizePhotos('vision-ocr+rules+apple-foundation-models (iPhone simulator)', scores), platform: 'iOS 27.2 simulator on Apple silicon Mac' };
writeFileSync(new URL('../photo-apple.json', import.meta.url), JSON.stringify({ summary, scores, rows: [...rows.values()] }, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
