import { useEffect, useMemo, useState } from 'react';
import type { Prepared, ScanResult } from '../engine/pipeline';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Notice } from '../ui/Notice';
import type { RunTelemetry } from '../ui/ReceiptPanel';
import { ScreenShell } from '../ui/ScreenShell';
import { CopyIcon, DownloadSimpleIcon, PrinterIcon } from '../ui/icons';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function renderHighlightedLetter(letter: string, restoredValues: string[], animateSettle: boolean) {
  const unique = Array.from(new Set(restoredValues.filter((v) => v && letter.includes(v)))).sort(
    (a, b) => b.length - a.length
  );
  if (unique.length === 0) return letter;

  const escaped = unique.map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(${escaped.join('|')})`, 'g');
  const parts = letter.split(re);
  const valueSet = new Set(unique);

  return parts.map((part, idx) => {
    if (valueSet.has(part)) {
      return (
        <span
          key={idx}
          className={`${animateSettle ? 'vs-settle ' : ''}inline rounded-md bg-covered-tint px-1.5 py-0.5 font-bold text-covered-ink`}
        >
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function Screen5Letter({
  prepared,
  result,
  telemetry,
  onBack,
  onStartOver,
  onOpenReceipt,
}: {
  prepared: Prepared;
  result: ScanResult;
  telemetry: RunTelemetry;
  onBack: () => void;
  onStartOver: () => void;
  onOpenReceipt: () => void;
}) {
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  // Requirement (6): play token-to-details fill-in once automatically on arrival (unless reduced motion), then show toggle
  const [settled, setSettled] = useState<boolean>(reducedMotion);
  const [viewMode, setViewMode] = useState<'filled' | 'cloud'>(reducedMotion ? 'filled' : 'cloud');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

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
    a.download = 'vaultscan-dispute-letter.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print?.();
  };

  return (
    <ScreenShell
      stepLabel="Step 5 of 5"
      onBack={onBack}
      result={result}
      telemetry={telemetry}
      showReceiptSidebar
      onOpenReceipt={onOpenReceipt}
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
        {viewMode === 'cloud'
          ? result.safeLetter
          : renderHighlightedLetter(result.letter, restoredValues, !reducedMotion)}
      </article>

      <div data-print-hide className="mt-5 flex flex-col gap-3 sm:flex-row">
        <Button variant="primary" onClick={handleCopy} className="sm:flex-1">
          <CopyIcon aria-hidden="true" size={20} weight="bold" />
          <span role="status" aria-live="polite">{copied ? 'Copied' : 'Copy letter'}</span>
        </Button>
        <Button variant="secondary" onClick={handleDownload} className="sm:flex-1">
          <DownloadSimpleIcon aria-hidden="true" size={20} weight="bold" />
          <span>Download (.txt)</span>
        </Button>
        <Button variant="secondary" onClick={handlePrint} className="sm:flex-1">
          <PrinterIcon aria-hidden="true" size={20} weight="bold" />
          <span>Print</span>
        </Button>
      </div>

      <Notice tone="error" className="mt-3">
        {copyError}
      </Notice>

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
