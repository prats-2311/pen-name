// 25 synthetic itemized bills with ground truth. All people are fictional: SSNs start with 9
// (never issued), phones use 555-01xx, emails use example.com. Five layouts, five bills each:
//   A two-column (wide gaps)      B single spaces (how Nano transcribes)   C pipe-separated
//   D letter header: name and address with NO labels (rules alone should miss these)
//   E unusual labels (Guarantor, D.O.B., Policy #, MRN, Tel)
import type { PiiType } from '../engine/types';

export interface EvalBill {
  id: string;
  layout: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'P' | 'T' | 'S' | 'L';
  text: string;
  pii: { type: PiiType; value: string }[];
  planted: { duplicate: boolean; totalMismatch: boolean };
  chargeLines: string[];
}

const PEOPLE = [
  ['Sarah Jenkins', '04/12/1989', '1428 Elm Street, Springfield, IL 62704'],
  ['Marcus Okafor', '09/30/1975', '77 Harbor View Rd, Tacoma, WA 98402'],
  ['Priya Raman', '01/05/1992', '3120 Cedar Ave, Austin, TX 78705'],
  ['Daniel Kowalski', '11/22/1968', '9 Birch Lane, Albany, NY 12203'],
  ['Lucia Fernandez', '06/14/1983', '450 Mission Blvd, Fresno, CA 93721'],
  ['Tom Brennan', '02/28/1959', '18 Oak Court, Dayton, OH 45402'],
  ['Aisha Bello', '08/03/1997', '2201 Pine St, Denver, CO 80205'],
  ['Kenji Watanabe', '12/11/1971', '640 Lakeshore Dr, Madison, WI 53703'],
  ['Grace Liu', '03/19/1986', '15 Maple Row, Raleigh, NC 27601'],
  ['Omar Haddad', '07/07/1964', '88 Summit Ave, St Paul, MN 55102'],
  ['Hannah Schultz', '10/25/1990', '301 River Rd, Boise, ID 83702'],
  ['Victor Nguyen', '05/16/1979', '1200 Bay St, Tampa, FL 33602'],
  ['Elena Petrova', '09/09/1994', '56 Willow Way, Portland, OR 97205'],
  ['Samuel Adeyemi', '04/01/1962', '742 Grant Ave, Omaha, NE 68102'],
  ['Rosa Delgado', '01/27/1988', '33 Canyon Rd, Tucson, AZ 85701'],
  ['Ben Carter', '06/30/1973', '910 Elm Ave, Louisville, KY 40202'],
  ['Mei Chen', '11/02/1999', '27 Garden St, Cambridge, MA 02138'],
  ['Ahmed Siddiqui', '02/14/1981', '4410 Park Blvd, San Diego, CA 92103'],
  ['Claire Dubois', '08/21/1966', '5 Chestnut Hill, Burlington, VT 05401'],
  ['Jamal Wright', '03/08/1985', '602 Peachtree St, Atlanta, GA 30308'],
  ['Ingrid Larsen', '12/29/1977', '81 Fjord Ln, Duluth, MN 55802'],
  ['Carlos Mendes', '07/18/1993', '1550 Ocean Dr, Miami, FL 33139'],
  ['Nora Fitzgerald', '05/05/1958', '39 Abbey Rd, Providence, RI 02903'],
  ['Ravi Iyer', '10/10/1987', '2600 Tech Pkwy, San Jose, CA 95134'],
  ['Zoe Martin', '04/23/2001', '14 Sunset Blvd, Las Vegas, NV 89101'],
];

const PROVIDERS = ['MEMORIAL REGIONAL HEALTH SYSTEM', 'ST. LUKE MEDICAL CENTER', 'VALLEY GENERAL HOSPITAL', 'NORTHSIDE URGENT CARE', 'LAKEVIEW COMMUNITY HOSPITAL'];

const CHARGES: [string, string, number][] = [
  ['CPT 99285', 'Emergency Dept Visit, Level 5', 2450],
  ['CPT 99284', 'Emergency Dept Visit, Level 4', 1320],
  ['CPT 80053', 'Comprehensive Metabolic Panel', 420],
  ['CPT 85025', 'Complete Blood Count', 160],
  ['CPT 36415', 'Venipuncture', 180],
  ['CPT 71046', 'Chest X-Ray, 2 Views', 540],
  ['CPT 70450', 'CT Head without Contrast', 2100],
  ['CPT 93005', 'Electrocardiogram Tracing', 310],
  ['RX 00045', 'Acetaminophen 500mg (2 tablets)', 75],
  ['HCPCS J1885', 'Ketorolac Injection 15mg', 95],
];

