# VaultScan brief for Antigravity: the privacy profile (Checkpoint E)

Finish and report Checkpoint D (`docs/SHARE_BRIEF.md`) first, then start this one. `docs/UI_BRIEF.md` and `DESIGN.md` still apply: hard rules, quality bar, design system.

## 1. The idea in one paragraph

Today every new document starts from zero, so the person re-taps the same things each time: their employer, their child's name, a clinic they'd rather not show. The privacy profile remembers their choices **on this device only**. Next time, those items are covered automatically, each with a quiet "from your profile" label. The person can still uncover any of them for one document. It also works the other way: "never cover this" keeps something visible that would otherwise be covered.

The line for the product: **"It learns what you keep private, and that learning never leaves this device."**

## 2. The engine API (finished; do not edit `src/engine/`)

All of it is in `src/engine/profile.ts`, with tests in `profile.test.ts`.

```ts
import { emptyProfile, remember, forget, setCategory, loadProfile, saveProfile, type PrivacyProfile } from './engine/profile';
import { runScan, uncover } from './engine/pipeline';
import { prepareShare, uncoverInShare } from './engine/share';

let profile = loadProfile(localStorage);            // safe: corrupt or blocked storage gives an empty profile
profile = remember(profile, 'Acme Corp', 'always'); // or 'never'; moving a phrase to one list removes it from the other
profile = forget(profile, 'Acme Corp');
profile = setCategory(profile, 'PROVIDER_NAME', true); // categories: 'PROVIDER_NAME' | 'SERVICE_DATE'
saveProfile(localStorage, profile);                 // never throws
const fresh = emptyProfile();                       // "Forget everything" = save this

// Both paths take the profile as an optional last argument:
const prepared = await runScan.prepare(rawText, deps, profile);
const bundle = await prepareShare(sources, deps, profile);

// The person uncovers one item for THIS document only (the profile is unchanged):
const p2 = uncover(prepared, 'Acme Corp');        // returns the same object if not allowed
const b2 = uncoverInShare(bundle, 'Acme Corp');
```

How it behaves, so the UI tells the truth:
- Items the profile covered have `source: 'profile'` in `detections`. Use that for the "from your profile" label and in ReceiptPanel's counts. Today ReceiptPanel and TokenText only know `rules | nano | both | person`, so add the fifth.
- Remembered phrases match **whole words, in any casing** ("acme corp" covers "ACME CORP"; "Emma" doesn't cover "Emmanuel").
- Categories add two new token kinds, `[PROVIDER_NAME_1]` and `[SERVICE_DATE_1]`. Provider names are found from labels like "Attending Physician:" and "Dr. …"; service dates from "Date of Service:" and similar. Billing dates are not touched.
- **Protected kinds can't be uncovered**, neither by never-cover nor by per-document uncover: SSN, date of birth, insurance ID, account number, phone, email. `uncover` returns the same object for them. In the UI, don't offer uncover on those at all, and if needed say why in one line: "IDs and contact details always stay covered."
- The profile lives in `localStorage` under `vaultscan.privacyProfile.v1`. Nothing about it goes to Firebase.

## 3. The UI

**Off by default.** Until the person saves their first choice, nothing is stored. The first time they would save, explain once in a Notice: "VaultScan will remember this on this device only. You can see and delete everything in Your privacy profile."

**On tap-to-cover** (audit screen 3 and share S2): after the person covers a phrase, show a small inline choice next to the new chip: **"Always cover this"**. Don't use a modal. Tapping it calls `remember(…, 'always')` and saves.

**On any covered item that isn't protected:** a small **"Show it this time"** action calls `uncover` / `uncoverInShare`. If the item came from the profile, offer a second action too: **"Stop covering it"**, which calls `forget` and saves.

**On a covered item the person wants kept visible from now on:** **"Never cover this"** calls `remember(…, 'never')`. Show it only for non-protected kinds.

**Labels:** profile-covered items show a quiet chip or underline variant, "from your profile", distinct from but calm next to the existing "you covered" style. Add a one-line summary on the on-device screen when it applies, using real counts: "3 items covered from your profile."

**"Your privacy profile" screen,** reached from the header privacy status and from a link on the landing page:
- Two lists, **Always cover** and **Never cover**, each phrase with a delete button. Add a text field to type a phrase directly.
- Two category switches: **Doctor and provider names**, **Dates of service**.
- One line about the cost: "Every cover hides context from the review. If you cover provider names, the review can't spot a bill from the wrong provider."
- **"Forget everything"**: a confirm step, then `saveProfile(localStorage, emptyProfile())`.
- The privacy line, prominently: "Your profile lives only on this device. VaultScan never uploads it."

**Receipt:** add "covered from your profile: N" from real detection counts.

## 4. Copy rules

- "On this device only" and "never uploaded", both true. Don't say "encrypted" on the web, because `localStorage` isn't.
- Never imply the profile syncs, backs up, or follows the person to another device.

## 5. Tests (TDD: failing test first)

1. With an empty profile, covering a phrase and tapping "Always cover this" writes `vaultscan.privacyProfile.v1` to `localStorage` (clear storage in `beforeEach`).
2. With a profile in storage, starting a sample shows the remembered phrase covered with the "from your profile" label, and the count line shows the real number.
3. "Show it this time" uncovers on this document, and the profile in storage is unchanged.
4. No uncover or never-cover action is rendered for an insurance ID chip.
5. The profile screen lists phrases, deletes one, toggles a category, and "Forget everything" after confirming leaves an empty profile in storage.
6. The share path (S2) applies the same profile across both documents.

## 6. Checkpoint E report

Stop and report:
- Files changed.
- Test count before and after, with the `npm test` output tail.
- `npm run build` result.
- `git diff --stat src/engine ios` (must be empty).
- Screenshots at desktop and 390px: the on-device screen with profile labels, the inline "Always cover this", and the profile screen.
