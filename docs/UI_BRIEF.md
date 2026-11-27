# VaultScan UI brief for Antigravity

You are building the user interface of VaultScan for the #BuildHybridAI 2026 hackathon (Google Firebase AI Logic). The engine underneath is finished, real and tested. Your job is the product people see: a calm, beautiful, trustworthy five-screen flow. The bar is **really good UI/UX**, the kind that makes a judge forget they are looking at a hackathon entry.

Deadline pressure is real (Devpost closes 2026-11-30 22:00 UTC), so work in the order below and stop at each checkpoint for review.

---

## 1. Who this is for

**Maria, 44**, just got a $4,812 emergency room bill. She is worried, a little ashamed, and not technical. She has heard bills often contain errors, and she would ask an AI to check, but the bill has her SSN, date of birth, address and insurance ID on it.

VaultScan's promise, in her words: **"It checked my bill without Google ever learning who I am."**

How it works (this is the story every screen tells):
1. Gemini Nano, **on her own device**, reads the bill photo and covers every personal detail.
2. She sees **exactly** what will be sent, and can cover anything else with a tap.
3. Gemini in the cloud reviews the charges, seeing only tokens like `[PERSON_NAME_1]`.
4. Her device checks the arithmetic and duplicate codes itself.
5. The cloud writes a dispute letter with the tokens; **her device fills her real details back in**.

The judges (Firebase team) score four equal criteria: technical implementation, design, potential impact, quality of the idea. They have about 3 minutes and will open the live link in normal Chrome.

## 2. Study Trust Circle first (read-only)

Trust Circle (`~/Documents/paypal`, read-only, do not edit anything there) is our previous entry and the quality reference for this one. Before designing anything, read:

- `~/Documents/paypal/DESIGN.md`: the design system (type, colour tokens, shape, motion, icons, voice). Follow its principles.
- `~/Documents/paypal/docs/design/concepts/*.dc.html`: the approved concept screens. Note how each screen makes **one decision**, how status is always **a word plus an icon**, how calm the spacing is.
- `~/Documents/paypal/src/ui/` (Button, Card, Chip, Notice, Field, Screen, HoldRing) and `~/Documents/paypal/src/app/globals.css`: how the system was implemented as small components and CSS tokens.

Carry over: Atkinson Hyperlegible Next, the light calm ground, 16px minimum text, 58px buttons, 14px/20px radii, Phosphor icons, minimal purposeful motion, plain voice, "one decision per screen".

Make it **VaultScan's own**, not a Trust Circle reskin: choose a VaultScan accent colour and one signature visual (see section 5) and write them into a new `DESIGN.md` at the repo root, in the same format as Trust Circle's.

## 3. Hard rules

1. **Do not edit `src/engine/`.** It is finished and covered by 24 tests. If you need a change, write it in your report and stop; Claude Code will make it.
2. **No simulated anything.** Every number, time, count, model name and "on-device / in-cloud" label on screen comes from the engine's real return values. No hard-coded stats, no fake latencies, no "0 bytes leaked" banners, no invented test results. This is a disqualification risk, not a style point.
3. Do not add AI SDKs. Firebase AI Logic (`firebase/ai`) is already wired in `src/engine/firebase.ts`.
4. Never commit `.env.local` or print its values. Never commit App Check debug tokens.
5. **Test first.** For each screen and state, write a failing test (Vitest + @testing-library/react, jsdom) before the code. Use fake `ScanDeps` (see `src/engine/engine.test.ts` for the pattern) so tests never call real models. Run `npm test` and `npx tsc --noEmit -p .` before every commit.
6. Small commits with clear messages. Never force-push or rewrite history.
7. Medical bills only. Remove leases and NDAs everywhere.

## 4. The engine API you build on

Everything is in `src/engine/`. Read `pipeline.ts`, `types.ts`, `firebase.ts` first.

