import { useState } from 'react';
import { numericAge, type ContextChoices, type PatientContext, type Sex } from '../engine/context';
import { Card } from './Card';

export function ContextControls({
  context,
  contextOn,
  onChange,
  onSaveAge,
  saved,
  onRemember,
}: {
  context: PatientContext;
  contextOn: ContextChoices;
  onChange: (choices: ContextChoices, sex?: Sex) => void;
  onSaveAge?: (age: number) => void;
  /** The choices remembered in the privacy profile; when given, offers to remember the current ones. */
  saved?: { on: ContextChoices; sex?: Sex };
  onRemember?: () => void;
}) {
  const [justSaved, setJustSaved] = useState(false);
  const [editingAge, setEditingAge] = useState(false);
  const [ageDraft, setAgeDraft] = useState('');
  const [ageError, setAgeError] = useState<string | null>(null);
  const hasContext = context.age !== undefined || Boolean(context.state);
  if (!hasContext) return null;

  const matchesSaved =
    !!saved &&
    Boolean(saved.on.age) === Boolean(contextOn.age) &&
    Boolean(saved.on.state) === Boolean(contextOn.state) &&
    saved.sex === context.sex;
  const anythingSaved = !!saved && (Boolean(saved.on.age) || Boolean(saved.on.state) || Boolean(saved.sex));

  return (
    <Card className="mt-4">
      <h2 className="m-0 text-[19px] font-bold text-ink">Shared to improve the review</h2>
      <div className="mt-3 flex flex-col gap-3.5">
        {context.age !== undefined && (
          <div className="flex flex-col gap-2">
            <label
              htmlFor="context-age-checkbox"
              className="flex min-h-[44px] cursor-pointer items-start gap-3"
            >
              <input
                id="context-age-checkbox"
                name="context-age"
                type="checkbox"
                checked={Boolean(contextOn.age)}
                onChange={(e) =>
                  onChange(
                    { age: e.target.checked, state: Boolean(contextOn.state), sex: Boolean(context.sex) },
                    context.sex
                  )
                }
                className="mt-1 h-5 w-5 flex-none accent-vault"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-bold text-ink">Age: {context.age}</span>
                <span className="block text-[16px] text-ink-2">
                  Helps spot screenings that are usually free at your age.
                </span>
                {context.ageCorrected ? (
                  <span className="mt-1 block text-[16px] text-ink-2">
                    You changed this to {context.age}. Only the age is sent.
                  </span>
                ) : (
                  context.ageFrom && (
                    <span className="mt-1 block text-[16px] text-ink-2">
                      Worked out on your device from birth date {context.ageFrom.birthDate} and{' '}
                      {context.ageFrom.onLabel === 'today'
                        ? "today's date"
                        : `${context.ageFrom.onLabel} ${context.ageFrom.onDate}`}
                      . Only the age is sent.
                    </span>
                  )
                )}
              </span>
            </label>

            {onSaveAge && !editingAge && (
              <div className="pl-8">
                <button
                  type="button"
                  onClick={() => {
                    const current = numericAge(context.age);
                    setAgeDraft(current !== undefined ? String(current) : '');
                    setAgeError(null);
                    setEditingAge(true);
                  }}
                  className="min-h-[44px] px-1 text-[16px] font-bold text-vault underline underline-offset-4 hover:text-vault-dark"
                >
                  Change
                </button>
              </div>
            )}

            {onSaveAge && editingAge && (
              <div className="ml-8 flex flex-col gap-2 rounded-control border border-line bg-ground p-3">
                <label htmlFor="context-age-edit" className="text-[16px] font-bold text-ink">
                  Your age
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="context-age-edit"
                    name="context-age-edit"
                    type="number"
                    inputMode="numeric"
                    value={ageDraft}
                    onChange={(e) => setAgeDraft(e.target.value)}
                    className="min-h-[44px] w-28 rounded-control border border-line-strong bg-surface px-3 text-[16px] text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = ageDraft.trim();
                      const parsed = trimmed === '' ? Number.NaN : Number(trimmed);
                      try {
                        onSaveAge(parsed);
                        setAgeError(null);
                        setEditingAge(false);
                      } catch (err) {
                        setAgeError(err instanceof Error ? err.message : String(err));
                      }
                    }}
                    className="min-h-[44px] rounded-control bg-vault px-4 text-[16px] font-bold text-white hover:bg-vault-dark"
                  >
                    Save age
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAge(false);
                      setAgeError(null);
                    }}
                    className="min-h-[44px] px-2 text-[16px] font-medium text-ink-2 underline underline-offset-4"
                  >
                    Cancel
                  </button>
                </div>
                {ageError && (
                  <p role="alert" className="m-0 text-[16px] font-medium text-blocked-ink">
                    {ageError}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {context.state && (
          <label
            htmlFor="context-state-checkbox"
            className="flex min-h-[44px] cursor-pointer items-start gap-3"
          >
            <input
              id="context-state-checkbox"
              name="context-state"
              type="checkbox"
              checked={Boolean(contextOn.state)}
              onChange={(e) =>
                onChange(
                  { age: Boolean(contextOn.age), state: e.target.checked, sex: Boolean(context.sex) },
                  context.sex
                )
              }
              className="mt-1 h-5 w-5 flex-none accent-vault"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-bold text-ink">State: {context.state}</span>
              <span className="block text-[16px] text-ink-2">Some billing rules differ by state.</span>
            </span>
          </label>
        )}

        <div className="flex flex-col gap-1.5 pt-1">
          <label htmlFor="context-sex-select" className="text-[17px] font-bold text-ink">
            Sex (optional)
          </label>
          <select
            id="context-sex-select"
            name="context-sex"
            value={context.sex ?? ''}
            onChange={(e) => {
              const val = e.target.value as Sex | '';
              const nextSex = val === '' ? undefined : val;
              onChange(
                { age: Boolean(contextOn.age), state: Boolean(contextOn.state), sex: Boolean(nextSex) },
                nextSex
              );
            }}
            className="min-h-[48px] w-full rounded-control border border-line-strong bg-surface px-3.5 text-[16px] text-ink"
          >
            <option value="">Don&apos;t share</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
            <option value="intersex">Intersex</option>
          </select>
          <p className="m-0 text-[16px] text-ink-2">
            Only used for codes that usually apply to one sex. Findings never assume it.
          </p>
        </div>
      </div>

      {saved && matchesSaved && justSaved && (
        <p className="m-0 mt-3 text-[16px] font-bold text-covered-ink" role="status">
          Saved to your privacy profile. Future bills start with these choices.
        </p>
      )}
      {saved && matchesSaved && !justSaved && anythingSaved && (
        <p className="m-0 mt-3 text-[16px] text-ink-2">These choices came from your privacy profile.</p>
      )}
      {saved && onRemember && !matchesSaved && (
        <button
          type="button"
          onClick={() => {
            onRemember();
            setJustSaved(true);
          }}
          className="mt-3 min-h-[44px] text-left text-[16px] font-bold text-vault-ink underline underline-offset-4"
        >
          Remember these choices for next time
        </button>
      )}
    </Card>
  );
}
