// Deterministic local detector. Runs on every bill, with or without Gemini Nano,
// so a model miss alone can never leak a detail.
import type { Detection, PiiType } from './types';

const LABELS: [PiiType, string][] = [
  ['PERSON_NAME', 'Patient(?: Name)?|Name|Guarantor|Responsible Party|Subscriber|Customer|Member(?![ \\t]*(?:[Il1]D|#|No\\b|Number))|Account Holder|Policy ?holder|Tenant|Landlord|Lessee|Lessor|Candidate|Applicant|Employee|Borrower|Co-Borrower|Beneficiary|Taxpayer|Client|Recipient|Attn'],
  ['DATE_OF_BIRTH', 'DOB|D\\.O\\.B\\.?|Date [o0]f Birth|Birth ?[Dd]ate'],
  ['SSN', 'SSN|Social Security(?: No\\.?| Number)?'],
  ['INSURANCE_ID', 'Insurance [Il1]D|Member (?:[Il1]D|No\\.?|Number)|Member ?#|Policy (?:[Il1]D|No\\.?|#)|Subscriber [Il1]D|Group (?:[Il1]D|No\\.?|#)|Cardholder [Il1]D|Card(?:holder)? (?:No\\.?|#)'],
  ['ADDRESS', 'Address|Home Address|Mailing Address'],
  ['ACCOUNT_NUMBER', 'Account(?: No\\.?| Number| ?#)?|Acct\\.?(?: ?#)?|MRN|Medical Record(?: No\\.?| Number| ?#)?|Patient ID|Claim (?:No\\.?|Number|ID|#)|Claim ?#|Encounter(?: No\\.?| Number| ID| ?#)?|Visit (?:No\\.?|Number|ID|#)|Invoice (?:No\\.?|Number|#)|Reference (?:No\\.?|Number|#)|Driver\'?s Licen[cs]e(?: No\\.?| Number| ?#)?|Licen[cs]e (?:No\\.?|Number|#)|Rx ?#|Rx (?:No\\.?|Number)|Prescription (?:No\\.?|Number|#)|Accession(?: No\\.?| Number| ?#)?|Specimen (?:[Il1]D|No\\.?|#)'],
  ['PHONE', 'Phone|Tel\\.?|Mobile|Cell|Fax'],
  ['EMAIL', 'E-?mail'],
];

// Labels that are not personal but still end the value before them.
const OTHER_LABELS = 'Claim Date|Billing Date|Statement Date|Service Date|Date of Service|Due Date|Admit Date|Discharge Date|Provider|Physician|Total|Amount Due|Balance';
const STOP = `(?:${LABELS.map(([, l]) => l).join('|')}|${OTHER_LABELS})`;

// A labelled value runs from after "Label:" to the next label, two spaces, a tab, or end of line.
// Nano transcripts collapse column gaps to one space, so the next label is the reliable boundary.
// A colon, a hash, or a dotted leader ("Patient Name ....... Jane Roe") separates a label from its value.
const VALUE = `[ \\t]*(?:[:#]|\\.{3,})[ \\t]*(\\S(?:[^\\n\\t]*?\\S)?)(?=[ \\t]+(?:${STOP})[ \\t]*[:#]|[ ]{2,}|\\t|[ \\t]*$)`;

