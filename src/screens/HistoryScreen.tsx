import { useState } from 'react';
import type { CheckRecord } from '../engine/history';
import { MIN_PASSCODE, WrongPasscodeError } from '../engine/historyLock';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Notice } from '../ui/Notice';
import { ScreenShell } from '../ui/ScreenShell';
import { CopyIcon, DownloadSimpleIcon } from '../ui/icons';
import { renderLetterContent } from './Screen5Letter';

function formatSavedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function formatMoney(amount: number): string {
  const decimals = amount % 1 === 0 ? 0 : 2;
  return `$${amount.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: 2,
  })}`;
}

export function HistoryScreen({
  records,
  isLocked,
  isUnlocked,
  onUnlock,
  onLock,
  onRemoveLock,
  onDeleteOne,
  onDeleteAll,
  onBack,
  onOpenProfile,
}: {
  records: CheckRecord[];
  isLocked: boolean;
  isUnlocked: boolean;
  onUnlock: (passcode: string) => Promise<void>;
  onLock: (passcode: string) => Promise<void>;
  onRemoveLock: () => void;
  onDeleteOne: (id: string) => Promise<void> | void;
  onDeleteAll: () => void;
  onBack: () => void;
  onOpenProfile?: () => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  const [unlockPasscode, setUnlockPasscode] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const [lockPasscode, setLockPasscode] = useState('');
  const [lockConfirm, setLockConfirm] = useState('');
  const [locking, setLocking] = useState(false);
  const [lockError, setLockError] = useState<string | null>(null);

  const handleCopy = async (record: CheckRecord) => {
    setCopyError(null);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(record.letter);
      setCopiedId(record.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === record.id ? null : prev)), 2000);
    } catch {
      setCopyError('Could not copy automatically — select the letter above to copy.');
    }
  };

  const handleDownload = (record: CheckRecord) => {
    const blob = new Blob([record.letter], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'penname-dispute-letter.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleUnlockSubmit = async () => {
    setUnlockError(null);
    if (unlockPasscode.length < MIN_PASSCODE) {
      setUnlockError("That passcode doesn't open these checks.");
      return;
    }
    setUnlocking(true);
    try {
      await onUnlock(unlockPasscode);
      setUnlockPasscode('');
    } catch (err) {
      if (err instanceof WrongPasscodeError) {
        setUnlockError("That passcode doesn't open these checks.");
      } else {
        setUnlockError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setUnlocking(false);
    }
  };

  const handleLockSubmit = async () => {
    setLockError(null);
    if (lockPasscode.length < MIN_PASSCODE) {
      setLockError(`Use at least ${MIN_PASSCODE} characters.`);
      return;
    }
    if (lockPasscode !== lockConfirm) {
      setLockError("Passcodes don't match.");
      return;
    }
    setLocking(true);
    try {
      await onLock(lockPasscode);
      setLockPasscode('');
      setLockConfirm('');
    } catch (err) {
      setLockError(err instanceof Error ? err.message : String(err));
    } finally {
      setLocking(false);
    }
  };

  const lockedGateActive = isLocked && !isUnlocked;

  return (
    <ScreenShell onBack={onBack} backLabel="Back" onOpenProfile={onOpenProfile}>
      <h1 className="mt-5 text-[30px] font-extrabold leading-[1.16] tracking-[-0.015em]">
        Your past checks
      </h1>

      <Notice tone="covered" className="mt-4">
        {isLocked
          ? 'Encrypted with your passcode on this computer only. Without your passcode nobody can open these checks. The bill itself is never saved.'
          : "Saved in this browser on this computer only. It isn't encrypted, and anyone using this browser could open it. The bill itself is never saved."}
      </Notice>

      {lockedGateActive ? (
        <Card className="mt-5">
          <h2 className="m-0 text-[19px] font-bold text-ink">Enter your passcode</h2>
          <p className="mt-1.5 mb-0 text-[16px] text-ink-2">
            Your past checks are encrypted on this computer.
          </p>
          <div className="mt-3.5 flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="history-unlock-passcode" className="text-[16px] font-bold text-ink">
                Passcode
              </label>
              <input
                id="history-unlock-passcode"
                name="history-unlock-passcode"
                type="password"
                autoComplete="current-password"
                value={unlockPasscode}
                onChange={(e) => setUnlockPasscode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleUnlockSubmit();
                  }
                }}
                className="min-h-[48px] w-full rounded-control border border-line-strong bg-surface px-3.5 text-[16px] text-ink"
              />
            </div>

            {unlockError && <Notice tone="error">{unlockError}</Notice>}

            <Button variant="primary" onClick={handleUnlockSubmit} disabled={unlocking}>
              {unlocking ? 'Unlocking…' : 'Unlock'}
            </Button>
          </div>
        </Card>
      ) : records.length === 0 ? (
        <Card className="mt-5">
          <p className="m-0 text-[17px] leading-relaxed text-ink-2">
            Nothing saved yet. At the end of a check, choose &quot;Keep it&quot; to see it here.
          </p>
        </Card>
      ) : (
        <>
          <ul className="mt-5 flex list-none flex-col gap-3 p-0">
            {records.map((record) => {
              const isOpen = expandedId === record.id;
              const flaggedLabel =
                record.flaggedAmount > 0 ? `${formatMoney(record.flaggedAmount)} flagged` : 'Nothing flagged';

              return (
                <li
                  key={record.id}
                  className="rounded-panel border border-line bg-surface p-4"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedId((prev) => (prev === record.id ? null : record.id))}
                    className="flex min-h-[44px] w-full items-start justify-between gap-3 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[18px] font-bold text-ink">{record.title}</div>
                      <div className="mt-0.5 text-[16px] text-ink-2">
                        {formatSavedDate(record.savedAt)}
                        {record.printedTotal ? ` · ${record.printedTotal}` : ''}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-0.5 text-right">
                      <span
                        className={`tabular text-[16px] font-bold ${
                          record.flaggedAmount > 0 ? 'text-vault-ink' : 'text-ink-2'
                        }`}
                      >
                        {flaggedLabel}
                      </span>
                      <span className="text-[16px] font-medium text-vault underline underline-offset-4">
                        {isOpen ? 'Hide' : 'Open'}
                      </span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="mt-4 border-t border-line pt-4">
                      <h2 className="m-0 text-[17px] font-bold text-ink">Flagged findings</h2>
                      {record.findings.length === 0 ? (
                        <p className="mt-1.5 mb-0 text-[16px] text-ink-2">Nothing flagged.</p>
                      ) : (
                        <ul className="mt-2 list-none space-y-1.5 p-0">
                          {record.findings.map((f, idx) => (
                            <li
                              key={`${f.issue}-${idx}`}
                              className="flex items-baseline justify-between gap-3 text-[16px] text-ink-2"
                            >
                              <span className="min-w-0 flex-1">{f.issue}</span>
                              <span className="tabular font-bold text-ink">{formatMoney(f.amount)}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      <h2 className="mt-4 mb-2 text-[17px] font-bold text-ink">Letter</h2>
                      <article className="whitespace-pre-wrap break-words rounded-panel border border-line bg-ground p-4 text-[16px] leading-[1.58] text-ink">
                        {renderLetterContent(record.letter, true, [], false)}
                      </article>

                      <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                        <Button
                          variant="primary"
                          onClick={() => handleCopy(record)}
                          className="sm:flex-1 sm:px-3"
                        >
                          <CopyIcon aria-hidden="true" size={20} weight="bold" />
                          <span role="status" aria-live="polite" className="whitespace-nowrap">
                            {copiedId === record.id ? 'Copied' : 'Copy letter'}
                          </span>
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => handleDownload(record)}
                          title="Download as a .txt file"
                          className="sm:flex-1 sm:px-3"
                        >
                          <DownloadSimpleIcon aria-hidden="true" size={20} weight="bold" />
                          <span className="whitespace-nowrap">Download</span>
                        </Button>
                      </div>

                      {copyError && (
                        <Notice tone="error" className="mt-3">
                          {copyError}
                        </Notice>
                      )}

                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedId((prev) => (prev === record.id ? null : prev));
                            void onDeleteOne(record.id);
                          }}
                          className="min-h-[44px] px-1 text-[16px] font-bold text-blocked-ink underline underline-offset-4 hover:text-blocked"
                        >
                          Delete this check
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {!isLocked ? (
            <Card className="mt-5">
              <h2 className="m-0 text-[19px] font-bold text-ink">Lock with a passcode</h2>
              <p className="mt-1.5 mb-0 text-[16px] leading-relaxed text-ink-2">
                Encrypts your past checks on this computer. Without the passcode nobody can open them, including us. If you forget it, these saved checks can&apos;t be recovered; the bill was never saved anyway.
              </p>
              <div className="mt-3.5 flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="history-lock-passcode" className="text-[16px] font-bold text-ink">
                    Passcode (at least {MIN_PASSCODE} characters)
                  </label>
                  <input
                    id="history-lock-passcode"
                    name="history-lock-passcode"
                    type="password"
                    autoComplete="new-password"
                    value={lockPasscode}
                    onChange={(e) => setLockPasscode(e.target.value)}
                    className="min-h-[48px] w-full rounded-control border border-line-strong bg-surface px-3.5 text-[16px] text-ink"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="history-lock-confirm" className="text-[16px] font-bold text-ink">
                    Confirm passcode
                  </label>
                  <input
                    id="history-lock-confirm"
                    name="history-lock-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={lockConfirm}
                    onChange={(e) => setLockConfirm(e.target.value)}
                    className="min-h-[48px] w-full rounded-control border border-line-strong bg-surface px-3.5 text-[16px] text-ink"
                  />
                </div>

                {lockError && <Notice tone="error">{lockError}</Notice>}

                <Button variant="secondary" onClick={handleLockSubmit} disabled={locking}>
                  {locking ? 'Locking…' : 'Lock'}
                </Button>
              </div>
            </Card>
          ) : (
            <div className="mt-5">
              <Button variant="secondary" onClick={onRemoveLock}>
                Remove the lock
              </Button>
            </div>
          )}
        </>
      )}

      {(records.length > 0 || lockedGateActive) && (
        <div className="mt-4">
          {!confirmDeleteAll ? (
            <Button variant="secondary" onClick={() => setConfirmDeleteAll(true)}>
              Delete all
            </Button>
          ) : (
            <Card className="border-blocked">
              <p className="m-0 text-[17px] font-bold text-ink">
                Remove all saved checks from this device?
              </p>
              <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
                <Button
                  variant="danger"
                  onClick={() => {
                    onDeleteAll();
                    setConfirmDeleteAll(false);
                    setExpandedId(null);
                  }}
                  className="sm:flex-1"
                >
                  Confirm delete all
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setConfirmDeleteAll(false)}
                  className="sm:flex-1"
                >
                  Cancel
                </Button>
              </div>
            </Card>
          )}
        </div>
      )}

      <div className="mt-5">
        <Button variant="quiet" onClick={onBack}>
          Back
        </Button>
      </div>
    </ScreenShell>
  );
}
