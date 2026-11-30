import { useEffect, useRef, useState } from 'react';
import { addCover, runScan, setContext, uncover, withAge, type Prepared, type ScanDeps, type ScanResult } from './engine/pipeline';
import { forget, loadProfile, remember, saveProfile, setSharing, sharingChoices, PROFILE_KEY, type PrivacyProfile } from './engine/profile';
import {
  HISTORY_KEY,
  addRecord,
  clearHistory,
  loadHistory,
  makeRecord,
  removeRecord,
  saveHistory,
  type CheckRecord,
} from './engine/history';
import {
  isLocked,
  loadLocked,
  lockedKey,
  saveLocked,
  type HistoryKey,
} from './engine/historyLock';
import { numericAge, type ContextChoices, type Sex } from './engine/context';
import type { ModelConfig } from './engine/config';
import type { LanguageCode, TranslatedFindings } from './engine/translate';
import { SAMPLE_BILLS, drawBillImage, type SampleBill } from './samples/bills';
import { Landing } from './screens/Landing';
import { ProfileScreen } from './screens/ProfileScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { Screen1AddBill } from './screens/Screen1AddBill';
import { Screen2OnDevice } from './screens/Screen2OnDevice';
import { Screen3Consent } from './screens/Screen3Consent';
import { Screen4Findings } from './screens/Screen4Findings';
import { Screen5Letter, type TranslatedLetter } from './screens/Screen5Letter';
import { ReceiptScreen } from './screens/ReceiptScreen';
import { ShareS1AddDocs } from './screens/ShareS1AddDocs';
import { ShareS2Covered } from './screens/ShareS2Covered';
import { ShareS3SafeCopy } from './screens/ShareS3SafeCopy';
import { ShareS4Restore } from './screens/ShareS4Restore';
import { prepareShare, uncoverInShare, type ShareBundle, type SourceDoc } from './engine/share';
import type { RunTelemetry, ShareTelemetry } from './ui/ReceiptPanel';
import { shrinkPhoto } from './ui/image';
import {
  midFlowFallback,
  RELOAD_PRIVACY_NOTICE,
  ROUTE_PATHS,
  SCREEN_TITLES,
  screenFromPath,
  type ScreenId,
} from './ui/routes';

export interface AppDeps extends ScanDeps {
  nanoReadImage: (base64: string, mimeType: 'image/png' | 'image/jpeg') => Promise<string>;
  /** Opens a PDF bill on the device: its text, or (for a scan) its first page as an image. */
  readPdf?: (file: File) => Promise<{ text?: string; image?: File }>;
  explainCharge?: (line: string) => Promise<{ text: string; inferenceSource?: 'on_device' | 'in_cloud' | undefined }>;
  /** Translates findings for the patient (on the device first). Wired here for the findings screen (Checkpoint J). */
  translateFindings?: typeof import('./engine/firebase').translateFindings;
  /** A translated copy of the letter to read (Checkpoint K); the letter that is copied or sent stays English. */
  translateLetter?: typeof import('./engine/firebase').translateLetter;
  modelConfig?: Promise<ModelConfig>;
  /** Optional: load the on-device model and App Check token ahead of time. */
  warmUp?: () => Promise<void>;
}

function readInitialRoute(): { screen: ScreenId; notice: string | null } {
  const raw = typeof window !== 'undefined' ? window.location.pathname : '/';
  const parsed = screenFromPath(raw);
  if (!parsed) {
    if (typeof window !== 'undefined') window.history.replaceState(null, '', '/');
    return { screen: 'landing', notice: null };
  }
  const fallback = midFlowFallback(parsed);
  if (fallback) {
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', ROUTE_PATHS[fallback]);
    }
    return { screen: fallback, notice: RELOAD_PRIVACY_NOTICE };
  }
  if (
    typeof window !== 'undefined' &&
    (window.location.pathname !== ROUTE_PATHS[parsed] || window.location.search || window.location.hash)
  ) {
    window.history.replaceState(null, '', ROUTE_PATHS[parsed]);
  }
  return { screen: parsed, notice: null };
}

async function loadFirebaseDeps(): Promise<AppDeps> {
  const mod = await import('./engine/firebase');
  return {
    ...mod.firebaseDeps,
    nanoReadImage: mod.nanoReadImage,
    explainCharge: mod.explainCharge,
    translateFindings: mod.translateFindings,
    translateLetter: mod.translateLetter,
    modelConfig: mod.modelConfig,
    warmUp: mod.warmUp,
  };
}

