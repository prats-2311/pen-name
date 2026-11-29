// Scoring for the photo-path eval. A text reader can misread a detail ("9l4-00-2817"), so exact matching would
// count a misread, uncovered detail as protected. Here a detail counts as leaked if any loose form of it reaches the
// outgoing text: case, spaces, punctuation and the l/1 and O/0 mix-ups are ignored.
import type { EvalBill } from './bills';

export const loose = (s: string) => s.toLowerCase().replace(/[il|]/g, '1').replace(/o/g, '0').replace(/[^a-z0-9]/g, '');

export interface PhotoScore {
  id: string;
  style: string;
  piiTotal: number;
  /** Details whose loose form still appears in the text that would be sent. */
  leaked: { type: string; value: string }[];
  /** Details the reader got into its transcript at all (loosely), a measure of reading quality. */
  readCount: number;
  /** Charge lines the reader got right (loosely). Misreads like "S85.00" are the reader's, not the engine's. */
  chargesRead: number;
  chargesTotal: number;
  /** Charge lines the reader got right but the engine then covered part of: the engine's mistake. */
  chargesDamagedByCovering: number;
  readMs: number;
  error?: string;
}

export function scorePhoto(bill: EvalBill, style: string, transcript: string, safeText: string, readMs: number, error?: string): PhotoScore {
  const sent = loose(safeText);
  const read = loose(transcript);
  return {
    id: bill.id,
    style,
    piiTotal: bill.pii.length,
    leaked: bill.pii.filter((x) => loose(x.value).length >= 4 && sent.includes(loose(x.value))),
    readCount: bill.pii.filter((x) => read.includes(loose(x.value))).length,
    chargesRead: bill.chargeLines.filter((l) => read.includes(loose(l))).length,
    chargesTotal: bill.chargeLines.length,
    chargesDamagedByCovering: bill.chargeLines.filter((l) => read.includes(loose(l)) && !sent.includes(loose(l))).length,
    readMs,
    error,
  };
}

export function summarizePhotos(engine: string, scores: PhotoScore[]) {
  const total = scores.reduce((s, x) => s + x.piiTotal, 0);
  const leaked = scores.reduce((s, x) => s + x.leaked.length, 0);
  const byStyle = Object.fromEntries([...new Set(scores.map((x) => x.style))].map((st) => {
    const s = scores.filter((x) => x.style === st);
    const t = s.reduce((a, x) => a + x.piiTotal, 0);
    return [st, { photos: s.length, covered: `${t - s.reduce((a, x) => a + x.leaked.length, 0)}/${t}`, photosFullyProtected: s.filter((x) => !x.leaked.length && !x.error).length }];
  }));
  const times = scores.map((x) => x.readMs).sort((a, b) => a - b);
  return {
    engine,
    photos: scores.length,
    piiValues: total,
    covered: total - leaked,
    coveredPct: Math.round((1000 * (total - leaked)) / total) / 10,
    photosFullyProtected: scores.filter((x) => !x.leaked.length && !x.error).length,
    detailsReadPct: Math.round((1000 * scores.reduce((s, x) => s + x.readCount, 0)) / total) / 10,
    chargesReadPct: Math.round((1000 * scores.reduce((s, x) => s + x.chargesRead, 0)) / scores.reduce((s, x) => s + x.chargesTotal, 0)) / 10,
    chargesDamagedByCovering: scores.reduce((s, x) => s + x.chargesDamagedByCovering, 0),
    medianReadMs: times[Math.floor(times.length / 2)] ?? 0,
    errors: scores.filter((x) => x.error).length,
    byStyle,
    generatedAt: new Date().toISOString(),
  };
}
