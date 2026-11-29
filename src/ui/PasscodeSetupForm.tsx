import { useState } from 'react';
import { MIN_PASSCODE } from '../engine/historyLock';
import { Button } from './Button';
import { Notice } from './Notice';

/**
 * Reusable passcode + confirmation form shared by HistoryScreen and Step 5's
 * "Keep it, locked with a passcode" option.
 */
export function PasscodeSetupForm({
  passcodeId,
  confirmId,
  submitLabel,
  busyLabel = 'Locking…',
  onSubmit,
  onCancel,
}: {
  passcodeId: string;
  confirmId: string;
  submitLabel: string;
  busyLabel?: string;
  onSubmit: (passcode: string) => Promise<void> | void;
  onCancel?: () => void;
}) {
  const [passcode, setPasscode] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    setError(null);
    if (passcode.length < MIN_PASSCODE) {
      setError(`Use at least ${MIN_PASSCODE} characters.`);
      return;
    }
    if (passcode !== confirm) {
      setError("Passcodes don't match.");
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(passcode);
      setPasscode('');
      setConfirm('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={passcodeId} className="text-[16px] font-bold text-ink">
          Passcode (at least {MIN_PASSCODE} characters)
        </label>
        <input
          id={passcodeId}
          name={passcodeId}
          type="password"
          autoComplete="new-password"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          className="min-h-[48px] w-full rounded-control border border-line-strong bg-surface px-3.5 text-[16px] text-ink"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={confirmId} className="text-[16px] font-bold text-ink">
          Confirm passcode
        </label>
        <input
          id={confirmId}
          name={confirmId}
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className="min-h-[48px] w-full rounded-control border border-line-strong bg-surface px-3.5 text-[16px] text-ink"
        />
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Button
          variant="secondary"
          onClick={handleSubmit}
          disabled={submitting}
          className="sm:flex-1 whitespace-nowrap"
        >
          {submitting ? busyLabel : submitLabel}
        </Button>
        {onCancel && (
          <Button
            variant="quiet"
            onClick={onCancel}
            disabled={submitting}
            className="sm:w-auto sm:flex-none sm:px-5 whitespace-nowrap"
          >
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}
