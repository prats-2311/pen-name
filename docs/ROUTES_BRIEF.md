# VaultScan brief for Antigravity: real navigation (Checkpoint F)

Do this before Checkpoint C polish. `docs/UI_BRIEF.md` and `DESIGN.md` still apply. Don't edit `src/engine/` or `ios/`. Pull first: Claude Code committed engine fixes (`15d5490`, `cfa17ed`).

## 1. The problem

Every screen lives at `/`. The browser Back button leaves VaultScan instead of going to the previous step. A refresh drops the person on the landing page. Nobody can link straight to the safe-copy path or the privacy profile, and the Devpost writeup needs those links.

## 2. Routes

| Path | Screen |
|---|---|
| `/` | Landing |
| `/check` | Audit step 1: add your bill |
| `/check/cover` | Step 2: covering on this device |
| `/check/review` | Step 3: what will be sent (consent) |
| `/check/findings` | Step 4: findings |
| `/check/letter` | Step 5: letter |
| `/share` | Safe copy S1: add your documents |
| `/share/covered` | S2: what we covered |
| `/share/copy` | S3: your safe copy |
| `/share/reply` | S4: fill your details back in |
| `/profile` | Your privacy profile |
| `/how-it-ran` | The receipt ("How this ran") on phone widths, if it is a separate screen today |

`/eval.html` is a separate built page and stays as it is. Firebase Hosting serves real files first, and `firebase.json` already rewrites every other path to `index.html`, so no hosting change is needed.

## 3. Behaviour

- **Each step change pushes a history entry** (`history.pushState`), so Back goes to the previous step and Forward returns. Listen to `popstate` and move to the screen for the new path.
- **Use a small hook in `src/`, not a router dependency**, unless it gets complicated. Either way, keep it tiny.
- **Privacy rule: the bill never survives a reload.** If someone lands on or reloads a mid-flow path (`/check/review`, `/share/copy`, and so on) and there's nothing in memory, replace the URL with the first step of that path (`/check` or `/share`). Show a calm Notice: "For your privacy, VaultScan doesn't keep your documents when the page reloads. Add them again to continue." Never store bills, tokens or token maps to make a reload "work".
- **Nothing personal ever goes in a URL**: no query strings, no fragments with values, no token maps. Paths only.
- **Browser Back from step 4 or 5 after sending** goes back to step 3 with the same prepared bill. It must not resend anything by itself. Sending only ever happens on the Send button.
- **Back to a step whose data is gone** (for example after "Start over") goes to the first step of that path.
- **Titles:** set `document.title` per screen, e.g. "Step 3 of 5 · What will be sent · VaultScan" and "Your privacy profile · VaultScan".
- **Focus:** after each route change, move focus to the screen's `h1` so screen-reader users hear the new screen. Keep the existing scroll-to-top.
- **Links that are navigation should be real links** (`<a href="/share">`) with click handlers that push state. Then right-click, "open in new tab" and copying the link work for entry points. Mid-flow steps stay buttons.
- The in-app back arrows keep working and do the same as browser Back.

## 4. Tests (TDD: failing test first)

1. Rendering at `/share` opens S1; rendering at `/profile` opens the profile screen.
2. Going through a sample to step 3 updates `location.pathname` at each step. `history.back()` (dispatch `popstate`) returns to step 2 with the same covered bill.
3. Rendering directly at `/check/review` with no bill in memory replaces the path with `/check` and shows the privacy Notice.
4. After reaching step 4, Back to step 3 and Forward to step 4 make no extra `cloudAudit` call (count calls on the fake deps).
5. No URL ever contains a patient's name, a token or `?`: assert on `location.href` after every step of the sample flow, both paths.
6. `document.title` changes per screen, and focus lands on the `h1`.

## 5. Checkpoint F report

- Files changed.
- Test count before and after, with the `npm test` tail.
- `npm run build` result.
- `git diff --stat src/engine ios` (must be empty).
- A short screen recording or screenshots showing Back and Forward through the audit flow, and a reload on `/check/review` landing on `/check` with the Notice.
