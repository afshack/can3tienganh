import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Flame,
  Gauge,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Swords,
  Undo2,
  Zap,
} from 'lucide-react';
import {
  computeRetrievalWeightedXp,
  countOverReviewsToday,
} from '../engine/gamification';
import {
  NEW_DRILL_REQUIRED_MODES,
  pickGameTier,
  pickNextStimulusVariant,
  selectGameMode,
  selectNewDrillGameMode,
  type DailyQueueResult,
  type QueuedCard,
} from '../engine/queue';
import type {
  AppSettings,
  GameMode,
  LexicalItem,
  ReviewLog,
  StimulusVariant,
  TabId,
  UserItemState,
} from '../types';
import { playSessionFanfare } from '../utils/sound';
import { BossLeechPanel } from './games/BossLeechPanel';
import { CanvasConfetti } from './games/CanvasConfetti';
import { Game1Reflex } from './games/Game1Reflex';
import { Game2AudioSpy } from './games/Game2AudioSpy';
import {
  Game3ChunkMatch,
  type ChunkMatchItemResult,
  type ConfusedPairRecord,
} from './games/Game3ChunkMatch';
import { Game4WordleRecall } from './games/Game4WordleRecall';
import { Game5DualCloze } from './games/Game5DualCloze';
import { Game6TrapBuster } from './games/Game6TrapBuster';
import { Game7SynonymShowdown } from './games/Game7SynonymShowdown';
import { Game8SentenceArchitect } from './games/Game8SentenceArchitect';
import { Game9ParaphraseForge } from './games/Game9ParaphraseForge';
import type { GameOutcome } from './games/ImmediateExplanationBox';
import type { CommitReviewPayload } from './LearnNewView';
import {
  ModeWheelModal,
  type ModeWheelContext,
  type ModeWheelValue,
} from './ModeWheelModal';
import { PixelCatMascot } from './PixelStudyArt';

export type ArenaSubTab = 'new_drill' | 'daily_review' | 'fluency_loop';

interface ReviewArenaViewProps {
  lexicon: readonly LexicalItem[];
  allLexicon?: readonly LexicalItem[];
  statesMap: Readonly<Record<string, UserItemState>>;
  reviewLogs: readonly ReviewLog[];
  dailyQueue: DailyQueueResult;
  settings: AppSettings;
  canUndo: boolean;
  initialSubTab?: ArenaSubTab | null;
  onConsumeInitialSubTab?: () => void;
  onCommitReview: (payload: CommitReviewPayload) => Promise<void>;
  onUndoLast: () => Promise<ReviewLog | null>;
  onAwardRetryXp: (xpDelta: number) => void;
  onSaveMnemonic: (itemId: string, mnemonic: string) => Promise<void>;
  onOverrideOverload: () => void;
  onNavigate: (tab: TabId) => void;
}

interface RetryQueueEntry {
  itemId: string;
  gameMode: GameMode;
  stimulusVariant: StimulusVariant;
  insertAfter: number;
}

const MODE_LABELS: Record<ModeWheelValue, string> = {
  AUTO: 'Tự động G1–G9',
  G1: 'G1 · Phản xạ',
  G2: 'G2 · Bắt âm',
  G3: 'G3 · Ghép cặp',
  G4: 'G4 · Gõ từ',
  G5: 'G5 · Ngữ cảnh',
  G6: 'G6 · Phá bẫy',
  G7: 'G7 · Đồng nghĩa',
  G8: 'G8 · Xếp câu',
  G9: 'G9 · Paraphrase',
};

const SUB_TAB_META: ReadonlyArray<{
  id: ArenaSubTab;
  label: string;
  shortLabel: string;
  context: ModeWheelContext;
}> = [
  {
    id: 'daily_review',
    label: 'Ôn hằng ngày',
    shortLabel: 'Hôm nay',
    context: 'daily_review',
  },
  {
    id: 'new_drill',
    label: 'Luyện sâu từ mới',
    shortLabel: 'Luyện sâu',
    context: 'new_drill',
  },
  {
    id: 'fluency_loop',
    label: 'Luyện lưu loát',
    shortLabel: 'Lưu loát',
    context: 'fluency_loop',
  },
];

