import type { Prepared, ScanResult } from '../engine/pipeline';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { CoveredDetailsList } from '../ui/CoveredDetailsList';
import { Notice } from '../ui/Notice';
import { formatSeconds, type RunTelemetry } from '../ui/ReceiptPanel';
import { ScreenShell } from '../ui/ScreenShell';
import { TokenText } from '../ui/TokenText';
import { CheckCircleIcon, PauseIcon } from '../ui/icons';

export function Screen2OnDevice({
  nanoReady,
  telemetry,
  localStepTimes,
  readError,
  onBack,
  onRetryRead,
  onContinue,
  onOpenReceipt,
  onOpenProfile,
  onUncover,
  onForgetPhrase,
  onNeverCover,
  result,
}: {
  nanoReady: boolean | null;
  telemetry: RunTelemetry;
  localStepTimes: {
    readMs?: number;
    readStatus: 'pending' | 'running' | 'done' | 'error';
    coverStatus: 'pending' | 'running' | 'done' | 'error';
    checkStatus: 'pending' | 'running' | 'done' | 'error';
  };
  readError?: string | null;
  onBack: () => void;
  onRetryRead?: () => void;
  onContinue: () => void;
  onOpenReceipt: () => void;
  onOpenProfile?: () => void;
  onUncover?: (value: string) => void;
  onForgetPhrase?: (value: string) => void;
  onNeverCover?: (value: string) => void;
  result?: ScanResult | null;
}) {
  const { prepared } = telemetry;

  // Build token list matching detections in order
  const reverseToken = new Map<string, string>();
  if (prepared) {
    for (const [tok, val] of Object.entries(prepared.tokenMap)) {
      reverseToken.set(val, tok);
    }
  }
  const profileCount = prepared ? prepared.detections.filter((d) => d.source === 'profile').length : 0;

  return (
    <ScreenShell
      stepLabel="Step 2 of 5"
      onBack={onBack}
      result={result}
      telemetry={telemetry}
      showReceiptSidebar
      onOpenReceipt={onOpenReceipt}
      onOpenProfile={onOpenProfile}
    >
      <h1 className="mt-5 text-[30px] font-extrabold leading-[1.16] tracking-[-0.015em]">
        Covering your personal details on this device
      </h1>
      <p className="mt-2.5 text-[18px] leading-relaxed text-ink-2">
        Everything below stays on your phone or laptop. Nothing has been sent.
      </p>

      {/* Live progress by step with real elapsed times */}
      <section aria-live="polite" className="mt-6 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-3 rounded-control border border-line bg-surface px-4 py-3.5">
          <div className="flex items-center gap-2.5 text-[17px] font-bold">
            {localStepTimes.readStatus === 'done' ? (
              <CheckCircleIcon aria-hidden="true" size={22} weight="bold" className="flex-none text-covered" />
            ) : (
              <PauseIcon aria-hidden="true" size={22} weight="bold" className="flex-none text-vault" />
            )}
            <span className={localStepTimes.readStatus === 'done' ? 'text-covered-ink' : 'text-ink'}>
              Reading your bill
            </span>
          </div>
          <span className="tabular text-[16px] text-ink-3">
            {localStepTimes.readStatus === 'running'
              ? 'In progress…'
              : localStepTimes.readStatus === 'done' && localStepTimes.readMs !== undefined
                ? formatSeconds(localStepTimes.readMs)
                : localStepTimes.readStatus === 'error'
                  ? 'Stopped'
                  : 'Waiting'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-control border border-line bg-surface px-4 py-3.5">
          <div className="flex items-center gap-2.5 text-[17px] font-bold">
            {localStepTimes.coverStatus === 'done' ? (
              <CheckCircleIcon aria-hidden="true" size={22} weight="bold" className="flex-none text-covered" />
            ) : (
              <PauseIcon aria-hidden="true" size={22} weight="bold" className="flex-none text-vault" />
            )}
            <span className={localStepTimes.coverStatus === 'done' ? 'text-covered-ink' : 'text-ink'}>
              Finding personal details
            </span>
          </div>
          <span className="tabular text-[16px] text-ink-3">
            {localStepTimes.coverStatus === 'running'
              ? 'In progress…'
              : prepared
                ? formatSeconds(prepared.localMs)
                : 'Waiting'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-control border border-line bg-surface px-4 py-3.5">
          <div className="flex items-center gap-2.5 text-[17px] font-bold">
            {localStepTimes.checkStatus === 'done' ? (
              <CheckCircleIcon aria-hidden="true" size={22} weight="bold" className="flex-none text-covered" />
            ) : (
              <PauseIcon aria-hidden="true" size={22} weight="bold" className="flex-none text-vault" />
            )}
            <span className={localStepTimes.checkStatus === 'done' ? 'text-covered-ink' : 'text-ink'}>
              Checking the arithmetic
            </span>
          </div>
          <span className="tabular text-[16px] text-ink-3">
            {localStepTimes.checkStatus === 'running'
              ? 'In progress…'
              : prepared
                ? `${prepared.deviceFindings.length} ${prepared.deviceFindings.length === 1 ? 'finding' : 'findings'}`
                : 'Waiting'}
          </span>
        </div>
      </section>

      {localStepTimes.readStatus === 'running' && (
        <div className="mt-4 overflow-hidden rounded-panel border border-line bg-surface p-4" aria-hidden="true">
          <div className="relative h-20 rounded-control bg-ground p-3">
            <div className="h-2 w-2/3 rounded bg-line" />
            <div className="mt-2.5 h-2 w-5/6 rounded bg-line" />
            <div className="mt-2.5 h-2 w-1/2 rounded bg-line" />
            <div className="vs-scan absolute inset-x-0 top-2 h-0.5 bg-vault opacity-60" />
          </div>
        </div>
      )}

      {readError && (
        <div className="mt-5 flex flex-col gap-3">
          <Notice tone="error">{readError}</Notice>
          <div className="flex flex-col gap-2 sm:flex-row">
            {onRetryRead && (
              <Button variant="primary" onClick={onRetryRead}>
                Try reading photo again
              </Button>
            )}
            <Button variant="secondary" onClick={onBack}>
              Paste text or use sample instead
            </Button>
          </div>
        </div>
      )}

      {/* Requirement (4): Show Nano guide ONLY when nanoAvailable() is false */}
      {nanoReady === false && (
        <section className="mt-5 flex flex-col gap-3">
          <Notice tone="caution">
            This browser can&apos;t run Gemini Nano, so VaultScan used its built-in rules only. Nothing has been sent.
          </Notice>
          <details className="rounded-panel border border-line bg-surface p-4">
            <summary className="cursor-pointer text-[17px] font-bold text-ink">
              Turn on Gemini Nano in Chrome
            </summary>
            <div className="mt-3 space-y-2 text-[16px] leading-relaxed text-ink-2">
              <p className="m-0">Open <code>chrome://flags</code> in Chrome Desktop and set:</p>
              <ul className="m-0 list-disc space-y-1 pl-5">
                <li><code>#optimization-guide-on-device-model</code> → Enabled BypassPerfRequirement</li>
                <li><code>#prompt-api-for-gemini-nano</code> → Enabled</li>
                <li><code>#prompt-api-for-gemini-nano-multimodal-input</code> → Enabled</li>
              </ul>
              <p className="m-0">Then relaunch Chrome.</p>
            </div>
          </details>
        </section>
      )}

      {prepared?.localError && (
        <Notice tone="caution" className="mt-5">
          Gemini Nano could not finish ({prepared.localError}), so VaultScan used its built-in rules only. Nothing has been sent.
        </Notice>
      )}

      {prepared && (
        <>
          {profileCount > 0 && (
            <Notice tone="safe" className="mt-5">
              {profileCount} {profileCount === 1 ? 'item' : 'items'} covered from your profile.
            </Notice>
          )}

          <Card className="mt-5">
            <h2 className="m-0 text-[19px] font-bold text-ink">Stays on this device</h2>
            <p className="mt-1 text-[16px] text-ink-2">
              Name, date of birth, SSN, insurance ID, address, account number: covered before anything is sent.
            </p>
            <CoveredDetailsList
              items={prepared.detections.map((d) => ({
                token: reverseToken.get(d.value),
                value: d.value,
                type: d.type,
                source: d.source,
              }))}
              onUncover={onUncover}
              onForgetPhrase={onForgetPhrase}
              onNeverCover={onNeverCover}
            />
          </Card>

          <Card className="mt-4">
            <h2 className="m-0 mb-2 text-[19px] font-bold text-ink">Covered bill preview</h2>
            <div className="whitespace-pre-wrap break-words text-[16px] leading-[1.65] text-ink">
              <TokenText text={prepared.safeText} tokenMap={prepared.tokenMap} detections={prepared.detections} />
            </div>
          </Card>

          <div className="mt-7">
            <Button variant="primary" onClick={onContinue}>
              Review what will be sent
            </Button>
          </div>
        </>
      )}
    </ScreenShell>
  );
}
