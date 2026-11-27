import { useState, useEffect, useRef } from 'react';
import { outgoing, setContext, type Prepared, type ScanResult } from '../engine/pipeline';
import { contextLine, type Sex } from '../engine/context';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Notice } from '../ui/Notice';
import type { RunTelemetry } from '../ui/ReceiptPanel';
import { ScreenShell } from '../ui/ScreenShell';
import { TokenText } from '../ui/TokenText';
import { EyeIcon } from '../ui/icons';

export function Screen3Consent({
  prepared,
  telemetry,
  result,
  onAddCover,
  onUndoCover,
  onUpdateContext,
  onBack,
  onSend,
  onOpenReceipt,
}: {
  prepared: Prepared;
  telemetry: RunTelemetry;
  result?: ScanResult | null;
  onAddCover: (value: string) => void;
  onUndoCover: (value: string) => void;
  onUpdateContext: (next: Prepared) => void;
  onBack: () => void;
  onSend: () => void;
  onOpenReceipt: () => void;
}) {
  const [showExactText, setShowExactText] = useState(false);
  const [selectedPhrase, setSelectedPhrase] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [coverFeedback, setCoverFeedback] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine !== false : true));
  const billRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const personCovered = prepared.detections.filter((d) => d.source === 'person');
  const exactOutgoing = outgoing(prepared);
  const sharedContextLine = contextLine(prepared.context, prepared.contextOn);
  const hasContext = prepared.context.age !== undefined || Boolean(prepared.context.state);

  const updateContextChoices = (nextAge: boolean, nextState: boolean, nextSex?: Sex) => {
    const next = setContext(prepared, { age: nextAge, state: nextState, sex: !!nextSex }, nextSex);
    onUpdateContext(next);
  };

  const handleMouseOrTouchEnd = () => {
    const sel = window.getSelection()?.toString().trim() ?? '';
    if (sel && sel.length >= 2 && billRef.current) {
      // Only accept selection that appears in rawText/safeText
      const cleaned = sel.replace(/\s+/g, ' ').trim();
      if (prepared.rawText.includes(cleaned)) {
        setSelectedPhrase(cleaned);
        setCoverFeedback(null);
      }
    }
  };

  const applyCover = (phrase: string) => {
    const v = phrase.trim();
    if (!v) return;
    if (!prepared.rawText.includes(v)) {
      setCoverFeedback(`"${v}" was not found in the bill text.`);
      return;
    }
    onAddCover(v);
    setSelectedPhrase('');
    setManualInput('');
    setCoverFeedback(null);
  };

  return (
    <ScreenShell
      stepLabel="Step 3 of 5"
      onBack={onBack}
      result={result}
      telemetry={telemetry}
      showReceiptSidebar
      onOpenReceipt={onOpenReceipt}
    >
      <h1 className="mt-5 text-[30px] font-extrabold leading-[1.16] tracking-[-0.015em]">
        What we&apos;ll send to Google
      </h1>
      <p className="mt-2.5 text-[18px] leading-relaxed text-ink-2">
        Read every word below. Nothing leaves your device until you tap Send for review.
      </p>

      {/* Bill view + "Show exact text" toggle */}
      <Card className="mt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <span className="text-[16px] font-bold text-ink-2">
            {showExactText ? 'Exact text sent to Google' : 'Tap any word below to cover it'}
          </span>
          <button
            type="button"
            aria-pressed={showExactText}
            onClick={() => setShowExactText((v) => !v)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-control border border-line-strong px-3.5 py-1.5 text-[16px] font-bold text-ink hover:bg-neutral-tint"
          >
            <EyeIcon aria-hidden="true" size={18} weight="bold" />
            <span>{showExactText ? 'Show readable chips' : 'Show exact text'}</span>
          </button>
        </div>

        {showExactText ? (
          <pre
            data-testid="exact-safe-text"
            className="m-0 whitespace-pre-wrap break-words font-sans text-[16px] leading-[1.65] text-ink"
          >
            {exactOutgoing}
          </pre>
        ) : (
          <div
            ref={billRef}
            onMouseUp={handleMouseOrTouchEnd}
            onTouchEnd={handleMouseOrTouchEnd}
            className="whitespace-pre-wrap break-words text-[16px] leading-[1.75] text-ink"
            aria-label="Exact text that will be sent, tap any word to cover it"
          >
            {sharedContextLine && (
              <div
                data-testid="context-accent-line"
                className="mb-3 rounded-control border-l-4 border-vault bg-vault-tint px-3.5 py-2 text-[16px] font-bold text-vault-ink"
              >
                {sharedContextLine}
              </div>
            )}
            <TokenText
              text={prepared.safeText}
              tokenMap={prepared.tokenMap}
              detections={prepared.detections}
              onPickWord={(word) => {
                setSelectedPhrase(word);
                setCoverFeedback(null);
              }}
            />
          </div>
        )}

        {/* Tap-to-cover confirmation bar */}
        {selectedPhrase && (
          <div
            data-testid="selection-cover-bar"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-control bg-vault-tint p-3.5"
          >
            <span className="text-[16px] font-bold text-vault-ink">
              Selected: &ldquo;{selectedPhrase}&rdquo;
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => applyCover(selectedPhrase)}
                className="min-h-[44px] rounded-control bg-vault px-4 text-[16px] font-bold text-white hover:bg-vault-dark"
              >
                Cover this
              </button>
              <button
                type="button"
                onClick={() => setSelectedPhrase('')}
                className="min-h-[44px] px-2 text-[16px] font-medium text-ink-2 underline underline-offset-4"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </Card>

      {hasContext && (
        <Card className="mt-4">
          <h2 className="m-0 text-[19px] font-bold text-ink">Shared to improve the review</h2>
          <div className="mt-3 flex flex-col gap-3.5">
            {prepared.context.age !== undefined && (
              <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={Boolean(prepared.contextOn.age)}
                  onChange={(e) =>
                    updateContextChoices(e.target.checked, Boolean(prepared.contextOn.state), prepared.context.sex)
                  }
                  className="mt-1 h-5 w-5 flex-none accent-vault"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] font-bold text-ink">
                    Age: {prepared.context.age}
                  </span>
                  <span className="block text-[16px] text-ink-2">
                    Worked out on your device. Helps spot screenings that are usually free at your age.
                  </span>
                </span>
              </label>
            )}

            {prepared.context.state && (
              <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={Boolean(prepared.contextOn.state)}
                  onChange={(e) =>
                    updateContextChoices(Boolean(prepared.contextOn.age), e.target.checked, prepared.context.sex)
                  }
                  className="mt-1 h-5 w-5 flex-none accent-vault"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] font-bold text-ink">
                    State: {prepared.context.state}
                  </span>
                  <span className="block text-[16px] text-ink-2">
                    Some billing rules differ by state.
                  </span>
                </span>
              </label>
            )}

            <div className="flex flex-col gap-1.5 pt-1">
              <label htmlFor="context-sex-select" className="text-[17px] font-bold text-ink">
                Sex (optional)
              </label>
              <select
                id="context-sex-select"
                value={prepared.context.sex ?? ''}
                onChange={(e) => {
                  const val = e.target.value as Sex | '';
                  updateContextChoices(
                    Boolean(prepared.contextOn.age),
                    Boolean(prepared.contextOn.state),
                    val === '' ? undefined : val
                  );
                }}
                className="min-h-[48px] w-full rounded-control border border-line-strong bg-surface px-3.5 text-[16px] text-ink"
              >
                <option value="">Don&apos;t share</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="intersex">Intersex</option>
              </select>
              <p className="m-0 text-[16px] text-ink-2">
                Only used for codes that usually apply to one sex. Findings never assume it.
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Fallback type-in box + Undo for covered-by-person items */}
      <Card className="mt-4">
        <h2 className="m-0 text-[19px] font-bold text-ink">Is anything else private?</h2>
        <p className="mt-1 text-[16px] text-ink-2">
          Tap a word above or type any name or phrase below to cover it before sending.
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyCover(manualInput);
              }
            }}
            placeholder="Example: Dr. Patel"
            aria-label="Word or phrase to cover"
            className="min-h-[48px] min-w-[180px] flex-1 rounded-control border border-line-strong bg-surface px-3.5 text-[16px] text-ink"
          />
          <button
            type="button"
            onClick={() => applyCover(manualInput)}
            className="min-h-[48px] rounded-control border-2 border-ink bg-transparent px-4 text-[16px] font-bold text-ink hover:bg-neutral-tint"
          >
            Cover this
          </button>
        </div>

        <Notice tone="caution" className="mt-3">
          {coverFeedback}
        </Notice>

        {personCovered.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {personCovered.map((d) => (
              <span
                key={d.value}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-person-tint py-1 pl-3 pr-2 text-[16px] font-bold text-person-cover"
              >
                <span>{d.value}</span>
                <button
                  type="button"
                  aria-label={`Undo covering ${d.value}`}
                  onClick={() => onUndoCover(d.value)}
                  className="min-h-[36px] rounded-full px-2 text-[16px] font-medium underline underline-offset-2 hover:bg-surface"
                >
                  Undo
                </button>
              </span>
            ))}
          </div>
        )}
      </Card>

      <Notice tone="covered" className="mt-4">
        <span>
          We will send <strong className="tabular">{exactOutgoing.length}</strong> characters to Google Gemini. Your name, SSN, address and IDs are not in it.
        </span>
      </Notice>

      {!isOnline && (
        <Notice tone="caution" className="mt-4">
          You&apos;re offline. Your bill is covered and waiting here. Send when you&apos;re back online.
        </Notice>
      )}

      <div className="mt-7 flex flex-col gap-3">
        <Button
          variant="primary"
          onClick={onSend}
          disabled={!isOnline}
          aria-disabled={!isOnline}
        >
          Send for review
        </Button>
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
      </div>
    </ScreenShell>
  );
}
