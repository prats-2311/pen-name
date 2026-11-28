import { describe, it, expect, vi } from 'vitest';
import { findByRules } from './rules';
import { mergeDetections, PII_TYPES } from './merge';
import { tokenize, restore, findLeaks } from './tokens';
import { runScan, addCover, type ScanDeps } from './pipeline';

const BILL = `MEMORIAL REGIONAL HEALTH SYSTEM
Patient: Sarah Jenkins   DOB: 04/12/1989
SSN: 942-01-8492   Insurance ID: BCBS-A89210492
Address: 1428 Elm Street, Springfield, IL 62704
Phone: (217) 555-0143   Email: sarah.j@example.com
Account #: MRH-901842-A   Billing Date: 11/04/2026

CPT 99285  Emergency Dept Visit, Level 5          $2,450.00
CPT 36415  Venipuncture                             $180.00
TOTAL BALANCE DUE                                 $2,630.00`;

const RAW = ['Sarah Jenkins', '04/12/1989', '942-01-8492', 'BCBS-A89210492', '1428 Elm Street, Springfield, IL 62704', '(217) 555-0143', 'sarah.j@example.com', 'MRH-901842-A'];

describe('rules', () => {
  it('finds every labelled personal detail on a bill', () => {
    const values = findByRules(BILL).map((d) => d.value);
    for (const raw of RAW) expect(values).toContain(raw);
  });
  it('does not flag billing data the audit needs', () => {
    const values = findByRules(BILL).map((d) => d.value);
    expect(values).not.toContain('11/04/2026');
    expect(values.some((v) => v.includes('99285') || v.includes('$'))).toBe(false);
  });
  it('stops a value at the next label when fields are separated by single spaces (Nano transcripts)', () => {
    const t = 'Patient: Sarah Jenkins DOB: 04/12/1989\nSSN: 942-01-8492 Insurance ID: BCBS-A89210492\nAccount #: MRH-901842-A Billing Date: 11/04/2026';
    const values = findByRules(t).map((d) => d.value);
    expect(values).toEqual(expect.arrayContaining(['Sarah Jenkins', '04/12/1989', '942-01-8492', 'BCBS-A89210492', 'MRH-901842-A']));
    expect(values.some((v) => v.includes('DOB') || v.includes('Billing') || v.includes('Insurance'))).toBe(false);
  });
  it('finds unlabelled US street and city/state/ZIP lines, but not charge lines', () => {
    const t = 'Daniel Kowalski\n9 Birch Lane\nAlbany, NY 12203\nCPT 71046 Chest X-Ray, 2 Views $540.00\nCPT 99285 Emergency Dept Visit, Level 5 $2,450.00';
    const values = findByRules(t).map((d) => d.value);
    expect(values).toEqual(expect.arrayContaining(['9 Birch Lane', 'Albany, NY 12203']));
    expect(values.some((v) => v.includes('CPT') || v.includes('Views') || v.includes('Level'))).toBe(false);
  });
  it('finds an unlabelled SSN and email in free text', () => {
    const values = findByRules('call me re 123-45-6789 or a.b@c.org').map((d) => d.value);
    expect(values).toEqual(expect.arrayContaining(['123-45-6789', 'a.b@c.org']));
  });
});

describe('merge', () => {
  it('unions rules and model, drops types outside the allow-list and values not in the text', () => {
    const merged = mergeDetections(
      BILL,
      [{ type: 'SSN', value: '942-01-8492', source: 'rules' }],
      [
        { type: 'PERSON_NAME', value: 'Sarah Jenkins', source: 'nano' },
        { type: 'BILLING_DATE' as never, value: '11/04/2026', source: 'nano' },
        { type: 'PERSON_NAME', value: 'Not In Text', source: 'nano' },
        { type: 'SSN', value: '942-01-8492', source: 'nano' },
      ],
    );
    expect(merged.map((d) => d.value).sort()).toEqual(['942-01-8492', 'Sarah Jenkins']);
    expect(merged.find((d) => d.value === '942-01-8492')!.source).toBe('both');
    expect(PII_TYPES).not.toContain('BILLING_DATE');
  });
});

