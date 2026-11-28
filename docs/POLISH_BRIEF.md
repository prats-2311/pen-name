# Pen Name brief for Antigravity: polish pass (Checkpoint G)

`docs/UI_BRIEF.md` and `DESIGN.md` still apply. Pull first: start from the commit that adds this brief.

## 0. What changed since your last checkpoint

- **The product is now called Pen Name** (it used to be VaultScan). The live app is at https://penname-app.web.app. The Firebase project ID and the iOS bundle ID keep the old name, so leave those alone.
- **Claude Code's recent commits:**
  - The receipt now reports App Check truthfully, and the header pill tells the truth while sending.
  - Cloud models time out and fall back to the next one. The model names come from Remote Config.
  - The App Check token is fetched and Gemini Nano warmed up when the page loads.
  - Step 4 streams Gemini's thinking while you wait.
  - The letter adds the device's own findings before the sign-off.
  - The Download buttons were fixed, and hosting no longer caches app routes.
- **Don't edit** `src/engine/`, `ios/` or `firebase.json`. Claude Code mirrors the UI changes below on the iPhone.

## 1. Rename the step: "Checking the arithmetic" becomes "Checking the charges"

`src/screens/Screen2OnDevice.tsx:125`. The device checks find duplicates and preventive care, not just wrong totals.

## 2. One name for each kind of detail

The same detail is labelled differently on step 2 and step 3:

| Kind | `CoveredDetailsList.tsx` | `TokenText.tsx` | Use everywhere |
|---|---|---|---|
| `INSURANCE_ID` | Member ID | Insurance ID | **Insurance ID** |
| `ACCOUNT_NUMBER` | Account ID | Account # | **Account number** |

Put one label map in `src/ui/labels.ts` and have every component import it, including any others you find with `grep -rn "INSURANCE_ID:" src/ui src/screens`. Keep the existing labels for the other kinds unless two files disagree; if they do, list the disagreement in your report.

## 3. Show which part of the letter the device added

The filled-in letter can contain a paragraph that starts "I also checked the bill myself and found:". Gemini never saw it; the device added it from its own checks. On step 5 (and in the "As Google wrote it" comparison, if it shows there):

- Give that paragraph a quiet marker, using an existing DESIGN.md token: for example a left rule and a small "Added on your device" label above it.
- The copied and downloaded text stays plain text, with no label inside it.
- Import the intro string as `DEVICE_FINDINGS_INTRO` from `src/engine/letter.ts`. Don't hard-code the sentence.
- With no device findings, nothing changes.

## 4. Clear the Chrome DevTools Issues panel

On the production build (`npm run build && npx vite preview`), open DevTools → Issues and work through every issue on the landing page, then on each step of a sample run on both paths. The live site shows about 15. Typical causes are form fields without `id`/`name`, a `<label>` that isn't tied to its field, and missing `autocomplete` attributes. Fix what is ours. For anything coming from Firebase, reCAPTCHA or the browser itself, say so in the report and leave it.

## 5. Tests (TDD: failing test first)

1. Step 2 shows "Checking the charges" and never "arithmetic".
2. Insurance and account details get the same label on step 2 and step 3: render both for one sample and compare.
3. A letter containing the device paragraph shows "Added on your device" once. Copy and Download output doesn't contain that label. A letter without device findings shows no label.
4. Update any existing tests that assert the old strings. Don't delete them.

## 6. Checkpoint G report

- Files changed.
- Test count before and after, with the `npm test` tail (119 now).
- The `npm run build` result.
- `git diff --stat src/engine ios firebase.json`, which must be empty.
- The DevTools Issues count before and after, with each remaining issue and why it stays.
- Screenshots: step 2, step 3 and step 5 showing the marked paragraph, at phone and desktop widths.
