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
  return [...byValue.values()];
}