describe('tokens', () => {
  it('replaces every occurrence, reuses one token per value, and restores exactly', () => {
    const text = 'Dear Sarah Jenkins, SSN 942-01-8492. Thanks, Sarah Jenkins';
    const { safeText, tokenMap } = tokenize(text, [
      { type: 'PERSON_NAME', value: 'Sarah Jenkins', source: 'rules' },
      { type: 'SSN', value: '942-01-8492', source: 'rules' },
    ]);
    expect(safeText).toBe('Dear [PERSON_NAME_1], SSN [SSN_1]. Thanks, [PERSON_NAME_1]');
    expect(restore(safeText, tokenMap)).toBe(text);
  });
  it('replaces longer values first so a name inside an address is not split', () => {
    const { safeText } = tokenize('Elm Street and 1428 Elm Street, IL', [
      { type: 'ADDRESS', value: '1428 Elm Street, IL', source: 'rules' },
      { type: 'OTHER', value: 'Elm Street', source: 'nano' },
    ]);
    expect(safeText).toBe('[OTHER_1] and [ADDRESS_1]');
  });
  it('findLeaks reports any raw value still present', () => {
    expect(findLeaks('hi 942-01-8492', ['942-01-8492', 'x@y.z'])).toEqual(['942-01-8492']);
  });
});

function deps(overrides: Partial<ScanDeps> = {}): ScanDeps {
  return {
    nanoAvailable: async () => true,
    nanoFindPii: async () => [{ type: 'PERSON_NAME', value: 'Sarah Jenkins', source: 'nano' }],
    cloudAudit: vi.fn(async (safeText: string) => ({
      findings: [{ line: 'CPT 36415', issue: 'Possible unbundling', reason: 'r', amount: 180, confidence: 'medium' as const, source: 'cloud' as const }],
      letter: 'Dear billing office, re account [ACCOUNT_NUMBER_1] for [PERSON_NAME_1].',
      inferenceSource: 'in_cloud' as const,
      sentChars: safeText.length,
      model: 'test-model',
      attempts: 1,
    })),
    ...overrides,
  };
}

