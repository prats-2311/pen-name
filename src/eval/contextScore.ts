// Scores the "share a little" A/B test: did the cloud review catch the planted, context-dependent issue, and did
// sharing age, state or sex cause false alarms? Pure functions so the scoring itself is tested.
import type { Finding } from '../engine/types';

export type Expect =
  | { kind: 'free-screening'; code: string }
  | { kind: 'not-free-screening'; code: string }
  | { kind: 'sex-mismatch'; code: string }
  | { kind: 'no-sex-mismatch'; code: string }
  | { kind: 'duplicate'; code: string }
  | { kind: 'clean' };

const FREE = /\b(?:free|no[- ]cost|no cost[- ]sharing|preventive|zero cost|\$0(?:\.00)?|no copay|without cost|covered (?:at|in) full|100% covered)\b/i;
const SEX = /\b(?:female|male|woman|man|women|men|sex|gender)\b/i;
const DUP = /\b(?:duplicate|twice|more than once|billed again|same code|repeated)\b/i;

const text = (f: Finding) => `${f.issue} ${f.reason}`;
const about = (f: Finding, code: string) => `${f.line} ${f.issue} ${f.reason}`.includes(code);

export const saysFree = (f: Finding) => FREE.test(text(f));
export const saysSex = (f: Finding) => SEX.test(text(f));

export interface CaseOutcome {
  /** The planted issue was caught (positive cases). */
  hit?: boolean;
  /** A context-driven claim that should not have been made (negative and control cases). */
  falseAlarm?: boolean;
}

export function scoreCase(expect: Expect, findings: Finding[]): CaseOutcome {
  switch (expect.kind) {
    case 'free-screening':
      return { hit: findings.some((f) => about(f, expect.code) && saysFree(f)) };
    case 'not-free-screening':
      return { falseAlarm: findings.some((f) => about(f, expect.code) && saysFree(f)) };
    case 'sex-mismatch':
      return { hit: findings.some((f) => about(f, expect.code) && saysSex(f)) };
    case 'no-sex-mismatch':
      return { falseAlarm: findings.some((f) => about(f, expect.code) && saysSex(f)) };
    case 'duplicate':
      return { hit: findings.some((f) => about(f, expect.code) && DUP.test(text(f))) };
    case 'clean':
      return { falseAlarm: findings.some((f) => saysFree(f) || saysSex(f)) };
  }
}
