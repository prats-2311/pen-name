import type { ReactNode } from 'react';
import {
  CheckCircleIcon,
  CloudIcon,
  DeviceMobileIcon,
  InfoIcon,
  LockKeyIcon,
  WarningIcon,
  XCircleIcon,
} from './icons';

export type ChipTone = 'covered' | 'vault' | 'caution' | 'blocked' | 'person' | 'neutral';

const TONES: Record<ChipTone, { cls: string; Icon: typeof CheckCircleIcon }> = {
  covered: { cls: 'bg-covered-tint text-covered-ink', Icon: LockKeyIcon },
  vault: { cls: 'bg-vault-tint text-vault-ink', Icon: CloudIcon },
  caution: { cls: 'bg-caution-tint text-caution-ink', Icon: WarningIcon },
  blocked: { cls: 'bg-blocked-tint text-blocked-ink', Icon: XCircleIcon },
  person: { cls: 'bg-person-tint text-person-cover', Icon: DeviceMobileIcon },
  neutral: { cls: 'bg-neutral-tint text-ink-2', Icon: InfoIcon },
};

export function Chip({
  tone,
  children,
  icon,
  className = '',
}: {
  tone: ChipTone;
  children: ReactNode;
  icon?: typeof CheckCircleIcon;
  className?: string;
}) {
  const { cls, Icon: DefaultIcon } = TONES[tone];
  const Icon = icon ?? DefaultIcon;
  return (
    <span
      className={`inline-flex min-h-[34px] items-center gap-2 self-start rounded-full py-1 pl-2.5 pr-3.5 text-[16px] font-bold leading-tight ${cls} ${className}`}
    >
      <Icon aria-hidden="true" size={20} weight="bold" className="flex-none" />
      <span>{children}</span>
    </span>
  );
}