async function fileToBase64(file: File): Promise<{ base64: string; mimeType: 'image/png' | 'image/jpeg' }> {
  const small = await shrinkPhoto(file);
  if (small) return small;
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
const deviceStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = {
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
  removeItem: (k) => {
    try {
      window.localStorage.removeItem(k);
    } catch {
      // Not remembered in this browser.
    }
  },
};

export default function App({ deps: injectedDeps }: { deps?: AppDeps }) {
  const [initialRoute] = useState(readInitialRoute);
  const [screen, setScreen] = useState<ScreenId>(initialRoute.screen);
  const [routeNotice, setRouteNotice] = useState<string | null>(initialRoute.notice);
  const didMountRef = useRef(false);
  const historyDepthRef = useRef(0);
  const canRenderRef = useRef<(target: ScreenId) => boolean>(() => true);
  const [prevScreen, setPrevScreen] = useState<ScreenId>('findings');
  const [profileReturnScreen, setProfileReturnScreen] = useState<ScreenId>('landing');
  const [historyReturnScreen, setHistoryReturnScreen] = useState<ScreenId>('landing');
  const [profile, setProfile] = useState<PrivacyProfile>(() => loadProfile(deviceStorage));
  const [historyLocked, setHistoryLocked] = useState<boolean>(() => isLocked(deviceStorage));
  const [historyKey, setHistoryKey] = useState<HistoryKey | null>(null);
  const [history, setHistory] = useState<CheckRecord[]>(() =>
    isLocked(deviceStorage) ? [] : loadHistory(deviceStorage)
  );
  const [savedRecordId, setSavedRecordId] = useState<string | null>(null);
  const [savedWithLock, setSavedWithLock] = useState(false);
  const [billMeta, setBillMeta] = useState<{ title: string; printedTotal?: string }>({
    title: 'Your bill',
  });
  const [showFirstSaveNotice, setShowFirstSaveNotice] = useState(false);

  useEffect(() => {
    document.title = SCREEN_TITLES[screen];
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    window.scrollTo?.({ top: 0, behavior: 'auto' });
    const h1 = document.querySelector<HTMLElement>('main h1, h1');
    if (h1) {
      if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
      h1.classList.add('focus:outline-none');
      h1.focus({ preventScroll: true });
    }
  }, [screen]);

  useEffect(() => {
    const handlePopState = () => {
      historyDepthRef.current = Math.max(0, historyDepthRef.current - 1);
      const parsed = screenFromPath(window.location.pathname) ?? 'landing';
      if (canRenderRef.current(parsed)) {
        setRouteNotice(null);
        setScreen(parsed);
        return;
      }
      const fallback = midFlowFallback(parsed) ?? 'landing';
      window.history.replaceState(null, '', ROUTE_PATHS[fallback]);
      setRouteNotice(null);
      setScreen(fallback);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);
  const [nanoReady, setNanoReady] = useState<boolean | null>(null);
  const [modelConfig, setModelConfig] = useState<ModelConfig | null>(null);
  const [explanations, setExplanations] = useState<
    Record<string, { text: string; inferenceSource?: 'on_device' | 'in_cloud' }>
  >({});
  const [selectedLang, setSelectedLang] = useState<LanguageCode>('en');
  const [translations, setTranslations] = useState<Partial<Record<LanguageCode, TranslatedFindings>>>({});
  const [letterTranslations, setLetterTranslations] = useState<Partial<Record<LanguageCode, TranslatedLetter>>>({});
  const letterTranslateInFlightRef = useRef<Record<string, Promise<TranslatedLetter> | undefined>>({});

  const [inputKind, setInputKind] = useState<'photo' | 'sample' | 'paste' | 'pdf' | null>(null);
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
  const [correctedAge, setCorrectedAge] = useState<number | null>(null);

  const [sending, setSending] = useState(false);
  const [thoughts, setThoughts] = useState('');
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
        void d.warmUp?.().catch(() => undefined);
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
  const contextedPrepared: Prepared | null = adjustedPrepared
    ? setContext(adjustedPrepared, contextOn, contextSex)
    : null;
  const prepared: Prepared | null =
    contextedPrepared && correctedAge !== null
      ? withAge(contextedPrepared, correctedAge)
      : contextedPrepared;

  canRenderRef.current = (target: ScreenId): boolean => {
    if (
      target === 'landing' ||
      target === 'add' ||
      target === 'share-add' ||
      target === 'profile' ||
      target === 'history'
    ) {
      return true;
    }
    if (target === 'device') {
      return preparing || photoReading || Boolean(readError) || Boolean(basePrepared);
    }
    if (target === 'consent') {
      return Boolean(prepared);
    }
    if (target === 'findings') {
      return sending || Boolean(sendError) || Boolean(result);
    }
    if (target === 'letter') {
      return Boolean(prepared && result);
    }
    if (target === 'share-covered' || target === 'share-copy' || target === 'share-restore') {
      return Boolean(shareBundle);
    }
    if (target === 'receipt') {
      return Boolean(basePrepared || photoReading || preparing || result || shareBundle || shareDocs.length > 0);
    }
    return false;
  };

  const navigate = (next: ScreenId, options?: { replace?: boolean }) => {
    setRouteNotice(null);
    setScreen(next);
    const targetPath = ROUTE_PATHS[next];
    if (typeof window === 'undefined') return;
    if (options?.replace) {
      window.history.replaceState(null, '', targetPath);
    } else if (window.location.pathname !== targetPath || window.location.search || window.location.hash) {
      window.history.pushState(null, '', targetPath);
      historyDepthRef.current += 1;
    }
  };

  const goBack = (fallback: ScreenId) => {
    if (typeof window !== 'undefined' && historyDepthRef.current > 0) {
      window.history.back();
      return;
    }
    navigate(fallback);
  };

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
      navigate('share-covered');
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
    setCorrectedAge(null);
    setSending(false);
    setSendError(null);
    setResult(null);
    setSavedRecordId(null);
    setSavedWithLock(false);
    setBillMeta({ title: 'Your bill' });
    setExplanations({});
    setSelectedLang('en');
    setTranslations({});
    setLetterTranslations({});
    letterTranslateInFlightRef.current = {};
    setLocalStepTimes({ readStatus: 'pending', coverStatus: 'pending', checkStatus: 'pending' });
  };

  const handleUnlockHistory = async (passcode: string) => {
    const k = await lockedKey(passcode, deviceStorage.getItem(HISTORY_KEY));
    const list = await loadLocked(deviceStorage, k);
    setHistoryKey(k);
    setHistoryLocked(true);
    setHistory(list);
  };

  const lockHistoryWithRecords = async (passcode: string, list: CheckRecord[]) => {
    const k = await lockedKey(passcode);
    await saveLocked(deviceStorage, list, k);
    setHistoryKey(k);
    setHistoryLocked(true);
    setHistory(list);
  };

  const handleLockHistory = async (passcode: string) => {
    await lockHistoryWithRecords(passcode, history);
  };

  const handleRemoveHistoryLock = () => {
    saveHistory(deviceStorage, history, { removeLock: true });
    setHistoryKey(null);
    setHistoryLocked(false);
  };

  const handleKeepCurrentCheck = async (passcode?: string, lockNewPasscode?: string) => {
    if (!prepared || !result || savedRecordId) return;
    const rec = makeRecord({
      title: billMeta.title,
      printedTotal: billMeta.printedTotal,
      findings: result.findings,
      letter: result.letter,
      tokenMap: prepared.tokenMap,
    });
    if (!historyLocked && lockNewPasscode !== undefined) {
      const next = addRecord(history, rec);
      await lockHistoryWithRecords(lockNewPasscode, next);
      setSavedRecordId(rec.id);
      setSavedWithLock(true);
      return;
    }
    if (historyLocked) {
      let k = historyKey;
      let baseList = history;
      if (!k) {
        if (!passcode) throw new Error('Enter your passcode to keep this check.');
        k = await lockedKey(passcode, deviceStorage.getItem(HISTORY_KEY));
        baseList = await loadLocked(deviceStorage, k);
        setHistoryKey(k);
      }
      const next = addRecord(baseList, rec);
      await saveLocked(deviceStorage, next, k);
      setHistory(next);
      setSavedRecordId(rec.id);
      setSavedWithLock(false);
      return;
    }
    const next = addRecord(history, rec);
    saveHistory(deviceStorage, next);
    setHistory(next);
    setSavedRecordId(rec.id);
    setSavedWithLock(false);
  };

  const handleDeleteHistoryOne = async (id: string) => {
    const next = removeRecord(history, id);
    if (historyLocked && historyKey) {
      await saveLocked(deviceStorage, next, historyKey);
    } else {
      saveHistory(deviceStorage, next);
    }
    setHistory(next);
    if (savedRecordId === id) setSavedRecordId(null);
  };

  const handleDeleteHistoryAll = () => {
    clearHistory(deviceStorage);
    setHistory([]);
    setHistoryKey(null);
    setHistoryLocked(false);
    setSavedRecordId(null);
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
    const defaults = sharingChoices(profile);
    setContextOn(defaults.on);
    setContextSex(defaults.sex);
    setBasePrepared(nextPrepared);
    setPreparing(false);
    setLocalStepTimes({
      readMs: measuredReadMs,
      readStatus: 'done',
      coverStatus: 'done',
      checkStatus: 'done',
    });
  };

  const startWithText = async (rawText: string, kind: 'sample' | 'paste' | 'pdf') => {
    resetRunState();
    setInputKind(kind);
    setBillMeta({ title: kind === 'paste' ? 'Pasted bill' : kind === 'pdf' ? 'Your bill (PDF)' : 'Your bill' });
    setPreparing(true);
    navigate('device');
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
    setBillMeta({ title: bill.title, printedTotal: bill.printedTotal });
    setPreparing(true);
    navigate('device');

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
    setBillMeta({ title: 'Your bill' });
    setPendingPhotoFile(file);
    setPhotoReading(true);
    navigate('device');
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
    setSending(true);
    setSendError(null);
    setResult(null);
    setSavedRecordId(null);
    setSavedWithLock(false);
    setSelectedLang('en');
    setTranslations({});
    setLetterTranslations({});
    letterTranslateInFlightRef.current = {};
    setThoughts('');
    navigate('findings');

    try {
      const d = await resolveDeps();
      const res = await runScan.send(prepared, d, setThoughts);
      setResult(res);
    } catch (e) {
      setSendError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  const openReceiptFrom = (from: ScreenId) => {
    setPrevScreen(from);
    navigate('receipt');
  };

  const openProfileFrom = (from: ScreenId) => {
    setProfileReturnScreen(from);
    navigate('profile');
  };

  const openHistoryFrom = (from: ScreenId) => {
    setHistoryReturnScreen(from);
    navigate('history');
  };

  if (screen === 'history') {
    return (
      <HistoryScreen
        records={history}
        isLocked={historyLocked}
        isUnlocked={Boolean(historyKey)}
        onUnlock={handleUnlockHistory}
        onLock={handleLockHistory}
        onRemoveLock={handleRemoveHistoryLock}
        onDeleteOne={handleDeleteHistoryOne}
        onDeleteAll={handleDeleteHistoryAll}
        onBack={() => goBack(historyReturnScreen)}
        onOpenProfile={() => openProfileFrom('history')}
      />
    );
  }

  if (screen === 'profile') {
    return (
      <ProfileScreen
        profile={profile}
        historyCount={history.length}
        historyLocked={historyLocked && !historyKey}
        onSave={persistProfile}
        onOpenHistory={() => openHistoryFrom('profile')}
        onBack={() => goBack(profileReturnScreen)}
      />
    );
  }

  if (screen === 'landing') {
    return (
      <Landing
        result={result}
        historyCount={history.length}
        historyLocked={historyLocked && !historyKey}
        onCheckBill={() => navigate('add')}
        onTrySample={() => navigate('add')}
        onTakeToAnyAi={() => navigate('share-add')}
        onOpenProfile={() => openProfileFrom('landing')}
        onOpenHistory={() => openHistoryFrom('landing')}
      />
    );
  }

  if (screen === 'add') {
    return (
      <Screen1AddBill
        nanoReady={nanoReady}
        result={result}
        routeNotice={routeNotice}
        onBack={() => goBack('landing')}
        onPickPhoto={startWithPhoto}
        onPickSample={startWithSample}
        onSubmitPaste={(text) => startWithText(text, 'paste')}
        onPdfText={(text) => startWithText(text, 'pdf')}
        readPdf={async (file) => ((await resolveDeps()).readPdf ?? (await import('./engine/pdf')).readPdf)(file)}
        onTakeToAnyAi={() => navigate('share-add')}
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
        onBack={() => goBack('add')}
        onRetryRead={pendingPhotoFile ? () => startWithPhoto(pendingPhotoFile) : undefined}
        onContinue={() => navigate('consent')}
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
          if (nextPrepared.context.ageCorrected) {
            const parsedAge = numericAge(nextPrepared.context.age);
            if (parsedAge !== undefined) setCorrectedAge(parsedAge);
          }
        }}
        onRememberSharing={() => persistProfile(setSharing(profile, contextOn, contextSex))}
        onBack={() => goBack('device')}
        onSend={runCloudSend}
        onOpenReceipt={() => openReceiptFrom('consent')}
        onOpenProfile={() => openProfileFrom('consent')}
      />
    );
  }

  if (screen === 'findings') {
    const canTranslate = !injectedDeps || Boolean(injectedDeps.translateFindings);
    return (
      <Screen4Findings
        telemetry={telemetry}
        result={result}
        sending={sending}
        thoughts={thoughts}
        sendError={sendError}
        onBackToConsent={() => {
          setSendError(null);
          goBack('consent');
        }}
        onRetry={runCloudSend}
        onSeeLetter={() => navigate('letter')}
        onOpenReceipt={() => openReceiptFrom('findings')}
        onOpenProfile={() => openProfileFrom('findings')}
        selectedLang={selectedLang}
        translations={translations}
        onChangeLang={setSelectedLang}
        onTranslateFindings={
          canTranslate
            ? async (lang) => {
                const d = await resolveDeps();
                if (!d.translateFindings || !result || !prepared) {
                  throw new Error('Translation unavailable.');
                }
                const res = await d.translateFindings(result.findings, lang, prepared.tokenMap);
                setTranslations((prev) => ({ ...prev, [lang]: res }));
                setSelectedLang(lang);
                return res;
              }
            : undefined
        }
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
    const canTranslateLetter = !injectedDeps || Boolean(injectedDeps.translateLetter);
    return (
      <Screen5Letter
        prepared={prepared}
        result={result}
        telemetry={telemetry}
        savedRecordId={savedRecordId}
        savedWithLock={savedWithLock}
        hasExistingChecks={history.length > 0}
        historyLocked={historyLocked}
        historyNeedsPasscode={historyLocked && !historyKey}
        onKeepCheck={(pass) => handleKeepCurrentCheck(pass)}
        onKeepAndLock={(newPass) => handleKeepCurrentCheck(undefined, newPass)}
        onOpenHistory={() => openHistoryFrom('letter')}
        onBack={() => goBack('findings')}
        onStartOver={() => {
          resetRunState();
          navigate('add');
        }}
        onOpenReceipt={() => openReceiptFrom('letter')}
        onOpenProfile={() => openProfileFrom('letter')}
        selectedLang={selectedLang}
        letterTranslations={letterTranslations}
        onChangeLang={setSelectedLang}
        onTranslateLetter={
          canTranslateLetter
            ? async (lang) => {
                const cached = letterTranslations[lang];
                if (cached) return cached;
                const inflightKey = `${result.letter}\n::${lang}`;
                const existing = letterTranslateInFlightRef.current[inflightKey];
                if (existing) return existing;
                const task = (async () => {
                  const d = await resolveDeps();
                  if (!d.translateLetter || !result || !prepared) {
                    throw new Error('Letter translation unavailable.');
                  }
                  const res = await d.translateLetter(result.letter, lang, prepared.tokenMap);
                  setLetterTranslations((prev) => ({ ...prev, [lang]: res }));
                  return res;
                })();
                letterTranslateInFlightRef.current[inflightKey] = task;
                try {
                  return await task;
                } finally {
                  delete letterTranslateInFlightRef.current[inflightKey];
                }
              }
            : undefined
        }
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
        routeNotice={routeNotice}
        onBack={() => goBack('landing')}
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
        onBack={() => goBack('share-add')}
        onNext={() => navigate('share-copy')}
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
        onBack={() => goBack('share-covered')}
        onHaveReply={() => navigate('share-restore')}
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
        onBack={() => goBack('share-copy')}
        onStartOver={() => {
          resetShareState();
          navigate('share-add');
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
      onBack={() => goBack(prevScreen)}
      onOpenProfile={() => openProfileFrom('receipt')}
    />
  );
}
