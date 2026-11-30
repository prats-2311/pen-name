import type { Prepared, ScanResult } from '../engine/pipeline';
import type { ModelConfig } from '../engine/config';
import type { ShareBundle } from '../engine/share';
import { Chip } from './Chip';
import { Card } from './Card';

export interface RunTelemetry {
  inputKind: 'photo' | 'sample' | 'paste' | 'pdf' | null;
  photoReadMs?: number;
  photoReading?: boolean;
  prepared?: Prepared | null;
  preparing?: boolean;
  sending?: boolean;
  sendError?: string | null;
  result?: ScanResult | null;
  modelConfig?: ModelConfig | null;
  explanations?: Record<string, { text: string; inferenceSource?: 'on_device' | 'in_cloud' }>;
}

export interface ShareTelemetry {
  docCount: number;
  preparing?: boolean;
  bundle?: ShareBundle | null;
  safeCopyChars?: number | null;
  safeCopyBlocked?: string | null;
  restoredCount?: number | null;
}

export function formatSeconds(ms: number): string {
  if (ms < 100) return '< 0.1 s';
  return `${(ms / 1000).toFixed(1)} s`;
}

function summarizeDetections(prepared: Prepared): string {
  const total = prepared.detections.length;
  if (total === 0) return '0 details covered';
  let rules = 0;
  let nano = 0;
  let both = 0;
  let person = 0;
  let profile = 0;
  for (const d of prepared.detections) {
    if (d.source === 'rules') rules += 1;
    else if (d.source === 'nano') nano += 1;
    else if (d.source === 'both') both += 1;
    else if (d.source === 'person') person += 1;
    else if (d.source === 'profile') profile += 1;
  }
  const parts: string[] = [];
  if (rules > 0) parts.push(`${rules} rules`);
  if (nano > 0) parts.push(`${nano} Nano`);
  if (both > 0) parts.push(`${both} both`);
  if (person > 0) parts.push(`${person} you`);
  if (profile > 0) parts.push(`${profile} profile`);
  return `${total} ${total === 1 ? 'detail' : 'details'} covered (${parts.join(', ')})`;
}

