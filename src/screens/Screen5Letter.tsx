import { useEffect, useMemo, useState } from 'react';
import type { Prepared, ScanResult } from '../engine/pipeline';
import { DEVICE_FINDINGS_INTRO } from '../engine/letter';
import { WrongPasscodeError } from '../engine/historyLock';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Notice } from '../ui/Notice';
import type { RunTelemetry } from '../ui/ReceiptPanel';
import { ScreenShell } from '../ui/ScreenShell';
import { renderHighlightedValues } from '../ui/TokenText';
import { isModifiedClick } from '../ui/routes';
import { CopyIcon, DownloadSimpleIcon, PrinterIcon } from '../ui/icons';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function renderLetterContent(
  text: string,
  isCloud: boolean,
  restoredValues: string[],
  animateSettle: boolean
) {
  const renderSegment = (segment: string) =>
    isCloud ? segment : renderHighlightedValues(segment, restoredValues, animateSettle);

  const idx = text.indexOf(DEVICE_FINDINGS_INTRO);
  if (idx === -1) {
    return renderSegment(text);
  }

  const before = text.slice(0, idx).replace(/\n+$/, '');
  const rest = text.slice(idx);
  const gapMatch = rest.match(/\n\s*\n/);
  const devicePara =
    gapMatch && gapMatch.index !== undefined ? rest.slice(0, gapMatch.index) : rest;
  const after =
    gapMatch && gapMatch.index !== undefined
      ? rest.slice(gapMatch.index).replace(/^\n+/, '')
      : '';

  return (
    <>
      {before && <div>{renderSegment(before)}</div>}
      <div
        data-testid="device-added-paragraph"
        className="my-4 rounded-r-control border-l-[3px] border-vault bg-vault-tint/40 px-3.5 py-2.5"
      >
        <div className="mb-1 text-[16px] font-bold text-vault-ink">Added on your device</div>
        <div>{renderSegment(devicePara)}</div>
      </div>
      {after && <div>{renderSegment(after)}</div>}
    </>
  );
}

