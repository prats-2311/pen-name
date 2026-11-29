import { describe, it, expect } from 'vitest';
import { findByRules } from './rules';

// Found by the photo-path eval: a text reader wraps "City, ST 12345" across two lines, and the city line leaked.
describe('addresses wrapped across lines by a photo reader', () => {
  it('covers city, state and ZIP when the line breaks after the comma', () => {
    const v = findByRules('Mailing  58 Larch Road, Salem,\nOR 97301\nAccount  PT1').map((d) => d.value);
    expect(v.some((x) => x.includes('Salem') && x.includes('97301'))).toBe(true);
  });
  it('covers it when the line breaks before the ZIP', () => {
    const v = findByRules('who lives at 9 Ridge Way, Flagstaff, AZ\n86001.').map((d) => d.value);
    expect(v.some((x) => x.includes('Flagstaff') && x.includes('86001'))).toBe(true);
  });
  it('does not join a city to a charge line', () => {
    const v = findByRules('Salem, OR 97301\nCPT 99283 Emergency Dept Visit $890.00').map((d) => d.value);
    expect(v.some((x) => x.includes('CPT'))).toBe(false);
  });
});

describe('streets and model detections wrapped across lines', async () => {
  const { mergeDetections } = await import('./merge');
  const text = 'This statement is for Ana Ruiz, who lives at 44 Mesa\nBoulevard, Santa Fe, NM 87501.';
  it('the street rule covers a street name broken across lines', () => {
    expect(findByRules(text).map((d) => d.value)).toContain('44 Mesa\nBoulevard');
  });
  it('a model detection written on one line still covers the wrapped text', () => {
    const merged = mergeDetections(text, [], [{ type: 'ADDRESS', value: '44 Mesa Boulevard', source: 'nano' }]);
    expect(merged.map((d) => d.value)).toContain('44 Mesa\nBoulevard');
  });
  it('a model value that is not in the text at all is still dropped', () => {
    expect(mergeDetections(text, [], [{ type: 'ADDRESS', value: '12 Invented Road', source: 'nano' }])).toEqual([]);
  });
});
