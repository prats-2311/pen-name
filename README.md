# Pen Name

**Get AI help with your medical bill, without the AI learning who you are.**

Your phone or laptop covers your personal details on the device. Gemini reviews the charges under a pen name (`[PERSON_NAME_1]`, `[INSURANCE_ID_1]`, …). Your device then signs the dispute letter with your real details.

Built for #BuildHybridAI 2026 with **Google Firebase AI Logic**, on two platforms:
- **Chrome (web):** Gemini Nano on the device, through Firebase AI Logic's hybrid inference.
- **iPhone (SwiftUI):** Apple's on-device Foundation Model, Apple Vision to read the photo, and Gemini through the Firebase AI Logic iOS SDK.

Live web app: https://penname-app.web.app

## How it works

1. **On the device:** the bill photo is read, and personal details (name, date of birth, SSN, insurance and account IDs, address, phone, email) are found by rules plus the on-device model, then replaced with tokens.
2. **The person checks:** they see exactly the text that will be sent, and can tap any word to cover it too.
3. **Translate, don't just hide:** if the person chooses, age (worked out from the date of birth at the service date, with 90 and over grouped) and state are shared instead of the date of birth and address. Nothing is shared by default.
4. **Device checks:** duplicate codes, totals that don't add up, and age-based preventive-care screenings that are usually free. All run on the device.
5. **In the cloud:** Gemini (`gemini-3.5-flash`, with a fallback model and retries, model names from Remote Config) reviews the tokenized charges and writes a dispute letter using the tokens.
6. **Back on the device:** a leak guard re-checks the outgoing text before anything is sent. The letter's tokens are filled back in on the device.

The cloud only ever receives tokenized text. App Check (reCAPTCHA Enterprise on the web, App Check on iOS) protects the Gemini calls.

### Also in the product
- **Take it to any AI:** make a safe, tokenized copy of one or more documents for any AI chat, then paste the reply back to have your details filled in on the device. The same person gets the same token across every document.
- **Privacy profile:** "always cover" and "never cover" phrases, plus optional categories (provider names, dates of service), remembered on this device only. IDs, SSNs, birth dates and contact details can never be uncovered.
- **Real navigation:** shareable links for the entry points (`/check`, `/share`, `/profile`). Documents are never kept across a reload.

## Evaluation

Synthetic bills with every personal detail known in advance. A script runs the real engine on them and counts what was covered. Full method: [`eval/README.md`](eval/README.md). Results are committed in `eval/*.json` and shown at [`/eval.html`](https://penname-app.web.app/eval.html).

Held-out set (15 bills, 3 layouts not used while writing the rules):

| Engine | Personal details covered | Bills fully protected |
|---|---|---|
| Rules only | 60 of 120 | 0 of 15 |
| Rules + Gemini Nano (Chrome) | 120 of 120 | 15 of 15 |
| Rules + Apple Foundation Model (iPhone simulator) | 120 of 120 | 15 of 15 |

Device checks on the held-out set: 4 of 4 duplicates and 3 of 3 wrong totals found, with 0 false alarms.

## Run it

Web (Node 20+, Chrome with Gemini Nano for the on-device model; without it the app runs rules-only and says so):

```bash
npm install
cp .env.example .env.local   # fill in your Firebase web config and reCAPTCHA Enterprise site key
npm run dev                  # http://localhost:5173
npm test
```

iPhone (Xcode 27, iOS 27 simulator or device with Apple Intelligence; needs your own `ios/GoogleService-Info.plist`):

```bash
cd ios && xcodegen generate && open PenName.xcodeproj
cd ios/PenNameEngine && swift test
```

## Layout

- `src/engine/`: the web privacy engine (rules, merging, tokens, leak guard, bill checks, context, preventive care, share, profile) and its tests.
- `src/`: the React app.
- `ios/PenNameEngine/`: the same engine ported to Swift, with the same tests.
- `ios/PenName/`: the SwiftUI app.
- `eval/`: eval scripts, method and committed results.

## Limits

- Not legal or medical advice. Pen Name never judges whether care was medically necessary.
- "Personal details covered on your device" is what we claim. Pen Name doesn't claim HIPAA compliance or formal de-identification.
- On the web, the privacy profile is stored in the browser's local storage, which isn't encrypted.

## Licence

Apache License 2.0, see [`LICENSE`](LICENSE). Copyright 2026 Prateek Srivastava.
