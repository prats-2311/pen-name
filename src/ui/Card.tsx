import type { ReactNode } from 'react';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-panel border border-line bg-surface p-5 ${className}`}>
      {children}
    </section>
  );
}
