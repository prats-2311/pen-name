// Real Firebase AI Logic adapters for the pipeline. Two separate models on purpose:
// the local one is ONLY_ON_DEVICE (throws rather than ever falling back to the cloud),
// the cloud one is ONLY_IN_CLOUD and only ever receives tokenized text.
import { initializeApp } from 'firebase/app';
import { AUDIT_INSTRUCTIONS, PRODUCTION_INSTRUCTIONS, type InstructionVersion } from './auditPrompt';
import { initializeAppCheck, getToken, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, Schema, ThinkingLevel } from 'firebase/ai';
import { PII_TYPES, type AuditResult, type Detection, type Finding } from './types';
import type { ScanDeps } from './pipeline';
import { withFallback, withTimeout } from './retry';
import { loadModelConfig, type ModelConfig } from './config';
import { explainCharge as explainWith } from './explain';
import { translateFindings as translateWith, translateLetter as translateLetterWith, type LanguageCode } from './translate';
import type { TokenMap } from './tokens';

const env = import.meta.env;

if (location.hostname === 'localhost') {
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}

export const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
});
const appCheck = initializeAppCheck(app, {
  provider: new ReCaptchaEnterpriseProvider(env.VITE_RECAPTCHA_SITE_KEY),
  isTokenAutoRefreshEnabled: true,
});
const ai = getAI(app, { backend: new GoogleAIBackend() });

// Get the App Check token while the person is still choosing a bill, so Send doesn't wait on reCAPTCHA.
const appCheckReady: Promise<unknown> = getToken(appCheck).catch(() => undefined);

// Cloud model names come from Remote Config (with safe defaults); fetched once, in the background.
export const modelConfig: Promise<ModelConfig> = loadModelConfig(app);

const EN = [{ type: 'text' as const, languages: ['en'] }];

const piiSchema = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: { type: { type: 'string', enum: [...PII_TYPES] }, value: { type: 'string' } },
        required: ['type', 'value'],
      },
    },
  },
  required: ['items'],
};

const localReader = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_ON_DEVICE,
  onDeviceParams: { createOptions: { expectedInputs: [...EN, { type: 'image' }], expectedOutputs: EN } },
});

const localPii = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_ON_DEVICE,
  onDeviceParams: {
    createOptions: { expectedInputs: EN, expectedOutputs: EN },
    promptOptions: { responseConstraint: piiSchema },
  },
});

const auditSchema = Schema.object({
  properties: {
    findings: Schema.array({
      items: Schema.object({
        properties: {
          line: Schema.string({ description: 'The bill line, copied as written' }),
          issue: Schema.string({ description: 'Short plain-words name of the possible issue' }),
          reason: Schema.string({ description: 'One or two plain sentences a patient understands' }),
          amount: Schema.number({ description: 'Dollars possibly overcharged on this line' }),
          confidence: Schema.enumString({ enum: ['low', 'medium', 'high'] }),
        },
      }),
    }),
    letter: Schema.string({ description: 'A short, polite dispute letter to the billing office' }),
  },
});

const LEVELS = { minimal: ThinkingLevel.MINIMAL, low: ThinkingLevel.LOW, medium: ThinkingLevel.MEDIUM, high: ThinkingLevel.HIGH };
const auditor = (model: string, thinking: keyof typeof LEVELS, version: InstructionVersion) =>
  getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: {
      model,
      generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: auditSchema,
          temperature: 0.2,
          thinkingConfig: { thinkingLevel: LEVELS[thinking], includeThoughts: true },
        },
      systemInstruction: AUDIT_INSTRUCTIONS[version],
    },
  });

export async function nanoAvailable(): Promise<boolean> {
  const LM = (globalThis as unknown as { LanguageModel?: { availability(o: object): Promise<string> } }).LanguageModel;
  if (!LM) return false;
  try {
    return (await LM.availability({ expectedInputs: EN, expectedOutputs: EN })) === 'available';
  } catch {
    return false;
  }
}

export async function nanoReadImage(base64: string, mimeType: 'image/png' | 'image/jpeg'): Promise<string> {
  const res = await localReader.generateContent([
    { type: 'text', text: 'This is a photo of a medical bill. Transcribe all of its text exactly, line by line. Output only the text.' },
    { type: 'inlineData', inlineData: { mimeType, data: base64 } },
  ]);
  return res.response.text().replace(/^```\w*\n?|```$/g, '').trim();
}

export async function nanoFindPii(text: string): Promise<Detection[]> {
  const res = await localPii.generateContent(
    'List every personal detail in this medical bill that identifies the patient or their accounts: ' +
      'names, date of birth, SSN, insurance or member IDs, home address, account, record, claim, encounter or invoice numbers, licence numbers, phone, fax, email. ' +
      'Do not list provider names, billing dates, codes or prices. Copy each value exactly as written.\n\n' + text,
  );
  const parsed = JSON.parse(res.response.text().replace(/^```\w*\n?|```$/g, '')) as { items: Detection[] };
  return parsed.items.map((d) => ({ ...d, source: 'nano' as const }));
}

