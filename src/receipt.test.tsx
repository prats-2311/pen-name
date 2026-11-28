// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { ReceiptPanel } from './ui/ReceiptPanel';
import { PrivacyStatusPill } from './ui/ScreenShell';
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

describe('header privacy pill', () => {
  afterEach(cleanup);

  it('says nothing sent before sending', () => {
    render(<PrivacyStatusPill />);
    expect(screen.getByText('Nothing sent yet')).toBeTruthy();
  });

  it('does not say nothing sent while the covered text is on its way', () => {
    render(<PrivacyStatusPill sending />);
    expect(screen.queryByText('Nothing sent yet')).toBeNull();
    expect(screen.getByText('Sending to Google, no personal details')).toBeTruthy();
  });

  it('after a failed review, says no personal details were sent', () => {
    render(<PrivacyStatusPill sendError="AI: [401 ] Firebase App Check token is invalid." />);
    expect(screen.queryByText('Nothing sent yet')).toBeNull();
    expect(screen.getByText('Review did not finish, no personal details sent')).toBeTruthy();
  });

  it('when the leak guard stopped it, says nothing was sent', () => {
    render(<PrivacyStatusPill sendError="Blocked: leak guard found a covered detail" />);
    expect(screen.getByText('Nothing sent')).toBeTruthy();
  });
});
