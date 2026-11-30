# Pen Name brief for Antigravity: passcode lock, age check, video assets (Checkpoint I)

`docs/UI_BRIEF.md` and `DESIGN.md` still apply. Pull first. Don't edit `src/engine/`, `ios/` or `firebase.json`. Claude Code has already written and tested the engine for parts 1 and 2.

## 0. What changed since Checkpoint H
- Checkpoint H was reviewed: 149 tests pass, and the build works. It's deployed.
- New engine pieces:
  - `src/engine/historyLock.ts`: `lockedKey`, `saveLocked`, `loadLocked`, `isLocked`, `WrongPasscodeError`, `MIN_PASSCODE`.
  - `saveHistory(storage, list, { removeLock })`: the plain save now **refuses to overwrite a locked history** unless `removeLock: true` is passed.
  - `PatientContext.ageFrom`, `PatientContext.ageCorrected` and `withAge(prepared, age)` in `src/engine/pipeline.ts`.
- `eval/README.md` has a new "Share a little" A/B section. Read it so the UI copy never claims more than it shows.

## 1. Passcode lock for "Your past checks" (web)
The current note says history "isn't encrypted, and anyone using this browser could open it". Give people a real option:
- **On `/history`, when there is at least one check and no lock:** a card titled "Lock with a passcode".
  - Body: "Encrypts your past checks on this computer. Without the passcode nobody can open them, including us. If you forget it, these saved checks can't be recovered; the bill was never saved anyway."
  - Fields: passcode and confirm passcode, at least `MIN_PASSCODE` characters, with the button "Lock".
  - On Lock: `const k = await lockedKey(passcode)`, then `await saveLocked(storage, list, k)`. Keep `k` in React state for this visit only, never in storage.
- **When `isLocked(storage)` is true and there is no key in memory:**
  - `/history` shows an unlock form ("Enter your passcode") instead of the list. Derive with `lockedKey(passcode, storage.getItem(HISTORY_KEY))`, then `loadLocked`.
  - A `WrongPasscodeError` shows "That passcode doesn't open these checks." Never clear anything on a wrong passcode.
  - The landing link reads "Your past checks (locked)", because the count is unknown.
- **"Keep it" on step 5 while locked:**
  - If the key is in memory, add the record and `saveLocked`.
  - If not, ask for the passcode inline first. Never fall back to the plain save; the engine refuses anyway, so the record would be lost silently.
- **While unlocked:**
  - "Remove the lock" calls `saveHistory(storage, list, { removeLock: true })`.
  - "Delete all" keeps using `clearHistory`, which already removes locked data.
- **Copy updates:**
  - Step 5 card, when locked: "Saves the date, what was flagged and your letter, encrypted with your passcode on this computer."
  - Step 5 card, when unlocked, keeps today's honest wording plus "You can lock your past checks with a passcode."
- **Derivation is deliberately slow** (600,000 rounds, about 0.3–1 s). Show "Unlocking…" or "Locking…" and disable the button while it runs.

## 2. Step 3: show where the age came from, and let the person correct it
In the "Shared to improve the review" card (`src/ui/ContextControls.tsx`):
- Under "Age: 54", show `context.ageFrom` as: "Worked out on your device from birth date 03/19/1972 and Service Date 11/02/2026. Only the age is sent." When `onLabel` is `today`, say "and today's date".
- Add a small "Change" button that opens a number input (`id`/`name` set, `inputMode="numeric"`). On save, call `withAge(prepared, n)` and pass the result up through the existing `onUpdateContext` path. Show any thrown error message inline.
- When `context.ageCorrected` is set: "You changed this to 35."
- The birth date appears only in this on-device line. Test that it never appears in the text that `outgoing(prepared)` produces.
- Apply the same to `ShareS2Covered.tsx`, which uses the same component.

## 3. Video assets (static HTML pages in `docs/video/`, not shipped)
Each is a 1920×1080 page using the DESIGN.md tokens and fonts, so it can be screen-captured cleanly:
1. **`architecture.html`:** three columns, left to right.
   - **"On your device":**
     - photo read by Gemini Nano (Chrome) or Apple Vision (iPhone);
     - rules plus the on-device model cover personal details;
     - leak guard;
     - device checks: duplicates, totals, free screenings.
   - **"Firebase AI Logic":** App Check and Remote Config (model plus fallback). One arrow: "only stand-ins, e.g. [PERSON_NAME_1], plus age/state if you share them".
   - **"Gemini in the cloud":** reviews charges and writes the letter with stand-ins.
   - **A return arrow back to the device:** "your device fills in your real details".
   - Caption at the bottom: "Same engine on Chrome and iPhone".
2. **`end-card.html`:**
   - "Pen Name" in large type;
   - the line "Get AI help with your medical bill, without the AI learning who you are.";
   - `penname-app.web.app` and `github.com/prats-2311/pen-name`;
   - "Built with Firebase AI Logic · Gemini Nano · Apple Foundation Models".

Use no logos you don't own. Text only, plus simple shapes.

## 4. Tests (TDD: failing test first)
1. **Lock:**
   - With two saved checks, locking replaces the stored value with a blob that contains neither "Maria" nor "Emergency".
   - Reloading shows the unlock form. The right passcode shows both checks; a wrong one shows the error and leaves storage unchanged.
   - Use a short passcode and mock nothing in the crypto: WebCrypto works in jsdom on Node 20. If timing is a problem, the engine accepts an `iterations` argument, but the app must use the default.
2. **"Keep it" while locked:** with the key in memory it adds the check and storage stays encrypted. Without the key it asks for the passcode and never writes plain JSON.
3. **"Remove the lock"** stores plain JSON again. **"Delete all"** removes the key from storage.
4. **Age line:** the ER sample shows "birth date 06/14/1982" on step 3. Changing the age to 35 updates the switch label and the outgoing text ("age 35"). The outgoing text never contains "06/14/1982".
5. Every new form field has an `id` and `name`.

## 5. Checkpoint I report
- Files changed.
- Test count before and after, with the `npm test` tail (156 now).
- The `npm run build` result.
- `git diff --stat src/engine ios firebase.json`, which must be empty.
- Screenshots at 390 px and 1280 px: `/history` locked, the unlock form, step 3 with the age line and the Change field, and both video pages at 1920×1080.
