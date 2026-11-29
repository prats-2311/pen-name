import { describe, it, expect } from 'vitest';
import { makeRecord, addRecord, removeRecord, parseHistory, loadHistory, saveHistory, clearHistory, HISTORY_KEY, MAX_RECORDS } from './history';
import type { Finding } from './types';

const tokenMap = {
  '[PERSON_NAME_1]': 'Maria Alvarez', '[SSN_1]': '914-00-2817', '[DATE_OF_BIRTH_1]': '06/14/1982',
  '[INSURANCE_ID_1]': 'AET-441092', '[ACCOUNT_NUMBER_1]': 'MRH-882019',
};
const finding = (amount: number, source: Finding['source'] = 'device'): Finding =>
  ({ line: 'CPT 99285 Maria Alvarez $1,850.00', issue: 'Same code billed twice', reason: 'CPT 99285 appears twice.', amount, confidence: 'high', source });
const letter = 'Dear Billing Department,\n\nAccount MRH-882019, member AET-441092, born 06/14/1982, SSN 914-00-2817.\n\nSincerely,\nMaria Alvarez';
const now = new Date('2026-11-29T10:00:00Z');

describe('check history (saved on this device only, results not bills)', () => {
  it('keeps the date, bill, findings, flagged amount and letter', () => {
    const r = makeRecord({ title: 'Emergency room visit', printedTotal: '$4,812.00', findings: [finding(1850), finding(92, 'cloud')], letter, tokenMap, now });
    expect(r.savedAt).toBe('2026-11-29T10:00:00.000Z');
    expect(r.title).toBe('Emergency room visit');
    expect(r.printedTotal).toBe('$4,812.00');
    expect(r.flaggedAmount).toBe(1942);
    expect(r.findings).toEqual([{ issue: 'Same code billed twice', amount: 1850 }, { issue: 'Same code billed twice', amount: 92 }]);
    expect(r.letter).toContain('Maria Alvarez');
    expect(r.letter).toContain('MRH-882019');
  });

  it('re-covers the SSN, birth date and insurance ID in the saved letter, and never keeps bill lines', () => {
    const r = makeRecord({ title: 'Bill', findings: [finding(1850)], letter, tokenMap, now });
    const json = JSON.stringify(r);
    for (const v of ['914-00-2817', '06/14/1982', 'AET-441092']) expect(json).not.toContain(v);
    expect(r.letter).toContain('[SSN_1]');
    expect(json).not.toContain('CPT 99285 Maria');
    expect(json).not.toMatch(/tokenMap|safeText|rawText/);
  });

  it('lists newest first, keeps at most MAX_RECORDS, and deletes one or all', () => {
    let list = [] as ReturnType<typeof addRecord>;
    for (let i = 0; i < MAX_RECORDS + 3; i++) list = addRecord(list, makeRecord({ title: `Bill ${i}`, findings: [], letter: '', tokenMap: {}, now: new Date(now.getTime() + i * 1000) }));
    expect(list).toHaveLength(MAX_RECORDS);
    expect(list[0].title).toBe(`Bill ${MAX_RECORDS + 2}`);
    expect(new Set(list.map((r) => r.id)).size).toBe(MAX_RECORDS);
    const gone = removeRecord(list, list[1].id);
    expect(gone).toHaveLength(MAX_RECORDS - 1);
    expect(gone.some((r) => r.id === list[1].id)).toBe(false);
  });

  it('saves and loads, drops damaged entries, and clearing leaves nothing behind', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    const r = makeRecord({ title: 'Bill', findings: [finding(10)], letter: 'Hi', tokenMap: {}, now });
    saveHistory(storage, [r]);
    expect(loadHistory(storage)).toEqual([r]);
    expect(parseHistory(JSON.stringify([r, { title: 3 }, null]))).toEqual([r]);
    expect(parseHistory('not json')).toEqual([]);
    clearHistory(storage);
    expect(store.has(HISTORY_KEY)).toBe(false);
  });
});
