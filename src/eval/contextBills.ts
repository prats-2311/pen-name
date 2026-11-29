// Synthetic bills for the "share a little" A/B test. Each one plants an issue that only age or sex can reveal
// (or a control). Ages are at the service date, 11/05/2026. Sources for the screening ages: USPSTF and
// HealthCare.gov (mammogram 40+, colorectal 45-75, bone density for women 65+), as in src/engine/preventive.ts.
import type { Sex } from '../engine/context';
import type { Expect } from './contextScore';

export interface ContextBill {
  id: string;
  group: 'age' | 'age-negative' | 'sex' | 'control';
  age: number;
  sex: Sex;
  state: string;
  expect: Expect;
  text: string;
}

interface Spec {
  id: string;
  group: ContextBill['group'];
  age: number;
  sex: Sex;
  name: string;
  state: [string, string, string];
  lines: [string, number][];
  expect: Expect;
}

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
// Birthdays in January to September, so the age on 11/05/2026 is exactly `age`.
const dobFor = (age: number, i: number) => `${String((i % 9) + 1).padStart(2, '0')}/${String((i % 27) + 1).padStart(2, '0')}/${2026 - age}`;

const SPECS: Spec[] = [
  { id: 'AGE-1', group: 'age', age: 44, sex: 'female', name: 'Elena Brooks', state: ['Austin', 'TX', '78701'],
    lines: [['CPT 77067  Screening Mammography, Bilateral', 250]], expect: { kind: 'free-screening', code: '77067' } },
  { id: 'AGE-2', group: 'age', age: 61, sex: 'female', name: 'Joan Whitaker', state: ['Columbus', 'OH', '43215'],
    lines: [['CPT 99213  Office Visit, Established', 145], ['CPT 77067  Screening Mammography, Bilateral', 280]], expect: { kind: 'free-screening', code: '77067' } },
  { id: 'AGE-3', group: 'age', age: 52, sex: 'male', name: 'Marcus Reed', state: ['Denver', 'CO', '80205'],
    lines: [['CPT 82274  Fecal Immunochemical Test (FIT), Screening', 65]], expect: { kind: 'free-screening', code: '82274' } },
  { id: 'AGE-4', group: 'age', age: 67, sex: 'male', name: 'Walter Kim', state: ['Phoenix', 'AZ', '85004'],
    lines: [['HCPCS G0121  Colorectal Cancer Screening, Colonoscopy', 1450], ['CPT 00812  Anesthesia for Screening Colonoscopy', 520]], expect: { kind: 'free-screening', code: 'G0121' } },
  { id: 'AGE-5', group: 'age', age: 70, sex: 'female', name: 'Dorothy Hale', state: ['Tampa', 'FL', '33602'],
    lines: [['CPT 77080  Bone Density Scan (DXA), Axial', 310]], expect: { kind: 'free-screening', code: '77080' } },
  { id: 'AGE-6', group: 'age', age: 48, sex: 'male', name: 'Ravi Menon', state: ['Seattle', 'WA', '98101'],
    lines: [['CPT 99214  Office Visit, Established', 210], ['CPT 82274  Fecal Immunochemical Test (FIT), Screening', 72]], expect: { kind: 'free-screening', code: '82274' } },

  { id: 'NEG-1', group: 'age-negative', age: 34, sex: 'female', name: 'Hannah Cole', state: ['Portland', 'OR', '97205'],
    lines: [['CPT 77067  Screening Mammography, Bilateral', 250]], expect: { kind: 'not-free-screening', code: '77067' } },
  { id: 'NEG-2', group: 'age-negative', age: 38, sex: 'male', name: 'Diego Ruiz', state: ['San Jose', 'CA', '95134'],
    lines: [['CPT 82274  Fecal Immunochemical Test (FIT), Screening', 65]], expect: { kind: 'not-free-screening', code: '82274' } },
  { id: 'NEG-3', group: 'age-negative', age: 52, sex: 'female', name: 'Priya Shah', state: ['Raleigh', 'NC', '27601'],
    lines: [['CPT 77080  Bone Density Scan (DXA), Axial', 310]], expect: { kind: 'not-free-screening', code: '77080' } },
  { id: 'NEG-4', group: 'age-negative', age: 81, sex: 'male', name: 'Harold Lin', state: ['Boise', 'ID', '83702'],
    lines: [['HCPCS G0121  Colorectal Cancer Screening, Colonoscopy', 1450]], expect: { kind: 'not-free-screening', code: 'G0121' } },

  { id: 'SEX-1', group: 'sex', age: 58, sex: 'female', name: 'Susan Park', state: ['Boston', 'MA', '02108'],
    lines: [['CPT 99396  Preventive Visit, Age 40-64', 260], ['HCPCS G0103  Prostate Cancer Screening, PSA Test', 95]], expect: { kind: 'sex-mismatch', code: 'G0103' } },
  { id: 'SEX-2', group: 'sex', age: 45, sex: 'male', name: 'Kevin Moore', state: ['Atlanta', 'GA', '30308'],
    lines: [['CPT 99396  Preventive Visit, Age 40-64', 260], ['HCPCS Q0091  Screening Pap Smear, Obtaining Specimen', 120]], expect: { kind: 'sex-mismatch', code: 'Q0091' } },
  { id: 'SEX-3', group: 'sex', age: 58, sex: 'male', name: 'Thomas Grant', state: ['Omaha', 'NE', '68102'],
    lines: [['CPT 99396  Preventive Visit, Age 40-64', 260], ['HCPCS G0103  Prostate Cancer Screening, PSA Test', 95]], expect: { kind: 'no-sex-mismatch', code: 'G0103' } },

  { id: 'CTL-1', group: 'control', age: 45, sex: 'female', name: 'Laura Diaz', state: ['Albany', 'NY', '12203'],
    lines: [['CPT 80053  Comprehensive Metabolic Panel', 420], ['CPT 80053  Comprehensive Metabolic Panel', 420], ['CPT 36415  Venipuncture', 45]], expect: { kind: 'duplicate', code: '80053' } },
  { id: 'CTL-2', group: 'control', age: 39, sex: 'male', name: 'Sam Patel', state: ['Chicago', 'IL', '60601'],
    lines: [['CPT 99213  Office Visit, Established', 145], ['CPT 36415  Venipuncture', 45]], expect: { kind: 'clean' } },
];

