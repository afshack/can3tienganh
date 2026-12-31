import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, Cloud, FileText, Swords, Zap } from 'lucide-react';
import { AnalyticsView } from './components/AnalyticsView';
import { CloudAccountModal } from './components/CloudAccountModal';
import { LearnNewView, type CommitReviewPayload } from './components/LearnNewView';
import { LevelModeModal } from './components/LevelModeModal';
import { LexiconView } from './components/LexiconView';
import { CompactDesktopRail, CompactMobileDock } from './components/CompactNavBar';
import { TabSwipeStage } from './components/TabSwipeStage';
import {
  PixelHeadphonesIcon,
  PixelStudyRoomBanner,
} from './components/PixelStudyArt';
import { ReviewArenaView, type ArenaSubTab } from './components/ReviewArenaView';
import { SelectionAiLookup } from './components/SelectionAiLookup';
import { SettingsView } from './components/SettingsView';
import { NAV_ITEMS } from './components/Sidebar';
import { SpeedDuelArena } from './components/SpeedDuelArena';
import { ThptExamPracticeView } from './components/ThptExamPracticeView';
import { OnboardingTour } from './components/OnboardingTour';
import { UserGuideModal } from './components/UserGuideModal';
import { VintageBackdrop } from './components/VintageBackdrop';
import { CanvasConfetti } from './components/games/CanvasConfetti';
import { isCloudSyncConfigured } from './config';
import {
  PIN_MNEMONIC_EVENT_NAME,
  type PinMnemonicEventDetail,
} from './engine/aiTutor';
import {
  buildCloudProgressPayload,
  clearCloudSession,
  extractCloudCustomItemsList,
  extractCloudLogsList,
  extractCloudStatesList,
  fetchCloudProgress,
  isNetworkOfflineError,
  loadCloudSession,
  loadLastSyncedAt,
  loadLocalProgressUpdatedAt,
  loadLocalSettingsUpdatedAt,
  pushCloudProgress,
  recommendConflictWinner,
  saveLastSyncedAt,
  signInWithUsername,
  signUpWithUsername,
  summarizeCloudProgress,
  summarizeLocalProgress,
  touchLocalProgressUpdatedAt,
  touchLocalSettingsUpdatedAt,
  type CloudConflictState,
  type CloudProgressPayload,
  type CloudSession,
  type CloudSyncStatus,
} from './engine/cloudSync';
import {
  applyFuzzLoadBalanceAndExamCap,
  initD0,
  initS0,
  MS_PER_DAY,
  nextInterval,
  scheduleReview,
  updateGates,
} from './engine/fsrs6';
import {
  computeRetentionAnalytics,
  computeRetrievalWeightedXp,
  countOverReviewsToday,
} from './engine/gamification';
import {
  applyBossAndMasteryProgress,
  buildDailyQueue,
  filterLexiconByLevelMode,
  NEW_DRILL_REQUIRED_MODES,
} from './engine/queue';
import type {
  AppSettings,
  ErrorTag,
  HackerMode,
  LexicalItem,
  ReviewLog,
  StorageSummary,
  StudyLevelMode,
  TabId,
  UserItemState,
  VoiceAccent,
} from './types';
import { fetchDefaultLexiconBundle } from './utils/bundle';
import { playSessionFanfare, setSoundEnabled } from './utils/sound';
import { DEFAULT_APP_SETTINGS, vocabStorage } from './utils/storage';

const INITIAL_SUMMARY: StorageSummary = {
  backend: 'indexeddb',
  lexiconCount: 0,
  userStateCount: 0,
  reviewLogCount: 0,
  activeReviewCount: 0,
  dueCount: 0,
  newCount: 0,
  learningCount: 0,
  reviewCount: 0,
  leechCount: 0,
};

