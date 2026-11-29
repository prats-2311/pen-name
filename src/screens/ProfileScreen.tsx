import { useState } from 'react';
import {
  emptyProfile,
  forget,
  remember,
  setCategory,
  setSharing,
  sharingChoices,
  type PrivacyProfile,
} from '../engine/profile';
import type { Sex } from '../engine/context';
import type { ProfileType } from '../engine/types';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Notice } from '../ui/Notice';
import { ScreenShell } from '../ui/ScreenShell';
import { isModifiedClick } from '../ui/routes';

export function ProfileScreen({
  profile,
  historyCount = 0,
  historyLocked = false,
  onSave,
  onOpenHistory,
  onBack,
}: {
  profile: PrivacyProfile;
  historyCount?: number;
  historyLocked?: boolean;
  onSave: (next: PrivacyProfile) => void;
  onOpenHistory?: () => void;
  onBack: () => void;
}) {
  const [newPhrase, setNewPhrase] = useState('');
  const [confirmForget, setConfirmForget] = useState(false);

  const handleAdd = (list: 'always' | 'never') => {
    const v = newPhrase.trim();
    if (v.length < 2) return;
    onSave(remember(profile, v, list));
    setNewPhrase('');
  };

  const handleCategory = (cat: ProfileType, on: boolean) => {
    onSave(setCategory(profile, cat, on));
  };

  const sharing = sharingChoices(profile);
  const handleSharing = (next: { age?: boolean; state?: boolean; sex?: Sex | undefined }) => {
    const age = next.age ?? Boolean(sharing.on.age);
    const state = next.state ?? Boolean(sharing.on.state);
    const sex = 'sex' in next ? next.sex : sharing.sex;
    onSave(setSharing(profile, { age, state }, sex));
  };

  return (
    <ScreenShell onBack={onBack} backLabel="Back">
      <h1 className="mt-5 text-[30px] font-extrabold leading-[1.16] tracking-[-0.015em]">
        Your privacy profile
      </h1>
      <p className="mt-2.5 text-[18px] leading-relaxed text-ink-2">
        It learns what you keep private, and that learning never leaves this device.
      </p>

      <Notice tone="covered" className="mt-5">
        Your profile lives only on this device. Pen Name never uploads it.
      </Notice>

      {/* Categories */}
      <Card className="mt-5">
        <h2 className="m-0 text-[19px] font-bold text-ink">Automatic categories</h2>
        <div className="mt-3 flex flex-col gap-3.5">
          <label
            htmlFor="profile-provider-category"
            className="flex min-h-[44px] cursor-pointer items-start gap-3"
          >
            <input
              id="profile-provider-category"
              name="profile-provider-category"
              type="checkbox"
              checked={Boolean(profile.categories.PROVIDER_NAME)}
              onChange={(e) => handleCategory('PROVIDER_NAME', e.target.checked)}
              className="mt-1 h-5 w-5 flex-none accent-vault"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-bold text-ink">Doctor and provider names</span>
              <span className="block text-[16px] text-ink-2">
                Covers attending physicians and labelled provider names automatically.
              </span>
            </span>
          </label>

          <label
            htmlFor="profile-service-date-category"
            className="flex min-h-[44px] cursor-pointer items-start gap-3"
          >
            <input
              id="profile-service-date-category"
              name="profile-service-date-category"
              type="checkbox"
              checked={Boolean(profile.categories.SERVICE_DATE)}
              onChange={(e) => handleCategory('SERVICE_DATE', e.target.checked)}
              className="mt-1 h-5 w-5 flex-none accent-vault"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-bold text-ink">Dates of service</span>
              <span className="block text-[16px] text-ink-2">
                Covers labelled treatment and service dates while keeping billing dates clear.
              </span>
            </span>
          </label>
        </div>
        <p className="mt-3 mb-0 text-[16px] leading-relaxed text-ink-2">
          Every cover hides context from the review. If you cover provider names, the review can&apos;t spot a bill from the wrong provider.
        </p>
      </Card>

      <Card className="mt-4">
        <h2 className="m-0 text-[19px] font-bold text-ink">Share instead, on future bills</h2>
        <p className="mt-1 mb-0 text-[16px] text-ink-2">
          Start every bill with these switched on. Your phone or computer works out the age and state from each bill; only the choice is saved here.
        </p>
        <div className="mt-3 flex flex-col gap-3.5">
          <label htmlFor="profile-share-age" className="flex min-h-[44px] cursor-pointer items-start gap-3">
            <input
              id="profile-share-age"
              name="profile-share-age"
              type="checkbox"
              checked={Boolean(sharing.on.age)}
              onChange={(e) => handleSharing({ age: e.target.checked })}
              className="mt-1 h-5 w-5 flex-none accent-vault"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-bold text-ink">Share my age, not my birth date</span>
              <span className="block text-[16px] text-ink-2">Helps spot screenings that are usually free at your age.</span>
            </span>
          </label>
          <label htmlFor="profile-share-state" className="flex min-h-[44px] cursor-pointer items-start gap-3">
            <input
              id="profile-share-state"
              name="profile-share-state"
              type="checkbox"
              checked={Boolean(sharing.on.state)}
              onChange={(e) => handleSharing({ state: e.target.checked })}
              className="mt-1 h-5 w-5 flex-none accent-vault"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-bold text-ink">Share my state, not my address</span>
              <span className="block text-[16px] text-ink-2">Some billing rules differ by state.</span>
            </span>
          </label>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="profile-share-sex" className="text-[17px] font-bold text-ink">
              Sex for future bills (optional)
            </label>
            <select
              id="profile-share-sex"
              name="profile-share-sex"
              value={sharing.sex ?? ''}
              onChange={(e) => handleSharing({ sex: (e.target.value || undefined) as Sex | undefined })}
              className="min-h-[48px] w-full rounded-control border border-line-strong bg-surface px-3.5 text-[16px] text-ink"
            >
              <option value="">Don&apos;t share</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="intersex">Intersex</option>
            </select>
          </div>
        </div>
        <p className="mt-3 mb-0 text-[16px] text-ink-2">You can still change any of these on each bill before it is sent.</p>
      </Card>

      {/* Direct phrase input */}
      <Card className="mt-4">
        <h2 className="m-0 text-[19px] font-bold text-ink">Add a word or phrase</h2>
        <div className="mt-3 flex flex-col gap-2.5">
          <label htmlFor="profile-add-phrase" className="sr-only">
            Word or phrase for your privacy profile
          </label>
          <input
            id="profile-add-phrase"
            name="profile-add-phrase"
            type="text"
            autoComplete="off"
            value={newPhrase}
            onChange={(e) => setNewPhrase(e.target.value)}
            placeholder="Example: Acme Corp"
            className="min-h-[48px] w-full rounded-control border border-line-strong bg-surface px-3.5 text-[16px] text-ink"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleAdd('always')}
              className="min-h-[44px] flex-1 rounded-control bg-vault px-4 text-[16px] font-bold text-white hover:bg-vault-dark"
            >
              Always cover
            </button>
            <button
              type="button"
              onClick={() => handleAdd('never')}
              className="min-h-[44px] flex-1 rounded-control border-2 border-ink bg-surface px-4 text-[16px] font-bold text-ink hover:bg-neutral-tint"
            >
              Never cover
            </button>
          </div>
        </div>
      </Card>

      {/* Always cover list */}
      <Card className="mt-4">
        <h2 className="m-0 text-[19px] font-bold text-ink">Always cover ({profile.alwaysCover.length})</h2>
        {profile.alwaysCover.length === 0 ? (
          <p className="mt-2 mb-0 text-[16px] text-ink-3">No phrases saved yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {profile.alwaysCover.map((phrase) => (
              <li key={phrase} className="flex items-center justify-between gap-3 py-2.5 text-[16px]">
                <span className="min-w-0 break-words font-bold text-ink">{phrase}</span>
                <button
                  type="button"
                  aria-label={`Delete ${phrase}`}
                  onClick={() => onSave(forget(profile, phrase))}
                  className="min-h-[44px] flex-none px-2 font-bold text-blocked-ink underline underline-offset-4 hover:text-blocked"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Never cover list */}
      <Card className="mt-4">
        <h2 className="m-0 text-[19px] font-bold text-ink">Never cover ({profile.neverCover.length})</h2>
        <p className="mt-1 mb-0 text-[16px] text-ink-2">
          IDs and contact details always stay covered.
        </p>
        {profile.neverCover.length === 0 ? (
          <p className="mt-2 mb-0 text-[16px] text-ink-3">No exceptions saved yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {profile.neverCover.map((phrase) => (
              <li key={phrase} className="flex items-center justify-between gap-3 py-2.5 text-[16px]">
                <span className="min-w-0 break-words font-bold text-ink">{phrase}</span>
                <button
                  type="button"
                  aria-label={`Delete ${phrase}`}
                  onClick={() => onSave(forget(profile, phrase))}
                  className="min-h-[44px] flex-none px-2 font-bold text-blocked-ink underline underline-offset-4 hover:text-blocked"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Past checks count link */}
      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[17px] font-bold text-ink">
            {historyLocked
              ? 'Your past checks: locked on this device'
              : `Your past checks: ${historyCount} saved`}
          </span>
          {onOpenHistory && (
            <a
              href="/history"
              onClick={(e) => {
                if (!isModifiedClick(e)) {
                  e.preventDefault();
                  onOpenHistory();
                }
              }}
              className="inline-flex min-h-[44px] items-center text-[16px] font-bold text-vault underline underline-offset-4 hover:text-vault-dark"
            >
              Open Your past checks
            </a>
          )}
        </div>
        <p className="mt-1 mb-0 text-[16px] text-ink-2">
          Forget everything below does not delete Your past checks — those stay separate on this device.
        </p>
      </Card>

      {/* Forget everything */}
      <div className="mt-6">
        {!confirmForget ? (
          <Button variant="secondary" onClick={() => setConfirmForget(true)}>
            Forget everything
          </Button>
        ) : (
          <Card className="border-blocked">
            <p className="m-0 text-[17px] font-bold text-ink">
              Remove all saved phrases and switches from this device?
            </p>
            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
              <Button
                variant="danger"
                onClick={() => {
                  onSave(emptyProfile());
                  setConfirmForget(false);
                }}
                className="sm:flex-1"
              >
                Confirm forget everything
              </Button>
              <Button variant="secondary" onClick={() => setConfirmForget(false)} className="sm:flex-1">
                Cancel
              </Button>
            </div>
          </Card>
        )}
      </div>

      <div className="mt-5">
        <Button variant="quiet" onClick={onBack}>
          Back
        </Button>
      </div>
    </ScreenShell>
  );
}
