# Pen Name: demo video recording script (target 2:45, hard limit 3:00)

Every button label below is copied from the app's code (web `src/screens`, iOS `ios/PenName/UI`). Every number is from `eval/` and appears on https://penname-app.web.app/eval.html. Narration is about 330 words, about 1.9 words per second: calm, with pauses. Record each beat separately and cut long waits with a "⏩ a few seconds later" caption.

## Before recording (10 minutes)

**Chrome (web shots):**
1. Check `chrome://on-device-internals` › Broker State: `gemma4_component` is **Ready**, so the on-device model is Gemini Nano 4.
2. Use a clean window with no extensions visible. Hide the bookmarks bar (**Cmd + Shift + B**) and close other tabs. Keep DevTools closed except for the Network proof shot. Size the window at about 1440×900, zoom 110%.
3. Open https://penname-app.web.app and wait 10 seconds for the on-device model to warm up. Do a full practice run once (the first run after a restart is slower).
4. Never show: the console, the Firebase console, email, other tabs or the address-bar history. The one exception is the Network proof shot below.

**iPhone simulator:**
1. In Xcode, run the PenName scheme on the iPhone 18 Pro simulator (not a debug launch flag).
2. In Terminal: `xcrun simctl status_bar booted override --time 9:41 --batteryState charged --batteryLevel 100`.
3. Record with `xcrun simctl io booted recordVideo --codec h264 iphone.mp4`, or record the Simulator window with Cmd + Shift + 5.

**The bill PDF (web, 0:13):** `~/Downloads/memorial-regional-statement.pdf` is Maria's ER bill as a portal-style PDF with a text layer (a copy of `eval/pdf/er-bill.pdf`, made by `eval/pdf/render.ts`, the same text as the web sample). Practise once: step 2 should cover all 8 kinds of detail and show "Checking the charges: 1 finding". If the file picker misbehaves on camera, use **Try a sample bill** › **Emergency room visit** instead; the rest of the script is the same.