let startupHydrationPromise: Promise<boolean> | null = null;

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('learn');
  const [settings, setSettings] = useState<AppSettings>(() =>
    vocabStorage.loadSettings(),
  );
  const [lexicon, setLexicon] = useState<LexicalItem[]>([]);
  const [statesMap, setStatesMap] = useState<Record<string, UserItemState>>({});
  const [reviewLogs, setReviewLogs] = useState<ReviewLog[]>([]);
  const [summary, setSummary] = useState<StorageSummary>(INITIAL_SUMMARY);
  const [canUndo, setCanUndo] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isHydratingBundle, setIsHydratingBundle] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confettiTrigger, setConfettiTrigger] = useState<number>(0);
  const [bossDefeatBanner, setBossDefeatBanner] = useState<string | null>(null);
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);
  const [isTourOpen, setIsTourOpen] = useState<boolean>(false);
  const [arenaSubTabIntent, setArenaSubTabIntent] =
    useState<ArenaSubTab | null>(null);
  const [practiceSubMode, setPracticeSubMode] = useState<'duel' | 'thpt_exam'>(
    'duel',
  );

  // Cloud Sync (Firebase REST API) state
  const cloudConfigured = isCloudSyncConfigured();
  const [cloudSession, setCloudSession] = useState<CloudSession | null>(() =>
    cloudConfigured ? loadCloudSession() : null,
  );
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>(() => {
    if (!cloudConfigured || !loadCloudSession()) return 'idle';
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return 'offline';
    }
    return 'synced';
  });
  const [cloudLastSyncedAt, setCloudLastSyncedAt] = useState<number | null>(() =>
    loadLastSyncedAt(),
  );
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [cloudConflict, setCloudConflict] = useState<CloudConflictState | null>(
    null,
  );
  const [isCloudModalOpen, setIsCloudModalOpen] = useState<boolean>(false);

  const cloudSessionRef = useRef<CloudSession | null>(cloudSession);
  const settingsRef = useRef<AppSettings>(settings);
  const autoSyncTimerRef = useRef<number | null>(null);
  const pendingOfflineSyncRef = useRef<boolean>(false);
  const suppressAutoSyncRef = useRef<boolean>(false);
  const didMountSettingsRef = useRef<boolean>(false);
  const prevNonXpSettingsSnapRef = useRef<string>('');
  const startupCloudCheckDoneRef = useRef<boolean>(false);
  const commitQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    cloudSessionRef.current = cloudSession;
  }, [cloudSession]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Keep Vintage bright mode permanently (no dark class), sync Web Audio SFX toggle and local settings
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark');
    setSoundEnabled(settings.sound_enabled);
    vocabStorage.saveSettings(settings);
  }, [settings]);

  const refreshData = useCallback(async () => {
    const [items, states, logs, nextSummary, lastUndoable] = await Promise.all([
      vocabStorage.getAllLexicon(),
      vocabStorage.getAllUserStates(),
      vocabStorage.getAllReviewLogs(),
      vocabStorage.getSummary(),
      vocabStorage.getLastUndoableReview(),
    ]);

    const nextMap: Record<string, UserItemState> = {};
    for (const s of states) {
      nextMap[s.item_id] = s;
    }

    setLexicon(items);
    setStatesMap(nextMap);
    setReviewLogs(logs);
    setSummary(nextSummary);
    setCanUndo(lastUndoable !== null);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (!startupHydrationPromise) {
          startupHydrationPromise = (async () => {
            await vocabStorage.init();
            const currentLexicon = await vocabStorage.getAllLexicon();
            if (currentLexicon.length <= 20) {
              const bundle = await fetchDefaultLexiconBundle();
              if (bundle && bundle.items.length > 0) {
                await vocabStorage.syncDefaultBundleLexicon(bundle.items);
                return true;
              }
            }
            return false;
          })();
        }

        setIsHydratingBundle(true);
        await startupHydrationPromise;
        if (!active) return;

        // Immediately sync React state from IndexedDB right after hydration (no F5 needed)
        await refreshData();
      } catch (err) {
        startupHydrationPromise = null;
        if (!active) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Không thể khởi tạo kho dữ liệu cục bộ.',
        );
      } finally {
        if (active) {
          setIsHydratingBundle(false);
          setIsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [refreshData]);

  // ---------------- Cloud Sync Engine Helpers ----------------

  const applyDownloadedCloudPayload = useCallback(
    async (
      payload: CloudProgressPayload,
      opts?: { preferSettings?: 'auto' | 'cloud' | 'local' },
    ) => {
      const statesList = extractCloudStatesList(payload);
      const logsList = extractCloudLogsList(payload);
      const customItemsList = extractCloudCustomItemsList(payload);

      const merged = await vocabStorage.applyCloudProgress({
        userItemStates: statesList,
        reviewLogs: logsList,
        customItems: customItemsList,
      });

      const localSettingsTs = loadLocalSettingsUpdatedAt();
      const cloudSettingsTs =
        payload.settingsUpdatedAt ?? payload.progressUpdatedAt ?? payload.updatedAt ?? 0;
      const preferMode = opts?.preferSettings ?? 'auto';
      const useCloudSettings =
        preferMode === 'cloud'
          ? true
          : preferMode === 'local'
            ? false
            : cloudSettingsTs >= localSettingsTs;

      const cloudXp =
        typeof payload.gamification?.total_xp === 'number'
          ? Math.max(0, Math.round(payload.gamification.total_xp))
          : typeof payload.settings?.total_xp === 'number'
            ? Math.max(0, Math.round(payload.settings.total_xp))
            : 0;
      const mergedXp = Math.max(settingsRef.current.total_xp ?? 0, cloudXp);

      const mergedSettings: AppSettings = useCloudSettings
        ? {
            ...DEFAULT_APP_SETTINGS,
            ...settingsRef.current,
            ...(payload.settings ?? {}),
            total_xp: mergedXp,
            demo_seeded:
              typeof payload.gamification?.demo_seeded === 'boolean'
                ? payload.gamification.demo_seeded
                : Boolean(payload.settings?.demo_seeded),
            hasChosenLevelMode: true,
            settings_version: 2,
          }
        : {
            ...DEFAULT_APP_SETTINGS,
            ...(payload.settings ?? {}),
            ...settingsRef.current,
            total_xp: mergedXp,
            hasChosenLevelMode:
              settingsRef.current.hasChosenLevelMode ||
              Boolean(payload.settings?.hasChosenLevelMode),
            settings_version: 2,
          };

      const mergedProgressTs = Math.max(
        loadLocalProgressUpdatedAt(),
        payload.progressUpdatedAt ?? payload.updatedAt ?? 0,
      );
      const mergedSettingsTs = Math.max(localSettingsTs, cloudSettingsTs);

      suppressAutoSyncRef.current = true;
      vocabStorage.saveSettings(mergedSettings);
      const sanitizedSettings = vocabStorage.loadSettings();
      settingsRef.current = sanitizedSettings;
      setSettings(sanitizedSettings);
      if (mergedProgressTs > 0) {
        touchLocalProgressUpdatedAt(mergedProgressTs);
      }
      if (mergedSettingsTs > 0) {
        touchLocalSettingsUpdatedAt(mergedSettingsTs);
      }
      saveLastSyncedAt(mergedProgressTs || Date.now());
      setCloudLastSyncedAt(mergedProgressTs || Date.now());
      await refreshData();
      window.setTimeout(() => {
        suppressAutoSyncRef.current = false;
      }, 300);

      return {
        mergedStates: merged.mergedStates,
        mergedLogs: merged.mergedLogs,
        mergedLexicon: merged.mergedLexicon,
        mergedSettings: sanitizedSettings,
        mergedProgressTs,
        mergedSettingsTs,
      };
    },
    [refreshData],
  );

  const pushCurrentLocalToCloud = useCallback(
    async (
      targetSession?: CloudSession | null,
      overrideSettings?: AppSettings,
      opts?: {
        skipRemoteMerge?: boolean;
        kind?: 'progress' | 'settings';
        preferSettings?: 'auto' | 'cloud' | 'local';
      },
    ): Promise<boolean> => {
      const activeSession = targetSession ?? cloudSessionRef.current;
      if (!cloudConfigured || !activeSession) return false;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        pendingOfflineSyncRef.current = true;
        setCloudSyncStatus('offline');
        setCloudSyncError(null);
        return false;
      }

      setCloudSyncStatus('syncing');
      setCloudSyncError(null);
      try {
        let workingSession = activeSession;
        let finalStates: UserItemState[];
        let finalLogs: ReviewLog[];
        let finalLexicon: LexicalItem[];
        let finalSettings: AppSettings = overrideSettings ?? settingsRef.current;
        let progressUpdatedAt = loadLocalProgressUpdatedAt();
        let settingsUpdatedAt = loadLocalSettingsUpdatedAt();

        if (!opts?.skipRemoteMerge) {
          // Pull latest cloud state first and perform Per-Item Merge so neither device overwrites the other
          const remote = await fetchCloudProgress(workingSession);
          workingSession = remote.session;
          setCloudSession(workingSession);
          cloudSessionRef.current = workingSession;

          if (remote.payload) {
            const merged = await applyDownloadedCloudPayload(remote.payload, {
              preferSettings:
                opts?.preferSettings ??
                (opts?.kind === 'settings' ? 'local' : 'auto'),
            });
            finalStates = merged.mergedStates;
            finalLogs = merged.mergedLogs;
            finalLexicon = merged.mergedLexicon;
            finalSettings = overrideSettings ?? merged.mergedSettings;
            progressUpdatedAt = merged.mergedProgressTs;
            settingsUpdatedAt = merged.mergedSettingsTs;
          } else {
            const [states, logs, currentLexicon] = await Promise.all([
              vocabStorage.getAllUserStates(),
              vocabStorage.getAllReviewLogs(),
              vocabStorage.getAllLexicon(),
            ]);
            finalStates = states;
            finalLogs = logs;
            finalLexicon = currentLexicon;
          }
        } else {
          const [states, logs, currentLexicon] = await Promise.all([
            vocabStorage.getAllUserStates(),
            vocabStorage.getAllReviewLogs(),
            vocabStorage.getAllLexicon(),
          ]);
          finalStates = states;
          finalLogs = logs;
          finalLexicon = currentLexicon;
        }

        const nowMs = Date.now();
        if (opts?.kind === 'settings') {
          settingsUpdatedAt = touchLocalSettingsUpdatedAt(
            Math.max(settingsUpdatedAt, nowMs),
          );
        } else {
          progressUpdatedAt = touchLocalProgressUpdatedAt(
            Math.max(progressUpdatedAt, nowMs),
          );
        }

        const payload = buildCloudProgressPayload({
          states: finalStates,
          reviewLogs: finalLogs,
          lexicon: finalLexicon,
          settings: finalSettings,
          progressUpdatedAt: progressUpdatedAt || nowMs,
          settingsUpdatedAt: settingsUpdatedAt || progressUpdatedAt || nowMs,
        });
        const res = await pushCloudProgress(workingSession, payload);
        setCloudSession(res.session);
        cloudSessionRef.current = res.session;
        setCloudLastSyncedAt(nowMs);
        saveLastSyncedAt(nowMs);
        setCloudSyncStatus('synced');
        pendingOfflineSyncRef.current = false;
        return true;
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          pendingOfflineSyncRef.current = true;
          setCloudSyncStatus('offline');
          setCloudSyncError(null);
        } else {
          setCloudSyncStatus('error');
          setCloudSyncError(
            err instanceof Error
              ? err.message
              : 'Không thể đồng bộ dữ liệu lên đám mây.',
          );
        }
        return false;
      }
    },
    [applyDownloadedCloudPayload, cloudConfigured],
  );

  const scheduleAutoSync = useCallback(
    (delayMs: number = 2000, kind: 'progress' | 'settings' = 'progress') => {
      if (kind === 'settings') {
        touchLocalSettingsUpdatedAt();
      } else {
        touchLocalProgressUpdatedAt();
      }
      if (
        !cloudConfigured ||
        !cloudSessionRef.current ||
        cloudConflict ||
        suppressAutoSyncRef.current
      ) {
        return;
      }
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
      }
      autoSyncTimerRef.current = window.setTimeout(() => {
        autoSyncTimerRef.current = null;
        void pushCurrentLocalToCloud(cloudSessionRef.current, undefined, {
          kind,
        });
      }, delayMs);
    },
    [cloudConfigured, cloudConflict, pushCurrentLocalToCloud],
  );

  // Auto-sync on non-XP settings changes (debounced 2s) — ONLY touches settingsUpdatedAt, never progressUpdatedAt
  useEffect(() => {
    const { total_xp: _xp, ...nonXpSettings } = settings;
    const snap = JSON.stringify(nonXpSettings);
    if (!didMountSettingsRef.current) {
      didMountSettingsRef.current = true;
      prevNonXpSettingsSnapRef.current = snap;
      return;
    }
    if (snap === prevNonXpSettingsSnapRef.current) {
      return;
    }
    prevNonXpSettingsSnapRef.current = snap;
    if (suppressAutoSyncRef.current) return;
    scheduleAutoSync(2000, 'settings');
  }, [settings, scheduleAutoSync]);

  // Network online / offline resilience: queue while offline, flush when back online
  useEffect(() => {
    const handleOffline = () => {
      if (cloudSessionRef.current) {
        setCloudSyncStatus('offline');
      }
    };
    const handleOnline = () => {
      if (cloudSessionRef.current && cloudConfigured && !cloudConflict) {
        if (pendingOfflineSyncRef.current || cloudSyncStatus === 'offline') {
          void pushCurrentLocalToCloud(cloudSessionRef.current);
        }
      }
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [cloudConfigured, cloudConflict, cloudSyncStatus, pushCurrentLocalToCloud]);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
      }
    };
  }, []);

  // Silent startup sync when a saved cloud session already exists (non-destructive Per-Item Merge)
  useEffect(() => {
    if (
      startupCloudCheckDoneRef.current ||
      isLoading ||
      isHydratingBundle ||
      !cloudConfigured ||
      !cloudSession
    ) {
      return;
    }
    startupCloudCheckDoneRef.current = true;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setCloudSyncStatus('offline');
      return;
    }

    (async () => {
      setCloudSyncStatus('syncing');
      try {
        const [localStates, localLogs, remote] = await Promise.all([
          vocabStorage.getAllUserStates(),
          vocabStorage.getAllReviewLogs(),
          fetchCloudProgress(cloudSession),
        ]);
        setCloudSession(remote.session);
        cloudSessionRef.current = remote.session;

        const localSum = summarizeLocalProgress({
          states: localStates,
          reviewLogs: localLogs,
          settings: settingsRef.current,
        });
        const cloudSum = summarizeCloudProgress(remote.payload);

        if (!cloudSum.hasProgress && localSum.hasProgress) {
          await pushCurrentLocalToCloud(remote.session, undefined, {
            skipRemoteMerge: true,
          });
        } else if (remote.payload && cloudSum.hasProgress) {
          // Always perform Per-Item Merge locally so neither device loses progress, mnemonics, or custom words
          const merged = await applyDownloadedCloudPayload(remote.payload, {
            preferSettings: 'auto',
          });
          // If local device contributed newer/extra progress or logs, push the merged snapshot back
          const mergedSum = summarizeLocalProgress({
            states: merged.mergedStates,
            reviewLogs: merged.mergedLogs,
            settings: merged.mergedSettings,
            updatedAt: merged.mergedProgressTs,
          });
          const localContributed =
            localSum.hasProgress &&
            (mergedSum.studiedWordsCount > cloudSum.studiedWordsCount ||
              mergedSum.reviewLogsCount > cloudSum.reviewLogsCount ||
              mergedSum.totalXp > cloudSum.totalXp ||
              localSum.updatedAt > cloudSum.updatedAt + 1000);
          if (localContributed) {
            await pushCurrentLocalToCloud(remote.session, merged.mergedSettings, {
              skipRemoteMerge: true,
            });
          } else {
            setCloudSyncStatus('synced');
          }
        } else {
          if (cloudSum.updatedAt > 0) {
            saveLastSyncedAt(cloudSum.updatedAt);
            setCloudLastSyncedAt(cloudSum.updatedAt);
          }
          setCloudSyncStatus('synced');
        }
      } catch (err) {
        if (isNetworkOfflineError(err)) {
          setCloudSyncStatus('offline');
        } else {
          setCloudSyncStatus('error');
          setCloudSyncError(
            err instanceof Error
              ? err.message
              : 'Không thể kiểm tra đồng bộ đám mây.',
          );
        }
      }
    })();
  }, [
    isLoading,
    isHydratingBundle,
    cloudConfigured,
    cloudSession,
    applyDownloadedCloudPayload,
    pushCurrentLocalToCloud,
  ]);

  const handleCloudSignUp = async (rawUsername: string, password: string) => {
    const newSession = await signUpWithUsername(rawUsername, password);
    setCloudSession(newSession);
    cloudSessionRef.current = newSession;
    setCloudConflict(null);
    await pushCurrentLocalToCloud(newSession, undefined, {
      skipRemoteMerge: true,
    });
    setIsCloudModalOpen(false);
  };

  const handleCloudSignIn = async (rawUsername: string, password: string) => {
    const signedSession = await signInWithUsername(rawUsername, password);
    setCloudSyncStatus('syncing');
    setCloudSyncError(null);

    try {
      const [localStates, localLogs, remote] = await Promise.all([
        vocabStorage.getAllUserStates(),
        vocabStorage.getAllReviewLogs(),
        fetchCloudProgress(signedSession),
      ]);

      const activeSession = remote.session;
      const localSummary = summarizeLocalProgress({
        states: localStates,
        reviewLogs: localLogs,
        settings: settingsRef.current,
      });
      const cloudSummary = summarizeCloudProgress(remote.payload);

      // Case 1: Cloud has no data -> push local progress immediately
      if (!cloudSummary.hasProgress || !remote.payload) {
        setCloudSession(activeSession);
        cloudSessionRef.current = activeSession;
        setCloudConflict(null);
        await pushCurrentLocalToCloud(activeSession, undefined, {
          skipRemoteMerge: true,
        });
        setIsCloudModalOpen(false);
        return;
      }

      // Case 2: Fresh device (local has no progress) -> download cloud immediately (no F5)
      if (!localSummary.hasProgress) {
        await applyDownloadedCloudPayload(remote.payload, {
          preferSettings: 'cloud',
        });
        setCloudSession(activeSession);
        cloudSessionRef.current = activeSession;
        setCloudConflict(null);
        setCloudSyncStatus('synced');
        setIsCloudModalOpen(false);
        return;
      }

      // Case 3: Both local & cloud already identical -> no prompt needed
      const alreadyMatching =
        Math.abs(cloudSummary.updatedAt - localSummary.updatedAt) <= 5000 &&
        cloudSummary.reviewLogsCount === localSummary.reviewLogsCount &&
        cloudSummary.studiedWordsCount === localSummary.studiedWordsCount &&
        cloudSummary.totalXp === localSummary.totalXp;

      if (alreadyMatching) {
        setCloudSession(activeSession);
        cloudSessionRef.current = activeSession;
        setCloudLastSyncedAt(cloudSummary.updatedAt || Date.now());
        setCloudSyncStatus('synced');
        setCloudConflict(null);
        setIsCloudModalOpen(false);
        return;
      }

      // Case 4: Both local and cloud have different progress -> ask user which copy to prioritize
      setCloudConflict({
        session: activeSession,
        localSummary,
        cloudSummary,
        cloudPayload: remote.payload,
        recommended: recommendConflictWinner(localSummary, cloudSummary),
      });
      setCloudSyncStatus('idle');
    } catch (err) {
      clearCloudSession();
      setCloudSyncStatus('idle');
      throw err;
    }
  };

  const handleResolveCloudConflict = async (choice: 'cloud' | 'local') => {
    if (!cloudConflict) return;
    const { session: activeSession, cloudPayload } = cloudConflict;

    setCloudSyncStatus('syncing');
    // Always perform Per-Item Merge so neither device's unique progress, custom words, or mnemonics are lost
    const merged = await applyDownloadedCloudPayload(cloudPayload, {
      preferSettings: choice,
    });
    setCloudSession(activeSession);
    cloudSessionRef.current = activeSession;
    setCloudConflict(null);
    await pushCurrentLocalToCloud(activeSession, merged.mergedSettings, {
      skipRemoteMerge: true,
    });
    setIsCloudModalOpen(false);
  };

  const handleCloudSyncNow = async () => {
    if (!cloudSessionRef.current) return;
    await pushCurrentLocalToCloud(cloudSessionRef.current, undefined, {
      skipRemoteMerge: false,
      kind: 'progress',
    });
  };

  const handleCloudSignOut = async (clearLocalProgress: boolean) => {
    if (autoSyncTimerRef.current !== null) {
      window.clearTimeout(autoSyncTimerRef.current);
      autoSyncTimerRef.current = null;
    }
    pendingOfflineSyncRef.current = false;
    clearCloudSession();
    setCloudSession(null);
    cloudSessionRef.current = null;
    setCloudSyncStatus('idle');
    setCloudLastSyncedAt(null);
    setCloudSyncError(null);
    setCloudConflict(null);

    if (clearLocalProgress) {
      suppressAutoSyncRef.current = true;
      await vocabStorage.clearLocalProgressKeepLexicon();
      setSettings((prev) => ({
        ...prev,
        total_xp: 0,
        demo_seeded: false,
      }));
      await refreshData();
      window.setTimeout(() => {
        suppressAutoSyncRef.current = false;
      }, 300);
    }
    setIsCloudModalOpen(false);
  };

  const activeLexicon = useMemo(
    () => filterLexiconByLevelMode(lexicon, settings.studyLevelMode),
    [lexicon, settings.studyLevelMode],
  );

  const universityCount = useMemo(
    () => filterLexiconByLevelMode(lexicon, 'UNIVERSITY').length,
    [lexicon],
  );

  const hackerCount = useMemo(
    () => filterLexiconByLevelMode(lexicon, 'GOAT').length,
    [lexicon],
  );

  const levelCounts = useMemo<Record<StudyLevelMode, number>>(
    () => ({
      FOUNDATION: lexicon.length,
      UNIVERSITY: universityCount,
      GOAT: hackerCount,
    }),
    [lexicon.length, universityCount, hackerCount],
  );

  const skippedCount = Math.max(0, lexicon.length - activeLexicon.length);

  // Isolate FSRS/schedule settings so toggling Dark Mode, sound, voice accent, or AI lookup never recomputes the 2,000+ word queue & analytics
  const studyScheduleSettings = useMemo<AppSettings>(
    () => ({
      ...settingsRef.current,
      studyLevelMode: settings.studyLevelMode,
      hackerMode: settings.hackerMode ?? 'c1_to_c2',
      hackerKeepC1Phrases: settings.hackerKeepC1Phrases !== false,
      overload_override_day: settings.overload_override_day,
      daily_new_limit: settings.daily_new_limit,
      desired_retention: settings.desired_retention,
      easy_days: settings.easy_days,
      max_interval_days: settings.max_interval_days,
      exam_date: settings.exam_date,
      exam_days_remaining: settings.exam_days_remaining,
    }),
    [
      settings.studyLevelMode,
      settings.hackerMode,
      settings.hackerKeepC1Phrases,
      settings.overload_override_day,
      settings.daily_new_limit,
      settings.desired_retention,
      settings.easy_days,
      settings.max_interval_days,
      settings.exam_date,
      settings.exam_days_remaining,
    ],
  );

  const dailyQueue = useMemo(
    () =>
      buildDailyQueue({
        lexicon,
        statesMap,
        reviewLogs,
        settings: studyScheduleSettings,
      }),
    [lexicon, statesMap, reviewLogs, studyScheduleSettings],
  );

  const retentionAnalytics = useMemo(
    () =>
      computeRetentionAnalytics({
        lexicon,
        statesMap,
        reviewLogs,
        settings: studyScheduleSettings,
        studyDay: dailyQueue.studyDay,
      }),
    [lexicon, statesMap, reviewLogs, studyScheduleSettings, dailyQueue.studyDay],
  );

  const handleUpdateStudyLevelMode = (mode: StudyLevelMode) => {
    // Safe non-destructive switch: NEVER deletes B1 states or review logs
    setSettings((prev) => ({
      ...prev,
      studyLevelMode: mode,
      hasChosenLevelMode: true,
    }));
  };

  const handleUpdateHackerMode = (hackerMode: HackerMode) => {
    setSettings((prev) => ({
      ...prev,
      hackerMode,
    }));
  };

  const handleToggleHackerKeepC1Phrases = () => {
    setSettings((prev) => ({
      ...prev,
      hackerKeepC1Phrases: prev.hackerKeepC1Phrases === false,
    }));
  };

  const handleStartOnboardingTour = () => {
    setIsGuideOpen(false);
    setActiveTab('learn');
    setIsTourOpen(true);
  };

  const handleCompleteOnboardingTour = (jumpToTab?: TabId) => {
    setIsTourOpen(false);
    setSettings((prev) =>
      prev.hasCompletedOnboardingTour
        ? prev
        : {
            ...prev,
            hasCompletedOnboardingTour: true,
          },
    );
    if (jumpToTab) {
      setActiveTab(jumpToTab);
    }
  };

  const handleToggleSound = () => {
    setSettings((prev) => ({
      ...prev,
      sound_enabled: !prev.sound_enabled,
    }));
  };

  const handleToggleAiSelectionLookup = () => {
    setSettings((prev) => ({
      ...prev,
      ai_selection_lookup_enabled: prev.ai_selection_lookup_enabled === false,
    }));
  };

  const handleUpdateVoiceAccent = (accent: VoiceAccent) => {
    setSettings((prev) => ({
      ...prev,
      voice_accent: accent,
    }));
  };

  const handleUpdateDailyNewLimit = (limit: number | null) => {
    setSettings((prev) => ({
      ...prev,
      daily_new_limit: limit === null ? null : Math.max(5, Math.min(200, limit)),
      settings_version: 2,
    }));
  };

  const handleUpdateDesiredRetention = (retention: number) => {
    const clamped = Math.min(0.93, Math.max(0.85, Math.round(retention * 100) / 100));
    setSettings((prev) => ({
      ...prev,
      desired_retention: clamped,
    }));
  };

  const handleUpdateExamDate = (examDate: string | null) => {
    if (!examDate) {
      setSettings((prev) => ({
        ...prev,
        exam_date: null,
        exam_days_remaining: null,
      }));
      return;
    }
    const [y, m, d] = examDate.split('-').map(Number);
    const targetMs = new Date(y, (m || 1) - 1, d || 1, 8, 0, 0).getTime();
    const diffDays = Math.ceil((targetMs - Date.now()) / (24 * 60 * 60 * 1000));
    setSettings((prev) => ({
      ...prev,
      exam_date: examDate,
      exam_days_remaining: diffDays > 0 ? diffDays : 0,
    }));
  };

  const handleToggleEasyDay = (dayOfWeek: number) => {
    setSettings((prev) => {
      const current = prev.easy_days ?? [];
      const next = current.includes(dayOfWeek)
        ? current.filter((d) => d !== dayOfWeek)
        : [...current, dayOfWeek].sort((a, b) => a - b);
      return {
        ...prev,
        easy_days: next,
      };
    });
  };

  const handleExportJson = async (): Promise<string> => {
    return vocabStorage.exportFullProgressJson(settings);
  };

  const handleExportLexiconBundle = async (): Promise<{
    json: string;
    count: number;
  }> => {
    return vocabStorage.exportLexiconBundleJson();
  };

  const handleResyncDefaultBundle = async (): Promise<{
    synced: boolean;
    total: number;
    added: number;
    updated: number;
    preservedProgress: boolean;
    source?: 'local' | 'remote';
  }> => {
    setIsHydratingBundle(true);
    try {
      const bundle = await fetchDefaultLexiconBundle();
      if (!bundle || bundle.items.length === 0) {
        return {
          synced: false,
          total: lexicon.length,
          added: 0,
          updated: 0,
          preservedProgress: true,
        };
      }
      const res = await vocabStorage.syncDefaultBundleLexicon(bundle.items);
      await refreshData();
      return {
        synced: true,
        ...res,
        source: bundle.source,
      };
    } finally {
      setIsHydratingBundle(false);
    }
  };

  const handleImportJson = async (rawJson: string) => {
    const res = await vocabStorage.importFullProgressJson(rawJson);
    if (res.restoredSettings) {
      setSettings((prev) => ({
        ...prev,
        ...res.restoredSettings,
        settings_version: 2,
      }));
    }
    await refreshData();
    scheduleAutoSync(2000);
    return res;
  };

  const handleSeedDemo = async () => {
    const res = await vocabStorage.seedDemoProgress(
      dailyQueue.studyDay,
      settings.total_xp,
    );
    setSettings((prev) => ({
      ...prev,
      total_xp: res.demoXp,
      demo_seeded: true,
    }));
    await refreshData();
    scheduleAutoSync(2000);
    return res;
  };

  const handleClearDemo = async () => {
    const res = await vocabStorage.clearDemoProgress();
    setSettings((prev) => ({
      ...prev,
      total_xp: res.restoredXp,
      demo_seeded: false,
    }));
    await refreshData();
    scheduleAutoSync(2000);
    return res;
  };

  const handleOverrideOverload = () => {
    setSettings((prev) => ({
      ...prev,
      overload_override_day: dailyQueue.studyDay,
    }));
  };

  const handleAwardRetryXp = (xpDelta: number) => {
    setSettings((prev) => ({
      ...prev,
      total_xp: Math.max(0, prev.total_xp + xpDelta),
    }));
  };

  const handleOpenNewDrill = () => {
    setArenaSubTabIntent('new_drill');
    setActiveTab('arena');
  };

  const handleCommitGameReview = (payload: CommitReviewPayload): Promise<void> => {
    const run = async () => {
      // Read the freshest UserItemState and ReviewLogs directly from IndexedDB to prevent stale-closure overwrites
      const [dbState, latestLogs] = await Promise.all([
        vocabStorage.getUserState(payload.item.item_id),
        vocabStorage.getAllReviewLogs(),
      ]);
      const currentState = dbState ?? statesMap[payload.item.item_id];
      if (!currentState) return;

      const activeSettings = settingsRef.current;
      const nowMs = Date.now();
      const elapsedDays =
        currentState.last_review !== null
          ? Math.max(0, (nowMs - currentState.last_review) / MS_PER_DAY)
          : 0;

      const inferredErrorTag: ErrorTag | undefined = !payload.outcome.isCorrect
        ? (payload.outcome.errorTag ??
          (payload.gameMode === 'G2' || payload.gameMode === 'G4'
            ? 'SPELLING_AUDIO'
            : payload.gameMode === 'G6' || payload.gameMode === 'G8'
              ? 'PREPOSITION_COLLOCATION'
              : payload.gameMode === 'G7'
                ? 'SEMANTIC_CONFUSION'
                : 'OTHER'))
        : undefined;

      // Determine whether this review is in Tier 1 (learn_new or non-graduating new_drill)
      const prevDrillCompleted = currentState.drillModesCompleted ?? [];
      const nextDrillCompleted =
        payload.sourceStage === 'new_drill' &&
        payload.outcome.isCorrect &&
        !prevDrillCompleted.includes(payload.gameMode)
          ? [...prevDrillCompleted, payload.gameMode]
          : prevDrillCompleted;
      const isGraduatingFromNewDrill =
        payload.sourceStage === 'new_drill' &&
        payload.outcome.isCorrect &&
        nextDrillCompleted.length >= NEW_DRILL_REQUIRED_MODES;
      const isPreGraduationTier1 =
        payload.sourceStage === 'learn_new' ||
        (payload.sourceStage === 'new_drill' && !isGraduatingFromNewDrill);

      let baseNextState: UserItemState;
      let retrievabilityAtReview = 1;
      let effectiveScheduledDays = 0;

      if (isPreGraduationTier1) {
        // Tier 1 (learn_new or in-progress new_drill): NEVER invoke scheduleReview so stability/difficulty
        // stay cleanly unmutated until the learner graduates all 3 distinct G modes.
        const updatedGates = updateGates(
          currentState.gates,
          payload.outcome.gate,
          payload.outcome.grade,
          nowMs,
          elapsedDays,
          payload.outcome.hintLevel,
        );
        baseNextState = {
          ...currentState,
          state: 'LEARNING',
          stability: currentState.stability,
          difficulty: currentState.difficulty,
          reps: currentState.reps + 1,
          scheduled_days: 0,
          elapsed_days: elapsedDays,
          last_review: nowMs,
          due: nowMs + 10 * 60 * 1000,
          learning_step: currentState.learning_step,
          gates: updatedGates,
          inNewDrillQueue: true,
          drillModesCompleted:
            payload.sourceStage === 'learn_new'
              ? currentState.inNewDrillQueue
                ? prevDrillCompleted
                : []
              : nextDrillCompleted,
          updated_at: nowMs,
        };
        retrievabilityAtReview = 1;
        effectiveScheduledDays = 0;
      } else if (isGraduatingFromNewDrill) {
        // Graduating from Luyện Sâu (3/3 distinct G modes) -> Tier 2 REVIEW:
        // Initialize clean FSRS-6 S0/D0 and apply full Exam Countdown Cap + Easy Days + Fuzz/Load Balance.
        const updatedGates = updateGates(
          currentState.gates,
          payload.outcome.gate,
          payload.outcome.grade,
          nowMs,
          elapsedDays,
          payload.outcome.hintLevel,
        );
        const gradS = Math.max(initS0(3), currentState.stability || 0);
        const gradD =
          currentState.difficulty > 0 ? currentState.difficulty : initD0(3);
        const rawGradDays = nextInterval(
          gradS,
          activeSettings.desired_retention,
          activeSettings.max_interval_days,
        );
        const gradFuzz = applyFuzzLoadBalanceAndExamCap(rawGradDays, {
          enableFuzz: true,
          maxInterval: activeSettings.max_interval_days,
          examDaysRemaining: activeSettings.exam_days_remaining,
          easyDays: activeSettings.easy_days,
          nowMs,
        });
        const gradDays = Math.max(1, gradFuzz.intervalDays);

        baseNextState = {
          ...currentState,
          state: 'REVIEW',
          learning_step: 0,
          stability: gradS,
          difficulty: gradD,
          reps: currentState.reps + 1,
          scheduled_days: gradDays,
          elapsed_days: elapsedDays,
          last_review: nowMs,
          due: nowMs + gradDays * MS_PER_DAY,
          gates: updatedGates,
          inNewDrillQueue: false,
          drillModesCompleted: nextDrillCompleted,
          graduatedTodayDay: dailyQueue.studyDay,
          updated_at: nowMs,
        };
        retrievabilityAtReview = 1;
        effectiveScheduledDays = gradDays;
      } else {
        const scheduled = scheduleReview(currentState, payload.outcome.grade, {
          nowMs,
          desiredRetention: activeSettings.desired_retention,
          maxInterval: activeSettings.max_interval_days,
          examDaysRemaining: activeSettings.exam_days_remaining,
          easyDays: activeSettings.easy_days,
          learningStepsMinutes: payload.learningStepsMinutes ?? [10, 30],
          gate: payload.outcome.gate,
          hintLevel: payload.outcome.hintLevel,
        });
        baseNextState = scheduled.nextState;
        retrievabilityAtReview = scheduled.retrievabilityAtReview;
        effectiveScheduledDays = scheduled.scheduledDays;
      }

      const bossResult = applyBossAndMasteryProgress({
        item: payload.item,
        prevState: currentState,
        nextState: baseNextState,
        grade: payload.outcome.grade,
        errorTag: inferredErrorTag,
        reviewLogs: latestLogs,
        studyDay: dailyQueue.studyDay,
        nowMs,
      });

      // Retrieval-Weighted Anti-Grind XP (no X2 boost, caps over-reviewed R > 0.95 cards)
      const overReviewCountToday = countOverReviewsToday(
        latestLogs,
        dailyQueue.studyDay,
      );
      const weightedXp = computeRetrievalWeightedXp({
        gameMode: payload.gameMode,
        elapsedDays: baseNextState.elapsed_days,
        grade: payload.outcome.grade,
        retrievabilityAtReview,
        prevCardState: currentState.state,
        overReviewCountToday,
      });

      let nextState: UserItemState = {
        ...bossResult.updatedState,
        last_game_mode: payload.gameMode,
        last_stimulus_variant: payload.stimulusVariant,
        last_cloze_domain:
          payload.outcome.clozeDomain ?? currentState.last_cloze_domain ?? null,
        introduced_study_day:
          currentState.introduced_study_day ?? dailyQueue.studyDay,
        inNewDrillQueue:
          isPreGraduationTier1
            ? true
            : isGraduatingFromNewDrill
              ? false
              : Boolean(currentState.inNewDrillQueue),
        drillModesCompleted:
          payload.sourceStage === 'learn_new'
            ? currentState.inNewDrillQueue
              ? prevDrillCompleted
              : []
            : payload.sourceStage === 'new_drill'
              ? nextDrillCompleted
              : (currentState.drillModesCompleted ?? []),
        graduatedTodayDay: isGraduatingFromNewDrill
          ? dailyQueue.studyDay
          : currentState.graduatedTodayDay,
      };

      if (payload.sourceStage === 'fluency_loop') {
        // Protect FSRS-6 schedule when practicing learned cards early (before due_at)
        const isEarlyPractice = currentState.due > nowMs;
        if (isEarlyPractice) {
          if (payload.outcome.isCorrect) {
            // Do NOT artificially inflate S or push back due date
            nextState = {
              ...nextState,
              state: currentState.state,
              stability: currentState.stability,
              difficulty: currentState.difficulty,
              scheduled_days: currentState.scheduled_days,
              elapsed_days: currentState.elapsed_days,
              due: currentState.due,
              last_review: currentState.last_review,
              learning_step: currentState.learning_step,
              lapses: currentState.lapses,
              reps: currentState.reps + 1,
              updated_at: nowMs,
            };
            effectiveScheduledDays = currentState.scheduled_days;
          } else {
            // On miss during early fluency: keep schedule intact, gently trim Leech confidence if applicable
            const isLeechCard = Boolean(
              currentState.is_leech || currentState.boss_active,
            );
            const adjustedStability = isLeechCard
              ? Math.max(1, Number((currentState.stability * 0.85).toFixed(2)))
              : currentState.stability;
            const adjustedDifficulty = isLeechCard
              ? Math.min(10, Number((currentState.difficulty + 0.2).toFixed(2)))
              : currentState.difficulty;

            nextState = {
              ...nextState,
              state: currentState.state,
              stability: adjustedStability,
              difficulty: adjustedDifficulty,
              scheduled_days: currentState.scheduled_days,
              elapsed_days: currentState.elapsed_days,
              due: currentState.due,
              last_review: currentState.last_review,
              learning_step: currentState.learning_step,
              lapses: currentState.lapses,
              is_leech: currentState.is_leech,
              leech_count: currentState.leech_count,
              boss_active: currentState.boss_active,
              boss_hp: currentState.boss_hp,
              updated_at: nowMs,
            };
            effectiveScheduledDays = currentState.scheduled_days;
          }
        }
      }

      const totalXpDelta =
        payload.sourceStage === 'fluency_loop'
          ? payload.outcome.isCorrect
            ? Math.max(weightedXp.xp, payload.xpDelta) + bossResult.bonusXp
            : 0
          : weightedXp.xp + bossResult.bonusXp;

      const logEntry: ReviewLog = {
        log_id: `rev_${nowMs}_${Math.random().toString(36).slice(2, 8)}`,
        item_id: payload.item.item_id,
        timestamp: nowMs,
        entry_type: 'REVIEW',
        voided: false,
        game_mode: payload.gameMode,
        xp_delta: totalXpDelta,
        is_retry: payload.isRetry,
        grade: payload.outcome.grade,
        mode: payload.outcome.mode,
        gate: payload.outcome.gate,
        user_answer: payload.outcome.userAnswer,
        match_type: payload.outcome.matchType,
        hint_level: payload.outcome.hintLevel,
        latency_ms: payload.outcome.latencyMs,
        used_slow_audio: payload.outcome.usedSlowAudio,
        error_tag: inferredErrorTag,
        confused_with_id: payload.outcome.confusedWithId,
        boss_defeated: bossResult.bossDefeated,
        retrievability_at_review: retrievabilityAtReview,
        scheduled_days: effectiveScheduledDays,
        prev_state: currentState,
        next_state: nextState,
      };

      await vocabStorage.commitReview(logEntry);

      if (bossResult.twinsToBury.length > 0 && bossResult.buryUntilDay) {
        await vocabStorage.buryConfusionTwins(
          bossResult.twinsToBury,
          bossResult.buryUntilDay,
          nowMs,
        );
      }

      if (totalXpDelta !== 0) {
        setSettings((prev) => ({
          ...prev,
          total_xp: Math.max(0, prev.total_xp + totalXpDelta),
        }));
      }

      if (bossResult.bossDefeated) {
        setConfettiTrigger((c) => c + 1);
        playSessionFanfare();
        setBossDefeatBanner(
          `Hạ gục Boss Truy Nã Leech "${payload.item.term}" · Nhận +50 XP Bứt phá!`,
        );
        window.setTimeout(() => setBossDefeatBanner(null), 5500);
      }

      await refreshData();
      scheduleAutoSync(2000, 'progress');
    };

    const nextInQueue = commitQueueRef.current.then(run, run);
    commitQueueRef.current = nextInQueue;
    return nextInQueue;
  };

  const handleMarkKnownFastTrack = async (itemId: string) => {
    const log = await vocabStorage.markKnownFastTrack(
      itemId,
      dailyQueue.studyDay,
    );
    if (log && (log.xp_delta ?? 0) > 0) {
      setSettings((prev) => ({
        ...prev,
        total_xp: prev.total_xp + (log.xp_delta ?? 0),
      }));
    }
    await refreshData();
    scheduleAutoSync(2000);
  };

  const handleUndoLast = async (): Promise<ReviewLog | null> => {
    const undone = await vocabStorage.undoLastReview();
    if (undone && undone.xp_delta) {
      setSettings((prev) => ({
        ...prev,
        total_xp: Math.max(0, prev.total_xp + (undone.xp_delta ?? 0)),
      }));
    }
    await refreshData();
    scheduleAutoSync(2000);
    return undone;
  };

  const handleResetDb = async () => {
    await vocabStorage.resetAllData();
    setSettings((prev) => ({
      ...DEFAULT_APP_SETTINGS,
      theme: prev.theme,
      voice_accent: prev.voice_accent,
      sound_enabled: prev.sound_enabled,
    }));
    await refreshData();
    scheduleAutoSync(2000);
  };

  const handleImportReplace = async (items: LexicalItem[]) => {
    await vocabStorage.importLexiconReplace(items);
    await refreshData();
  };

  const handleImportMerge = async (items: LexicalItem[]) => {
    await vocabStorage.importLexiconMerge(items);
    await refreshData();
  };

  const handleSaveItemMeta = useCallback(
    async (
      itemId: string,
      patch: { mnemonic?: string; customMnemonic?: string; suspended?: boolean },
    ) => {
      await vocabStorage.updateUserItemMeta(itemId, patch);
      await refreshData();
      scheduleAutoSync(2000);
    },
    [refreshData, scheduleAutoSync],
  );

  const handleSaveMnemonic = useCallback(
    async (itemId: string, mnemonic: string) => {
      await handleSaveItemMeta(itemId, {
        mnemonic,
        customMnemonic: mnemonic,
      });
    },
    [handleSaveItemMeta],
  );

  const handleAddCustomLexicalItem = useCallback(
    async (item: LexicalItem): Promise<{ added: boolean; item: LexicalItem }> => {
      const res = await vocabStorage.addCustomLexicalItem(
        item,
        dailyQueue.studyDay,
      );
      await refreshData();
      scheduleAutoSync(2000);
      return { added: res.added, item: res.item };
    },
    [dailyQueue.studyDay, refreshData, scheduleAutoSync],
  );

  // Global listener so any minigame / explanation box can pin AI mnemonics directly
  useEffect(() => {
    const onPinMnemonic = (ev: Event) => {
      const detail = (ev as CustomEvent<PinMnemonicEventDetail>).detail;
      if (!detail || !detail.itemId) return;
      void handleSaveMnemonic(detail.itemId, detail.customMnemonic);
    };
    window.addEventListener(PIN_MNEMONIC_EVENT_NAME, onPinMnemonic);
    return () => {
      window.removeEventListener(PIN_MNEMONIC_EVENT_NAME, onPinMnemonic);
    };
  }, [handleSaveMnemonic]);

  const handleEnrollArenaWordToFsrs = async (item: LexicalItem) => {
    await handleCommitGameReview({
      item,
      gameMode: 'G1',
      stimulusVariant: 'meaning',
      xpDelta: 0,
      isRetry: false,
      sourceStage: 'learn_new',
      outcome: {
        grade: 1,
        isCorrect: false,
        mode: 'MCQ_BASIC',
        gate: 'F1',
        userAnswer: '',
        matchType: 'WRONG',
        hintLevel: 0,
        latencyMs: 0,
        usedSlowAudio: false,
        errorTag: 'OTHER',
      },
    });
  };

  const normalizeVocabLookupKey = useCallback(
    (raw: string): string =>
      raw
        .trim()
        .toLowerCase()
        .replace(/[“”"'`’‘]/g, '')
        .replace(/[.,!?;:]+$/g, '')
        .replace(/\s+/g, ' '),
    [],
  );

  const thptVocabLookupIndex = useMemo(() => {
    const byTerm = new Map<string, LexicalItem>();
    const byStt = new Map<number, LexicalItem>();
    const byId = new Map<string, LexicalItem>();

    for (const item of lexicon) {
      byId.set(item.item_id, item);
      if (typeof item.stt === 'number' && Number.isFinite(item.stt)) {
        byStt.set(item.stt, item);
      }
      const mainKey = normalizeVocabLookupKey(item.term);
      if (mainKey && !byTerm.has(mainKey)) {
        byTerm.set(mainKey, item);
      }
    }

    for (const item of lexicon) {
      for (const form of item.accepted_forms ?? []) {
        const key = normalizeVocabLookupKey(form);
        if (key && !byTerm.has(key)) {
          byTerm.set(key, item);
        }
      }
    }

    return { byTerm, byStt, byId };
  }, [lexicon, normalizeVocabLookupKey]);

  const lookupVocabFsrsStatus = useCallback(
    (
      term: string,
      stt?: number,
    ): { cardId: string; status: 'NEW' | 'IN_FSRS' } | null => {
      const normalized = normalizeVocabLookupKey(term);
      let matched = normalized
        ? thptVocabLookupIndex.byTerm.get(normalized)
        : undefined;

      if (!matched && typeof stt === 'number' && Number.isFinite(stt)) {
        const bySttItem = thptVocabLookupIndex.byStt.get(stt);
        if (bySttItem) {
          if (!normalized) {
            matched = bySttItem;
          } else {
            const candidateTokens = [
              bySttItem.term,
              ...(bySttItem.accepted_forms ?? []),
            ]
              .map((t) => normalizeVocabLookupKey(t))
              .join(' ');
            const hasOverlap = normalized
              .split(' ')
              .filter((w) => w.length >= 3)
              .some((w) => candidateTokens.includes(w));
            if (hasOverlap) {
              matched = bySttItem;
            }
          }
        }
      }

      if (!matched) return null;
      const currentState = statesMap[matched.item_id];
      const status: 'NEW' | 'IN_FSRS' =
        !currentState || currentState.state === 'NEW' ? 'NEW' : 'IN_FSRS';
      return { cardId: matched.item_id, status };
    },
    [normalizeVocabLookupKey, thptVocabLookupIndex, statesMap],
  );

  const handleAddWordsToFsrs = useCallback(
    async (cardIds: string[]): Promise<number> => {
      const uniqueIds = Array.from(new Set(cardIds.filter(Boolean)));
      let addedCount = 0;

      for (const cardId of uniqueIds) {
        const item = thptVocabLookupIndex.byId.get(cardId);
        if (!item) continue;

        // Re-verify directly against IndexedDB so existing FSRS metrics are NEVER overwritten
        const dbState = await vocabStorage.getUserState(cardId);
        const currentState = dbState ?? statesMap[cardId];
        if (!currentState || currentState.state !== 'NEW') {
          continue;
        }

        await handleEnrollArenaWordToFsrs(item);
        addedCount += 1;
      }

      return addedCount;
    },
    [thptVocabLookupIndex, statesMap],
  );

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab);

  const totalArenaDueCount =
    dailyQueue.totalRelearningCount +
    dailyQueue.totalDueCount +
    dailyQueue.pendingNewDrillCount;

  return (
    <div className="relative flex min-h-screen bg-transparent text-[#2C1A0E]">
      {/* Fixed Dark Walnut Wood Tabletop Background */}
      <VintageBackdrop />

      {/* Desktop / Tablet Slim Collapsible Bookmark-Key Rail */}
      <CompactDesktopRail
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        remainingNewToday={dailyQueue.remainingNewToday}
        totalArenaDueCount={totalArenaDueCount}
        lexiconCount={activeLexicon.length}
      />

      {/* Right Workspace Column */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Mobile Header — Cozy Wood & 3D Brass Pixel Frame */}
        <header className="vintage-wood-rail sticky top-0 z-30 border-b-2 border-[#2A1810] px-2.5 shadow-[0_4px_0_rgba(18,9,5,0.55)] lg:hidden">
          <div className="flex h-14 items-center justify-between gap-1.5">
            {/* Brand Plaque: √3 CĂN 3 STUDY */}
            <div className="flex shrink-0 items-center gap-1.5 rounded-[7px] border-2 border-[#2A1810] bg-gradient-to-b from-[#5E3A26] to-[#3B2316] px-1.5 py-1 shadow-[inset_0_1px_0_rgba(255,227,138,0.34),0_2px_0_#1D1009]">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] border border-[#2A1810] bg-gradient-to-b from-[#FFE38A] via-[#F2B84B] to-[#C77B23] font-mono text-[11px] font-black text-[#2A1810] shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]">
                √3
              </span>
              <span className="py-[1px] text-[10.5px] leading-[1.35] font-black tracking-[0.02em] whitespace-nowrap text-[#FFE38A] uppercase drop-shadow-[0_1px_0_#2A1810] sm:text-[12px]">
                CĂN 3 STUDY
              </span>
            </div>

            {/* Account Status Pill with Glowing Emerald Dot */}
            <button
              type="button"
              onClick={() => setIsCloudModalOpen(true)}
              aria-label={
                cloudSession
                  ? `Tài khoản đám mây ${cloudSession.username}`
                  : 'Lưu mây / Đăng nhập'
              }
              className="tactile-press inline-flex h-8 max-w-[138px] min-w-0 items-center gap-1.5 rounded-[7px] border-2 border-[#2A1810] bg-[#24150D] px-2 text-[10.5px] font-bold whitespace-nowrap text-[#F6E8D5] shadow-[inset_0_2px_0_rgba(0,0,0,0.45),0_2px_0_#6B472B] hover:border-[#C98A3B] focus-visible:outline-2 focus-visible:outline-[#F8C954]"
            >
              {cloudSession ? (
                <>
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 shrink-0 rounded-full border border-[#14331A] ${
                      cloudSyncStatus === 'synced'
                        ? 'bg-[#39D353] shadow-[0_0_8px_rgba(57,211,83,0.9)]'
                        : cloudSyncStatus === 'syncing'
                          ? 'bg-[#F2B84B] shadow-[0_0_6px_rgba(242,184,75,0.8)]'
                          : cloudSyncStatus === 'offline'
                            ? 'bg-[#D98236]'
                            : 'bg-[#D95B38]'
                    }`}
                  />
                  <span className="truncate font-mono text-[10.5px] font-extrabold uppercase tracking-tight">
                    @{cloudSession.username}
                  </span>
                </>
              ) : (
                <>
                  <Cloud className="h-3.5 w-3.5 shrink-0 text-[#F2B84B]" />
                  <span className="py-[1px] leading-[1.35] whitespace-nowrap">Lưu mây</span>
                </>
              )}
            </button>

            {/* Two 3D Square Wood & Brass Buttons: Headphones + ? */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleSound}
                aria-label={
                  settings.sound_enabled
                    ? 'Tắt âm thanh hiệu ứng'
                    : 'Bật âm thanh hiệu ứng'
                }
                className={`tactile-press relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border-2 border-[#2A1810] bg-gradient-to-b from-[#6B432C] to-[#472A1A] shadow-[inset_0_2px_0_rgba(255,227,138,0.28),0_2px_0_#1D1009] hover:border-[#F2B84B] focus-visible:outline-2 focus-visible:outline-[#F8C954] ${
                  settings.sound_enabled ? '' : 'opacity-55'
                }`}
              >
                <PixelHeadphonesIcon size={18} title="" />
                {!settings.sound_enabled && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-1 top-1/2 h-[2px] -rotate-45 bg-[#D95B38] shadow-[0_1px_0_#2A1810]"
                  />
                )}
              </button>

              <button
                type="button"
                data-tour="btn-guide"
                onClick={() => setIsGuideOpen(true)}
                aria-label="Mở hướng dẫn sử dụng"
                className="tactile-press flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border-2 border-[#2A1810] bg-gradient-to-b from-[#6B432C] to-[#472A1A] text-sm font-black text-[#FFE38A] shadow-[inset_0_2px_0_rgba(255,227,138,0.28),0_2px_0_#1D1009] drop-shadow-[0_1px_0_#2A1810] hover:border-[#F2B84B] focus-visible:outline-2 focus-visible:outline-[#F8C954]"
              >
                ?
              </button>
            </div>
          </div>
        </header>

        {/* Desktop Top Utility Header — Cozy Wood & 3D Brass */}
        <header className="sticky top-0 z-20 hidden h-16 items-center justify-between border-b-2 border-[#2A1810] bg-gradient-to-b from-[#4B2F20] via-[#3A2317] to-[#2B1A11] px-8 shadow-[0_4px_0_rgba(18,9,5,0.52),inset_0_2px_0_rgba(255,227,138,0.16)] lg:flex">
          <div className="flex min-w-0 items-center gap-3">
            <span className="py-0.5 text-[16px] leading-[1.35] font-black tracking-[0.03em] whitespace-nowrap text-[#FFE38A] uppercase drop-shadow-[0_2px_0_#2A1810]">
              {activeNavMeta?.label ?? 'Căn 3 Study'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-[7px] border-2 border-[#2A1810] bg-[#24150D] px-2.5 py-1.5 font-mono text-xs font-extrabold text-[#FFE38A] tabular-nums shadow-[inset_0_2px_0_rgba(0,0,0,0.48),0_2px_0_#6B472B]">
              <Zap className="h-3.5 w-3.5 text-[#F2B84B]" />
              <span>{settings.total_xp.toLocaleString('vi-VN')} XP</span>
            </span>

            <button
              type="button"
              onClick={() => setIsCloudModalOpen(true)}
              aria-label={
                cloudSession
                  ? `Tài khoản ${cloudSession.username}`
                  : 'Lưu mây / Đăng nhập'
              }
              title={
                !cloudConfigured
                  ? 'Chưa cấu hình máy chủ đồng bộ'
                  : cloudSession
                    ? `@${cloudSession.username} · ${
                        cloudSyncStatus === 'synced'
                          ? 'Đã đồng bộ'
                          : cloudSyncStatus === 'syncing'
                            ? 'Đang đồng bộ'
                            : cloudSyncStatus === 'offline'
                              ? 'Ngoại tuyến'
                              : 'Lỗi đồng bộ'
                      }`
                    : 'Lưu mây / Đăng nhập'
              }
              className="tactile-press inline-flex h-9 items-center gap-2 rounded-[7px] border-2 border-[#2A1810] bg-[#24150D] px-3 text-xs font-bold whitespace-nowrap text-[#F6E8D5] shadow-[inset_0_2px_0_rgba(0,0,0,0.48),0_2px_0_#6B472B] hover:border-[#C98A3B] focus-visible:outline-2 focus-visible:outline-[#F8C954]"
            >
              {cloudSession ? (
                <>
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 shrink-0 rounded-full border border-[#14331A] ${
                      cloudSyncStatus === 'synced'
                        ? 'bg-[#39D353] shadow-[0_0_8px_rgba(57,211,83,0.9)]'
                        : cloudSyncStatus === 'syncing'
                          ? 'bg-[#F2B84B] shadow-[0_0_6px_rgba(242,184,75,0.8)]'
                          : cloudSyncStatus === 'offline'
                            ? 'bg-[#D98236]'
                            : 'bg-[#D95B38]'
                    }`}
                  />
                  <span className="font-mono font-extrabold uppercase tracking-tight">
                    @{cloudSession.username}
                  </span>
                </>
              ) : (
                <>
                  <Cloud className="h-3.5 w-3.5 text-[#F2B84B]" />
                  <span>Lưu mây</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              title={settings.sound_enabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
              aria-label={
                settings.sound_enabled
                  ? 'Tắt âm thanh hiệu ứng'
                  : 'Bật âm thanh hiệu ứng'
              }
              className={`tactile-press relative flex h-9 w-9 items-center justify-center rounded-[7px] border-2 border-[#2A1810] bg-gradient-to-b from-[#6B432C] to-[#472A1A] shadow-[inset_0_2px_0_rgba(255,227,138,0.28),0_3px_0_#1D1009] hover:border-[#F2B84B] focus-visible:outline-2 focus-visible:outline-[#F8C954] ${
                settings.sound_enabled ? '' : 'opacity-55'
              }`}
            >
              <PixelHeadphonesIcon size={20} title="" />
              {!settings.sound_enabled && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-1 top-1/2 h-[2px] -rotate-45 bg-[#D95B38] shadow-[0_1px_0_#2A1810]"
                />
              )}
            </button>

            <button
              type="button"
              data-tour="btn-guide"
              onClick={() => setIsGuideOpen(true)}
              title="Hướng dẫn sử dụng"
              aria-label="Mở hướng dẫn sử dụng"
              className="tactile-press flex h-9 w-9 items-center justify-center rounded-[7px] border-2 border-[#2A1810] bg-gradient-to-b from-[#6B432C] to-[#472A1A] text-base font-black text-[#FFE38A] shadow-[inset_0_2px_0_rgba(255,227,138,0.28),0_3px_0_#1D1009] drop-shadow-[0_1px_0_#2A1810] hover:border-[#F2B84B] focus-visible:outline-2 focus-visible:outline-[#F8C954]"
            >
              ?
            </button>
          </div>
        </header>

        {/* Global App-Wide Attic Pixel Study Room Backdrop Banner (z-0, pointer-events-none) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-14 z-0 h-[230px] overflow-hidden sm:h-[280px] lg:top-16 lg:h-[310px]"
        >
          <PixelStudyRoomBanner
            title=""
            showFade
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full opacity-[0.86]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#2B1B14]/20 via-transparent to-[#2B1B14]" />
        </div>

        {/* Main Viewport */}
        <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-7 lg:pb-10">
          {isHydratingBundle && (
            <div
              role="status"
              aria-live="polite"
              className="glass-panel mb-5 overflow-hidden rounded-3xl px-5 py-3.5"
            >
              <div className="flex items-center justify-between gap-3 text-xs font-semibold text-[#4A2E1B]">
                <span>Đang đồng bộ kho từ vựng Căn 3 Study Group...</span>
                <span className="font-mono text-[11px] text-[#8B6544]">
                  IndexedDB Offline
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5D1B0]/65">
                <div className="glass-progress-fill h-full w-2/3 rounded-full" />
              </div>
            </div>
          )}

          {errorMsg ? (
            <div className="rounded-2xl border border-[#C97A6B] bg-[#F8E5DF] p-5 text-sm font-medium text-[#7A271B]">
              {errorMsg}
            </div>
          ) : isLoading ? (
            <div className="space-y-4">
              <div className="h-32 animate-pulse rounded-2xl border border-[#6D4C32]/50 bg-[#3B2518]/80" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-24 animate-pulse rounded-2xl border border-[#6D4C32]/40 bg-[#3B2518]/70"
                  />
                ))}
              </div>
            </div>
          ) : (
            <TabSwipeStage
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              disabled={isCloudModalOpen || isGuideOpen || isTourOpen}
            >
              {activeTab === 'learn' ? (
                <LearnNewView
                  lexicon={activeLexicon}
                  allLexicon={lexicon}
                  levelCounts={levelCounts}
                  skippedCount={skippedCount}
                  statesMap={statesMap}
                  dailyQueue={dailyQueue}
                  settings={settings}
                  onCommitReview={handleCommitGameReview}
                  onMarkKnownFastTrack={handleMarkKnownFastTrack}
                  onUpdateDailyNewLimit={handleUpdateDailyNewLimit}
                  onUpdateStudyLevelMode={handleUpdateStudyLevelMode}
                  onUpdateHackerMode={handleUpdateHackerMode}
                  onToggleHackerKeepC1Phrases={handleToggleHackerKeepC1Phrases}
                  onAwardRetryXp={handleAwardRetryXp}
                  onSaveItemMeta={handleSaveItemMeta}
                  onNavigate={setActiveTab}
                  onOpenNewDrill={handleOpenNewDrill}
                />
              ) : activeTab === 'arena' ? (
                <ReviewArenaView
                  lexicon={activeLexicon}
                  allLexicon={lexicon}
                  statesMap={statesMap}
                  reviewLogs={reviewLogs}
                  dailyQueue={dailyQueue}
                  settings={settings}
                  canUndo={canUndo}
                  initialSubTab={arenaSubTabIntent}
                  onConsumeInitialSubTab={() => setArenaSubTabIntent(null)}
                  onCommitReview={handleCommitGameReview}
                  onUndoLast={handleUndoLast}
                  onAwardRetryXp={handleAwardRetryXp}
                  onSaveMnemonic={handleSaveMnemonic}
                  onOverrideOverload={handleOverrideOverload}
                  onNavigate={setActiveTab}
                />
              ) : activeTab === 'practice' ? (
                <div
                  className={`mx-auto ${
                    practiceSubMode === 'thpt_exam' ? 'max-w-6xl' : 'max-w-4xl'
                  }`}
                >
                  <div className="mb-4 flex justify-center sm:justify-start">
                    <div
                      role="tablist"
                      aria-label="Chế độ luyện tập"
                      className="ds-seg-tray"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={practiceSubMode === 'duel'}
                        onClick={() => setPracticeSubMode('duel')}
                        className={`ds-seg-item text-xs sm:text-sm ${
                          practiceSubMode === 'duel' ? 'ds-seg-active' : ''
                        }`}
                      >
                        <Swords className="h-4 w-4 shrink-0" />
                        <span>Đấu Trường 2D</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={practiceSubMode === 'thpt_exam'}
                        onClick={() => setPracticeSubMode('thpt_exam')}
                        className={`ds-seg-item text-xs sm:text-sm ${
                          practiceSubMode === 'thpt_exam' ? 'ds-seg-active' : ''
                        }`}
                      >
                        <FileText className="h-4 w-4 shrink-0" />
                        <span>Luyện Đề THPT</span>
                      </button>
                    </div>
                  </div>
                  {practiceSubMode === 'duel' ? (
                    <SpeedDuelArena
                      lexicon={activeLexicon}
                      allLexicon={lexicon}
                      statesMap={statesMap}
                      settings={settings}
                      soundEnabled={settings.sound_enabled}
                      onAwardBonusXp={handleAwardRetryXp}
                      onEnrollWordToFsrs={handleEnrollArenaWordToFsrs}
                      onNavigate={setActiveTab}
                    />
                  ) : (
                    <ThptExamPracticeView
                      lookupVocabFsrsStatus={lookupVocabFsrsStatus}
                      onAddWordsToFsrs={handleAddWordsToFsrs}
                    />
                  )}
                </div>
              ) : activeTab === 'lexicon' ? (
                <LexiconView
                  lexicon={lexicon}
                  studyLevelMode={settings.studyLevelMode}
                  skippedCount={skippedCount}
                  statesMap={statesMap}
                  onImportReplace={handleImportReplace}
                  onImportMerge={handleImportMerge}
                  onSaveItemMeta={handleSaveItemMeta}
                  onExportLexiconBundle={handleExportLexiconBundle}
                />
              ) : activeTab === 'analytics' ? (
                <AnalyticsView
                  analytics={retentionAnalytics}
                  onNavigate={setActiveTab}
                />
              ) : (
                <SettingsView
                  settings={settings}
                  summary={summary}
                  levelCounts={levelCounts}
                  onToggleSound={handleToggleSound}
                  onUpdateVoiceAccent={handleUpdateVoiceAccent}
                  onUpdateStudyLevelMode={handleUpdateStudyLevelMode}
                  onUpdateHackerMode={handleUpdateHackerMode}
                  onToggleHackerKeepC1Phrases={handleToggleHackerKeepC1Phrases}
                  onUpdateDailyNewLimit={handleUpdateDailyNewLimit}
                  onUpdateDesiredRetention={handleUpdateDesiredRetention}
                  onUpdateExamDate={handleUpdateExamDate}
                  onToggleEasyDay={handleToggleEasyDay}
                  onExportJson={handleExportJson}
                  onImportJson={handleImportJson}
                  onExportLexiconBundle={handleExportLexiconBundle}
                  onResyncDefaultBundle={handleResyncDefaultBundle}
                  onSeedDemo={handleSeedDemo}
                  onClearDemo={handleClearDemo}
                  onResetDb={handleResetDb}
                  onOpenGuide={() => setIsGuideOpen(true)}
                  onStartTour={handleStartOnboardingTour}
                  isCloudConfigured={cloudConfigured}
                  cloudSession={cloudSession}
                  cloudSyncStatus={cloudSyncStatus}
                  cloudLastSyncedAt={cloudLastSyncedAt}
                  onOpenCloudAccount={() => setIsCloudModalOpen(true)}
                  onSyncCloudNow={handleCloudSyncNow}
                  onToggleAiSelectionLookup={handleToggleAiSelectionLookup}
                />
              )}
            </TabSwipeStage>
          )}
        </main>
      </div>

      {/* Liquid Glass Cloud Account & Sync Modal */}
      <CloudAccountModal
        isOpen={isCloudModalOpen}
        isConfigured={cloudConfigured}
        session={cloudSession}
        syncStatus={cloudSyncStatus}
        lastSyncedAt={cloudLastSyncedAt}
        syncError={cloudSyncError}
        conflict={cloudConflict}
        onClose={() => setIsCloudModalOpen(false)}
        onSignIn={handleCloudSignIn}
        onSignUp={handleCloudSignUp}
        onSyncNow={handleCloudSyncNow}
        onResolveConflict={handleResolveCloudConflict}
        onSignOut={handleCloudSignOut}
      />

      {/* First-run 3-Level Study Mode Picker Modal (Noob / Pro / Hacker) */}
      <LevelModeModal
        isOpen={
          !isLoading &&
          !isHydratingBundle &&
          !errorMsg &&
          !settings.hasChosenLevelMode
        }
        totalCount={lexicon.length}
        universityCount={universityCount}
        hackerCount={hackerCount}
        onSelectMode={handleUpdateStudyLevelMode}
      />

      {/* First-time Interactive Spotlight Feature Orientation Tour */}
      <OnboardingTour
        isOpen={
          !isLoading &&
          !isHydratingBundle &&
          !errorMsg &&
          settings.hasChosenLevelMode &&
          (isTourOpen || !settings.hasCompletedOnboardingTour)
        }
        activeTab={activeTab}
        studyLevelMode={settings.studyLevelMode}
        activeLexiconCount={activeLexicon.length}
        onSelectTab={setActiveTab}
        onComplete={handleCompleteOnboardingTour}
        onOpenFullGuide={() => setIsGuideOpen(true)}
      />

      {/* Interactive In-App User Guide & Glossary Modal */}
      <UserGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        onNavigateTab={setActiveTab}
        onStartTour={handleStartOnboardingTour}
      />

      {/* Pure HTML5 Canvas Confetti on Boss Truy Nã Leech Defeat */}
      <CanvasConfetti triggerKey={confettiTrigger} />

      {/* Boss Defeat Celebration Toast */}
      {bossDefeatBanner && (
        <div
          role="status"
          className="fixed top-4 right-4 z-50 flex items-center gap-2.5 rounded-2xl border border-[#7E9E63] bg-[#3E5C22] px-4 py-3 text-sm font-bold text-[#FFF6E5] shadow-xl"
        >
          <Award className="h-5 w-5 shrink-0 text-[#F3CF82]" />
          <span>{bossDefeatBanner}</span>
        </div>
      )}

      {/* Global Smart Selection AI Lookup & Liquid Glass Tutor Modal */}
      <SelectionAiLookup
        enabled={settings.ai_selection_lookup_enabled !== false}
        voiceAccent={settings.voice_accent}
        lexicon={lexicon}
        onAddCustomLexicalItem={handleAddCustomLexicalItem}
      />

      {/* Mobile Floating Expanding-Active-Label Capsule Dock */}
      <CompactMobileDock
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        remainingNewToday={dailyQueue.remainingNewToday}
        totalArenaDueCount={totalArenaDueCount}
        lexiconCount={activeLexicon.length}
      />
    </div>
  );
}
