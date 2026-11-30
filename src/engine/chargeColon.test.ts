import { describe, it, expect } from 'vitest';
import { runScan, type ScanDeps } from './pipeline';

const deps = { nanoAvailable: async () => false, nanoFindPii: async () => [] } as unknown as ScanDeps;

// Gemini Nano read a scanned PDF of the ER bill as "CPT: 99285 ..." (with a colon). The device's duplicate check
// must still see the same code twice, and covering must not touch the charge lines.
describe('charge codes written with a colon', () => {
  it('finds the same code billed twice, even when only one line has the colon', async () => {
    const bill = [
      'Patient: Maria Alvarez',
      'CPT: 99285 Emergency Dept Visit, Level 5 $2,450.00',
      'CPT 99285 Emergency Dept Physician Review, L5 $1,850.00',
      'RX: 00045 Acetaminophen 500mg $92.00',
      'TOTAL BALANCE DUE $4,392.00',
    ].join('\n');
    const p = await runScan.prepare(bill, deps);
    const dup = p.deviceFindings.find((f) => f.issue === 'Same code billed twice');
    expect(dup?.reason).toMatch(/^CPT 99285 also appears/);
    expect(p.deviceFindings.some((f) => /total/i.test(f.issue))).toBe(false);
    expect(p.safeText).toContain('CPT: 99285 Emergency Dept Visit, Level 5 $2,450.00');
  });

  it('leaves dental codes as they are', async () => {
    const p = await runScan.prepare('D0120 Periodic oral evaluation $65.00\nD0120 Periodic oral evaluation $65.00', deps);
    expect(p.deviceFindings.find((f) => f.issue === 'Same code billed twice')?.reason).toMatch(/^D0120 also appears/);
  });
});
