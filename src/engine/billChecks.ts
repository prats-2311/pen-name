// Deterministic checks that run on the device, before and regardless of the cloud:
// codes billed more than once, and a total that doesn't match the charges.
// They need no personal details, and they never miss what an LLM sometimes misses.
import type { Finding } from './types';

export interface Charge {
  line: string;
  code: string;
  description: string;
  amount: number;
}

const CHARGE = /^\s*((?:CPT|HCPCS|RX|HC|REV|NDC)\s*[A-Z]?\d{3,5}[A-Z]?)\s+(.+?)\s+\$\s?([\d,]+\.\d{2})\s*$/i;
const TOTAL = /^\s*(?:TOTAL(?: BALANCE)?(?: DUE)?|BALANCE DUE|AMOUNT DUE|TOTAL CHARGES)\b.*?\$\s?([\d,]+\.\d{2})\s*$/im;

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (s: string) => Number(s.replace(/,/g, ''));

export function parseCharges(text: string): Charge[] {
  return text.split('\n').flatMap((raw) => {
    const m = raw.match(CHARGE);
    if (!m) return [];
    return [{ line: raw.trim().replace(/\s+/g, ' '), code: m[1].replace(/\s+/g, ' ').toUpperCase(), description: m[2], amount: num(m[3]) }];
  });
}

export function checkBill(text: string): Finding[] {
  const charges = parseCharges(text);
  const findings: Finding[] = [];
  const seen = new Map<string, Charge>();
  for (const c of charges) {
    const first = seen.get(c.code);
    if (!first) {
      seen.set(c.code, c);
      continue;
    }
    findings.push({
      line: c.line,
      issue: 'Same code billed twice',
      reason: `${c.code} also appears on the line "${first.line}". Sometimes this is a separate doctor's fee, but it is worth asking the billing office to confirm it is not a duplicate.`,
      amount: c.amount,
      confidence: 'medium',
      source: 'device',
    });
  }
  const total = text.match(TOTAL);
  if (total && charges.length) {
    const stated = num(total[1]);
    const sum = charges.reduce((s, c) => s + c.amount, 0);
    if (Math.abs(stated - sum) > 0.5) {
      findings.push({
        line: total[0].trim().replace(/\s+/g, ' '),
        issue: 'Total does not match the charges',
        reason: `The bill says ${money(stated)}, but the listed charges add up to ${money(sum)}.`,
        amount: Math.max(0, Math.round((stated - sum) * 100) / 100),
        confidence: 'high',
        source: 'device',
      });
    }
  }
  return findings;
}

const key = (line: string) => line.replace(/\s+/g, ' ').trim().toLowerCase();

export function mergeFindings(device: Finding[], cloud: Finding[]): Finding[] {
  const taken = new Set(device.map((f) => key(f.line)));
  return [...device, ...cloud.filter((f) => !taken.has(key(f.line)))];
}
