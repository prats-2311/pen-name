import type { Detection } from './types';

export type TokenMap = Record<string, string>;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function tokenize(text: string, detections: Detection[]): { safeText: string; tokenMap: TokenMap } {
  const { safeTexts, tokenMap } = tokenizeAll([{ text, detections }]);
  return { safeText: safeTexts[0], tokenMap };
}

/**
 * One token map across several documents: a value found in any document is covered in all of them,
 * and the same value gets the same token everywhere. Tokens in `keep` hold their numbers, so text the
 * person already pasted somewhere still restores after they cover one more phrase.
 */
export function tokenizeAll(
  docs: { text: string; detections: Detection[] }[],
  keep: TokenMap = {},
): { safeTexts: string[]; tokenMap: TokenMap } {
  const all = docs.flatMap((d) => d.detections);
  const joined = docs.map((d) => d.text).join('\n');
  const tokenMap: TokenMap = {};
  const tokenFor = new Map<string, string>();
  const counts: Record<string, number> = {};
  for (const [token, value] of Object.entries(keep)) {
    if (!all.some((d) => d.value === value)) continue;
    tokenFor.set(value, token);
    tokenMap[token] = value;
    const m = token.match(/^\[([A-Z_]+)_(\d+)\]$/);
    if (m) counts[m[1]] = Math.max(counts[m[1]] ?? 0, Number(m[2]));
  }
  // Assign tokens in reading order so [PERSON_NAME_1] is the first name on the first page.
  const ordered = [...all].sort((a, b) => joined.indexOf(a.value) - joined.indexOf(b.value));
  for (const d of ordered) {
    if (tokenFor.has(d.value)) continue;
    counts[d.type] = (counts[d.type] ?? 0) + 1;
    const token = `[${d.type}_${counts[d.type]}]`;
    tokenFor.set(d.value, token);
    tokenMap[token] = d.value;
  }
  const longestFirst = [...tokenFor.keys()].sort((a, b) => b.length - a.length);
  const safeTexts = docs.map((d) => {
    let safe = d.text;
    for (const v of longestFirst) safe = safe.replace(new RegExp(escape(v), 'g'), tokenFor.get(v)!);
    return safe;
  });
  return { safeTexts, tokenMap };
}

export function restore(text: string, tokenMap: TokenMap): string {
  return text.replace(/\[[A-Z_]+_\d+\]/g, (t) => tokenMap[t] ?? t);
}

export function findLeaks(text: string, rawValues: string[]): string[] {
  return rawValues.filter((v) => v && text.includes(v));
}
