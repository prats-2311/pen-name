// "Translate, don't just hide": instead of blanking every detail, keep the non-identifying part the
// review can use. Worked out on the device; only what the person switches on is sent, in one visible line.
// Follows the HIPAA Safe Harbor idea: age in years (90 and over grouped), state, never the date or address.
import type { Detection } from './types';

export type Sex = 'female' | 'male' | 'intersex' | 'another';
export interface PatientContext {
  age?: number | '90 or older';
  state?: string;
  sex?: Sex;
  /** Shown on the device so the person can check the age. Never sent: contextLine only uses age, state and sex. */
  ageFrom?: { birthDate: string; onDate: string; onLabel: string };
  /** The person typed the age themselves. */
  ageCorrected?: true;
}
export type ContextChoices = Partial<Record<keyof PatientContext, boolean>>;

const STATES = new Set(
  'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR'.split(' '),
);

const DATE = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/;
const REF_DATE = /(?:Service Date|Date of Service|Billing Date|Statement Date|Admit Date)\s*[:#]?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i;

function parseDate(s: string): Date | undefined {
  // Scanned pages read 1 as l or I and 0 as O; fix those inside date-shaped text only.
  const m = s.replace(/(?<=[\dlIoO/])[lI]|[lI](?=[\dlIoO/])/g, '1').replace(/(?<=[\d/])[oO]|[oO](?=[\d/])/g, '0').match(DATE);
  if (!m) return undefined;
  const d = new Date(Number(m[3]), Number(m[1]) - 1, Number(m[2]));
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export function ageAt(dob: Date, on: Date): number {
  let age = on.getFullYear() - dob.getFullYear();
  if (on.getMonth() < dob.getMonth() || (on.getMonth() === dob.getMonth() && on.getDate() < dob.getDate())) age--;
  return age;
}

export function deriveContext(rawText: string, detections: Detection[], today = new Date()): PatientContext {
  const ctx: PatientContext = {};
  const dobText = detections.find((d) => d.type === 'DATE_OF_BIRTH')?.value;
  const dob = dobText ? parseDate(dobText) : undefined;
  const refMatch = rawText.match(REF_DATE);
  const refDate = parseDate(refMatch?.[1] ?? '');
  const ref = refDate ?? today;
  if (dob && dob < ref) {
    const age = ageAt(dob, ref);
    if (age >= 0 && age < 130) {
      ctx.age = age >= 90 ? '90 or older' : age;
      const onLabel = refDate && refMatch ? refMatch[0].split(/\s*[:#]/)[0].trim() : 'today';
      const onDate = refDate && refMatch ? refMatch[1] : `${today.getMonth() + 1}/${today.getDate()}/${today.getFullYear()}`;
      ctx.ageFrom = { birthDate: dobText!.match(DATE)?.[0] ?? dobText!, onDate, onLabel };
    }
  }
  for (const d of detections.filter((x) => x.type === 'ADDRESS')) {
    const st = d.value.match(/,\s*([A-Z]{2})(?:\s+\d{5}(?:-\d{4})?)?\s*$/)?.[1];
    if (st && STATES.has(st)) {
      ctx.state = st;
      break;
    }
  }
  return ctx;
}

export function contextLine(ctx: PatientContext, on: ContextChoices): string {
  const parts: string[] = [];
  if (on.age && ctx.age !== undefined) parts.push(`age ${ctx.age}`);
  if (on.state && ctx.state) parts.push(`state ${ctx.state}`);
  if (on.sex && ctx.sex) parts.push(`sex ${ctx.sex}`);
  return parts.length ? `Shared with the patient's OK: ${parts.join('; ')}` : '';
}

export function outgoingText(safeText: string, line: string): string {
  return line ? `${line}\n\n${safeText}` : safeText;
}

export function numericAge(age: PatientContext['age']): number | undefined {
  return age === '90 or older' ? 90 : age;
}
