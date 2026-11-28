import { describe, it, expect, vi } from 'vitest';
import { withFallback, isTransient } from './retry';

const busy = () => Object.assign(new Error('[503 ] Deadline expired before operation could complete. (AI/fetch-error)'), {});

describe('withFallback', () => {
  it('retries transient errors, then succeeds on the same model', async () => {
    const primary = vi.fn().mockRejectedValueOnce(busy()).mockResolvedValueOnce('ok');
    const r = await withFallback([{ name: 'a', run: primary }], { retries: 2, baseDelayMs: 0 });
    expect(r).toEqual({ value: 'ok', model: 'a', attempts: 2 });
  });
  it('falls back to the next model after retries are used up', async () => {
    const primary = vi.fn().mockRejectedValue(busy());
    const backup = vi.fn().mockResolvedValue('ok2');
    const r = await withFallback([{ name: 'a', run: primary }, { name: 'b', run: backup }], { retries: 1, baseDelayMs: 0 });
    expect(primary).toHaveBeenCalledTimes(2);
    expect(r).toEqual({ value: 'ok2', model: 'b', attempts: 3 });
  });
  it('does not retry or fall back on a non-transient error (e.g. App Check 403)', async () => {
    const primary = vi.fn().mockRejectedValue(new Error('[403 ] PERMISSION_DENIED (AI/fetch-error)'));
    const backup = vi.fn();
    await expect(withFallback([{ name: 'a', run: primary }, { name: 'b', run: backup }], { retries: 2, baseDelayMs: 0 })).rejects.toThrow(/403/);
    expect(primary).toHaveBeenCalledTimes(1);
    expect(backup).not.toHaveBeenCalled();
  });
  it('classifies busy errors', () => {
    expect(isTransient(busy())).toBe(true);
    expect(isTransient(new Error('[429 ] RESOURCE_EXHAUSTED'))).toBe(true);
    expect(isTransient(new Error('[400 ] bad request'))).toBe(false);
  });

  it('gives up on a model that hangs and moves to the next one', async () => {
    vi.useFakeTimers();
    const hang = vi.fn(() => new Promise<string>(() => {}));
    const lite = vi.fn(async () => 'ok');
    const p = withFallback([{ name: 'flash', run: hang }, { name: 'lite', run: lite }], { retries: 1, timeoutMs: 35_000 });
    await vi.advanceTimersByTimeAsync(35_000);
    await expect(p).resolves.toEqual({ value: 'ok', model: 'lite', attempts: 2 });
    expect(hang).toHaveBeenCalledTimes(1); // a hang is not retried on the same model
    vi.useRealTimers();
  });

  it('reports a timeout when every model hangs', async () => {
    vi.useFakeTimers();
    const hang = () => new Promise<string>(() => {});
    const p = withFallback([{ name: 'a', run: hang }, { name: 'b', run: hang }], { timeoutMs: 1000 });
    const done = expect(p).rejects.toThrow(/did not answer within 1 s/);
    await vi.advanceTimersByTimeAsync(2000);
    await done;
    vi.useRealTimers();
  });
});