const PATTERNS: [PiiType, RegExp][] = [
  ['SSN', /\b\d{3}-\d{2}-\d{4}\b/g],
  ['EMAIL', /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g],
  ['PHONE', /(?:\(\d{3}\)\s?|\b\d{3}[-. ])\d{3}[-. ]\d{4}\b/g],
  // US street line: house number, 1-4 capitalised words, a street suffix.
  // Title Case, or all capitals as on scanned pages (no all-caps "CT", which is a scan).
  ['ADDRESS', /(?:\b\d{1,6}(?:[ \n][A-Z][a-z]+\.?){1,4}[ \n](?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Boulevard|Blvd|Court|Ct|Way|Place|Pl|Parkway|Pkwy|Hill|Row|Terrace|Ter|Circle|Cir|Highway|Hwy|Square|Sq|Trail|Trl)\b|\b\d{1,6}(?:[ \n][A-Z]{2,}\.?){1,4}[ \n](?:STREET|ST|AVENUE|AVE|ROAD|RD|LANE|LN|DRIVE|DR|BOULEVARD|BLVD|COURT|WAY|PLACE|PL|PARKWAY|PKWY|HILL|ROW|TERRACE|TER|CIRCLE|CIR|HIGHWAY|HWY|SQUARE|SQ|TRAIL|TRL)\b)\.?(?:,? (?:Apt|Unit|Suite|Ste|#)\.? ?\w+)?/g],
  // City, ST 12345 (a photo reader may break the line after the comma or before the ZIP)
  ['ADDRESS', /\b[A-Z][a-zA-Z.]+(?: [A-Z][a-zA-Z.]+){0,3},[ \t]*\n?[ \t]*[A-Z]{2}[ \t]*\n?[ \t]*\d{5}(?:-\d{4})?\b/g],
];

// Without a colon ("Patient Acct PT304111", "Group # GRP-1"), take only the next word, and only if it has a digit,
// so a label inside a sentence never swallows the rest of it.
const BARE_VALUE = `[ \\t]+([A-Za-z-]*\\d[\\w./-]*)(?=[\\s,.;]|$)`;

// A priced line ("CPT 99285 ... $2,450.00") is a charge. Nothing on it is personal, so the rules never look there.
// Only a line that starts with a billing code counts: a one-line transcript of a whole page also ends in a price.
const CHARGE_LINE = /^\s*(?:(?:CPT|HCPCS|NDC|RX|REV|HC|CDT):?\s*[A-Z]?[\d-]{4,}|D\d{4})\b[^\n]*\$[\d,]+\.\d{2}\s*$/i;

// A page transcribed as one long line has no line ends to stop a labelled value, so a value also stops before a
// billing code or a price, and a birth date is only the date itself (scanner l/I/O for 1/0 allowed).
const BEFORE_CHARGE = /\s(?:CPT|HCPCS|NDC|RX|REV)\s|\s?\$\s?\d/;
const DATE_TOKEN = /[\dlIoO]{1,2}\/[\dlIoO]{1,2}\/[\dlIoO]{4}/;
function trimValue(type: PiiType, raw: string): string {
  const cut = raw.search(BEFORE_CHARGE);
  const v = (cut === -1 ? raw : raw.slice(0, cut)).trim();
  if (type === 'DATE_OF_BIRTH') return v.match(DATE_TOKEN)?.[0] ?? v;
  return v;
}
// "Dear Priya Natarajan," or "Dear Mr. Bell,": the person a letter is written to. A greeting to an office or a
// role ("Dear Billing Department", "Dear Sir or Madam") is not a person.
const DEAR_NAME = /^[ \t]*Dear (?:(?:Mr|Mrs|Ms|Mx|Dr)\.? )?((?!(?:Sir|Madam|Billing|Claims|Hiring|Valued|Customer|Patient|Member|Team|Colleague|Friend)\b)[A-Z][A-Za-z'.-]+(?: (?!(?:Department|Office|Team|Committee|Manager|or)\b)[A-Z][A-Za-z'.-]+){0,3}),/gm;

const HEADED_NAME = /^[ \t]*(?:BILL TO|PATIENT|GUARANTOR|RESPONSIBLE PARTY)[ \t]*:?[ \t]*\n[ \t]*([A-Z][A-Za-z'.-]+(?: [A-Z][A-Za-z'.-]+){1,3})[ \t]*$/gm;

export function findByRules(text: string): Detection[] {
  const found: Detection[] = [];
  const lineAt = (index: number) => {
    const start = text.lastIndexOf('\n', index) + 1;
    const end = text.indexOf('\n', index);
    return text.slice(start, end === -1 ? undefined : end);
  };
  const charge = (index: number) => CHARGE_LINE.test(lineAt(index));
  for (const [type, label] of LABELS) {
    const re = new RegExp(`(?:^|[ \\t]+|\\|[ \\t]*)(?:${label})(?:${VALUE}|${BARE_VALUE})`, 'gim');
    for (const m of text.matchAll(re)) {
      if (charge(m.index ?? 0)) continue;
      const value = trimValue(type, m[1] ?? m[2]);
      if (value) found.push({ type, value, source: 'rules' });
    }
  }
  // A name alone on the line under a "BILL TO" / "PATIENT" heading, with no label of its own.
  for (const m of text.matchAll(HEADED_NAME)) found.push({ type: 'PERSON_NAME', value: m[1], source: 'rules' });
  for (const m of text.matchAll(DEAR_NAME)) found.push({ type: 'PERSON_NAME', value: m[1], source: 'rules' });
  for (const [type, re] of PATTERNS) {
    for (const m of text.matchAll(re)) found.push({ type, value: m[0], source: 'rules' });
  }
  return found;
}
