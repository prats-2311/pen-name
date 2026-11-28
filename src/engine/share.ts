// "Take it to any AI": the person adds one or more documents, VaultScan covers the personal details
// on the device, and they paste the covered text into ChatGPT, Gemini or any chat they already use.
// When the AI answers, they paste the reply back here and the real details are filled in locally.
// Same privacy contract as the audit: detection is local, a guard re-checks the text before it leaves.
import { findByRules } from './rules';
import { mergeDetections } from './merge';
import { tokenizeAll, findLeaks, type TokenMap } from './tokens';
import { deriveContext, contextLine, outgoingText, type PatientContext, type ContextChoices } from './context';
import { TOKEN_TYPES, type Detection } from './types';
import { applyProfile, PROTECTED, type PrivacyProfile } from './profile';
import type { ScanDeps } from './pipeline';

export type ShareDeps = Pick<ScanDeps, 'nanoAvailable' | 'nanoFindPii'>;

export interface SourceDoc {
  id: string;
  name: string;
  text: string;
}

export interface SharedDoc {
  id: string;
  /** Shown on the device only; file names often carry the patient's name, so they are never exported. */
  name: string;
  rawText: string;
  safeText: string;
  detections: Detection[];
}

export interface ShareBundle {
  docs: SharedDoc[];
  tokenMap: TokenMap;
  localEngine: 'rules+nano' | 'rules';
  localError?: string;
  context: PatientContext;
  contextOn: ContextChoices;
  localMs: number;
}

export const SHARE_NOTE =
  'Prepared with VaultScan. Personal details were replaced on my device with tokens such as [PERSON_NAME_1]. ' +
  'Please keep every token exactly as written in your reply.';

export async function prepareShare(sources: SourceDoc[], deps: ShareDeps, profile?: PrivacyProfile): Promise<ShareBundle> {
  const t0 = performance.now();
  const useNano = await deps.nanoAvailable();
  let localEngine: ShareBundle['localEngine'] = useNano ? 'rules+nano' : 'rules';
  let localError: string | undefined;
  const found: { src: SourceDoc; detections: Detection[] }[] = [];
  for (const src of sources) {
    let nano: Detection[] = [];
    if (useNano && !localError) {
      try {
        nano = await deps.nanoFindPii(src.text);
      } catch (e) {
        localError = e instanceof Error ? e.message : String(e);
        localEngine = 'rules';
      }
    }
    const merged = mergeDetections(src.text, findByRules(src.text), nano);
    found.push({ src, detections: profile ? applyProfile(src.text, merged, profile) : merged });
  }
  const bundle = build(found.map(({ src, detections }) => ({ ...src, rawText: src.text, detections })), {});
  const context: PatientContext = {};
  for (const d of bundle.docs) {
    const c = deriveContext(d.rawText, d.detections);
    context.age ??= c.age;
    context.state ??= c.state;
  }
  return { ...bundle, localEngine, localError, context, contextOn: {}, localMs: performance.now() - t0 };
}

function build(docs: Omit<SharedDoc, 'safeText'>[], keep: TokenMap): Pick<ShareBundle, 'docs' | 'tokenMap'> {
  const { safeTexts, tokenMap } = tokenizeAll(docs.map((d) => ({ text: d.rawText, detections: d.detections })), keep);
  return { docs: docs.map((d, i) => ({ ...d, safeText: safeTexts[i] })), tokenMap };
}

/** The exact text the person copies or downloads. Throws rather than let a covered detail out. */
export function shareText(b: ShareBundle): string {
  const n = b.docs.length;
  const body = b.docs.map((d, i) => (n > 1 ? `=== Document ${i + 1} of ${n} ===\n${d.safeText}` : d.safeText)).join('\n\n');
  const out = `${SHARE_NOTE}\n\n${outgoingText(body, contextLine(b.context, b.contextOn))}`;
  const leaks = findLeaks(out, Object.values(b.tokenMap));
  if (leaks.length) throw new Error(`Blocked: ${leaks.length} personal detail(s) would leave the device`);
  return out;
}

export function setShareContext(b: ShareBundle, on: ContextChoices, sex?: PatientContext['sex']): ShareBundle {
  return { ...b, contextOn: { ...on }, context: { ...b.context, sex } };
}

/** The person taps a phrase to cover it; it is covered in every document, and existing tokens keep their numbers. */
export function coverInShare(b: ShareBundle, value: string): ShareBundle {
  const v = value.trim();
  if (!v || !b.docs.some((d) => d.rawText.includes(v)) || Object.values(b.tokenMap).includes(v)) return b;
  const docs = b.docs.map((d) =>
    d.rawText.includes(v) ? { ...d, detections: [...d.detections, { type: 'OTHER' as const, value: v, source: 'person' as const }] } : d,
  );
  return { ...b, ...build(docs, b.tokenMap) };
}

/** The person uncovers one item in every document for this copy only. Protected kinds stay covered. */
export function uncoverInShare(b: ShareBundle, value: string): ShareBundle {
  const hit = b.docs.flatMap((d) => d.detections).filter((d) => d.value === value);
  if (!hit.length || hit.some((d) => PROTECTED.has(d.type))) return b;
  const docs = b.docs.map((d) => ({ ...d, detections: d.detections.filter((x) => x.value !== value) }));
  return { ...b, ...build(docs, b.tokenMap) };
}

const TYPES = TOKEN_TYPES.join('|');
// Chat apps reshape tokens: lower case, spaces for underscores, Markdown escapes, or dropped brackets.
const BRACKETED = /\\?\[\s*([A-Za-z]+(?:(?:\\?_|\s)+[A-Za-z]+)*)(?:\\?_|\s)+(\d+)\s*\\?\]/g;
const BARE = new RegExp(`\\b(${TYPES})_(\\d+)\\b`, 'g');

export interface RestoredReply {
  text: string;
  restored: number;
  /** Tokens in the reply that VaultScan never issued (the AI made them up); left as they are. */
  unknown: string[];
}

export function restoreReply(reply: string, tokenMap: TokenMap): RestoredReply {
  let restored = 0;
  const unknown = new Set<string>();
  const swap = (whole: string, type: string, n: string) => {
    const token = `[${type.replace(/\\/g, '').replace(/\s+/g, '_').toUpperCase()}_${n}]`;
    const value = tokenMap[token];
    if (value !== undefined) {
      restored++;
      return value;
    }
    if (new RegExp(`^\\[(${TYPES})_\\d+\\]$`).test(token)) unknown.add(token);
    return whole;
  };
  const text = reply.replace(BRACKETED, swap).replace(BARE, swap);
  return { text, restored, unknown: [...unknown] };
}
