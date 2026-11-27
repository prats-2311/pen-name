// Throwaway spike: proves the three real calls work before the engine is built.
// 1) App Check token  2) Gemini Nano reads a bill IMAGE on-device (ONLY_ON_DEVICE)
// 3) Cloud Gemini via Firebase AI Logic (ONLY_IN_CLOUD) sees only tokens.
import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, getToken } from 'firebase/app-check';
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode } from 'firebase/ai';

const env = import.meta.env;
if (location.hostname === 'localhost') {
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}

const app = initializeApp({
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

const BILL = [
  'MEMORIAL REGIONAL HEALTH SYSTEM',
  'Patient: Sarah Jenkins   DOB: 04/12/1989',
  'SSN: 942-01-8492   Insurance ID: BCBS-A89210492',
  'Address: 1428 Elm Street, Springfield, IL 62704',
  'Account #: MRH-901842-A   Billing Date: 11/04/2026',
  '',
  'CPT 99285  Emergency Dept Visit, Level 5          $2,450.00',
  'CPT 99285  Emergency Dept Physician Review, L5    $1,850.00',
  'CPT 80053  Comprehensive Metabolic Panel            $420.00',
  'CPT 36415  Venipuncture                             $180.00',
  'RX 00045   Acetaminophen 500mg (2 tablets)           $75.00',
  '',
  'TOTAL BALANCE DUE                                 $4,975.00',
];

const out = document.getElementById('out')!;
function log(label: string, value: unknown) {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  out.textContent += `\n## ${label}\n${text}\n`;
  console.log('[spike]', label, value);
}

function drawBill(): string {
  const c = document.getElementById('bill') as HTMLCanvasElement;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#111';
  g.font = '20px "Courier New", monospace';
  BILL.forEach((line, i) => g.fillText(line, 24, 40 + i * 34));
  return c.toDataURL('image/png').split(',')[1];
}

// Plain JSON Schema: the Prompt API's responseConstraint takes this directly.
const piiSchema = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['PERSON_NAME', 'DATE_OF_BIRTH', 'SSN', 'INSURANCE_ID', 'ADDRESS', 'ACCOUNT_NUMBER', 'PHONE', 'EMAIL', 'OTHER'],
          },
          value: { type: 'string' },
        },
        required: ['type', 'value'],
      },
    },
  },
  required: ['items'],
};

async function run() {
  out.textContent = '';
  // 1) App Check
  try {
    const t = await getToken(appCheck, false);
    log('1. App Check token', `ok, ${t.token.length} chars`);
  } catch (e) {
    log('1. App Check FAILED', String(e));
  }

  // 2) On-device: read the bill image, list personal details. Must never fall back to cloud.
  const local = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: {
      createOptions: {
        expectedInputs: [{ type: 'text', languages: ['en'] }, { type: 'image' }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      },
    },
  });
  try {
    const t0 = performance.now();
    const res = await local.generateContent([
      {
        type: 'text',
        text:
          'This is a photo of a medical bill. Transcribe every line of text exactly, ' +
          'then list every personal detail that identifies the patient (name, date of birth, SSN, ' +
          'insurance ID, address, account number, phone, email). ' +
          'Reply as JSON: {"transcript": string, "items": [{"type": string, "value": string}]}',
      },
      { type: 'inlineData', inlineData: { mimeType: 'image/png', data: drawBill() } },
    ]);
    log('2. On-device image read', {
      ms: Math.round(performance.now() - t0),
      inferenceSource: res.response.inferenceSource,
      text: res.response.text(),
    });
  } catch (e) {
    log('2. On-device image read FAILED', String(e));
  }

  // 2b) On-device structured output on text (the fallback path if image reading is weak)
  const localJson = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: {
      createOptions: { expectedOutputs: [{ type: 'text', languages: ['en'] }] },
      promptOptions: { responseConstraint: piiSchema },
    },
  });
  try {
    const t0 = performance.now();
    const res = await localJson.generateContent(
      'List every personal detail that identifies the patient in this bill.\n\n' + BILL.join('\n'),
    );
    log('2b. On-device text JSON', {
      ms: Math.round(performance.now() - t0),
      inferenceSource: res.response.inferenceSource,
      text: res.response.text(),
    });
  } catch (e) {
    log('2b. On-device text JSON FAILED', String(e));
  }

  // 3) Cloud: only tokens, never raw details.
  const cloudModel = env.VITE_CLOUD_MODEL || 'gemini-3.5-flash';
  const cloud = getGenerativeModel(ai, { mode: InferenceMode.ONLY_IN_CLOUD, inCloudParams: { model: cloudModel } });
  const tokenized = BILL.join('\n')
    .replace('Sarah Jenkins', '[PATIENT_NAME_1]')
    .replace('04/12/1989', '[DATE_OF_BIRTH_1]')
    .replace('942-01-8492', '[SSN_1]')
    .replace('BCBS-A89210492', '[INSURANCE_ID_1]')
    .replace('1428 Elm Street, Springfield, IL 62704', '[ADDRESS_1]')
    .replace('MRH-901842-A', '[ACCOUNT_NUMBER_1]');
  try {
    const t0 = performance.now();
    const res = await cloud.generateContent(
      'You review US medical bills for possible billing errors. List possible issues in plain words ' +
        'with the line, the reason and the dollar amount. Keep placeholder tokens exactly as written.\n\n' +
        tokenized,
    );
    log('3. Cloud audit', {
      model: cloudModel,
      ms: Math.round(performance.now() - t0),
      inferenceSource: res.response.inferenceSource,
      sent: tokenized,
      text: res.response.text(),
    });
  } catch (e) {
    log('3. Cloud audit FAILED', String(e));
  }
}

document.getElementById('run')!.addEventListener('click', run);
