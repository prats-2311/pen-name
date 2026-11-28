import { useEffect, useRef, useState } from 'react';
import { addCover, runScan, setContext, uncover, type Prepared, type ScanDeps, type ScanResult } from './engine/pipeline';
import { forget, loadProfile, remember, saveProfile, PROFILE_KEY, type PrivacyProfile } from './engine/profile';
import type { ContextChoices, Sex } from './engine/context';
import type { ModelConfig } from './engine/config';
import { SAMPLE_BILLS, drawBillImage, type SampleBill } from './samples/bills';
import { Landing } from './screens/Landing';
import { ProfileScreen } from './screens/ProfileScreen';
import { Screen1AddBill } from './screens/Screen1AddBill';
import { Screen2OnDevice } from './screens/Screen2OnDevice';
import { Screen3Consent } from './screens/Screen3Consent';
import { Screen4Findings } from './screens/Screen4Findings';
import { Screen5Letter } from './screens/Screen5Letter';
import { ReceiptScreen } from './screens/ReceiptScreen';
import { ShareS1AddDocs } from './screens/ShareS1AddDocs';
import { ShareS2Covered } from './screens/ShareS2Covered';
import { ShareS3SafeCopy } from './screens/ShareS3SafeCopy';
import { ShareS4Restore } from './screens/ShareS4Restore';
import { prepareShare, uncoverInShare, type ShareBundle, type SourceDoc } from './engine/share';
import type { RunTelemetry, ShareTelemetry } from './ui/ReceiptPanel';

export interface AppDeps extends ScanDeps {
  nanoReadImage: (base64: string, mimeType: 'image/png' | 'image/jpeg') => Promise<string>;
  explainCharge?: (line: string) => Promise<{ text: string; inferenceSource?: 'on_device' | 'in_cloud' | undefined }>;
  modelConfig?: Promise<ModelConfig>;
}

type ScreenId =
  | 'landing'
  | 'profile'
  | 'add'
  | 'device'
  | 'consent'
  | 'findings'
  | 'letter'
  | 'receipt'
  | 'share-add'
  | 'share-covered'
  | 'share-copy'
  | 'share-restore'
  | 'share-receipt';

async function loadFirebaseDeps(): Promise<AppDeps> {
  const mod = await import('./engine/firebase');
  return {
    ...mod.firebaseDeps,
    nanoReadImage: mod.nanoReadImage,
    explainCharge: mod.explainCharge,
    modelConfig: mod.modelConfig,
  };
}

function fileToBase64(file: File): Promise<{ base64: string; mimeType: 'image/png' | 'image/jpeg' }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const base64 = dataUrl.split(',')[1] ?? '';
      const mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      resolve({ base64, mimeType });
    };
    reader.readAsDataURL(file);
  });
}

// Touching window.localStorage itself throws when site data is blocked, so every access goes through here.
const deviceStorage: Pick<Storage, 'getItem' | 'setItem'> = {
  getItem: (k) => {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k, v) => {
    try {
      window.localStorage.setItem(k, v);
    } catch {
      // Not remembered in this browser.
    }
  },
};

