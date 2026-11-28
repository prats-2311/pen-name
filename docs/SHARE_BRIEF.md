# VaultScan brief for Antigravity: "Take it to any AI" (Checkpoint D)

Finish and report Checkpoint C first, then start this one. Everything in `docs/UI_BRIEF.md` still applies: the design system in `DESIGN.md`, the hard rules, the quality bar.

## 1. The idea in one paragraph

Many people already ask ChatGPT or the Gemini app about their medical paperwork. They paste in a bill or an insurance letter, and with it their name, date of birth, member ID and address. VaultScan's second path fixes that. The person adds one or more documents. VaultScan covers the personal details **on their device** and gives them a safe copy to paste into any AI chat they like. When the AI answers, they paste the reply back into VaultScan, and their real details are filled back in **on the device**.

The pitch line for the landing page: **"Audit it here, or take the safe copy to any AI you already use."**

The built-in audit (screens 1 to 5) stays the main path. Judges score Firebase AI Logic, and that path is where it runs. This is a second door, not a replacement.

## 2. The engine API (finished; do not edit `src/engine/`)

All of it is in `src/engine/share.ts`, with tests in `share.test.ts`.

```ts
import { prepareShare, shareText, coverInShare, setShareContext, restoreReply, SHARE_NOTE,
         type ShareBundle, type SourceDoc } from './engine/share';

// 1. Cover the details in one or more documents (rules always, Gemini Nano when available).
const bundle = await prepareShare(
  [{ id: 'a', name: 'er-bill.png', text }, { id: 'b', name: 'eob.txt', text: text2 }],
  { nanoAvailable, nanoFindPii },        // from engine/firebase.ts, the same as the audit uses
);
// bundle.docs[i].safeText   covered text for each document
// bundle.docs[i].detections what was found in it (type, value, source) for the on-device list
// bundle.tokenMap           { '[PERSON_NAME_1]': 'Sarah Jenkins', ... }  device only, never shown in exports
// bundle.localEngine        'rules+nano' | 'rules';  bundle.localError if Nano failed
// bundle.context            { age?, state? }, worked out from whichever document has them
// bundle.localMs            real time taken

// 2. The person taps a phrase to cover it. It is covered in every document and existing token numbers stay the same.
const next = coverInShare(bundle, 'MEMORIAL REGIONAL HEALTH SYSTEM');

// 3. Optional context (same toggles as screen 3, all off by default).
const withCtx = setShareContext(next, { age: true, state: false }, undefined);

// 4. The exact text to copy or download. It THROWS ('Blocked: …') if any covered detail would leave.
const out = shareText(withCtx);

// 5. The AI replied; the person pastes the reply back.
const r = restoreReply(replyText, withCtx.tokenMap);
// r.text      the reply with real details filled in
// r.restored  how many tokens were filled in
// r.unknown   tokens the AI made up (e.g. '[PERSON_NAME_7]'), left as they are
```

How the engine behaves, so the UI tells the truth about it:
- **One token map across all documents.** A name found by its label on the bill is also covered where the insurance letter mentions it unlabelled. The same person is `[PERSON_NAME_1]` everywhere.
- **File names are never exported**, because they often contain the patient's name (`Sarah_Jenkins_bill.pdf`). Show them on the device only. In the export, documents are headed `=== Document 1 of 2 ===`.
- `shareText` starts with `SHARE_NOTE`, which asks the AI to keep the tokens as written. Show the full text, note included, in the preview: what you see is exactly what gets copied.
- `restoreReply` copes with the ways chat apps change tokens: lower case, spaces instead of underscores, Markdown escapes like `\[PERSON\_NAME\_1\]`, and `**PERSON_NAME_1**` without brackets.

## 3. The flow

Reuse the existing components (ScreenShell, Card, Chip, Notice, Button, TokenText, ReceiptPanel). One decision per screen.

