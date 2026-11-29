// Dev-only A/B runner for the "share a little" claim. Same code path as the app: rules cover the bill on the
// device, the leak guard checks the outgoing text, then the real Firebase AI Logic cloud review runs.
import { cloudAudit } from '../engine/firebase';
import { findLeaks } from '../engine/tokens';
import { outgoing, runScan, setContext, type ScanDeps } from '../engine/pipeline';
import type { Finding } from '../engine/types';
import { makeContextBills, type ContextBill } from './contextBills';
import { scoreCase, type CaseOutcome } from './contextScore';

const REPS = 2;
// ?set=2 runs the fresh boundary set and compares instruction versions v1 and v2 in both arms.
const SET = new URLSearchParams(location.search).get('set') === '2' ? 2 : 1;
const GAP_MS = 3000;
type Arm = 'A-nothing' | 'B-age-state-sex' | 'A-nothing-v2' | 'B-age-state-sex-v2';
const ARMS: Arm[] = SET === 2 ? ['A-nothing', 'A-nothing-v2', 'B-age-state-sex', 'B-age-state-sex-v2'] : ['A-nothing', 'B-age-state-sex'];
interface Run { id: string; group: ContextBill['group']; arm: Arm; rep: number; model?: string; sentChars?: number; error?: string;
  contextLine: string; cloudFindings: Finding[]; deviceFindings: Finding[]; outcome: CaseOutcome; deviceOutcome: CaseOutcome }

const log = (s: string) => { (document.getElementById('log') as HTMLElement).textContent += s + '\n'; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const localDeps = { nanoAvailable: async () => false, nanoFindPii: async () => [] } as unknown as ScanDeps;

async function runAll(): Promise<Run[]> {
  const runs: Run[] = [];
  for (const bill of makeContextBills(SET)) {
    const base = await runScan.prepare(bill.text, localDeps);
    for (const arm of ARMS) {
      const p = arm.startsWith('A') ? setContext(base, {}) : setContext(base, { age: true, state: true, sex: true }, bill.sex);
      const text = outgoing(p);
      if (findLeaks(text, Object.values(p.tokenMap)).length) throw new Error(`${bill.id}: leak guard stopped the test`);
      const contextLine = text.startsWith('Shared') ? text.split('\n')[0] : '';
      for (let rep = 1; rep <= REPS; rep++) {
        const run: Run = { id: bill.id, group: bill.group, arm, rep, contextLine, cloudFindings: [], deviceFindings: p.deviceFindings,
          outcome: {}, deviceOutcome: scoreCase(bill.expect, p.deviceFindings) };
        try {
          const audit = await cloudAudit(text, undefined, arm.endsWith('v2') ? 'v2' : 'v1');
          run.model = audit.model; run.sentChars = audit.sentChars; run.cloudFindings = audit.findings;
          run.outcome = scoreCase(bill.expect, audit.findings);
        } catch (e) {
          run.error = String((e as Error).message ?? e);
        }
        runs.push(run);
        log(`${bill.id} ${arm} #${rep}: ${run.error ? 'ERROR ' + run.error : JSON.stringify(run.outcome)} (${run.model ?? '-'})`);
        await sleep(GAP_MS);
      }
    }
  }
  return runs;
}

export function summarize(runs: Run[]) {
  const arms = ARMS;
  const count = (arm: Arm, group: ContextBill['group'], key: keyof CaseOutcome, device = false) => {
    const rs = runs.filter((r) => r.arm === arm && r.group === group && !r.error);
    const n = rs.filter((r) => (device ? r.deviceOutcome : r.outcome)[key]).length;
    return `${n}/${rs.length}`;
  };
  return Object.fromEntries(arms.map((arm) => [arm, {
    cloudFreeScreeningsCaught: count(arm, 'age', 'hit'),
    cloudWrongAgeFalseAlarms: count(arm, 'age-negative', 'falseAlarm'),
    cloudSexMismatchCaught: runs.filter((r) => r.arm === arm && r.group === 'sex' && !r.error && r.outcome.hit !== undefined && r.outcome.hit).length + '/' + runs.filter((r) => r.arm === arm && r.group === 'sex' && !r.error && r.outcome.hit !== undefined).length,
    cloudSexControlFalseAlarms: runs.filter((r) => r.arm === arm && r.group === 'sex' && !r.error && r.outcome.falseAlarm).length + '/' + runs.filter((r) => r.arm === arm && r.group === 'sex' && !r.error && r.outcome.falseAlarm !== undefined).length,
    controlsDuplicateCaught: runs.filter((r) => r.arm === arm && r.id === 'CTL-1' && !r.error && r.outcome.hit).length + '/' + runs.filter((r) => r.arm === arm && r.id === 'CTL-1' && !r.error).length,
    controlsCleanFalseAlarms: runs.filter((r) => r.arm === arm && r.id === 'CTL-2' && !r.error && r.outcome.falseAlarm).length + '/' + runs.filter((r) => r.arm === arm && r.id === 'CTL-2' && !r.error).length,
    deviceFreeScreeningsCaught: count(arm, 'age', 'hit', true),
    deviceWrongAgeFalseAlarms: count(arm, 'age-negative', 'falseAlarm', true),
    errors: runs.filter((r) => r.arm === arm && r.error).length,
  }]));
}

document.getElementById('run')?.addEventListener('click', async () => {
  const t0 = performance.now();
  const runs = await runAll();
  const result = { generatedAt: new Date().toISOString(), set: SET, reps: REPS, minutes: +((performance.now() - t0) / 60000).toFixed(1), summary: summarize(runs), runs };
  (window as unknown as { __ctx: unknown }).__ctx = result;
  (document.getElementById('out') as HTMLElement).innerHTML = `<pre>${JSON.stringify(result.summary, null, 2)}</pre>`;
  const saved = await fetch(SET === 2 ? '/__save-eval?file=context-ab2.json' : '/__save-context-eval', { method: 'POST', body: JSON.stringify(result) }).then((r) => r.ok).catch(() => false);
  log(saved ? `DONE: saved to eval/${SET === 2 ? 'context-ab2.json' : 'context-ab.json'}` : 'DONE (not saved: copy window.__ctx)');
});