export default function App({ deps: injectedDeps }: { deps?: AppDeps }) {
  const [screen, setScreen] = useState<ScreenId>('landing');
  const didMountRef = useRef(false);
  const [prevScreen, setPrevScreen] = useState<ScreenId>('findings');
  const [profileReturnScreen, setProfileReturnScreen] = useState<ScreenId>('landing');
  const [profile, setProfile] = useState<PrivacyProfile>(() => loadProfile(deviceStorage));
  const [showFirstSaveNotice, setShowFirstSaveNotice] = useState(false);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    window.scrollTo?.({ top: 0, behavior: 'auto' });
    const main = document.getElementById('main');
    main?.focus({ preventScroll: true });
  }, [screen]);
  const [nanoReady, setNanoReady] = useState<boolean | null>(null);
  const [modelConfig, setModelConfig] = useState<ModelConfig | null>(null);
  const [explanations, setExplanations] = useState<
    Record<string, { text: string; inferenceSource?: 'on_device' | 'in_cloud' }>
  >({});

  const [inputKind, setInputKind] = useState<'photo' | 'sample' | 'paste' | null>(null);
  const [pendingPhotoFile, setPendingPhotoFile] = useState<File | null>(null);
  const [photoReadMs, setPhotoReadMs] = useState<number | undefined>(undefined);
  const [photoReading, setPhotoReading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);

  const [preparing, setPreparing] = useState(false);
  const [basePrepared, setBasePrepared] = useState<Prepared | null>(null);
  const [personCovers, setPersonCovers] = useState<string[]>([]);
  const [perBillUncovers, setPerBillUncovers] = useState<string[]>([]);
  const [contextOn, setContextOn] = useState<ContextChoices>({});
  const [contextSex, setContextSex] = useState<Sex | undefined>(undefined);

  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);

  // Share ("Take it to any AI") path state
  const [shareDocs, setShareDocs] = useState<SourceDoc[]>([]);
  const [sharePreparing, setSharePreparing] = useState(false);
  const [shareBundle, setShareBundle] = useState<ShareBundle | null>(null);
  const [shareRestoredCount, setShareRestoredCount] = useState<number | null>(null);

  const [localStepTimes, setLocalStepTimes] = useState<{
    readMs?: number;
    readStatus: 'pending' | 'running' | 'done' | 'error';
    coverStatus: 'pending' | 'running' | 'done' | 'error';
    checkStatus: 'pending' | 'running' | 'done' | 'error';
  }>({
    readStatus: 'pending',
    coverStatus: 'pending',
    checkStatus: 'pending',
  });

  const resolveDeps = async (): Promise<AppDeps> => {
    if (injectedDeps) return injectedDeps;
    return loadFirebaseDeps();
  };

  useEffect(() => {
    let active = true;
    resolveDeps()
      .then(async (d) => {
        const avail = await d.nanoAvailable().catch(() => false);
        if (active) setNanoReady(avail);

        if (d.modelConfig) {
          try {
            const cfg = await d.modelConfig;
            if (active) setModelConfig(cfg);
          } catch {
            // default handles fallback
          }
        }
      })
      .catch(() => {
        if (active) setNanoReady(false);
      });
    return () => {
      active = false;
    };
  }, [injectedDeps]);

  // Recompute Prepared dynamically from basePrepared + active personCovers + per-bill uncovers + user context choices
  const coveredPrepared: Prepared | null = basePrepared
    ? personCovers.reduce((acc, phrase) => addCover(acc, phrase), basePrepared)
    : null;
  const adjustedPrepared: Prepared | null = coveredPrepared
    ? perBillUncovers.reduce((acc, phrase) => uncover(acc, phrase), coveredPrepared)
    : null;
  const prepared: Prepared | null = adjustedPrepared
    ? setContext(adjustedPrepared, contextOn, contextSex)
    : null;

  const persistProfile = (next: PrivacyProfile) => {
    const isFirstSave = deviceStorage.getItem(PROFILE_KEY) === null;
    saveProfile(deviceStorage, next);
    setProfile(next);
    if (isFirstSave) {
      setShowFirstSaveNotice(true);
    }
  };

  const handleAuditUncover = (value: string) => {
    setPersonCovers((prev) => prev.filter((p) => p !== value));
    if (prepared) {
      const next = uncover(prepared, value);
      if (next !== prepared) {
        setPerBillUncovers((prev) => (prev.includes(value) ? prev : [...prev, value]));
      }
    }
  };

  const handleAuditRememberAlways = (value: string) => {
    persistProfile(remember(profile, value, 'always'));
  };

  const handleAuditNeverCover = (value: string) => {
    persistProfile(remember(profile, value, 'never'));
    handleAuditUncover(value);
  };

  const handleAuditForgetPhrase = (value: string) => {
    persistProfile(forget(profile, value));
    handleAuditUncover(value);
  };

  const handleShareRememberAlways = (phrase: string) => {
    persistProfile(remember(profile, phrase, 'always'));
  };

  const handleShareNeverCover = (phrase: string) => {
    persistProfile(remember(profile, phrase, 'never'));
    if (shareBundle) {
      setShareBundle(uncoverInShare(shareBundle, phrase));
    }
  };

  const handleShareForgetPhrase = (phrase: string) => {
    persistProfile(forget(profile, phrase));
    if (shareBundle) {
      setShareBundle(uncoverInShare(shareBundle, phrase));
    }
  };

  const telemetry: RunTelemetry = {
    inputKind,
    photoReadMs,
    photoReading,
    prepared,
    preparing,
    sending,
    sendError,
    result,
    modelConfig,
    explanations,
  };

  const shareTelemetry: ShareTelemetry = {
    docCount: shareBundle ? shareBundle.docs.length : shareDocs.length,
    preparing: sharePreparing,
    bundle: shareBundle,
    restoredCount: shareRestoredCount,
  };

  const resetShareState = () => {
    setShareDocs([]);
    setSharePreparing(false);
    setShareBundle(null);
    setShareRestoredCount(null);
    setShowFirstSaveNotice(false);
  };

  const handleShareReadPhoto = async (file: File) => {
    const d = await resolveDeps();
    const { base64, mimeType } = await fileToBase64(file);
    const text = await d.nanoReadImage(base64, mimeType);
    if (!text.trim()) throw new Error('Could not read any text from that photo.');
    setShareDocs((prev) => [
      ...prev,
      { id: `photo-${Date.now()}`, name: file.name || 'bill-photo.jpg', text },
    ]);
  };

  const handleShareCoverAll = async () => {
    if (shareDocs.length === 0) return;
    setSharePreparing(true);
    try {
      const d = await resolveDeps();
      const b = await prepareShare(
        shareDocs,
        {
          nanoAvailable: d.nanoAvailable,
          nanoFindPii: d.nanoFindPii,
        },
        profile
      );
      setShareBundle(b);
      setShareRestoredCount(null);
      setScreen('share-covered');
    } finally {
      setSharePreparing(false);
    }
  };

  const resetRunState = () => {
    setPhotoReadMs(undefined);
    setPhotoReading(false);
    setReadError(null);
    setPreparing(false);
    setBasePrepared(null);
    setPersonCovers([]);
    setPerBillUncovers([]);
    setShowFirstSaveNotice(false);
    setContextOn({});
    setContextSex(undefined);
    setSending(false);
    setSendError(null);
    setResult(null);
    setExplanations({});
    setLocalStepTimes({ readStatus: 'pending', coverStatus: 'pending', checkStatus: 'pending' });
  };

  const runLocalPrepare = async (rawText: string, d: AppDeps, measuredReadMs?: number) => {
    setPreparing(true);
    setLocalStepTimes({
      readMs: measuredReadMs,
      readStatus: 'done',
      coverStatus: 'running',
      checkStatus: 'pending',
    });
    const nextPrepared = await runScan.prepare(rawText, d, profile);
    setBasePrepared(nextPrepared);
    setPreparing(false);
    setLocalStepTimes({
      readMs: measuredReadMs,
      readStatus: 'done',
      coverStatus: 'done',
      checkStatus: 'done',
    });
  };

  const startWithText = async (rawText: string, kind: 'sample' | 'paste') => {
    resetRunState();
    setInputKind(kind);
    setScreen('device');
    const t0 = performance.now();
    const d = await resolveDeps();
    const avail = await d.nanoAvailable();
    setNanoReady(avail);
    const readMs = performance.now() - t0;
    await runLocalPrepare(rawText, d, readMs);
  };

  const startWithSample = async (bill: SampleBill) => {
    resetRunState();
    setInputKind('sample');
    setScreen('device');

    const d = await resolveDeps();
    const avail = await d.nanoAvailable();
    setNanoReady(avail);

    // Build realistic sample bill image and read with Nano when available,
    // falling back cleanly to the sample's text if Nano isn't enabled in this browser or image reading fails.
    const t0 = performance.now();
    let textToPrepare = bill.text;
    let measuredReadMs: number | undefined;

    if (avail) {
      const img = drawBillImage(bill.lines);
      if (img?.base64) {
        setPhotoReading(true);
        setLocalStepTimes({ readStatus: 'running', coverStatus: 'pending', checkStatus: 'pending' });
        try {
          const ocrText = await d.nanoReadImage(img.base64, 'image/png');
          measuredReadMs = performance.now() - t0;
          setPhotoReadMs(measuredReadMs);
          if (ocrText.trim().length > 0) {
            textToPrepare = ocrText;
          }
        } catch {
          measuredReadMs = performance.now() - t0;
        } finally {
          setPhotoReading(false);
        }
      }
    }

    if (measuredReadMs === undefined) {
      measuredReadMs = performance.now() - t0;
    }

    await runLocalPrepare(textToPrepare, d, measuredReadMs);
  };

  const startWithPhoto = async (file: File) => {
    resetRunState();
    setInputKind('photo');
    setPendingPhotoFile(file);
    setScreen('device');
    setPhotoReading(true);
    setLocalStepTimes({ readStatus: 'running', coverStatus: 'pending', checkStatus: 'pending' });

    try {
      const d = await resolveDeps();
      const { base64, mimeType } = await fileToBase64(file);
      const t0 = performance.now();
      const text = await d.nanoReadImage(base64, mimeType);
      const elapsed = performance.now() - t0;
      setPhotoReadMs(elapsed);
      setPhotoReading(false);
      await runLocalPrepare(text, d, elapsed);
    } catch (e) {
      setPhotoReading(false);
      setReadError(e instanceof Error ? e.message : String(e));
      setLocalStepTimes({ readStatus: 'error', coverStatus: 'pending', checkStatus: 'pending' });
    }
  };

  const runCloudSend = async () => {
    if (!prepared) return;
    setScreen('findings');
    setSending(true);
    setSendError(null);
    setResult(null);

    try {
      const d = await resolveDeps();
      const res = await runScan.send(prepared, d);
      setResult(res);
    } catch (e) {
      setSendError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  const openReceiptFrom = (from: ScreenId) => {
    setPrevScreen(from);
    setScreen('receipt');
  };

  const openProfileFrom = (from: ScreenId) => {
    setProfileReturnScreen(from);
    setScreen('profile');
  };

  if (screen === 'profile') {
    return (
      <ProfileScreen
        profile={profile}
        onSave={persistProfile}
        onBack={() => setScreen(profileReturnScreen)}
      />
    );
  }

  if (screen === 'landing') {
    return (
      <Landing
        result={result}
        onCheckBill={() => setScreen('add')}
        onTrySample={() => setScreen('add')}
        onTakeToAnyAi={() => setScreen('share-add')}
        onOpenProfile={() => openProfileFrom('landing')}
      />
    );
  }

  if (screen === 'add') {
    return (
      <Screen1AddBill
        nanoReady={nanoReady}
        result={result}
        onBack={() => setScreen('landing')}
        onPickPhoto={startWithPhoto}
        onPickSample={startWithSample}
        onSubmitPaste={(text) => startWithText(text, 'paste')}
        onTakeToAnyAi={() => setScreen('share-add')}
        onOpenProfile={() => openProfileFrom('add')}
      />
    );
  }

  if (screen === 'device') {
    return (
      <Screen2OnDevice
        nanoReady={nanoReady}
        telemetry={telemetry}
        localStepTimes={localStepTimes}
        readError={readError}
        onBack={() => setScreen('add')}
        onRetryRead={pendingPhotoFile ? () => startWithPhoto(pendingPhotoFile) : undefined}
        onContinue={() => setScreen('consent')}
        onOpenReceipt={() => openReceiptFrom('device')}
        onOpenProfile={() => openProfileFrom('device')}
        onUncover={handleAuditUncover}
        onForgetPhrase={handleAuditForgetPhrase}
        onNeverCover={handleAuditNeverCover}
        result={result}
      />
    );
  }

  if (screen === 'consent' && prepared) {
    return (
      <Screen3Consent
        prepared={prepared}
        telemetry={telemetry}
        result={result}
        profile={profile}
        showFirstSaveNotice={showFirstSaveNotice}
        onAddCover={(phrase) => {
          setPerBillUncovers((prev) => prev.filter((p) => p !== phrase));
          setPersonCovers((prev) => (prev.includes(phrase) ? prev : [...prev, phrase]));
        }}
        onUndoCover={(phrase) => {
          setPersonCovers((prev) => prev.filter((p) => p !== phrase));
        }}
        onRememberAlways={handleAuditRememberAlways}
        onUncover={handleAuditUncover}
        onForgetPhrase={handleAuditForgetPhrase}
        onNeverCover={handleAuditNeverCover}
        onUpdateContext={(nextPrepared) => {
          setContextOn(nextPrepared.contextOn);
          setContextSex(nextPrepared.context.sex);
        }}
        onBack={() => setScreen('device')}
        onSend={runCloudSend}
        onOpenReceipt={() => openReceiptFrom('consent')}
        onOpenProfile={() => openProfileFrom('consent')}
      />
    );
  }

  if (screen === 'findings') {
    return (
      <Screen4Findings
        telemetry={telemetry}
        result={result}
        sending={sending}
        sendError={sendError}
        onBackToConsent={() => {
          setSendError(null);
          setResult(null);
          setScreen('consent');
        }}
        onRetry={runCloudSend}
        onSeeLetter={() => setScreen('letter')}
        onOpenReceipt={() => openReceiptFrom('findings')}
        onOpenProfile={() => openProfileFrom('findings')}
        onExplainCharge={async (line) => {
          const d = await resolveDeps();
          if (!d.explainCharge) throw new Error('No explainCharge dependency available.');
          const res = await d.explainCharge(line);
          setExplanations((prev) => ({
            ...prev,
            [line]: { text: res.text, inferenceSource: res.inferenceSource },
          }));
          return res;
        }}
      />
    );
  }

  if (screen === 'letter' && prepared && result) {
    return (
      <Screen5Letter
        prepared={prepared}
        result={result}
        telemetry={telemetry}
        onBack={() => setScreen('findings')}
        onStartOver={() => {
          resetRunState();
          setScreen('add');
        }}
        onOpenReceipt={() => openReceiptFrom('letter')}
        onOpenProfile={() => openProfileFrom('letter')}
      />
    );
  }

  if (screen === 'share-add') {
    return (
      <ShareS1AddDocs
        nanoReady={nanoReady}
        docs={shareDocs}
        preparing={sharePreparing}
        shareTelemetry={shareTelemetry}
        onBack={() => setScreen('landing')}
        onAddDoc={(doc) => setShareDocs((prev) => [...prev, doc])}
        onAddSamples={(samples) => {
          setShareDocs((prev) => {
            const ids = new Set(prev.map((d) => d.id));
            return [...prev, ...samples.filter((s) => !ids.has(s.id))];
          });
        }}
        onRemoveDoc={(id) => setShareDocs((prev) => prev.filter((d) => d.id !== id))}
        onReadPhoto={handleShareReadPhoto}
        onCoverAll={handleShareCoverAll}
        onOpenReceipt={() => openReceiptFrom('share-add')}
        onOpenProfile={() => openProfileFrom('share-add')}
      />
    );
  }

  if (screen === 'share-covered' && shareBundle) {
    return (
      <ShareS2Covered
        bundle={shareBundle}
        shareTelemetry={shareTelemetry}
        profile={profile}
        showFirstSaveNotice={showFirstSaveNotice}
        onUpdateBundle={setShareBundle}
        onRememberAlways={handleShareRememberAlways}
        onForgetPhrase={handleShareForgetPhrase}
        onNeverCover={handleShareNeverCover}
        onBack={() => setScreen('share-add')}
        onNext={() => setScreen('share-copy')}
        onOpenReceipt={() => openReceiptFrom('share-covered')}
        onOpenProfile={() => openProfileFrom('share-covered')}
      />
    );
  }

  if (screen === 'share-copy' && shareBundle) {
    return (
      <ShareS3SafeCopy
        bundle={shareBundle}
        shareTelemetry={shareTelemetry}
        onBack={() => setScreen('share-covered')}
        onHaveReply={() => setScreen('share-restore')}
        onOpenReceipt={() => openReceiptFrom('share-copy')}
        onOpenProfile={() => openProfileFrom('share-copy')}
      />
    );
  }

  if (screen === 'share-restore' && shareBundle) {
    return (
      <ShareS4Restore
        bundle={shareBundle}
        shareTelemetry={shareTelemetry}
        onRecordRestored={setShareRestoredCount}
        onBack={() => setScreen('share-copy')}
        onStartOver={() => {
          resetShareState();
          setScreen('share-add');
        }}
        onOpenReceipt={() => openReceiptFrom('share-restore')}
        onOpenProfile={() => openProfileFrom('share-restore')}
      />
    );
  }

  const isShareReceipt = prevScreen.startsWith('share-');
  return (
    <ReceiptScreen
      telemetry={isShareReceipt ? undefined : telemetry}
      shareTelemetry={isShareReceipt ? shareTelemetry : undefined}
      result={isShareReceipt ? undefined : result}
      onBack={() => setScreen(prevScreen)}
      onOpenProfile={() => openProfileFrom('receipt')}
    />
  );
}
