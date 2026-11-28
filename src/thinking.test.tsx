// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App, { type AppDeps } from './App';
import type { AuditResult } from './engine/types';

afterEach(cleanup);

async function toSend(deps: AppDeps) {
  window.history.replaceState(null, '', '/');
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  const user = userEvent.setup();
  render(<App deps={deps} />);
  await user.click(await screen.findByRole('link', { name: /Try a sample bill/i }));
  await user.click(await screen.findByRole('button', { name: /Emergency room visit/i }));
  await user.click(await screen.findByRole('button', { name: /review what will be sent/i }));
  await user.click(await screen.findByRole('button', { name: /send for review/i }));
}

const done: AuditResult = { findings: [], letter: 'Dear [PERSON_NAME_1]', inferenceSource: 'in_cloud', sentChars: 10, model: 'gemini-3.5-flash', attempts: 1 };

describe("Gemini's thinking while the person waits", () => {
  it('shows the newest thought, with tokens instead of personal details, as it arrives', async () => {
    let finish: (r: AuditResult) => void = () => {};
    const deps: AppDeps = {
      nanoAvailable: async () => false,
      nanoFindPii: async () => [],
      nanoReadImage: async () => '',
      cloudAudit: (_t, onThought) =>
        new Promise<AuditResult>((resolve) => {
          finish = resolve;
          setTimeout(() => onThought?.('**Checking for duplicates**\n\nCPT 99285 appears twice for [PERSON_NAME_1].'), 0);
        }),
    };
    await toSend(deps);
    expect(await screen.findByText('Checking for duplicates')).toBeTruthy();
    expect(screen.getByText(/appears twice for \[PERSON_NAME_1\]/)).toBeTruthy();
    expect(screen.getByText(/Gemini's thinking, as it happens/i)).toBeTruthy();
    finish(done);
    expect(await screen.findByRole('button', { name: /see your letter/i })).toBeTruthy();
  });

  it('shows no thinking panel when the model sends no thoughts', async () => {
    let finish: (r: AuditResult) => void = () => {};
    const deps: AppDeps = {
      nanoAvailable: async () => false,
      nanoFindPii: async () => [],
      nanoReadImage: async () => '',
      cloudAudit: () => new Promise<AuditResult>((resolve) => { finish = resolve; }),
    };
    await toSend(deps);
    expect(await screen.findByText(/Gemini is reviewing the charges…/)).toBeTruthy();
    expect(screen.queryByText(/Gemini's thinking, as it happens/i)).toBeNull();
    finish(done);
  });
});
