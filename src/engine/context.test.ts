import { describe, it, expect, vi } from 'vitest';
import { deriveContext, contextLine, outgoingText } from './context';
import { checkPreventive } from './preventive';
import { runScan, setContext, type ScanDeps } from './pipeline';
import { findLeaks } from './tokens';

const BILL = `RIVERBEND IMAGING CENTER
Patient: Grace Liu   DOB: 03/19/1972
Member ID: AET-5531902   Account #: RIC-44120
Address: 15 Maple Row, Raleigh, NC 27601
Service Date: 11/02/2026

CPT 77067  Screening Mammography, Bilateral       $250.00
TOTAL BALANCE DUE                                 $250.00`;

describe('deriveContext', () => {
  it('works out age at the service date and the state, on the device', () => {
    const c = deriveContext(BILL, [
      { type: 'DATE_OF_BIRTH', value: '03/19/1972', source: 'rules' },
      { type: 'ADDRESS', value: '15 Maple Row, Raleigh, NC 27601', source: 'rules' },
    ]);
    const { ageFrom, ...rest } = c;
    expect(rest).toEqual({ age: 54, state: 'NC' });
    expect(ageFrom?.birthDate).toBe('03/19/1972');
  });
  it('groups everyone 90 and over, and ignores an unparseable date or a non-state', () => {
    const t = 'DOB: 01/01/1920\nBilling Date: 11/04/2026\nAddress: 9 Elm St, Paris, ZZ 99999';
    expect(deriveContext(t, [
      { type: 'DATE_OF_BIRTH', value: '01/01/1920', source: 'rules' },
      { type: 'ADDRESS', value: '9 Elm St, Paris, ZZ 99999', source: 'rules' },
    ])).toEqual({ age: '90 or older', ageFrom: { birthDate: '01/01/1920', onDate: '11/04/2026', onLabel: 'Billing Date' } });
    expect(deriveContext('DOB: soon', [{ type: 'DATE_OF_BIRTH', value: 'soon', source: 'nano' }])).toEqual({});
  });
});

describe('contextLine / outgoingText', () => {
  it('shares only what the person switched on, in one visible line', () => {
    expect(contextLine({ age: 54, state: 'NC', sex: 'female' }, { age: true, state: false, sex: true })).toBe(
      'Shared with the patient\'s OK: age 54; sex female',
    );
    expect(contextLine({ age: 54 }, { age: false })).toBe('');
    expect(outgoingText('BODY', 'Shared with the patient\'s OK: age 54')).toBe('Shared with the patient\'s OK: age 54\n\nBODY');
    expect(outgoingText('BODY', '')).toBe('BODY');
  });
});

describe('checkPreventive', () => {
  it('flags a screening that is usually free at this age, citing the source', () => {
    const [f] = checkPreventive(BILL, 54);
    expect(f).toMatchObject({ issue: 'Possibly free preventive care', amount: 250, source: 'device' });
    expect(f.reason).toMatch(/40/);
    expect(f.reason).toMatch(/HealthCare\.gov|USPSTF/);
  });
  it('stays quiet outside the age range or without an age', () => {
    expect(checkPreventive(BILL, 35)).toEqual([]);
    expect(checkPreventive(BILL, undefined)).toEqual([]);
    expect(checkPreventive('HCPCS G0121 Screening Colonoscopy $1,200.00', 80)).toEqual([]);
    expect(checkPreventive('HCPCS G0121 Screening Colonoscopy $1,200.00', 50)).toHaveLength(1);
  });
});

describe('pipeline with shared context', () => {
  const deps = (): ScanDeps => ({
    nanoAvailable: async () => false,
    nanoFindPii: async () => [],
    cloudAudit: vi.fn(async (t: string) => ({ findings: [], letter: 'Dear office, [PERSON_NAME_1]', inferenceSource: 'in_cloud' as const, sentChars: t.length, model: 'm', attempts: 1 })),
  });
  it('sends age and state only when switched on, never the date of birth or address', async () => {
    const d = deps();
    const p = setContext(await runScan.prepare(BILL, d), { age: true, state: true });
    expect(p.deviceFindings.map((f) => f.issue)).toContain('Possibly free preventive care');
    const r = await runScan.send(p, d);
    const sent = (d.cloudAudit as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    expect(sent.startsWith("Shared with the patient's OK: age 54; state NC\n\n")).toBe(true);
    expect(findLeaks(sent, ['03/19/1972', '15 Maple Row, Raleigh, NC 27601', 'Grace Liu', 'AET-5531902'])).toEqual([]);
    expect(r.sentChars).toBe(sent.length);
  });
  it('shares nothing extra by default, and drops the preventive check when age is off', async () => {
    const d = deps();
    const p = await runScan.prepare(BILL, d);
    expect(p.contextOn).toEqual({});
    expect(p.deviceFindings.map((f) => f.issue)).not.toContain('Possibly free preventive care');
    await runScan.send(p, d);
    expect(((d.cloudAudit as ReturnType<typeof vi.fn>).mock.calls[0][0] as string).startsWith('Shared')).toBe(false);
  });
});
