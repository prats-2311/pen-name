// Exports the eval bill texts for the iPhone runner, so both platforms are measured on identical input.
import { writeFileSync } from 'node:fs';
import { makeBills } from '../src/eval/bills';
import { makeHeldoutBills } from '../src/eval/heldout';
import { makeHeldout2Bills } from '../src/eval/heldout2';

const out = (name: string, bills: { id: string; text: string }[]) =>
  writeFileSync(new URL(`../ios/PenName/EvalData/${name}.json`, import.meta.url), JSON.stringify(bills.map(({ id, text }) => ({ id, text }))) + '\n');
out('bills-dev', makeBills());
out('bills-heldout', makeHeldoutBills());
out('bills-heldout2', makeHeldout2Bills());
console.log('exported');
