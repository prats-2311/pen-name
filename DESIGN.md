# VaultScan design

## Direction

Calm, plain and trustworthy, for someone worried over a medical bill who wants privacy first. One decision per screen. Large type, high contrast, generous spacing. Nothing rushes the person, and nothing leaves their device until they see it and tap send.

Reading: a calm, privacy-first consumer health-billing tool. Light warm-paper ground, deep cobalt primary actions, sage-teal for on-device protection, warm amber for charges worth asking about.

## Type

Atkinson Hyperlegible Next (Braille Institute, designed for low-vision readers), weights 400, 500, 700, 800.

| Role | Size / line height | Weight |
|---|---|---|
| Display (landing) | clamp(36px, 4.8vw, 60px) / 1.06 | 800 |
| Screen title (h1) | 30 to 32px / 1.15 | 800 |
| Section (h2) | 19 to 20px / 1.3 | 700 |
| Body large | 18 to 19px / 1.45 | 400 |
| Body | 17px / 1.4 | 400 |
| Small (never below) | 16px / 1.4 | 400 |
| Amounts & counts | tabular numerals, 800 |

## Colour

| Token | Hex | Use |
|---|---|---|
| ground | #F7F6F2 | warm paper page background |
| surface | #FFFFFF | cards, bill sheets, inputs |
| ink | #161B22 | primary text, secondary button borders |
| ink-2 | #424A53 | supporting text |
| ink-3 | #57606A | captions, hints, detector labels |
| line / line-strong | #DDDAD0 / #767B82 | dividers / input borders (line-strong meets 3:1 non-text contrast on white) |
| vault (accent) | #1E40AF, dark #172554, tint #E8EEF9, ink #1E3A8A | primary actions, cloud review state |
| covered (local) | #156150, tint #E2F0EC, ink #0F493C | on-device protection, covered detail chips |
| person-cover | #3B4963, tint #ECEFF5 | details covered by the person on Screen 3 |
| caution | tint #FDF1DA, ink #6E4300 | charges worth asking about, pauses |
| blocked | #B42318, ink #8E1B12, tint #FBEAE8 | leak guard stops, errors |
| neutral tint | #ECEAE3 | unflagged lines, pending steps |

Status is always a word plus an icon. Colour is never the only signal.

## Signature visual

On the landing screen, the bill sits on the left and the exact same bill as Google sees it sits on the right: personal details (name, date of birth, SSN, insurance ID, address, account number) are replaced by soft `covered` token chips (`Name 1`, `SSN 1`, `Insurance ID 1`), while the charge lines stay clear. This single comparison explains the entire product in three seconds.

## Shape, spacing, elevation

- Radius: 14px for controls (buttons, inputs, notices); 20px for panels (cards, bill sheets); 999px for chips and token pills.
- Spacing: a 4px grid. Inner screens use a single narrow column (`max-width: 640px` where bill lines appear, `480px` for focused actions), 24px side padding, 16 to 28px between groups.
- Elevation: none on inner screens (cards sit flat on the warm ground with 1px `#DDDAD0` borders where needed). One soft shadow only on the landing comparison card (`0 30px 60px -30px rgba(22, 27, 34, 0.22)`).
- Buttons: primary 58px tall (`#1E40AF`), secondary 58px with a `2px solid #161B22` border, danger filled `#B42318`, quiet as an underlined text link at least 44px tall.

## Motion

- Screen 2 shows a calm scanning bar while on-device steps run.
- Screen 5 settles covered tokens into the person's real details (`0.7s` ease-out) once on load or toggle.
- Nothing loops except active waiting indicators, and nothing moves under `prefers-reduced-motion`.

## Icons

Phosphor, regular weight in content and bold in chips, 20 to 24px, always with `aria-hidden="true"` next to a visible label.

## Voice

Plain words, short sentences, no jargon, no blame. Never "PII", "tokenize", "inference", or "egress" on the main path (only in the "How this ran" receipt if needed). Never promise savings ("you will save" / "you were overcharged"); always say "charges worth asking about".

## Concepts

`docs/design/concepts/` holds the approved concept screens:
- `Landing.html`
- `Screen1-AddBill.html`
- `Screen2-OnDevice.html`
- `Screen3-WhatWellSend.html`
- `Screen4-WhatWeFound.html`
- `Screen5-YourLetter.html`
- `Receipt-HowThisRan.html`