function computeDueNext7Days(
  statesMap: Readonly<Record<string, UserItemState>>,
  lexiconIds: ReadonlySet<string>,
): Array<{ label: string; count: number; isToday: boolean }> {
  const now = new Date();
  now.setHours(4, 0, 0, 0);
  const startOfTodayMs =
    Date.now() < now.getTime() ? now.getTime() - 86_400_000 : now.getTime();
  const buckets = Array.from({ length: 7 }, (_, i) => {
    const dayDate = new Date(startOfTodayMs + i * 86_400_000);
    const label =
      i === 0
        ? 'Nay'
        : i === 1
          ? 'Mai'
          : `${dayDate.getDate()}/${dayDate.getMonth() + 1}`;
    return { label, count: 0, isToday: i === 0 };
  });

  for (const [id, st] of Object.entries(statesMap)) {
    if (!lexiconIds.has(id) || st.suspended || st.state === 'NEW') continue;
    const diffDays = Math.floor((st.due - startOfTodayMs) / 86_400_000);
    if (diffDays <= 0) {
      buckets[0].count += 1;
    } else if (diffDays < 7) {
      buckets[diffDays].count += 1;
    }
  }
  return buckets;
}

export function ReviewArenaView({
  lexicon,
  allLexicon,
  statesMap,
  reviewLogs,
  dailyQueue,
  settings,
  canUndo,
  initialSubTab,
  onConsumeInitialSubTab,
  onCommitReview,
  onUndoLast,
  onAwardRetryXp,
  onSaveMnemonic,
  onOverrideOverload,
  onNavigate,
}: ReviewArenaViewProps) {
  const [subTab, setSubTab] = useState<ArenaSubTab>(
    initialSubTab ?? 'daily_review',
  );
  const [modeByTab, setModeByTab] = useState<Record<ArenaSubTab, ModeWheelValue>>({
    daily_review: 'AUTO',
    new_drill: 'AUTO',
    fluency_loop: 'AUTO',
  });
  const [isModeModalOpen, setIsModeModalOpen] = useState(false);
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionCardIndex, setSessionCardIndex] = useState(0);
  const [combo, setCombo] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [sessionReviewed, setSessionReviewed] = useState(0);
  const [sessionCorrect, setSessionCorrect] = useState(0);
  const [confettiKey, setConfettiKey] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [retryQueue, setRetryQueue] = useState<RetryQueueEntry[]>([]);
  const [isRetryTurn, setIsRetryTurn] = useState(false);
  const [fluencySalt, setFluencySalt] = useState(0);
  const [isCommitting, setIsCommitting] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  const activeDistractorPool = allLexicon && allLexicon.length > 0 ? allLexicon : lexicon;

  const lexiconById = useMemo(() => {
    const map = new Map<string, LexicalItem>();
    for (const item of lexicon) map.set(item.item_id, item);
    return map;
  }, [lexicon]);

  const lexiconIds = useMemo(() => new Set(lexiconById.keys()), [lexiconById]);

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
      setSessionActive(false);
      setRetryQueue([]);
      setIsRetryTurn(false);
      onConsumeInitialSubTab?.();
    }
  }, [initialSubTab, onConsumeInitialSubTab]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2400);
  }, []);

  const selectedMode = modeByTab[subTab];
  const activeTabMeta =
    SUB_TAB_META.find((t) => t.id === subTab) ?? SUB_TAB_META[0];

  // Build next-7-day schedule bars
  const weekBars = useMemo(
    () => computeDueNext7Days(statesMap, lexiconIds),
    [statesMap, lexiconIds],
  );
  const maxWeekBar = Math.max(1, ...weekBars.map((b) => b.count));

  // Fluency deck (already-learned items sorted by lowest stability / oldest review)
  const fluencyDeck = useMemo<QueuedCard[]>(() => {
    const eligible: Array<{ item: LexicalItem; state: UserItemState }> = [];
    for (const item of lexicon) {
      const st = statesMap[item.item_id];
      if (!st || st.suspended || st.state === 'NEW') continue;
      eligible.push({ item, state: st });
    }
    eligible.sort((a, b) => {
      if (a.state.stability !== b.state.stability) {
        return a.state.stability - b.state.stability;
      }
      return (a.state.last_review ?? 0) - (b.state.last_review ?? 0);
    });
    return eligible.slice(0, 20).map(({ item, state }, idx) => ({
      item,
      state,
      bucket: 'DUE',
      retrievability: 0.96,
      gameMode: selectGameMode({
        item,
        state,
        statesMap,
        reviewLogs,
        nowMs: Date.now() + (idx + fluencySalt) * 1000,
      }),
      tier: pickGameTier(state),
      stimulusVariant: pickNextStimulusVariant(item, state),
    }));
  }, [lexicon, statesMap, reviewLogs, fluencySalt]);

  const activeQueue: readonly QueuedCard[] = useMemo(() => {
    if (subTab === 'new_drill') return dailyQueue.newDrillQueue;
    if (subTab === 'fluency_loop') return fluencyDeck;
    return dailyQueue.reviewSessionQueue;
  }, [subTab, dailyQueue.newDrillQueue, dailyQueue.reviewSessionQueue, fluencyDeck]);

  const activeCard = useMemo<{
    item: LexicalItem;
    state: UserItemState;
    gameMode: GameMode;
    tier: 1 | 2 | 3;
    stimulusVariant: StimulusVariant;
    isRetry: boolean;
    retrievability: number;
  } | null>(() => {
    if (!sessionActive) return null;

    const headRetry = retryQueue[0];
    if (isRetryTurn && headRetry) {
      const item = lexiconById.get(headRetry.itemId);
      const st = statesMap[headRetry.itemId];
      if (item && st) {
        return {
          item,
          state: st,
          gameMode: headRetry.gameMode,
          tier: pickGameTier(st),
          stimulusVariant: headRetry.stimulusVariant,
          isRetry: true,
          retrievability: 1,
        };
      }
    }

    const q = activeQueue[0];
    if (!q) {
      if (headRetry) {
        const item = lexiconById.get(headRetry.itemId);
        const st = statesMap[headRetry.itemId];
        if (item && st) {
          return {
            item,
            state: st,
            gameMode: headRetry.gameMode,
            tier: pickGameTier(st),
            stimulusVariant: headRetry.stimulusVariant,
            isRetry: true,
            retrievability: 1,
          };
        }
      }
      return null;
    }

    const autoMode =
      subTab === 'new_drill'
        ? selectNewDrillGameMode(q.state, sessionCardIndex)
        : q.gameMode;
    const resolvedMode: GameMode =
      selectedMode === 'AUTO' ? autoMode : selectedMode;

    return {
      item: q.item,
      state: q.state,
      gameMode: resolvedMode,
      tier: q.tier,
      stimulusVariant: q.stimulusVariant,
      isRetry: false,
      retrievability: q.retrievability,
    };
  }, [
    sessionActive,
    retryQueue,
    isRetryTurn,
    lexiconById,
    statesMap,
    activeQueue,
    subTab,
    selectedMode,
    sessionCardIndex,
  ]);

  // Batch items for Game 3 (Chunk Match)
  const chunkMatchItems = useMemo<LexicalItem[]>(() => {
    if (!activeCard || activeCard.gameMode !== 'G3') return [];
    const batch: LexicalItem[] = [activeCard.item];
    const used = new Set<string>([activeCard.item.item_id]);
    for (const q of activeQueue) {
      if (batch.length >= 4) break;
      if (!used.has(q.item.item_id)) {
        used.add(q.item.item_id);
        batch.push(q.item);
      }
    }
    if (batch.length < 4) {
      for (const item of lexicon) {
        if (batch.length >= 4) break;
        if (!used.has(item.item_id)) {
          used.add(item.item_id);
          batch.push(item);
        }
      }
    }
    return batch;
  }, [activeCard, activeQueue, lexicon]);

  const overReviewCountToday = useMemo(
    () => countOverReviewsToday(reviewLogs, dailyQueue.studyDay),
    [reviewLogs, dailyQueue.studyDay],
  );

  const handleStartSession = (tabOverride?: ArenaSubTab) => {
    const target = tabOverride ?? subTab;
    if (tabOverride && tabOverride !== subTab) setSubTab(tabOverride);
    setSessionActive(true);
    setSessionCardIndex(0);
    setCombo(0);
    setSessionXp(0);
    setSessionReviewed(0);
    setSessionCorrect(0);
    setRetryQueue([]);
    setIsRetryTurn(false);
    if (target === 'fluency_loop') {
      setFluencySalt((s) => s + 1);
    }
  };

  const handleSelectTab = (nextTab: ArenaSubTab) => {
    if (nextTab === subTab) return;
    setSubTab(nextTab);
    setSessionActive(false);
    setRetryQueue([]);
    setIsRetryTurn(false);
  };

  const advanceAfterCard = (
    wasRetry: boolean,
    wasCorrect: boolean,
    itemId: string,
    gameMode: GameMode,
    stimulusVariant: StimulusVariant,
  ) => {
    setSessionCardIndex((idx) => idx + 1);
    if (wasRetry) {
      setRetryQueue((prev) => prev.slice(1));
      setIsRetryTurn(false);
      return;
    }

    if (!wasCorrect) {
      setRetryQueue((prev) => [
        ...prev,
        {
          itemId,
          gameMode,
          stimulusVariant,
          insertAfter: sessionCardIndex + 2,
        },
      ]);
      setIsRetryTurn(false);
      return;
    }

    // Interleave pending retry after 2 cards
    setIsRetryTurn((prev) => {
      if (!prev && retryQueue.length > 0 && retryQueue[0].insertAfter <= sessionCardIndex + 1) {
        return true;
      }
      return false;
    });
  };

  const handleOutcome = async (outcome: GameOutcome) => {
    if (!activeCard || isCommitting) return;
    setIsCommitting(true);
    try {
      const { item, state, gameMode, stimulusVariant, isRetry, retrievability } =
        activeCard;

      if (isRetry) {
        if (outcome.isCorrect) {
          onAwardRetryXp(4);
          setSessionXp((x) => x + 4);
          setCombo((c) => c + 1);
          showToast('Sửa sai thành công · +4 XP');
        } else {
          setCombo(0);
        }
        advanceAfterCard(true, outcome.isCorrect, item.item_id, gameMode, stimulusVariant);
        return;
      }

      const elapsedDays =
        state.last_review !== null
          ? Math.max(0, (Date.now() - state.last_review) / 86_400_000)
          : 0;
      const xpInfo = computeRetrievalWeightedXp({
        gameMode,
        elapsedDays,
        grade: outcome.grade,
        retrievabilityAtReview: retrievability,
        prevCardState: state.state,
        overReviewCountToday,
      });

      const willDefeatBoss =
        Boolean(state.boss_active || state.lapses >= 4) &&
        (state.boss_hp ?? 3) === 1 &&
        outcome.grade >= 3 &&
        state.stability >= 14;

      await onCommitReview({
        item,
        outcome,
        gameMode,
        stimulusVariant,
        xpDelta: xpInfo.xp,
        isRetry: false,
        sourceStage: subTab,
      });

      setSessionReviewed((r) => r + 1);
      if (outcome.isCorrect) {
        setSessionCorrect((c) => c + 1);
        setCombo((c) => c + 1);
        setSessionXp((x) => x + xpInfo.xp + (willDefeatBoss ? 50 : 0));
        if (willDefeatBoss) {
          setConfettiKey((k) => k + 1);
          playSessionFanfare();
          showToast('Gỡ nhãn từ khó thành công · +50 XP Bứt phá!');
        } else if (xpInfo.xp > 0) {
          showToast(`+${xpInfo.xp} XP`);
        }
      } else {
        setCombo(0);
        showToast('Đã xếp vào lượt sửa lại');
      }

      const nextQueueRemaining = activeQueue.length - 1;
      if (nextQueueRemaining <= 0 && outcome.isCorrect && retryQueue.length === 0) {
        playSessionFanfare();
        setConfettiKey((k) => k + 1);
      }

      advanceAfterCard(false, outcome.isCorrect, item.item_id, gameMode, stimulusVariant);
    } finally {
      setIsCommitting(false);
    }
  };

  const handleChunkMatchComplete = async (
    results: ChunkMatchItemResult[],
    confusedPairs: ConfusedPairRecord[],
  ) => {
    if (!activeCard || isCommitting) return;
    setIsCommitting(true);
    try {
      const primary =
        results.find((r) => r.item.item_id === activeCard.item.item_id) ?? results[0];
      if (!primary) return;

      const confused = confusedPairs.find(
        (c) => c.termItem.item_id === primary.item.item_id,
      );
      await handleOutcome({
        grade: primary.grade,
        isCorrect: primary.isCorrect,
        mode: 'MCQ_BASIC',
        gate: 'F1',
        userAnswer: primary.item.term,
        matchType: primary.isCorrect ? 'EXACT' : 'WRONG',
        hintLevel: 0,
        latencyMs: 2500,
        usedSlowAudio: false,
        errorTag: primary.isCorrect ? undefined : 'SEMANTIC_CONFUSION',
        confusedWithId: confused?.wrongMeaningItem.item_id,
      });
    } finally {
      setIsCommitting(false);
    }
  };

  const handleUndo = async () => {
    const undone = await onUndoLast();
    if (undone) {
      showToast('Đã hoàn tác lượt ôn vừa rồi');
    }
  };

  const isSessionFinished =
    sessionActive && !activeCard && activeQueue.length === 0 && retryQueue.length === 0;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <CanvasConfetti triggerKey={confettiKey} />

      {/* Compact 16-bit Pixel Parchment Command Bar (Due Today · Schedule · Mode) */}
      <section
        aria-label="Bảng điều khiển ôn tập"
        className="pixel-subcard relative p-3.5 sm:p-4"
      >
        {/* Top Row: Sub-tabs + Undo + Mode Wheel Button */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="Chế độ ôn tập"
            className="pixel-segmented flex w-full sm:w-auto"
          >
            {SUB_TAB_META.map((tab) => {
              const count =
                tab.id === 'new_drill'
                  ? dailyQueue.pendingNewDrillCount
                  : tab.id === 'daily_review'
                    ? dailyQueue.reviewSessionQueue.length
                    : fluencyDeck.length;
              const isActive = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleSelectTab(tab.id)}
                  className={`pixel-segmented-item flex flex-1 items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold sm:flex-initial sm:text-xs ${
                    isActive ? 'pixel-segmented-active' : ''
                  }`}
                >
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="font-mono text-[10px] opacity-85 tabular-nums">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-2">
            {canUndo && (
              <button
                type="button"
                onClick={handleUndo}
                className="pixel-btn-wood inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold"
                title="Hoàn tác lượt ôn cuối"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Hoàn tác</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsModeModalOpen(true)}
              className="pixel-btn-cream inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold"
            >
              <Gauge className="h-3.5 w-3.5 text-[#8A4F1C]" />
              <span>{MODE_LABELS[selectedMode]}</span>
            </button>
          </div>
        </div>

        {/* Bottom Compact Row: Due Today + 7-Day Mini Pixel Bar Chart + Session Stats */}
        <div className="mt-3 grid grid-cols-1 gap-3 border-t border-dashed border-[#8C6B4A]/40 pt-3 sm:grid-cols-[1.05fr_1.45fr_auto] sm:items-center">
          {/* Metric cluster */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-[#2A1810] bg-[#F5C563] text-[#2A1810] shadow-[0_2px_0_#5C2E12]">
              {subTab === 'new_drill' ? (
                <Sparkles className="h-5 w-5" />
              ) : subTab === 'fluency_loop' ? (
                <Zap className="h-5 w-5" />
              ) : (
                <CalendarClock className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-mono text-xl font-black leading-none text-[#2A1810] tabular-nums dark:text-[#FFF3DF]">
                  {activeQueue.length}
                </span>
                <span className="text-xs font-bold text-[#5C3A21] dark:text-[#E5CCA8]">
                  {subTab === 'new_drill'
                    ? 'từ cần luyện sâu (3/3 G)'
                    : subTab === 'fluency_loop'
                      ? 'từ ôn lưu loát'
                      : 'từ đến hạn hôm nay'}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#735134] dark:text-[#CCB089]">
                {subTab === 'new_drill'
                  ? `Đã chuyển sang ôn hằng ngày: ${dailyQueue.graduatedTodayCount}`
                  : subTab === 'fluency_loop'
                    ? `Đã ôn quá sớm hôm nay: ${overReviewCountToday}/5`
                    : `Học lại: ${dailyQueue.totalRelearningCount} · Tổng lịch: ${dailyQueue.dailyScheduledCount}`}
              </p>
            </div>
          </div>

          {/* Mini 7-Day Pixel Forecast */}
          <div className="flex items-end gap-1.5 rounded-lg border border-[#8C6B4A]/35 bg-[#EFE0C4]/70 px-2.5 py-2 dark:border-[#6B4A2E] dark:bg-[#23150E]/75">
            {weekBars.map((bar) => {
              const pct = Math.max(10, Math.round((bar.count / maxWeekBar) * 100));
              return (
                <div
                  key={bar.label}
                  className="flex flex-1 flex-col items-center gap-1"
                  title={`${bar.label}: ${bar.count} từ`}
                >
                  <span className="font-mono text-[9px] font-bold text-[#6E4D31] tabular-nums dark:text-[#D5BC99]">
                    {bar.count}
                  </span>
                  <div className="flex h-7 w-full items-end overflow-hidden rounded-[3px] border border-[#8C6B4A]/35 bg-[#E2CCA5]/60 dark:bg-[#190F0A]">
                    <div
                      className={`w-full transition-all ${
                        bar.isToday
                          ? 'bg-[#C24A24]'
                          : 'bg-[#A7763E] dark:bg-[#C6924D]'
                      }`}
                      style={{ height: `${bar.count > 0 ? pct : 6}%` }}
                    />
                  </div>
                  <span
                    className={`text-[9px] font-bold leading-none ${
                      bar.isToday
                        ? 'text-[#A63A19] dark:text-[#FDBA74]'
                        : 'text-[#7B5A3C] dark:text-[#B99A73]'
                    }`}
                  >
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Live Session / Start Button */}
          <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-end">
            {sessionActive ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="pixel-badge inline-flex items-center gap-1 text-[10px]">
                    <Flame className="h-3 w-3 text-[#C24A24]" />
                    x{combo}
                  </span>
                  <span className="pixel-badge text-[10px] tabular-nums">
                    +{sessionXp} XP
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSessionActive(false)}
                  className="pixel-btn-wood px-3 py-1.5 text-[11px] font-bold"
                >
                  Tạm dừng
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={activeQueue.length === 0}
                onClick={() => handleStartSession()}
                className="pixel-btn-gold inline-flex w-full items-center justify-center gap-1.5 px-4 py-2 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Bắt đầu</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Overload Protection Notice */}
      {subTab === 'daily_review' &&
        dailyQueue.overloadActive &&
        !dailyQueue.overloadOverridden && (
          <div className="pixel-subcard flex flex-col gap-2 border-[#A94438]/70 bg-[#FCECE7] p-3 text-xs text-[#6E2318] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#A94438]" />
              <p>
                Hôm nay có nhiều từ đến hạn. Hệ thống ưu tiên ôn sạch hàng đợi cũ
                trước khi nạp thêm từ mới để giữ nhịp nhớ tối ưu.
              </p>
            </div>
            <button
              type="button"
              onClick={onOverrideOverload}
              className="pixel-btn-crimson shrink-0 px-3 py-1.5 text-[11px] font-bold"
            >
              Vẫn mở thêm từ mới
            </button>
          </div>
        )}

      {/* Subtle Toast Feedback */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-lg border-2 border-[#2A1810] bg-[#F5C563] px-3.5 py-1.5 font-mono text-xs font-extrabold text-[#2A1810] shadow-[0_4px_0_#5C2E12] sm:bottom-6"
        >
          {toastMsg}
        </div>
      )}

      {/* Main Arena Stage */}
      {!sessionActive ? (
        <section className="pixel-subcard flex flex-col items-center justify-center gap-4 px-5 py-8 text-center">
          <PixelCatMascot
            variant={activeQueue.length > 0 ? 'cheer' : 'study'}
            size={88}
            className="drop-shadow-[0_4px_0_rgba(26,14,8,0.45)]"
          />

          {activeQueue.length > 0 ? (
            <>
              <div className="max-w-md space-y-1">
                <h2 className="text-lg font-extrabold text-[#2A1810] dark:text-[#FFF3DF]">
                  {subTab === 'new_drill'
                    ? 'Sẵn sàng khóa sâu từ vừa học'
                    : subTab === 'fluency_loop'
                      ? 'Phiên luyện phản xạ lưu loát'
                      : 'Sẵn sàng ôn tập hằng ngày'}
                </h2>
                <p className="text-xs leading-relaxed text-[#65452A] dark:text-[#D5BC99]">
                  {subTab === 'new_drill'
                    ? `Hoàn thành ${NEW_DRILL_REQUIRED_MODES} dạng bài khác nhau để mỗi từ mới chuyển sang lịch ôn dài hạn FSRS-6.`
                    : subTab === 'fluency_loop'
                      ? 'Ôn lại nhóm từ có độ ổn định thấp nhất để tăng tốc độ phản xạ nghe–đọc–gõ.'
                      : `Chế độ hiện tại: ${MODE_LABELS[selectedMode]}. Gồm ${dailyQueue.reviewSessionQueue.length} thẻ đến hạn & học lại.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleStartSession()}
                  className="pixel-btn-gold inline-flex items-center gap-2 px-5 py-2.5 text-sm font-extrabold"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Bắt đầu ngay ({activeQueue.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsModeModalOpen(true)}
                  className="pixel-btn-cream inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold"
                >
                  <Gauge className="h-3.5 w-3.5" />
                  <span>Đổi dạng game</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="max-w-md space-y-1">
                <h2 className="text-lg font-extrabold text-[#2A1810] dark:text-[#FFF3DF]">
                  {subTab === 'new_drill'
                    ? 'Không còn từ chờ luyện sâu'
                    : subTab === 'fluency_loop'
                      ? 'Chưa có từ đã học để luyện'
                      : 'Hoàn thành xuất sắc lịch ôn hôm nay!'}
                </h2>
                <p className="text-xs leading-relaxed text-[#65452A] dark:text-[#D5BC99]">
                  Bạn có thể học thêm từ mới hoặc vào Đấu Trường 2D để tăng tốc phản xạ.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('learn')}
                  className="pixel-btn-gold inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Học từ mới</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('practice')}
                  className="pixel-btn-cream inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold"
                >
                  <Swords className="h-3.5 w-3.5" />
                  <span>Vào Đấu Trường 2D</span>
                </button>
              </div>
            </>
          )}
        </section>
      ) : isSessionFinished ? (
        <section className="pixel-subcard flex flex-col items-center justify-center gap-4 px-5 py-8 text-center">
          <CheckCircle2 className="h-12 w-12 text-[#2F7D4C]" />
          <div className="space-y-1">
            <h2 className="text-xl font-black text-[#2A1810] dark:text-[#FFF3DF]">
              Hoàn thành phiên ôn!
            </h2>
            <p className="font-mono text-xs font-bold text-[#6E4D31] dark:text-[#E5CCA8]">
              Đã ôn {sessionReviewed} thẻ · Chính xác{' '}
              {sessionReviewed > 0
                ? Math.round((sessionCorrect / sessionReviewed) * 100)
                : 100}
              % · +{sessionXp} XP
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('learn')}
              className="pixel-btn-gold inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold"
            >
              <span>Học thêm từ mới</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleStartSession('fluency_loop')}
              className="pixel-btn-cream inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Luyện lưu loát</span>
            </button>
          </div>
        </section>
      ) : activeCard ? (
        <div className="space-y-4">
          {/* Leech Boss Panel when stubborn word is active */}
          {(activeCard.state.boss_active || activeCard.state.lapses >= 4) && (
            <BossLeechPanel
              item={activeCard.item}
              userState={activeCard.state}
              onSaveMnemonic={onSaveMnemonic}
            />
          )}

          {activeCard.isRetry && (
            <div className="pixel-badge inline-flex items-center gap-1.5 border-[#A94438]/60 bg-[#FCECE7] text-[11px] font-bold text-[#8E2A1E]">
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>Lượt sửa lại · Trả lời đúng nhận +4 XP</span>
            </div>
          )}

          {/* Render Active Game Mode (G1–G9) */}
          {activeCard.gameMode === 'G1' && (
            <Game1Reflex
              key={`g1-${activeCard.item.item_id}-${sessionCardIndex}`}
              item={activeCard.item}
              userState={activeCard.state}
              lexicon={activeDistractorPool}
              tier={activeCard.tier}
              accent={settings.voice_accent}
              combo={combo}
              showRetryNotice={activeCard.isRetry}
              onComplete={handleOutcome}
            />
          )}
          {activeCard.gameMode === 'G2' && (
            <Game2AudioSpy
              key={`g2-${activeCard.item.item_id}-${sessionCardIndex}`}
              item={activeCard.item}
              userState={activeCard.state}
              lexicon={activeDistractorPool}
              tier={activeCard.tier}
              accent={settings.voice_accent}
              combo={combo}
              cardKey={`${activeCard.item.item_id}-${sessionCardIndex}`}
              showRetryNotice={activeCard.isRetry}
              onComplete={handleOutcome}
            />
          )}
          {activeCard.gameMode === 'G3' && (
            <Game3ChunkMatch
              key={`g3-${activeCard.item.item_id}-${sessionCardIndex}`}
              items={chunkMatchItems}
              accent={settings.voice_accent}
              onComplete={handleChunkMatchComplete}
            />
          )}
          {activeCard.gameMode === 'G4' && (
            <Game4WordleRecall
              key={`g4-${activeCard.item.item_id}-${sessionCardIndex}`}
              item={activeCard.item}
              userState={activeCard.state}
              tier={activeCard.tier}
              stimulusVariant={activeCard.stimulusVariant}
              accent={settings.voice_accent}
              combo={combo}
              showRetryNotice={activeCard.isRetry}
              onComplete={handleOutcome}
            />
          )}
          {activeCard.gameMode === 'G5' && (
            <Game5DualCloze
              key={`g5-${activeCard.item.item_id}-${sessionCardIndex}`}
              item={activeCard.item}
              userState={activeCard.state}
              tier={activeCard.tier}
              accent={settings.voice_accent}
              combo={combo}
              showRetryNotice={activeCard.isRetry}
              onComplete={handleOutcome}
            />
          )}
          {activeCard.gameMode === 'G6' && (
            <Game6TrapBuster
              key={`g6-${activeCard.item.item_id}-${sessionCardIndex}`}
              item={activeCard.item}
              userState={activeCard.state}
              lexicon={activeDistractorPool}
              tier={activeCard.tier}
              accent={settings.voice_accent}
              combo={combo}
              showRetryNotice={activeCard.isRetry}
              onComplete={handleOutcome}
            />
          )}
          {activeCard.gameMode === 'G7' && (
            <Game7SynonymShowdown
              key={`g7-${activeCard.item.item_id}-${sessionCardIndex}`}
              item={activeCard.item}
              userState={activeCard.state}
              lexicon={activeDistractorPool}
              accent={settings.voice_accent}
              combo={combo}
              onComplete={handleOutcome}
            />
          )}
          {activeCard.gameMode === 'G8' && (
            <Game8SentenceArchitect
              key={`g8-${activeCard.item.item_id}-${sessionCardIndex}`}
              item={activeCard.item}
              userState={activeCard.state}
              lexicon={activeDistractorPool}
              tier={activeCard.tier}
              accent={settings.voice_accent}
              combo={combo}
              showRetryNotice={activeCard.isRetry}
              onComplete={handleOutcome}
            />
          )}
          {activeCard.gameMode === 'G9' && (
            <Game9ParaphraseForge
              key={`g9-${activeCard.item.item_id}-${sessionCardIndex}`}
              item={activeCard.item}
              userState={activeCard.state}
              accent={settings.voice_accent}
              combo={combo}
              showRetryNotice={activeCard.isRetry}
              onComplete={handleOutcome}
            />
          )}
        </div>
      ) : null}

      {/* Mode Selector Wheel Modal */}
      <ModeWheelModal
        isOpen={isModeModalOpen}
        selectedMode={selectedMode}
        context={activeTabMeta.context}
        onSelectMode={(next) => {
          setModeByTab((prev) => ({ ...prev, [subTab]: next }));
          setIsModeModalOpen(false);
        }}
        onClose={() => setIsModeModalOpen(false)}
      />
    </div>
  );
}
