# Pen Name brief for Antigravity: "Your past checks" (Checkpoint H)

`docs/UI_BRIEF.md` and `DESIGN.md` still apply. Pull first. Don't edit `src/engine/`, `ios/` or `firebase.json`. Claude Code builds the iPhone side.

## 0. What changed since Checkpoint G
- **The repo is public** at https://github.com/prats-2311/pen-name. History was rewritten before publishing, so old commit hashes no longer exist. Pull or re-clone.
- **The landing page** has a new "Better answers, still private" section, and an "Age 44 · Texas" line in the comparison card.
- **The privacy profile remembers sharing choices** (age, state, sex). Step 3 starts from them and offers "Remember these choices for next time". The profile screen has a "Share instead, on future bills" card. See `src/sharing.test.tsx`.
- **The engine for this checkpoint already exists:** `src/engine/history.ts` with tests (`makeRecord`, `addRecord`, `removeRecord`, `loadHistory`, `saveHistory`, `clearHistory`, `MAX_RECORDS`).

## 1. The feature
People who dispute a bill come back to it. History is **off by default**, kept **on this device only**, and stores **results, not the bill**. The engine already enforces what is saved:
- **Saved:** date, bill title, printed total, findings (issue + amount), the flagged total, and the filled-in letter.
- **Never saved:** the photo, the bill text, the token map. The engine also re-covers the SSN, birth date and insurance ID inside the saved letter.

## 2. Screens
1. **Step 5 (letter):** below the letter actions, add a quiet card titled "Keep this check on this device?"
   - Body: "Saves the date, what was flagged and your letter, in this browser on this computer only. It isn't encrypted, and anyone using this browser could open it. The bill itself is never saved."
   - Button: "Keep it". After saving, it becomes "Saved to Your past checks", with a link to `/history`.
   - Never save automatically. Saving the same run twice must not create two entries: keep the record id in state.
2. **New route `/history`, titled "Your past checks":**
   - **List, newest first:** date (e.g. "29 Nov 2026"), bill title, printed total, and "$X flagged" (or "Nothing flagged").
   - **Opening one** (inline expand or an in-page panel; no record ids in the URL) shows the findings list, the letter, "Copy letter", "Download" (same as step 5) and "Delete this check".
   - **"Delete all"** asks for confirmation first, using the same pattern as "Forget everything" on the profile.
   - **Empty state:** "Nothing saved yet. At the end of a check, choose "Keep it" to see it here."
   - Show the same honesty Notice as on step 5, in short form.
3. **Entry points:**
   - On the landing page, a quiet link "Your past checks (N)" next to "Your privacy profile", shown only when N > 0.
   - On the profile screen, a line "Your past checks: N saved" with a link.
4. **Title:** "Your past checks · Pen Name". Focus moves to the `h1`, as on every other route.

## 3. Behaviour
- Load the history with `loadHistory(deviceStorage)` and save with `saveHistory`. Use the same try/catch storage wrapper as the profile in `App.tsx`. A blocked-storage browser simply shows the empty state.
- **Title for the record:** the sample's title for sample bills, "Your bill" for a photo, "Pasted bill" for pasted text. Use the sample's `printedTotal` when it exists.
- "Forget everything" on the profile does **not** delete history; the two are separate. The profile screen states this in one line.
- Nothing from history ever goes into a URL, a query string or the cloud.

## 4. Tests (TDD: failing test first)
1. Step 5 shows "Keep this check on this device?". Before "Keep it" is pressed, nothing is written to `localStorage`. After it, exactly one record exists, and a second press doesn't add another.
2. The saved JSON for the ER sample contains "Maria Alvarez" and "$1,850" in the findings, and never contains `914-00-2817`, `06/14/1982` or `AET-441092`.
3. `/history` lists records newest first. Opening one shows the letter. "Delete this check" removes only that one; "Delete all" asks first, then empties the list and removes the storage key.
4. The landing page link appears only when at least one check is saved, and shows the count.
5. "Forget everything" on the profile leaves the history in place.
6. Every new form field has an `id` and `name` (keep the DevTools Issues panel clean).

## 5. Checkpoint H report
- Files changed.
- Test count before and after, with the `npm test` tail (currently 138).
- The `npm run build` result.
- `git diff --stat src/engine ios firebase.json`, which must be empty.
- Screenshots at 390 px and 1280 px: step 5 before and after "Keep it", `/history` with two records with one opened, and the empty state.
