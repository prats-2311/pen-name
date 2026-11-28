import { describe, it, expect, vi } from 'vitest';
import { latestThought } from './thoughts';
import { runScan } from './pipeline';

describe('latestThought', () => {
  it('splits Gemini thought summaries into a heading and text', () => {
    expect(latestThought('**Checking for duplicates**\n\nCPT 99285 appears twice.')).toEqual({
      title: 'Checking for duplicates',
      body: 'CPT 99285 appears twice.',
    });
  });
  it('shows only the newest section as the summary grows', () => {
    const s = '**Reading the bill**\n\nFour lines.\n\n**Comparing prices**\n\nAcetaminophen at $92 looks high.';
    expect(latestThought(s)).toEqual({ title: 'Comparing prices', body: 'Acetaminophen at $92 looks high.' });
  });
  it('copes with a summary that has no heading', () => {
    expect(latestThought('Looking at the totals.')).toEqual({ title: null, body: 'Looking at the totals.' });
  });
  it('returns null for nothing yet', () => {
    expect(latestThought('')).toBeNull();
    expect(latestThought('  \n ')).toBeNull();
  });
});

describe('send streams thoughts', () => {
  it('passes each thought update to the caller', async () => {
    const seen: string[] = [];
    const d = {
      nanoAvailable: async () => false,
      nanoFindPii: async () => [],
      cloudAudit: vi.fn(async (t: string, onThought?: (s: string) => void) => {
        onThought?.('**Checking**\n\nfirst');
        onThought?.('**Checking**\n\nfirst then more');
        return { findings: [], letter: '', inferenceSource: 'in_cloud' as const, sentChars: t.length, model: 'm', attempts: 1 };
      }),
    };
    const prepared = await runScan.prepare('Patient: Sarah Jenkins\nCPT 99285 $100', d);
    await runScan.send(prepared, d, (s) => seen.push(s));
    expect(seen).toEqual(['**Checking**\n\nfirst', '**Checking**\n\nfirst then more']);
  });
});
