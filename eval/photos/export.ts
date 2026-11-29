// Writes the held-out bills (both sets) that render.mjs turns into photos.
import { writeFileSync } from 'node:fs';
import { makeHeldoutBills } from '../../src/eval/heldout';
import { makeHeldout2Bills } from '../../src/eval/heldout2';
const bills = [...makeHeldoutBills(), ...makeHeldout2Bills()].map(({ id, text }) => ({ id, text }));
writeFileSync(new URL('./bills.json', import.meta.url), JSON.stringify(bills, null, 1) + '\n');
console.log(bills.length, 'bills');