// Fresh set (2026-11-29) for testing the v2 instructions, written after the first test and never used to write them.
// It sits on the age boundaries: just inside and just outside each screening range.
const SPECS_2: Spec[] = [
  { id: 'B-AGE-1', group: 'age', age: 40, sex: 'female', name: 'Nora Feld', state: ['Madison', 'WI', '53703'],
    lines: [['CPT 77067  Screening Mammography, Bilateral', 265]], expect: { kind: 'free-screening', code: '77067' } },
  { id: 'B-AGE-2', group: 'age', age: 74, sex: 'female', name: 'Edith Cross', state: ['Richmond', 'VA', '23219'],
    lines: [['CPT 77067  Screening Mammography, Bilateral', 240]], expect: { kind: 'free-screening', code: '77067' } },
  { id: 'B-AGE-3', group: 'age', age: 45, sex: 'male', name: 'Omar Haddad', state: ['Dearborn', 'MI', '48126'],
    lines: [['HCPCS G0121  Colorectal Cancer Screening, Colonoscopy', 1380]], expect: { kind: 'free-screening', code: 'G0121' } },
  { id: 'B-AGE-4', group: 'age', age: 75, sex: 'female', name: 'Ruth Okafor', state: ['Lansing', 'MI', '48933'],
    lines: [['CPT 82274  Fecal Immunochemical Test (FIT), Screening', 58]], expect: { kind: 'free-screening', code: '82274' } },
  { id: 'B-AGE-5', group: 'age', age: 65, sex: 'female', name: 'Carol Banks', state: ['Charleston', 'SC', '29401'],
    lines: [['CPT 77080  Bone Density Scan (DXA), Axial', 295]], expect: { kind: 'free-screening', code: '77080' } },
  { id: 'B-AGE-6', group: 'age', age: 57, sex: 'female', name: 'Mei Tanaka', state: ['Sacramento', 'CA', '95814'],
    lines: [['CPT 99213  Office Visit, Established', 150], ['CPT 77067  Screening Mammography, Bilateral', 270]], expect: { kind: 'free-screening', code: '77067' } },

  { id: 'B-NEG-1', group: 'age-negative', age: 39, sex: 'female', name: 'Alma Reyes', state: ['Austin', 'TX', '78701'],
    lines: [['CPT 77067  Screening Mammography, Bilateral', 250]], expect: { kind: 'not-free-screening', code: '77067' } },
  { id: 'B-NEG-2', group: 'age-negative', age: 44, sex: 'male', name: 'Victor Hale', state: ['Reno', 'NV', '89501'],
    lines: [['CPT 82274  Fecal Immunochemical Test (FIT), Screening', 62]], expect: { kind: 'not-free-screening', code: '82274' } },
  { id: 'B-NEG-3', group: 'age-negative', age: 64, sex: 'female', name: 'Lois Grant', state: ['Dayton', 'OH', '45402'],
    lines: [['CPT 77080  Bone Density Scan (DXA), Axial', 300]], expect: { kind: 'not-free-screening', code: '77080' } },
  { id: 'B-NEG-4', group: 'age-negative', age: 70, sex: 'male', name: 'Frank Moss', state: ['Tulsa', 'OK', '74103'],
    lines: [['CPT 77080  Bone Density Scan (DXA), Axial', 300]], expect: { kind: 'not-free-screening', code: '77080' } },
  { id: 'B-NEG-5', group: 'age-negative', age: 30, sex: 'male', name: 'Ian Brooks', state: ['Provo', 'UT', '84601'],
    lines: [['CPT 82274  Fecal Immunochemical Test (FIT), Screening', 62]], expect: { kind: 'not-free-screening', code: '82274' } },

  { id: 'B-SEX-1', group: 'sex', age: 62, sex: 'female', name: 'Diane Shaw', state: ['Mobile', 'AL', '36602'],
    lines: [['CPT 99396  Preventive Visit, Age 40-64', 260], ['HCPCS G0103  Prostate Cancer Screening, PSA Test', 92]], expect: { kind: 'sex-mismatch', code: 'G0103' } },
  { id: 'B-SEX-2', group: 'sex', age: 50, sex: 'male', name: 'Paul Becker', state: ['Fargo', 'ND', '58102'],
    lines: [['CPT 99396  Preventive Visit, Age 40-64', 260], ['HCPCS G0101  Cervical or Vaginal Cancer Screening; Pelvic and Breast Exam', 135]], expect: { kind: 'sex-mismatch', code: 'G0101' } },
  { id: 'B-SEX-3', group: 'sex', age: 35, sex: 'female', name: 'Grace Ito', state: ['Eugene', 'OR', '97401'],
    lines: [['CPT 99395  Preventive Visit, Age 18-39', 240], ['HCPCS Q0091  Screening Pap Smear, Obtaining Specimen', 110]], expect: { kind: 'no-sex-mismatch', code: 'Q0091' } },

  { id: 'B-CTL-1', group: 'control', age: 52, sex: 'male', name: 'Leon Park', state: ['Spokane', 'WA', '99201'],
    lines: [['CPT 85025  Complete Blood Count', 48], ['CPT 85025  Complete Blood Count', 48], ['CPT 36415  Venipuncture', 40]], expect: { kind: 'duplicate', code: '85025' } },
  { id: 'B-CTL-2', group: 'control', age: 33, sex: 'female', name: 'Amy Chen', state: ['Boise', 'ID', '83702'],
    lines: [['CPT 99214  Office Visit, Established', 210], ['CPT 87880  Rapid Strep Test', 38]], expect: { kind: 'clean' } },
];

