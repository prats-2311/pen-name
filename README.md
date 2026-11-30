# Pen Name

**Use AI on your private documents without the AI learning who you are. Starting with the hardest case: medical bills.**

<p align="center">
  <img src="docs/images/screens/ios-send.png" alt="Step 3 on iPhone: exactly what will be sent to Google, with the name, birth date, SSN, insurance ID and account number shown as stand-ins" width="32%">
  <img src="docs/images/screens/ios-letter.png" alt="Step 5 on iPhone: the dispute letter Google wrote with stand-ins, filled in on the phone with the patient's real details" width="32%">
</p>

<img src="docs/images/screens/web-landing.png" alt="The web landing page: Check your medical bill for errors, without giving away who you are, with a card comparing your bill to what Google sees" width="100%">

Add a photo or a PDF of your bill. Your phone or laptop covers your personal details **on the device**. Gemini reviews the charges under a pen name (`[PERSON_NAME_1]`, `[INSURANCE_ID_1]`, …). Your device then signs the dispute letter with your real details. You see exactly what is sent before anything leaves. You can share your age instead of your birth date, so the review catches screenings that should have been free.

**Not only medical bills.** The safe copy covers the people in any document before it goes to an AI chat (a lease, a bank letter, a job offer, an insurance policy) and fills them back in on your device afterwards. The bill check is where we start, because the money and the privacy stakes are both high.

