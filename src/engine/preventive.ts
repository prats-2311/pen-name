// On-device check: screenings that are usually free in-network at the patient's age.
// Uses age. Sex is never assumed; only when the person shares it is a screening recommended for the other sex skipped. Sources, checked 2026-11-28:
//  - USPSTF breast cancer screening (2024): every other year, ages 40-74
//  - USPSTF colorectal cancer screening: ages 45-75
//  - HealthCare.gov preventive care: mammograms from 40; bone density for women 65+; no copay in-network on
//    Marketplace and many other plans
import { parseCharges } from './billChecks';
import type { Sex } from './context';
import type { Finding } from './types';

interface Rule {
  codes: string[];
  name: string;
  min: number;
  max?: number;
  who: string;
  source: string;
  /** Recommended for this sex only; skipped when the person shared a different one. */
  onlyFor?: Sex;
}

const RULES: Rule[] = [
  { codes: ['CPT 77067'], name: 'screening mammogram', min: 40, who: 'people aged 40 and over who are recommended breast cancer screening', source: 'HealthCare.gov; USPSTF 2024' },
  { codes: ['HCPCS G0121', 'CPT 81528', 'CPT 82274'], name: 'colorectal cancer screening', min: 45, max: 75, who: 'adults aged 45 to 75', source: 'USPSTF; HealthCare.gov' },
  { codes: ['CPT 77080'], name: 'bone density screening', min: 65, who: 'women aged 65 and over', source: 'HealthCare.gov', onlyFor: 'female' },
];

export function checkPreventive(text: string, age: number | undefined, sex?: Sex): Finding[] {
  if (age === undefined) return [];
  return parseCharges(text).flatMap((c) => {
    const rule = RULES.find((r) => r.codes.includes(c.code));
    if (!rule || age < rule.min || (rule.max !== undefined && age > rule.max)) return [];
    if (rule.onlyFor && sex && sex !== rule.onlyFor) return [];
    return [{
      line: c.line,
      issue: 'Possibly free preventive care',
      reason: `This looks like a ${rule.name}. For ${rule.who}, it is usually covered with no copay when the provider is in your network (${rule.source}). If you were charged for it, ask your insurer and the billing office why.`,
      amount: c.amount,
      confidence: 'medium' as const,
      source: 'device' as const,
    }];
  });
}
