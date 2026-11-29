// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App, { type AppDeps } from './App';
import { HISTORY_KEY, addRecord, loadHistory, makeRecord, saveHistory } from './engine/history';
import { isLocked, lockedKey, saveLocked } from './engine/historyLock';
import type { AuditResult } from './engine/types';

function makeDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  return {
    nanoAvailable: async () => false,
    nanoFindPii: async () => [],
    nanoReadImage: async () => '',
    cloudAudit: vi.fn(async (safeText: string): Promise<AuditResult> => ({
      findings: [],
      letter:
        'Dear Billing Office,\n\nPlease review the itemized charges on account [ACCOUNT_NUMBER_1].\n\nSincerely,\n[PERSON_NAME_1]',
      inferenceSource: 'in_cloud',
      sentChars: safeText.length,
      model: 'gemini-3.5-flash',
      attempts: 1,
    })),
    ...overrides,
  };
}

function assertAllFieldsHaveIdAndName(container: HTMLElement) {
  for (const field of container.querySelectorAll('input, textarea, select')) {
    expect(field.getAttribute('id'), `Missing id on <${field.tagName.toLowerCase()}>`).toBeTruthy();
    expect(field.getAttribute('name'), `Missing name on <${field.tagName.toLowerCase()}>`).toBeTruthy();
  }
}

