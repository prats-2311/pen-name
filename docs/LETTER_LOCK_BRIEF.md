# Pen Name brief for Antigravity: read the letter in your language, and "Keep it, locked" (Checkpoint K)

`docs/UI_BRIEF.md` and `DESIGN.md` still apply. Pull first. Don't edit `src/engine/`, `ios/` or `firebase.json`. The engines are done and tested.

**Hard cut-off: merged with all tests passing by 2026-11-30 10:00 UTC.** If it isn't ready by then, stop and report.

## 0. What changed since Checkpoint J
- Checkpoint J was reviewed and deployed. Translation was checked live on Chrome's Gemma 4 model: Spanish findings, "Translated on this device".
- **New:** `AppDeps.translateLetter(letter, lang, tokenMap)` in `src/App.tsx`. It returns `{ lang, text, inferenceSource }`. It runs on the device first (`PREFER_ON_DEVICE`), covers personal details before translating, and throws if a code or amount would change. It uses the same `LANGUAGES` as the findings.

## 1. Step 5: read your letter in your language
The letter that is **copied, downloaded, printed or kept stays in English**, because billing offices read English. This adds a translated copy to *read*.
- **Above the letter**, next to the "Filled in on your device / As Google wrote it" toggle, add a small control: "Read it in" plus a `<select>` (`id`/`name` set) with `LANGUAGES`, defaulting to English. **Pre-select the language chosen on step 4 if there was one** (keep that choice in App state).
- **Choosing a language** calls `deps.translateLetter(result.letter, code, prepared.tokenMap)`.
  - While it runs, show "Translating…" and keep the English letter visible.
  - When it returns, show the translated text in the letter area, with a clear label above it: "Translated copy to read · Your letter is sent in English", plus "Translated on this device" or "Translated in the cloud (no personal details sent)".
  - Add a "Show English" toggle.
- **Copy, Download and Print always use the English `result.letter`,** even while the translation is showing. Test this.
- **On an error,** show the calm Notice: "We couldn't translate your letter reliably, so we're showing it in English."
- **Cache per language** for the current check. With no `translateLetter` dependency, hide the control.

## 2. Step 5 "Keep this check": offer the lock right there
Today the card warns "It isn't encrypted" and sends people to another page to fix it.
- **When history isn't locked,** show two buttons:
  - "Keep it": today's behaviour and honest wording.
  - "Keep it, locked with a passcode": opens an inline passcode + confirm (at least `MIN_PASSCODE`, `id`/`name` set). On submit it uses `lockedKey(passcode)` and `saveLocked(storage, addRecord(existing, record), key)`, keeping the key in state for this visit, exactly like `/history`'s lock flow. Reuse that code; don't duplicate the crypto calls.
    - If unlocked checks are already saved, the same action locks **all** of them. Say so: "This locks all your past checks."
    - Afterwards: "Saved and locked with your passcode", with a link to `/history`.
- **When history is already locked:** keep today's behaviour, which asks for the passcode if the key isn't in memory.
- **Copy for the unlocked "Keep it":** "Saves the date, what was flagged and your letter in this browser only. Not encrypted unless you lock it."

## 3. Tests (TDD: failing test first, using fake deps and real WebCrypto)
1. Choosing Español on step 5 shows the fake's Spanish text and the "Translated copy to read · Your letter is sent in English" label. Copy and Download still produce the **English** letter text.
2. The step-4 language choice pre-selects step 5. Choosing the same language twice calls `translateLetter` once.
3. A rejecting `translateLetter` shows the Notice, and the English letter stays.
4. "Keep it, locked with a passcode" on a fresh browser stores an encrypted blob with no "Maria" or "Emergency" in it, and `/history` then asks for the passcode. With one earlier unlocked check, both end up encrypted.
5. Plain "Keep it" still stores plain JSON, with the new wording.
6. Every new form field has an `id` and `name`.

## 4. Checkpoint K report
- Files changed.
- Test count before and after, with the `npm test` tail (208 now).
- The `npm run build` result.
- `git diff --stat src/engine ios firebase.json`, which must be empty.
- Screenshots at 390 px and 1280 px: step 5 with the Spanish copy showing, and the "Keep it, locked" inline form and its success state.
