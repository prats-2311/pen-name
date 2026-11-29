import { describe, it, expect, vi } from 'vitest';
import { translateFindings, LANGUAGES } from './translate';
import type { Finding } from './types';

const tokenMap = { '[PERSON_NAME_1]': 'Maria Alvarez', '[ACCOUNT_NUMBER_1]': 'MRH-882019' };
const findings: Finding[] = [
  { line: 'CPT 99285 Emergency Dept Physician Review, L5 $1,850.00', issue: 'Same code billed twice', reason: 'CPT 99285 also appears on another line for Maria Alvarez (account MRH-882019).', amount: 1850, confidence: 'medium', source: 'device' },
  { line: 'RX 00045 Acetaminophen 500mg $92.00', issue: 'Unusually high price', reason: 'Two tablets of acetaminophen for $92.00 is high.', amount: 92, confidence: 'low', source: 'cloud' },
];

describe('translating findings for the patient', () => {
  it('offers the languages the on-device model supports, English first', () => {
    expect(LANGUAGES.map((l) => l.code)).toEqual(['en', 'es', 'fr', 'de', 'ja']);
  });

  it('sends only stand-ins, never a real personal detail, and fills them back in afterwards', async () => {
    const ask = vi.fn(async (prompt: string) => {
      expect(prompt).not.toContain('Maria Alvarez');
      expect(prompt).not.toContain('MRH-882019');
      expect(prompt).toContain('[PERSON_NAME_1]');
      return {
        text: JSON.stringify({ items: [
          { issue: 'Mismo código facturado dos veces', reason: 'CPT 99285 aparece en otra línea para [PERSON_NAME_1] (cuenta [ACCOUNT_NUMBER_1]).' },
          { issue: 'Precio inusualmente alto', reason: 'Dos tabletas de acetaminofén por $92.00 es alto.' },
        ] }),
        inferenceSource: 'on_device' as const,
      };
    });
    const out = await translateFindings(findings, 'es', tokenMap, { ask });
    expect(out.inferenceSource).toBe('on_device');
    expect(out.items[0].reason).toContain('Maria Alvarez');
    expect(out.items[0].reason).toContain('MRH-882019');
    expect(out.items[1].issue).toBe('Precio inusualmente alto');
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('keeps codes and amounts: a translation that drops one is rejected', async () => {
    const ask = async () => ({
      text: JSON.stringify({ items: [{ issue: 'Mismo código', reason: 'Aparece dos veces.' }, { issue: 'Precio alto', reason: 'Es caro.' }] }),
      inferenceSource: 'in_cloud' as const,
    });
    await expect(translateFindings(findings, 'es', tokenMap, { ask })).rejects.toThrow(/codes or amounts/);
  });

  it('a wrong number of items or broken JSON is an error, not a silent mix-up', async () => {
    await expect(translateFindings(findings, 'es', tokenMap, { ask: async () => ({ text: '{"items":[]}', inferenceSource: 'on_device' as const }) })).rejects.toThrow();
    await expect(translateFindings(findings, 'es', tokenMap, { ask: async () => ({ text: 'not json', inferenceSource: 'on_device' as const }) })).rejects.toThrow();
  });

  it('English needs no translation and no model call', async () => {
    const ask = vi.fn();
    const out = await translateFindings(findings, 'en', tokenMap, { ask });
    expect(ask).not.toHaveBeenCalled();
    expect(out.items[0].issue).toBe('Same code billed twice');
  });
});

describe('reading the letter in the patient\'s language (the sent letter stays English)', async () => {
  const { translateLetter } = await import('./translate');
  const letter = 'Dear Billing Department,\n\nPlease review CPT 99285 ($1,850.00) on account MRH-882019.\n\nSincerely,\nMaria Alvarez';
  it('covers personal details before translating, keeps paragraphs, fills details back in', async () => {
    const ask = vi.fn(async (prompt: string) => {
      expect(prompt).not.toContain('Maria Alvarez');
      expect(prompt).not.toContain('MRH-882019');
      return { text: JSON.stringify({ text: 'Estimado Departamento de Facturación:\n\nRevisen el CPT 99285 ($1,850.00) de la cuenta [ACCOUNT_NUMBER_1].\n\nAtentamente,\n[PERSON_NAME_1]' }), inferenceSource: 'on_device' as const };
    });
    const out = await translateLetter(letter, 'es', tokenMap, { ask });
    expect(out.text).toContain('Maria Alvarez');
    expect(out.text).toContain('MRH-882019');
    expect(out.text.split('\n\n').length).toBe(letter.split('\n\n').length);
    expect(out.inferenceSource).toBe('on_device');
  });
  it('rejects a translation that changes a code or amount', async () => {
    const ask = async () => ({ text: JSON.stringify({ text: 'Revisen el cargo de la cuenta [ACCOUNT_NUMBER_1].' }), inferenceSource: 'in_cloud' as const });
    await expect(translateLetter(letter, 'es', tokenMap, { ask })).rejects.toThrow(/codes or amounts/);
  });
  it('English returns the letter unchanged with no call', async () => {
    const ask = vi.fn();
    expect((await translateLetter(letter, 'en', tokenMap, { ask })).text).toBe(letter);
    expect(ask).not.toHaveBeenCalled();
  });
});
