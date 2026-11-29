import { useState } from 'react';
import type { ScanResult } from '../engine/pipeline';
import type { Finding } from '../engine/types';
import { LANGUAGES, type LanguageCode, type TranslatedFindings } from '../engine/translate';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { Notice } from '../ui/Notice';
import type { RunTelemetry } from '../ui/ReceiptPanel';
import { ScreenShell } from '../ui/ScreenShell';
import { latestThought } from '../engine/thoughts';

function formatMoney(amount: number): string {
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function orderFindingsWithIndex(findings: Finding[]): { finding: Finding; origIdx: number }[] {
  const indexed = findings.map((finding, origIdx) => ({ finding, origIdx }));
  const device = indexed.filter((x) => x.finding.source === 'device');
  const cloud = indexed.filter((x) => x.finding.source !== 'device');
  return [...device, ...cloud];
}

export function Screen4Findings({
  telemetry,
  result,
  sending,
  thoughts = '',
  sendError,
  onBackToConsent,
  onRetry,
  onSeeLetter,
  onOpenReceipt,
  onOpenProfile,
  onExplainCharge,
  selectedLang = 'en',
  translations = {},
  onChangeLang,
  onTranslateFindings,
}: {
  telemetry: RunTelemetry;
  result?: ScanResult | null;
  sending: boolean;
  thoughts?: string;
  sendError?: string | null;
  onBackToConsent: () => void;
  onRetry: () => void;
  onSeeLetter: () => void;
  onOpenReceipt: () => void;
  onOpenProfile?: () => void;
  onExplainCharge?: (line: string) => Promise<{ text: string; inferenceSource?: 'on_device' | 'in_cloud' | undefined }>;
  selectedLang?: LanguageCode;
  translations?: Partial<Record<LanguageCode, TranslatedFindings>>;
  onChangeLang?: (lang: LanguageCode) => void;
  onTranslateFindings?: (lang: LanguageCode) => Promise<TranslatedFindings>;
}) {
  const thought = latestThought(thoughts);
  const isLeakBlock = Boolean(sendError && /leak/i.test(sendError));
  const orderedFindings = result ? orderFindingsWithIndex(result.findings) : [];
  const count = orderedFindings.length;

  const [explainStates, setExplainStates] = useState<
    Record<string, { loading: boolean; text?: string; inferenceSource?: 'on_device' | 'in_cloud'; error?: string }>
  >({});
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);

  const activeTranslation = selectedLang !== 'en' ? translations[selectedLang] : undefined;

  const handleLanguageChange = async (nextLang: LanguageCode) => {
    setTranslateError(null);
    if (nextLang === 'en') {
      onChangeLang?.('en');
      return;
    }
    if (translations[nextLang]) {
      onChangeLang?.(nextLang);
      return;
    }
    if (!onTranslateFindings) return;
    setTranslating(true);
    try {
      await onTranslateFindings(nextLang);
    } catch {
      onChangeLang?.('en');
      setTranslateError("We couldn't translate these reliably, so we're showing them in English.");
    } finally {
      setTranslating(false);
    }
  };

  const handleExplain = async (line: string) => {
    if (!onExplainCharge) return;
    setExplainStates((prev) => ({ ...prev, [line]: { loading: true } }));
    try {
      const res = await onExplainCharge(line);
      setExplainStates((prev) => ({
        ...prev,
        [line]: { loading: false, text: res.text, inferenceSource: res.inferenceSource },
      }));
    } catch (e) {
      setExplainStates((prev) => ({
        ...prev,
        [line]: { loading: false, error: e instanceof Error ? e.message : String(e) },
      }));
    }
  };

  const distinctAmounts = new Map<string, number>();
  for (const { finding: f } of orderedFindings) {
    const k = f.line.replace(/\s+/g, ' ').trim().toLowerCase();
    if (!distinctAmounts.has(k)) {
      distinctAmounts.set(k, Number(f.amount) || 0);
    }
  }
  const totalFlagged = Array.from(distinctAmounts.values()).reduce((s, n) => s + n, 0);

  return (
    <ScreenShell
      stepLabel="Step 4 of 5"
      onBack={sending ? undefined : onBackToConsent}
      result={result}
      telemetry={telemetry}
      showReceiptSidebar
      onOpenReceipt={onOpenReceipt}
      onOpenProfile={onOpenProfile}
    >
      {sending && (
        <section aria-live="polite" className="mt-5">
          <h1 className="text-[30px] font-extrabold leading-[1.16] tracking-[-0.015em]">
            Reviewing the charges
          </h1>
          <p className="mt-2.5 text-[18px] leading-relaxed text-ink-2">
            Gemini is reviewing the charges. Your personal details stayed on your device.
          </p>

          <Card className="mt-6">
            <div role="status" className="flex items-center gap-3 text-[18px] font-bold text-vault-ink">
              <span>Gemini is reviewing the charges…</span>
            </div>
            <div className="relative mt-4 h-24 overflow-hidden rounded-control bg-ground p-3.5" aria-hidden="true">
              <div className="h-2.5 w-2/3 rounded bg-line" />
              <div className="mt-3 h-2.5 w-5/6 rounded bg-line" />
              <div className="mt-3 h-2.5 w-1/2 rounded bg-line" />
              <div className="vs-scan absolute inset-x-0 top-2 h-0.5 bg-vault opacity-60" />
            </div>
          </Card>

          {thought && (
            <Card className="mt-4">
              <p className="text-[15px] font-bold uppercase tracking-[0.04em] text-ink-2">Gemini's thinking, as it happens</p>
              {thought.title && <p className="mt-2 text-[18px] font-bold text-ink">{thought.title}</p>}
              {thought.body && <p className="mt-1.5 text-[17px] leading-relaxed text-ink-2">{thought.body}</p>}
              <p className="mt-3 text-[15px] text-ink-2">
                Gemini only sees stand-ins like [PERSON_NAME_1], never your real details.
              </p>
            </Card>
          )}
        </section>
      )}

      {!sending && sendError && (
        <section className="mt-5 space-y-5">
          <h1 className="text-[30px] font-extrabold leading-[1.16] tracking-[-0.015em]">
            {isLeakBlock ? 'Stopped before anything left' : 'Could not finish the cloud review'}
          </h1>

          {isLeakBlock ? (
            <Notice tone="error">
              Pen Name stopped itself because something private was still in the text ({sendError}). Go back and cover it before sending.
            </Notice>
          ) : (
            <Notice tone="error">
              {sendError}
            </Notice>
          )}

          <div className="flex flex-col gap-3">
            {!isLeakBlock && (
              <Button variant="primary" onClick={onRetry}>
                Retry review
              </Button>
            )}
            <Button variant={isLeakBlock ? 'primary' : 'secondary'} onClick={onBackToConsent}>
              Back to What we&apos;ll send
            </Button>
          </div>
        </section>
      )}

      {!sending && !sendError && result && (
        <>
          <div className="mt-4">
            <Chip tone={count > 0 ? 'caution' : 'covered'}>Review complete</Chip>
          </div>

          <h1 className="mt-4 text-[30px] font-extrabold leading-[1.16] tracking-[-0.015em]">
            {count === 0
              ? "We didn't find anything to question"
              : count === 1
                ? 'We found 1 charge worth asking about'
                : `We found ${count} charges worth asking about`}
          </h1>

          {count === 0 ? (
            <p className="mt-2.5 text-[18px] leading-relaxed text-ink-2">
              It&apos;s still fine to ask for an itemized bill.
            </p>
          ) : (
            <p className="mt-2.5 text-[18px] leading-relaxed text-ink-2">
              Total of distinct flagged lines:{' '}
              <strong className="tabular text-ink">{formatMoney(totalFlagged)}</strong> in charges worth asking about.
            </p>
          )}

          {count > 0 && onTranslateFindings && (
            <div className="mt-4 flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <label htmlFor="findings-language-select" className="text-[16px] font-bold text-ink">
                  Explain these in
                </label>
                <select
                  id="findings-language-select"
                  name="findings-language-select"
                  value={selectedLang}
                  disabled={translating}
                  onChange={(e) => void handleLanguageChange(e.target.value as LanguageCode)}
                  className="min-h-[44px] rounded-control border border-line-strong bg-surface px-3.5 text-[16px] font-medium text-ink"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.name}
                    </option>
                  ))}
                </select>
                {translating && (
                  <span role="status" aria-live="polite" className="text-[16px] text-ink-3">
                    Translating…
                  </span>
                )}
                {!translating && selectedLang !== 'en' && activeTranslation && (
                  <button
                    type="button"
                    onClick={() => void handleLanguageChange('en')}
                    className="min-h-[44px] px-1 text-[16px] font-bold text-vault underline underline-offset-4 hover:text-vault-dark"
                  >
                    Show English
                  </button>
                )}
              </div>
              <p className="m-0 text-[16px] text-ink-3">
                Your letter stays in English for the billing office.
              </p>
              {translateError && (
                <Notice tone="caution" className="mt-1">
                  {translateError}
                </Notice>
              )}
            </div>
          )}

          {count > 0 && (
            <section className="mt-6 flex flex-col gap-3.5" aria-label="Findings">
              {orderedFindings.map(({ finding: f, origIdx }, idx) => {
                const translated =
                  selectedLang !== 'en' && activeTranslation
                    ? activeTranslation.items[origIdx]
                    : undefined;
                const displayIssue = translated ? translated.issue : f.issue;
                const displayReason = translated ? translated.reason : f.reason;

                return (
                  <article
                    key={`${f.line}-${idx}`}
                    data-testid="finding-card"
                    className="flex flex-col gap-2.5 rounded-panel border border-line bg-surface p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <Chip tone={f.source === 'device' ? 'covered' : 'vault'}>
                        {f.source === 'device' ? 'Checked on your device' : 'Reviewed by Gemini'}
                      </Chip>
                      <span className="tabular text-[20px] font-extrabold text-ink">
                        {formatMoney(Number(f.amount) || 0)}
                      </span>
                    </div>

                    <h2 className="m-0 text-[19px] font-bold text-ink">{displayIssue}</h2>

                    <div className="tabular break-words rounded-control bg-ground px-3.5 py-2.5 text-[16px] text-ink">
                      {f.line}
                    </div>

                    <p className="m-0 text-[17px] leading-relaxed text-ink-2">{displayReason}</p>

                    <div className="text-[16px] text-ink-3">
                      Confidence: <strong className="text-ink">{f.confidence}</strong>
                    </div>

                    <div aria-live="polite" className="mt-1 border-t border-line/60 pt-2.5">
                      {!explainStates[f.line] && onExplainCharge && (
                        <button
                          type="button"
                          onClick={() => handleExplain(f.line)}
                          className="inline-flex min-h-[44px] items-center text-left text-[16px] font-medium text-vault underline underline-offset-4 hover:text-vault-dark"
                        >
                          What is this charge?
                        </button>
                      )}
                      {explainStates[f.line]?.loading && (
                        <span className="text-[16px] text-ink-3">Explaining this charge…</span>
                      )}
                      {explainStates[f.line]?.text && (
                        <div className="rounded-control border border-line bg-vault-tint/40 p-3.5">
                          <p className="m-0 text-[16px] leading-relaxed text-ink">{explainStates[f.line].text}</p>
                          <div className="mt-2 text-[16px] font-bold text-vault-ink">
                            {explainStates[f.line].inferenceSource === 'on_device'
                              ? 'Answered on your device'
                              : 'Answered by Gemini in the cloud (this browser has no on-device model)'}
                          </div>
                        </div>
                      )}
                      {explainStates[f.line]?.error && (
                        <div className="flex flex-wrap items-center gap-3 text-[16px] text-blocked-ink">
                          <span>Could not explain this charge ({explainStates[f.line].error}).</span>
                          <button
                            type="button"
                            onClick={() => handleExplain(f.line)}
                            className="min-h-[44px] font-bold text-vault underline underline-offset-4"
                          >
                            Try again
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}

              {selectedLang !== 'en' && activeTranslation && (
                <p className="m-0 text-[16px] text-ink-3" role="status">
                  {activeTranslation.inferenceSource === 'on_device'
                    ? 'Translated on this device'
                    : 'Translated in the cloud (no personal details sent)'}
                </p>
              )}
            </section>
          )}

          <div className="mt-7 flex flex-col gap-3">
            <Button variant="primary" onClick={onSeeLetter}>
              See your letter
            </Button>
          </div>
        </>
      )}
    </ScreenShell>
  );
}
