import { describe, it, expect } from 'vitest';
import { withDeviceFindings } from './letter';
import type { Finding } from './types';

const total: Finding = {
  line: 'TOTAL BALANCE DUE $1,940.00', issue: 'Total does not match the charges',
  reason: 'The bill says $1,940.00, but the listed charges add up to $1,040.00.', amount: 900, confidence: 'high', source: 'device',
};
const dup: Finding = {
  line: 'CPT 99285 Emergency Dept Physician Review, L5 $1,850.00', issue: 'Same code billed twice',
  reason: 'CPT 99285 also appears on another line.', amount: 1850, confidence: 'medium', source: 'device',
};
const LETTER = 'Dear Billing Department,\n\nPlease review the venipuncture charge.\n\nSincerely,\n\nDavid Chen';

describe('withDeviceFindings', () => {
  it('adds what the device found before the sign-off, so the letter names every problem', () => {
    const out = withDeviceFindings(LETTER, [total]);
    expect(out).toContain('The bill says $1,940.00, but the listed charges add up to $1,040.00.');
    expect(out.indexOf('$1,940.00')).toBeLessThan(out.indexOf('Sincerely,'));
    expect(out.endsWith('Sincerely,\n\nDavid Chen')).toBe(true);
    expect(out).not.toMatch(/\n\s*\n\s*\n/); // one blank line between paragraphs, never two
  });

  it('skips a device finding the letter already covers (same code)', () => {
    const covered = 'Dear Billing Department,\n\nCPT code 99285 appears twice.\n\nSincerely,\nDavid Chen';
    expect(withDeviceFindings(covered, [dup])).toBe(covered);
  });

  it('ignores Gemini findings, which Gemini already wrote about', () => {
    expect(withDeviceFindings(LETTER, [{ ...total, source: 'cloud' }])).toBe(LETTER);
  });

  it('appends at the end when the letter has no sign-off', () => {
    const out = withDeviceFindings('Please review my bill.', [total]);
    expect(out.startsWith('Please review my bill.\n\n')).toBe(true);
    expect(out).toContain('$1,040.00');
  });

  it('leaves the letter alone when there is nothing to add', () => {
    expect(withDeviceFindings(LETTER, [])).toBe(LETTER);
  });
});

import { runScan } from './pipeline';

describe('send puts device findings into the filled-in letter only', () => {
  it('the person gets them; what Gemini wrote stays as it was', async () => {
    const d = {
      nanoAvailable: async () => false,
      nanoFindPii: async () => [],
      cloudAudit: async (t: string) => ({
        findings: [], letter: 'Dear Billing Department,\n\nPlease review my bill.\n\nSincerely,\n[PERSON_NAME_1]',
        inferenceSource: 'in_cloud' as const, sentChars: t.length, model: 'm', attempts: 1,
      }),
    };
    const bill = 'Patient: Sarah Jenkins\nCPT 71046 Chest X-Ray $540.00\nCPT 36415 Venipuncture $120.00\nTOTAL BALANCE DUE $1,660.00';
    const prepared = await runScan.prepare(bill, d);
    expect(prepared.deviceFindings.some((f) => /total/i.test(f.issue))).toBe(true);
    const r = await runScan.send(prepared, d);
    expect(r.letter).toContain('$1,660.00');
    expect(r.letter).toContain('Sarah Jenkins');
    expect(r.safeLetter).not.toContain('$1,660.00');
  });
});

describe('DEVICE_FINDINGS_INTRO', () => {
  it('is the first line of the paragraph the device adds', async () => {
    const { DEVICE_FINDINGS_INTRO } = await import('./letter');
    expect(DEVICE_FINDINGS_INTRO).toBe('I also checked the bill myself and found:');
  });
});