**The bill photo (iPhone, 1:45; like Trust Circle's screenshot):** `docs/video/er-bill-photo.jpg` is Maria's ER bill rendered as a phone photo of paper (`npx tsx docs/video/render-demo-photo.ts`), the same text as the web sample. Add it to the simulator once with `xcrun simctl addmedia booted docs/video/er-bill-photo.jpg`. Tested 2026-11-30 through the iPhone's photo path: all 10 personal details covered, every charge line kept, 3.0 s.

**The bill PDF on the iPhone (optional shot):** `memorial-regional-statement.pdf` is in the simulator's Files app under **On My iPhone** (copied there 2026-12-01). Pen Name reads its text with Apple's PDFKit; tested in the simulator with `-pdf`.

**App Check on the iPhone simulator:** if a review says "The review didn't finish", the app is using an unregistered App Check debug token (this happens after the app is reinstalled). Either launch it with the registered token (`SIMCTL_CHILD_FIRAAppCheckDebugToken=<registered token> xcrun simctl launch booted com.vaultscan.app`) and don't close it while recording, or add the new token from the Xcode console to Firebase › App Check › Apps › iOS › Manage debug tokens.

**Still images for the edit:**
- `docs/video/architecture.html` and `docs/video/end-card.html`, opened full screen in Chrome (1920×1080).
- `docs/images/story-share-a-little.png` and `docs/images/result-numbers.png` (1800×1200), shown full frame for 3 seconds each.

**Recording:** macOS Cmd + Shift + 5, "Record selected window". Upload to YouTube as **Public** (the rules say publicly visible), in English, under 3:00.

## The script (every key feature, 2:45)

| Time | On screen and what you do | Caption (on-screen text) | Narration |
|---|---|---|---|
| **0:00–0:13** | **Web landing** (https://penname-app.web.app). Slowly zoom into the **"Your bill (stays here)"** card: Maria Alvarez, DOB, SSN 914-00-2817, insurance, the two CPT 99285 lines and **Total $4,812.00**. | "Maria's ER bill: $4,812. Her SSN, birth date and insurance ID are on it." | "This is Maria's emergency room bill: four thousand eight hundred dollars, and something looks wrong. AI could help, but she'd have to hand over her name, birth date and Social Security number." |
| **0:13–0:30** | Click **Check a bill** › **Take or choose a photo or PDF** › pick `memorial-regional-statement.pdf` from **Downloads** (Maria's bill as a portal PDF, the same text as the sample). Step 2 plays ("Reading your bill", "Finding personal details", "Checking the charges"); scroll the "Stays on this device" list. | "Her hospital's PDF, read on the laptop" → "Covered on this device · Gemini Nano 4 · Firebase AI Logic ONLY_ON_DEVICE" | "She opens the PDF from her hospital's portal. Pen Name reads it on her laptop. Gemini Nano 4, Chrome's built-in model, working through Firebase AI Logic, swaps every personal detail for a stand-in. Nothing has left the device." |
| **0:30–0:43** | Click **Review what will be sent**. Tap the word **Patel** (in "Attending: Dr. Patel") to cover it too. | "This is everything Google will see." | "Before anything is sent, she sees exactly what Google will get: stand-ins, never her name. She can tap any word to cover it too." |
| **0:43–1:02** | Click **Send for review**. **Proof shot (4 s, DevTools docked right, see "The network proof shot"):** the one `streamGenerateContent` request, Payload open, the text showing `[PERSON_NAME_1]` and `[SSN_1]`. ⏩ cut. Step 4: **$1,850.00 "Same code billed twice"** ("Checked on your device") and any cards Gemini added (often the $92 acetaminophen). Under **Explain these in**, choose **Español** ("Translated on this device"), then **Show English**. | "The only request with the bill: stand-ins, never her name" → "Gemini reviews the charges under a pen name · ONLY_IN_CLOUD" → "Translated on the device · PREFER_ON_DEVICE (cloud only as a fallback)" | "Gemini reviews the charges for a patient it only knows as Person Name One. Her laptop's own check found the visit billed twice. And she can read every finding in Spanish, translated on the device." |
| **1:02–1:15** | Click **See your letter**; let the stand-ins turn into Maria's details. Click **As Google wrote it**, then **Filled in on your device**. | "Google wrote it. Her laptop signed it." | "The letter comes back with stand-ins, and her laptop fills in her real name and account." |
| **1:15–1:45** | Click **Check another bill** (it opens step 1) › under "Or try a sample bill", **Screening mammogram** › **Review what will be sent**. In **Shared to improve the review**: tick **Age: 54**; point at "Worked out on your device from birth date 03/19/1972 and Service Date 11/02/2026. Only the age is sent."; show **State: NC** and **Sex (optional)** left off. Click **Remember these choices for next time** ("Saved to your privacy profile"). **Send for review**, ⏩, step 4: **"Possibly free preventive care"** ($250). Then 3 s full frame: `story-share-a-little.png`. | "Share your age, not your birth date" → "Your choice, remembered for next time" → "Free screenings caught: 1 → 12 of 12" | "But hiding everything can hide the error too. Grace's screening mammogram is usually free at her age. So she shares just her age, worked out on the device; the birth date never leaves. Pen Name can remember that choice. Now the check catches it. In our tests, sharing her age caught the free screening on twelve of twelve bills, instead of one." |
| **1:45–2:00** | **First 3–4 s side by side:** the Chrome window (left) and the Simulator window (right), both showing Maria's filled-in ER letter (record the iPhone flow below first, leave its letter on screen, then take this side-by-side shot and put it first in the edit); record the whole screen with Cmd + Shift + 5, or join two recordings in the editor. **Then the iPhone simulator full frame:** **Check a bill** › **Choose a photo of your bill** › pick the photo of Maria's bill (`docs/video/er-bill-photo.jpg`, already in the simulator's Photos); step 2 reads and covers it on the phone, ⏩ to the letter. If the photo picker misbehaves on camera, use "Or try a sample bill" › **Emergency room visit** instead. **Optional, 2–3 s:** back on step 1, **Choose a PDF of your bill** › **Browse** › **On My iPhone** › `memorial-regional-statement.pdf`, cut straight to the covered step 2. Then 3 s full frame: `result-numbers.png`. | "Same engine, Chrome and iPhone" → "A photo of the bill, read and covered on the phone" → (optional) "PDFs too, read on the phone" → "iPhone · Apple Vision + Apple's on-device model + Gemini through Firebase AI Logic" → "Every run, including misses: penname-app.web.app/eval.html" | "The same engine runs on iPhone. She just picks a photo of the bill: Apple Vision reads it and Apple's on-device model covers it. In our tests, it covers every personal detail on both platforms, even from photos." |
| **2:00–2:17** | **Everything else stays on the device, a 3-shot montage on the web:** (1) on step 5 of any check, **Keep it, locked with a passcode** › type a 6+ character passcode › "Saved and locked with your passcode" (4 s). (2) Landing › **Your privacy profile**: "Always cover", "Never cover", **Share instead, on future bills** (4 s). (3) Landing › **Get a safe copy for ChatGPT or Gemini** › **Add sample bill and insurance letter** › **Cover personal details** › **See your safe copy** › **I have the reply** › paste the reply below › **Fill in my details** (6 s). | "Past checks, locked with your passcode" → "A privacy profile that learns" → "A safe copy of any document: leases, bank letters, job offers" | "Everything else stays on her device: past checks locked with a passcode, a privacy profile that learns what she covers and shares, and a safe copy of any document, not only bills, for any other AI, filled back in when she pastes the reply." |
| **2:17–2:33** | 4 s full screen: `docs/video/architecture.html` (the three modes are labelled on it). Back to a web letter: point at the **How this ran** panel on the right (in a narrow window, click **How this ran**); hold on "App Check: verified" and "Cloud model · gemini-3.5-flash-lite (set by Remote Config)". | "Three hybrid modes: ONLY_ON_DEVICE · PREFER_ON_DEVICE · ONLY_IN_CLOUD" → "Every Gemini call through App Check · model set by Remote Config" | "Every Gemini call goes through App Check, and the model comes from Remote Config. When the flagship model was overloaded during our build, one change switched it." |
| **2:33–2:45** | Maria's filled-in letter for 2 s, then `docs/video/end-card.html`. | "Pen Name · Use AI on your private documents without it learning who you are. First up, medical bills. · penname-app.web.app · github.com/prats-2311/pen-name" | "Maria gets the help, and keeps her name. Pen Name: use AI on your private documents without it learning who you are." |

## Why the iPhone is recorded in the simulator
The rules want footage of the project working on each platform entered (we enter Web and iOS). The iPhone app runs in the iOS simulator on the Mac, with Apple Intelligence on: Apple's on-device model and Gemini through Firebase AI Logic, the real app. A real iPhone would need device signing with an Apple developer account. Keep the web story full screen so text stays readable on YouTube; use side by side only for the 3–4 s "same engine" moment.

## The network proof shot (0:43, about 4 s)
Pen Name is hybrid, not fully local: never say "nothing leaves the device". The claim the shot proves is "the only request that carries the bill contains stand-ins, never her details".

1. Before the take, open DevTools with **Cmd + Option + I**, dock it to the right, open the **Network** tab and tick **Preserve log**.
2. In the filter box type `GenerateContent`. Page loads, App Check and Remote Config requests carry no bill text; the filter hides them so the shot is clean.
3. On step 3, click the clear button (🚫) in the Network tab, then click **Send for review**.
4. One row appears: `…:streamGenerateContent`. Click it › **Payload**, expand `contents` › `parts` › `text`. Hold for 3 s on `Patient: [PERSON_NAME_1]` and `SSN: [SSN_1]`.
5. Zoom into the payload in the edit so the stand-ins are readable. Close DevTools before the next shot.

On camera, nothing else from DevTools: no console, no other requests, no cookies. Optional: when you pick **Español** on step 4 with DevTools still open, no new `GenerateContent` row appears, because the translation ran on the device.

## How to record the safe-copy shot (montage shot 3)

**What it shows:** "Get a safe copy for ChatGPT or Gemini" makes a covered copy of your documents (stand-ins instead of your details). You paste it into any AI chat, paste the AI's reply back, and your device fills your real details in. The AI never sees who you are.

**The reply is pasted, not spoken.** The narration stays as written.

| # | Click or type | What appears |
|---|---|---|
| 1 | Landing: **Get a safe copy for ChatGPT or Gemini** | "Add your documents" |
| 2 | **Add sample bill and insurance letter** | Two documents listed |
| 3 | **Cover personal details** | "What we covered": details as stand-ins |
| 4 | **See your safe copy** | The covered text and **Copy safe copy** |
| 5 | **I have the reply** | An empty box for the AI's reply |
| 6 | Paste the reply (below) | The reply with [PERSON_NAME_1] and the other stand-ins |
| 7 | **Fill in my details** | The reply with Maria's real name, account and member ID |

**Option A (quick): a ready-made reply.** Copy it to the clipboard before recording the shot:
> Hi [PERSON_NAME_1], the charge on account [ACCOUNT_NUMBER_1] looks like it was billed twice. Ask your insurer to check member [INSURANCE_ID_1] for this visit.

All three stand-ins exist in the safe copy of these two sample documents (checked 2026-11-30), so it fills in cleanly. Caption it "A safe copy for any AI, filled back in on the device", and **don't name an AI as the author** of this reply.

**Option B (more convincing, also safe): a real AI's reply.**
1. At step 4, click **Copy safe copy**.
2. Paste it into Gemini or ChatGPT in another tab, and ask "Is anything on these bills worth questioning?"
3. Copy the AI's reply back in at step 6.

It's safe because the safe copy has no personal details. It costs about 30 s of recording, which you cut in editing. You can name the AI here. If it uses a stand-in the copy didn't create, Pen Name says so and leaves it as is.

Speed this shot up in editing so it takes about 6 s of the final cut.

## Cuts and safety
- **The two cloud waits (steps 3→4) can take 2–10 s:** always cut them with "⏩ a few seconds later". Don't promise the thinking card in narration: it only shows when the model streams a thought summary.
- **If a review fails or shows "used its built-in rules only",** re-take; never keep a failure in the final cut. If Chrome falls back to rules only, the on-device model wasn't warm: reload, wait 10 s, retry.
- **Gemini's wording varies slightly from run to run** (for example $1,940 vs $1,942 flagged). Keep whatever the take shows; don't mention the total in narration.
- **Don't say "HIPAA",** don't promise savings, and don't call it legal advice.
- **The only numbers spoken:** "four thousand eight hundred dollars" (the bill is $4,812) and "twelve of twelve bills, instead of one". Other figures ($1,850, $250, age 54) appear on screen only.

## Optional if under time
- 3 s of the Spanish **Read it in** copy of the letter on step 5.
- 3 s of **What is this charge?** on a finding (explained on the device first).
