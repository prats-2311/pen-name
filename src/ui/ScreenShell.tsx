import type { ReactNode } from 'react';
import type { ScanResult } from '../engine/pipeline';
import { ArrowLeftIcon, CloudIcon, LockKeyIcon } from './icons';
import { ReceiptPanel, type RunTelemetry, type ShareTelemetry } from './ReceiptPanel';
import { isModifiedClick } from './routes';

export function ShareStatusPill({ readyForUser }: { readyForUser: boolean }) {
  return (
    <div className="inline-flex min-h-[34px] max-w-full items-center gap-2 rounded-full bg-covered-tint px-3 py-1 text-[16px] font-bold leading-tight text-covered-ink">
      <LockKeyIcon aria-hidden="true" size={18} weight="bold" className="flex-none" />
      <span className="break-words">
        {readyForUser ? 'Pen Name sends nothing — you choose where it goes' : 'Nothing sent yet'}
      </span>
    </div>
  );
}

export function PrivacyStatusPill({
  result,
  sending,
  sendError,
}: {
  result?: ScanResult | null;
  sending?: boolean;
  sendError?: string | null;
}) {
  if (sending || (sendError && !result)) {
    // The leak guard throws before anything leaves; any other error happened after the covered text was sent.
    const text = sending
      ? 'Sending to Google, no personal details'
      : /^Blocked:|leak/i.test(sendError ?? '')
        ? 'Nothing sent'
        : 'Review did not finish, no personal details sent';
    return (
      <div className="inline-flex min-h-[34px] max-w-full items-center gap-2 rounded-full bg-covered-tint px-3 py-1 text-[16px] font-bold leading-tight text-covered-ink">
        <LockKeyIcon aria-hidden="true" size={18} weight="bold" className="flex-none" />
        <span className="break-words">{text}</span>
      </div>
    );
  }
  if (result) {
    return (
      <div className="inline-flex min-h-[34px] max-w-full items-center gap-2 rounded-full bg-vault-tint px-3 py-1 text-[16px] font-bold leading-tight text-vault-ink">
        <CloudIcon aria-hidden="true" size={18} weight="bold" className="flex-none" />
        <span className="tabular break-words">
          Sent to Google: {result.sentChars} characters, no personal details
        </span>
      </div>
    );
  }
  return (
    <div className="inline-flex min-h-[34px] items-center gap-2 rounded-full bg-covered-tint px-3 py-1 text-[16px] font-bold leading-tight text-covered-ink">
      <LockKeyIcon aria-hidden="true" size={18} weight="bold" className="flex-none" />
      <span>Nothing sent yet</span>
    </div>
  );
}

export function ScreenShell({
  stepLabel,
  onBack,
  backLabel = 'Back',
  result,
  statusPill,
  telemetry,
  shareTelemetry,
  showReceiptSidebar = false,
  onOpenReceipt,
  onOpenProfile,
  children,
}: {
  stepLabel?: string;
  onBack?: () => void;
  backLabel?: string;
  result?: ScanResult | null;
  statusPill?: ReactNode;
  telemetry?: RunTelemetry;
  shareTelemetry?: ShareTelemetry;
  showReceiptSidebar?: boolean;
  onOpenReceipt?: () => void;
  onOpenProfile?: () => void;
  children: ReactNode;
}) {
  const pill = statusPill ?? (
    <PrivacyStatusPill result={result} sending={telemetry?.sending} sendError={telemetry?.sendError} />
  );
  return (
    <div className="min-h-screen bg-ground text-ink">
      <a
        href="#main"
        data-print-hide
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-vault focus:px-4 focus:py-2 focus:text-[16px] focus:font-bold focus:text-white"
      >
        Skip to main content
      </a>
      <header data-print-hide className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center justify-between gap-3 px-6 pt-4 pb-2">
        <div className="flex min-w-0 items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label={backLabel}
              className="-ml-2.5 flex h-11 w-11 flex-none items-center justify-center rounded-xl text-ink hover:bg-neutral-tint"
            >
              <ArrowLeftIcon aria-hidden="true" size={24} />
            </button>
          )}
          <span className="text-[18px] font-bold text-ink">Pen Name</span>
          {stepLabel && <span className="ml-2 text-[16px] font-bold text-ink-3">{stepLabel}</span>}
        </div>
        {onOpenProfile ? (
          <a
            href="/profile"
            onClick={(e) => {
              if (!isModifiedClick(e)) {
                e.preventDefault();
                onOpenProfile();
              }
            }}
            title="Open Your privacy profile"
            className="inline-flex min-h-[44px] items-center rounded-full text-left no-underline hover:opacity-90"
          >
            {pill}
          </a>
        ) : (
          pill
        )}
      </header>

      <div
        className={
          showReceiptSidebar
            ? 'mx-auto w-full max-w-[1040px] px-6 pb-10 pt-3 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8'
            : 'mx-auto w-full max-w-[640px] px-6 pb-10 pt-3'
        }
      >
        <main id="main" tabIndex={-1} className="min-w-0 focus:outline-none">
          {children}
          {showReceiptSidebar && onOpenReceipt && (
            <div data-print-hide className="mt-4 lg:hidden">
              <button
                type="button"
                onClick={onOpenReceipt}
                className="min-h-[44px] w-full text-center text-[17px] font-medium text-ink-2 underline underline-offset-4 hover:text-ink"
              >
                How this ran
              </button>
            </div>
          )}
        </main>

        {showReceiptSidebar && (telemetry || shareTelemetry) && (
          <aside data-print-hide aria-label="How this ran" className="hidden lg:sticky lg:top-6 lg:block">
            <ReceiptPanel telemetry={telemetry} shareTelemetry={shareTelemetry} compact />
          </aside>
        )}
      </div>
    </div>
  );
}
