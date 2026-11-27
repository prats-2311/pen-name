# VaultScan eval

What it measures: how many personal details the **on-device** step covers before anything is sent to the cloud, and whether the on-device bill checks find planted errors. No cloud calls are made by the eval.

All bills are synthetic and fictional (SSNs start with 9, 555 phone numbers, example.com emails).

| Set | Bills | Personal details | Rules only | Rules + Gemini Nano |
|---|---|---|---|---|
| Development (`src/eval/bills.ts`, layouts A–E) | 25 | 170 | 91.2% → 97.1% after the address rule | 95.3% (run before the address rule) |
| **Held-out** (`src/eval/heldout.ts`, layouts F–H) | 15 | 120 | **50.0%** | **100%** (15/15 bills fully protected) |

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
```
