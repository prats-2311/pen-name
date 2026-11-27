// The privacy contract, in one place:
//  1. Personal details are found locally (rules always, plus Gemini Nano when available).
//  2. The cloud only ever receives tokenized text, and a guard re-checks it before sending.
//  3. The cloud's letter is filled back in on the device.
import { findByRules } from './rules';
import { mergeDetections } from './merge';
import { tokenize, restore, findLeaks, type TokenMap } from './tokens';
import { checkBill, mergeFindings } from './billChecks';
import type { AuditResult, Detection, Finding } from './types';

export interface ScanDeps {
  nanoAvailable: () => Promise<boolean>;
  nanoFindPii: (text: string) => Promise<Detection[]>;
  cloudAudit: (safeText: string) => Promise<AuditResult>;
}

export interface Prepared {
  rawText: string;
  safeText: string;
  tokenMap: TokenMap;
  detections: Detection[];
  localEngine: 'rules+nano' | 'rules';
  localError?: string;
  deviceFindings: Finding[];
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
}

async function prepare(rawText: string, deps: ScanDeps): Promise<Prepared> {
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
  const detections = mergeDetections(rawText, rules, nano);
  const { safeText, tokenMap } = tokenize(rawText, detections);
  const deviceFindings = checkBill(safeText);
  return { rawText, safeText, tokenMap, detections, localEngine, localError, deviceFindings, localMs: performance.now() - t0 };
}

async function send(prepared: Prepared, deps: ScanDeps): Promise<ScanResult> {
  const leaks = findLeaks(prepared.safeText, Object.values(prepared.tokenMap));
  if (leaks.length) throw new Error(`Blocked: ${leaks.length} personal detail(s) would leak to the cloud`);
  const t0 = performance.now();
  const audit = await deps.cloudAudit(prepared.safeText);
  return {
    findings: mergeFindings(prepared.deviceFindings, audit.findings).map((f) => ({ ...f, line: restore(f.line, prepared.tokenMap) })),
    letter: restore(audit.letter, prepared.tokenMap),
    safeLetter: audit.letter,
    inferenceSource: audit.inferenceSource,
    sentChars: audit.sentChars,
    model: audit.model,
    attempts: audit.attempts,
    cloudMs: performance.now() - t0,
  };
}

// The person taps a word or phrase on the "What we'll send" screen to cover it too.
export function addCover(prepared: Prepared, value: string): Prepared {
  const v = value.trim();
  if (!v || !prepared.rawText.includes(v) || prepared.detections.some((d) => d.value === v)) return prepared;
  const detections = [...prepared.detections, { type: 'OTHER' as const, value: v, source: 'person' as const }];
  const { safeText, tokenMap } = tokenize(prepared.rawText, detections);
  return { ...prepared, detections, safeText, tokenMap, deviceFindings: checkBill(safeText) };
}

export const runScan = { prepare, send };
