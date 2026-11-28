import type { Detection } from '../engine/types';
import type { TokenMap } from '../engine/tokens';

const TYPE_LABELS: Record<string, string> = {
  PERSON_NAME: 'Name',
  DATE_OF_BIRTH: 'Date of birth',
  SSN: 'SSN',
  INSURANCE_ID: 'Insurance ID',
  ADDRESS: 'Address',
  ACCOUNT_NUMBER: 'Account #',
  PHONE: 'Phone',
  EMAIL: 'Email',
  PROVIDER_NAME: 'Doctor or hospital',
  SERVICE_DATE: 'Service date',
  OTHER: 'Covered by you',
};

export function renderHighlightedValues(text: string, values: string[], animateSettle = false) {
  const unique = Array.from(new Set(values.filter((v) => v && text.includes(v)))).sort(
    (a, b) => b.length - a.length
  );
  if (unique.length === 0) return text;

  const escaped = unique.map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(${escaped.join('|')})`, 'g');
  const parts = text.split(re);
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

export function formatTokenLabel(token: string): string {
  const m = token.match(/^\[([A-Z_]+)_(\d+)\]$/);
  if (!m) return token;
  const label = TYPE_LABELS[m[1]] ?? m[1].toLowerCase().replace(/_/g, ' ');
  return `${label} ${m[2]}`;
}

export function TokenText({
  text,
  tokenMap,
  detections = [],
  onPickWord,
  highlightPerson,
}: {
  text: string;
  tokenMap?: TokenMap;
  detections?: Detection[];
  onPickWord?: (word: string) => void;
  highlightPerson?: boolean;
}) {
  const personValues = new Set(detections.filter((d) => d.source === 'person').map((d) => d.value));
  const parts = text.split(/(\[[A-Z_]+_\d+\])/g);

  return (
    <>
      {parts.map((part, idx) => {
        if (/^\[[A-Z_]+_\d+\]$/.test(part)) {
          const original = tokenMap?.[part];
          const matchedDet = original ? detections.find((d) => d.value === original) : undefined;
          const isPerson = matchedDet?.source === 'person' || part.startsWith('[OTHER_') && matchedDet?.source !== 'profile';
          const isProfile = matchedDet?.source === 'profile';
          const pillCls = isProfile
            ? 'border border-covered bg-covered-tint/35 text-covered-ink underline decoration-covered/70 underline-offset-2'
            : isPerson && (highlightPerson ?? true)
              ? 'bg-person-tint text-person-cover'
              : 'bg-covered-tint text-covered-ink';
          return (
            <span
              key={idx}
              title={isProfile ? 'From your profile' : undefined}
              className={`mx-0.5 inline-flex items-center rounded-full px-2.5 py-0.5 text-[16px] font-bold leading-snug ${pillCls}`}
            >
              {formatTokenLabel(part)}
            </span>
          );
        }

        if (!onPickWord) {
          return <span key={idx}>{part}</span>;
        }

        const segments = part.split(/(\s+)/);
        return (
          <span key={idx}>
            {segments.map((seg, sIdx) => {
              if (!seg || /^\s+$/.test(seg) || !/[A-Za-z0-9]/.test(seg)) {
                return <span key={sIdx}>{seg}</span>;
              }
              const cleaned = seg.replace(/^[,;:()]+|[,;:()]+$/g, '');
              return (
                <button
                  key={sIdx}
                  type="button"
                  onClick={() => onPickWord(cleaned || seg)}
                  className="inline rounded px-0.5 text-left text-ink transition-colors hover:bg-vault-tint focus-visible:bg-vault-tint"
                >
                  {seg}
                </button>
              );
            })}
          </span>
        );
      })}
    </>
  );
}
