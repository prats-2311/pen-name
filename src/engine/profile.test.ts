import { describe, it, expect } from 'vitest';
import {
  emptyProfile, remember, forget, setCategory, applyProfile, findCategory, parseProfile, loadProfile, saveProfile,
  PROFILE_KEY, type PrivacyProfile,
} from './profile';
import { runScan, uncover, type ScanDeps } from './pipeline';
import { prepareShare, uncoverInShare, shareText, restoreReply } from './share';
import type { Detection } from './types';

const BILL = `MEMORIAL REGIONAL HEALTH SYSTEM
Patient: Sarah Jenkins   DOB: 04/12/1989
Insurance ID: BCBS-A89210492   Account #: MRH-901842-A
Employer: Acme Corp   Emergency contact: Emma Jenkins
Attending Physician: Dr. Alan Okafor, MD
Date of Service: 11/02/2026   Billing Date: 11/04/2026

CPT 99285  Emergency Dept Visit, Level 5          $2,450.00
TOTAL BALANCE DUE                                 $2,450.00`;

const rulesOnly: ScanDeps = {
  nanoAvailable: async () => false,
  nanoFindPii: async () => [],
  cloudAudit: async () => { throw new Error('not used'); },
};
const det = (type: Detection['type'], value: string): Detection => ({ type, value, source: 'rules' });

describe('remember / forget', () => {
  it('stores trimmed, de-duplicated phrases, and moving a phrase to one list takes it off the other', () => {
    let p = remember(emptyProfile(), '  Acme   Corp ', 'always');
    p = remember(p, 'acme corp', 'always');
    expect(p.alwaysCover).toEqual(['Acme Corp']);
    p = remember(p, 'ACME CORP', 'never');
    expect(p.alwaysCover).toEqual([]);
    expect(p.neverCover).toEqual(['ACME CORP']);
    expect(forget(p, 'acme corp').neverCover).toEqual([]);
    expect(remember(p, ' x ', 'always')).toBe(p);
  });
  it('switches categories on and off', () => {
    const p = setCategory(emptyProfile(), 'PROVIDER_NAME', true);
    expect(p.categories).toEqual({ PROVIDER_NAME: true });
    expect(setCategory(p, 'PROVIDER_NAME', false).categories).toEqual({});
  });
});

describe('findCategory', () => {
  it('finds labelled provider names and service dates, not billing dates', () => {
    expect(findCategory(BILL, 'PROVIDER_NAME').map((d) => d.value)).toEqual(['Dr. Alan Okafor, MD']);
    expect(findCategory(BILL, 'SERVICE_DATE').map((d) => d.value)).toEqual(['11/02/2026']);
    expect(findCategory('Seen by Dr. Patel today', 'PROVIDER_NAME').map((d) => d.value)).toEqual(['Dr. Patel']);
  });
});

describe('applyProfile', () => {
  it('covers remembered phrases wherever they appear, in the casing on the page, as whole words only', () => {
    const p = remember(remember(emptyProfile(), 'acme corp', 'always'), 'Emma', 'always');
    const out = applyProfile(BILL + '\nACME CORP plan; Emmanuel', [], p);
    expect(out.filter((d) => d.source === 'profile').map((d) => d.value).sort()).toEqual(['ACME CORP', 'Acme Corp', 'Emma']);
  });
  it('does not cover a remembered phrase that only appears inside a longer word', () => {
    expect(applyProfile('Contact: Emmanuel Diaz', [], remember(emptyProfile(), 'Emma', 'always'))).toEqual([]);
  });
  it('adds the switched-on categories', () => {
    const out = applyProfile(BILL, [], setCategory(emptyProfile(), 'SERVICE_DATE', true));
    expect(out).toEqual([{ type: 'SERVICE_DATE', value: '11/02/2026', source: 'profile' }]);
  });
  it('never-cover uncovers names and other text, but never IDs, SSNs, birth dates or contact details', () => {
    let p = remember(emptyProfile(), 'memorial regional health system', 'never');
    p = remember(p, 'BCBS-A89210492', 'never');
    const out = applyProfile(BILL, [det('OTHER', 'MEMORIAL REGIONAL HEALTH SYSTEM'), det('INSURANCE_ID', 'BCBS-A89210492')], p);
    expect(out.map((d) => d.value)).toEqual(['BCBS-A89210492']);
  });
  it('does not duplicate a detail the detectors already found', () => {
    const out = applyProfile(BILL, [det('PERSON_NAME', 'Sarah Jenkins')], remember(emptyProfile(), 'Sarah Jenkins', 'always'));
    expect(out).toEqual([det('PERSON_NAME', 'Sarah Jenkins')]);
  });
});

