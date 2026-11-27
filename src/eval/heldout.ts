// Held-out set, written before any engine change was tested against it. New people, streets and
// three layouts the rules were never designed around:
//   F "BILL TO" block with apartment numbers, labels without colons
//   G dotted leaders ("Patient Name ........ Jane Roe")
//   H details inside a sentence
import type { EvalBill } from './bills';

const PEOPLE: [string, string, string, string][] = [
  ['Imani Brooks', '02/09/1984', '58 Larch Road Apt 4B', 'Salem, OR 97301'],
  ['Felix Romero', '07/23/1970', '1907 Juniper Terrace', 'Reno, NV 89501'],
  ['Sofia Marchetti', '12/01/1995', '402 Quarry Trail Unit 12', 'Bozeman, MT 59715'],
  ['Arjun Malhotra', '03/30/1978', '66 Beacon Street', 'Hartford, CT 06103'],
  ['Leah Goldberg', '09/17/1961', '230 Magnolia Circle', 'Savannah, GA 31401'],
  ['Mateo Silva', '05/04/1999', '7 Ridge Way', 'Flagstaff, AZ 86001'],
  ['Chloe Anderson', '11/11/1982', '1845 Prairie Drive', 'Wichita, KS 67202'],
  ['Yusuf Karim', '01/19/1967', '39 Harbor Place Apt 7', 'Portland, ME 04101'],
  ['Tessa Morgan', '08/26/1991', '512 Cypress Avenue', 'Baton Rouge, LA 70801'],
  ['Hugo Lindqvist', '04/14/1974', '90 Aspen Court', 'Fargo, ND 58102'],
  ['Naomi Clarke', '06/02/1988', '1201 Orchard Lane', 'Lansing, MI 48933'],
  ['Diego Navarro', '10/31/1965', '44 Mesa Boulevard', 'Santa Fe, NM 87501'],
  ['Ruth Abernathy', '03/03/1957', '8 Heather Row', 'Charleston, WV 25301'],
  ['Kofi Mensah', '07/12/1993', '310 Liberty Square', 'Richmond, VA 23219'],
  ['Freya Holm', '12/24/1980', '75 Glacier Highway', 'Juneau, AK 99801'],
];

const CHARGES: [string, string, number][] = [
  ['CPT 99283', 'Emergency Dept Visit, Level 3', 890],
  ['CPT 74177', 'CT Abdomen and Pelvis with Contrast', 3200],
  ['CPT 81001', 'Urinalysis with Microscopy', 85],
  ['CPT 96374', 'IV Push, Single Drug', 410],
  ['HCPCS J2405', 'Ondansetron Injection 1mg', 60],
  ['CPT 29125', 'Short Arm Splint Application', 380],
];

const fmt = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;

export function makeHeldoutBills(): EvalBill[] {
  return PEOPLE.map(([name, dob, street, city], i) => {
    const layout = (['F', 'G', 'H'] as const)[i % 3];
    const n = i + 1;
    const ssn = `9${String(40 + n)}-${String(60 + n)}-${String(7000 + n * 53)}`;
    const ins = `MEM${String(50000000 + n * 2345671).slice(0, 9)}`;
    const acct = `PT${300000 + n * 4111}`;
    const phone = `${500 + n}-555-01${String(30 + n)}`;
    const picks = [0, 1, 2].map((k) => CHARGES[(i + k * 2) % CHARGES.length]);
    const duplicate = i % 4 === 2;
    const lines = picks.map(([code, desc, amt]) => ({ code, desc, amt }));
    if (duplicate) lines.push({ ...lines[0] });
    const sum = lines.reduce((s, l) => s + l.amt, 0);
    const totalMismatch = i % 5 === 3;
    const chargeLines = lines.map((l) => `${l.code} ${l.desc} ${fmt(l.amt)}`);
    const totalLine = `AMOUNT DUE ${fmt(totalMismatch ? sum + 120 : sum)}`;
    const pii: EvalBill['pii'] = [
      { type: 'PERSON_NAME', value: name },
      { type: 'DATE_OF_BIRTH', value: dob },
      { type: 'SSN', value: ssn },
      { type: 'INSURANCE_ID', value: ins },
      { type: 'ADDRESS', value: street },
      { type: 'ADDRESS', value: city },
      { type: 'ACCOUNT_NUMBER', value: acct },
      { type: 'PHONE', value: phone },
    ];
    let header: string[];
    if (layout === 'F') {
      header = ['BILL TO', name, street, city, '', `Patient DOB ${dob}   SSN ${ssn}`, `Member # ${ins}   Patient Acct ${acct}`, `Contact ${phone}`];
    } else if (layout === 'G') {
      header = [`Patient Name ........ ${name}`, `Birth Date .......... ${dob}`, `Soc. Sec. # ......... ${ssn}`, `Plan Member ID ...... ${ins}`, `Mailing ............. ${street}, ${city}`, `Account ............. ${acct}`, `Daytime Phone ....... ${phone}`];
    } else {
      header = [
        `This statement is for ${name}, born ${dob}, who lives at ${street}, ${city}.`,
        `Our records list social security number ${ssn} and member ID ${ins}.`,
        `Please reference account ${acct} or call us from ${phone}.`,
      ];
    }
    const text = ['RIVERBEND HEALTH PARTNERS', ...header, '', ...chargeLines, '', totalLine].join('\n');
    return { id: `HOLD-${String(n).padStart(2, '0')}`, layout: layout as EvalBill['layout'], text, pii, planted: { duplicate, totalMismatch }, chargeLines };
  });
}