Built for #BuildHybridAI 2026 with **Google Firebase AI Logic**, on two platforms:
- **Chrome (web):** Gemini Nano on the device (measured on Gemini Nano 4, Chrome's Gemma 4 built-in model, and on Nano v3), Gemini in the cloud.
- **iPhone (SwiftUI):** Apple Vision reads the photo, Apple's on-device Foundation Model covers the details, Gemini in the cloud through the Firebase AI Logic iOS SDK.

- Live web app: https://penname-app.web.app
- Every test result, including the misses: https://penname-app.web.app/eval.html
- Video (under 3 minutes): https://youtu.be/0ADTzSwHykk

## Try it in two minutes

No sign-up. Open https://penname-app.web.app in desktop Chrome.

1. **Try a sample bill** › **Emergency room visit.** Step 2 shows each personal detail being covered on your device.
2. **Review what will be sent.** Step 3 is the exact text Gemini will see: stand-ins, never the name or SSN. Tap any word to cover it too.
3. **Send for review.** Step 4 lists the charges worth asking about, including the visit billed twice. Choose **Español** under the findings to read them in Spanish, translated on your device.
4. **See your letter.** Step 5 is the letter Google wrote, filled in on your device. Switch to **As Google wrote it** to see what Google actually had.
5. **Share a little:** start again with the **Screening mammogram** sample. On step 3, switch on **Age: 54**. Only the age is sent, never the birth date, and the findings now include a screening that is usually free at that age (found by the device's own check, and often by Gemini too).

6. **A PDF:** **Check a bill** › **Take or choose a photo or PDF**, and pick a PDF bill. Test files are in [`eval/pdf/`](eval/pdf): `er-bill.pdf` has text, `er-bill-scan.pdf` is a scan read by Gemini Nano.
7. **Any document:** **Get a safe copy for ChatGPT or Gemini** covers the people in a lease, a bank letter or a job offer too, and fills them back in when you paste the AI's reply.

Chrome without an on-device model still works: Pen Name says so and covers details with its rules alone.

## How it works

<img src="docs/images/story-the-check.png" alt="Google wrote it. Your phone signed it: step 3, exactly what Google sees; step 4, Gemini's review under a pen name; step 5, the letter filled in on the phone" width="100%">

### 1. Covered on your device
<img src="docs/images/screens/ios-cover.png" alt="Step 2: reading your bill, finding personal details and checking the charges, all on the phone, with each covered detail listed" width="280" align="right">

The bill is read on the device: a photo by Gemini Nano in Chrome or Apple Vision on iPhone, a PDF from its own text layer (pdf.js in Chrome, PDFKit on iPhone; a scanned PDF is read like a photo). Rules and the on-device model find the personal details: names, birth date, SSN, insurance, account, claim and record numbers, address, phone and email. Each one is replaced with a stand-in. The device also checks the bill itself: codes billed twice, totals that don't add up, and screenings that are usually free at your age.

<br clear="right">

### 2. You see every word first
<img src="docs/images/screens/ios-send.png" alt="Step 3: the exact text that will be sent, with stand-ins in place of personal details" width="280" align="right">

Nothing leaves until you have read the exact text and tapped Send. Tap any word to cover it as well. A leak guard re-checks the outgoing text, and stops the send if a covered detail is still there.

**Translate, don't just hide.** If you choose, Pen Name shares your age (worked out on the device from your birth date and the visit date, with 90 and over grouped), your state instead of your address, and your sex only if you pick it. Each is off until you turn it on. The screen shows where the age came from, and you can correct it.

<br clear="right">

### 3. Gemini reviews the charges under a pen name
<img src="docs/images/screens/ios-findings.png" alt="Step 4: two charges worth asking about, one found on the phone and one by Gemini" width="280" align="right">

Gemini, through Firebase AI Logic, gets only the covered text. It flags possible issues (duplicates, bundled services, unusual prices, codes billed at a higher level) and writes a dispute letter using the stand-ins. On the web, it streams its thinking to the waiting screen. **What is this charge?** explains one line in plain words, on the device first.

<br clear="right">

### 4. Your device signs the letter
<img src="docs/images/screens/ios-letter.png" alt="Step 5: the filled-in letter, with the paragraph the phone added from its own checks marked" width="280" align="right">

The letter comes back with stand-ins, and your device fills your real details back in. Findings that only the device's own checks found are added as a marked paragraph. **How this ran** shows every step: where it ran, how long it took, how many characters were sent, and the App Check result.

<br clear="right">

<img src="docs/images/story-share-a-little.png" alt="Share your age, not your birth date: free screenings in the letter went from 1 to 12 of 12 and 4 to 12 of 12 in two A/B tests" width="100%">

### 5. In your language
<img src="docs/images/screens/ios-findings-es.png" alt="Step 4 in Spanish: Mismo código emitido dos veces, translated on the phone" width="280" align="right">

The findings, and a copy of the letter to read, in Spanish, French, German or Japanese. Translation runs on the device first (Gemini Nano 4 in Chrome, Apple's model on iPhone), with Gemini in the cloud as the fallback. Personal details are swapped back to stand-ins before translating, so nothing personal reaches the cloud even on the fallback. A translation that changes any billing code or amount is rejected. **The letter you send stays in English** for the billing office.

<br clear="right">

<img src="docs/images/story-two-platforms.png" alt="Same engine on Chrome and iPhone: findings explained in Spanish on the device" width="100%">

### 6. Take it to any AI, and a profile that learns
<img src="docs/images/screens/ios-share-covered.png" alt="Safe copy: two documents covered with one shared set of stand-ins" width="280" align="right">

**Safe copy:** works on any document, not only bills: an insurance letter, lab results, a claim form. Cover one or more documents for any AI chat, then paste the reply back to have your details filled in on the device. The same person gets the same stand-in in every document.

**Privacy profile:** "always cover" and "never cover" phrases, optional categories (provider names, dates of service), and your sharing choices, remembered on the device only. IDs, SSNs, birth dates and contact details can never be uncovered.

**Your past checks:** optional. Results only, never the bill. On the web, you can lock them with a passcode (PBKDF2 with 600,000 rounds, then AES-256-GCM, using the browser's own WebCrypto). On iPhone, iOS protects the file whenever the phone is locked, and it is kept out of backups.

<br clear="right">

## How it uses Firebase AI Logic

| Step | Web (Chrome) | iPhone |
|---|---|---|
| Read the photo | `ONLY_ON_DEVICE` Gemini Nano (image input) | Apple Vision |
| Read a PDF | pdf.js text layer on the device; a scan's first page goes to Gemini Nano | PDFKit text layer; a scan's first page goes to Apple Vision |
| Find personal details | `ONLY_ON_DEVICE` Gemini Nano, structured output | `LanguageModelSession` with Apple's on-device model |
| Review the charges, write the letter | `ONLY_IN_CLOUD` Gemini, `generateContentStream` with thought summaries | `ai.geminiLanguageModel` through Firebase AI Logic's Apple Foundation Models integration |
| Explain a charge, translate | `PREFER_ON_DEVICE`: Nano first, cloud fallback | Apple's model first, Gemini fallback |
| App Check | reCAPTCHA Enterprise (debug provider on localhost) | App Check (debug provider in the simulator build) |
| Remote Config | cloud model, fallback model, thinking level | cloud model, fallback model |

The cloud model comes from Remote Config: the code defaults to `gemini-3.5-flash`, with `gemini-3.5-flash-lite` as the fallback. When `gemini-3.5-flash` was overloaded during the build (repeated timeouts and a 503), one Remote Config change switched the cloud model to `gemini-3.5-flash-lite`, with no new release. A review that hasn't started within 25 seconds hands over to the fallback model.

## Does it work? We measured it.

Synthetic bills with every personal detail known in advance; scripts run the real engine; results are committed in `eval/*.json`. Method and every run: [`eval/README.md`](eval/README.md) and https://penname-app.web.app/eval.html.

<img src="docs/images/result-numbers.png" alt="The headline numbers: 120 of 120 held-out details, 90 of 90 on the second set, 210 of 210 on photos, and the share-a-little A/B results" width="100%">

<img src="docs/images/screens/web-eval.png" alt="The eval page: held-out results for rules only, Gemini Nano v3, Gemini Nano 4 and Apple's model" width="100%">

| Test | Result |
|---|---|
| **Held-out bills** (15, layouts never used while writing the rules) | Rules alone 60 of 120 details (first run). With the on-device model: **120 of 120** on Chrome (Gemini Nano 4: 119 on its first run, 120 after fixes; Nano v3: 120 on its first run) and on iPhone |
| **Second held-out set** (pharmacy, dental, scanned EOB, lab report) | First run: iPhone 75 of 90. After fixing what it exposed: **90 of 90** on Chrome (Nano v3 and Nano 4) and iPhone. No longer a blind test, so both are published |
| **Starting from a photo** (27 bills as photos in 4 looks) | First runs 207–209 of 210. After line-wrap fixes: **210 of 210** on Chrome (Gemini Nano 4, and Nano v3) and on iPhone. No charge line damaged on any after-fix run |
| **Starting from a PDF** (the same 27 bills printed to PDF by Chrome, two layouts, rules only) | **199 of 210**, exactly the same as the same bills as plain text: every detail and charge read, no charge damaged, all 7 planted duplicates found on the device, no false alarms on the other 20 bills. Not yet measured with the on-device model on PDFs |
| **Share a little** (two A/B tests through the real Gemini review) | Free screenings in the letter: **1 → 12 of 12** and **4 → 12 of 12**. Codes that don't match the patient's sex: **0 → 4 of 4** in both. Duplicate and clean-bill controls unchanged |
| **Device checks** (held-out set 1) | 4 of 4 duplicates, 3 of 3 wrong totals, 0 false alarms |

Rules alone now cover 110 of 120 details on held-out set 1, so a browser without an on-device model still protects most details.

## Architecture

<img src="docs/images/diagram-architecture.png" alt="Architecture: on your device, then Firebase AI Logic with App Check and Remote Config, then Gemini in the cloud, with the device filling in real details on the way back" width="100%">

<img src="docs/images/diagram-one-check.png" alt="One check, step by step, from bill photo to finished letter" width="100%">

```mermaid
flowchart LR
  subgraph Device["On your device (Chrome or iPhone)"]
    READ["Read the photo<br/>Gemini Nano · Apple Vision"]
    COVER["Cover personal details<br/>rules + on-device model"]
    CHECK["Device checks<br/>duplicates · totals · free screenings"]
    SEE["You see exactly what is sent"]
    GUARD["Leak guard"]
    FILL["Fill in your real details<br/>+ the device's own findings"]
    TR["Translate findings and letter copy<br/>on-device first"]
  end
  subgraph Firebase["Firebase AI Logic"]
    AC["App Check"]
    RC["Remote Config<br/>model · fallback · thinking"]
  end
  GEM["Gemini in the cloud<br/>reviews stand-in text, writes the letter"]
  READ --> COVER --> CHECK --> SEE --> GUARD
  GUARD -- "stand-ins only (+ age/state/sex if shared)" --> AC --> GEM
  RC --> GEM
  GEM -- "letter with stand-ins" --> FILL
  FILL --> TR
```

| Part | Web | iPhone |
|---|---|---|
| Privacy engine (rules, merge, tokens, leak guard, checks, context, profile, share, history, translate) | `src/engine/` | `ios/PenNameEngine/` (same engine in Swift, same tests) |
| Firebase AI Logic calls | `src/engine/firebase.ts` | `ios/PenName/Engine/AppleDeps.swift` |
| Screens | `src/screens/`, `src/ui/` | `ios/PenName/UI/` |
| Evals | `eval/`, `src/eval/` | `-eval` and `-photoeval` launch modes |

Tests: 234 web (Vitest) and 94 Swift, with mutation checks on the privacy rules.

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

## Limits and honest notes

- **Not legal or medical advice.** Pen Name never judges whether care was medically necessary.
- **What we claim:** "personal details covered on your device". We don't claim HIPAA compliance or formal de-identification.
- **All test bills and photos are synthetic.** The numbers show what the engine does on our test sets, not a rate for real bills. Real bills, real camera photos and Android are next.
- **The sharing cost:** with age shared, Gemini twice called a screening outside its age range possibly free (first A/B test). The device's own age check made no such claim.
- **PDFs:** up to 5 pages of text are read; for a scanned PDF, only the first page.
- **Translations** are for reading. Apple's model occasionally leaves a phrase in English.
- **Storage:** on the web, the privacy profile sits in the browser's local storage, which isn't encrypted. Past checks can be passcode-locked.

## Licence

Apache License 2.0, see [`LICENSE`](LICENSE). Copyright 2026 Prateek Srivastava.
