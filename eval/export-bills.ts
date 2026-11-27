// Exports the eval bill texts for the iPhone runner, so both platforms are measured on identical input.
import { writeFileSync } from 'node:fs';
import { makeBills } from '../src/eval/bills';
import { makeHeldoutBills } from '../src/eval/heldout';

const out = (name: string, bills: { id: string; text: string }[]) =>
  writeFileSync(new URL(`../ios/VaultScan/EvalData/${name}.json`, import.meta.url), JSON.stringify(bills.map(({ id, text }) => ({ id, text }))) + '\n');
out('bills-dev', makeBills());
out('bills-heldout', makeHeldoutBills());
console.log('exported');
