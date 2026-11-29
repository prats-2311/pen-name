// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App, { type AppDeps } from './App';
import type { AuditResult } from './engine/types';

function makeBaseDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  return {
    nanoAvailable: async () => false,
    nanoFindPii: async () => [],
    nanoReadImage: async () => '',
    cloudAudit: vi.fn(async (safeText: string): Promise<AuditResult> => ({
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
      letter:
        'Dear Billing Office,\n\nPlease review the charges on account [ACCOUNT_NUMBER_1].\n\nSincerely,\n[PERSON_NAME_1]',
      inferenceSource: 'in_cloud',
      sentChars: safeText.length,
      model: 'gemini-3.5-flash',
      attempts: 1,
    })),
    ...overrides,
  };
}

async function advanceToStep4(user: ReturnType<typeof userEvent.setup>, deps: AppDeps) {
  const rendered = render(<App deps={deps} />);
  await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
  await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
  await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));
  await user.click(screen.getByRole('button', { name: /Send for review/i }));
  await waitFor(() => {
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/We found 2 charges worth asking about/i);
  });
  return rendered;
}

describe('Pen Name Checkpoint J: findings translation', () => {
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

  it('1 & 2 & 6. Choosing Español translates both findings in order, caches result across toggles, passes real tokenMap & findings, and sets id/name', async () => {
    const user = userEvent.setup();
    const translateFindings = vi.fn(async (findings, lang, _tokenMap) => ({
      lang,
      items: findings.map((f: { source: string }) =>
        f.source === 'device'
          ? { issue: 'Mismo código facturado dos veces', reason: 'CPT 99285 aparece dos veces.' }
          : { issue: 'Cargo alto por medicamento común', reason: 'Acetaminofén oral suele costar menos.' }
      ),
      inferenceSource: 'on_device' as const,
    }));

    const { container } = await advanceToStep4(user, makeBaseDeps({ translateFindings }));

    const select = screen.getByLabelText(/Explain these in/i) as HTMLSelectElement;
    expect(select.getAttribute('id')).toBeTruthy();
    expect(select.getAttribute('name')).toBeTruthy();
    expect(screen.getByText(/Your letter stays in English for the billing office\./i)).toBeInTheDocument();

    await user.selectOptions(select, 'es');

    expect(await screen.findByText('Mismo código facturado dos veces')).toBeInTheDocument();
    expect(screen.getByText('Cargo alto por medicamento común')).toBeInTheDocument();
    expect(screen.getByText('Translated on this device')).toBeInTheDocument();

    // Verify real findings & tokenMap were passed
    expect(translateFindings).toHaveBeenCalledTimes(1);
    const [passedFindings, passedLang, passedTokenMap] = translateFindings.mock.calls[0];
    expect(passedLang).toBe('es');
    expect(passedFindings).toHaveLength(2);
    expect(passedTokenMap['[PERSON_NAME_1]']).toBe('Maria Alvarez');

    // Toggle back to English via "Show English", then back to Español -> cache hit (still 1 call)
    await user.click(screen.getByRole('button', { name: /Show English/i }));
    expect(screen.getByText('Same code billed twice')).toBeInTheDocument();
    expect(screen.getByText('High charge for common medicine')).toBeInTheDocument();

    await user.selectOptions(select, 'es');
    expect(screen.getByText('Mismo código facturado dos veces')).toBeInTheDocument();
    expect(translateFindings).toHaveBeenCalledTimes(1);

    for (const field of container.querySelectorAll('input, textarea, select')) {
      expect(field.getAttribute('id')).toBeTruthy();
      expect(field.getAttribute('name')).toBeTruthy();
    }
  });

  it('3. Rejecting translateFindings shows calm fallback Notice and keeps English findings; cloud fallback shows cloud label', async () => {
    const user = userEvent.setup();
    const failingTranslate = vi.fn(async () => {
      throw new Error('The translation changed codes or amounts, so it was not shown.');
    });

    const { unmount } = await advanceToStep4(user, makeBaseDeps({ translateFindings: failingTranslate }));

    await user.selectOptions(screen.getByLabelText(/Explain these in/i), 'es');
    expect(
      await screen.findByText(/We couldn't translate these reliably, so we're showing them in English\./i)
    ).toBeInTheDocument();
    expect(screen.getByText('Same code billed twice')).toBeInTheDocument();
    unmount();

    // Cloud fallback source shows non-identifying cloud label
    window.history.replaceState(null, '', '/');
    const cloudTranslate = vi.fn(async (findings, lang) => ({
      lang,
      items: findings.map(() => ({ issue: 'Problème détecté', reason: 'Vérifier les frais.' })),
      inferenceSource: 'in_cloud' as const,
    }));
    await advanceToStep4(user, makeBaseDeps({ translateFindings: cloudTranslate }));
    await user.selectOptions(screen.getByLabelText(/Explain these in/i), 'fr');
    expect(await screen.findByText('Translated in the cloud (no personal details sent)')).toBeInTheDocument();
  });

  it('4. Step 5 letter remains in English unchanged after translating findings on Step 4', async () => {
    const user = userEvent.setup();
    const translateFindings = vi.fn(async (findings, lang) => ({
      lang,
      items: findings.map(() => ({ issue: 'Mismo código', reason: 'Razón en español.' })),
      inferenceSource: 'on_device' as const,
    }));

    await advanceToStep4(user, makeBaseDeps({ translateFindings }));
    await user.selectOptions(screen.getByLabelText(/Explain these in/i), 'es');
    expect((await screen.findAllByText('Mismo código')).length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: /See your letter/i }));
    const letterText = screen.getByTestId('letter-surface').textContent ?? '';
    expect(letterText).toContain('Dear Billing Office');
    expect(letterText).toContain('Please review the charges on account');
    expect(letterText).toContain('I also checked the bill myself and found:');
    expect(letterText).not.toContain('Mismo código');
  });

  it('5. Hides translation control when translateFindings dependency is omitted', async () => {
    const user = userEvent.setup();
    await advanceToStep4(user, makeBaseDeps());
    expect(screen.queryByLabelText(/Explain these in/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Your letter stays in English/i)).not.toBeInTheDocument();
  });
});
