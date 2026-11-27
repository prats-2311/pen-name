// Deterministic local detector. Runs on every bill, with or without Gemini Nano,
// so a model miss alone can never leak a detail.
import type { Detection, PiiType } from './types';

const LABELS: [PiiType, string][] = [
  ['PERSON_NAME', 'Patient(?: Name)?|Name|Guarantor|Responsible Party|Subscriber'],
  ['DATE_OF_BIRTH', 'DOB|D\\.O\\.B\\.?|Date of Birth|Birth ?Date'],
  ['SSN', 'SSN|Social Security(?: No\\.?| Number)?'],
  ['INSURANCE_ID', 'Insurance ID|Member ID|Policy (?:ID|No\\.?|#)|Subscriber ID|Group (?:ID|No\\.?|#)'],
  ['ADDRESS', 'Address|Home Address|Mailing Address'],
  ['ACCOUNT_NUMBER', 'Account(?: No\\.?| Number| ?#)?|Acct\\.?(?: ?#)?|MRN|Medical Record(?: No\\.?| Number| ?#)?|Patient ID'],
  ['PHONE', 'Phone|Tel\\.?|Mobile|Cell'],
  ['EMAIL', 'E-?mail'],
];

// A labelled value runs from after "Label:" to two spaces, a tab, or end of line.
const VALUE = '[ \\t]*[:#][ \\t]*(\\S(?:[^\\n\\t]*?\\S)?)(?=[ ]{2,}|\\t|[ \\t]*$)';

const PATTERNS: [PiiType, RegExp][] = [
  ['SSN', /\b\d{3}-\d{2}-\d{4}\b/g],
  ['EMAIL', /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g],
  ['PHONE', /(?:\(\d{3}\)\s?|\b\d{3}[-. ])\d{3}[-. ]\d{4}\b/g],
];

export function findByRules(text: string): Detection[] {
  const found: Detection[] = [];
  for (const [type, label] of LABELS) {
    const re = new RegExp(`(?:^|[ \\t]{2,}|\\t|\\|[ \\t]*)(?:${label})${VALUE}`, 'gim');
    for (const m of text.matchAll(re)) found.push({ type, value: m[1], source: 'rules' });
  }
  for (const [type, re] of PATTERNS) {
    for (const m of text.matchAll(re)) found.push({ type, value: m[0], source: 'rules' });
  }
  return found;
}