**Entry.** Landing gets a second, quieter action under the main one: **"Get a safe copy for ChatGPT or Gemini"**. Screen 1 (add a bill) gets a small link to the same path.

**S1 · Add your documents.**
- Add several: photos (JPEG/PNG, read by Nano exactly as screen 1 does today), `.txt`, or pasted text. Each added document becomes a removable row showing its name and the first line of its text.
- The samples button adds the ER bill plus a matching insurance letter so the cross-document covering is visible. Add an `eob` sample to `src/samples/bills.ts` (an explanation of benefits for the same patient, with the name appearing unlabelled, like `EOB` in `share.test.ts`).
- Without Nano, photos can't be read in this browser. Say so plainly and offer paste or `.txt`. Never pretend.

**S2 · What we covered.**
- Show each document's `safeText` with TokenText and tap-to-cover (`coverInShare`). Tabs or stacked cards per document, whichever reads better on a phone.
- Show a list of covered details by type, with the count and which engine found them (`localEngine`), plus the real `localMs`.
- If a detail found in one document was also covered in another, say it in one quiet line: "Covered in every document, not just where it was first found." Only show this when it is actually true for this bundle: some token's value appears in a document whose own `detections` don't include it.
- Context toggles exactly as on screen 3, all off by default.

**S3 · Your safe copy.**
- A read-only preview of `shareText(bundle)` in a monospace-ish panel.
- Two buttons: **Copy** (clipboard) and **Download .txt** (file name `vaultscan-safe-copy.txt`, never a patient name).
- If `shareText` throws, show the Notice in its danger state with the message, and disable both buttons.
- One line of guidance: "Paste it into ChatGPT, Gemini or any AI chat. When it answers, bring the reply back here."
- Then **"I have the reply"**, which goes to S4.

**S4 · Fill your details back in.**
- A large paste box for the AI's reply, then **"Fill in my details"**.
- Show the result with the restored values highlighted, so the person can see where their details went back in. Add **Copy** and **Download .txt** (`vaultscan-reply.txt`).
- Show real counts: "Filled in 4 details on this device." If `r.unknown` isn't empty: "The AI used 1 token VaultScan didn't create: [PERSON_NAME_7]. We left it as it is."
- The person can paste another reply and keep going. The token map lives in memory for the session only. Say in one line that closing the tab forgets it.

**Receipt.** Reuse ReceiptPanel to state the privacy facts for this path: nothing was sent anywhere by VaultScan, the engine used, documents covered, details covered, characters in the safe copy. All from real values.

## 4. Copy rules for this path

- Say "personal details removed on your device". Never say "HIPAA compliant", "de-identified" or "anonymous". Those are legal standards we don't certify.
- Say plainly that the person chooses where the safe copy goes, and that VaultScan never sends it anywhere on this path.
- Don't name or show logos of ChatGPT, Gemini or any other product beyond plain-text mentions in guidance lines.

## 5. Tests (TDD: failing test first)

In `src/App.test.tsx` or a new `src/share.test.tsx`, using the rules-only fake deps as the existing UI tests do:
1. Adding the bill and EOB samples, then reaching S3: the preview contains `Document 1 of 2` and `[PERSON_NAME_1]`, and doesn't contain the patient's name or any file name.
2. Tap-to-cover on S2 changes the S3 preview.
3. A `shareText` failure shows the danger notice and disables Copy and Download (mock the module or feed a tampered bundle).
4. S4: pasting `Dear [person_name_1], re \[INSURANCE\_ID\_1\]` restores both, shows "Filled in 2 details", and an invented `[PERSON_NAME_9]` shows the unknown-token line.
5. The download file names are exactly `vaultscan-safe-copy.txt` and `vaultscan-reply.txt`.

## 6. Checkpoint D report

Stop and report:
- Files changed.
- Test count before and after, with the `npm test` output tail.
- `npm run build` result.
- Confirmation that `src/engine/` and `ios/` are untouched (`git diff --stat` on them).
- Screenshots at desktop and 390px for S1 to S4.
