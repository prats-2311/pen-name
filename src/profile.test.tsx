// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App, { type AppDeps } from './App';
import { PROFILE_KEY, emptyProfile, remember, setCategory, loadProfile, saveProfile } from './engine/profile';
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

describe('VaultScan privacy profile (Checkpoint E)', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    localStorage.clear();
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

  it('1. Tap-to-cover + "Always cover this" stores phrase in localStorage with first-save explanation', async () => {
    const user = userEvent.setup();
    render(<App deps={makeDeps()} />);

    expect(localStorage.getItem(PROFILE_KEY)).toBeNull();

    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));

    await user.type(screen.getByLabelText(/Word or phrase to cover/i), 'Dr. Patel{Enter}');
    const alwaysBtn = screen.getByRole('button', { name: /Always cover this/i });
    await user.click(alwaysBtn);

    expect(
      screen.getByText(/VaultScan will remember this on this device only\. You can see and delete everything in Your privacy profile\./i)
    ).toBeInTheDocument();

    const stored = loadProfile(localStorage);
    expect(stored.alwaysCover).toContain('Dr. Patel');
    // Copy rule compliance: never mention encrypted/sync
    expect(document.body.textContent ?? '').not.toMatch(/\bencrypted\b/i);
  });

  it('2 & 3. Saved profile auto-covers with "From your profile" label & real count, and "Show it this time" uncovers once without changing storage', async () => {
    const user = userEvent.setup();
    const initial = remember(emptyProfile(), 'Dr. Patel', 'always');
    saveProfile(localStorage, initial);

    render(<App deps={makeDeps()} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));

    // Screen 2 shows count line and "From your profile" label
    expect(await screen.findByText(/1 item covered from your profile\./i)).toBeInTheDocument();
    expect(screen.getAllByText(/From your profile/i).length).toBeGreaterThan(0);

    // Receipt sidebar shows "Covered from your profile: 1"
    const sidebar = screen.getByRole('complementary', { name: /How this ran/i });
    expect(within(sidebar).getByText('Covered from your profile')).toBeInTheDocument();
    expect(within(sidebar).getByText('1')).toBeInTheDocument();

    // Move to Screen 3 and uncover Dr. Patel for this bill only
    await user.click(screen.getByRole('button', { name: /Review what will be sent/i }));
    const showThisTimeBtns = screen.getAllByRole('button', { name: /Show it this time/i });
    const drPatelRow = showThisTimeBtns.find((btn) =>
      btn.closest('li, div')?.textContent?.includes('Dr. Patel')
    );
    expect(drPatelRow).toBeDefined();
    await user.click(drPatelRow!);

    await user.click(screen.getByRole('button', { name: /Show exact text/i }));
    expect(screen.getByTestId('exact-safe-text')).toHaveTextContent('Dr. Patel');

    // Profile in localStorage is unchanged!
    expect(loadProfile(localStorage).alwaysCover).toEqual(['Dr. Patel']);
  });

  it('4. Protected kinds (Insurance ID) never show uncover or never-cover actions', async () => {
    const user = userEvent.setup();
    render(<App deps={makeDeps()} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    await screen.findByText('AET-441092');

    const insuranceLi = screen.getByText('AET-441092').closest('li');
    expect(insuranceLi).not.toBeNull();
    expect(within(insuranceLi!).queryByRole('button', { name: /Show it this time/i })).not.toBeInTheDocument();
    expect(within(insuranceLi!).queryByRole('button', { name: /Never cover this/i })).not.toBeInTheDocument();
    expect(screen.getByText(/IDs and contact details always stay covered\./i)).toBeInTheDocument();
  });

  it('5. Privacy profile screen lists/deletes phrases, toggles categories, and "Forget everything" clears storage after confirm', async () => {
    const user = userEvent.setup();
    let p = remember(emptyProfile(), 'Acme Corp', 'always');
    p = remember(p, 'Clinic Alpha', 'never');
    p = setCategory(p, 'SERVICE_DATE', true);
    saveProfile(localStorage, p);

    render(<App deps={makeDeps()} />);
    await user.click(screen.getByRole('link', { name: /Your privacy profile/i }));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Your privacy profile/i);
    expect(screen.getByText(/Your profile lives only on this device\. VaultScan never uploads it\./i)).toBeInTheDocument();
    expect(screen.getByText('Acme Corp')).toBeInTheDocument();
    expect(screen.getByText('Clinic Alpha')).toBeInTheDocument();

    // Delete Acme Corp
    await user.click(screen.getByRole('button', { name: /Delete Acme Corp/i }));
    expect(loadProfile(localStorage).alwaysCover).toEqual([]);

    // Toggle Doctor and provider names ON
    const providerSwitch = screen.getByRole('checkbox', { name: /Doctor and provider names/i });
    await user.click(providerSwitch);
    expect(loadProfile(localStorage).categories.PROVIDER_NAME).toBe(true);

    // Forget everything (requires confirm)
    await user.click(screen.getByRole('button', { name: /Forget everything/i }));
    await user.click(screen.getByRole('button', { name: /Confirm forget everything/i }));
    expect(loadProfile(localStorage)).toEqual(emptyProfile());
  });

  it('6. Share path (S2) applies saved profile across both documents and allows per-share uncover', async () => {
    const user = userEvent.setup();
    saveProfile(localStorage, remember(emptyProfile(), 'Memorial Regional Health System', 'always'));

    render(<App deps={makeDeps()} />);
    await user.click(screen.getByRole('link', { name: /Get a safe copy for ChatGPT or Gemini/i }));
    await user.click(screen.getByRole('button', { name: /Add sample bill and insurance letter/i }));
    await user.click(screen.getByRole('button', { name: /Cover personal details/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/What we covered/i);
    });
    expect(screen.getByText(/items? covered from your profile\./i)).toBeInTheDocument();

    // Verify S3 preview initially hides Memorial Regional Health System across both docs
    await user.click(screen.getByRole('button', { name: /See your safe copy/i }));
    const preview = screen.getByTestId('share-preview').textContent ?? '';
    expect(preview).not.toMatch(/Memorial Regional Health System/i);

    // Go back to S2, click "Show it this time" for Memorial Regional Health System, and verify per-share uncover keeps localStorage unchanged
    await user.click(screen.getByRole('button', { name: /^Back$/i }));
    const showBtns = screen.getAllByRole('button', { name: /Show it this time/i });
    const hospitalBtn = showBtns.find((btn) =>
      btn.closest('li, div')?.textContent?.includes('Memorial Regional Health System')
    );
    expect(hospitalBtn).toBeDefined();
    await user.click(hospitalBtn!);
    await user.click(screen.getByRole('button', { name: /See your safe copy/i }));
    expect(screen.getByTestId('share-preview').textContent ?? '').toMatch(/Memorial Regional Health System/i);
    expect(loadProfile(localStorage).alwaysCover).toEqual(['Memorial Regional Health System']);
  });
});
