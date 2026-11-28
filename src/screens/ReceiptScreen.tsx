import type { ScanResult } from '../engine/pipeline';
import { Button } from '../ui/Button';
import { ReceiptPanel, type RunTelemetry, type ShareTelemetry } from '../ui/ReceiptPanel';
import { ScreenShell, ShareStatusPill } from '../ui/ScreenShell';

export function ReceiptScreen({
  telemetry,
  shareTelemetry,
  result,
  onBack,
  onOpenProfile,
}: {
  telemetry?: RunTelemetry;
  shareTelemetry?: ShareTelemetry;
  result?: ScanResult | null;
  onBack: () => void;
  onOpenProfile?: () => void;
}) {
  return (
    <ScreenShell
      onBack={onBack}
      result={result}
      onOpenProfile={onOpenProfile}
      statusPill={shareTelemetry ? <ShareStatusPill readyForUser={Boolean(shareTelemetry.bundle)} /> : undefined}
    >
      <h1 className="mt-5 text-[30px] font-extrabold leading-[1.16] tracking-[-0.015em]">
        How this ran
      </h1>
      <p className="mt-2.5 text-[18px] leading-relaxed text-ink-2">
        Every step below comes directly from this run, with nothing simulated.
      </p>

      <div className="mt-5">
        <ReceiptPanel telemetry={telemetry} shareTelemetry={shareTelemetry} />
      </div>

      <div className="mt-7">
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
      </div>
    </ScreenShell>
  );
}
