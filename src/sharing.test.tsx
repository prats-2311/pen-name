// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App, { type AppDeps } from './App';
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


describe("remembered sharing choices", () => {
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

  async function toStep3(user: ReturnType<typeof userEvent.setup>, sample: RegExp) {
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: sample }));
    await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));
  }

  it('step 3 starts from the choices saved in the profile, and sends them', async () => {
    localStorage.setItem('penname.privacyProfile.v1', JSON.stringify({ version: 1, alwaysCover: [], neverCover: [], categories: {}, sharing: { age: true } }));
    const deps = makeDeps();
    const user = userEvent.setup();
    render(<App deps={deps} />);
    await toStep3(user, /Screening mammogram/i);
    expect((screen.getByRole('checkbox', { name: /Age: 54/i }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('checkbox', { name: /State: NC/i }) as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText(/came from your privacy profile/i)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Send for review/i }));
    await waitFor(() => expect(deps.cloudAudit).toHaveBeenCalled());
    const sent = (deps.cloudAudit as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    expect(sent).toMatch(/age 54/);
    expect(sent).not.toMatch(/state NC/);
    expect(sent).not.toMatch(/03\/19\/1972/);
  });

  it('with nothing saved, nothing is shared, and "Remember these choices" saves only the on/off choices', async () => {
    const user = userEvent.setup();
    render(<App deps={makeDeps()} />);
    await toStep3(user, /Screening mammogram/i);
    expect((screen.getByRole('checkbox', { name: /Age: 54/i }) as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByRole('button', { name: /Remember these choices/i })).toBeNull();
    await user.click(screen.getByRole('checkbox', { name: /State: NC/i }));
    await user.click(screen.getByRole('button', { name: /Remember these choices/i }));
    const saved = JSON.parse(localStorage.getItem('penname.privacyProfile.v1') ?? '{}');
    expect(saved.sharing).toEqual({ state: true });
    expect(JSON.stringify(saved)).not.toMatch(/NC|54/);
    expect(screen.queryByRole('button', { name: /Remember these choices/i })).toBeNull();
    expect(screen.getByText(/Saved to your privacy profile/i)).toBeTruthy();
  });

  it('the profile screen can set the choices for future bills', async () => {
    const user = userEvent.setup();
    render(<App deps={makeDeps()} />);
    await user.click(screen.getAllByRole('link', { name: /Your privacy profile/i })[0]);
    await user.click(screen.getByRole('checkbox', { name: /Share my age/i }));
    await user.selectOptions(screen.getByRole('combobox', { name: /Sex for future bills/i }), 'female');
    const saved = JSON.parse(localStorage.getItem('penname.privacyProfile.v1') ?? '{}');
    expect(saved.sharing).toEqual({ age: true, sex: 'female' });
  });
});
