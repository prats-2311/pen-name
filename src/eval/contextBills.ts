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

export function makeContextBills(): ContextBill[] {
  return SPECS.map((s, i) => {
    const [city, st, zip] = s.state;
    const total = s.lines.reduce((sum, [, amt]) => sum + amt, 0);
    const text = [
      'RIVERBEND HEALTH PARTNERS',
      `Patient: ${s.name}   DOB: ${dobFor(s.age, i)}`,
      `SSN: 9${50 + i}-0${i % 10}-${String(4100 + i * 37).slice(0, 4)}   Insurance ID: RHP-${700100 + i * 913}`,
      `Address: ${120 + i * 7} Cedar Street, ${city}, ${st} ${zip}`,
      `Account #: RHP-${55000 + i * 41}   Service Date: 11/05/2026`,
      '',
      ...s.lines.map(([desc, amt]) => `${desc.padEnd(56)}${money(amt)}`),
      '',
      `TOTAL BALANCE DUE${' '.repeat(39)}${money(total)}`,
    ].join('\n');
    return { id: s.id, group: s.group, age: s.age, sex: s.sex, state: st, expect: s.expect, text };
  });
}