describe('Pen Name Checkpoint I: passcode lock + age source/correction', () => {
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

  it('1 & 2 & 3. Locking /history encrypts stored JSON, reload shows unlock form & Landing "(locked)", wrong passcode leaves blob intact, right passcode unlocks, Remove lock & Delete all work', async () => {
    const user = userEvent.setup();
    const r1 = makeRecord({
      title: 'Emergency room visit',
      printedTotal: '$4,812.00',
      findings: [],
      letter: 'Letter for Maria Alvarez.',
      tokenMap: {},
      now: new Date('2026-11-29T10:00:00Z'),
    });
    const r2 = makeRecord({
      title: 'Outpatient lab & imaging',
      printedTotal: '$1,940.00',
      findings: [],
      letter: 'Letter for David Chen.',
      tokenMap: {},
      now: new Date('2026-11-20T10:00:00Z'),
    });
    saveHistory(localStorage, addRecord(addRecord([], r2), r1));

    window.history.replaceState(null, '', '/history');
    const first = render(<App deps={makeDeps()} />);
    expect(screen.getByText(/Lock with a passcode/i)).toBeInTheDocument();
    assertAllFieldsHaveIdAndName(first.container);

    const passInput = screen.getByLabelText(/^Passcode/i);
    const confirmInput = screen.getByLabelText(/Confirm passcode/i);
    await user.type(passInput, 'secret99');
    await user.type(confirmInput, 'secret99');
    await user.click(screen.getByRole('button', { name: /^Lock$/i }));

    await waitFor(() => {
      expect(isLocked(localStorage)).toBe(true);
    });
    const blobBeforeUnlock = localStorage.getItem(HISTORY_KEY) ?? '';
    expect(blobBeforeUnlock).not.toContain('Maria');
    expect(blobBeforeUnlock).not.toContain('Emergency');
    first.unmount();

    // Simulated reload on Landing shows "Your past checks (locked)"
    window.history.replaceState(null, '', '/');
    const second = render(<App deps={makeDeps()} />);
    const lockedLink = screen.getByRole('link', { name: /Your past checks \(locked\)/i });
    expect(lockedLink).toHaveAttribute('href', '/history');

    await user.click(lockedLink);
    expect(screen.getByText(/Enter your passcode/i)).toBeInTheDocument();
    assertAllFieldsHaveIdAndName(second.container);

    // Wrong passcode keeps blob intact
    await user.type(screen.getByLabelText(/Passcode/i), 'wrongpass');
    await user.click(screen.getByRole('button', { name: /^Unlock$/i }));
    await waitFor(() => {
      expect(screen.getByText(/That passcode doesn't open these checks\./i)).toBeInTheDocument();
    });
    expect(localStorage.getItem(HISTORY_KEY)).toBe(blobBeforeUnlock);

    // Right passcode unlocks both checks
    const unlockInput = screen.getByLabelText(/Passcode/i);
    await user.clear(unlockInput);
    await user.type(unlockInput, 'secret99');
    await user.click(screen.getByRole('button', { name: /^Unlock$/i }));

    await waitFor(() => {
      expect(screen.getByText('Emergency room visit')).toBeInTheDocument();
    });
    expect(screen.getByText('Outpatient lab & imaging')).toBeInTheDocument();

    // Remove the lock stores plain JSON again
    await user.click(screen.getByRole('button', { name: /Remove the lock/i }));
    expect(isLocked(localStorage)).toBe(false);
    expect(loadHistory(localStorage)).toHaveLength(2);

    // Re-lock and verify Delete all removes storage key
    await user.type(screen.getByLabelText(/^Passcode/i), 'secret99');
    await user.type(screen.getByLabelText(/Confirm passcode/i), 'secret99');
    await user.click(screen.getByRole('button', { name: /^Lock$/i }));
    await waitFor(() => expect(isLocked(localStorage)).toBe(true));

    await user.click(screen.getByRole('button', { name: /Delete all/i }));
    await user.click(screen.getByRole('button', { name: /Confirm delete all/i }));
    expect(localStorage.getItem(HISTORY_KEY)).toBeNull();
    expect(screen.getByText(/Nothing saved yet\./i)).toBeInTheDocument();
  }, 15000);

  it('4. Step 5 "Keep it" while locked asks for passcode when key not in memory and keeps storage encrypted (never plain JSON)', async () => {
    const user = userEvent.setup();
    const existing = makeRecord({
      title: 'Outpatient lab & imaging',
      printedTotal: '$1,940.00',
      findings: [],
      letter: 'Prior letter.',
      tokenMap: {},
      now: new Date('2026-11-20T10:00:00Z'),
    });
    const k = await lockedKey('keeppass1');
    await saveLocked(localStorage, [existing], k);
    const initialBlob = localStorage.getItem(HISTORY_KEY)!;

    const { container } = render(<App deps={makeDeps()} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));
    await user.click(screen.getByRole('button', { name: /Send for review/i }));
    await user.click(await screen.findByRole('button', { name: /See your letter/i }));

    expect(screen.getByText(/encrypted with your passcode on this computer/i)).toBeInTheDocument();
    assertAllFieldsHaveIdAndName(container);

    // Wrong passcode refuses and preserves existing locked blob
    const step5Pass = screen.getByLabelText(/Passcode/i);
    await user.type(step5Pass, 'badpass1');
    await user.click(screen.getByRole('button', { name: /Keep it/i }));
    await waitFor(() => {
      expect(screen.getByText(/That passcode doesn't open these checks\./i)).toBeInTheDocument();
    });
    expect(localStorage.getItem(HISTORY_KEY)).toBe(initialBlob);

    // Correct passcode encrypts and keeps 2 records without ever writing plain JSON
    await user.clear(step5Pass);
    await user.type(step5Pass, 'keeppass1');
    await user.click(screen.getByRole('button', { name: /Keep it/i }));
    await waitFor(() => {
      expect(screen.getByText(/Saved to Your past checks/i)).toBeInTheDocument();
    });
    expect(isLocked(localStorage)).toBe(true);
    expect(localStorage.getItem(HISTORY_KEY)).not.toContain('Maria');
  }, 15000);

  it('5. Step 3 shows age source line ("birth date 06/14/1982"), lets user Change age to 35 cleanly without leaking DOB into outgoing text, and Share S2 has the same control', async () => {
    const user = userEvent.setup();
    const deps = makeDeps();
    const { container, unmount } = render(<App deps={deps} />);

    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));

    expect(
      screen.getByText(/Worked out on your device from birth date 06\/14\/1982 and Billing Date 11\/04\/2026\. Only the age is sent\./i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Change$/i }));
    assertAllFieldsHaveIdAndName(container);
    const ageInput = screen.getByLabelText(/^Your age$/i);
    expect(ageInput).toHaveAttribute('inputmode', 'numeric');

    // Out-of-range shows thrown withAge error inline
    await user.clear(ageInput);
    await user.type(ageInput, '150');
    await user.click(screen.getByRole('button', { name: /Save age/i }));
    expect(screen.getByText(/Enter an age between 0 and 129\./i)).toBeInTheDocument();

    // Valid age updates checkbox label and outgoing text
    await user.clear(ageInput);
    await user.type(ageInput, '35');
    await user.click(screen.getByRole('button', { name: /Save age/i }));
    expect(screen.getByText(/You changed this to 35\./i)).toBeInTheDocument();

    const ageCheckbox = screen.getByRole('checkbox', { name: /Age:\s*35/i });
    await user.click(ageCheckbox);
    await user.click(screen.getByRole('button', { name: /Show exact text/i }));
    const exact = screen.getByTestId('exact-safe-text').textContent ?? '';
    expect(exact).toContain('age 35');
    expect(exact).not.toContain('06/14/1982');
    unmount();

    // Share S2 uses ContextControls with Change too
    window.history.replaceState(null, '', '/share');
    const s2 = render(<App deps={makeDeps()} />);
    await user.click(screen.getByRole('button', { name: /Add sample bill and insurance letter/i }));
    await user.click(screen.getByRole('button', { name: /Cover personal details/i }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/What we covered/i));

    expect(screen.getByRole('checkbox', { name: /Age:\s*44/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Change$/i }));
    assertAllFieldsHaveIdAndName(s2.container);
    const s2Input = screen.getByLabelText(/^Your age$/i);
    await user.clear(s2Input);
    await user.type(s2Input, '41');
    await user.click(screen.getByRole('button', { name: /Save age/i }));
    expect(screen.getByText(/You changed this to 41\./i)).toBeInTheDocument();
  });
});
