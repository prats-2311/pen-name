import type { MouseEvent } from 'react';

export type ScreenId =
  | 'landing'
  | 'profile'
  | 'add'
  | 'device'
  | 'consent'
  | 'findings'
  | 'letter'
  | 'receipt'
  | 'share-add'
  | 'share-covered'
  | 'share-copy'
  | 'share-restore';

export const RELOAD_PRIVACY_NOTICE =
  "For your privacy, VaultScan doesn't keep your documents when the page reloads. Add them again to continue.";

export const ROUTE_PATHS: Record<ScreenId, string> = {
  landing: '/',
  add: '/check',
  device: '/check/cover',
  consent: '/check/review',
  findings: '/check/findings',
  letter: '/check/letter',
  'share-add': '/share',
  'share-covered': '/share/covered',
  'share-copy': '/share/copy',
  'share-restore': '/share/reply',
  profile: '/profile',
  receipt: '/how-it-ran',
};

export const SCREEN_TITLES: Record<ScreenId, string> = {
  landing: 'VaultScan — Check your medical bill',
  add: 'Step 1 of 5 · Add your medical bill · VaultScan',
  device: 'Step 2 of 5 · Covering on this device · VaultScan',
  consent: 'Step 3 of 5 · What will be sent · VaultScan',
  findings: 'Step 4 of 5 · Findings · VaultScan',
  letter: 'Step 5 of 5 · Your letter · VaultScan',
  'share-add': 'Share 1 of 4 · Add your documents · VaultScan',
  'share-covered': 'Share 2 of 4 · What we covered · VaultScan',
  'share-copy': 'Share 3 of 4 · Your safe copy · VaultScan',
  'share-restore': 'Share 4 of 4 · Fill your details back in · VaultScan',
  profile: 'Your privacy profile · VaultScan',
  receipt: 'How this ran · VaultScan',
};

const PATH_TO_SCREEN = new Map<string, ScreenId>(
  (Object.entries(ROUTE_PATHS) as Array<[ScreenId, string]>).map(([screen, path]) => [path, screen])
);

export function normalizePathname(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

export function screenFromPath(pathname: string): ScreenId | null {
  return PATH_TO_SCREEN.get(normalizePathname(pathname)) ?? null;
}

export function midFlowFallback(screen: ScreenId): 'add' | 'share-add' | null {
  if (
    screen === 'device' ||
    screen === 'consent' ||
    screen === 'findings' ||
    screen === 'letter' ||
    screen === 'receipt'
  ) {
    return 'add';
  }
  if (screen === 'share-covered' || screen === 'share-copy' || screen === 'share-restore') {
    return 'share-add';
  }
  return null;
}

export function isModifiedClick(e: MouseEvent<HTMLAnchorElement>): boolean {
  return e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0;
}