export function ReceiptPanel({
  telemetry,
  shareTelemetry,
  compact = false,
}: {
  telemetry?: RunTelemetry;
  shareTelemetry?: ShareTelemetry;
  compact?: boolean;
}) {
  if (shareTelemetry) {
    const { docCount, preparing, bundle, safeCopyChars, safeCopyBlocked, restoredCount } = shareTelemetry;
    const tokenCount = bundle ? Object.keys(bundle.tokenMap).length : 0;
    const engineLabel = bundle?.localEngine === 'rules+nano' ? 'Rules + Gemini Nano' : 'Rules only';
    const shareProfileCount = bundle
      ? new Set(bundle.docs.flatMap((d) => d.detections.filter((x) => x.source === 'profile').map((x) => x.value))).size
      : 0;
    const rows = [
      {
        label: 'Sending',
        value: 'Nothing sent anywhere by Pen Name (you choose where it goes)',
      },
      {
        label: 'Covering details',
        value: preparing
          ? 'Running on this device…'
          : bundle
            ? `${engineLabel}, on this device · ${formatSeconds(bundle.localMs)}`
            : 'Waiting',
      },
      {
        label: 'Documents covered',
        value: `${docCount} ${docCount === 1 ? 'document' : 'documents'}`,
      },
      {
        label: 'Details covered',
        value: bundle ? `${tokenCount} ${tokenCount === 1 ? 'detail' : 'details'}` : 'Waiting',
      },
      {
        label: 'Covered from your profile',
        value: bundle ? `${shareProfileCount}` : '0',
      },
      {
        label: 'Safe copy',
        value: safeCopyBlocked
          ? 'Blocked on this device'
          : safeCopyChars !== undefined && safeCopyChars !== null
            ? `${safeCopyChars} characters`
            : 'Ready when covered',
      },
      {
        label: 'Reply filled in',
        value:
          restoredCount !== undefined && restoredCount !== null
            ? `On this device · ${restoredCount} ${restoredCount === 1 ? 'detail' : 'details'}`
            : 'Waiting for reply',
      },
    ];

    return (
      <Card className={compact ? 'p-4' : 'p-5'}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <h2 className="text-[19px] font-bold text-ink">How this ran</h2>
          <Chip tone="covered">On this device only</Chip>
        </div>
        <dl className="divide-y divide-line">
          {rows.map((row) => (
            <div key={row.label} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <dt className="text-[16px] font-bold text-ink">{row.label}</dt>
              <dd className="tabular m-0 text-[16px] leading-snug text-ink-2 sm:text-right">{row.value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    );
  }

  if (!telemetry) return null;
  const { inputKind, photoReadMs, photoReading, prepared, preparing, sending, sendError, result, modelConfig, explanations } = telemetry;

  let photoValue = 'Waiting for bill';
  if (photoReading) {
    photoValue = 'Gemini Nano, on this device · reading…';
  } else if (photoReadMs !== undefined) {
    photoValue = `Gemini Nano, on this device · ${formatSeconds(photoReadMs)}`;
  } else if (inputKind === 'sample') {
    photoValue = 'Sample bill, on this device';
  } else if (inputKind === 'paste') {
    photoValue = 'Pasted text, on this device';
  } else if (inputKind === 'pdf') {
    photoValue = 'PDF text, read on this device (pdf.js)';
  }

  let coverValue = 'Waiting';
  if (preparing) {
    coverValue = 'Running on this device…';
  } else if (prepared) {
    const engineLabel =
      prepared.localEngine === 'rules+nano' ? 'Rules + Gemini Nano' : 'Rules only';
    coverValue = `${engineLabel}, on this device · ${formatSeconds(prepared.localMs)} · ${summarizeDetections(prepared)}`;
  }

  let checksValue = 'Waiting';
  if (prepared) {
    const n = prepared.deviceFindings.length;
    checksValue = `On this device · ${n} ${n === 1 ? 'finding' : 'findings'}`;
  }

  let reviewValue = 'Not sent yet';
  if (sending) {
    reviewValue = 'In the cloud · reviewing…';
  } else if (sendError) {
    reviewValue = /leak/i.test(sendError) ? 'Stopped on this device before sending' : 'Review did not finish';
  } else if (result) {
    const where = result.inferenceSource === 'on_device' ? 'on_device' : (result.inferenceSource ?? 'in_cloud');
    reviewValue = `${result.model}, in the cloud (${where}) · ${formatSeconds(result.cloudMs)} · ${result.sentChars} characters sent · attempt ${result.attempts}${result.appCheckMs !== undefined ? ` · App Check token ${formatSeconds(result.appCheckMs)}` : ''}`;
  }

  const letterValue = result ? 'On this device' : 'Waiting';

  const profileCount = prepared ? prepared.detections.filter((d) => d.source === 'profile').length : 0;

  const rows = [
    { label: inputKind === 'photo' ? 'Reading the photo' : 'Reading the bill', value: photoValue },
    { label: 'Covering details', value: coverValue },
    { label: 'Covered from your profile', value: prepared ? `${profileCount}` : '0' },
    { label: 'Bill checks', value: checksValue },
    { label: 'Review', value: reviewValue },
  ];

  if (modelConfig?.source === 'remote') {
    rows.push({
      label: 'Cloud model',
      value: `${modelConfig.audit} (set by Remote Config)`,
    });
  }

  if (explanations && Object.keys(explanations).length > 0) {
    const list = Object.values(explanations);
    const onDevice = list.filter((e) => e.inferenceSource === 'on_device').length;
    const inCloud = list.length - onDevice;
    let where = 'On this device';
    if (onDevice > 0 && inCloud > 0) {
      where = `${onDevice} on this device, ${inCloud} in cloud`;
    } else if (inCloud > 0) {
      where = 'In the cloud';
    }
    rows.push({
      label: 'Charge explanation',
      value: `${where} · ${list.length} ${list.length === 1 ? 'charge explained' : 'charges explained'}`,
    });
  }

  // Only report what Firebase told us: a review it accepted, or an App Check rejection.
  const appCheckFailed = !!sendError && /app ?check/i.test(sendError);
  const appCheck = result
    ? { chip: 'App Check: verified', tone: 'covered' as const, row: 'Verified by Firebase on the review request' }
    : appCheckFailed
      ? { chip: 'App Check: failed', tone: 'blocked' as const, row: 'Firebase rejected this browser’s App Check token' }
      : { chip: 'App Check: on', tone: 'neutral' as const, row: 'Checked when the review is sent' };

  rows.push(
    { label: 'Letter filled in', value: letterValue },
    { label: 'App Check', value: appCheck.row },
  );

  return (
    <Card className={compact ? 'p-4' : 'p-5'}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <h2 className="text-[19px] font-bold text-ink">How this ran</h2>
        <Chip tone={appCheck.tone}>{appCheck.chip}</Chip>
      </div>
      <dl className="divide-y divide-line">
        {rows.map((row) => (
          <div key={row.label} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <dt className="text-[16px] font-bold text-ink">{row.label}</dt>
            <dd className="tabular m-0 text-[16px] leading-snug text-ink-2 sm:text-right">{row.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