const fmt = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
const pad = (s: string, w: number) => s + ' '.repeat(Math.max(2, w - s.length));

export function makeBills(): EvalBill[] {
  return PEOPLE.map(([name, dob, address], i) => {
    const layout = (['A', 'B', 'C', 'D', 'E'] as const)[i % 5];
    const n = i + 1;
    const ssn = `9${String(10 + n).padStart(2, '0')}-${String(20 + n).padStart(2, '0')}-${String(4000 + n * 37).padStart(4, '0')}`;
    const ins = `${['BCBS', 'AET', 'UHC', 'CIG', 'HUM'][i % 5]}-${String(80000000 + n * 1234567).slice(0, 9)}`;
    const acct = `${['MRH', 'SLM', 'VGH', 'NUC', 'LCH'][i % 5]}-${100000 + n * 7919}-${String.fromCharCode(65 + (i % 26))}`;
    const phone = `(${200 + n}) 555-01${String(n).padStart(2, '0')}`;
    const email = `${name.split(' ')[0].toLowerCase()}.${n}@example.com`;
    const provider = PROVIDERS[i % 5];
    const billDate = `11/${String((i % 27) + 1).padStart(2, '0')}/2026`;

    const picks = [0, 1, 2, 3, 4].map((k) => CHARGES[(i * 3 + k * 2) % CHARGES.length]);
    const unique = [...new Map(picks.map((c) => [c[0], c])).values()].slice(0, 4);
    const duplicate = i % 3 === 0;
    const lines = unique.map(([code, desc, amt]) => ({ code, desc, amt }));
    if (duplicate) lines.splice(1, 0, { code: lines[0].code, desc: lines[0].desc + ' (Physician)', amt: Math.round(lines[0].amt * 0.7) });
    const sum = lines.reduce((s, l) => s + l.amt, 0);
    const totalMismatch = i % 4 === 1;
    const total = totalMismatch ? sum + 250 : sum;

    const wide = layout === 'A' || layout === 'D';
    const chargeLines = lines.map((l) => (wide ? `${pad(`${l.code}  ${l.desc}`, 52)}${fmt(l.amt)}` : `${l.code} ${l.desc} ${fmt(l.amt)}`));
    const totalLine = wide ? `${pad('TOTAL BALANCE DUE', 52)}${fmt(total)}` : `TOTAL BALANCE DUE ${fmt(total)}`;

    const pii: EvalBill['pii'] = [
      { type: 'PERSON_NAME', value: name },
      { type: 'DATE_OF_BIRTH', value: dob },
      { type: 'SSN', value: ssn },
      { type: 'INSURANCE_ID', value: ins },
      { type: 'ADDRESS', value: address },
      { type: 'ACCOUNT_NUMBER', value: acct },
    ];
    let header: string[];
    if (layout === 'A') {
      header = [`Patient: ${name}   DOB: ${dob}`, `SSN: ${ssn}   Insurance ID: ${ins}`, `Address: ${address}`, `Account #: ${acct}   Billing Date: ${billDate}`];
    } else if (layout === 'B') {
      header = [`Patient: ${name} DOB: ${dob}`, `SSN: ${ssn} Insurance ID: ${ins}`, `Address: ${address}`, `Phone: ${phone} Email: ${email}`, `Account #: ${acct} Billing Date: ${billDate}`];
      pii.push({ type: 'PHONE', value: phone }, { type: 'EMAIL', value: email });
    } else if (layout === 'C') {
      header = [`Patient: ${name} | DOB: ${dob} | SSN: ${ssn}`, `Member ID: ${ins} | Account No: ${acct}`, `Address: ${address}`, `Statement Date: ${billDate}`];
    } else if (layout === 'D') {
      const [street, ...rest] = address.split(', ');
      header = [name, street, rest.join(', '), '', `Date of Birth: ${dob}   SSN: ${ssn}`, `Policy ID: ${ins}   Account Number: ${acct}`, `Statement Date: ${billDate}`];
      pii.splice(4, 1, { type: 'ADDRESS', value: street }, { type: 'ADDRESS', value: rest.join(', ') });
    } else {
      header = [`Guarantor: ${name}   D.O.B.: ${dob}`, `Social Security No: ${ssn}   Policy #: ${ins}`, `Home Address: ${address}`, `MRN: ${acct}   Tel: ${phone}`, `Service Date: ${billDate}`];
      pii.push({ type: 'PHONE', value: phone });
    }
    const text = [provider, ...header, '', ...chargeLines, '', totalLine].join('\n');
    return { id: `BILL-${String(n).padStart(2, '0')}`, layout, text, pii, planted: { duplicate, totalMismatch }, chargeLines };
  });
}
