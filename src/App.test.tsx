// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App, { type AppDeps } from './App';
import type { AuditResult } from './engine/types';

function makeDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  const cloudAudit = vi.fn(async (safeText: string): Promise<AuditResult> => ({
    findings: [
      {
        line: 'RX 00045 Acetaminophen 500mg — $92.00',
        issue: 'High charge for common medicine',
        reason: 'Routine oral acetaminophen is often priced much lower outside inpatient rates.',
        amount: 92,
        confidence: 'medium',
        source: 'cloud',
      },
    ],
    letter:
      'To: Billing Office\nFrom: [PERSON_NAME_1]\nAccount #: [ACCOUNT_NUMBER_1]\nInsurance ID: [INSURANCE_ID_1]\nPlease review these lines.',
    inferenceSource: 'in_cloud',
    sentChars: safeText.length,
    model: 'gemini-3.5-flash',
    attempts: 1,
  }));

  return {
    nanoAvailable: async () => true,
    nanoFindPii: async (text: string) => {
      const detections = [];
      if (text.includes('Maria Alvarez')) {
        detections.push({ type: 'PERSON_NAME' as const, value: 'Maria Alvarez', source: 'nano' as const });
      }
      return detections;
    },
    nanoReadImage: async () =>
      [
        'MEMORIAL REGIONAL HEALTH SYSTEM',
        'Patient: Maria Alvarez   DOB: 06/14/1982',
        'SSN: 914-00-2817   Insurance ID: AET-441092',
        'Address: 742 Oak Street, Austin, TX 78701',
        'Account #: MRH-882019   Billing Date: 11/04/2026',
        'Attending: Dr. Patel',
        '',
        'CPT 99285  Emergency Dept Visit, Level 5          $2,450.00',
        'CPT 99285  Emergency Dept Physician Review, L5    $1,850.00',
        'CPT 80053  Comprehensive Metabolic Panel            $420.00',
        'RX 00045   Acetaminophen 500mg                       $92.00',
        'TOTAL BALANCE DUE                                 $4,812.00',
      ].join('\n'),
    cloudAudit,
    ...overrides,
  };
}

