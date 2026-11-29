// "Explain these in Spanish": translates the findings for the patient. The letter to the billing office stays in
// English. Runs on the device first (PREFER_ON_DEVICE: Gemini Nano in Chrome), with the cloud as the fallback, so any
// real personal detail is swapped back to its stand-in before translating and filled in again afterwards: nothing
// personal can reach the cloud even on the fallback path.
import type { Finding } from './types';
import type { TokenMap } from './tokens';

export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'ja', name: '日本語' },
] as const;
export type LanguageCode = (typeof LANGUAGES)[number]['code'];

const ENGLISH_NAME: Record<LanguageCode, string> = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', ja: 'Japanese' };

export interface TranslateDeps {
  ask: (prompt: string, lang: LanguageCode) => Promise<{ text: string; inferenceSource: 'on_device' | 'in_cloud' | undefined }>;
}

export interface TranslatedFindings {
  lang: LanguageCode;
  items: { issue: string; reason: string }[];
  inferenceSource?: 'on_device' | 'in_cloud';
}

function cover(text: string, tokenMap: TokenMap): string {
  // Longest values first, so "Maria Alvarez" is covered before a shorter value inside it.
  return Object.entries(tokenMap)
    .sort((a, b) => b[1].length - a[1].length)
    .reduce((t, [token, value]) => (value ? t.split(value).join(token) : t), text);
}

const restore = (text: string, tokenMap: TokenMap) =>
  Object.entries(tokenMap).reduce((t, [token, value]) => t.split(token).join(value), text);

// Billing codes and amounts must survive translation unchanged.
const facts = (s: string): string[] => [...(s.match(/\$[\d,]+\.\d{2}|\b[A-Z]?\d{4,5}\b/g) ?? [])].sort();

export async function translateFindings(findings: Finding[], lang: LanguageCode, tokenMap: TokenMap, deps: TranslateDeps): Promise<TranslatedFindings> {
  if (lang === 'en') return { lang, items: findings.map(({ issue, reason }) => ({ issue, reason })) };
  const source = findings.map((f) => ({ issue: cover(f.issue, tokenMap), reason: cover(f.reason, tokenMap) }));
  const prompt =
    `Translate each item's "issue" and "reason" into ${ENGLISH_NAME[lang]} for a patient. Plain, simple language. ` +
    `Keep every billing code, dollar amount and placeholder like [PERSON_NAME_1] exactly as written. ` +
    `Return JSON {"items":[{"issue":"…","reason":"…"}]} with the same number of items in the same order.\n\n` +
    JSON.stringify({ items: source });
  const res = await deps.ask(prompt, lang);
  let items: { issue: string; reason: string }[];
  try {
    items = (JSON.parse(res.text.replace(/^```\w*\n?|```$/g, '').trim()) as { items: { issue: string; reason: string }[] }).items;
  } catch {
    throw new Error('The translation came back in an unexpected form.');
  }
  if (!Array.isArray(items) || items.length !== source.length || items.some((x) => typeof x?.issue !== 'string' || typeof x?.reason !== 'string')) {
    throw new Error('The translation came back with the wrong number of items.');
  }
  items.forEach((x, i) => {
    const want = facts(source[i].issue + ' ' + source[i].reason);
    const got = facts(x.issue + ' ' + x.reason);
    if (want.some((f) => !got.includes(f))) throw new Error('The translation changed codes or amounts, so it was not shown.');
  });
  return {
    lang,
    items: items.map((x) => ({ issue: restore(x.issue, tokenMap), reason: restore(x.reason, tokenMap) })),
    inferenceSource: res.inferenceSource,
  };
}

/**
 * A translated copy of the letter for the patient to read. The letter that is copied, downloaded or sent stays in
 * English (billing offices read English). Same protections as the findings: personal details become stand-ins
 * before translating, and a translation that changes a billing code or amount is rejected.
 */
export async function translateLetter(letter: string, lang: LanguageCode, tokenMap: TokenMap, deps: TranslateDeps): Promise<{ lang: LanguageCode; text: string; inferenceSource?: 'on_device' | 'in_cloud' }> {
  if (lang === 'en') return { lang, text: letter };
  const source = cover(letter, tokenMap);
  const prompt =
    `Translate this letter into ${ENGLISH_NAME[lang]} so the patient can understand it. Keep the paragraphs and line breaks. ` +
    `Keep every billing code, dollar amount and placeholder like [PERSON_NAME_1] exactly as written. ` +
    `Return JSON {"text":"…"}.\n\n` +
    JSON.stringify({ text: source });
  const res = await deps.ask(prompt, lang);
  let text: string;
  try {
    text = (JSON.parse(res.text.replace(/^```\w*\n?|```$/g, '').trim()) as { text: string }).text;
  } catch {
    throw new Error('The translation came back in an unexpected form.');
  }
  if (typeof text !== 'string' || !text.trim()) throw new Error('The translation came back empty.');
  const want = facts(source);
  const got = facts(text);
  if (want.some((f) => !got.includes(f))) throw new Error('The translation changed codes or amounts, so it was not shown.');
  return { lang, text: restore(text, tokenMap), inferenceSource: res.inferenceSource };
}
