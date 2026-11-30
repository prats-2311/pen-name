# Pen Name brief for Antigravity: explain findings in the patient's language (Checkpoint J)

`docs/UI_BRIEF.md` and `DESIGN.md` still apply. Pull first. Don't edit `src/engine/`, `ios/` or `firebase.json`. The engine is done and tested (`src/engine/translate.ts`, `translate.test.ts`).

**Hard cut-off: merged with all tests passing by 2026-11-30 10:00 UTC.** If it isn't ready by then, stop and report. Claude Code will review and deploy, or drop it.

## 0. What changed since Checkpoint I
- Checkpoint I was reviewed and deployed.
- New evals: held-out set 2, the photo path and two A/B tests (`eval/README.md`).
- Engine changes: line-wrap fixes, a sex-aware screening check and new detail labels.
- **New:** `AppDeps.translateFindings(findings, lang, tokenMap)` in `src/App.tsx`. It returns `{ lang, items: [{ issue, reason }], inferenceSource }`, with items in the same order as `findings`. The real call runs Gemini Nano on the device first (`PREFER_ON_DEVICE`), with the cloud as the fallback. `LANGUAGES` from `src/engine/translate.ts` gives the choices: English, Español, Français, Deutsch, 日本語.

## 1. The feature (step 4, findings)
Patients who don't read English well can read the findings in their own language. **The letter to the billing office stays in English** (billing offices read English), and the screen says so.

- **Under the findings heading,** a small control: "Explain these in" plus a `<select>` (`id`/`name` set) listing `LANGUAGES`, defaulting to English.
- **Choosing a language** calls `deps.translateFindings(result.findings, code, prepared.tokenMap)`.
  - While it runs, show "Translating…" and keep the English findings visible.
  - When it returns, show each finding's translated issue and reason in place of the English ones, with a "Show English" toggle.
  - Under the list, a quiet label: "Translated on this device" when `inferenceSource === 'on_device'`, otherwise "Translated in the cloud (no personal details sent)".
- **On an error** (the engine rejects translations that changed a code or amount, or came back malformed), show a calm Notice: "We couldn't translate these reliably, so we're showing them in English." Keep English.
- **One line under the control:** "Your letter stays in English for the billing office."
- Choosing English again shows the originals with no call. Cache each language's result for the current check, so switching back and forth makes no repeat calls.
- Fake deps without `translateFindings` (tests, older builds): hide the control.

## 2. Tests (TDD: failing test first, using fake deps)
1. With a fake `translateFindings` returning Spanish items, choosing "Español" shows the Spanish issue text and "Translated on this device". "Show English" brings the English back.
2. The fake receives the real `tokenMap` and `result.findings`. Choosing Español twice calls it once (the cache).
3. A rejecting fake shows the "couldn't translate" Notice, and the English findings stay.
4. The letter on step 5 is unchanged after translating (still English, same text as before).
5. With no `translateFindings` dependency, the control isn't rendered.
6. Every new form field has an `id` and `name`.

## 3. Checkpoint J report
- Files changed.
- Test count before and after, with the `npm test` tail (194 now).
- The `npm run build` result.
- `git diff --stat src/engine ios firebase.json`, which must be empty.
- Screenshots at 390 px and 1280 px: step 4 in English and in Español, and the error Notice.
