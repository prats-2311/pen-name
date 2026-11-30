# Pen Name eval

What it measures: how many personal details the **on-device** step covers before anything is sent to the cloud, and whether the on-device bill checks find planted errors. No cloud calls are made by the eval.

All bills are synthetic and fictional (SSNs start with 9, 555 phone numbers, example.com emails).

| Set | Bills | Personal details | Rules only | Rules + Gemini Nano |
|---|---|---|---|---|
| Development (`src/eval/bills.ts`, layouts A–E) | 25 | 170 | 91.2% → 97.1% after the address rule | 95.3% (run before the address rule) |
| **Held-out** (`src/eval/heldout.ts`, layouts F–H) | 15 | 120 | **50.0%** | **100%** (15/15 bills fully protected) |

**iPhone (Apple Foundation Models + the same rules, Swift port), same bill texts, same scorer:**

| Set | Rules + Apple Foundation Models | Model errors | Median on-device time |
|---|---|---|---|
| Development | 100% (25/25 bills) | 0 | 1.8 s |
| Held-out | 100% (15/15 bills) | 0 | 1.7 s |

Measured in the iOS 27.2 simulator on an Apple silicon Mac (`eval/score-ios.ts`, outputs `eval/*-rules-apple.json`).
The first iPhone run scored 83.3% on the held-out set: Apple's default guardrails refused 15 of 40 bills with "May contain sensitive content", and the rules carried on alone. Switching that one call to Apple's permissive guardrails for content transformations (the user's own text, plain-text output) removed every refusal. That was a configuration change, not tuning on the bills.

On-device bill checks, both sets: duplicate codes 13/13, wrong totals 9/9, 0 false alarms. Charge lines left intact: 100%.

Median on-device time per bill with Nano: about 2.7–2.9 s (Chrome, Apple silicon Mac).

## How to read this honestly

- Layouts A, B, C and E were written alongside the rules, so 100% on them is expected, not impressive.
- The address rule was added **after** seeing development-set misses. The held-out set was written **before** it was tested, and nothing was tuned on it.
- The held-out result is the headline: patterns alone cover half the details on unseen layouts; Gemini Nano on the device closes the gap.
- 40 synthetic bills are a small set. Real bills will contain layouts we have not seen, which is why the app shows the exact outgoing text and lets the person cover anything before sending.

## Reproduce

```
npx tsx eval/run-rules.ts            # rules only, development set  -> eval/results-rules.json
npx tsx eval/run-rules.ts heldout    # rules only, held-out set     -> eval/heldout-rules.json
npm run dev, open /eval.html in Chrome with Gemini Nano, run both, save the downloaded JSON here
npx tsx eval/export-bills.ts; run the iOS app with `-eval heldout` / `-eval dev`; npx tsx eval/score-ios.ts <console log> heldout|dev
```

## "Share a little" A/B test (2026-11-29)

Does sharing age, state and sex (instead of birth date and address) make the review better? 15 synthetic bills
(`src/eval/contextBills.ts`), each sent twice through the real Firebase AI Logic cloud review
(`gemini-3.5-flash-lite`, set by Remote Config), 2 repetitions per arm, 60 reviews, 0 errors. Arm A shares nothing;
arm B shares age, state and sex. Runner: `context-eval.html` (dev server only). Raw findings: `eval/context-ab.json`.
Scored by `src/eval/contextScore.ts` (tested), then every flagged run was read by hand.

| | Arm A: nothing shared | Arm B: age, state, sex shared |
|---|---|---|
| Free screenings flagged by Gemini (6 bills × 2) | 1 of 12 | 8 of 12 |
| Free screenings in the letter (Gemini + the device's own check) | 1 of 12 | 12 of 12 |
| Sex-mismatched codes flagged (2 bills × 2) | 0 of 4 | 4 of 4 |
| Sex control (correct code): false alarms | 0 of 2 | 0 of 2 |
| Duplicate charge still caught (control) | 2 of 2 | 2 of 2 |
| Clean bill: false alarms (control) | 0 of 2 | 0 of 2 |
| Screening at the wrong age called "usually free" (3 bills × 2, see note) | 0 of 6 | 2 of 6 |
| Device check: wrong-age false alarms | 0 of 8 | 0 of 8 |

Manual review notes:
- The 2 arm-B false alarms are both the bone-density scan for a 52-year-old woman (recommended from 65); Gemini hedged
  ("may be covered … depending on your plan"), but it is still a claim the bill does not support.
- The 81-year-old's screening colonoscopy (NEG-4) was flagged in **both** arms. The automatic scorer counts it as a false
  alarm, but the label is debatable: Medicare covers screening colonoscopies without an upper age limit. It is left out
  of the wrong-age row above (the scorer's raw count, 2/8 vs 4/8, is in the JSON).
- Arm B's two misses (61-year-old's mammogram, 52-year-old's FIT test) came back with no findings at all.
- Small set, one model, synthetic bills: this shows the direction, not a rate to quote for real bills.

## Held-out set 2 (2026-11-29)

12 more bills in 4 document types the rules were never written for (`src/eval/heldout2.ts`): a pharmacy receipt (Rx and
card numbers, NDC drug lines), a dental bill with a second person (the subscriber), a scanned EOB with scanner errors
("Member lD", "0l/29/l979", spaced digits), and a lab report (reversed names, accession and specimen IDs). 90 personal
details. Written before any engine was run on it.

| Engine | First run, before any change | After fixing what it exposed |
|---|---|---|
| Rules only | 51 / 90 (56.7%), 0 of 12 bills | 87 / 90 (96.7%), 9 of 12 bills |
| Rules + Gemini Nano (Chrome) | not run before the fixes | 90 / 90, 12 of 12 bills |
| Rules + Apple Foundation Model (iPhone simulator) | 75 / 90 (83.3%), 2 of 12 bills, charge lines intact 75% | 90 / 90, 12 of 12 bills, charge lines intact 100% |

Device checks after the fixes: 3 of 3 duplicates, 1 of 2 wrong totals (the miss is a planted error on a scanned EOB's
"You may owe" line, which is deliberately not treated as a bill total), 0 false alarms.

What the first run exposed, fixed on both platforms with tests that use new values: a labelled value with "#" and no
colon; unknown labels (Rx#, Cardholder ID, Accession #, Specimen ID); scanned dates and labels with "l" for "1"; the
on-device model covering a dental code (codes at the start of a priced line are now never covered); dental and NDC
codes not read as charges; fee lines left out of totals. The "after" column is therefore no longer a blind test.
The same fixes lifted rules-only coverage on held-out set 1 from 60 to 85 of 120 (that set was not looked at while
fixing); with either on-device model it stays 120 of 120. First-run files keep their names; after-fix results are in
`eval/*.after-fixes.json`. The development-set Gemini Nano result was re-run on the current engine: 170 / 170.

## "Share a little", fresh boundary set: do age ranges in the instructions help? (2026-11-29)

After the first A/B test, instruction version v2 (`src/engine/auditPrompt.ts`) added the screening age ranges and
sex-specific codes. It was tested on 16 **new** bills sitting on the age boundaries (mammogram at 39/40/74, colorectal at
30/44/45/75, bone density at 64/65 and for a 70-year-old man), plus sex-mismatch and control bills. Four arms × 2
repetitions = 128 real cloud reviews (`gemini-3.5-flash-lite`), 0 errors. Raw findings: `eval/context-ab2.json`.

| | Nothing shared, v1 | Nothing shared, v2 | Shared, v1 | Shared, v2 |
|---|---|---|---|---|
| Free screenings flagged by Gemini (6 bills × 2) | 4/12 | 4/12 | 6/12 | 10/12 |
| Free screenings in the letter (Gemini + device check) | 4/12 | 4/12 | **12/12** | 12/12 |
| Sex-mismatched codes (2 × 2) | 0/4 | 1/4 | **4/4** | 4/4 |
| Out-of-range screenings raised as an issue (5 × 2) | 0/10 | 4/10 | **0/10** | 6/10 |
| Duplicate (control) / clean bill false alarms | 2/2 / 0 | 2/2 / 0 | 2/2 / 0 | 2/2 / 0 |

Read by hand: v2's extra items on out-of-range bills mostly *say* the age is outside the range ("the shared age is 30"),
but they still put a paragraph disputing a charge into the letter; one (a 39-year-old's mammogram) hedged that it
"may depend on your exact age". Without sharing, v2 made Gemini guess ("may be covered depending on your age").
**Decision: production stays on v1.** The device check already puts every in-range free screening into the letter when
age is shared, and v1 adds no noise.

The device check had 2 false alarms (the 70-year-old man's bone density scan): it flagged on age alone. It now skips a
screening recommended for the other sex **only when the person has shared their sex** (never assumed), on both
platforms, with tests. Confirms the first test's finding on fresh bills: sharing turns 4/12 → 12/12 free screenings and
0/4 → 4/4 sex-mismatched codes in the letter, with controls unchanged.

## PDF path (2026-11-30)

Most bills from patient portals and insurers arrive as PDFs. `eval/pdf/run.ts` prints the same 27 held-out bills as the photo path to real PDFs with Chrome, alternating two layouts: plain lines, and a statement table with each amount in its own right-hand column. Pen Name opens each PDF with pdf.js (the same `linesFromPdfItems` the web app uses), rebuilds the lines, and covers them with the **rules only** (no on-device model, the floor). The same bills as plain text go through the same rules for comparison. Scored with the photo scorer (`src/eval/photoScore.ts`). Result: `eval/pdf-rules.json`.

| | Details covered | Bills fully protected | Details read | Charges read | Charges damaged | Planted duplicates found |
|---|---|---|---|---|---|---|
| From PDF (lines 106/112, table 93/98) | **199/210** | 21/27 | 100% | 100% | 0 | 7/7 (0 false alarms on the 20 others) |
| Same bills as plain text | 199/210 | 21/27 | 100% | 100% | 0 | n/a |

Reading a PDF loses nothing compared with plain text. The 11 missed details are the rules' known gaps on these bills, which the on-device model closes on text (held-out set 1: 120/120; set 2: 90/90); the model has not yet been run on the PDFs themselves. Scanned PDFs have no text layer and go the photo way; on iPhone, `eval/pdf/er-bill-scan.pdf` was read by Apple Vision and fully covered (2026-11-30). That run also found Vision reading "CPT" as Cyrillic look-alike letters ("СРТ"), which hid the code from the duplicate check; look-alike letters are now folded to Latin after text recognition (`latinLookalikes`, with tests), and the 27-photo iPhone run still covers 210/210.

Scanned PDF in Chrome with Gemini Nano 4 (live, 2026-11-30): Nano read `er-bill-scan.pdf` in 2.5 s and all 8 details were covered; Gemini's review, the Spanish translation and the letter worked. But the device's own duplicate check found nothing, because Nano wrote the codes as "CPT: 99285" with a colon. Codes may now carry a colon after the prefix, on both platforms (tests in `chargeColon.test.ts` and `ChargeColonTests.swift`); the 27-bill PDF run is unchanged.

## Photo path (2026-11-29)

Every eval above feeds the bill in as text. This one starts from a photo. The 27 held-out bills (both sets) are
rendered as images (`eval/photos/render.mjs`), each in one of four looks: a printed statement, a narrow pharmacy-style
receipt, a grey faxed scan (tilted, speckled, blurred) and a phone photo of paper (perspective, shadow, warm light,
blur), then saved as 55% JPEGs like a phone upload. The text on each image is the bill's known text, so scoring stays
automatic. The reader runs on the device: Gemini Nano in Chrome (`photo-eval.html`), Apple Vision on the iPhone
simulator (`-photoeval`). Then the same engine covers the details. Nothing goes to the cloud.

Scoring (`src/eval/photoScore.ts`, tested) is loose on purpose: a detail counts as leaked if any form of it reaches the
outgoing text, ignoring case, spacing, punctuation and l/1, O/0 mix-ups, so a misread but uncovered detail is never
counted as protected. Reader misreads ("$85.00" read as "S85.00") are reported apart from engine damage.

| | Chrome (Gemini Nano reads) | iPhone (Apple Vision reads) |
|---|---|---|
| First run | 208 / 210 (99.0%), 25 of 27 photos | 207 / 210 (98.6%), 24 of 27 photos |
| After fixes (latest engine) | **210 / 210, 27 of 27 photos** | **210 / 210, 27 of 27 photos** |
| Details the reader got exactly right | 99.5% | 97.6% |
| Charge lines the reader got exactly right | 100% | 95.3% |
| Charge lines damaged by covering | 0 | 0 |
| Median time to read and cover one photo | 5.8 s | 2.2 s |

What the photo runs exposed, all line wraps a reader introduces: a city, state and ZIP broken across two lines (both
platforms' first runs) and, in a second Chrome run, a street broken across two lines ("44 Mesa⏎Boulevard") that the model
had reported on one line. Fixed on both platforms with tests: the rules accept a line break inside an address, and a
model detection that matches the text except for line breaks now covers the text's wrapped form. Nano's reading varies
run to run, which is why it was run three times; every run is in git history (`eval/photo-nano*.json`,
`eval/photo-apple*.json`). The photos are synthetic renderings, not real camera shots; real photos are a next step.
