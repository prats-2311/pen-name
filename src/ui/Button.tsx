import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { isModifiedClick } from './routes';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'quiet';

const BASE =
  'inline-flex w-full items-center justify-center gap-2 rounded-control text-[19px] font-bold motion-safe:transition-transform motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'min-h-[58px] bg-vault px-5 text-white hover:bg-vault-dark',
  secondary: 'min-h-[58px] border-2 border-ink bg-transparent px-5 text-ink hover:bg-surface',
  danger: 'min-h-[58px] bg-blocked px-5 text-white hover:brightness-95',
  quiet: 'min-h-[44px] bg-transparent px-3 text-[17px] font-medium text-ink-2 underline underline-offset-4 hover:text-ink',
};

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; children: ReactNode }) {
  return <button type={type} {...props} className={`${BASE} ${VARIANTS[variant]} ${className}`} />;
}

export function ButtonLink({
  variant = 'primary',
  href,
  onNavigate,
  onClick,
  className = '',
  children,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  variant?: ButtonVariant;
  href: string;
  onNavigate?: () => void;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      {...props}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented && onNavigate && !isModifiedClick(e)) {
          e.preventDefault();
          onNavigate();
        }
      }}
      className={`${BASE} no-underline ${VARIANTS[variant]} ${className}`}
    >
      {children}
    </a>
  );
}
