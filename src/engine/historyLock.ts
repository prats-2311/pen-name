// Optional passcode lock for "Your past checks" on the web. The passcode is stretched with PBKDF2 (SHA-256) into an
// AES-256-GCM key using the browser's own WebCrypto. The key is never stored: only the salt, the IV and the
// ciphertext are. A wrong passcode or changed data fails GCM's integrity check, so nothing half-decrypted is shown.
import { HISTORY_KEY, parseHistory, type CheckRecord } from './history';

export const MIN_PASSCODE = 6;
export const PBKDF2_ITERATIONS = 600_000;

export class WrongPasscodeError extends Error {
  constructor() {
    super('That passcode does not open these checks.');
  }
}

interface LockedBlob {
  v: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  data: string;
}

export interface HistoryKey {
  key: CryptoKey;
  salt: string;
  iterations: number;
}

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function readBlob(raw: string | null): LockedBlob | null {
  try {
    const x = JSON.parse(raw ?? '');
    return x && x.v === 1 && typeof x.salt === 'string' && typeof x.iv === 'string' && typeof x.data === 'string' ? (x as LockedBlob) : null;
  } catch {
    return null;
  }
}

export function isLocked(storage: Pick<Storage, 'getItem'>): boolean {
  try {
    return readBlob(storage.getItem(HISTORY_KEY)) !== null;
  } catch {
    return false;
  }
}

/** Derives the key. Pass the stored value to reuse its salt (unlocking); omit it to start a new lock. */
export async function lockedKey(passcode: string, storedRaw?: string | null, iterations?: number): Promise<HistoryKey> {
  if (passcode.length < MIN_PASSCODE) throw new Error(`Use at least ${MIN_PASSCODE} characters.`);
  const blob = readBlob(storedRaw ?? null);
  const salt = blob ? unb64(blob.salt) : crypto.getRandomValues(new Uint8Array(16));
  const rounds = blob?.iterations ?? iterations ?? PBKDF2_ITERATIONS;
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passcode), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  return { key, salt: b64(salt), iterations: rounds };
}

export async function saveLocked(storage: Pick<Storage, 'setItem' | 'removeItem'>, list: CheckRecord[], k: HistoryKey): Promise<void> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k.key, new TextEncoder().encode(JSON.stringify(list))));
  const blob: LockedBlob = { v: 1, kdf: 'PBKDF2-SHA256', iterations: k.iterations, salt: k.salt, iv: b64(iv), data: b64(data) };
  try {
    storage.setItem(HISTORY_KEY, JSON.stringify(blob));
  } catch {
    // Blocked storage: nothing is kept.
  }
}

export async function loadLocked(storage: Pick<Storage, 'getItem'>, k: HistoryKey): Promise<CheckRecord[]> {
  const blob = readBlob(storage.getItem(HISTORY_KEY));
  if (!blob) return [];
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(blob.iv) }, k.key, unb64(blob.data));
    return parseHistory(new TextDecoder().decode(plain));
  } catch {
    throw new WrongPasscodeError();
  }
}
