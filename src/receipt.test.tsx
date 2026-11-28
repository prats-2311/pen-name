// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { ReceiptPanel } from './ui/ReceiptPanel';
import type { ScanResult } from './engine/pipeline';

// The App Check line must report what actually happened, never a hard-coded "protected".
describe('App Check status in How this ran', () => {
  afterEach(cleanup);

  it('before sending, says it is checked on send, not that it passed', () => {
    render(<ReceiptPanel telemetry={{ inputKind: 'sample' }} />);
    expect(screen.queryByText(/protected/i)).toBeNull();
    expect(screen.getByText('Checked when the review is sent')).toBeTruthy();
  });

  it('when Firebase rejects the App Check token, says it failed', () => {
    render(
      <ReceiptPanel
        telemetry={{ inputKind: 'sample', sendError: 'AI: [401 ] Firebase App Check token is invalid. (AI/fetch-error)' }}
      />,
    );
    expect(screen.queryByText(/protected|verified/i)).toBeNull();
    expect(screen.getByText('App Check: failed')).toBeTruthy();
  });

  it('after the cloud accepted a review, says verified', () => {
    const result = { model: 'gemini-3.5-flash', cloudMs: 1200, sentChars: 472, attempts: 1, findings: [], letter: '' } as unknown as ScanResult;
    render(<ReceiptPanel telemetry={{ inputKind: 'sample', result }} />);
    expect(screen.getByText('App Check: verified')).toBeTruthy();
  });
});
