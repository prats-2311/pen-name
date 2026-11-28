import { useState } from 'react';
import { restoreReply, type RestoredReply, type ShareBundle } from '../engine/share';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import type { ShareTelemetry } from '../ui/ReceiptPanel';
import { ScreenShell, ShareStatusPill } from '../ui/ScreenShell';
import { renderHighlightedValues } from '../ui/TokenText';
import { CopyIcon, DownloadSimpleIcon } from '../ui/icons';

export function ShareS4Restore({
  bundle,
  shareTelemetry,
  onRecordRestored,
  onBack,
  onStartOver,
  onOpenReceipt,
  onOpenProfile,
}: {
  bundle: ShareBundle;
  shareTelemetry: ShareTelemetry;
  onRecordRestored: (count: number) => void;
  onBack: () => void;
  onStartOver: () => void;
  onOpenReceipt: () => void;
  onOpenProfile?: () => void;
}) {
  const [replyInput, setReplyInput] = useState('');
  const [restored, setRestored] = useState<RestoredReply | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  const handleRestore = () => {
    const res = restoreReply(replyInput, bundle.tokenMap);
    setRestored(res);
    setCopied(false);
    setCopyError(null);
    onRecordRestored(res.restored);
  };

  const handleCopy = async () => {
    if (!restored) return;
    setCopyError(null);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(restored.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError('Could not copy automatically — select the text above to copy.');
    }
  };

  const handleDownload = () => {
    if (!restored) return;
    const blob = new Blob([restored.text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'penname-reply.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const tokenValues = Object.values(bundle.tokenMap);

  return (
    <ScreenShell
      stepLabel="Share · 4 of 4"
      onBack={onBack}
      statusPill={<ShareStatusPill readyForUser />}
      shareTelemetry={shareTelemetry}
      showReceiptSidebar
      onOpenReceipt={onOpenReceipt}
      onOpenProfile={onOpenProfile}
    >
      <h1 className="mt-5 text-[30px] font-extrabold leading-[1.16] tracking-[-0.015em]">
        Fill your details back in
      </h1>
      <p className="mt-2.5 text-[18px] leading-relaxed text-ink-2">
        Paste the AI&apos;s answer below. Pen Name replaces every placeholder token with your real details on this device.
      </p>

      <div className="mt-5">
        <label htmlFor="ai-reply-input" className="mb-2 block text-[19px] font-bold text-ink">
          Paste the AI&apos;s reply
        </label>
        <textarea
          id="ai-reply-input"
          name="ai-reply-input"
          value={replyInput}
          onChange={(e) => setReplyInput(e.target.value)}
          rows={6}
          placeholder="Paste the answer or draft letter from your AI chat here..."
          className="w-full rounded-control border border-line-strong bg-surface p-4 text-[16px] leading-relaxed text-ink placeholder:text-ink-3"
        />
        <div className="mt-3">
          <Button variant="primary" onClick={handleRestore} disabled={!replyInput.trim()}>
            Fill in my details
          </Button>
        </div>
      </div>

      {restored && (
        <section aria-live="polite" className="mt-6 space-y-4">
          <Notice tone="safe">
            <span>
              Filled in <strong className="tabular">{restored.restored}</strong>{' '}
              {restored.restored === 1 ? 'detail' : 'details'} on this device.
            </span>
          </Notice>

          {restored.unknown.length > 0 && (
            <Notice tone="caution">
              {restored.unknown.length === 1
                ? `The AI used 1 token Pen Name didn't create: ${restored.unknown[0]}. We left it as it is.`
                : `The AI used ${restored.unknown.length} tokens Pen Name didn't create: ${restored.unknown.join(', ')}. We left them as they are.`}
            </Notice>
          )}

          <article
            data-testid="restored-reply-surface"
            className="whitespace-pre-wrap break-words rounded-panel border border-line bg-surface p-5 text-[17px] leading-[1.6] text-ink"
          >
            {renderHighlightedValues(restored.text, tokenValues)}
          </article>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button variant="primary" onClick={handleCopy} className="sm:flex-1 sm:px-3">
              <CopyIcon aria-hidden="true" size={20} weight="bold" />
              <span role="status" aria-live="polite" className="whitespace-nowrap">{copied ? 'Copied' : 'Copy reply'}</span>
            </Button>
            <Button variant="secondary" onClick={handleDownload} title="Download as a .txt file" className="sm:flex-1 sm:px-3">
              <DownloadSimpleIcon aria-hidden="true" size={20} weight="bold" />
              <span className="whitespace-nowrap">Download</span>
            </Button>
          </div>

          <Notice tone="error">{copyError}</Notice>
        </section>
      )}

      <p className="mt-5 text-[16px] text-ink-3">
        Your personal details stay in this tab only. Closing the tab forgets them.
      </p>

      <div className="mt-5 flex flex-col gap-2">
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
        <Button variant="quiet" onClick={onStartOver}>
          Start over
        </Button>
      </div>
    </ScreenShell>
  );
}