```ts
import { firebaseDeps, nanoAvailable, nanoReadImage } from './engine/firebase';
import { runScan, addCover } from './engine/pipeline';

await nanoAvailable();                          // boolean: can Gemini Nano run in this browser?
await nanoReadImage(base64, 'image/jpeg');      // string: bill text, read ON DEVICE (ONLY_ON_DEVICE)
const prepared = await runScan.prepare(text, firebaseDeps);
//   prepared.safeText       exactly what the cloud will receive (show this verbatim on screen 3)
//   prepared.detections     [{type, value, source: 'rules'|'nano'|'both'|'person'}]  (values are private: show on device only)
//   prepared.localEngine    'rules+nano' | 'rules'
//   prepared.localError     set if Nano failed and rules carried on
//   prepared.deviceFindings duplicate codes / total mismatch, found on device
//   prepared.localMs
const updated = addCover(prepared, 'Dr. Patel');   // tap-to-cover: returns a new Prepared (same object if nothing changed)
const result = await runScan.send(prepared, firebaseDeps);
//   result.findings   [{line, issue, reason, amount, confidence, source: 'device'|'cloud'}]
//   result.letter     letter with real details filled back in ON DEVICE
//   result.safeLetter the letter exactly as the cloud wrote it (tokens)
//   result.model, result.attempts, result.inferenceSource ('in_cloud'), result.sentChars, result.cloudMs
// send() throws "Blocked: ... would leak" if the leak guard trips. Show that as a calm, clear stop.
```

Timing to design for (measured on a Mac): photo read 8 to 15 s (first run slower, the model is loading), covering about 3 s, cloud review about 15 to 20 s (can retry or fall back to a second model; `result.model` says which answered). **These waits are the main UX risk.** Show real progress by step, never a fake percentage.

`src/spike/spike.ts` shows the whole flow working end to end; use it as the reference for call order.

## 5. The flow

A landing section, then five screens, then a receipt. One primary action per screen. Back is always possible until Send.

### Landing (first view)
- One sentence promise, e.g. "Check your medical bill for errors, without giving away who you are."
- A one-line "how": "Your device covers your personal details. Google only sees the charges."
- Primary: **Check a bill**. Secondary: **Try a sample bill**.
- A small, honest proof strip with the measured eval (from `eval/README.md`): "On 15 bill layouts it had never seen, on-device Gemini Nano covered 120 of 120 personal details." Link to the eval. No other numbers.
- **Signature visual (your design call, make it memorable):** the bill on the left, the same bill as the cloud sees it on the right, details replaced by soft token chips. This is the image judges should remember.

### Screen 1: Add your bill
- Take a photo / choose a photo (JPEG or PNG; `<input type="file" accept="image/*" capture="environment">` on phones), paste the text, or pick one of three sample bills.
- PDFs are not supported by on-device AI yet: say so plainly and suggest a screenshot or photo.
- Samples: build three realistic sample bills as images rendered from text (as `drawBill()` does in `src/spike/spike.ts`), with fictional people (SSNs starting with 9, 555 phone numbers, example.com emails). One must contain a duplicate code and one a total that does not add up.

