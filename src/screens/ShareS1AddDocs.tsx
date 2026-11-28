import { useState, type ChangeEvent } from 'react';
import type { SourceDoc } from '../engine/share';
import { SAMPLE_BILLS, SAMPLE_EOB } from '../samples/bills';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Notice } from '../ui/Notice';
import type { ShareTelemetry } from '../ui/ReceiptPanel';
import { ScreenShell, ShareStatusPill } from '../ui/ScreenShell';
import { CameraIcon, FileTextIcon } from '../ui/icons';

function firstLine(text: string): string {
  const line = text
    .split('\n')
    .map((l) => l.trim())
    .find(Boolean);
  return line ?? '';
}

function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the text file.'));
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsText(file);
  });
}

export function ShareS1AddDocs({
  nanoReady,
  docs,
  preparing,
  shareTelemetry,
  routeNotice,
  onBack,
  onAddDoc,
  onAddSamples,
  onRemoveDoc,
  onReadPhoto,
  onCoverAll,
  onOpenReceipt,
  onOpenProfile,
}: {
  nanoReady: boolean | null;
  docs: SourceDoc[];
  preparing: boolean;
  shareTelemetry: ShareTelemetry;
  routeNotice?: string | null;
  onBack: () => void;
  onAddDoc: (doc: SourceDoc) => void;
  onAddSamples: (samples: SourceDoc[]) => void;
  onRemoveDoc: (id: string) => void;
  onReadPhoto: (file: File) => Promise<void>;
  onCoverAll: () => void;
  onOpenReceipt: () => void;
  onOpenProfile?: () => void;
}) {
  const [pasteText, setPasteText] = useState('');
  const [pasteCount, setPasteCount] = useState(1);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      setError("PDFs are not supported by on-device AI yet. Please take a screenshot or phone photo, or paste the text below.");
      return;
    }
    if (file.type !== 'image/jpeg' && file.type !== 'image/png') {
      setError('Please choose a JPEG or PNG photo.');
      return;
    }
    if (nanoReady === false) {
      setError("Photo reading needs Gemini Nano on this device, which isn't turned on in this browser. Add a .txt file, paste text, or use the sample documents instead.");
      return;
    }
    setReadingPhoto(true);
    try {
      await onReadPhoto(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setReadingPhoto(false);
    }
  };

  const handleTxtChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      setError("PDFs are not supported yet. Please add a .txt file, a screenshot photo, or pasted text.");
      return;
    }
    try {
      const text = await readTextFile(file);
      if (!text.trim()) {
        setError(`"${file.name}" looks empty.`);
        return;
      }
      onAddDoc({
        id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        text,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleAddPaste = () => {
    const trimmed = pasteText.trim();
    if (!trimmed) {
      setError('Paste some document text first.');
      return;
    }
    setError(null);
    onAddDoc({
      id: `paste-${Date.now()}-${pasteCount}`,
      name: `Pasted document ${pasteCount}`,
      text: trimmed,
    });
    setPasteCount((c) => c + 1);
    setPasteText('');
  };

  const handleAddSamplePair = () => {
    setError(null);
    const bill = SAMPLE_BILLS[0];
    onAddSamples([
      { id: 'sample-bill', name: 'er-bill-sample.txt', text: bill.text },
      { id: 'sample-eob', name: 'eob-sample.txt', text: SAMPLE_EOB.text },
    ]);
  };

  return (
    <ScreenShell
      stepLabel="Share · 1 of 4"
      onBack={onBack}
      backLabel="Back"
      statusPill={<ShareStatusPill readyForUser={false} />}
      shareTelemetry={shareTelemetry}
      showReceiptSidebar
      onOpenReceipt={onOpenReceipt}
      onOpenProfile={onOpenProfile}
    >
      <h1 className="mt-5 text-[30px] font-extrabold leading-[1.16] tracking-[-0.015em]">
        Add your documents
      </h1>
      <p className="mt-2.5 text-[18px] leading-relaxed text-ink-2">
        Add one or more bills, insurance letters, or notes. Pen Name removes personal details on your device so you choose where the safe copy goes.
      </p>

      {routeNotice && (
        <Notice tone="info" className="mt-4">
          {routeNotice}
        </Notice>
      )}

      <div className="mt-5 flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row">
          <label
            htmlFor="share-photo-input"
            className="inline-flex min-h-[58px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-control border-2 border-ink bg-surface px-4 text-[18px] font-bold text-ink hover:bg-neutral-tint"
          >
            <CameraIcon aria-hidden="true" size={22} weight="bold" />
            <span>{readingPhoto ? 'Reading photo…' : 'Add photo'}</span>
            <input
              id="share-photo-input"
              name="share-photo-input"
              type="file"
              accept="image/jpeg,image/png"
              capture="environment"
              onChange={handlePhotoChange}
              disabled={readingPhoto}
              className="sr-only"
            />
          </label>

          <label
            htmlFor="share-txt-input"
            className="inline-flex min-h-[58px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-control border-2 border-ink bg-surface px-4 text-[18px] font-bold text-ink hover:bg-neutral-tint"
          >
            <FileTextIcon aria-hidden="true" size={22} weight="bold" />
            <span>Add .txt file</span>
            <input
              id="share-txt-input"
              name="share-txt-input"
              type="file"
              accept=".txt,text/plain"
              onChange={handleTxtChange}
              className="sr-only"
            />
          </label>
        </div>

        <Button variant="secondary" onClick={handleAddSamplePair}>
          Add sample bill and insurance letter
        </Button>

        {nanoReady === false && (
          <Notice tone="caution">
            Photo reading needs Gemini Nano in this browser, so photo upload is unavailable here. You can still add a .txt file, paste text below, or use the sample documents.
          </Notice>
        )}

        <Notice tone="error">{error}</Notice>
      </div>

      {/* Added documents list */}
      <section className="mt-6" aria-label="Added documents">
        <h2 className="mb-2.5 text-[19px] font-bold text-ink">
          Documents ready on this device ({docs.length})
        </h2>
        {docs.length === 0 ? (
          <Card>
            <p className="m-0 text-[16px] text-ink-2">
              No documents added yet. Add photos, .txt files, pasted text, or the sample pair above. File names stay on your device and are never included in the safe copy.
            </p>
          </Card>
        ) : (
          <ul className="flex list-none flex-col gap-2.5 p-0">
            {docs.map((doc) => (
              <li
                key={doc.id}
                className="flex items-start justify-between gap-3 rounded-panel border border-line bg-surface p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="break-words text-[17px] font-bold text-ink">{doc.name}</div>
                  <div className="mt-0.5 truncate text-[16px] text-ink-2">{firstLine(doc.text)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveDoc(doc.id)}
                  className="min-h-[44px] flex-none px-2 text-[16px] font-bold text-blocked-ink underline underline-offset-4 hover:text-blocked"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Paste box */}
      <section className="mt-6">
        <label htmlFor="share-paste-text" className="mb-2 block text-[19px] font-bold text-ink">
          Or paste another document
        </label>
        <textarea
          id="share-paste-text"
          name="share-paste-text"
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          rows={4}
          placeholder="Paste text from a hospital bill, insurance explanation of benefits, or medical message..."
          className="w-full rounded-control border border-line-strong bg-surface p-4 text-[16px] leading-relaxed text-ink placeholder:text-ink-3"
        />
        <div className="mt-2.5">
          <Button variant="secondary" onClick={handleAddPaste}>
            Add pasted text
          </Button>
        </div>
      </section>

      <div className="mt-7">
        <Button variant="primary" onClick={onCoverAll} disabled={docs.length === 0 || preparing || readingPhoto}>
          {preparing ? 'Covering personal details…' : 'Cover personal details'}
        </Button>
      </div>
    </ScreenShell>
  );
}
