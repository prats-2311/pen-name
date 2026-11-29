import { describe, it, expect } from 'vitest';
import { findByRules } from './rules';

// Identifiers from the HIPAA list that appear on bills and EOBs beyond the basics.
const bill = [
  'Claim #: CLM-2026-55810   Claim Date: 11/04/2026',
  'Encounter No: ENC-7781   Visit ID: V-99120',
  'Invoice Number: INV-30412',
  'Fax: (512) 555-0177',
  "Driver's License: TX-08812345",
  'CPT 99285  Emergency Dept Visit, Level 5          $2,450.00',
].join('\n');

describe('more identifiers covered by the rules', () => {
  const found = findByRules(bill);
  const values = found.map((d) => d.value);

  it('covers claim, encounter, visit and invoice numbers', () => {
    for (const v of ['CLM-2026-55810', 'ENC-7781', 'V-99120', 'INV-30412']) expect(values).toContain(v);
  });

  it('covers fax numbers and licence numbers', () => {
    expect(found.find((d) => d.value === '(512) 555-0177')?.type).toBe('PHONE');
    expect(values).toContain('TX-08812345');
  });

  it('leaves the claim date and the charges visible', () => {
    expect(values.some((v) => v.includes('11/04/2026'))).toBe(false);
    expect(values.some((v) => v.includes('99285') || v.includes('2,450'))).toBe(false);
  });
});
