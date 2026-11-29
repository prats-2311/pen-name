// "Your past checks": an opt-in list of finished checks, kept on this device only. It stores results, never the
// bill: no photo, no bill text, no token map. The saved letter keeps the name and account number a dispute needs,
// but the SSN, birth date and insurance ID are covered again before saving.
import type { Finding } from './types';
import type { TokenMap } from './tokens';

export interface CheckRecord {
  id: string;
  savedAt: string;
  title: string;
  printedTotal?: string;
  flaggedAmount: number;
  findings: { issue: string; amount: number }[];
  letter: string;
}

export const HISTORY_KEY = 'penname.history.v1';
export const MAX_RECORDS = 50;

const NEVER_SAVED = /^\[(SSN|DATE_OF_BIRTH|INSURANCE_ID)_\d+\]$/;

function recoverProtected(letter: string, tokenMap: TokenMap): string {
  let out = letter;
  for (const [token, value] of Object.entries(tokenMap)) {
    if (NEVER_SAVED.test(token) && value) out = out.split(value).join(token);
  }
  return out;
}

export function makeRecord(input: {
  title: string;
  printedTotal?: string;
  findings: Finding[];
  letter: string;
  tokenMap: TokenMap;
  now?: Date;
}): CheckRecord {
  const now = input.now ?? new Date();
  const findings = input.findings.map((f) => ({ issue: f.issue, amount: Number.isFinite(f.amount) ? f.amount : 0 }));
  return {
    id: `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    savedAt: now.toISOString(),
    title: input.title,
    ...(input.printedTotal ? { printedTotal: input.printedTotal } : {}),
    flaggedAmount: Math.round(findings.reduce((sum, f) => sum + f.amount, 0) * 100) / 100,
    findings,
    letter: recoverProtected(input.letter, input.tokenMap),
  };
}

export function addRecord(list: CheckRecord[], r: CheckRecord): CheckRecord[] {
  return [r, ...list.filter((x) => x.id !== r.id)].slice(0, MAX_RECORDS);
}

export function removeRecord(list: CheckRecord[], id: string): CheckRecord[] {
  return list.filter((r) => r.id !== id);
}

function isRecord(x: unknown): x is CheckRecord {
  if (!x || typeof x !== 'object') return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.savedAt === 'string' &&
    typeof r.title === 'string' &&
    (r.printedTotal === undefined || typeof r.printedTotal === 'string') &&
    typeof r.flaggedAmount === 'number' &&
    typeof r.letter === 'string' &&
    Array.isArray(r.findings) &&
    r.findings.every((f) => !!f && typeof (f as { issue?: unknown }).issue === 'string' && typeof (f as { amount?: unknown }).amount === 'number')
  );
}

export function parseHistory(json: string | null): CheckRecord[] {
  try {
    const raw = JSON.parse(json ?? '');
    return Array.isArray(raw) ? raw.filter(isRecord).slice(0, MAX_RECORDS) : [];
  } catch {
    return [];
  }
}

type DeviceStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function loadHistory(storage: Pick<Storage, 'getItem'>): CheckRecord[] {
  try {
    return parseHistory(storage.getItem(HISTORY_KEY));
  } catch {
    return [];
  }
}

function holdsLockedData(storage: Pick<Storage, 'getItem'>): boolean {
  try {
    const x = JSON.parse(storage.getItem(HISTORY_KEY) ?? 'null');
    return !!x && !Array.isArray(x) && x.v === 1 && typeof x.data === 'string';
  } catch {
    return false;
  }
}

/** Plain save. It never replaces a passcode-locked history unless `removeLock` says the person turned the lock off. */
export function saveHistory(storage: DeviceStorage, list: CheckRecord[], opts: { removeLock?: boolean } = {}): void {
  try {
    if (!opts.removeLock && holdsLockedData(storage)) return;
    if (list.length === 0) storage.removeItem(HISTORY_KEY);
    else storage.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch {
    // Private windows and blocked storage: history simply isn't kept.
  }
}

export function clearHistory(storage: DeviceStorage): void {
  saveHistory(storage, [], { removeLock: true });
}
