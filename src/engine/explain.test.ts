import { describe, it, expect, vi } from 'vitest';
import { explainCharge, type ExplainDeps } from './explain';

const ok = (): ExplainDeps => ({ ask: vi.fn(async () => ({ text: 'A blood draw from a vein.', inferenceSource: 'on_device' as const })) });

describe('explainCharge', () => {
  it('sends only the code and description, and reports where it ran', async () => {
    const d = ok();
    const r = await explainCharge('CPT 36415 Venipuncture $180.00', d);
    expect(r).toEqual({ text: 'A blood draw from a vein.', inferenceSource: 'on_device' });
    const prompt = (d.ask as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    expect(prompt).toContain('CPT 36415 Venipuncture');
    expect(prompt).not.toContain('$180.00');
  });
  it('refuses anything that is not a charge line, so personal text can never reach the fallback', async () => {
    const d = ok();
    await expect(explainCharge('Patient: Sarah Jenkins DOB: 04/12/1989', d)).rejects.toThrow(/charge line/i);
    await expect(explainCharge('CPT 36415 for [PERSON_NAME_1] $180.00', d)).rejects.toThrow(/charge line/i);
    expect(d.ask).not.toHaveBeenCalled();
  });
});
