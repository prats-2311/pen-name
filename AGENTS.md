# Pen Name: guide for AI agents and reviewers

Pen Name covers a person's details **on the device** (Gemini Nano in Chrome, Apple's on-device model on iPhone), sends only the covered text to Gemini in the cloud through **Firebase AI Logic**, and fills the real details back into Gemini's answer on the device. Start with `README.md`; this file maps each claim to the code, tests and results that back it.

## Layout
| Path | What it is |
|---|---|
| `src/engine/` | The privacy engine (TypeScript): rules, merge, tokens, leak guard, bill checks, PDF reading, translation. No UI. |
| `src/engine/firebase.ts` | Every Firebase AI Logic call: `ONLY_ON_DEVICE` (photo read, detail finding), `ONLY_IN_CLOUD` (the review, `generateContentStream`), `PREFER_ON_DEVICE` (explain a charge, translate), App Check, Remote Config. |
| `src/screens/`, `src/ui/` | The web app (React). |
| `ios/PenNameEngine/` | The same engine in Swift, line for line, with its own tests (`swift test`). |
| `ios/PenName/` | The iPhone app (SwiftUI). `Engine/AppleDeps.swift` holds the Firebase AI Logic and Apple Foundation Models calls and Apple Vision OCR. |
| `eval/` | Results (`*.json`), method (`eval/README.md`) and scripts. First runs keep plain names; `*.after-fixes.json` and `*.final.json` are later runs. |
| `src/eval/` | Synthetic test bills with every personal detail known, and the scorers. |
| `docs/images/`, `docs/video-script.md` | README and Devpost images, the demo video script. |
| `docs/briefs/` | Historical build briefs. Not current claims. |
| `spike.html` | The first Gemini Nano spike page. Not part of the app. |

## Claims and where to check them
| Claim | Code | Tests | Results |
|---|---|---|---|
| Personal details are covered on the device before anything is sent | `src/engine/pipeline.ts`, `rules.ts`, `merge.ts` | `src/engine/*.test.ts`, `ios/PenNameEngine/Tests/` | `eval/heldout-*.json`, `eval/heldout2-*.json` |
| A leak guard re-checks the outgoing text | `src/engine/pipeline.ts`, `share.ts` | `src/engine/engine.test.ts` | |
| Only the covered text goes to Gemini | `src/engine/firebase.ts` (`cloudAudit`) | `src/App.test.tsx` | Network tab: one `streamGenerateContent` request, stand-ins only |
| The device checks the bill (duplicates, totals, free screenings) | `src/engine/billChecks.ts`, `preventive.ts` | `billChecks.test.ts`, `chargeColon.test.ts` | `eval/results-*.json` |
| Sharing age, not birth date, improves the review | `src/engine/context.ts`, `pipeline.ts` | `ageSource.test.ts` | `eval/context-ab.json`, `eval/context-ab2.json` |
| Photos work | `nanoReadImage` in `firebase.ts`; `readBill` in `AppleDeps.swift`; `OCRRows.swift` | | `eval/photo-*.json` |
| PDFs work | `src/engine/pdf.ts`, `pdfText.ts`; `PdfText.swift` | `pdfText.test.ts`, `src/pdf.test.tsx`, `PdfTests.swift` | `eval/pdf-rules.json` |
| The safe copy works on any document | `src/engine/share.ts` | `anyDocument.test.ts`, `AnyDocumentTests.swift` | |
| Past checks can be locked with a passcode | `src/engine/historyLock.ts` (PBKDF2 600k + AES-256-GCM) | `historyLock.test.ts` | |

## Run it
```
npm install && npx vitest run        # web tests
cd ios/PenNameEngine && swift test   # Swift engine tests
npx tsx eval/pdf/run.ts              # PDF eval (needs Google Chrome)
```
The live app is https://penname-app.web.app, and every eval run, including the misses, is at https://penname-app.web.app/eval.html.

## Honest limits
All test bills are synthetic. Not legal or medical advice; no HIPAA claim. The review runs in the cloud by design: the app is hybrid, not fully local. See "Limits and honest notes" in `README.md`.
