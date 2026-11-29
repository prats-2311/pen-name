import { describe, it, expect } from 'vitest';
import { makeRecord, HISTORY_KEY } from './history';
import { lockedKey, saveLocked, loadLocked, isLocked, WrongPasscodeError, MIN_PASSCODE } from './historyLock';

const rec = makeRecord({ title: 'Emergency room visit', findings: [], letter: 'Sincerely,\nMaria Alvarez', tokenMap: {}, now: new Date('2026-11-29T10:00:00Z') });
const memory = () => {
  const store = new Map<string, string>();
  return { store, getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
};
const FAST = 1000; // iterations for tests; the app uses the default (600,000)

describe('history passcode lock', () => {
  it('round-trips with the right passcode and stores nothing readable', async () => {
    const s = memory();
    const key = await lockedKey('correct horse', undefined, FAST);
    await saveLocked(s, [rec], key);
    const raw = s.store.get(HISTORY_KEY)!;
    expect(raw).not.toContain('Maria');
    expect(raw).not.toContain('Emergency');
    expect(isLocked(s)).toBe(true);
    const again = await lockedKey('correct horse', raw, FAST);
    expect(await loadLocked(s, again)).toEqual([rec]);
  });

  it('a wrong passcode fails safely', async () => {
    const s = memory();
    await saveLocked(s, [rec], await lockedKey('correct horse', undefined, FAST));
    const wrong = await lockedKey('wrong horse', s.store.get(HISTORY_KEY)!, FAST);
    await expect(loadLocked(s, wrong)).rejects.toBeInstanceOf(WrongPasscodeError);
  });

  it('tampered data is rejected, and each save uses a fresh IV', async () => {
    const s = memory();
    const key = await lockedKey('correct horse', undefined, FAST);
    await saveLocked(s, [rec], key);
    const first = JSON.parse(s.store.get(HISTORY_KEY)!);
    await saveLocked(s, [rec], key);
    const second = JSON.parse(s.store.get(HISTORY_KEY)!);
    expect(second.iv).not.toBe(first.iv);
    expect(second.salt).toBe(first.salt);
    s.store.set(HISTORY_KEY, JSON.stringify({ ...second, data: second.data.slice(0, -4) + 'AAAA' }));
    await expect(loadLocked(s, key)).rejects.toBeInstanceOf(WrongPasscodeError);
  });

  it('refuses short passcodes, and an unlocked history is not reported as locked', async () => {
    await expect(lockedKey('12345', undefined, FAST)).rejects.toThrow(String(MIN_PASSCODE));
    const s = memory();
    s.store.set(HISTORY_KEY, JSON.stringify([rec]));
    expect(isLocked(s)).toBe(false);
  });
});

describe('the plain save never overwrites a locked history by accident', () => {
  it('saveHistory leaves locked data alone unless told to remove the lock', async () => {
    const { saveHistory } = await import('./history');
    const s = memory();
    await saveLocked(s, [rec], await lockedKey('correct horse', undefined, FAST));
    const locked = s.store.get(HISTORY_KEY);
    saveHistory(s, [rec]);
    expect(s.store.get(HISTORY_KEY)).toBe(locked);
    saveHistory(s, [rec], { removeLock: true });
    expect(isLocked(s)).toBe(false);
  });
});
