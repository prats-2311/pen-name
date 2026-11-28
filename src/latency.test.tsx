// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import App, { type AppDeps } from './App';
import { ReceiptPanel } from './ui/ReceiptPanel';
import { fitWithin } from './ui/image';
import { runScan } from './engine/pipeline';
import type { ScanResult } from './engine/pipeline';

afterEach(cleanup);

describe('photo size before Nano reads it', () => {
  it('scales a large phone photo down to 1600 px on the long side, keeping the shape', () => {
    expect(fitWithin(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3024, 4032, 1600)).toEqual({ width: 1200, height: 1600 });
  });
  it('leaves a photo that is already small alone', () => {
    expect(fitWithin(920, 480, 1600)).toEqual({ width: 920, height: 480 });
  });
});

describe('App Check time shown separately from the review', () => {
  it('passes the App Check wait through and shows it in How this ran', async () => {
    const d = {
      nanoAvailable: async () => false,
      nanoFindPii: async () => [],
      cloudAudit: async (t: string) => ({ findings: [], letter: '', inferenceSource: 'in_cloud' as const, sentChars: t.length, model: 'm', attempts: 1, appCheckMs: 2300 }),
    };
    const prepared = await runScan.prepare('Patient: Sarah Jenkins\nCPT 99285 $100', d);
    const result = await runScan.send(prepared, d);
    expect(result.appCheckMs).toBe(2300);
    render(<ReceiptPanel telemetry={{ inputKind: 'sample', result: result as ScanResult }} />);
    expect(screen.getByText(/App Check token 2\.3 s/)).toBeTruthy();
  });
});

describe('warm-up on page load', () => {
  it('starts the warm-up once when Pen Name opens, before any bill is added', async () => {
    window.history.replaceState(null, '', '/');
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    const warmUp = vi.fn(async () => {});
    const deps: AppDeps = {
      nanoAvailable: async () => true,
      nanoFindPii: async () => [],
      nanoReadImage: async () => '',
      cloudAudit: async () => { throw new Error('not used'); },
      warmUp,
    };
    render(<App deps={deps} />);
    await waitFor(() => expect(warmUp).toHaveBeenCalledTimes(1));
  });
});
