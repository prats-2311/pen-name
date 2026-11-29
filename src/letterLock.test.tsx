// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App, { type AppDeps } from './App';
import { HISTORY_KEY, loadHistory, makeRecord, saveHistory } from './engine/history';
import { isLocked } from './engine/historyLock';

function makeBaseDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  return {
    nanoAvailable: async () => false,
    nanoFindPii: async () => [],
    nanoReadImage: async () => '',
    cloudAudit: async (safeText) => ({
      findings: [
        {
          line: 'RX 00045 Acetaminophen 500mg — $92.00',
          issue: 'High charge for common medicine',
          reason: 'Oral acetaminophen is typically billed at a fraction of inpatient rates.',
          amount: 92,
          confidence: 'medium',
          source: 'cloud',
        },
      ],
      letter:
        'Dear Billing Office,\n\nI am writing to request an itemized bill and a review of the charges on account [ACCOUNT_NUMBER_1], including CPT 99285 ($1,850.00).\n\nSincerely,\n[PERSON_NAME_1]',
      inferenceSource: 'in_cloud',
      sentChars: safeText.length,
      model: 'gemini-3.5-flash',
      attempts: 1,
    }),
    ...overrides,
  };
}

function assertAllFieldsHaveIdAndName(container: HTMLElement) {
  const fields = container.querySelectorAll('input, select, textarea');
  for (const el of fields) {
    expect(el.getAttribute('id')).toBeTruthy();
    expect(el.getAttribute('name')).toBeTruthy();
  }
}

async function advanceToStep4(user: ReturnType<typeof userEvent.setup>, deps: AppDeps) {
  const view = render(<App deps={deps} />);
  await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
  await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
  await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));
  await user.click(screen.getByRole('button', { name: /Send for review/i }));
  await screen.findByRole('button', { name: /See your letter/i });
  return view;
}

async function advanceToStep5(user: ReturnType<typeof userEvent.setup>, deps: AppDeps) {
  const view = await advanceToStep4(user, deps);
  await user.click(screen.getByRole('button', { name: /See your letter/i }));
  await screen.findByRole('heading', { name: /Your letter is ready/i });
  return view;
}