const auditorCache = new Map<string, ReturnType<typeof auditor>>();
const auditorFor = (name: string, thinking: keyof typeof LEVELS, version: InstructionVersion) => {
  const key = `${name}:${thinking}:${version}`;
  return auditorCache.get(key) ?? auditorCache.set(key, auditor(name, thinking, version)).get(key)!;
};

/** `version` is only changed by the eval pages; the app always uses PRODUCTION_INSTRUCTIONS. */
export async function cloudAudit(safeText: string, onThought?: (summary: string) => void, version: InstructionVersion = PRODUCTION_INSTRUCTIONS): Promise<AuditResult> {
  const cfg = await modelConfig;
  // The SDK reuses a valid cached token; timing it here shows whether App Check or the model was slow.
  const t0 = performance.now();
  await getToken(appCheck).catch(() => undefined);
  const appCheckMs = performance.now() - t0;
  const { value: res, model, attempts } = await withFallback(
    [cfg.audit, cfg.auditFallback].map((name) => ({
      name,
      // Streamed so Gemini's thought summary reaches the waiting screen as it works.
      // A model that hasn't started answering in 25 s hands over to the next one.
      run: async () => {
        const stream = await withTimeout(auditorFor(name, cfg.thinking, version).generateContentStream(safeText), 25_000, name);
        let thoughts = '';
        for await (const chunk of stream.stream) {
          const t = chunk.thoughtSummary();
          if (!t) continue;
          thoughts += thoughts && t.startsWith('**') ? `\n\n${t}` : t;
          onThought?.(thoughts);
        }
        return { response: await stream.response };
      },
    })),
    { retries: 1, timeoutMs: 90_000 },
  );
  const parsed = JSON.parse(res.response.text()) as { findings: Finding[]; letter: string };
  return {
    findings: (parsed.findings ?? []).map((f) => ({ ...f, source: 'cloud' as const })),
    letter: parsed.letter ?? '',
    inferenceSource: res.response.inferenceSource,
    sentChars: safeText.length,
    model,
    attempts,
    appCheckMs,
  };
}

// PREFER_ON_DEVICE: Nano answers locally when available; the SDK falls back to the cloud when not.
let explainer: ReturnType<typeof getGenerativeModel> | undefined;
export async function explainCharge(line: string) {
  const cfg = await modelConfig;
  explainer ??= getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    onDeviceParams: { createOptions: { expectedInputs: EN, expectedOutputs: EN } },
    inCloudParams: { model: cfg.explain, generationConfig: { temperature: 0.2, thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } } },
  });
  return explainWith(line, {
    ask: async (prompt) => {
      const res = await explainer!.generateContent(prompt);
      return { text: res.response.text(), inferenceSource: res.response.inferenceSource };
    },
  });
}

// Translating findings for the patient: PREFER_ON_DEVICE again. Gemini Nano translates on the device when it can
// (it declares the target language), the cloud when it can't. translate.ts covers personal details before either.
const translateSchema = Schema.object({
  properties: { items: Schema.array({ items: Schema.object({ properties: { issue: Schema.string(), reason: Schema.string() } }) }) },
});
const letterSchema = Schema.object({ properties: { text: Schema.string() } });
const translators = new Map<string, ReturnType<typeof getGenerativeModel>>();
async function translatorFor(code: LanguageCode, kind: 'findings' | 'letter') {
  const key = `${code}:${kind}`;
  let m = translators.get(key);
  if (!m) {
    const cfg = await modelConfig;
    m = getGenerativeModel(ai, {
      mode: InferenceMode.PREFER_ON_DEVICE,
      onDeviceParams: { createOptions: { expectedInputs: EN, expectedOutputs: [{ type: 'text', languages: [code] }] } },
      inCloudParams: {
        model: cfg.explain,
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
          responseSchema: kind === 'letter' ? letterSchema : translateSchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      },
    });
    translators.set(key, m);
  }
  return m;
}
const askWith = (kind: 'findings' | 'letter') => async (prompt: string, code: LanguageCode) => {
  const res = await (await translatorFor(code, kind)).generateContent(prompt);
  return { text: res.response.text(), inferenceSource: res.response.inferenceSource };
};

export async function translateFindings(findings: Finding[], lang: LanguageCode, tokenMap: TokenMap) {
  return translateWith(findings, lang, tokenMap, { ask: askWith('findings') });
}

/** A translated copy of the letter for the patient to read; the letter they send stays English. */
export async function translateLetter(letter: string, lang: LanguageCode, tokenMap: TokenMap) {
  return translateLetterWith(letter, lang, tokenMap, { ask: askWith('letter') });
}

export const firebaseDeps: ScanDeps = { nanoAvailable, nanoFindPii, cloudAudit };

// Chrome loads Nano into memory on its first request, and the SDK keeps it loaded afterwards.
// One tiny request per on-device model at page load moves that first-load cost off the person's bill.
export async function warmUp(): Promise<void> {
  await appCheckReady;
  if (!(await nanoAvailable())) return;
  await localReader.generateContent('Reply with OK.').catch(() => undefined);
  await localPii.generateContent('No personal details here.').catch(() => undefined);
}