describe('pipeline', () => {
  it('sends the cloud only tokenized text, never a raw personal detail', async () => {
    const d = deps();
    const prepared = await runScan.prepare(BILL, d);
    const result = await runScan.send(prepared, d);
    const sent = (d.cloudAudit as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    expect(findLeaks(sent, RAW)).toEqual([]);
    expect(sent).toContain('CPT 99285');
    expect(result.letter).toContain('Sarah Jenkins');
    expect(result.letter).toContain('MRH-901842-A');
    expect(result.model).toBe('test-model');
  });
  it('falls back to rules only when Nano is unavailable, and says so', async () => {
    const d = deps({ nanoAvailable: async () => false, nanoFindPii: vi.fn() });
    const prepared = await runScan.prepare(BILL, d);
    expect(d.nanoFindPii).not.toHaveBeenCalled();
    expect(prepared.localEngine).toBe('rules');
    expect(findLeaks(prepared.safeText, RAW)).toEqual([]);
  });
  it('keeps going on rules if Nano throws, and records the error', async () => {
    const d = deps({ nanoFindPii: async () => { throw new Error('nano crashed'); } });
    const prepared = await runScan.prepare(BILL, d);
    expect(prepared.localEngine).toBe('rules');
    expect(prepared.localError).toMatch(/nano crashed/);
    expect(findLeaks(prepared.safeText, RAW)).toEqual([]);
  });
  it('adds device checks to the result even when the cloud misses them', async () => {
    const d = deps();
    const dupBill = BILL.replace('CPT 36415  Venipuncture                             $180.00', 'CPT 99285  Emergency Dept Physician Review          $1,850.00');
    const prepared = await runScan.prepare(dupBill, d);
    expect(prepared.deviceFindings.map((f) => f.issue)).toContain('Same code billed twice');
    const result = await runScan.send(prepared, d);
    expect(result.findings.map((f) => f.source)).toEqual(expect.arrayContaining(['device', 'cloud']));
  });
  it('addCover lets the person cover a phrase the engine missed, everywhere it appears', async () => {
    const d = deps();
    const prepared = await runScan.prepare(BILL + '\nRef: Dr. Patel referral', d);
    const covered = addCover(prepared, 'Dr. Patel');
    expect(covered.safeText).not.toContain('Dr. Patel');
    expect(covered.safeText).toContain('[OTHER_1]');
    expect(covered.detections.find((x) => x.value === 'Dr. Patel')!.source).toBe('person');
    expect(addCover(covered, 'not in the bill')).toBe(covered);
    const result = await runScan.send(covered, d);
    expect(findLeaks((d.cloudAudit as ReturnType<typeof vi.fn>).mock.calls[0][0], ['Dr. Patel'])).toEqual([]);
    expect(result).toBeDefined();
  });
  it('refuses to send if the guard finds a leak', async () => {
    const d = deps();
    const prepared = await runScan.prepare(BILL, d);
    const tampered = { ...prepared, safeText: prepared.safeText + ' 942-01-8492' };
    await expect(runScan.send(tampered, d)).rejects.toThrow(/leak/i);
    expect(d.cloudAudit).not.toHaveBeenCalled();
  });
});

describe('mergeDetections drops parts of a longer detail', () => {
  it('keeps the full address once, not also its street and city lines', () => {
    const text = 'Address: 742 Oak Street, Austin, TX 78701\nPhone: (512) 555-0194';
    const out = mergeDetections(text, [
      { type: 'ADDRESS', value: '742 Oak Street, Austin, TX 78701', source: 'rules' },
      { type: 'ADDRESS', value: '742 Oak Street', source: 'rules' },
      { type: 'ADDRESS', value: 'Austin, TX 78701', source: 'rules' },
    ], [{ type: 'PHONE', value: '(512) 555-0194', source: 'nano' }]);
    expect(out.map((d) => d.value)).toEqual(['742 Oak Street, Austin, TX 78701', '(512) 555-0194']);
  });
  it('keeps a part that also appears on its own elsewhere', () => {
    const text = 'Patient: Maria Alvarez\nGuarantor: Maria Alvarez Ruiz';
    const out = mergeDetections(text, [
      { type: 'PERSON_NAME', value: 'Maria Alvarez', source: 'rules' },
      { type: 'PERSON_NAME', value: 'Maria Alvarez Ruiz', source: 'rules' },
    ], []);
    expect(out.map((d) => d.value).sort()).toEqual(['Maria Alvarez', 'Maria Alvarez Ruiz']);
  });
});


describe('dates the on-device model mistakes for a birth date', () => {
  const text = 'Patient: Maria Alvarez   DOB: 06/14/1982\nAccount #: MRH-882019   Billing Date: 11/04/2026\nClaim Date: 11/04/2026';
  it('drops a model-only birth date that only appears after a billing, claim or service date label', () => {
    const out = mergeDetections(text, [{ type: 'DATE_OF_BIRTH', value: '06/14/1982', source: 'rules' }], [
      { type: 'DATE_OF_BIRTH', value: '06/14/1982', source: 'nano' },
      { type: 'DATE_OF_BIRTH', value: '11/04/2026', source: 'nano' },
    ]);
    expect(out.map((d) => d.value)).toEqual(['06/14/1982']);
  });
  it('keeps a model-only birth date that appears anywhere without such a label', () => {
    const t = 'Born 03/02/1990\nStatement Date: 03/02/1990';
    expect(mergeDetections(t, [], [{ type: 'DATE_OF_BIRTH', value: '03/02/1990', source: 'nano' }]).length).toBe(1);
  });
});
