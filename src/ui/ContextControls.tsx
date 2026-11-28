import type { ContextChoices, PatientContext, Sex } from '../engine/context';
import { Card } from './Card';

export function ContextControls({
  context,
  contextOn,
  onChange,
}: {
  context: PatientContext;
  contextOn: ContextChoices;
  onChange: (choices: ContextChoices, sex?: Sex) => void;
}) {
  const hasContext = context.age !== undefined || Boolean(context.state);
  if (!hasContext) return null;

  return (
    <Card className="mt-4">
      <h2 className="m-0 text-[19px] font-bold text-ink">Shared to improve the review</h2>
      <div className="mt-3 flex flex-col gap-3.5">
        {context.age !== undefined && (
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
                Worked out on your device. Helps spot screenings that are usually free at your age.
              </span>
            </span>
          </label>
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
    </Card>
  );
}
