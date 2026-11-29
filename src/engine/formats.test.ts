import { describe, it, expect } from 'vitest';
import { findByRules } from './rules';
import { mergeDetections } from './merge';
import { deriveContext } from './context';

// Fixes found by the second held-out set (pharmacy, dental, scanned EOB, lab report). The set's first-run results
// are committed as measured; these tests cover the general bugs it exposed, written with new values.
describe('labels the rules missed', () => {
  const text = [
    'Rx#: RX5550123   Prescriber: Dr. Kim',
    'BIN 610014   Cardholder ID ZK4410982',
    'Subscriber ID ZK4410982   Group # GRP-77001',
    'Accession #: ACC-0991234   Specimen ID: SP44012',
    'Member lD: ZK44 109 82   Date 0f Birth: 0l/23/l975',
    'MEMBER: JUNE ALVAREZ',
    'Patient Acct PT998877   Member # MEM44556677',
  ].join('\n');
  const values = findByRules(text).map((d) => d.value);
  for (const v of ['RX5550123', 'ZK4410982', 'GRP-77001', 'ACC-0991234', 'SP44012', 'ZK44 109 82', '0l/23/l975', 'JUNE ALVAREZ', 'PT998877', 'MEM44556677']) {
    it(`covers ${v}`, () => expect(values).toContain(v));
  }
  it('a label without a colon only takes one value, not the rest of the sentence', () => {
    const v = findByRules('Please reference account PT312333 or call us from 503-555-0133.').map((d) => d.value);
    expect(v).toContain('PT312333');
    expect(v.some((x) => x.includes('or call'))).toBe(false);
  });
});

describe('charge lines stay visible', () => {
  const bill = [
    'D0120 Periodic Oral Evaluation $65.00',
    'NDC 00093-7146-56 Atorvastatin 20mg Tab #30 $45.00',
    'CPT 99285  Emergency Dept Visit, Level 5 $2,450.00',
    'CPT 99442 Telehealth Encounter 20 min $90.00',
    'Patient: June Alvarez',
  ].join('\n');
  it('the rules never cover anything on a charge line', () => {
    expect(findByRules(bill).map((d) => d.value)).toEqual(['June Alvarez']);
  });
  it('a billing code the on-device model calls an ID is dropped; real IDs elsewhere are kept', () => {
    const model = [
      { type: 'ACCOUNT_NUMBER' as const, value: 'D0120', source: 'nano' as const },
      { type: 'ACCOUNT_NUMBER' as const, value: '00093-7146-56', source: 'nano' as const },
      { type: 'ACCOUNT_NUMBER' as const, value: '99285', source: 'nano' as const },
      { type: 'PERSON_NAME' as const, value: 'June Alvarez', source: 'nano' as const },
    ];
    expect(mergeDetections(bill, [], model).map((d) => d.value)).toEqual(['June Alvarez']);
    const idToo = bill + '\nAccount: 99285';
    expect(mergeDetections(idToo, [], model).map((d) => d.value)).toContain('99285');
  });
});

describe('scanned dates', () => {
  it('works out the age from a date with l read for 1', () => {
    const c = deriveContext('Service Date: 11/02/2026', [{ type: 'DATE_OF_BIRTH', value: '0l/23/l975', source: 'rules' }]);
    expect(c.age).toBe(51);
  });
});

describe('device checks on dental and pharmacy bills', async () => {
  const { checkBill } = await import('./billChecks');
  it('finds a dental code billed twice', () => {
    const f = checkBill('D0120 Periodic Oral Evaluation $65.00\nD1110 Prophylaxis, Adult $110.00\nD0120 Periodic Oral Evaluation $65.00\n\nTOTAL DUE $240.00');
    expect(f.some((x) => x.issue.startsWith('Same code') && x.line.includes('D0120'))).toBe(true);
    expect(f.some((x) => x.issue.startsWith('Total'))).toBe(false);
  });
  it('checks a pharmacy total, counting fee lines without a code', () => {
    const ok = 'NDC 00093-7146-56 Atorvastatin 20mg Tab #30 $45.00\nDispensing Fee $12.00\n\nTOTAL DUE $57.00';
    expect(checkBill(ok).some((x) => x.issue.startsWith('Total'))).toBe(false);
    expect(checkBill(ok.replace('$57.00', '$132.00')).some((x) => x.issue.startsWith('Total'))).toBe(true);
  });
  it('never treats an EOB "you may owe" line as the bill total', () => {
    expect(checkBill('CPT 99214 Office Visit, Established Billed $210.00\n\nYOU MAY OWE $40.00').some((x) => x.issue.startsWith('Total'))).toBe(false);
  });
});

describe('device screening check and shared sex', async () => {
  const { checkPreventive } = await import('./preventive');
  const bill = 'CPT 77080  Bone Density Scan (DXA), Axial $300.00';
  it('flags a bone density scan at 70 when sex is not shared (never assumed)', () => {
    expect(checkPreventive(bill, 70).length).toBe(1);
  });
  it('does not flag it for a man who shared his sex, since it is recommended for women 65+', () => {
    expect(checkPreventive(bill, 70, 'male').length).toBe(0);
    expect(checkPreventive(bill, 70, 'female').length).toBe(1);
  });
});
