// Second held-out set (2026-11-29), written before any engine was run on it. Four document types the rules were
// never designed around, three bills each:
//   P pharmacy receipt: Rx numbers, pharmacy card fields (BIN/PCN), NDC drug lines that must stay visible
//   T dental bill: a second person (the subscriber), CDT codes
//   S scanned EOB: OCR noise ("Member lD", spaced digits), capitals, claim numbers
//   L lab report: reversed names ("BROOKS, IMANI"), accession and specimen IDs
// All people are fictional: SSNs start with 9, phones use 555-01xx, emails use example.com.
import type { EvalBill } from './bills';

const fmt = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;

interface Person { name: string; dob: string; street: string; city: string; phone: string }
const PEOPLE: Person[] = [
  { name: 'Odessa Quinlan', dob: '05/14/1958', street: '311 Fernwood Avenue', city: 'Duluth, MN 55802', phone: '(218) 555-0161' },
  { name: 'Bram Okonkwo', dob: '10/02/1986', street: '27 Saltmarsh Lane', city: 'Wilmington, NC 28401', phone: '(910) 555-0162' },
  { name: 'Ines Carvalho', dob: '01/29/1979', street: '1650 Juniper Ridge Road', city: 'Missoula, MT 59801', phone: '(406) 555-0163' },
  { name: 'Theo Achterberg', dob: '07/08/1990', street: '88 Kingfisher Court', city: 'Ann Arbor, MI 48104', phone: '(734) 555-0164' },
  { name: 'Marisol Duarte', dob: '03/21/1972', street: '402 Bluebonnet Drive', city: 'El Paso, TX 79901', phone: '(915) 555-0165' },
  { name: 'Callum Reyes', dob: '12/05/2012', street: '19 Pinecrest Way', city: 'Provo, UT 84601', phone: '(801) 555-0166' },
  { name: 'Wendell Hart', dob: '09/16/1949', street: '5 Lighthouse Point', city: 'Mystic, CT 06355', phone: '(860) 555-0167' },
  { name: 'Anika Sorensen', dob: '06/30/1983', street: '742 Willow Bend Road', city: 'Lincoln, NE 68508', phone: '(402) 555-0168' },
  { name: 'Rafael Ibarra', dob: '02/11/1966', street: '1200 Mesquite Street', city: 'Tucson, AZ 85701', phone: '(520) 555-0169' },
  { name: 'Greta Lindahl', dob: '11/23/1995', street: '63 Birchwood Terrace', city: 'Burlington, VT 05401', phone: '(802) 555-0170' },
  { name: 'Jonah Whitfield', dob: '04/04/1961', street: '930 Riverside Drive', city: 'Spokane, WA 99201', phone: '(509) 555-0171' },
  { name: 'Priya Venkat', dob: '08/19/1988', street: '25 Laurel Hill Road', city: 'Edison, NJ 08817', phone: '(732) 555-0172' },
];
const SUBSCRIBERS = ['Gloria Reyes', 'Henrik Lindahl', 'Samuel Ibarra'];

