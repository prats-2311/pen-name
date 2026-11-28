// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App, { type AppDeps } from './App';
import type { AuditResult } from './engine/types';

function makeDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  const cloudAudit = vi.fn(async (safeText: string): Promise<AuditResult> => ({
    findings: [
      {
        line: 'RX 00045 Acetaminophen 500mg — $92.00',
        issue: 'High charge for common medicine',
        reason: 'Routine oral acetaminophen is often priced much lower.',
        amount: 92,
        confidence: 'medium',
        source: 'cloud',
      },
    ],
    letter: 'To: Billing Office\nFrom: [PERSON_NAME_1]\nAccount #: [ACCOUNT_NUMBER_1]',
    inferenceSource: 'in_cloud',
    sentChars: safeText.length,
    model: 'gemini-3.5-flash',
    attempts: 1,
  }));

  return {
    nanoAvailable: async () => false,
    nanoFindPii: async () => [],
    nanoReadImage: async () => '',
    cloudAudit,
    ...overrides,
  };
}

function assertCleanUrl(url: string) {
  expect(url).not.toContain('?');
  expect(url).not.toContain('#');
  expect(url).not.toMatch(/Maria|Alvarez|Grace|Patel|PERSON_NAME|AET-441092|914-00-2817|\[/i);
}

describe('VaultScan real URL routes and history (Checkpoint F)', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: true,
        media: '',
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('1. Rendering at /share opens S1 and /profile opens Your privacy profile; entry links are real anchors', () => {
    window.history.replaceState(null, '', '/share');
    const { unmount } = render(<App deps={makeDeps()} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Add your documents/i);
    expect(document.title).toMatch(/Add your documents.*VaultScan/i);
    unmount();

    window.history.replaceState(null, '', '/profile');
    const u2 = render(<App deps={makeDeps()} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Your privacy profile/i);
    expect(document.title).toBe('Your privacy profile · VaultScan');
    u2.unmount();

    window.history.replaceState(null, '', '/');
    render(<App deps={makeDeps()} />);
    expect(screen.getByRole('link', { name: /Check a bill/i })).toHaveAttribute('href', '/check');
    expect(screen.getByRole('link', { name: /Get a safe copy for ChatGPT or Gemini/i })).toHaveAttribute(
      'href',
      '/share'
    );
    expect(screen.getByRole('link', { name: /Your privacy profile/i })).toHaveAttribute('href', '/profile');
  });

  it('2 & 6. Stepping to Step 3 updates location.pathname, document.title, h1 focus, and Back returns to Step 2 with same covered bill', async () => {
    const user = userEvent.setup();
    render(<App deps={makeDeps()} />);

    expect(window.location.pathname).toBe('/');
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    expect(window.location.pathname).toBe('/check');
    expect(document.activeElement?.tagName).toBe('H1');

    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    expect(window.location.pathname).toBe('/check/cover');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Review what will be sent/i })).toBeInTheDocument();
    });
    expect(document.activeElement?.tagName).toBe('H1');

    await user.click(screen.getByRole('button', { name: /Review what will be sent/i }));
    expect(window.location.pathname).toBe('/check/review');
    expect(document.title).toBe('Step 3 of 5 · What will be sent · VaultScan');
    expect(document.activeElement?.tagName).toBe('H1');

    // Browser Back returns to Step 2 with the exact same covered bill
    window.history.back();
    await waitFor(() => {
      expect(window.location.pathname).toBe('/check/cover');
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Covering your personal details/i);
    });
    expect(screen.getByText('Maria Alvarez')).toBeInTheDocument();
    expect(document.activeElement?.tagName).toBe('H1');
  });

  it('3. Reload/direct land on /check/review or /share/copy replaces path with /check or /share and shows calm privacy Notice', () => {
    window.history.replaceState(null, '', '/check/review');
    const { unmount } = render(<App deps={makeDeps()} />);
    expect(window.location.pathname).toBe('/check');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Add your medical bill/i);
    expect(
      screen.getByText(/For your privacy, VaultScan doesn't keep your documents when the page reloads\. Add them again to continue\./i)
    ).toBeInTheDocument();
    unmount();

    window.history.replaceState(null, '', '/share/copy');
    render(<App deps={makeDeps()} />);
    expect(window.location.pathname).toBe('/share');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Add your documents/i);
    expect(
      screen.getByText(/For your privacy, VaultScan doesn't keep your documents when the page reloads\. Add them again to continue\./i)
    ).toBeInTheDocument();
  });

  it('4 & 5. Back from Step 4 to Step 3 and Forward to Step 4 makes zero extra cloudAudit calls; URLs stay free of PII/tokens/? in both paths', async () => {
    const user = userEvent.setup();
    const deps = makeDeps();
    render(<App deps={deps} />);
    assertCleanUrl(window.location.href);

    // Audit path URLs
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    assertCleanUrl(window.location.href);

    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    assertCleanUrl(window.location.href);

    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));
    assertCleanUrl(window.location.href);

    await user.click(screen.getByRole('button', { name: /Send for review/i }));
    await waitFor(() => {
      expect(window.location.pathname).toBe('/check/findings');
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/We found/i);
    });
    assertCleanUrl(window.location.href);
    expect(deps.cloudAudit).toHaveBeenCalledTimes(1);

    // Browser Back to Step 3 — no resend
    window.history.back();
    await waitFor(() => {
      expect(window.location.pathname).toBe('/check/review');
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/What we'll send/i);
    });
    expect(deps.cloudAudit).toHaveBeenCalledTimes(1);

    // Browser Forward back to Step 4 — no resend!
    window.history.forward();
    await waitFor(() => {
      expect(window.location.pathname).toBe('/check/findings');
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/We found/i);
    });
    expect(deps.cloudAudit).toHaveBeenCalledTimes(1);

    // Continue to Step 5 and verify URL + Start over + Back fallback
    await user.click(screen.getByRole('button', { name: /See your letter/i }));
    expect(window.location.pathname).toBe('/check/letter');
    assertCleanUrl(window.location.href);

    await user.click(screen.getByRole('button', { name: /Check another bill/i }));
    expect(window.location.pathname).toBe('/check');

    // Back to a step whose data was cleared returns to /check instead of crashing
    window.history.back();
    await waitFor(() => {
      expect(window.location.pathname).toBe('/check');
    });

    // Share path URLs
    window.history.replaceState(null, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
    await waitFor(() => expect(window.location.pathname).toBe('/'));

    await user.click(screen.getByRole('link', { name: /Get a safe copy for ChatGPT or Gemini/i }));
    expect(window.location.pathname).toBe('/share');
    assertCleanUrl(window.location.href);

    await user.click(screen.getByRole('button', { name: /Add sample bill and insurance letter/i }));
    await user.click(screen.getByRole('button', { name: /Cover personal details/i }));
    await waitFor(() => expect(window.location.pathname).toBe('/share/covered'));
    assertCleanUrl(window.location.href);

    await user.click(screen.getByRole('button', { name: /See your safe copy/i }));
    expect(window.location.pathname).toBe('/share/copy');
    assertCleanUrl(window.location.href);

    await user.click(screen.getByRole('button', { name: /I have the reply/i }));
    expect(window.location.pathname).toBe('/share/reply');
    assertCleanUrl(window.location.href);
  });
});
