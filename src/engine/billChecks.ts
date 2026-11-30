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

// CPT/HCPCS/RX/revenue codes, NDC drug numbers (00093-7146-56) and dental CDT codes (D0120, with or without "CDT").
const CHARGE = /^\s*((?:CPT|HCPCS|RX|HC|REV):?\s*[A-Z]?\d{3,5}[A-Z]?|NDC\s*\d{4,5}-\d{3,4}-\d{1,2}|(?:CDT\s*)?D\d{4})\s+(.+?)\s+\$\s?([\d,]+\.\d{2})\s*$/i;
// A priced line with no code ("Dispensing Fee $12.00") still counts toward the total. Payments, adjustments and what
// the patient owes are not charges.
const FEE = /^\s*([A-Za-z][A-Za-z ,&/-]{2,40}?)\s+\$\s?([\d,]+\.\d{2})\s*$/;
const NOT_A_CHARGE = /paid|payment|adjust|allowed|insurance|credit|balance|owe|total|amount due|discount|deductible|copay|coinsurance/i;
const TOTAL = /^\s*(?:TOTAL(?: BALANCE)?(?: DUE)?|BALANCE DUE|AMOUNT DUE|TOTAL CHARGES)\b.*?\$\s?([\d,]+\.\d{2})\s*$/im;

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (s: string) => Number(s.replace(/,/g, ''));

export function parseCharges(text: string): Charge[] {
  return text.split('\n').flatMap((raw) => {
    const m = raw.match(CHARGE);
    if (!m) return [];
    return [{ line: raw.trim().replace(/\s+/g, ' '), code: m[1].replace(/^([A-Z]+)(?::\s*|\s+)/i, '$1 ').replace(/\s+/g, ' ').trim().toUpperCase(), description: m[2], amount: num(m[3]) }];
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
    const fees = text.split('\n').flatMap((raw) => {
      const m = raw.match(FEE);
      return m && !CHARGE.test(raw) && !NOT_A_CHARGE.test(m[1]) ? [num(m[2])] : [];
    });
    const sum = charges.reduce((s, c) => s + c.amount, 0) + fees.reduce((s, x) => s + x, 0);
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

// Gemini's amount is its estimate of the overcharge; the card and the total show what the line actually bills,
// so a line with exactly one price uses that price.
function billedAmount(f: Finding): Finding {
  const prices = [...f.line.matchAll(/\$\s?([\d,]+\.\d{2})/g)];
  return prices.length === 1 ? { ...f, amount: num(prices[0][1]) } : f;
}

export function mergeFindings(device: Finding[], cloud: Finding[]): Finding[] {
  const taken = new Set(device.map((f) => key(f.line)));
  return [...device, ...cloud.filter((f) => !taken.has(key(f.line))).map(billedAmount)];
}
