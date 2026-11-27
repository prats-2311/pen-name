import type { Detection } from './types';

export type TokenMap = Record<string, string>;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function tokenize(text: string, detections: Detection[]): { safeText: string; tokenMap: TokenMap } {
  const counts: Record<string, number> = {};
  const tokenMap: TokenMap = {};
  const sorted = [...detections].sort((a, b) => b.value.length - a.value.length);
  // Assign tokens in reading order so [PERSON_NAME_1] is the first name on the page.
  const ordered = [...detections].sort((a, b) => text.indexOf(a.value) - text.indexOf(b.value));
  const tokenFor = new Map<string, string>();
  for (const d of ordered) {
    if (tokenFor.has(d.value)) continue;
    counts[d.type] = (counts[d.type] ?? 0) + 1;
    const token = `[${d.type}_${counts[d.type]}]`;
    tokenFor.set(d.value, token);
    tokenMap[token] = d.value;
  }
  let safeText = text;
  for (const d of sorted) safeText = safeText.replace(new RegExp(escape(d.value), 'g'), tokenFor.get(d.value)!);
  return { safeText, tokenMap };
}

export function restore(text: string, tokenMap: TokenMap): string {
  return text.replace(/\[[A-Z_]+_\d+\]/g, (t) => tokenMap[t] ?? t);
}

export function findLeaks(text: string, rawValues: string[]): string[] {
  return rawValues.filter((v) => v && text.includes(v));
}
