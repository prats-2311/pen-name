// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import App, { type AppDeps } from './App';

const deps: AppDeps = {
  nanoAvailable: async () => false,
  nanoFindPii: async () => [],
  nanoReadImage: async () => '',
  cloudAudit: async () => { throw new Error('not used'); },
};

describe('blocked site data', () => {
  afterEach(() => vi.restoreAllMocks());
  it('still opens when touching localStorage throws (Chrome with site data blocked)', () => {
    window.history.replaceState(null, '', '/');
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    });
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }) as unknown as typeof window.matchMedia;
    render(<App deps={deps} />);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
  });
});
