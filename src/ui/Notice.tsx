import type { ReactNode } from 'react';
import { CheckCircleIcon, InfoIcon, LockKeyIcon, WarningIcon, XCircleIcon } from './icons';

const TONES = {
  info: { cls: 'bg-surface border border-line text-ink-2', Icon: InfoIcon, role: 'status' as const },
  covered: { cls: 'bg-covered-tint text-covered-ink', Icon: LockKeyIcon, role: 'status' as const },
  safe: { cls: 'bg-covered-tint text-covered-ink', Icon: CheckCircleIcon, role: 'status' as const },
  caution: { cls: 'bg-caution-tint text-caution-ink', Icon: WarningIcon, role: 'status' as const },
  error: { cls: 'bg-blocked-tint text-blocked-ink', Icon: XCircleIcon, role: 'alert' as const },
};

export function Notice({
  tone,
  children,
  className = '',
}: {
  tone: keyof typeof TONES;
  children?: ReactNode;
  className?: string;
}) {
  const { cls, Icon, role } = TONES[tone];
  const empty = children === null || children === undefined || children === false || children === '';
  return (
    <div
      role={role}
      className={empty ? 'sr-only' : `flex items-start gap-3 rounded-control px-4 py-3.5 text-[17px] leading-snug ${cls} ${className}`}
    >
      {!empty && (
        <>
          <Icon aria-hidden="true" size={22} weight="bold" className="mt-0.5 flex-none" />
          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">{children}</div>
        </>
      )}
    </div>
  );
}
