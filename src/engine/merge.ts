import { PII_TYPES, type Detection } from './types';
export { PII_TYPES };

const ALLOWED = new Set<string>(PII_TYPES);

// Union of both detectors. Only allow-listed types, only values that really occur in
// the text (a model can invent them), one entry per value.
export function mergeDetections(text: string, rules: Detection[], nano: Detection[]): Detection[] {
  const byValue = new Map<string, Detection>();
  for (const d of [...rules, ...nano]) {
    const value = d.value?.trim();
    if (!value || value.length < 2 || !ALLOWED.has(d.type) || !text.includes(value)) continue;
    const prev = byValue.get(value);
    if (!prev) byValue.set(value, { ...d, value });
    else if (prev.source !== d.source && prev.source !== 'person') prev.source = 'both';
  }
  const all = [...byValue.values()];
  // Drop a value that only ever appears inside a longer detected value (the street line of a full
  // address): the longer one already covers it, and listing it again only adds noise.
  return all.filter((d) => !onlyInsideLonger(text, d.value, all.map((o) => o.value).filter((o) => o.length > d.value.length && o.includes(d.value))));
}

function positions(text: string, v: string): number[] {
  const out: number[] = [];
  for (let i = text.indexOf(v); i !== -1; i = text.indexOf(v, i + 1)) out.push(i);
  return out;
}

function onlyInsideLonger(text: string, v: string, longer: string[]): boolean {
  if (!longer.length) return false;
  const spans = longer.flatMap((l) => positions(text, l).map((start) => [start, start + l.length] as const));
  return positions(text, v).every((p) => spans.some(([a, b]) => p >= a && p + v.length <= b));
}
