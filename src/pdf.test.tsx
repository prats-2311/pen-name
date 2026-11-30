// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App, { type AppDeps } from './App';

const ER_TEXT = [
  'MEMORIAL REGIONAL HEALTH SYSTEM',
  'Patient: Maria Alvarez DOB: 06/14/1982',
  'SSN: 914-00-2817 Insurance ID: AET-441092',
  'CPT 99285  Emergency Dept Visit, Level 5  $2,450.00',
  'TOTAL BALANCE DUE  $4,812.00',
].join('\n');

function makeDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  return {
    nanoAvailable: async () => false,
    nanoFindPii: async () => [],
    nanoReadImage: vi.fn(async () => ''),
    cloudAudit: vi.fn(),
    ...overrides,
  } as unknown as AppDeps;
}

const pdfFile = () => new File(['%PDF-1.4'], 'statement.pdf', { type: 'application/pdf' });

async function choosePdf(deps: AppDeps) {
  const user = userEvent.setup();
  render(<App deps={deps} />);
  await user.click(screen.getByRole('link', { name: /Check a bill/i }));
  fireEvent.change(screen.getByLabelText(/photo or PDF/i), { target: { files: [pdfFile()] } });
}

describe('bills that arrive as PDFs (web)', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  });

  it('a PDF with text is read on the device and covered like any bill', async () => {
    const readPdf = vi.fn(async () => ({ text: ER_TEXT }));
    await choosePdf(makeDeps({ readPdf }));
    expect(await screen.findByRole('heading', { name: /Stays on this device/i })).toBeInTheDocument();
    expect(readPdf).toHaveBeenCalledOnce();
    expect(screen.getByText('Maria Alvarez')).toBeInTheDocument();
    expect(screen.getAllByText(/PDF text, read on this device/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Pasted text/i)).toBeNull();
  });

  it('a scanned PDF goes the photo way: its first page is read by the on-device model', async () => {
    const nanoReadImage = vi.fn(async () => ER_TEXT);
    const page = new File([new Uint8Array([137, 80, 78, 71])], 'page-1.png', { type: 'image/png' });
    const readPdf = vi.fn(async () => ({ image: page }));
    await choosePdf(makeDeps({ readPdf, nanoReadImage, nanoAvailable: async () => true }));
    expect(await screen.findByRole('heading', { name: /Stays on this device/i })).toBeInTheDocument();
    expect(nanoReadImage).toHaveBeenCalledOnce();
  });

  it("a PDF that can't be opened says so and stays on step 1", async () => {
    const readPdf = vi.fn(async () => { throw new Error('bad pdf'); });
    await choosePdf(makeDeps({ readPdf }));
    expect(await screen.findByText(/couldn't open this PDF/i)).toBeInTheDocument();
  });
});
