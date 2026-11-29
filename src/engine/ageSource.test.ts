import { describe, it, expect } from 'vitest';
import { runScan, setContext, outgoing, withAge, type ScanDeps } from './pipeline';

const deps = { nanoAvailable: async () => false, nanoFindPii: async () => [] } as unknown as ScanDeps;
const bill = [
  'RIVERBEND IMAGING CENTER',
  'Patient: Grace Liu   DOB: 03/19/1972',
  'Address: 15 Maple Row, Raleigh, NC 27601',
  'Service Date: 11/02/2026',
  '',
  'CPT 77067  Screening Mammography, Bilateral       $250.00',
].join('\n');

describe('where the age came from, and correcting it', () => {
  it('says which dates the age was worked out from, on the device only', async () => {
    const p = await runScan.prepare(bill, deps);
    expect(p.context.age).toBe(54);
    expect(p.context.ageFrom).toEqual({ birthDate: '03/19/1972', onDate: '11/02/2026', onLabel: 'Service Date' });
    const sent = outgoing(setContext(p, { age: true, state: true }));
    expect(sent).toContain('age 54');
    expect(sent).not.toContain('03/19/1972');
  });

  it('the person can correct the age; device checks follow; nonsense is refused', async () => {
    const p = setContext(await runScan.prepare(bill, deps), { age: true });
    const younger = withAge(p, 35);
    expect(younger.context.age).toBe(35);
    expect(younger.context.ageCorrected).toBe(true);
    expect(younger.deviceFindings.some((f) => /mammogram/i.test(f.issue + f.reason))).toBe(false);
    expect(p.deviceFindings.some((f) => /mammogram/i.test(f.issue + f.reason))).toBe(true);
    expect(outgoing(younger)).toContain('age 35');
    expect(withAge(p, 95).context.age).toBe('90 or older');
    expect(() => withAge(p, -1)).toThrow();
    expect(() => withAge(p, 130)).toThrow();
  });
});
