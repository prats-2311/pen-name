// The privacy contract, in one place:
//  1. Personal details are found locally (rules always, plus Gemini Nano when available).
//  2. The cloud only ever receives tokenized text, and a guard re-checks it before sending.
//  3. The cloud's letter is filled back in on the device.
import { withDeviceFindings } from './letter';
import { findByRules } from './rules';
import { mergeDetections } from './merge';
import { tokenize, restore, findLeaks, type TokenMap } from './tokens';
import { checkBill, mergeFindings } from './billChecks';
import { deriveContext, contextLine, outgoingText, numericAge, type PatientContext, type ContextChoices } from './context';
import { checkPreventive } from './preventive';
import { applyProfile, PROTECTED, type PrivacyProfile } from './profile';
import type { AuditResult, Detection, Finding } from './types';

export interface ScanDeps {
  nanoAvailable: () => Promise<boolean>;
  nanoFindPii: (text: string) => Promise<Detection[]>;
  /** onThought receives Gemini's thought summary so far, while it works. */
  cloudAudit: (safeText: string, onThought?: (summary: string) => void) => Promise<AuditResult>;
}

export interface Prepared {
  rawText: string;
  safeText: string;
  tokenMap: TokenMap;
  detections: Detection[];
  localEngine: 'rules+nano' | 'rules';
  localError?: string;
  deviceFindings: Finding[];
  context: PatientContext;
  contextOn: ContextChoices;
  localMs: number;
}

export interface ScanResult {
  findings: Finding[];
  letter: string;
  safeLetter: string;
  inferenceSource: AuditResult['inferenceSource'];
  sentChars: number;
  model: string;
  attempts: number;
  cloudMs: number;
  appCheckMs?: number;
}

async function prepare(rawText: string, deps: ScanDeps, profile?: PrivacyProfile): Promise<Prepared> {
  const t0 = performance.now();
  const rules = findByRules(rawText);
  let nano: Detection[] = [];
  let localEngine: Prepared['localEngine'] = 'rules';
  let localError: string | undefined;
  if (await deps.nanoAvailable()) {
    try {
      nano = await deps.nanoFindPii(rawText);
      localEngine = 'rules+nano';
    } catch (e) {
      localError = e instanceof Error ? e.message : String(e);
    }
  }
  const found = mergeDetections(rawText, rules, nano);
  const detections = profile ? applyProfile(rawText, found, profile) : found;
  const { safeText, tokenMap } = tokenize(rawText, detections);
  const context = deriveContext(rawText, detections);
  const base = { rawText, safeText, tokenMap, detections, localEngine, localError, context, contextOn: {}, deviceFindings: [] as Finding[] };
  return { ...base, deviceFindings: deviceChecks(base), localMs: performance.now() - t0 };
}

function deviceChecks(p: Pick<Prepared, 'safeText' | 'context' | 'contextOn'>): Finding[] {
  return [...checkBill(p.safeText), ...(p.contextOn.age ? checkPreventive(p.safeText, numericAge(p.context.age), p.contextOn.sex ? p.context.sex : undefined) : [])];
}

/** Exactly what the cloud receives: the person's chosen context line, then the covered bill. */
export function outgoing(p: Prepared): string {
  return outgoingText(p.safeText, contextLine(p.context, p.contextOn));
}

/** The person switches age, state or sex on or off; the device checks follow. */
export function setContext(p: Prepared, on: ContextChoices, sex?: PatientContext['sex']): Prepared {
  const next = { ...p, contextOn: { ...on }, context: { ...p.context, sex } };
  return { ...next, deviceFindings: deviceChecks(next) };
}

/** The person corrects the age shown on step 3. Ages 90 and over are grouped, as everywhere else. */
export function withAge(p: Prepared, age: number): Prepared {
  if (!Number.isInteger(age) || age < 0 || age > 129) throw new Error('Enter an age between 0 and 129.');
  const next = { ...p, context: { ...p.context, age: age >= 90 ? ('90 or older' as const) : age, ageCorrected: true as const } };
  return { ...next, deviceFindings: deviceChecks(next) };
}

async function send(prepared: Prepared, deps: ScanDeps, onThought?: (summary: string) => void): Promise<ScanResult> {
  const text = outgoing(prepared);
  const leaks = findLeaks(text, Object.values(prepared.tokenMap));
  if (leaks.length) throw new Error(`Blocked: ${leaks.length} personal detail(s) would leak to the cloud`);
  const t0 = performance.now();
  const audit = await deps.cloudAudit(text, onThought);
  return {
    findings: mergeFindings(prepared.deviceFindings, audit.findings).map((f) => ({ ...f, line: restore(f.line, prepared.tokenMap) })),
    letter: restore(withDeviceFindings(audit.letter, prepared.deviceFindings), prepared.tokenMap),
    safeLetter: audit.letter,
    inferenceSource: audit.inferenceSource,
    sentChars: audit.sentChars,
    model: audit.model,
    attempts: audit.attempts,
    cloudMs: performance.now() - t0,
    appCheckMs: audit.appCheckMs,
  };
}

// The person taps a word or phrase on the "What we'll send" screen to cover it too.
export function addCover(prepared: Prepared, value: string): Prepared {
  const v = value.trim();
  if (!v || !prepared.rawText.includes(v) || prepared.detections.some((d) => d.value === v)) return prepared;
  const detections = [...prepared.detections, { type: 'OTHER' as const, value: v, source: 'person' as const }];
  const { safeText, tokenMap } = tokenize(prepared.rawText, detections);
  const next = { ...prepared, detections, safeText, tokenMap };
  return { ...next, deviceFindings: deviceChecks(next) };
}

// The person uncovers one item for this bill only (e.g. something their profile covered). IDs, SSNs,
// birth dates and contact details stay covered.
export function uncover(prepared: Prepared, value: string): Prepared {
  const d = prepared.detections.find((x) => x.value === value);
  if (!d || PROTECTED.has(d.type)) return prepared;
  const detections = prepared.detections.filter((x) => x !== d);
  const { safeText, tokenMap } = tokenize(prepared.rawText, detections);
  const next = { ...prepared, detections, safeText, tokenMap };
  return { ...next, deviceFindings: deviceChecks(next) };
}

export const runScan = { prepare, send };
