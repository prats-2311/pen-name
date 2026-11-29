// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App, { type AppDeps } from './App';
import { HISTORY_KEY, addRecord, loadHistory, makeRecord, saveHistory } from './engine/history';
import { emptyProfile, remember, saveProfile } from './engine/profile';
import type { AuditResult } from './engine/types';

function makeDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  return {
    nanoAvailable: async () => false,
    nanoFindPii: async () => [],
    nanoReadImage: async () => '',
    cloudAudit: vi.fn(async (safeText: string): Promise<AuditResult> => ({
      findings: [],
      letter:
        'Dear Billing Office,\n\nAccount: [ACCOUNT_NUMBER_1], Insurance: [INSURANCE_ID_1], DOB: [DATE_OF_BIRTH_1], SSN: [SSN_1].\n\nSincerely,\n[PERSON_NAME_1]',
      inferenceSource: 'in_cloud',
      sentChars: safeText.length,
      model: 'gemini-3.5-flash',
      attempts: 1,
    })),
    ...overrides,
  };
}

describe('Pen Name "Your past checks" (Checkpoint H)', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    localStorage.clear();
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('prefers-reduced-motion') ? true : false,
        media: query,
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
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  it('1 & 2. Step 5 offers opt-in "Keep it", saves once with Maria Alvarez and 1850, and re-covers SSN/DOB/Insurance ID', async () => {
    const user = userEvent.setup();
    render(<App deps={makeDeps()} />);

    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));
    await user.click(screen.getByRole('button', { name: /Send for review/i }));
    await user.click(await screen.findByRole('button', { name: /See your letter/i }));

    expect(screen.getByText(/Keep this check on this device\?/i)).toBeInTheDocument();
    expect(localStorage.getItem(HISTORY_KEY)).toBeNull();

    await user.click(screen.getByRole('button', { name: /^Keep it$/i }));

    expect(screen.getByText(/Saved to Your past checks/i)).toBeInTheDocument();
    const historyLink = screen.getByRole('link', { name: /Your past checks/i });
    expect(historyLink).toHaveAttribute('href', '/history');
    expect(screen.queryByRole('button', { name: /^Keep it$/i })).not.toBeInTheDocument();

    const rawJson = localStorage.getItem(HISTORY_KEY) ?? '';
    const saved = loadHistory(localStorage);
    expect(saved).toHaveLength(1);
    expect(saved[0].title).toBe('Emergency room visit');
    expect(saved[0].printedTotal).toBe('$4,812.00');
    expect(saved[0].flaggedAmount).toBe(1850);
    expect(saved[0].findings).toEqual([{ issue: 'Same code billed twice', amount: 1850 }]);
    expect(rawJson).toContain('Maria Alvarez');
    expect(rawJson).toContain('1850');
    expect(rawJson).not.toContain('914-00-2817');
    expect(rawJson).not.toContain('06/14/1982');
    expect(rawJson).not.toContain('AET-441092');

    // Navigating to /history formats $1,850
    await user.click(historyLink);
    expect(window.location.pathname).toBe('/history');
    expect(document.title).toBe('Your past checks · Pen Name');
    expect(document.activeElement?.tagName).toBe('H1');
    expect(screen.getByText(/\$1,850(?:\.00)? flagged/i)).toBeInTheDocument();
  });

  it('3. /history lists newest first, opens inline without IDs in URL, supports Copy/Download/Delete one, and confirms Delete all', async () => {
    const user = userEvent.setup();
    const older = makeRecord({
      title: 'Outpatient lab & imaging',
      printedTotal: '$1,940.00',
      findings: [],
      letter: 'Older letter body.',
      tokenMap: {},
      now: new Date('2026-11-20T10:00:00Z'),
    });
    const newer = makeRecord({
      title: 'Emergency room visit',
      printedTotal: '$4,812.00',
      findings: [
        {
          line: 'CPT 99285 Emergency Dept Physician Review, L5 $1,850.00',
          issue: 'Same code billed twice',
          reason: 'Duplicate.',
          amount: 1850,
          confidence: 'medium',
          source: 'device',
        },
      ],
      letter: 'Newer letter for Maria Alvarez.',
      tokenMap: {},
      now: new Date('2026-11-29T10:00:00Z'),
    });
    saveHistory(localStorage, addRecord(addRecord([], older), newer));

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    window.history.replaceState(null, '', '/history');
    render(<App deps={makeDeps()} />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Your past checks');
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Emergency room visit');
    expect(items[1]).toHaveTextContent('Outpatient lab & imaging');
    expect(items[1]).toHaveTextContent('Nothing flagged');

    // Open first item inline and verify URL stays /history
    await user.click(within(items[0]).getByRole('button', { name: /Emergency room visit|Open/i }));
    expect(window.location.href).not.toContain(newer.id);
    expect(screen.getByText(/Newer letter for Maria Alvarez\./i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Copy letter/i }));
    expect(writeText).toHaveBeenCalledWith('Newer letter for Maria Alvarez.');

    // Delete only the first record
    await user.click(screen.getByRole('button', { name: /Delete this check/i }));
    expect(loadHistory(localStorage)).toHaveLength(1);
    expect(screen.queryByText('Emergency room visit')).not.toBeInTheDocument();
    expect(screen.getByText('Outpatient lab & imaging')).toBeInTheDocument();

    // Delete all asks confirmation first, then clears storage key
    await user.click(screen.getByRole('button', { name: /Delete all/i }));
    expect(loadHistory(localStorage)).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: /Confirm delete all/i }));
    expect(localStorage.getItem(HISTORY_KEY)).toBeNull();
    expect(screen.getByText(/Nothing saved yet\. At the end of a check, choose "Keep it" to see it here\./i)).toBeInTheDocument();
  });

  it('4 & 5. Landing link "Your past checks (N)" only shows when N > 0, and Profile "Forget everything" keeps history', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App deps={makeDeps()} />);
    expect(screen.queryByRole('link', { name: /Your past checks/i })).not.toBeInTheDocument();
    unmount();

    saveProfile(localStorage, remember(emptyProfile(), 'Acme Corp', 'always'));
    const rec = makeRecord({
      title: 'Emergency room visit',
      printedTotal: '$4,812.00',
      findings: [],
      letter: 'Saved letter.',
      tokenMap: {},
      now: new Date('2026-11-29T10:00:00Z'),
    });
    saveHistory(localStorage, [rec]);

    window.history.replaceState(null, '', '/');
    render(<App deps={makeDeps()} />);

    const landingHistoryLink = screen.getByRole('link', { name: /Your past checks \(1\)/i });
    expect(landingHistoryLink).toHaveAttribute('href', '/history');

    await user.click(screen.getByRole('link', { name: /Your privacy profile/i }));
    expect(screen.getByText(/Your past checks:\s*1 saved/i)).toBeInTheDocument();
    expect(screen.getByText(/does not delete/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Forget everything/i }));
    await user.click(screen.getByRole('button', { name: /Confirm forget everything/i }));
    expect(loadHistory(localStorage)).toHaveLength(1);
  });

  it('6. /history handles blocked localStorage calmly with empty state and no form fields missing id/name', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    window.history.replaceState(null, '', '/history');
    const { container } = render(<App deps={makeDeps()} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Your past checks');
    expect(screen.getByText(/Nothing saved yet\./i)).toBeInTheDocument();
    for (const field of container.querySelectorAll('input, textarea, select')) {
      expect(field.getAttribute('id')).toBeTruthy();
      expect(field.getAttribute('name')).toBeTruthy();
    }
  });
});
