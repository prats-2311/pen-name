import { describe, it, expect } from 'vitest';
import { parseCharges, checkBill, mergeFindings } from './billChecks';

const TEXT = `Account #: [ACCOUNT_NUMBER_1] Billing Date: 11/04/2026
CPT 99285 Emergency Dept Visit, Level 5 $2,450.00
CPT 99285 Emergency Dept Physician Review, L5 $1,850.00
CPT 80053 Comprehensive Metabolic Panel $420.00
RX 00045 Acetaminophen 500mg (2 tablets) $75.00
TOTAL BALANCE DUE $4,975.00`;

describe('parseCharges', () => {
  it('reads code, description and amount from single- or multi-space lines', () => {
    const c = parseCharges(TEXT);
    expect(c).toHaveLength(4);
    expect(c[1]).toMatchObject({ code: 'CPT 99285', amount: 1850 });
    expect(c[3]).toMatchObject({ code: 'RX 00045', amount: 75 });
  });
});

describe('checkBill', () => {
  it('flags a code billed more than once, on the repeat line, from the device', () => {
    const dup = checkBill(TEXT).find((f) => f.issue.startsWith('Same code'));
    expect(dup).toMatchObject({ line: 'CPT 99285 Emergency Dept Physician Review, L5 $1,850.00', amount: 1850, source: 'device' });
  });
  it('flags a total that does not match the charges', () => {
    const t = checkBill(TEXT).find((f) => f.issue.startsWith('Total'));
    expect(t).toBeDefined();
    expect(t!.amount).toBe(180);
    expect(t!.reason).toContain('$4,975.00');
    expect(t!.reason).toContain('$4,795.00');
  });
  it('says nothing about a clean bill', () => {
    expect(checkBill('CPT 80053 Panel $420.00\nCPT 36415 Draw $20.00\nTOTAL $440.00')).toEqual([]);
  });
});

describe('mergeFindings', () => {
  it('keeps device findings and drops a cloud finding on the same line', () => {
    const device = [{ line: 'CPT 99285 X $1,850.00', issue: 'Same code billed twice', reason: 'r', amount: 1850, confidence: 'high' as const, source: 'device' as const }];
    const cloud = [
      { line: 'CPT 99285 X $1,850.00', issue: 'Duplicate', reason: 'r2', amount: 1850, confidence: 'medium' as const, source: 'cloud' as const },
      { line: 'RX 00045 Y $75.00', issue: 'High price', reason: 'r3', amount: 70, confidence: 'high' as const, source: 'cloud' as const },
    ];
    expect(mergeFindings(device, cloud).map((f) => f.issue)).toEqual(['Same code billed twice', 'High price']);
  });
});

describe('the amount on a cloud finding', () => {
  it("is the line's billed amount when the line has one price, not Gemini's estimate", () => {
    const cloud = [{ line: 'RX 00045 Acetaminophen 500mg $92.00', issue: 'Unusually high price', reason: 'r', amount: 90, confidence: 'medium' as const, source: 'cloud' as const }];
    expect(mergeFindings([], cloud)[0].amount).toBe(92);
  });
  it("keeps Gemini's amount when the line has no price or more than one", () => {
    const f = (line: string) => ({ line, issue: 'i', reason: 'r', amount: 40, confidence: 'low' as const, source: 'cloud' as const });
    expect(mergeFindings([], [f('Facility fee')])[0].amount).toBe(40);
    expect(mergeFindings([], [f('CPT 1 $10.00 and CPT 2 $20.00')])[0].amount).toBe(40);
  });
});