### Screen 2: On your device
- Title like "Covering your personal details on this device".
- Live steps with real state: "Reading your bill" → "Finding personal details" → "Checking the arithmetic". Each step shows done / in progress, with real elapsed time when done.
- Then the result: the bill text with each personal detail visibly covered, and a plain list: "Name, date of birth, SSN, insurance ID, address, account number: stays on this device." Show which detector found each (Rules, Gemini Nano, or both) in a quiet way; it is evidence, not decoration.
- **If Nano is unavailable** (`nanoAvailable()` false): do not hide it. "This browser can't run Gemini Nano, so VaultScan used its built-in rules only. Nothing has been sent." Photo reading needs Nano, so offer paste or a sample instead. Add a short, collapsible "Turn on Gemini Nano in Chrome" guide (chrome://flags `#optimization-guide-on-device-model` = Enabled BypassPerfRequirement, `#prompt-api-for-gemini-nano` and `#prompt-api-for-gemini-nano-multimodal-input` = Enabled, relaunch). A judge in normal Chrome must still be able to finish the flow on a sample bill.

### Screen 3: What we'll send (the consent screen; most important)
- Show `prepared.safeText` **verbatim**, in a readable bill-like layout, tokens as soft chips (e.g. "Name 1").
- "Is anything else private?" The person can select or tap any word or phrase and choose **Cover this**; call `addCover` and update in place. Covered-by-person items look slightly different and can be undone (re-run from the previous `Prepared`).
- Plain summary: "We will send 462 characters to Google Gemini. Your name, SSN, address and IDs are not in it." (numbers from the engine).
- Primary: **Send for review**. Secondary: **Back**. Nothing leaves before this tap.

### Screen 4: What we found
- Headline in plain words: "We found 4 charges worth asking about", and a total of distinct flagged lines labelled "charges worth asking about". **Never** "you will save" or "you were overcharged"; these are possible issues.
- One card per finding: the line, the issue in plain words, the reason, the amount, confidence as a word, and where it was found ("Checked on your device" for `source: 'device'`, "Reviewed by Gemini" for cloud). Device findings first.
- Waiting state for the cloud review: honest progress ("Gemini is reviewing the charges, usually 15 to 20 seconds"). If the result came from the fallback model or a retry, say so in the receipt, not as an error.
- Errors: calm, specific, with a retry. If the leak guard blocks, explain that VaultScan stopped itself because something private was still in the text, and send them back to screen 3.
- Zero findings is a valid, good outcome: "We didn't find anything to question. It's still fine to ask for an itemized bill."

### Screen 5: Your letter
- The headline moment. Show the letter as the cloud wrote it (with tokens), then let the person **watch their details fill in on the device**: tokens turn into their real name, account and insurance ID with a short, calm transition (respect `prefers-reduced-motion`). Caption: "Google wrote this without knowing your name. Your device filled it in."
- Actions: Copy, Download (.txt), Print. Plus a short "What to do next" list: ask for an itemized bill with codes, ask your insurer for the Explanation of Benefits, call the billing office and reference the flagged lines.

### "How this ran" receipt (reachable from screens 4 and 5)
A small, precise panel, the technical-proof judges look for:
- Reading the photo: Gemini Nano, on this device, N s
- Covering details: Rules + Gemini Nano (or Rules only), on this device, N s, N details covered (by rules / Nano / both / you)
- Bill checks: on this device, N findings
- Review: `result.model`, in the cloud (`result.inferenceSource`), N s, N characters sent, attempt N
- Letter filled in: on this device
- App Check: protected
All values real. Short labels, tabular numerals.

## 6. Quality bar

- Looks finished at 1280px and at 375px (phone). No horizontal scroll.
- WCAG AA contrast, full keyboard use, visible focus, labels on every control, `aria-live` for progress, reduced motion respected, text never below 16px.
- Every waiting state, empty state and error state designed, not left default.
- Copy: plain, warm, short. No jargon on the main path ("PII", "tokenize", "inference", "egress" belong only in the receipt, if anywhere). No blame, no hype.
- Fast first paint; don't block the landing on Firebase init.

## 7. Clean-up (part of the job)

Delete the old simulated app and everything only it uses: `src/App.tsx` contents, `src/components/*` (LandingPage, StudioView, DisputePacketModal, DisputeModal, McpConsoleDrawer, LogViewer, K8sDiffViewer, PostmortemModal, RemediationBar, DiagnosisPanel, TelemetryBanner, AudioBriefing, AudioPlayer, NotebookAudioPlayer, DocumentPaperCanvas, PrivacyShieldToggle, DocumentViewer, DocumentPicker, Header, AuditFindings), `src/services/*` (vaultEngine, hybridEngine, piiRedactor, webMcpService, ttsService, firebase), `src/data/*`, `src/types/incident.ts`, `src/types/document.ts`. Keep `src/engine/`, `src/eval/`, `src/spike/`, `eval/`, `spike.html`, `eval.html`. Update `package.json` description and `index.html` title. Remove lucide-react if unused.

## 8. Order of work and checkpoints

1. **Checkpoint A (stop for review):** `DESIGN.md` (VaultScan tokens, accent, signature visual, voice) and static HTML concepts in `docs/design/concepts/` for Landing, screens 1 to 5 and the receipt, each at desktop and phone width. No app code yet.
2. **Checkpoint B (stop for review):** the clean-up plus the full flow working on a sample bill with real calls, tests passing.
3. **Checkpoint C:** polish: every state, accessibility pass, motion, phone layout.

At each checkpoint, report: what you built, files changed, `npm test` and `tsc` output pasted, screenshots (desktop and phone) of every screen and state, and every place you deviated from this brief with the reason. Do not claim anything works unless you ran it.