describe('Pen Name Checkpoint K: letter in your language + Keep it, locked', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  it('1 & 6. Choosing Español on Step 5 translates letter copy to read, shows labels, and keeps Copy/Download/Print in English', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    let downloadedBlob: Blob | null = null;
    URL.createObjectURL = vi.fn((blob: Blob) => {
      downloadedBlob = blob;
      return 'blob:letter-test';
    });
    URL.revokeObjectURL = vi.fn();

    let printedLetterDuringPrint = '';
    window.print = vi.fn(() => {
      printedLetterDuringPrint = screen.getByTestId('letter-surface').textContent ?? '';
    });

    const translateLetter = vi.fn(async (_letter, lang, tokenMap) => ({
      lang,
      text: `Estimado Departamento de Facturación,\n\nSolicito revisión de la cuenta ${tokenMap['[ACCOUNT_NUMBER_1]'] ?? 'cuenta'} con código CPT 99285 ($1,850.00).\n\nAtentamente,\n${tokenMap['[PERSON_NAME_1]'] ?? 'Paciente'}`,
      inferenceSource: 'on_device' as const,
    }));

    try {
      const { container } = await advanceToStep5(user, makeBaseDeps({ translateLetter }));
      const select = screen.getByLabelText(/Read it in/i);
      expect(select).toHaveValue('en');
      assertAllFieldsHaveIdAndName(container);

      await user.selectOptions(select, 'es');

      expect(await screen.findByText(/Translated copy to read · Your letter is sent in English/i)).toBeInTheDocument();
      expect(screen.getByText('Translated on this device')).toBeInTheDocument();
      expect(screen.getByTestId('letter-surface').textContent).toContain('Estimado Departamento de Facturación');
      expect(screen.getByTestId('letter-surface').textContent).toContain('Maria Alvarez');

      // Copy stays in English
      await user.click(screen.getByRole('button', { name: /Copy letter/i }));
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText.mock.calls[0][0]).toContain('Dear Billing Office');
      expect(writeText.mock.calls[0][0]).toContain('Maria Alvarez');
      expect(writeText.mock.calls[0][0]).not.toContain('Estimado Departamento');

      // Download stays in English
      await user.click(screen.getByRole('button', { name: /^Download$/i }));
      expect(downloadedBlob).not.toBeNull();
      const downloadedText = await downloadedBlob!.text();
      expect(downloadedText).toContain('Dear Billing Office');
      expect(downloadedText).not.toContain('Estimado Departamento');

      // Print stays in English
      await user.click(screen.getByRole('button', { name: /^Print$/i }));
      expect(window.print).toHaveBeenCalledTimes(1);
      expect(printedLetterDuringPrint).toContain('Dear Billing Office');
      expect(printedLetterDuringPrint).not.toContain('Estimado Departamento');
    } finally {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
    }
  });

  it('2. Step-4 language choice pre-selects Step 5, caches translated copy across toggles, and hides control when dep is omitted', async () => {
    const user = userEvent.setup();
    const translateFindings = vi.fn(async (findings, lang) => ({
      lang,
      items: findings.map(() => ({ issue: 'Cargo en español', reason: 'Motivo en español.' })),
      inferenceSource: 'on_device' as const,
    }));
    const translateLetter = vi.fn(async (_letter, lang) => ({
      lang,
      text: 'Carta traducida para leer en español.',
      inferenceSource: 'in_cloud' as const,
    }));

    const view1 = await advanceToStep4(user, makeBaseDeps({ translateFindings, translateLetter }));
    await user.selectOptions(screen.getByLabelText(/Explain these in/i), 'es');
    expect((await screen.findAllByText('Cargo en español')).length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: /See your letter/i }));
    const select5 = await screen.findByLabelText(/Read it in/i);
    expect(select5).toHaveValue('es');
    expect(await screen.findByText('Carta traducida para leer en español.')).toBeInTheDocument();
    expect(screen.getByText('Translated in the cloud (no personal details sent)')).toBeInTheDocument();
    expect(translateLetter).toHaveBeenCalledTimes(1);

    // Switching back to English then returning to Español uses cache (still 1 call)
    await user.click(screen.getByRole('button', { name: /^Show English$/i }));
    expect(select5).toHaveValue('en');
    expect(screen.getByTestId('letter-surface').textContent).toContain('Dear Billing Office');

    await user.selectOptions(select5, 'es');
    expect(screen.getByTestId('letter-surface').textContent).toContain('Carta traducida para leer en español.');
    expect(translateLetter).toHaveBeenCalledTimes(1);

    // With no translateLetter dependency, control is hidden
    view1.unmount();
    localStorage.clear();
    window.history.replaceState(null, '', '/');
    await advanceToStep5(user, makeBaseDeps());
    expect(screen.queryByLabelText(/Read it in/i)).not.toBeInTheDocument();
  });

  it('3. Rejecting translateLetter shows calm Notice and keeps English letter visible; shows Translating… while pending', async () => {
    const user = userEvent.setup();
    let rejectFn!: (err: Error) => void;
    const translateLetter = vi.fn(
      () =>
        new Promise<{ lang: 'fr'; text: string; inferenceSource?: 'on_device' | 'in_cloud' }>((_, reject) => {
          rejectFn = reject;
        })
    );

    await advanceToStep5(user, makeBaseDeps({ translateLetter }));
    const select = screen.getByLabelText(/Read it in/i);
    await user.selectOptions(select, 'fr');

    expect(screen.getByText('Translating…')).toBeInTheDocument();
    expect(screen.getByTestId('letter-surface').textContent).toContain('Dear Billing Office');

    await act(async () => {
      rejectFn(new Error('Codes changed'));
    });

    expect(
      await screen.findByText("We couldn't translate your letter reliably, so we're showing it in English.")
    ).toBeInTheDocument();
    expect(screen.getByTestId('letter-surface').textContent).toContain('Dear Billing Office');
    expect(select).toHaveValue('en');
  });

  it('4 & 6. "Keep it, locked with a passcode" encrypts on fresh browser and when earlier unlocked check exists, then /history asks for passcode', async () => {
    const user = userEvent.setup();
    const { container, unmount } = await advanceToStep5(user, makeBaseDeps());

    await user.click(screen.getByRole('button', { name: /Keep it, locked with a passcode/i }));
    assertAllFieldsHaveIdAndName(container);

    const passInput = screen.getByLabelText(/Passcode \(at least/i);
    const confirmInput = screen.getByLabelText(/Confirm passcode/i);

    await user.type(passInput, '12345');
    await user.type(confirmInput, '12345');
    await user.click(screen.getByRole('button', { name: /Save and lock/i }));
    expect(screen.getByText(/Use at least 6 characters\./i)).toBeInTheDocument();

    await user.clear(passInput);
    await user.clear(confirmInput);
    await user.type(passInput, 'secret99');
    await user.type(confirmInput, 'secret88');
    await user.click(screen.getByRole('button', { name: /Save and lock/i }));
    expect(screen.getByText(/Passcodes don't match\./i)).toBeInTheDocument();

    await user.clear(confirmInput);
    await user.type(confirmInput, 'secret99');
    await user.click(screen.getByRole('button', { name: /Save and lock/i }));

    expect(await screen.findByText('Saved and locked with your passcode')).toBeInTheDocument();
    const historyLink = screen.getByRole('link', { name: /Your past checks/i });
    expect(historyLink).toHaveAttribute('href', '/history');

    expect(isLocked(localStorage)).toBe(true);
    const rawBlob = localStorage.getItem(HISTORY_KEY) ?? '';
    expect(rawBlob).not.toContain('Maria');
    expect(rawBlob).not.toContain('Emergency');

    // Simulating new visit to /history asks for passcode and unlocks the saved check
    unmount();
    window.history.replaceState(null, '', '/history');
    render(<App deps={makeBaseDeps()} />);
    expect(screen.getByText('Enter your passcode')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Passcode$/i), 'secret99');
    await user.click(screen.getByRole('button', { name: /^Unlock$/i }));
    expect(await screen.findByText(/Emergency room visit/i)).toBeInTheDocument();

    // Now test locking when one earlier unlocked check already exists
    cleanup();
    localStorage.clear();
    const earlier = makeRecord({
      title: 'Outpatient lab & imaging',
      printedTotal: '$1,940.00',
      findings: [
        {
          line: 'CPT 80053 Comprehensive panel — $310.00',
          issue: 'Unbundled panel',
          reason: 'Tests appear bundled together.',
          amount: 310,
          confidence: 'medium',
          source: 'cloud',
        },
      ],
      letter: 'Prior outpatient letter.',
      tokenMap: {},
      now: new Date('2026-11-20T10:00:00Z'),
    });
    saveHistory(localStorage, [earlier]);
    window.history.replaceState(null, '', '/');

    await advanceToStep5(user, makeBaseDeps());
    await user.click(screen.getByRole('button', { name: /Keep it, locked with a passcode/i }));
    expect(screen.getByText('This locks all your past checks.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Passcode \(at least/i), 'bothpass1');
    await user.type(screen.getByLabelText(/Confirm passcode/i), 'bothpass1');
    await user.click(screen.getByRole('button', { name: /Save and lock/i }));

    expect(await screen.findByText('Saved and locked with your passcode')).toBeInTheDocument();
    const combinedRaw = localStorage.getItem(HISTORY_KEY) ?? '';
    expect(isLocked(localStorage)).toBe(true);
    expect(combinedRaw).not.toContain('Outpatient');
    expect(combinedRaw).not.toContain('Maria');

    await user.click(screen.getByRole('link', { name: /Your past checks/i }));
    expect(await screen.findByText(/Emergency room visit/i)).toBeInTheDocument();
    expect(screen.getByText(/Outpatient lab & imaging/i)).toBeInTheDocument();
  }, 20000);

  it('5. Plain "Keep it" uses the new unlocked copy and still stores plain JSON', async () => {
    const user = userEvent.setup();
    await advanceToStep5(user, makeBaseDeps());

    expect(
      screen.getByText('Saves the date, what was flagged and your letter in this browser only. Not encrypted unless you lock it.')
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Keep it$/i }));
    expect(await screen.findByText('Saved to Your past checks')).toBeInTheDocument();
    expect(isLocked(localStorage)).toBe(false);
    const saved = loadHistory(localStorage);
    expect(saved).toHaveLength(1);
    expect(saved[0].title).toBe('Emergency room visit');
  });
});
