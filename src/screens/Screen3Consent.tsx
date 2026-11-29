import { useState, useEffect, useRef } from 'react';
import { outgoing, setContext, withAge, type Prepared, type ScanResult } from '../engine/pipeline';
import { contextLine } from '../engine/context';
import { sharingChoices, type PrivacyProfile } from '../engine/profile';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ContextControls } from '../ui/ContextControls';
import { CoveredDetailsList } from '../ui/CoveredDetailsList';
import { Notice } from '../ui/Notice';
import type { RunTelemetry } from '../ui/ReceiptPanel';
import { ScreenShell } from '../ui/ScreenShell';
import { TokenText } from '../ui/TokenText';
import { EyeIcon } from '../ui/icons';

export function Screen3Consent({
  prepared,
  telemetry,
  result,
  profile,
  showFirstSaveNotice,
  onAddCover,
  onUndoCover,
  onRememberAlways,
  onUncover,
  onForgetPhrase,
  onNeverCover,
  onUpdateContext,
  onRememberSharing,
  onBack,
  onSend,
  onOpenReceipt,
  onOpenProfile,
}: {
  prepared: Prepared;
  telemetry: RunTelemetry;
  result?: ScanResult | null;
  profile: PrivacyProfile;
  showFirstSaveNotice?: boolean;
  onAddCover: (value: string) => void;
  onUndoCover: (value: string) => void;
  onRememberAlways: (value: string) => void;
  onUncover: (value: string) => void;
  onForgetPhrase: (value: string) => void;
  onNeverCover: (value: string) => void;
  onUpdateContext: (next: Prepared) => void;
  onRememberSharing?: () => void;
  onBack: () => void;
  onSend: () => void;
  onOpenReceipt: () => void;
  onOpenProfile?: () => void;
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
  const isRememberedAlways = (v: string) =>
    profile.alwaysCover.some((x) => x.toLowerCase() === v.trim().toLowerCase());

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
      onOpenProfile={onOpenProfile}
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

      <ContextControls
        context={prepared.context}
        contextOn={prepared.contextOn}
        onChange={(choices, sex) => onUpdateContext(setContext(prepared, choices, sex))}
        onSaveAge={(age) => onUpdateContext(withAge(prepared, age))}
        saved={sharingChoices(profile)}
        onRemember={onRememberSharing}
      />

      {/* Fallback type-in box + Undo for covered-by-person items */}
      <Card className="mt-4">
        <h2 className="m-0 text-[19px] font-bold text-ink">Is anything else private?</h2>
        <p className="mt-1 text-[16px] text-ink-2">
          Tap a word above or type any name or phrase below to cover it before sending.
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label htmlFor="audit-manual-cover" className="sr-only">
            Word or phrase to cover
          </label>
          <input
            id="audit-manual-cover"
            name="audit-manual-cover"
            type="text"
            autoComplete="off"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyCover(manualInput);
              }
            }}
            placeholder="Example: Dr. Patel"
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
          <div className="mt-3 flex flex-col gap-2">
            {personCovered.map((d) => (
              <div key={d.value} className="flex flex-wrap items-center gap-2">
                <span className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-person-tint py-1 pl-3 pr-2 text-[16px] font-bold text-person-cover">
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
                {!isRememberedAlways(d.value) && (
                  <button
                    type="button"
                    onClick={() => onRememberAlways(d.value)}
                    className="min-h-[44px] px-2 text-[16px] font-bold text-vault underline underline-offset-4 hover:text-vault-dark"
                  >
                    Always cover this
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {showFirstSaveNotice && (
          <Notice tone="safe" className="mt-3">
            Pen Name will remember this on this device only. You can see and delete everything in Your privacy profile.
          </Notice>
        )}
      </Card>

      {prepared.detections.length > 0 && (
        <Card className="mt-4">
          <h2 className="m-0 text-[19px] font-bold text-ink">Covered on this bill</h2>
          <CoveredDetailsList
            items={prepared.detections.map((d) => ({
              value: d.value,
              type: d.type,
              source: d.source,
            }))}
            onUncover={onUncover}
            onForgetPhrase={onForgetPhrase}
            onNeverCover={onNeverCover}
          />
        </Card>
      )}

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
