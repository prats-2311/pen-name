// Busy or timed-out cloud calls get retried, then handed to the next cloud model.
// Anything else (App Check 403, bad request) fails at once so real faults stay visible.
export interface Candidate<T> {
  name: string;
  run: () => Promise<T>;
}

export function isTransient(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e);
  return /\b(429|500|502|503|504)\b|deadline|unavailable|overloaded|RESOURCE_EXHAUSTED/i.test(msg);
}

export class TimeoutError extends Error {}

export function withTimeout<T>(p: Promise<T>, ms: number | undefined, name: string): Promise<T> {
  if (!ms) return p;
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(`${name} did not answer within ${Math.round(ms / 1000)} s`)), ms);
  });
  return Promise.race([p, limit]).finally(() => clearTimeout(timer));
}

// A model that hangs past timeoutMs is not retried; the next model gets its turn.
export async function withFallback<T>(
  candidates: Candidate<T>[],
  { retries = 1, baseDelayMs = 800, timeoutMs }: { retries?: number; baseDelayMs?: number; timeoutMs?: number } = {},
): Promise<{ value: T; model: string; attempts: number }> {
  let attempts = 0;
  let last: unknown;
  for (const c of candidates) {
    for (let i = 0; i <= retries; i++) {
      attempts++;
      try {
        return { value: await withTimeout(c.run(), timeoutMs, c.name), model: c.name, attempts };
      } catch (e) {
        last = e;
        if (e instanceof TimeoutError) break;
        if (!isTransient(e)) throw e;
        if (i < retries && baseDelayMs) await new Promise((r) => setTimeout(r, baseDelayMs * 2 ** i));
      }
    }
  }
  throw last;
}
