import { useState, useRef } from 'react';
import { coverInShare, setShareContext, type ShareBundle } from '../engine/share';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ContextControls } from '../ui/ContextControls';
import { Notice } from '../ui/Notice';
import { formatSeconds, type ShareTelemetry } from '../ui/ReceiptPanel';
import { ScreenShell, ShareStatusPill } from '../ui/ScreenShell';
import { TokenText, formatTokenLabel } from '../ui/TokenText';

export function ShareS2Covered({
  bundle,
  shareTelemetry,
  onUpdateBundle,
  onBack,
  onNext,
  onOpenReceipt,
}: {
  bundle: ShareBundle;
  shareTelemetry: ShareTelemetry;
  onUpdateBundle: (next: ShareBundle) => void;
  onBack: () => void;
  onNext: () => void;
  onOpenReceipt: () => void;
}) {
  const [selectedPhrase, setSelectedPhrase] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [coverFeedback, setCoverFeedback] = useState<string | null>(null);
  const docsContainerRef = useRef<HTMLDivElement>(null);

  const crossDocCovered = bundle.docs.some((doc) => {
    const ownValues = new Set(doc.detections.map((d) => d.value));
    return Object.values(bundle.tokenMap).some(
      (val) => val && doc.rawText.includes(val) && !ownValues.has(val)
    );
  });

  const handleMouseOrTouchEnd = () => {
    const sel = window.getSelection()?.toString().trim().replace(/\s+/g, ' ') ?? '';
    if (sel.length >= 2 && bundle.docs.some((d) => d.rawText.includes(sel))) {
      setSelectedPhrase(sel);
      setCoverFeedback(null);
    }
  };

  const applyCover = (phrase: string) => {
    const v = phrase.trim();
    if (!v) return;
    if (!bundle.docs.some((d) => d.rawText.includes(v))) {
      setCoverFeedback(`"${v}" was not found in your documents.`);
      return;
    }
    onUpdateBundle(coverInShare(bundle, v));
    setSelectedPhrase('');
    setManualInput('');
    setCoverFeedback(null);
  };

  const engineLabel = bundle.localEngine === 'rules+nano' ? 'Rules + Gemini Nano' : 'Rules only';
  const tokenEntries = Object.entries(bundle.tokenMap);

  return (
    <ScreenShell
      stepLabel="Share · 2 of 4"
      onBack={onBack}
      statusPill={<ShareStatusPill readyForUser={false} />}
      shareTelemetry={shareTelemetry}
      showReceiptSidebar
      onOpenReceipt={onOpenReceipt}
    >
      <h1 className="mt-5 text-[30px] font-extrabold leading-[1.16] tracking-[-0.015em]">
        What we covered
      </h1>
      <p className="mt-2.5 text-[18px] leading-relaxed text-ink-2">
        Personal details removed on your device in{' '}
        <strong className="tabular text-ink">{formatSeconds(bundle.localMs)}</strong> using {engineLabel}. Tap any word to cover it across every document.
      </p>

      {bundle.localError && (
        <Notice tone="caution" className="mt-4">
          Gemini Nano could not finish ({bundle.localError}), so VaultScan used its built-in rules only.
        </Notice>
      )}

      {crossDocCovered && (
        <Notice tone="safe" className="mt-4">
          Covered in every document, not just where it was first found.
        </Notice>
      )}

      <div ref={docsContainerRef} onMouseUp={handleMouseOrTouchEnd} onTouchEnd={handleMouseOrTouchEnd} className="mt-5 flex flex-col gap-4">
        {bundle.docs.map((doc, idx) => (
          <Card key={doc.id}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
              <span className="break-words text-[17px] font-bold text-ink">{doc.name}</span>
              <span className="text-[16px] text-ink-3">
                Document {idx + 1} of {bundle.docs.length}
              </span>
            </div>
            <div className="whitespace-pre-wrap break-words text-[16px] leading-[1.75] text-ink">
              <TokenText
                text={doc.safeText}
                tokenMap={bundle.tokenMap}
                detections={doc.detections}
                onPickWord={(word) => {
                  setSelectedPhrase(word);
                  setCoverFeedback(null);
                }}
              />
            </div>
          </Card>
        ))}

        {selectedPhrase && (
          <div
            data-testid="share-selection-bar"
            className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-vault-tint p-3.5"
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
      </div>

      {/* Tap-to-cover fallback input */}
      <Card className="mt-4">
        <h2 className="m-0 text-[19px] font-bold text-ink">Is anything else private?</h2>
        <p className="mt-1 text-[16px] text-ink-2">
          Type any phrase or name to cover it across all documents.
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
            placeholder="Example: MEMORIAL REGIONAL"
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
      </Card>

      {/* Covered details summary */}
      <Card className="mt-4">
        <h2 className="m-0 text-[19px] font-bold text-ink">
          Covered details ({tokenEntries.length})
        </h2>
        <p className="mt-1 text-[16px] text-ink-2">
          Stays in memory on this device while this tab is open.
        </p>
        {tokenEntries.length === 0 ? (
          <p className="mt-2.5 text-[16px] text-ink-3">No personal details detected automatically.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {tokenEntries.map(([tok, val]) => (
              <li key={tok} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[16px]">
                <div className="min-w-0">
                  <span className="inline-flex items-center rounded-full bg-covered-tint px-2.5 py-0.5 font-bold text-covered-ink">
                    {formatTokenLabel(tok)}
                  </span>
                  <span className="ml-2 break-words text-ink-2">{val}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Optional context toggles */}
      <ContextControls
        context={bundle.context}
        contextOn={bundle.contextOn}
        onChange={(choices, sex) => onUpdateBundle(setShareContext(bundle, choices, sex))}
      />

      <div className="mt-7 flex flex-col gap-3">
        <Button variant="primary" onClick={onNext}>
          See your safe copy
        </Button>
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
      </div>
    </ScreenShell>
  );
}