export function Screen5Letter({
  prepared,
  result,
  telemetry,
  savedRecordId,
  historyLocked = false,
  historyNeedsPasscode = false,
  onKeepCheck,
  onOpenHistory,
  onBack,
  onStartOver,
  onOpenReceipt,
  onOpenProfile,
}: {
  prepared: Prepared;
  result: ScanResult;
  telemetry: RunTelemetry;
  savedRecordId?: string | null;
  historyLocked?: boolean;
  historyNeedsPasscode?: boolean;
  onKeepCheck?: (passcode?: string) => Promise<void> | void;
  onOpenHistory?: () => void;
  onBack: () => void;
  onStartOver: () => void;
  onOpenReceipt: () => void;
  onOpenProfile?: () => void;
}) {
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  // Requirement (6): play token-to-details fill-in once automatically on arrival (unless reduced motion), then show toggle
  const [settled, setSettled] = useState<boolean>(reducedMotion);
  const [viewMode, setViewMode] = useState<'filled' | 'cloud'>(reducedMotion ? 'filled' : 'cloud');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [passcode, setPasscode] = useState('');
  const [keeping, setKeeping] = useState(false);
  const [keepError, setKeepError] = useState<string | null>(null);

  useEffect(() => {
    if (reducedMotion) {
      setSettled(true);
      setViewMode('filled');
      return;
    }
    setSettled(false);
    setViewMode('cloud');
    const timer = window.setTimeout(() => {
      setSettled(true);
      setViewMode('filled');
    }, 650);
    return () => window.clearTimeout(timer);
  }, [reducedMotion, result.letter]);

  const restoredValues = Object.values(prepared.tokenMap);

  const handleCopy = async () => {
    setCopyError(null);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(result.letter);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError('Could not copy automatically — select the letter above to copy.');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([result.letter], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'penname-dispute-letter.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print?.();
  };

  const handleKeepSubmit = async () => {
    if (!onKeepCheck) return;
    setKeepError(null);
    setKeeping(true);
    try {
      await onKeepCheck(historyLocked && historyNeedsPasscode ? passcode : undefined);
      setPasscode('');
    } catch (err) {
      if (err instanceof WrongPasscodeError) {
        setKeepError("That passcode doesn't open these checks.");
      } else {
        setKeepError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setKeeping(false);
    }
  };

  return (
    <ScreenShell
      stepLabel="Step 5 of 5"
      onBack={onBack}
      result={result}
      telemetry={telemetry}
      showReceiptSidebar
      onOpenReceipt={onOpenReceipt}
      onOpenProfile={onOpenProfile}
    >
      <h1 className="mt-5 text-[30px] font-extrabold leading-[1.16] tracking-[-0.015em]">
        Your letter is ready
      </h1>
      <p className="mt-2.5 text-[18px] leading-relaxed text-ink-2">
        {settled
          ? 'Google wrote this without knowing your name. Your device filled it in.'
          : 'Filling in your personal details on this device…'}
      </p>

      {settled && (
        <div data-print-hide className="mt-4">
          <div className="inline-flex rounded-control bg-neutral-tint p-1" role="group" aria-label="Letter view">
            <button
              type="button"
              aria-pressed={viewMode === 'filled'}
              onClick={() => setViewMode('filled')}
              className={`min-h-[44px] rounded-[10px] px-3.5 text-[16px] font-bold transition-colors ${
                viewMode === 'filled' ? 'bg-surface text-ink' : 'text-ink-2 hover:text-ink'
              }`}
            >
              Filled in on your device
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'cloud'}
              onClick={() => setViewMode('cloud')}
              className={`min-h-[44px] rounded-[10px] px-3.5 text-[16px] font-bold transition-colors ${
                viewMode === 'cloud' ? 'bg-surface text-ink' : 'text-ink-2 hover:text-ink'
              }`}
            >
              As Google wrote it
            </button>
          </div>
        </div>
      )}

      <article
        data-testid="letter-surface"
        aria-live="polite"
        className="mt-4 whitespace-pre-wrap break-words rounded-panel border border-line bg-surface p-5 text-[17px] leading-[1.58] text-ink"
      >
        {renderLetterContent(
          viewMode === 'cloud' ? result.safeLetter : result.letter,
          viewMode === 'cloud',
          restoredValues,
          !reducedMotion
        )}
      </article>

      <div data-print-hide className="mt-5 flex flex-col gap-3 sm:flex-row">
        <Button variant="primary" onClick={handleCopy} className="sm:flex-1 sm:px-3">
          <CopyIcon aria-hidden="true" size={20} weight="bold" />
          <span role="status" aria-live="polite" className="whitespace-nowrap">{copied ? 'Copied' : 'Copy letter'}</span>
        </Button>
        <Button variant="secondary" onClick={handleDownload} title="Download as a .txt file" className="sm:flex-1 sm:px-3">
          <DownloadSimpleIcon aria-hidden="true" size={20} weight="bold" />
          <span className="whitespace-nowrap">Download</span>
        </Button>
        <Button variant="secondary" onClick={handlePrint} className="sm:flex-1 sm:px-3">
          <PrinterIcon aria-hidden="true" size={20} weight="bold" />
          <span className="whitespace-nowrap">Print</span>
        </Button>
      </div>

      <Notice tone="error" className="mt-3">
        {copyError}
      </Notice>

      {onKeepCheck && (
        <Card data-print-hide className="mt-5">
          <h2 className="m-0 text-[19px] font-bold text-ink">Keep this check on this device?</h2>
          <p className="mt-1.5 mb-0 text-[16px] leading-relaxed text-ink-2">
            {historyLocked
              ? 'Saves the date, what was flagged and your letter, encrypted with your passcode on this computer.'
              : "Saves the date, what was flagged and your letter, in this browser on this computer only. It isn't encrypted, and anyone using this browser could open it. The bill itself is never saved. You can lock your past checks with a passcode."}
          </p>
          {!savedRecordId ? (
            <div className="mt-3.5 flex flex-col gap-3">
              {historyLocked && historyNeedsPasscode && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="step5-keep-passcode" className="text-[16px] font-bold text-ink">
                    Passcode
                  </label>
                  <input
                    id="step5-keep-passcode"
                    name="step5-keep-passcode"
                    type="password"
                    autoComplete="current-password"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    className="min-h-[48px] w-full rounded-control border border-line-strong bg-surface px-3.5 text-[16px] text-ink"
                  />
                </div>
              )}
              {keepError && (
                <Notice tone="error">
                  {keepError}
                </Notice>
              )}
              <Button variant="secondary" onClick={handleKeepSubmit} disabled={keeping}>
                {keeping
                  ? historyLocked && historyNeedsPasscode
                    ? 'Unlocking…'
                    : 'Saving…'
                  : 'Keep it'}
              </Button>
            </div>
          ) : (
            <div
              role="status"
              className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-control bg-covered-tint px-3.5 py-2.5 text-[16px] text-covered-ink"
            >
              <span className="font-bold">Saved to Your past checks</span>
              {onOpenHistory && (
                <a
                  href="/history"
                  onClick={(e) => {
                    if (!isModifiedClick(e)) {
                      e.preventDefault();
                      onOpenHistory();
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center font-bold text-covered-ink underline underline-offset-4 hover:opacity-85"
                >
                  Open Your past checks
                </a>
              )}
            </div>
          )}
        </Card>
      )}

      <Card data-print-hide className="mt-6">
        <h2 className="m-0 mb-2.5 text-[19px] font-bold text-ink">What to do next</h2>
        <ol className="m-0 list-decimal space-y-2 pl-5 text-[17px] leading-relaxed text-ink-2">
          <li>Ask the hospital for a full itemized bill with CPT and revenue codes.</li>
          <li>Ask your insurer for the Explanation of Benefits (EOB) for this visit.</li>
          <li>Call the billing office and reference the flagged lines above.</li>
        </ol>
      </Card>

      <div data-print-hide className="mt-5">
        <Button variant="quiet" onClick={onStartOver}>
          Check another bill
        </Button>
      </div>
    </ScreenShell>
  );
}