describe('the pipeline uses the profile', () => {
  const profile: PrivacyProfile = setCategory(remember(emptyProfile(), 'Acme Corp', 'always'), 'PROVIDER_NAME', true);
  it('auto-covers on a new bill, and the person can uncover one item for this bill only', async () => {
    const p = await runScan.prepare(BILL, rulesOnly, profile);
    expect(p.safeText).not.toContain('Acme Corp');
    expect(p.safeText).toContain('[PROVIDER_NAME_1]');
    const q = uncover(p, 'Acme Corp');
    expect(q.safeText).toContain('Acme Corp');
    expect(q.safeText).toContain('[PROVIDER_NAME_1]');
    expect(uncover(p, 'BCBS-A89210492')).toBe(p);
    expect((await runScan.prepare(BILL, rulesOnly)).safeText).toContain('Acme Corp');
  });
  it('works across documents in the safe copy, and replies restore the new token types', async () => {
    const b = await prepareShare([{ id: 'a', name: 'a', text: BILL }, { id: 'b', name: 'b', text: 'Acme Corp HR letter' }], rulesOnly, profile);
    expect(b.docs[1].safeText).toBe('[OTHER_1] HR letter');
    expect(restoreReply('Ask [provider_name_1] or PROVIDER_NAME_1', b.tokenMap).text).toBe('Ask Dr. Alan Okafor, MD or Dr. Alan Okafor, MD');
    const c = uncoverInShare(b, 'Acme Corp');
    expect(shareText(c)).toContain('Acme Corp HR letter');
    expect(c.tokenMap['[PROVIDER_NAME_1]']).toBe('Dr. Alan Okafor, MD');
    expect(uncoverInShare(b, 'Sarah Jenkins').docs[0].safeText).toContain('Sarah Jenkins');
    expect(uncoverInShare(b, '04/12/1989')).toBe(b);
  });
});

describe('storage on the device', () => {
  const mem = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
  };
  it('round-trips through device storage', () => {
    const s = mem();
    const p = setCategory(remember(emptyProfile(), 'Acme Corp', 'always'), 'SERVICE_DATE', true);
    saveProfile(s, p);
    expect(s.m.has(PROFILE_KEY)).toBe(true);
    expect(loadProfile(s)).toEqual(p);
  });
  it('treats missing, corrupt or blocked storage as an empty profile', () => {
    expect(loadProfile(mem())).toEqual(emptyProfile());
    expect(parseProfile('{nope')).toEqual(emptyProfile());
    expect(parseProfile(JSON.stringify({ alwaysCover: [1, 'Acme Corp'], neverCover: 'x', categories: { BAD: true, SERVICE_DATE: true } }))).toEqual({
      version: 1, alwaysCover: ['Acme Corp'], neverCover: [], categories: { SERVICE_DATE: true },
    });
    const blocked = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(loadProfile(blocked)).toEqual(emptyProfile());
    expect(() => saveProfile(blocked, emptyProfile())).not.toThrow();
  });
});

describe('remembered sharing choices', () => {
  it('saves the choices, not the values: age and state as on/off, sex only if picked', async () => {
    const { setSharing, sharingChoices } = await import('./profile');
    const p = setSharing(emptyProfile(), { age: true, state: false }, 'female');
    expect(p.sharing).toEqual({ age: true, sex: 'female' });
    expect(JSON.stringify(p)).not.toMatch(/\d{2}\/\d{2}\/\d{4}|\bage \d/);
    expect(sharingChoices(p)).toEqual({ on: { age: true, state: false, sex: true }, sex: 'female' });
  });

  it('starts with nothing shared', async () => {
    const { sharingChoices } = await import('./profile');
    expect(sharingChoices(emptyProfile())).toEqual({ on: { age: false, state: false, sex: false }, sex: undefined });
  });

  it('survives a save and load, and drops anything malformed', async () => {
    const { setSharing } = await import('./profile');
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    saveProfile(storage, setSharing(emptyProfile(), { age: true, state: true }));
    expect(loadProfile(storage).sharing).toEqual({ age: true, state: true });
    const bad = parseProfile(JSON.stringify({ alwaysCover: [], sharing: { age: 'yes', state: true, sex: 'robot' } }));
    expect(bad.sharing).toEqual({ state: true });
  });

  it('forgetting everything forgets the choices too', () => {
    expect(emptyProfile().sharing).toBeUndefined();
  });
});