function mockMatchMedia(reducedMotion: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('Pen Name five-screen flow', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    mockMatchMedia(true);
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Landing shows promise, multi-platform line, honest proof, matching sample amounts ($420.00), and header status "Nothing sent yet"', async () => {
    render(<App deps={makeDeps()} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/without giving away who you are/i);
    expect(screen.getByText(/On Chrome with Gemini Nano, and on iPhone with Apple's on-device model\./i)).toBeInTheDocument();
    expect(
      screen.getByText(/On 15 bill layouts it had never seen, the on-device step covered 120 of 120 personal details, on both Chrome \(Gemini Nano\) and iPhone \(Apple Foundation Models\)\./i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open the eval/i })).toHaveAttribute('href', '/eval.html');
    expect(
      screen.getByText(/Gemini Nano \(Chrome\) or Apple's model \(iPhone\) reads your bill on your device/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Your bill \(stays here\)/i)).toBeInTheDocument();
    expect(screen.getByText(/What Google sees/i)).toBeInTheDocument();
    expect(screen.getAllByText('$420.00')).toHaveLength(2);
    expect(screen.queryByText('$512')).not.toBeInTheDocument();
    expect(screen.getByText(/Nothing sent yet/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Check a bill/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Try a sample bill/i })).toBeInTheDocument();
  });

  it('Screen 2 hides Nano guide when nanoAvailable() is true and shows it with rules-only note when false', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App deps={makeDeps({ nanoAvailable: async () => true })} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));

    await waitFor(() => {
      expect(screen.getByText(/Review what will be sent/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Turn on Gemini Nano in Chrome/i)).not.toBeInTheDocument();
    unmount();
    window.history.replaceState(null, '', '/');

    render(<App deps={makeDeps({ nanoAvailable: async () => false })} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));

    await waitFor(() => {
      expect(screen.getByText(/built-in rules only/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Turn on Gemini Nano in Chrome/i)).toBeInTheDocument();
  });

  it('Screen 3 supports real tap-to-cover, fallback input, undo, and "Show exact text" toggle', async () => {
    const user = userEvent.setup();
    render(<App deps={makeDeps()} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));

    expect(screen.getByText(/Nothing sent yet/i)).toBeInTheDocument();

    // Tap word "Patel" inside the bill preview to get "Cover this" button
    const patelWord = screen.getByRole('button', { name: 'Patel' });
    await user.click(patelWord);
    const bar = screen.getByTestId('selection-cover-bar');
    expect(bar).toHaveTextContent('Patel');
    const coverSelectionBtn = within(bar).getByRole('button', { name: 'Cover this' });
    await user.click(coverSelectionBtn);

    // Toggle "Show exact text" to verify literal [OTHER_1] and [PERSON_NAME_1] tokens in safeText
    await user.click(screen.getByRole('button', { name: /Show exact text/i }));
    const exactPre = screen.getByTestId('exact-safe-text');
    expect(exactPre).toHaveTextContent('[PERSON_NAME_1]');
    expect(exactPre).toHaveTextContent('[OTHER_1]');
    expect(exactPre).not.toHaveTextContent('Patel');

    // Undo "Patel" restores it cleanly
    await user.click(screen.getByRole('button', { name: /Undo covering Patel/i }));
    expect(screen.getByTestId('exact-safe-text')).toHaveTextContent('Patel');
  });

  it('Screen 4 matches headline count to cards, uses engine text as-is, and updates header privacy status', async () => {
    const user = userEvent.setup();
    const deps = makeDeps();
    render(<App deps={deps} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));
    await user.click(screen.getByRole('button', { name: /Send for review/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/We found 2 charges worth asking about/i);
    });

    const cards = screen.getAllByTestId('finding-card');
    expect(cards).toHaveLength(2);
    // Device finding comes first with exact engine strings
    expect(cards[0]).toHaveTextContent('Checked on your device');
    expect(cards[0]).toHaveTextContent('Same code billed twice');
    expect(cards[0]).toHaveTextContent(/Confidence:\s*medium/i);
    // Cloud finding second
    expect(cards[1]).toHaveTextContent('Reviewed by Gemini');
    expect(cards[1]).toHaveTextContent('High charge for common medicine');

    // Header status updated from real result.sentChars
    const header = screen.getByRole('banner');
    expect(within(header).getByText(/Sent to Google: \d+ characters, no personal details/i)).toBeInTheDocument();
  });

  it('Screen 4 shows calm zero-findings outcome when engine returns no findings', async () => {
    const user = userEvent.setup();
    const deps = makeDeps({
      cloudAudit: async (safeText) => ({
        findings: [],
        letter: 'Dear office, please send an itemized bill for [ACCOUNT_NUMBER_1].',
        inferenceSource: 'in_cloud',
        sentChars: safeText.length,
        model: 'gemini-3.5-flash',
        attempts: 1,
      }),
    });
    render(<App deps={deps} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Urgent care/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));
    await user.click(screen.getByRole('button', { name: /Send for review/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/We didn't find anything to question/i);
    });
    expect(screen.getByText(/still fine to ask for an itemized bill/i)).toBeInTheDocument();
  });

  it('Screen 4 shows calm leak-guard block message and sends user back to Screen 3', async () => {
    const user = userEvent.setup();
    const deps = makeDeps({
      cloudAudit: async () => {
        throw new Error('Blocked: 1 personal detail(s) would leak to the cloud');
      },
    });
    render(<App deps={deps} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));
    await user.click(screen.getByRole('button', { name: /Send for review/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/stopped itself/i);
    });
    await user.click(screen.getByRole('button', { name: /Back to What we'll send/i }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/What we'll send/i);
  });

  it('Screen 5 plays fill-in transition once automatically on arrival (when motion allowed), then shows toggle', async () => {
    mockMatchMedia(false);
    const user = userEvent.setup();
    render(<App deps={makeDeps()} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));
    await user.click(screen.getByRole('button', { name: /Send for review/i }));
    await user.click(await screen.findByRole('button', { name: /See your letter/i }));

    // Initially transitioning from cloud tokens before settling
    expect(screen.getByTestId('letter-surface')).toHaveTextContent(/Name 1|\[PERSON_NAME_1\]/);
    expect(screen.queryByRole('button', { name: /As Google wrote it/i })).not.toBeInTheDocument();

    // Wait for automatic fill-in to complete
    await act(async () => {
      await new Promise((r) => setTimeout(r, 850));
    });

    expect(screen.getByTestId('letter-surface')).toHaveTextContent('Maria Alvarez');
    expect(screen.getByText(/Google wrote this without knowing your name\. Your device filled it in\./i)).toBeInTheDocument();

    const toggleCloud = screen.getByRole('button', { name: /As Google wrote it/i });
    expect(toggleCloud).toBeInTheDocument();
    await user.click(toggleCloud);
    expect(screen.getByTestId('letter-surface')).toHaveTextContent('[PERSON_NAME_1]');
  });

  it('Screen 4 allows quiet "What is this charge?" explanation with on-device or cloud fallback label and receipt note', async () => {
    const user = userEvent.setup();
    const explainMock = vi.fn(async (_line: string) => ({
      text: 'Routine oral acetaminophen for minor pain. Typically charged per tablet during inpatient or ER care.',
      inferenceSource: 'on_device' as const,
    }));
    const deps = makeDeps({
      explainCharge: explainMock,
    });
    render(<App deps={deps} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));
    await user.click(screen.getByRole('button', { name: /Send for review/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/We found/i);
    });

    const explainBtns = screen.getAllByRole('button', { name: /What is this charge\?/i });
    expect(explainBtns.length).toBeGreaterThan(0);
    await user.click(explainBtns[0]);

    await waitFor(() => {
      expect(screen.getByText(/Routine oral acetaminophen for minor pain/i)).toBeInTheDocument();
      expect(screen.getByText(/Answered on your device/i)).toBeInTheDocument();
    });

    // Check that receipt records the explanation
    await user.click(screen.getByRole('button', { name: /How this ran/i }));
    expect(screen.getByText(/Charge explanation/i)).toBeInTheDocument();
  });

  it('Screen 4 shows cloud fallback label when charge explanation is answered in the cloud', async () => {
    const user = userEvent.setup();
    const explainMock = vi.fn(async () => ({
      text: 'Routine CT head scan without contrast. Billed when imaging is ordered by an attending physician.',
      inferenceSource: 'in_cloud' as const,
    }));
    const deps = makeDeps({
      explainCharge: explainMock,
    });
    render(<App deps={deps} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));
    await user.click(screen.getByRole('button', { name: /Send for review/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/We found/i);
    });

    const explainBtns = screen.getAllByRole('button', { name: /What is this charge\?/i });
    await user.click(explainBtns[0]);

    await waitFor(() => {
      expect(screen.getByText(/Answered by Gemini in the cloud \(this browser has no on-device model\)/i)).toBeInTheDocument();
    });
  });

  it('Screen 3 disables Send button with calm notice when offline, and enables when back online', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

    render(<App deps={makeDeps()} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/What we'll send/i);
    });

    expect(screen.getByText(/You're offline\. Your bill is covered and waiting here\. Send when you're back online\./i)).toBeInTheDocument();
    const sendBtn = screen.getByRole('button', { name: /Send for review/i });
    expect(sendBtn).toBeDisabled();

    // Reconnect
    act(() => {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => {
      expect(sendBtn).not.toBeDisabled();
    });
  });

  it('Receipt shows "Cloud model: X (set by Remote Config)" when source is remote', async () => {
    const user = userEvent.setup();
    const deps = makeDeps({
      modelConfig: Promise.resolve({
        audit: 'gemini-3.5-flash-custom',
        auditFallback: 'gemini-3.5-flash-lite',
        explain: 'gemini-3.5-flash-lite', thinking: 'minimal' as const,
        source: 'remote' as const,
      }),
    });
    render(<App deps={deps} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));
    await user.click(screen.getByRole('button', { name: /Send for review/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/We found/i);
    });
    await user.click(screen.getByRole('button', { name: /How this ran/i }));

    expect(screen.getByText('Cloud model')).toBeInTheDocument();
    expect(screen.getByText(/gemini-3.5-flash-custom\s*\(set by Remote Config\)/i)).toBeInTheDocument();
  });

  it('Accessibility & polish: moves focus to #main on screen navigation and supports Enter-to-cover & copy fallback', async () => {
    mockMatchMedia(true);
    const user = userEvent.setup();
    render(<App deps={makeDeps()} />);

    // Skip link present
    expect(screen.getByRole('link', { name: /Skip to main content/i })).toHaveAttribute('href', '#main');

    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await waitFor(() => {
      expect(document.activeElement?.tagName).toBe('H1');
    });

    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));

    // Enter key submits manual cover phrase
    const input = screen.getByLabelText(/Word or phrase to cover/i);
    await user.type(input, 'Dr. Patel{Enter}');
    expect(screen.getByText('Covered by you 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Show exact text/i }));
    expect(screen.getByTestId('exact-safe-text')).toHaveTextContent(/\[OTHER_1\]/);

    await user.click(screen.getByRole('button', { name: /Send for review/i }));
    await user.click(await screen.findByRole('button', { name: /See your letter/i }));

    // Mock clipboard rejection to verify calm fallback notice instead of silent failure
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    await user.click(screen.getByRole('button', { name: /Copy letter/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not copy automatically/i);
  });

  it('Screen 3 shows "Shared to improve the review" for 4th mammo bill, updates outgoing() & char count, and Screen 4 surfaces "Possibly free preventive care"', async () => {
    const user = userEvent.setup();
    const deps = makeDeps({
      cloudAudit: vi.fn(async (sentText: string): Promise<AuditResult> => ({
        findings: [],
        letter: 'To: Billing Office\nAccount #: [ACCOUNT_NUMBER_1]\nPlease check preventive coverage.',
        inferenceSource: 'in_cloud',
        sentChars: sentText.length,
        model: 'gemini-3.5-flash',
        attempts: 1,
      })),
    });

    render(<App deps={deps} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Screening mammogram/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));

    // Panel appears with all options off by default
    expect(screen.getByRole('heading', { name: /Shared to improve the review/i })).toBeInTheDocument();
    const ageCheckbox = screen.getByRole('checkbox', { name: /Age:\s*54/i });
    const stateCheckbox = screen.getByRole('checkbox', { name: /State:\s*NC/i });
    const sexSelect = screen.getByLabelText(/Sex \(optional\)/i) as HTMLSelectElement;
    expect(ageCheckbox).not.toBeChecked();
    expect(stateCheckbox).not.toBeChecked();
    expect(sexSelect.value).toBe('');

    const beforeCharsMatch = screen.getByText(/We will send/i).textContent?.match(/(\d+)\s+characters/);
    const beforeChars = Number(beforeCharsMatch?.[1] ?? 0);
    expect(screen.queryByTestId('context-accent-line')).not.toBeInTheDocument();

    // Toggle Age, State, and pick Female
    await user.click(ageCheckbox);
    await user.click(stateCheckbox);
    await user.selectOptions(sexSelect, 'female');

    const expectedLine = "Shared with the patient's OK: age 54; state NC; sex female";
    expect(screen.getByTestId('context-accent-line')).toHaveTextContent(expectedLine);

    const afterCharsMatch = screen.getByText(/We will send/i).textContent?.match(/(\d+)\s+characters/);
    const afterChars = Number(afterCharsMatch?.[1] ?? 0);
    expect(afterChars).toBeGreaterThan(beforeChars);

    // Show exact text shows outgoing(prepared)
    await user.click(screen.getByRole('button', { name: /Show exact text/i }));
    expect(screen.getByTestId('exact-safe-text')).toHaveTextContent(expectedLine);

    // Cloud receives outgoing(prepared) and Screen 4 surfaces device preventive finding
    await user.click(screen.getByRole('button', { name: /Send for review/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/We found 1 charge worth asking about/i);
    });
    expect(deps.cloudAudit).toHaveBeenCalledWith(expect.stringContaining(expectedLine), expect.any(Function));
    const card = screen.getByTestId('finding-card');
    expect(card).toHaveTextContent('Checked on your device');
    expect(card).toHaveTextContent('Possibly free preventive care');
    expect(card).toHaveTextContent(/screening mammogram/i);
    expect(card).toHaveTextContent(/HealthCare\.gov; USPSTF 2024/i);
  });

  it('Screen 3 hides "Shared to improve the review" when pasted bill has neither age nor state', async () => {
    const user = userEvent.setup();
    render(<App deps={makeDeps()} />);
    await user.click(screen.getByRole('link', { name: /Check a bill/i }));
    await user.type(
      screen.getByLabelText(/Or paste bill text/i),
      'RIVER CLINIC\nCPT 80053 Comprehensive Metabolic Panel $420.00'
    );
    await user.click(screen.getByRole('button', { name: /Continue with pasted text/i }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));

    expect(screen.queryByRole('heading', { name: /Shared to improve the review/i })).not.toBeInTheDocument();
  });
});
