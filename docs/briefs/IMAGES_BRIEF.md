# Pen Name brief for Antigravity: story images and diagrams for the README and Devpost (Checkpoint L)

Pull first. **Only add files under `docs/images/`** (sources in `docs/images/src/`, PNGs in `docs/images/`). Don't touch app code, `src/`, `ios/`, the README or `firebase.json`. Claude Code writes the README around these images.

**Hard cut-off: merged by 2026-11-30 12:00 UTC.**

## The model to follow
Trust Circle (`~/Documents/paypal/docs/images/story-ask-the-real-person.png` and `diagram-lead-story.png`, **read-only**, don't edit that repo):
- **Story images:** 1800×1200. A small coloured kicker ("2 · ASK THE REAL PERSON"), a large headline, three phone screens in a row with a one-line caption under each, on a calm off-white background.
- **Diagrams:** the same frame, with a clean diagram inside a white rounded card.

Use Pen Name's DESIGN.md tokens and fonts, not Trust Circle's.

## Inputs (already in the repo, real runs)
`docs/images/screens/`:
- **iPhone simulator:** `ios-landing`, `ios-cover` (step 2), `ios-send` (step 3), `ios-findings` (step 4), `ios-findings-es`, `ios-letter` (step 5), `ios-share-covered`, `ios-share-reply`, `ios-profile`, `ios-past-checks`.
- **Web, live:** `web-landing`, `web-findings-es`, `web-letter`, `web-eval`.

Put the iPhone shots in a simple rounded phone frame. Crop web shots to the content column and give them a light browser frame. **Never edit what a screenshot shows.**

## Images to make (1800×1200 PNG each, HTML source in `docs/images/src/`)
1. **`story-the-check.png`**
   - Kicker: "1 · THE CHECK". Headline: "Google wrote it. Your phone signed it."
   - Phones: `ios-send`, `ios-findings`, `ios-letter`.
   - Captions:
     - "Step 3: exactly what Google will see. Stand-ins, never your name or SSN."
     - "Gemini reviews the charges under a pen name."
     - "Your phone fills your real details back in."
2. **`story-share-a-little.png`**
   - Kicker: "2 · TRANSLATE, DON'T HIDE". Headline: "Share your age, not your birth date."
   - Left: a crop of `web-landing` showing the comparison card with "Age 44 · Texas".
   - Right: a simple bar or arrow chart from **eval/README.md, both A/B tests**:

     | | Nothing shared → shared |
     |---|---|
     | Free screenings in the letter, test 1 | 1 of 12 → 12 of 12 |
     | Free screenings in the letter, test 2 (fresh bills) | 4 of 12 → 12 of 12 |
     | Codes that don't match the patient's sex | 0 of 4 → 4 of 4, both tests |

   - Footnote: "Synthetic bills, real Gemini review (gemini-3.5-flash-lite). Small sets: the direction, not a rate."
3. **`story-two-platforms.png`**
   - Kicker: "3 · CHROME AND IPHONE". Headline: "Same engine. Explained in your language, on your device."
   - Left: `web-findings-es`, captioned "Chrome · Gemini Nano 4 translates on the device".
   - Right: `ios-findings-es`, captioned "iPhone · Apple's on-device model translates".
   - Line: "Your letter stays in English for the billing office."
4. **`diagram-architecture.png`**
   - Adapt `docs/video/architecture.html`: on your device → Firebase AI Logic (App Check, Remote Config) → Gemini in the cloud, plus the return path "your device fills in your real details".
   - Add one line under the device box: "Chrome: Gemini Nano (on-device, PREFER_ON_DEVICE for explain and translate) · iPhone: Apple Vision + Apple's on-device model".
5. **`diagram-one-check.png`:** a sequence diagram with lanes Person · Device (rules + on-device model) · Firebase AI Logic · Gemini. Numbered steps:
   1. photo read on the device;
   2. personal details covered with stand-ins;
   3. device checks (duplicates, totals, free screenings);
   4. the person reviews exactly what will be sent;
   5. the leak guard re-checks;
   6. App Check token and Remote Config model;
   7. Gemini reviews the stand-in text;
   8. the letter comes back with stand-ins;
   9. the device fills in real details and adds its own findings;
   10. optional: findings translated on the device.
6. **`result-numbers.png`:** four tiles, numbers exactly as below (from the eval files):
   - "Held-out bills, on-device step: 120 of 120 details on Chrome (Gemini Nano v3; Nano 4 after fixes, 119 on its first run) and iPhone; rules alone 60 of 120 on the first run"
   - "Second held-out set (pharmacy, dental, scanned EOB, lab): first run 75 of 90 on iPhone → 90 of 90 after fixes, both platforms"
   - "27 bill photos: 210 of 210 on iPhone and on Chrome (Nano v3) after line-wrap fixes"
   - "Sharing age instead of birth date: free screenings in the letter 1 → 12 of 12 and 4 → 12 of 12"

   Footer: "All synthetic test bills; every run, including misses, at penname-app.web.app/eval.html".

## Rules
- Text in the images must match the numbers above **exactly**. No other numbers.
- At least 28 px text at 1800 px width, so it stays readable when Devpost shrinks it.
- No logos you don't own; text and simple shapes only.

## Checkpoint L report
- Files added, with a thumbnail of each PNG.
- Confirm `git diff --stat -- . ':!docs/images'` is empty.
