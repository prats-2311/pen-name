import { PII_TYPES, type Detection } from './types';
export { PII_TYPES };

const ALLOWED = new Set<string>(PII_TYPES);

// Union of both detectors. Only allow-listed types, only values that really occur in
// the text (a model can invent them), one entry per value.
export function mergeDetections(text: string, rules: Detection[], nano: Detection[]): Detection[] {
  const byValue = new Map<string, Detection>();
  for (const d of [...rules, ...nano]) {
    const value = inText(text, d.value?.trim());
    if (!value || value.length < 2 || !ALLOWED.has(d.type)) continue;
    const prev = byValue.get(value);
    if (!prev) byValue.set(value, { ...d, value });
    else if (prev.source !== d.source && prev.source !== 'person') prev.source = 'both';
  }
  const all = [...byValue.values()]
    .filter((d) => !(d.type === 'DATE_OF_BIRTH' && d.source === 'nano' && onlyOtherDates(text, d.value)))
    .filter((d) => !(d.source === 'nano' && onlyChargeCodes(text, d.value)));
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

// The on-device model sometimes calls the billing date a birth date. A date it alone found is dropped when every
// occurrence follows a billing, statement, claim or service date label; the rules still catch real "DOB:" dates.
const OTHER_DATE = /(billing|statement|claim|service|admission|discharge|due|visit|processed)\s*date\s*[:#]?\s*$|date of service\s*[:#]?\s*$|\bDOS\s*[:#]?\s*$/i;

function onlyOtherDates(text: string, v: string): boolean {
  return positions(text, v).every((p) => OTHER_DATE.test(text.slice(text.lastIndexOf('\n', p - 1) + 1, p).slice(-40)));
}

// The on-device model sometimes calls a billing code (D0120, CPT 99285, an NDC number) an ID. A value it alone found is
// dropped when every occurrence is the code at the start of a priced charge line, so the charges stay readable.
const CODE_PREFIX = /^\s*(?:(?:CPT|HCPCS|CDT|NDC|RX)\s*)?$/i;
const PRICED = /\$[\d,]+\.\d{2}\s*$/;

function onlyChargeCodes(text: string, v: string): boolean {
  return positions(text, v).every((p) => {
    const start = text.lastIndexOf('\n', p - 1) + 1;
    const end = text.indexOf('\n', p);
    return CODE_PREFIX.test(text.slice(start, p)) && PRICED.test(text.slice(p, end === -1 ? undefined : end));
  });
}

// A value as it occurs in the text. A photo reader can wrap a line inside a detail ("44 Mesa\nBoulevard") while the
// model reports it on one line; then the text's own wrapped form is the one to cover. A value not in the text at all
// (a model can invent one) gives undefined.
function inText(text: string, value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (text.includes(value)) return value;
  if (!/\s/.test(value)) return undefined;
  const loose = new RegExp(value.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'));
  return text.match(loose)?.[0];
}
