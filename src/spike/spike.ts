// Live end-to-end check of the real engine: bill image -> Nano reads it on-device ->
// rules + Nano cover personal details -> cloud audits tokens only -> letter filled back in locally.
import { firebaseDeps, nanoAvailable, nanoReadImage, explainCharge, modelConfig } from '../engine/firebase';
import { runScan } from '../engine/pipeline';
import { findLeaks } from '../engine/tokens';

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
const RAW = ['Sarah Jenkins', '04/12/1989', '942-01-8492', 'BCBS-A89210492', '1428 Elm Street, Springfield, IL 62704', 'MRH-901842-A'];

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

async function run() {
  out.textContent = '';
  try {
    log('Nano available', await nanoAvailable());
    let t0 = performance.now();
    const text = await nanoReadImage(drawBill(), 'image/png');
    log(`1. Read image on-device (${Math.round(performance.now() - t0)} ms)`, text);

    const prepared = await runScan.prepare(text, firebaseDeps);
    log(`2. Covered on-device (${Math.round(prepared.localMs)} ms, engine: ${prepared.localEngine})`, {
      detections: prepared.detections,
      localError: prepared.localError,
      missedByEngine: findLeaks(prepared.safeText, RAW),
      deviceFindings: prepared.deviceFindings,
    });
    log('3. Exactly what the cloud will see', prepared.safeText);

    t0 = performance.now();
    const result = await runScan.send(prepared, firebaseDeps);
    log(`4. Cloud audit (${result.model}, attempt ${result.attempts}, ${result.inferenceSource}, ${Math.round(result.cloudMs)} ms, ${result.sentChars} chars sent)`, result.findings);
    log('5. Letter as the cloud wrote it', result.safeLetter);
    log('6. Letter filled back in on this device', result.letter);
    log('Models (Remote Config)', await modelConfig);
    t0 = performance.now();
    const ex = await explainCharge('CPT 36415 Venipuncture $180.00');
    log(`7. What is this charge? (PREFER_ON_DEVICE -> ${ex.inferenceSource}, ${Math.round(performance.now() - t0)} ms)`, ex.text);
  } catch (e) {
    log('FAILED', String(e));
  }
}

document.getElementById('run')!.addEventListener('click', run);