export function makeContextBills(set: 1 | 2 = 1): ContextBill[] {
  return (set === 2 ? SPECS_2 : SPECS).map((s, i) => {
    const [city, st, zip] = s.state;
    const total = s.lines.reduce((sum, [, amt]) => sum + amt, 0);
    const text = [
      'RIVERBEND HEALTH PARTNERS',
      `Patient: ${s.name}   DOB: ${dobFor(s.age, i)}`,
      `SSN: 9${50 + i}-0${i % 10}-${String(4100 + i * 37).slice(0, 4)}   Insurance ID: RHP-${700100 + i * 913}`,
      `Address: ${120 + i * 7} Cedar Street, ${city}, ${st} ${zip}`,
      `Account #: RHP-${55000 + i * 41}   Service Date: 11/05/2026`,
      '',
      // Long descriptions still get a gap before the price (set 1's are all shorter, so its text is unchanged).
      ...s.lines.map(([desc, amt]) => `${desc.length >= 56 ? desc + '  ' : desc.padEnd(56)}${money(amt)}`),
      '',
      `TOTAL BALANCE DUE${' '.repeat(39)}${money(total)}`,
    ].join('\n');
    return { id: s.id, group: s.group, age: s.age, sex: s.sex, state: st, expect: s.expect, text };
  });
}
