// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App, { type AppDeps } from './App';
import { DEVICE_FINDINGS_INTRO } from './engine/letter';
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

function assertAllFormFieldsHaveIdAndName(container: HTMLElement) {
  const fields = container.querySelectorAll('input, textarea, select');
  for (const field of fields) {
    expect(field.getAttribute('id'), `Missing id on <${field.tagName.toLowerCase()}>`).toBeTruthy();
    expect(field.getAttribute('name'), `Missing name on <${field.tagName.toLowerCase()}>`).toBeTruthy();
  }
}

describe('Pen Name polish pass (Checkpoint G)', () => {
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

  it('1. Step 2 shows "Checking the charges" and never "arithmetic"', async () => {
    const user = userEvent.setup();
    render(<App deps={makeDeps()} />);
    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));

    await waitFor(() => {
      expect(screen.getByText('Checking the charges')).toBeInTheDocument();
    });
    expect(document.body.textContent ?? '').not.toMatch(/arithmetic/i);
  });

  it('2. Insurance ID and Account number labels match on Step 2 and Step 3 (never Member ID, Account ID, or Account #)', async () => {
    const user = userEvent.setup();
    const { container } = render(<App deps={makeDeps()} />);
    assertAllFormFieldsHaveIdAndName(container);

    await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
    assertAllFormFieldsHaveIdAndName(container);

    await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Review what will be sent/i })).toBeInTheDocument();
    });

    // Step 2: both detection row badge and preview pills use "Insurance ID" and "Account number"
    expect(screen.getAllByText(/^Insurance ID 1$/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/^Account number 1$/).length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/Member ID/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Account ID/)).not.toBeInTheDocument();

    // Move to Step 3 and compare
    await user.click(screen.getByRole('button', { name: /Review what will be sent/i }));
    assertAllFormFieldsHaveIdAndName(container);

    expect(screen.getByText(/^Insurance ID 1$/)).toBeInTheDocument();
    expect(screen.getByText(/^Insurance ID$/)).toBeInTheDocument();
    expect(screen.getByText(/^Account number 1$/)).toBeInTheDocument();
    expect(screen.getByText(/^Account number$/)).toBeInTheDocument();
    expect(screen.queryByText(/Member ID/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Account ID/)).not.toBeInTheDocument();
  });

  it('3. Step 5 marks DEVICE_FINDINGS_INTRO paragraph once with "Added on your device" without changing Copy/Download, and hides marker when no device findings', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const blobParts: BlobPart[][] = [];
    const OrigBlob = globalThis.Blob;
    const BlobSpy = vi.fn((parts: BlobPart[], opts?: BlobPropertyBag) => {
      blobParts.push(parts);
      return new OrigBlob(parts, opts);
    });
    vi.stubGlobal('Blob', BlobSpy);
    if (!URL.createObjectURL) URL.createObjectURL = vi.fn(() => 'blob:mock');
    else vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    if (!URL.revokeObjectURL) URL.revokeObjectURL = vi.fn();
    else vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    try {
      // Sample 1 (ER visit) triggers a device duplicate finding not mentioned in fake letter
      const { unmount } = render(<App deps={makeDeps()} />);
      await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
      await user.click(screen.getByRole('button', { name: /Emergency room visit/i }));
      await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));
      await user.click(screen.getByRole('button', { name: /Send for review/i }));
      await user.click(await screen.findByRole('button', { name: /See your letter/i }));

      const markers = screen.getAllByText('Added on your device');
      expect(markers).toHaveLength(1);
      expect(screen.getByTestId('letter-surface')).toHaveTextContent(DEVICE_FINDINGS_INTRO);

      await user.click(screen.getByRole('button', { name: /Copy letter/i }));
      expect(writeText).toHaveBeenCalledTimes(1);
      const copiedText = writeText.mock.calls[0][0] as string;
      expect(copiedText).toContain(DEVICE_FINDINGS_INTRO);
      expect(copiedText).not.toContain('Added on your device');

      await user.click(screen.getByRole('button', { name: /Download/i }));
      const downloadedText = String(blobParts[blobParts.length - 1]?.[0] ?? '');
      expect(downloadedText).toContain(DEVICE_FINDINGS_INTRO);
      expect(downloadedText).not.toContain('Added on your device');
      unmount();

      // Sample 3 (Urgent care) has zero device findings -> no "Added on your device" label
      window.history.replaceState(null, '', '/');
      render(<App deps={makeDeps()} />);
      await user.click(screen.getByRole('link', { name: /Try a sample bill/i }));
      await user.click(screen.getByRole('button', { name: /Urgent care/i }));
      await user.click(await screen.findByRole('button', { name: /Review what will be sent/i }));
      await user.click(screen.getByRole('button', { name: /Send for review/i }));
      await user.click(await screen.findByRole('button', { name: /See your letter/i }));

      expect(screen.queryByText('Added on your device')).not.toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('4. Form fields on Share S1, S2, S4 and ProfileScreen all have id and name attributes', async () => {
    const user = userEvent.setup();
    const { container, unmount } = render(<App deps={makeDeps()} />);

    await user.click(screen.getByRole('link', { name: /Your privacy profile/i }));
    assertAllFormFieldsHaveIdAndName(container);
    unmount();

    window.history.replaceState(null, '', '/share');
    const u2 = render(<App deps={makeDeps()} />);
    assertAllFormFieldsHaveIdAndName(u2.container);

    await user.click(screen.getByRole('button', { name: /Add sample bill and insurance letter/i }));
    await user.click(screen.getByRole('button', { name: /Cover personal details/i }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/What we covered/i));
    assertAllFormFieldsHaveIdAndName(u2.container);

    await user.click(screen.getByRole('button', { name: /See your safe copy/i }));
    await user.click(screen.getByRole('button', { name: /I have the reply/i }));
    assertAllFormFieldsHaveIdAndName(u2.container);
  });
});
