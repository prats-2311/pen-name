import { useState, type ChangeEvent } from 'react';
import type { ScanResult } from '../engine/pipeline';
import { SAMPLE_BILLS, type SampleBill } from '../samples/bills';
import { Button, ButtonLink } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { ScreenShell } from '../ui/ScreenShell';
import { CameraIcon } from '../ui/icons';

export function Screen1AddBill({
  nanoReady,
  result,
  routeNotice,
  onBack,
  onPickPhoto,
  onPickSample,
  onSubmitPaste,
  onPdfText,
  readPdf,
  onTakeToAnyAi,
  onOpenProfile,
}: {
  nanoReady: boolean | null;
  result?: ScanResult | null;
  routeNotice?: string | null;
  onBack: () => void;
  onPickPhoto: (file: File) => void;
  onPickSample: (bill: SampleBill) => void;
  onSubmitPaste: (text: string) => void;
  /** Text read from a PDF's text layer; defaults to the paste path. */
  onPdfText?: (text: string) => void;
  readPdf?: (file: File) => Promise<{ text?: string; image?: File }>;
  onTakeToAnyAi?: () => void;
  onOpenProfile?: () => void;
}) {
  const [pastedText, setPastedText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handlePdf = async (file: File) => {
    if (!readPdf) return;
    let opened: { text?: string; image?: File };
    try {
      opened = await readPdf(file);
    } catch {
      setError("We couldn't open this PDF. Try a screenshot or photo of the bill instead.");
      return;
    }
    if (opened.text) return (onPdfText ?? onSubmitPaste)(opened.text);
    if (opened.image && nanoReady !== false) return onPickPhoto(opened.image);
    setError("This PDF is a scan with no text, and reading scans needs on-device Gemini Nano, which isn't on in this browser. Paste the bill text below instead.");
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      void handlePdf(file);
      return;
    }
    if (file.type !== 'image/jpeg' && file.type !== 'image/png') {
      setError('Please choose a JPEG or PNG photo of your bill.');
      return;
    }
    if (nanoReady === false) {
      setError("Photo reading needs on-device Gemini Nano, which isn't turned on in this browser. Please pick a sample bill or paste bill text below.");
      return;
    }
    onPickPhoto(file);
  };

  const handlePasteContinue = () => {
    const trimmed = pastedText.trim();
    if (!trimmed) {
      setError('Paste your bill text first, or choose a sample bill above.');
      return;
    }
    setError(null);
    onSubmitPaste(trimmed);
  };

  return (
    <ScreenShell stepLabel="Step 1 of 5" onBack={onBack} backLabel="Back to home" result={result} onOpenProfile={onOpenProfile}>
      <h1 className="mt-5 text-[30px] font-extrabold leading-[1.16] tracking-[-0.015em]">
        Add your medical bill
      </h1>
      <p className="mt-2.5 text-[18px] leading-relaxed text-ink-2">
        Everything starts on this device. Nothing is sent to Google yet.
      </p>

      {routeNotice && (
        <Notice tone="info" className="mt-4">
          {routeNotice}
        </Notice>
      )}

      <div className="mt-6 flex flex-col gap-3">
        <label
          htmlFor="audit-photo-input"
          className="inline-flex min-h-[58px] w-full cursor-pointer items-center justify-center gap-2 rounded-control bg-vault px-5 text-[19px] font-bold text-white hover:bg-vault-dark"
        >
          <CameraIcon aria-hidden="true" size={22} weight="bold" />
          <span>Take or choose a photo or PDF</span>
          <input
            id="audit-photo-input"
            name="audit-photo-input"
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>

        {nanoReady === false ? (
          <Notice tone="caution">
            <span>
              This browser can&apos;t run Gemini Nano, so photo reading isn&apos;t available here. You can still open a PDF of your bill, paste bill text or try a sample bill below.
            </span>
          </Notice>
        ) : (
          <Notice tone="info">
            <span>
              A photo (JPEG or PNG) or a PDF of your bill. It&apos;s read on this device.
            </span>
          </Notice>
        )}

        <Notice tone="error">{error}</Notice>
      </div>

      <section className="mt-7">
        <h2 className="mb-3 text-[19px] font-bold text-ink">Or try a sample bill</h2>
        <div className="flex flex-col gap-2.5">
          {SAMPLE_BILLS.map((bill) => (
            <button
              key={bill.id}
              type="button"
              onClick={() => onPickSample(bill)}
              className="flex w-full items-center justify-between gap-3 rounded-panel border border-line bg-surface px-4 py-4 text-left transition-colors hover:border-vault"
            >
              <div className="min-w-0">
                <div className="text-[18px] font-bold text-ink">{bill.title}</div>
                <div className="text-[16px] text-ink-2">
                  {bill.facility} · {bill.patientLabel}
                </div>
              </div>
              <span className="tabular flex-none text-[18px] font-extrabold text-vault">
                {bill.printedTotal}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="mt-7">
        <label htmlFor="paste-bill-text" className="mb-2.5 block text-[19px] font-bold text-ink">
          Or paste bill text
        </label>
        <textarea
          id="paste-bill-text"
          name="paste-bill-text"
          value={pastedText}
          onChange={(e) => setPastedText(e.target.value)}
          rows={5}
          placeholder="Paste the text of your hospital or clinic bill here..."
          className="w-full rounded-control border border-line-strong bg-surface p-4 text-[16px] leading-relaxed text-ink placeholder:text-ink-3"
        />
      </section>

      <div className="mt-6 flex flex-col gap-2">
        <Button variant="secondary" onClick={handlePasteContinue}>
          Continue with pasted text
        </Button>
        {onTakeToAnyAi && (
          <ButtonLink href="/share" variant="quiet" onNavigate={onTakeToAnyAi} className="underline">
            Get a safe copy for ChatGPT or Gemini
          </ButtonLink>
        )}
      </div>
    </ScreenShell>
  );
}
