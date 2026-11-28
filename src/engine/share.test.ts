import { describe, it, expect } from 'vitest';
import { tokenizeAll } from './tokens';
import { prepareShare, shareText, coverInShare, setShareContext, restoreReply, type ShareDeps } from './share';

const BILL = `MEMORIAL REGIONAL HEALTH SYSTEM
Patient: Sarah Jenkins   DOB: 04/12/1989
Insurance ID: BCBS-A89210492   Account #: MRH-901842-A
Address: 1428 Elm Street, Springfield, IL 62704
Billing Date: 11/04/2026

CPT 99285  Emergency Dept Visit, Level 5          $2,450.00
TOTAL BALANCE DUE                                 $2,450.00`;

// A second document that never labels the name, so rules alone would miss it here.
const EOB = `BLUE CROSS EXPLANATION OF BENEFITS
Member ID: BCBS-A89210492
Dear Sarah Jenkins, your claim for 11/04/2026 was processed.
Amount you owe: $2,450.00`;

const rulesOnly: ShareDeps = { nanoAvailable: async () => false, nanoFindPii: async () => [] };

describe('tokenizeAll', () => {
  it('gives the same value the same token in every document, numbered in reading order', () => {
    const { safeTexts, tokenMap } = tokenizeAll([
      { text: 'Patient: Ann Lee', detections: [{ type: 'PERSON_NAME', value: 'Ann Lee', source: 'rules' }] },
      { text: 'Bob Ray and Ann Lee', detections: [{ type: 'PERSON_NAME', value: 'Bob Ray', source: 'nano' }] },
    ]);
    expect(safeTexts).toEqual(['Patient: [PERSON_NAME_1]', '[PERSON_NAME_2] and [PERSON_NAME_1]']);
    expect(tokenMap).toEqual({ '[PERSON_NAME_1]': 'Ann Lee', '[PERSON_NAME_2]': 'Bob Ray' });
  });
});

describe('prepareShare', () => {
  it('covers a detail found in one document wherever it appears in the others', async () => {
    const b = await prepareShare([{ id: 'a', name: 'bill.txt', text: BILL }, { id: 'b', name: 'eob.txt', text: EOB }], rulesOnly);
    expect(b.docs[1].safeText).toContain('Dear [PERSON_NAME_1]');
    expect(b.docs[1].safeText).toContain('Member ID: [INSURANCE_ID_1]');
    expect(b.docs[1].safeText).not.toContain('Sarah');
    expect(b.localEngine).toBe('rules');
  });
  it('uses Gemini Nano when available and records when it fails', async () => {
    const nano: ShareDeps = {
      nanoAvailable: async () => true,
      nanoFindPii: async (t) => (t.includes('Dr. Okafor') ? [{ type: 'PERSON_NAME', value: 'Dr. Okafor', source: 'nano' }] : []),
    };
    const b = await prepareShare([{ id: 'a', name: 'n.txt', text: 'Seen by Dr. Okafor' }], nano);
    expect(b.docs[0].safeText).toBe('Seen by [PERSON_NAME_1]');
    expect(b.localEngine).toBe('rules+nano');
    const broken: ShareDeps = { nanoAvailable: async () => true, nanoFindPii: async () => { throw new Error('busy'); } };
    const c = await prepareShare([{ id: 'a', name: 'n.txt', text: BILL }], broken);
    expect(c.localEngine).toBe('rules');
    expect(c.localError).toBe('busy');
  });
  it('works out age and state from whichever document has them', async () => {
    const b = await prepareShare([{ id: 'b', name: 'eob.txt', text: EOB }, { id: 'a', name: 'bill.txt', text: BILL }], rulesOnly);
    expect(b.context).toEqual({ age: 37, state: 'IL' });
  });
});

describe('shareText', () => {
  it('is the covered documents with a note asking the AI to keep tokens, and never file names', async () => {
    const b = await prepareShare([{ id: 'a', name: 'Sarah_Jenkins_bill.pdf', text: BILL }, { id: 'b', name: 'eob.txt', text: EOB }], rulesOnly);
    const out = shareText(b);
    expect(out).toMatch(/keep every token exactly as written/i);
    expect(out).toContain('Document 1 of 2');
    expect(out).toContain('Document 2 of 2');
    expect(out).not.toContain('Sarah');
    expect(out).not.toContain('eob.txt');
    for (const v of Object.values(b.tokenMap)) expect(out).not.toContain(v);
  });
  it('adds the context line only for what the person switched on', async () => {
    const b = await prepareShare([{ id: 'a', name: 'bill.txt', text: BILL }], rulesOnly);
    expect(shareText(b)).not.toContain('Shared with the patient');
    expect(shareText(setShareContext(b, { age: true }))).toContain("Shared with the patient's OK: age 37");
  });
  it('refuses to produce text that still contains a covered detail', async () => {
    const b = await prepareShare([{ id: 'a', name: 'bill.txt', text: BILL }], rulesOnly);
    const tampered = { ...b, docs: [{ ...b.docs[0], safeText: b.docs[0].safeText + '\nSarah Jenkins' }] };
    expect(() => shareText(tampered)).toThrow(/Blocked/);
  });
});

describe('coverInShare', () => {
  it('covers a tapped phrase in every document and keeps existing token numbers', async () => {
    const b = await prepareShare([{ id: 'a', name: 'bill.txt', text: BILL }, { id: 'b', name: 'eob.txt', text: EOB }], rulesOnly);
    const before = b.tokenMap;
    const c = coverInShare(b, 'MEMORIAL REGIONAL HEALTH SYSTEM');
    expect(c.docs[0].safeText).not.toContain('MEMORIAL REGIONAL');
    expect(Object.values(c.tokenMap)).toContain('MEMORIAL REGIONAL HEALTH SYSTEM');
    for (const [t, v] of Object.entries(before)) expect(c.tokenMap[t]).toBe(v);
    expect(coverInShare(c, 'not on any page')).toBe(c);
    expect(coverInShare(c, '   ')).toBe(c);
  });
});

describe('restoreReply', () => {
  const map = { '[PERSON_NAME_1]': 'Sarah Jenkins', '[INSURANCE_ID_1]': 'BCBS-A89210492', '[OTHER_1]': 'Memorial' };
  it('fills the real details back into the AI reply', () => {
    const r = restoreReply('Dear [PERSON_NAME_1], about member [INSURANCE_ID_1]:', map);
    expect(r.text).toBe('Dear Sarah Jenkins, about member BCBS-A89210492:');
    expect(r.restored).toBe(2);
    expect(r.unknown).toEqual([]);
  });
  it('tolerates the ways chat apps reshape tokens', () => {
    expect(restoreReply('Hi [person_name_1]', map).text).toBe('Hi Sarah Jenkins');
    expect(restoreReply('Hi [PERSON NAME 1]', map).text).toBe('Hi Sarah Jenkins');
    expect(restoreReply('Hi \\[PERSON\\_NAME\\_1\\]', map).text).toBe('Hi Sarah Jenkins');
    expect(restoreReply('Hi **PERSON_NAME_1**', map).text).toBe('Hi **Sarah Jenkins**');
  });
  it('does not touch ordinary words, and lists tokens the AI made up', () => {
    const r = restoreReply('The other 1 is fine. Ask [PERSON_NAME_2].', map);
    expect(r.text).toBe('The other 1 is fine. Ask [PERSON_NAME_2].');
    expect(r.restored).toBe(0);
    expect(r.unknown).toEqual(['[PERSON_NAME_2]']);
  });
});
