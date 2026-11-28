import { useState } from 'react';
import { shareText, type ShareBundle } from '../engine/share';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Notice } from '../ui/Notice';
import type { ShareTelemetry } from '../ui/ReceiptPanel';
import { ScreenShell, ShareStatusPill } from '../ui/ScreenShell';
import { CopyIcon, DownloadSimpleIcon } from '../ui/icons';

export function ShareS3SafeCopy({
  bundle,
  shareTelemetry,
  onBack,
  onHaveReply,
  onOpenReceipt,
  onOpenProfile,
}: {
  bundle: ShareBundle;
  shareTelemetry: ShareTelemetry;
  onBack: () => void;
  onHaveReply: () => void;
  onOpenReceipt: () => void;
  onOpenProfile?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  let exportText = '';
  let guardError: string | null = null;
  try {
    exportText = shareText(bundle);
  } catch (e) {
    guardError = e instanceof Error ? e.message : String(e);
  }

  const handleCopy = async () => {
    if (guardError || !exportText) return;
    setCopyError(null);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(exportText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError('Could not copy automatically — select the text above to copy.');
    }
  };

  const handleDownload = () => {
    if (guardError || !exportText) return;
    const blob = new Blob([exportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'penname-safe-copy.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <ScreenShell
      stepLabel="Share · 3 of 4"
      onBack={onBack}
      statusPill={<ShareStatusPill readyForUser />}
      shareTelemetry={{
        ...shareTelemetry,
        safeCopyChars: guardError ? null : exportText.length,
        safeCopyBlocked: guardError,
      }}
      showReceiptSidebar
      onOpenReceipt={onOpenReceipt}
      onOpenProfile={onOpenProfile}
    >
      <h1 className="mt-5 text-[30px] font-extrabold leading-[1.16] tracking-[-0.015em]">
        Your safe copy
      </h1>
      <p className="mt-2.5 text-[18px] leading-relaxed text-ink-2">
        Personal details removed on your device. You choose where the safe copy goes — Pen Name never sends it anywhere.
      </p>

      {guardError ? (
        <Notice tone="error" className="mt-5">
          {guardError}
        </Notice>
      ) : (
        <>
          <Card className="mt-5">
            <div className="mb-2 flex items-center justify-between gap-2 border-b border-line pb-2 text-[16px] font-bold text-ink-2">
              <span>Exact text copied or downloaded</span>
              <span className="tabular">{exportText.length} characters</span>
            </div>
            <pre
              data-testid="share-preview"
              className="m-0 max-h-[380px] overflow-y-auto whitespace-pre-wrap break-words font-mono text-[16px] leading-[1.55] text-ink"
            >
              {exportText}
            </pre>
          </Card>

          <p className="mt-4 text-[17px] leading-relaxed text-ink-2">
            Paste it into ChatGPT, Gemini or any AI chat. When it answers, bring the reply back here.
          </p>
        </>
      )}

      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <Button variant="primary" onClick={handleCopy} disabled={Boolean(guardError)} className="sm:flex-1 sm:px-3">
          <CopyIcon aria-hidden="true" size={20} weight="bold" />
          <span role="status" aria-live="polite" className="whitespace-nowrap">{copied ? 'Copied' : 'Copy safe copy'}</span>
        </Button>
        <Button variant="secondary" onClick={handleDownload} title="Download as a .txt file" disabled={Boolean(guardError)} className="sm:flex-1 sm:px-3">
          <DownloadSimpleIcon aria-hidden="true" size={20} weight="bold" />
          <span className="whitespace-nowrap">Download</span>
        </Button>
      </div>

      {!guardError && (
        <Notice tone="error" className="mt-3">
          {copyError}
        </Notice>
      )}

      <div className="mt-6 flex flex-col gap-3">
        <Button variant="secondary" onClick={onHaveReply}>
          I have the reply
        </Button>
        <Button variant="quiet" onClick={onBack}>
          Back to what we covered
        </Button>
      </div>
    </ScreenShell>
  );
}
