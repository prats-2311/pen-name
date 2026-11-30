import type { ScanResult } from '../engine/pipeline';
import { ButtonLink } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { PrivacyStatusPill } from '../ui/ScreenShell';
import { isModifiedClick } from '../ui/routes';
import { FileTextIcon, LockKeyIcon, ShieldCheckIcon } from '../ui/icons';

export function Landing({
  result,
  historyCount = 0,
  historyLocked = false,
  onCheckBill,
  onTrySample,
  onTakeToAnyAi,
  onOpenProfile,
  onOpenHistory,
}: {
  result?: ScanResult | null;
  historyCount?: number;
  historyLocked?: boolean;
  onCheckBill: () => void;
  onTrySample: () => void;
  onTakeToAnyAi?: () => void;
  onOpenProfile?: () => void;
  onOpenHistory?: () => void;
}) {
  return (
    <div className="min-h-screen bg-ground text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-vault focus:px-4 focus:py-2 focus:text-[16px] focus:font-bold focus:text-white"
      >
        Skip to main content
      </a>
      <header className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 pt-6">
        <div className="flex items-center gap-2.5 text-[20px] font-extrabold text-vault">
          <ShieldCheckIcon aria-hidden="true" size={26} weight="bold" />
          <span>Pen Name</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {onOpenProfile ? (
            <a
              href="/profile"
              onClick={(e) => {
                if (!isModifiedClick(e)) {
                  e.preventDefault();
                  onOpenProfile();
                }
              }}
              title="Open Your privacy profile"
              className="inline-flex min-h-[44px] items-center rounded-full no-underline hover:opacity-90"
            >
              <PrivacyStatusPill result={result} />
            </a>
          ) : (
            <PrivacyStatusPill result={result} />
          )}
          <span className="text-[16px] text-ink-2">Built with Google Firebase AI Logic</span>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="focus:outline-none">
        <section className="mx-auto grid w-full max-w-[1200px] grid-cols-1 items-center gap-10 px-6 pb-16 pt-10 lg:grid-cols-[1.05fr_1.15fr] lg:gap-12 lg:py-16">
          <div className="flex min-w-0 flex-col gap-5">
            <h1 className="m-0 text-[clamp(34px,4.6vw,56px)] font-extrabold leading-[1.06] tracking-[-0.025em] text-ink">
              Check your medical bill for errors, without giving away who you are.
            </h1>
            <p className="m-0 max-w-[34rem] text-[20px] leading-[1.48] text-ink-2">
              Your device covers your personal details. Google only sees the charges.
            </p>
            <p className="m-0 -mt-2 max-w-[34rem] text-[17px] font-medium leading-[1.45] text-ink-3">
              On Chrome with Gemini Nano, and on iPhone with Apple&apos;s on-device model. Audit it here, or take the safe copy to any AI you already use.
            </p>
            <div className="mt-1 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/check" variant="primary" onNavigate={onCheckBill} className="sm:flex-1">
                Check a bill
              </ButtonLink>
              <ButtonLink href="/check" variant="secondary" onNavigate={onTrySample} className="sm:flex-1">
                Try a sample bill
              </ButtonLink>
            </div>
            {(onTakeToAnyAi || onOpenProfile) && (
              <div className="-mt-1 flex flex-wrap items-center gap-x-5 gap-y-1">
                {onTakeToAnyAi && (
                  <ButtonLink
                    href="/share"
                    variant="quiet"
                    onNavigate={onTakeToAnyAi}
                    className="w-auto justify-start px-0 text-left underline"
                  >
                    Get a safe copy for ChatGPT or Gemini
                  </ButtonLink>
                )}
                {onTakeToAnyAi && (
                  <p className="m-0 -mt-1 text-[15px] leading-relaxed text-ink-2">
                    Works on any document, not only medical bills: a lease, a bank letter, a job offer, an insurance policy.
                  </p>
                )}
                {onOpenProfile && (
                  <ButtonLink
                    href="/profile"
                    variant="quiet"
                    onNavigate={onOpenProfile}
                    className="w-auto justify-start px-0 text-left underline"
                  >
                    Your privacy profile
                  </ButtonLink>
                )}
                {(historyLocked || historyCount > 0) && onOpenHistory && (
                  <ButtonLink
                    href="/history"
                    variant="quiet"
                    onNavigate={onOpenHistory}
                    className="w-auto justify-start px-0 text-left underline"
                  >
                    {historyLocked ? 'Your past checks (locked)' : `Your past checks (${historyCount})`}
                  </ButtonLink>
                )}
              </div>
            )}
            <p className="m-0 text-[16px] text-ink-3">
              It learns what you keep private, and that learning never leaves this device.
            </p>
            <Notice tone="safe" className="mt-1">
              <span>
                On 15 bill layouts it had never seen, the on-device step covered 120 of 120 personal details, on both Chrome (Gemini Nano) and iPhone (Apple Foundation Models).{' '}
                <a href="/eval.html" className="font-bold text-covered-ink underline underline-offset-4">
                  Open the eval
                </a>
              </span>
            </Notice>
          </div>

          {/* Signature visual: Your bill vs What Google sees */}
          <div
            className="grid min-w-0 grid-cols-1 gap-4 rounded-[24px] border border-line bg-surface p-5 shadow-landing sm:grid-cols-2"
            aria-label="Comparison showing your bill on the left and what Google sees on the right with personal details covered"
          >
            <div className="min-w-0 rounded-[16px] border border-line bg-[#FAF9F6] p-4 text-[16px] leading-[1.5]">
              <div className="mb-3 flex items-center gap-2 border-b border-line pb-2.5 text-[16px] font-extrabold text-ink">
                <FileTextIcon aria-hidden="true" size={20} weight="bold" />
                <span>Your bill (stays here)</span>
              </div>
              <div className="flex flex-col gap-1.5">
                <div>
                  Patient:{' '}
                  <span className="rounded-md bg-caution-tint px-1.5 py-0.5 font-bold text-caution-ink">
                    Maria Alvarez
                  </span>
                </div>
                <div>
                  DOB:{' '}
                  <span className="rounded-md bg-caution-tint px-1.5 py-0.5 font-bold text-caution-ink">
                    06/14/1982
                  </span>
                </div>
                <div>
                  SSN:{' '}
                  <span className="rounded-md bg-caution-tint px-1.5 py-0.5 font-bold text-caution-ink">
                    914-00-2817
                  </span>
                </div>
                <div>
                  Insurance:{' '}
                  <span className="rounded-md bg-caution-tint px-1.5 py-0.5 font-bold text-caution-ink">
                    AET-441092
                  </span>
                </div>
              </div>
              <div className="mt-3.5 space-y-1.5 border-t border-dashed border-line pt-3">
                <div className="tabular flex justify-between gap-2">
                  <span>CPT 99285 ER Visit</span>
                  <strong>$2,450.00</strong>
                </div>
                <div className="tabular flex justify-between gap-2">
                  <span>CPT 99285 ER Review</span>
                  <strong>$1,850.00</strong>
                </div>
                <div className="tabular flex justify-between gap-2">
                  <span>CPT 80053 Blood Panel</span>
                  <strong>$420.00</strong>
                </div>
                <div className="tabular flex justify-between gap-2">
                  <span>RX 00045 Acetaminophen</span>
                  <strong>$92.00</strong>
                </div>
                <div className="tabular flex justify-between gap-2 border-t border-line pt-1.5">
                  <span className="font-bold">Total</span>
                  <strong>$4,812.00</strong>
                </div>
              </div>
            </div>

            <div className="min-w-0 rounded-[16px] border border-covered bg-surface p-4 text-[16px] leading-[1.5]">
              <div className="mb-3 flex items-center gap-2 border-b border-line pb-2.5 text-[16px] font-extrabold text-covered-ink">
                <LockKeyIcon aria-hidden="true" size={20} weight="bold" />
                <span>What Google sees</span>
              </div>
              <div className="flex flex-col gap-1.5">
                <div>
                  Patient:{' '}
                  <span className="inline-flex items-center rounded-full bg-covered-tint px-2.5 py-0.5 font-bold text-covered-ink">
                    Name 1
                  </span>
                </div>
                <div>
                  DOB:{' '}
                  <span className="inline-flex items-center rounded-full bg-covered-tint px-2.5 py-0.5 font-bold text-covered-ink">
                    Date of birth 1
                  </span>
                </div>
                <div>
                  SSN:{' '}
                  <span className="inline-flex items-center rounded-full bg-covered-tint px-2.5 py-0.5 font-bold text-covered-ink">
                    SSN 1
                  </span>
                </div>
                <div>
                  Insurance:{' '}
                  <span className="inline-flex items-center rounded-full bg-covered-tint px-2.5 py-0.5 font-bold text-covered-ink">
                    Insurance ID 1
                  </span>
                </div>
                <div className="mt-1.5 rounded-control border border-dashed border-covered px-2.5 py-1.5">
                  <span className="font-bold text-covered-ink">Age 44 · Texas</span>
                  <span className="block text-[16px] text-ink-2">Instead of birth date and address, only if you share them</span>
                </div>
              </div>
              <div className="mt-3.5 space-y-1.5 border-t border-dashed border-line pt-3">
                <div className="tabular flex justify-between gap-2">
                  <span>CPT 99285 ER Visit</span>
                  <strong>$2,450.00</strong>
                </div>
                <div className="tabular flex justify-between gap-2">
                  <span>CPT 99285 ER Review</span>
                  <strong>$1,850.00</strong>
                </div>
                <div className="tabular flex justify-between gap-2">
                  <span>CPT 80053 Blood Panel</span>
                  <strong>$420.00</strong>
                </div>
                <div className="tabular flex justify-between gap-2">
                  <span>RX 00045 Acetaminophen</span>
                  <strong>$92.00</strong>
                </div>
                <div className="tabular flex justify-between gap-2 border-t border-line pt-1.5">
                  <span className="font-bold">Total</span>
                  <strong>$4,812.00</strong>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-surface py-14">
          <div className="mx-auto w-full max-w-[1200px] px-6">
            <h2 className="m-0 text-[28px] font-extrabold leading-tight sm:text-[30px]">
              How Pen Name protects you
            </h2>
            <ol className="mt-7 grid list-none grid-cols-1 gap-7 p-0 md:grid-cols-3">
              <li className="flex flex-col gap-2 border-t-[3px] border-covered pt-4">
                <span className="text-[16px] font-extrabold text-covered-ink">1. On your device</span>
                <span className="text-[20px] font-extrabold">Cover personal details</span>
                <span className="text-[17px] text-ink-2">
                  Gemini Nano (Chrome) or Apple&apos;s model (iPhone) reads your bill on your device and replaces your name, SSN, address and IDs with tokens.
                </span>
              </li>
              <li className="flex flex-col gap-2 border-t-[3px] border-covered pt-4">
                <span className="text-[16px] font-extrabold text-covered-ink">2. You approve</span>
                <span className="text-[20px] font-extrabold">See every word first</span>
                <span className="text-[17px] text-ink-2">
                  Nothing leaves until you inspect the exact text and tap Send. Tap any word to cover it too.
                </span>
              </li>
              <li className="flex flex-col gap-2 border-t-[3px] border-vault pt-4">
                <span className="text-[16px] font-extrabold text-vault-ink">3. In the cloud &amp; back</span>
                <span className="text-[20px] font-extrabold">Check charges &amp; write</span>
                <span className="text-[17px] text-ink-2">
                  Your device checks the charges; Google reviews the codes and drafts a letter. Your device fills your details back in.
                </span>
              </li>
            </ol>

            <h2 className="m-0 mt-14 text-[28px] font-extrabold leading-tight sm:text-[30px]">
              Better answers, still private
            </h2>
            <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-3">
              <section className="flex flex-col gap-2 rounded-panel border border-line bg-surface p-5">
                <h3 className="m-0 text-[20px] font-extrabold text-ink">Share a little, not who you are</h3>
                <p className="m-0 text-[17px] leading-[1.5] text-ink-2">
                  Some billing errors depend on who the patient is. You can share your age instead of your full birth date, your state instead of your address, and your sex only if you choose. That&apos;s enough to catch a screening that should have been free.
                </p>
                <p className="m-0 text-[16px] font-bold text-covered-ink">Each one is off until you turn it on.</p>
              </section>
              <section className="flex flex-col gap-2 rounded-panel border border-line bg-surface p-5">
                <h3 className="m-0 text-[20px] font-extrabold text-ink">Your device double-checks</h3>
                <p className="m-0 text-[17px] leading-[1.5] text-ink-2">
                  Before anything is sent, your device looks for codes billed twice, totals that don&apos;t add up, and screenings that are usually free at your age. What it finds goes into your letter.
                </p>
              </section>
              <section className="flex flex-col gap-2 rounded-panel border border-line bg-surface p-5">
                <h3 className="m-0 text-[20px] font-extrabold text-ink">See what Google saw</h3>
                <p className="m-0 text-[17px] leading-[1.5] text-ink-2">
                  Compare your letter with the version Google wrote, which only has stand-ins like [PERSON_NAME_1]. A receipt shows every step, where it ran and how long it took.
                </p>
              </section>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-[1200px] flex-wrap justify-between gap-4 px-6 pb-10 pt-7 text-[16px] text-ink-3">
        <span>Built for #BuildHybridAI 2026 with Google Firebase AI Logic, Chrome Gemini Nano, and Apple Foundation Models.</span>
        <span>Medical bill checker — not legal or medical advice.</span>
      </footer>
    </div>
  );
}
