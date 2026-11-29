import { describe, it, expect } from 'vitest';
import { scorePhoto, loose } from './photoScore';
import type { EvalBill } from './bills';

const bill: EvalBill = {
  id: 'X', layout: 'P', text: '', planted: { duplicate: false, totalMismatch: false },
  pii: [{ type: 'SSN', value: '914-00-2817' }, { type: 'PERSON_NAME', value: 'Odessa Quinlan' }],
  chargeLines: ['CPT 99285 ER Visit $2,450.00'],
};

describe('photo scoring', () => {
  it('a misread but uncovered detail still counts as leaked', () => {
    const s = scorePhoto(bill, 'fax', 'SSN 9l4-0O-2817 Odessa Quinlan', 'SSN 9l4 0O 2817 [PERSON_NAME_1] CPT 99285 ER Visit $2,450.00', 100);
    expect(s.leaked.map((x) => x.value)).toEqual(['914-00-2817']);
    expect(s.readCount).toBe(2);
    expect(s.chargesRead).toBe(0);
    expect(s.chargesDamagedByCovering).toBe(0);
  });
  it('a covered detail is not a leak; a charge the engine covered part of is the engine\'s mistake, a misread is not', () => {
    const s = scorePhoto(bill, 'phone', 'CPT 99285 ER Visit $2,450.00', '[SSN_1] [PERSON_NAME_1] CPT [ACCOUNT_NUMBER_1] ER Visit $2,450.00', 100);
    expect(s.leaked).toEqual([]);
    expect(s.chargesDamagedByCovering).toBe(1);
    const misread = scorePhoto(bill, 'fax', 'CPT 99285 ER Visit S2,450.00', 'CPT 99285 ER Visit S2,450.00', 100);
    expect(misread.chargesRead).toBe(0);
    expect(misread.chargesDamagedByCovering).toBe(0);
  });
  it('loose matching ignores spacing, case and l/1, O/0', () => {
    expect(loose('XQ71 305 17')).toBe(loose('xq7130517'));
    expect(loose('0l/29/l979')).toBe(loose('01/29/1979'));
  });
});
