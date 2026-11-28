import { PROTECTED } from '../engine/profile';
import type { Detection } from '../engine/types';
import { formatTokenLabel } from './TokenText';

export interface CoveredItemRow {
  token?: string;
  value: string;
  type: Detection['type'];
  source: Detection['source'];
}

function detectorLabel(source: Detection['source']): string {
  if (source === 'rules') return 'Rules';
  if (source === 'nano') return 'Gemini Nano';
  if (source === 'both') return 'Both';
  if (source === 'profile') return 'From your profile';
  return 'You';
}

const KIND_LABELS: Record<Detection['type'], string> = {
  PERSON_NAME: 'Name',
  DATE_OF_BIRTH: 'Date of birth',
  SERVICE_DATE: 'Date',
  SSN: 'SSN',
  PHONE: 'Phone',
  EMAIL: 'Email',
  ADDRESS: 'Address',
  ACCOUNT_NUMBER: 'Account ID',
  INSURANCE_ID: 'Member ID',
  PROVIDER_NAME: 'Provider',
  OTHER: 'Added detail',
};

export function CoveredDetailsList({
  items,
  onUncover,
  onForgetPhrase,
  onNeverCover,
}: {
  items: CoveredItemRow[];
  onUncover?: (value: string) => void;
  onForgetPhrase?: (value: string) => void;
  onNeverCover?: (value: string) => void;
}) {
  if (items.length === 0) {
    return (
      <p className="mt-3 text-[16px] text-ink-3">
        No personal details detected automatically. You can cover any word manually.
      </p>
    );
  }

  return (
    <>
      <ul className="mt-3 divide-y divide-line">
        {items.map((d, i) => {
          const isProtected = PROTECTED.has(d.type);
          const showActions = !isProtected && (onUncover || onForgetPhrase || onNeverCover);
          return (
            <li
              key={`${d.type}-${d.value}-${i}`}
              className="flex flex-col gap-1.5 py-2.5 text-[16px]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-bold ${
                      d.source === 'profile'
                        ? 'border border-covered bg-covered-tint/35 text-covered-ink underline decoration-covered/70 underline-offset-2'
                        : d.source === 'person'
                          ? 'bg-person-tint text-person-cover'
                          : 'bg-covered-tint text-covered-ink'
                    }`}
                  >
                    {d.token ? formatTokenLabel(d.token) : KIND_LABELS[d.type]}
                  </span>
                  <span className="ml-2 break-words text-ink-2">{d.value}</span>
                </div>
                <span className="text-[16px] text-ink-3">{detectorLabel(d.source)}</span>
              </div>

              {showActions && (
                <span className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-1">
                  {onUncover && (
                    <button
                      type="button"
                      onClick={() => onUncover(d.value)}
                      className="min-h-[44px] text-left text-[16px] font-medium text-vault underline underline-offset-4 hover:text-vault-dark"
                    >
                      Show it this time
                    </button>
                  )}
                  {d.source === 'profile' && onForgetPhrase && (
                    <button
                      type="button"
                      onClick={() => onForgetPhrase(d.value)}
                      className="min-h-[44px] text-left text-[16px] font-medium text-ink-2 underline underline-offset-4 hover:text-ink"
                    >
                      Stop covering it
                    </button>
                  )}
                  {onNeverCover && (
                    <button
                      type="button"
                      onClick={() => onNeverCover(d.value)}
                      className="min-h-[44px] text-left text-[16px] font-medium text-ink-2 underline underline-offset-4 hover:text-ink"
                    >
                      Never cover this
                    </button>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 mb-0 text-[16px] text-ink-3">
        IDs and contact details always stay covered.
      </p>
    </>
  );
}
