// Scores one engine run over the eval bills. Shared by the Node (rules-only) and browser (rules+Nano) runners.
import { findLeaks } from '../engine/tokens';
import { checkBill } from '../engine/billChecks';
import type { Prepared } from '../engine/pipeline';
import type { EvalBill } from './bills';

export interface BillScore {
  id: string;
  layout: string;
  piiTotal: number;
  piiCovered: number;
  missed: { type: string; value: string }[];
  chargeLinesIntact: boolean;
  duplicateFound: boolean | null;
  totalMismatchFound: boolean | null;
  falseDeviceFindings: number;
  localEngine: string;
  localError?: string;
  localMs: number;
}

export function scoreBill(bill: EvalBill, p: Prepared): BillScore {
  const missed = bill.pii.filter((x) => findLeaks(p.safeText, [x.value]).length > 0);
  const findings = checkBill(p.safeText);
  const dup = findings.some((f) => f.issue.startsWith('Same code'));
  const tot = findings.some((f) => f.issue.startsWith('Total'));
  return {
    id: bill.id,
    layout: bill.layout,
    piiTotal: bill.pii.length,
    piiCovered: bill.pii.length - missed.length,
    missed,
    chargeLinesIntact: bill.chargeLines.every((l) => p.safeText.includes(l)),
    duplicateFound: dup,
    totalMismatchFound: tot,
    falseDeviceFindings: (dup && !bill.planted.duplicate ? 1 : 0) + (tot && !bill.planted.totalMismatch ? 1 : 0),
    localEngine: p.localEngine,
    localError: p.localError,
    localMs: Math.round(p.localMs),
  };
}

export function summarize(engine: string, bills: EvalBill[], scores: BillScore[]) {
  const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0);
  const piiTotal = scores.reduce((s, x) => s + x.piiTotal, 0);
  const piiCovered = scores.reduce((s, x) => s + x.piiCovered, 0);
  const byLayout = Object.fromEntries(
    [...new Set(scores.map((x) => x.layout))].map((L) => {
      const s = scores.filter((x) => x.layout === L);
      const t = s.reduce((a, x) => a + x.piiTotal, 0);
      return [L, { piiRecallPct: pct(s.reduce((a, x) => a + x.piiCovered, 0), t), billsFullyProtected: s.filter((x) => x.piiCovered === x.piiTotal).length, bills: s.length }];
    }),
  );
  const byType: Record<string, { total: number; covered: number }> = {};
  bills.forEach((b, i) => b.pii.forEach((x) => {
    byType[x.type] ??= { total: 0, covered: 0 };
    byType[x.type].total++;
    if (!scores[i].missed.some((m) => m.value === x.value)) byType[x.type].covered++;
  }));
  const dupPlanted = bills.filter((b) => b.planted.duplicate).length;
  const totPlanted = bills.filter((b) => b.planted.totalMismatch).length;
  return {
    engine,
    bills: scores.length,
    piiValues: piiTotal,
    piiRecallPct: pct(piiCovered, piiTotal),
    billsFullyProtected: scores.filter((x) => x.piiCovered === x.piiTotal).length,
    chargeLinesIntactPct: pct(scores.filter((x) => x.chargeLinesIntact).length, scores.length),
    deviceChecks: {
      duplicateRecall: `${scores.filter((x, i) => bills[i].planted.duplicate && x.duplicateFound).length}/${dupPlanted}`,
      totalMismatchRecall: `${scores.filter((x, i) => bills[i].planted.totalMismatch && x.totalMismatchFound).length}/${totPlanted}`,
      falsePositives: scores.reduce((s, x) => s + x.falseDeviceFindings, 0),
    },
    byLayout,
    byType: Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, `${v.covered}/${v.total}`])),
    nanoErrors: scores.filter((x) => x.localError).length,
    medianLocalMs: [...scores.map((x) => x.localMs)].sort((a, b) => a - b)[Math.floor(scores.length / 2)],
    generatedAt: new Date().toISOString(),
  };
}
