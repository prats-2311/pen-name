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

// Found by the Gemma 4 runs: a page transcribed as one long line, and names alone under a "BILL TO" heading.
describe('one-line transcripts and unlabelled names under a heading', () => {
  const oneLine = 'MEMBER: ANA RUIZ Member ID: ZX12 345 67 Date Of Birth: 03/03/1970 12 OAK STREET BOISE, ID 83702 Claim Number 2026999 CPT 99214 Office Visit, Established Billed $210.00 CPT 85025 Complete Blood Count Billed $48.00 YOU MAY OWE $50.00';
  it('a birth-date label takes only the date', () => {
    const dob = findByRules(oneLine).filter((d) => d.type === 'DATE_OF_BIRTH').map((d) => d.value);
    expect(dob).toEqual(['03/03/1970']);
  });
  it('no labelled value runs into a billing code or a price', () => {
    for (const d of findByRules(oneLine)) {
      expect(d.value).not.toMatch(/CPT|HCPCS|\$\d/);
    }
  });
  it('the line after BILL TO is a name', () => {
    const v = findByRules('RIVERBEND HEALTH\nBILL TO\nJune Okafor\n9 Elm Lane\nReno, NV 89501').map((d) => d.value);
    expect(v).toContain('June Okafor');
  });
  it('but not when the next line is clearly not a name', () => {
    const v = findByRules('BILL TO\n9 Elm Lane\nReno, NV 89501').filter((d) => d.type === 'PERSON_NAME');
    expect(v).toEqual([]);
  });
});

describe('all-caps street lines from scanned pages', () => {
  it('covers an all-caps street with an all-caps suffix', () => {
    expect(findByRules('MEMBER: ANA RUIZ\n742 BIRCH HOLLOW ROAD\nBOISE, ID 83702').map((d) => d.value)).toContain('742 BIRCH HOLLOW ROAD');
  });
  it('never treats a CT scan charge as a street', () => {
    expect(findByRules('CPT 74177 ABDOMEN PELVIS CT $3,200.00').filter((d) => d.type === 'ADDRESS')).toEqual([]);
  });
});

describe('dotted leaders instead of a colon', () => {
  it('covers a name after a row of dots', () => {
    const v = findByRules('Patient Name .......... June Okafor\nBirth Date .......... 02/02/1980').map((d) => d.type + ':' + d.value);
    expect(v).toContain('PERSON_NAME:June Okafor');
    expect(v).toContain('DATE_OF_BIRTH:02/02/1980');
  });
});
