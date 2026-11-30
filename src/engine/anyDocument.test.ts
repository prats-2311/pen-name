import { describe, it, expect } from 'vitest';
import { prepareShare } from './share';
import { findByRules } from './rules';
import type { ScanDeps } from './pipeline';

// The safe copy is for any document, not only medical bills. The rules alone (no on-device model) must cover the
// people in everyday documents too: tenants, account holders, candidates, and the name after "Dear".
const deps = { nanoAvailable: async () => false, nanoFindPii: async () => [] } as unknown as ScanDeps;

const DOCS: { name: string; text: string; secrets: string[]; kept: string[] }[] = [
  {
    name: 'lease',
    text: 'RESIDENTIAL LEASE AGREEMENT\nTenant: Daniel Okafor   Phone: (312) 555-0148\nLandlord: Harbor Lane Properties LLC\nEmail: d.okafor@example.com\nPremises: 88 Lakeview Drive, Apt 4B, Chicago, IL 60614\nMonthly rent: $2,150.00   Security deposit: $2,150.00',
    secrets: ['Daniel', 'Okafor', '555-0148', 'd.okafor', '88 Lakeview', '60614'],
    kept: ['Monthly rent: $2,150.00'],
  },
  {
    name: 'bank letter',
    text: 'FIRST HARBOR BANK\nAccount holder: Elena Rossi\nAccount #: FHB-55120938\nAddress: 2210 Pine Street, Seattle, WA 98101\nSSN: 912-44-7781\nOverdraft fee charged on 10/14/2026: $35.00',
    secrets: ['Elena', 'Rossi', 'FHB-55120938', '2210 Pine', '98101', '912-44-7781'],
    kept: ['Overdraft fee', '$35.00'],
  },
  {
    name: 'job offer',
    text: 'OFFER OF EMPLOYMENT\nDear Priya Natarajan,\nCandidate: Priya Natarajan   Date of birth: 02/11/1994\nHome address: 19 Elm Court, Austin, TX 78704\nBase salary: $128,000 per year. Start date: 01/05/2027.',
    secrets: ['Priya', 'Natarajan', '02/11/1994', '19 Elm', '78704'],
    kept: ['Base salary: $128,000 per year'],
  },
  {
    name: 'insurance policy',
    text: 'HOMEOWNERS POLICY DECLARATIONS\nPolicyholder: Marcus Bell\nDear Mr. Bell,\nInsured property: 14 Birch Road, Denver, CO 80203\nAnnual premium: $1,480.00',
    secrets: ['Marcus', 'Bell', '14 Birch', '80203'],
    kept: ['Annual premium: $1,480.00'],
  },
];

describe('the safe copy works on any document', () => {
  for (const d of DOCS) {
    it(`covers the person in a ${d.name}, and keeps what the AI needs`, async () => {
      const b = await prepareShare([{ id: d.name, name: d.name, text: d.text }], deps);
      const safe = b.docs[0].safeText;
      for (const s of d.secrets) expect(safe, `leaked ${s}`).not.toContain(s);
      for (const k of d.kept) expect(safe).toContain(k);
    });
  }

  it('a greeting to an office, or an employee ID, is not a person', () => {
    const found = findByRules('Dear Billing Department,\nDear Sir or Madam,\nEmployee ID: 55213\nLandlord: Harbor Lane Properties LLC').filter((x) => x.type === 'PERSON_NAME').map((x) => x.value);
    expect(found).not.toContain('Billing Department');
    expect(found.join(' ')).not.toMatch(/Sir|55213/);
  });
});
