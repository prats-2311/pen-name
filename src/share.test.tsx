// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App, { type AppDeps } from './App';
import * as shareEngine from './engine/share';
import type { AuditResult } from './engine/types';

function makeDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  return {
    nanoAvailable: async () => false,
    nanoFindPii: async () => [],
    nanoReadImage: async () => '',
    cloudAudit: async (safeText: string): Promise<AuditResult> => ({
      findings: [],
      letter: safeText,
      inferenceSource: 'in_cloud',
      sentChars: safeText.length,
      model: 'gemini-3.5-flash',
      attempts: 1,
    }),
    ...overrides,
  };
}

describe('VaultScan "Take it to any AI" flow (Checkpoint D)', () => {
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

  it('Landing and Screen 1 offer "Take it to any AI" entry points and pitch line', async () => {
    const user = userEvent.setup();
    render(<App deps={makeDeps()} />);

    expect(
      screen.getByText(/Audit it here, or take the safe copy to any AI you already use\./i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Get a safe copy for ChatGPT or Gemini/i })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Check a bill/i }));
    const linkBtn = screen.getByRole('link', { name: /Get a safe copy for ChatGPT or Gemini/i });
    expect(linkBtn).toBeInTheDocument();

    await user.click(linkBtn);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Add your documents/i);
  });

  it('Sample bill + EOB covers across documents, hides names/filenames on S3, supports tap-to-cover and exact download filenames, and restores on S4', async () => {
    const user = userEvent.setup();

    // Spy on anchor downloads to assert exact filenames
    const capturedDownloads: string[] = [];
    const origCreateElement = document.createElement.bind(document);
    const createSpy = vi.spyOn(document, 'createElement').mockImplementation((tagName: string, options?: ElementCreationOptions) => {
      const el = origCreateElement(tagName, options);
      if (tagName.toLowerCase() === 'a') {
        vi.spyOn(el as HTMLAnchorElement, 'click').mockImplementation(() => {
          capturedDownloads.push((el as HTMLAnchorElement).download);
        });
      }
      return el;
    });
    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => 'blob:mock');
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    }

    try {
      render(<App deps={makeDeps()} />);
      await user.click(screen.getByRole('link', { name: /Get a safe copy for ChatGPT or Gemini/i }));

      // S1: add sample bill + EOB
      await user.click(screen.getByRole('button', { name: /Add sample bill and insurance letter/i }));
      expect(screen.getByText('er-bill-sample.txt')).toBeInTheDocument();
      expect(screen.getByText('eob-sample.txt')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /Cover personal details/i }));

      // S2: Cross-document covering proof note appears and Maria Alvarez is covered in both docs
      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/What we covered/i);
      });
      expect(
        screen.getByText(/Covered in every document, not just where it was first found\./i)
      ).toBeInTheDocument();

      // Tap-to-cover on S2 updates every document
      const coverInput = screen.getByLabelText(/Word or phrase to cover/i);
      await user.type(coverInput, 'MEMORIAL REGIONAL HEALTH SYSTEM');
      await user.click(screen.getByRole('button', { name: /^Cover this$/i }));

      // Proceed to S3
      await user.click(screen.getByRole('button', { name: /See your safe copy/i }));
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Your safe copy/i);

      const preview = screen.getByTestId('share-preview').textContent ?? '';
      expect(preview).toContain('Document 1 of 2');
      expect(preview).toContain('Document 2 of 2');
      expect(preview).toContain('[PERSON_NAME_1]');
      expect(preview).toContain('[OTHER_1]');
      expect(preview).not.toContain('Maria Alvarez');
      expect(preview).not.toContain('MEMORIAL REGIONAL HEALTH SYSTEM');
      expect(preview).not.toContain('er-bill-sample.txt');
      expect(preview).not.toContain('eob-sample.txt');
      // Copy hygiene: forbidden legal/privacy terms must never appear
      expect(document.body.textContent ?? '').not.toMatch(/HIPAA compliant|de-identified|anonymous/i);

      await user.click(screen.getByRole('button', { name: /Download \(\.txt\)/i }));
      expect(capturedDownloads).toContain('vaultscan-safe-copy.txt');

      // Check receipt reflects share path facts
      const sidebar = screen.getByRole('complementary', { name: /How this ran/i });
      expect(within(sidebar).getByText(/Nothing sent anywhere by VaultScan/i)).toBeInTheDocument();
      expect(within(sidebar).getByText(/2 documents/i)).toBeInTheDocument();

      // Go to S4
      await user.click(screen.getByRole('button', { name: /I have the reply/i }));
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Fill your details back in/i);
      expect(screen.getByText(/Closing the tab forgets/i)).toBeInTheDocument();

      const replyBox = screen.getByLabelText(/Paste the AI's reply/i);
      await user.click(replyBox);
      await user.paste('Dear [person_name_1], re \\[INSURANCE\\_ID\\_1\\]. Ask [PERSON_NAME_9].');
      await user.click(screen.getByRole('button', { name: /Fill in my details/i }));

      const restoredSurface = screen.getByTestId('restored-reply-surface');
      expect(restoredSurface).toHaveTextContent('Maria Alvarez');
      expect(restoredSurface).toHaveTextContent('AET-441092');
      expect(restoredSurface).toHaveTextContent('[PERSON_NAME_9]');
      expect(
        screen.getByText((_, el) => el?.tagName === 'SPAN' && /Filled in 2 details on this device\./i.test(el.textContent ?? ''))
      ).toBeInTheDocument();
      expect(
        screen.getByText(/The AI used 1 token VaultScan didn't create: \[PERSON_NAME_9\]\. We left it as it is\./i)
      ).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /Download \(\.txt\)/i }));
      expect(capturedDownloads).toContain('vaultscan-reply.txt');
    } finally {
      createSpy.mockRestore();
    }
  });

  it('S3 shows danger Notice and disables Copy and Download when shareText throws', async () => {
    const user = userEvent.setup();
    const spy = vi.spyOn(shareEngine, 'shareText').mockImplementation(() => {
      throw new Error('Blocked: 1 personal detail(s) would leave the device');
    });

    try {
      render(<App deps={makeDeps()} />);
      await user.click(screen.getByRole('link', { name: /Get a safe copy for ChatGPT or Gemini/i }));
      await user.click(screen.getByRole('button', { name: /Add sample bill and insurance letter/i }));
      await user.click(screen.getByRole('button', { name: /Cover personal details/i }));
      await user.click(await screen.findByRole('button', { name: /See your safe copy/i }));

      expect(screen.getByRole('alert')).toHaveTextContent(/Blocked: 1 personal detail/i);
      expect(screen.getByRole('button', { name: /Copy safe copy/i })).toBeDisabled();
      expect(screen.getByRole('button', { name: /Download \(\.txt\)/i })).toBeDisabled();
    } finally {
      spy.mockRestore();
    }
  });
});
