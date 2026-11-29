import { useState, useRef } from 'react';
import { coverInShare, setShareContext, uncoverInShare, type ShareBundle } from '../engine/share';
import type { PrivacyProfile } from '../engine/profile';
import type { Detection } from '../engine/types';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ContextControls } from '../ui/ContextControls';
import { CoveredDetailsList, type CoveredItemRow } from '../ui/CoveredDetailsList';
import { Notice } from '../ui/Notice';
import { formatSeconds, type ShareTelemetry } from '../ui/ReceiptPanel';
import { ScreenShell, ShareStatusPill } from '../ui/ScreenShell';
import { TokenText } from '../ui/TokenText';

export function ShareS2Covered({
  bundle,
  shareTelemetry,
  profile,
  showFirstSaveNotice,
  onUpdateBundle,
  onRememberAlways,
  onForgetPhrase,
  onNeverCover,
  onBack,
  onNext,
  onOpenReceipt,
  onOpenProfile,
}: {
  bundle: ShareBundle;
  shareTelemetry: ShareTelemetry;
  profile: PrivacyProfile;
  showFirstSaveNotice?: boolean;
  onUpdateBundle: (next: ShareBundle) => void;
  onRememberAlways: (phrase: string) => void;
  onForgetPhrase: (phrase: string) => void;
  onNeverCover: (phrase: string) => void;
  onBack: () => void;
  onNext: () => void;
  onOpenReceipt: () => void;
  onOpenProfile?: () => void;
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
  const allDetections = bundle.docs.flatMap((d) => d.detections);
  const findDetectionMeta = (val: string): Pick<Detection, 'type' | 'source'> => {
    const match = allDetections.find((d) => d.value === val);
    return match ? { type: match.type, source: match.source } : { type: 'OTHER', source: 'rules' };
  };
  const coveredItems: CoveredItemRow[] = tokenEntries.map(([token, value]) => ({
    token,
    value,
    ...findDetectionMeta(value),
  }));
  const personCoveredValues = Array.from(
    new Set(allDetections.filter((d) => d.source === 'person').map((d) => d.value))
  );
  const profileCoveredCount = new Set(
    allDetections.filter((d) => d.source === 'profile').map((d) => d.value)
  ).size;
  const isRememberedAlways = (v: string) =>
    profile.alwaysCover.some((x) => x.toLowerCase() === v.trim().toLowerCase());

  return (
    <ScreenShell
      stepLabel="Share · 2 of 4"
      onBack={onBack}
      statusPill={<ShareStatusPill readyForUser={false} />}
      shareTelemetry={shareTelemetry}
      showReceiptSidebar
      onOpenReceipt={onOpenReceipt}
      onOpenProfile={onOpenProfile}
    >
      <h1 className="mt-5 text-[30px] font-extrabold leading-[1.16] tracking-[-0.015em]">
        What we covered
      </h1>
      <p className="mt-2.5 text-[18px] leading-relaxed text-ink-2">
        Personal details removed on your device in{' '}
        <strong className="tabular text-ink">{formatSeconds(bundle.localMs)}</strong> using {engineLabel}. Tap any word to cover it across every document.
      </p>

      {profileCoveredCount > 0 && (
        <Notice tone="safe" className="mt-4">
          {profileCoveredCount} {profileCoveredCount === 1 ? 'item' : 'items'} covered from your profile.
        </Notice>
      )}

      {bundle.localError && (
        <Notice tone="caution" className="mt-4">
          Gemini Nano could not finish ({bundle.localError}), so Pen Name used its built-in rules only.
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
          <label htmlFor="share-manual-cover" className="sr-only">
            Word or phrase to cover
          </label>
          <input
            id="share-manual-cover"
            name="share-manual-cover"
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
            placeholder="Example: MEMORIAL REGIONAL"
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

        {personCoveredValues.length > 0 && (
          <div className="mt-3 flex flex-col gap-2">
            {personCoveredValues.map((val) => (
              <div key={val} className="flex flex-wrap items-center gap-2">
                <span className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-person-tint px-3.5 text-[16px] font-bold text-person-cover">
                  <span>{val}</span>
                </span>
                {!isRememberedAlways(val) && (
                  <button
                    type="button"
                    onClick={() => onRememberAlways(val)}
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

      {/* Covered details summary */}
      <Card className="mt-4">
        <h2 className="m-0 text-[19px] font-bold text-ink">
          Covered details ({tokenEntries.length})
        </h2>
        <p className="mt-1 text-[16px] text-ink-2">
          Stays in memory on this device while this tab is open.
        </p>
        <CoveredDetailsList
          items={coveredItems}
          onUncover={(val) => onUpdateBundle(uncoverInShare(bundle, val))}
          onForgetPhrase={(val) => {
            onForgetPhrase(val);
            onUpdateBundle(uncoverInShare(bundle, val));
          }}
          onNeverCover={(val) => {
            onNeverCover(val);
            onUpdateBundle(uncoverInShare(bundle, val));
          }}
        />
      </Card>

      {/* Optional context toggles */}
      <ContextControls
        context={bundle.context}
        contextOn={bundle.contextOn}
        onChange={(choices, sex) => onUpdateBundle(setShareContext(bundle, choices, sex))}
        onSaveAge={(age) => {
          if (!Number.isInteger(age) || age < 0 || age > 129) {
            throw new Error('Enter an age between 0 and 129.');
          }
          onUpdateBundle({
            ...bundle,
            context: {
              ...bundle.context,
              age: age >= 90 ? '90 or older' : age,
              ageCorrected: true,
            },
          });
        }}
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