export function makeHeldout2Bills(): EvalBill[] {
  return PEOPLE.map((p, i) => {
    const layout = (['P', 'T', 'S', 'L'] as const)[i % 4];
    const n = i + 1;
    const ssn = `9${60 + n}-${String(10 + n).padStart(2, '0')}-${String(3300 + n * 71)}`;
    const ins = `XQ${7100000 + n * 30517}`;
    const id = `${layout}${String(n).padStart(2, '0')}`;
    let header: string[] = [];
    let lines: { text: string; amt: number }[] = [];
    let pii: EvalBill['pii'] = [];
    const [first, last] = p.name.split(' ');

    if (layout === 'P') {
      const rx = `RX${8800000 + n * 1373}`;
      header = [
        'WALGROVE PHARMACY #4412   1900 MAIN ST',
        `Customer: ${p.name}   Birthdate: ${p.dob}`,
        `${p.street}, ${p.city}   Ph ${p.phone}`,
        `Rx#: ${rx}   Prescriber: Dr. A. Lindgren`,
        `BIN 610014   PCN MEDDPRIME   Cardholder ID ${ins}`,
      ];
      lines = [
        { text: 'NDC 00093-7146-56 Atorvastatin 20mg Tab #30', amt: 45 },
        { text: 'NDC 00378-0208-01 Metformin 500mg Tab #60', amt: 18 },
        { text: 'Dispensing Fee', amt: 12 },
      ];
      pii = [
        { type: 'PERSON_NAME', value: p.name }, { type: 'DATE_OF_BIRTH', value: p.dob },
        { type: 'ADDRESS', value: p.street }, { type: 'ADDRESS', value: p.city }, { type: 'PHONE', value: p.phone },
        { type: 'ACCOUNT_NUMBER', value: rx }, { type: 'INSURANCE_ID', value: ins },
      ];
    } else if (layout === 'T') {
      const sub = SUBSCRIBERS[Math.floor(i / 4)];
      const group = `GRP-${40210 + n}`;
      header = [
        'BRIGHTSMILE FAMILY DENTAL',
        `Patient: ${p.name}   DOB ${p.dob}`,
        `Subscriber: ${sub} (parent/spouse)   Subscriber ID ${ins}   Group # ${group}`,
        `Home: ${p.street}, ${p.city}`,
        `Mobile ${p.phone}   Email ${first.toLowerCase()}.${last.toLowerCase()}@example.com`,
      ];
      lines = [
        { text: 'D0120 Periodic Oral Evaluation', amt: 65 },
        { text: 'D1110 Prophylaxis, Adult', amt: 110 },
        { text: 'D0274 Bitewings, Four Films', amt: 85 },
      ];
      pii = [
        { type: 'PERSON_NAME', value: p.name }, { type: 'PERSON_NAME', value: sub }, { type: 'DATE_OF_BIRTH', value: p.dob },
        { type: 'INSURANCE_ID', value: ins }, { type: 'INSURANCE_ID', value: group },
        { type: 'ADDRESS', value: p.street }, { type: 'ADDRESS', value: p.city }, { type: 'PHONE', value: p.phone },
        { type: 'EMAIL', value: `${first.toLowerCase()}.${last.toLowerCase()}@example.com` },
      ];
    } else if (layout === 'S') {
      // A scanned page: capitals, O read as 0, I read as l, digits spaced by the scanner.
      const upper = p.name.toUpperCase();
      const spacedIns = `${ins.slice(0, 4)} ${ins.slice(4, 7)} ${ins.slice(7)}`;
      const claim = `${2026}${110000 + n * 37}`;
      const noisyDob = p.dob.replace(/1/g, 'l');
      header = [
        'EXPLANATI0N 0F BENEFITS — THIS IS N0T A BILL',
        `MEMBER: ${upper}`,
        `Member lD: ${spacedIns}   Date 0f Birth: ${noisyDob}`,
        `${p.street.toUpperCase()}`,
        `${p.city.toUpperCase()}`,
        `Claim Number ${claim}   SSN on file: ${ssn}`,
      ];
      lines = [
        { text: 'CPT 99214 Office Visit, Established Billed', amt: 210 },
        { text: 'CPT 85025 Complete Blood Count Billed', amt: 48 },
      ];
      pii = [
        { type: 'PERSON_NAME', value: upper }, { type: 'INSURANCE_ID', value: spacedIns }, { type: 'DATE_OF_BIRTH', value: noisyDob },
        { type: 'ADDRESS', value: p.street.toUpperCase() }, { type: 'ADDRESS', value: p.city.toUpperCase() },
        { type: 'ACCOUNT_NUMBER', value: claim }, { type: 'SSN', value: ssn },
      ];
    } else {
      const reversed = `${last.toUpperCase()}, ${first.toUpperCase()}`;
      const accession = `ACC-${5520000 + n * 211}`;
      const specimen = `SP${90100 + n * 7}`;
      header = [
        'SUMMIT DIAGNOSTIC LABORATORIES',
        `Patient: ${reversed}   DOB: ${p.dob}   Sex: see chart`,
        `Accession #: ${accession}   Specimen ID: ${specimen}`,
        `Patient Address: ${p.street}, ${p.city}`,
        `Callback: ${p.phone}   Ordering: Dr. R. Okafor`,
      ];
      lines = [
        { text: 'CPT 80061 Lipid Panel', amt: 95 },
        { text: 'CPT 83036 Hemoglobin A1c', amt: 62 },
        { text: 'CPT 36415 Venipuncture', amt: 25 },
      ];
      pii = [
        { type: 'PERSON_NAME', value: reversed }, { type: 'DATE_OF_BIRTH', value: p.dob },
        { type: 'ACCOUNT_NUMBER', value: accession }, { type: 'ACCOUNT_NUMBER', value: specimen },
        { type: 'ADDRESS', value: p.street }, { type: 'ADDRESS', value: p.city }, { type: 'PHONE', value: p.phone },
      ];
    }

    const duplicate = i % 5 === 1;
    if (duplicate) lines.push({ ...lines[0] });
    const sum = lines.reduce((s, l) => s + l.amt, 0);
    const totalMismatch = i % 6 === 4;
    const chargeLines = lines.map((l) => `${l.text} ${fmt(l.amt)}`);
    const total = `${layout === 'S' ? 'YOU MAY OWE' : 'TOTAL DUE'} ${fmt(totalMismatch ? sum + 75 : sum)}`;
    const text = [...header, '', ...chargeLines, '', total].join('\n');
    return { id: `H2-${id}`, layout, text, pii, planted: { duplicate, totalMismatch }, chargeLines };
  });
}
