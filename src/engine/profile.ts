// The privacy profile: what this person always wants covered (or never covered), remembered on this
// device only. It never goes to Firebase or any cloud. New documents are covered by it automatically,
// and the person can still uncover any item for one document.
import type { Detection, ProfileType } from './types';
import type { ContextChoices, Sex } from './context';
import { PROFILE_TYPES } from './types';

export interface PrivacyProfile {
  version: 1;
  alwaysCover: string[];
  neverCover: string[];
  categories: Partial<Record<ProfileType, true>>;
  /** Which "share instead" choices to start each bill with. The choice is stored, never the age or state itself. */
  sharing?: SharingDefaults;
}

export interface SharingDefaults {
  age?: true;
  state?: true;
  sex?: Sex;
}

const SEXES: readonly Sex[] = ['female', 'male', 'intersex', 'another'];

export const PROFILE_KEY = 'penname.privacyProfile.v1';

/** Never-cover and per-document uncover cannot reveal these: they identify the person or their accounts outright. */
export const PROTECTED: ReadonlySet<Detection['type']> = new Set(['SSN', 'DATE_OF_BIRTH', 'INSURANCE_ID', 'ACCOUNT_NUMBER', 'PHONE', 'EMAIL']);

export const emptyProfile = (): PrivacyProfile => ({ version: 1, alwaysCover: [], neverCover: [], categories: {} });

const norm = (s: string) => s.trim().replace(/\s+/g, ' ');
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function remember(p: PrivacyProfile, phrase: string, list: 'always' | 'never'): PrivacyProfile {
  const v = norm(phrase);
  if (v.length < 2) return p;
  const without = (xs: string[]) => xs.filter((x) => !same(x, v));
  const add = (xs: string[]) => (xs.some((x) => same(x, v)) ? xs : [...xs, v]);
  return list === 'always'
    ? { ...p, alwaysCover: add(p.alwaysCover), neverCover: without(p.neverCover) }
    : { ...p, neverCover: add(without(p.neverCover)), alwaysCover: without(p.alwaysCover) };
}

export function forget(p: PrivacyProfile, phrase: string): PrivacyProfile {
  const v = norm(phrase);
  return { ...p, alwaysCover: p.alwaysCover.filter((x) => !same(x, v)), neverCover: p.neverCover.filter((x) => !same(x, v)) };
}

export function setCategory(p: PrivacyProfile, cat: ProfileType, on: boolean): PrivacyProfile {
  const categories = { ...p.categories };
  if (on) categories[cat] = true;
  else delete categories[cat];
  return { ...p, categories };
}

const NAME = String.raw`(?:Dr\.?\s+)?[A-Z][A-Za-z'-]+(?:\s[A-Z]\.)?(?:\s[A-Z][A-Za-z'-]+){0,2}(?:,\s?(?:MD|DO|NP|PA-C|RN|DPM|DDS))?`;
const CATEGORY: Record<ProfileType, RegExp[]> = {
  PROVIDER_NAME: [
    new RegExp(String.raw`(?:Attending|Rendering|Referring|Ordering)?\s?(?:Physician|Provider|Doctor|Surgeon)\s*:\s*(${NAME})`, 'g'),
    new RegExp(String.raw`\b(Dr\.?\s+[A-Z][A-Za-z'-]+(?:\s[A-Z][A-Za-z'-]+)?(?:,\s?(?:MD|DO))?)`, 'g'),
  ],
  SERVICE_DATE: [/(?:Date of Service|Service Date|DOS|Admit Date|Admission Date|Discharge Date)\s*[:#]?\s*(\d{1,2}\/\d{1,2}\/\d{4})/gi],
};

export function findCategory(text: string, cat: ProfileType): Detection[] {
  const values = new Set<string>();
  for (const re of CATEGORY[cat]) for (const m of text.matchAll(re)) values.add(m[1].trim());
  // Keep the longest form of overlapping matches ("Dr. Alan Okafor, MD", not also "Dr. Alan Okafor").
  return [...values]
    .filter((v) => ![...values].some((o) => o !== v && o.includes(v)))
    .map((value) => ({ type: cat, value, source: 'profile' as const }));
}

/** Runs after detection: drops never-cover items (except protected kinds), then adds remembered phrases and categories. */
export function applyProfile(text: string, detections: Detection[], p: PrivacyProfile): Detection[] {
  const kept = detections.filter((d) => PROTECTED.has(d.type) || !p.neverCover.some((n) => same(n, d.value)));
  const added: Detection[] = [];
  const has = (v: string) => [...kept, ...added].some((d) => d.value === v);
  for (const phrase of p.alwaysCover) {
    for (const m of text.matchAll(new RegExp(String.raw`(?<![\w])${escape(phrase)}(?![\w])`, 'gi'))) {
      if (!has(m[0])) added.push({ type: 'OTHER', value: m[0], source: 'profile' });
    }
  }
  for (const cat of PROFILE_TYPES) {
    if (!p.categories[cat]) continue;
    for (const d of findCategory(text, cat)) if (!has(d.value) && !p.neverCover.some((n) => same(n, d.value))) added.push(d);
  }
  return [...kept, ...added];
}

export function setSharing(p: PrivacyProfile, on: ContextChoices, sex?: Sex): PrivacyProfile {
  const sharing: SharingDefaults = {};
  if (on.age) sharing.age = true;
  if (on.state) sharing.state = true;
  if (sex) sharing.sex = sex;
  const { sharing: _old, ...rest } = p;
  return sharing.age || sharing.state || sharing.sex ? { ...rest, sharing } : rest;
}

export function sharingChoices(p: PrivacyProfile): { on: ContextChoices; sex?: Sex } {
  const s = p.sharing ?? {};
  return { on: { age: Boolean(s.age), state: Boolean(s.state), sex: Boolean(s.sex) }, sex: s.sex };
}

function parseSharing(x: unknown): SharingDefaults | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const raw = x as Record<string, unknown>;
  const out: SharingDefaults = {};
  if (raw.age === true) out.age = true;
  if (raw.state === true) out.state = true;
  if (SEXES.includes(raw.sex as Sex)) out.sex = raw.sex as Sex;
  return Object.keys(out).length ? out : undefined;
}

export function parseProfile(json: string | null): PrivacyProfile {
  try {
    const raw = JSON.parse(json ?? '') as Record<string, unknown>;
    const strings = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
    const cats = (raw.categories ?? {}) as Record<string, unknown>;
    const categories: PrivacyProfile['categories'] = {};
    for (const c of PROFILE_TYPES) if (cats[c] === true) categories[c] = true;
    const sharing = parseSharing(raw.sharing);
    return { version: 1, alwaysCover: strings(raw.alwaysCover), neverCover: strings(raw.neverCover), categories, ...(sharing ? { sharing } : {}) };
  } catch {
    return emptyProfile();
  }
}

type DeviceStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function loadProfile(storage: DeviceStorage): PrivacyProfile {
  try {
    return parseProfile(storage.getItem(PROFILE_KEY));
  } catch {
    return emptyProfile();
  }
}

export function saveProfile(storage: DeviceStorage, p: PrivacyProfile): void {
  try {
    storage.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {
    // Private windows and blocked storage: the profile simply isn't remembered.
  }
}
