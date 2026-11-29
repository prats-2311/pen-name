import type { MouseEvent } from 'react';

export type ScreenId =
  | 'landing'
  | 'profile'
  | 'history'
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
  "For your privacy, Pen Name doesn't keep your documents when the page reloads. Add them again to continue.";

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
  history: '/history',
  receipt: '/how-it-ran',
};

export const SCREEN_TITLES: Record<ScreenId, string> = {
  landing: 'Pen Name — Check your medical bill',
  add: 'Step 1 of 5 · Add your medical bill · Pen Name',
  device: 'Step 2 of 5 · Covering on this device · Pen Name',
  consent: 'Step 3 of 5 · What will be sent · Pen Name',
  findings: 'Step 4 of 5 · Findings · Pen Name',
  letter: 'Step 5 of 5 · Your letter · Pen Name',
  'share-add': 'Share 1 of 4 · Add your documents · Pen Name',
  'share-covered': 'Share 2 of 4 · What we covered · Pen Name',
  'share-copy': 'Share 3 of 4 · Your safe copy · Pen Name',
  'share-restore': 'Share 4 of 4 · Fill your details back in · Pen Name',
  profile: 'Your privacy profile · Pen Name',
  history: 'Your past checks · Pen Name',
  receipt: 'How this ran · Pen Name',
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
