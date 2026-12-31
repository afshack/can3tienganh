import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Flame,
  GraduationCap,
  Infinity as InfinityIcon,
  Layers,
  PauseCircle,
  Play,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Swords,
} from 'lucide-react';
import {
  buildGameDistractorPool,
  NEW_DRILL_REQUIRED_MODES,
  pickGameTier,
  pickNextStimulusVariant,
  selectGameMode,
  selectNewDrillGameMode,
  type DailyQueueResult,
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
import { PinnedMnemonicCallout } from './AiMnemonicWidget';
import { BossLeechPanel } from './games/BossLeechPanel';
import { Game1Reflex } from './games/Game1Reflex';
import { Game2AudioSpy } from './games/Game2AudioSpy';
import {
  Game3ChunkMatch,
  type ChunkMatchItemResult,
} from './games/Game3ChunkMatch';
import { Game4WordleRecall } from './games/Game4WordleRecall';
import { Game5DualCloze } from './games/Game5DualCloze';
import { Game6TrapBuster } from './games/Game6TrapBuster';
import { Game7SynonymShowdown } from './games/Game7SynonymShowdown';
import { Game8SentenceArchitect } from './games/Game8SentenceArchitect';
import { Game9ParaphraseForge } from './games/Game9ParaphraseForge';
import type { GameOutcome } from './games/ImmediateExplanationBox';
import type { CommitReviewPayload } from './LearnNewView';
import { ModeWheelModal } from './ModeWheelModal';
import { VintageLeatherSealEmblem } from './VintageOrnaments';

export type ArenaSubTab = 'new_drill' | 'daily_review' | 'fluency_loop';

type FluencyScope = 'all' | 'today' | 'weak';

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

type ArenaModeFilter = 'AUTO' | GameMode;

interface ArenaSessionEntry {
  uid: string;
  item: LexicalItem;
  bucket: 'RELEARNING' | 'DUE' | 'NEW' | 'PRACTICE';
  retrievability: number;
  gameMode: GameMode;
  tier: 1 | 2 | 3;
  stimulusVariant: StimulusVariant;
  isRetry: boolean;
}

interface SessionHistoryStep {
  cursorBefore: number;
  comboBefore: number;
  xpDelta: number;
  itemId: string;
  wasRetry: boolean;
}

interface DrillSessionCard {
  uid: string;
  item: LexicalItem;
  gameMode: GameMode;
  stimulusVariant: StimulusVariant;
}

interface FluencyEntry {
  uid: string;
  item: LexicalItem;
  gameMode: GameMode;
  stimulusVariant: StimulusVariant;
  isMissReinsert: boolean;
}

const FLUENCY_SINGLE_MODES: readonly GameMode[] = [
  'G1',
  'G2',
  'G4',
  'G5',
  'G6',
  'G7',
  'G8',
  'G9',
];

function shuffleList<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickFluencyAutoMode(params: {
  itemId: string;
  itemLastMode: GameMode | null;
  globalLastMode: GameMode | null;
  recentModesByItem: Readonly<Record<string, GameMode[]>>;
  stepIndex: number;
  excludeMode?: GameMode | null;
}): GameMode {
  const {
    itemId,
    itemLastMode,
    globalLastMode,
    recentModesByItem,
    stepIndex,
    excludeMode = null,
  } = params;
  const recent = recentModesByItem[itemId] ?? [];
  const prevItemMode = recent[recent.length - 1] ?? itemLastMode;
  const recentSet = new Set(recent);
  const hash =
    itemId.charCodeAt(itemId.length - 1) +
    itemId.charCodeAt(0) +
    stepIndex * 3;

  // Priority 1: never played recently on this item AND != globalLastMode AND != prevItemMode AND != excludeMode
  const tier1 = FLUENCY_SINGLE_MODES.filter(
    (m) =>
      !recentSet.has(m) &&
      m !== globalLastMode &&
      m !== prevItemMode &&
      m !== excludeMode,
  );
  if (tier1.length > 0) {
    return tier1[Math.abs(hash) % tier1.length];
  }

  // Priority 2: != prevItemMode AND != globalLastMode AND != excludeMode
  const tier2 = FLUENCY_SINGLE_MODES.filter(
    (m) => m !== prevItemMode && m !== globalLastMode && m !== excludeMode,
  );
  if (tier2.length > 0) {
    return tier2[Math.abs(hash) % tier2.length];
  }

  // Priority 3: != globalLastMode AND != excludeMode
  const tier3 = FLUENCY_SINGLE_MODES.filter(
    (m) => m !== globalLastMode && m !== excludeMode,
  );
  if (tier3.length > 0) {
    return tier3[Math.abs(hash) % tier3.length];
  }

  return FLUENCY_SINGLE_MODES[Math.abs(hash) % FLUENCY_SINGLE_MODES.length];
}

const MODE_SHORT_LABEL: Record<ArenaModeFilter, string> = {
  AUTO: 'Tự động thông minh (G1–G9)',
  G1: 'G1 · Phản xạ Chữ–Nghĩa',
  G2: 'G2 · Nghe & Bắt âm',
  G3: 'G3 · Ghép cặp tốc độ',
  G4: 'G4 · Gõ từ & Truy hồi',
  G5: 'G5 · Điền khuyết kép',
  G6: 'G6 · Phát hiện bẫy',
  G7: 'G7 · Cận đồng nghĩa',
  G8: 'G8 · Sắp xếp câu',
  G9: 'G9 · Paraphrase',
};

const PIXEL_GAME_STAGE_CLASS = [
  // Audio buttons (1.0x R, 0.75x S) -> crisp cream pixel bevel
  '[&_.vintage-btn-paper]:!rounded-[3px] [&_.vintage-btn-paper]:!border-2 [&_.vintage-btn-paper]:!border-[#967754] [&_.vintage-btn-paper]:!bg-[#FAF3E3] [&_.vintage-btn-paper]:!text-[#2C1A0E] [&_.vintage-btn-paper]:!shadow-[inset_0_2px_0_rgba(255,255,255,0.85),0_3px_0_#C5AE8D] [&_.vintage-btn-paper:hover]:!border-[#2A1810] [&_.vintage-btn-paper:hover]:!bg-[#FFFDF7]',
  '[&_.cozy-btn-paper]:!rounded-[3px] [&_.cozy-btn-paper]:!border-2 [&_.cozy-btn-paper]:!border-[#967754] [&_.cozy-btn-paper]:!bg-[#FAF3E3] [&_.cozy-btn-paper]:!text-[#2C1A0E] [&_.cozy-btn-paper]:!shadow-[inset_0_2px_0_rgba(255,255,255,0.85),0_3px_0_#C5AE8D]',
  // US/UK chip -> crisp cream pixel badge
  '[&_span.h-\\[30px\\].rounded-full]:!rounded-[3px] [&_span.h-\\[30px\\].rounded-full]:!border-2 [&_span.h-\\[30px\\].rounded-full]:!border-[#967754] [&_span.h-\\[30px\\].rounded-full]:!bg-[#FAF3E3] [&_span.h-\\[30px\\].rounded-full]:!text-[#2C1A0E] [&_span.h-\\[30px\\].rounded-full]:!shadow-[inset_0_2px_0_rgba(255,255,255,0.85),0_3px_0_#C5AE8D]',
  // Wordle letter tiles -> crisp square pixel tiles with raised/recessed edge
  '[&_span.rounded-\\[9px\\]]:!rounded-[3px] [&_span.rounded-\\[9px\\]]:!border-2',
  '[&_span.rounded-\\[9px\\].border-dashed]:!shadow-[inset_0_2px_0_rgba(110,80,50,0.12)]',
  '[&_span.rounded-\\[9px\\]:not(.border-dashed)]:!shadow-[inset_0_2px_0_rgba(255,255,255,0.65),0_3px_0_#9E7D54]',
  // Recessed text input -> .pixel-control look
  '[&_.vintage-input]:!rounded-[3px] [&_.vintage-input]:!border-2 [&_.vintage-input]:!border-[#B59974] [&_.vintage-input]:!bg-[#FDF9F0] [&_.vintage-input]:!text-[#2C1A0E] [&_.vintage-input]:!shadow-[inset_0_2px_0_rgba(110,80,50,0.14),0_2px_0_#DFCEB4] [&_.vintage-input:focus]:!border-[#C97A22] [&_.vintage-input:focus]:!bg-[#FFFDF7]',
  // Submit / Chấm đáp án button -> .pixel-btn-crimson look
  '[&_.vintage-btn-sienna]:!rounded-[3px] [&_.vintage-btn-sienna]:!border-2 [&_.vintage-btn-sienna]:!border-[#2A1810] [&_.vintage-btn-sienna]:!bg-gradient-to-b [&_.vintage-btn-sienna]:!from-[#E0633F] [&_.vintage-btn-sienna]:!to-[#B53D1F] [&_.vintage-btn-sienna]:!text-[#FFF6E8] [&_.vintage-btn-sienna]:!shadow-[inset_0_2px_0_rgba(255,255,255,0.38),0_4px_0_#5C1D0D] [&_.vintage-btn-sienna:active:not(:disabled)]:!translate-y-[2px]',
  // Inner soft rounded cards sharpened to 4px pixel corners
  '[&_.rounded-xl]:!rounded-[4px] [&_.rounded-2xl]:!rounded-[4px] [&_.rounded-3xl]:!rounded-[4px]',
].join(' ');

function BrassNameplateButton({
  label,
  compactLabel,
  onClick,
}: {
  label: string;
  compactLabel?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="pixel-btn-gold shrink-0 gap-1.5 px-2.5 py-1.5 text-[11.5px] whitespace-nowrap sm:px-3 sm:text-xs"
    >
      <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#2C1A0E]" strokeWidth={2.4} />
      {compactLabel ? (
        <>
          <span className="sm:hidden">{compactLabel}</span>
          <span className="hidden sm:inline">{label}</span>
        </>
      ) : (
        <span>{label}</span>
      )}
    </button>
  );
}

const ARENA_LEARNING_STEPS: readonly number[] = [10, 30];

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
  onNavigate,
}: ReviewArenaViewProps) {
  const [subTab, setSubTab] = useState<ArenaSubTab>(() => {
    if (initialSubTab) return initialSubTab;
    return dailyQueue.pendingNewDrillCount > 0 &&
      dailyQueue.reviewSessionQueue.length === 0
      ? 'new_drill'
      : 'daily_review';
  });
  const [showModePicker, setShowModePicker] = useState<boolean>(false);
  const [cardMotion, setCardMotion] = useState<'next' | 'undo'>('next');

  // Consume explicit sub-tab navigation intent from Tab 1 / Tab 2
  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
      onConsumeInitialSubTab?.();
    }
  }, [initialSubTab, onConsumeInitialSubTab]);

  // =========================================================================
  // SUB-TAB 1: LUYỆN SÂU TỪ MỚI (inNewDrillQueue === true, 3/3 distinct G)
  // =========================================================================
  const [drillMode, setDrillMode] = useState<ArenaModeFilter>('AUTO');
  const [drillActiveCard, setDrillActiveCard] = useState<DrillSessionCard | null>(
    null,
  );
  const [drillLastItemId, setDrillLastItemId] = useState<string | null>(null);
  const [drillCombo, setDrillCombo] = useState(0);
  const [drillSessionXp, setDrillSessionXp] = useState(0);
  const [drillGraduatedThisSession, setDrillGraduatedThisSession] = useState(0);
  const [drillToast, setDrillToast] = useState<string | null>(null);
  const [drillHadItemsOnEntry, setDrillHadItemsOnEntry] = useState(
    () => dailyQueue.pendingNewDrillCount > 0,
  );
  const [drillG3Key, setDrillG3Key] = useState(0);
  const drillToastTimerRef = useRef<number | null>(null);
  const isSubmittingRef = useRef<boolean>(false);

  const pendingDrillItems = useMemo(
    () => dailyQueue.newDrillQueue.map((c) => c.item),
    [dailyQueue.newDrillQueue],
  );

  // Track if user entered with pending items so 0-left triggers Celebration screen
  useEffect(() => {
    if (dailyQueue.pendingNewDrillCount > 0) {
      setDrillHadItemsOnEntry(true);
    }
  }, [dailyQueue.pendingNewDrillCount]);

  useEffect(() => {
    return () => {
      if (drillToastTimerRef.current !== null) {
        window.clearTimeout(drillToastTimerRef.current);
      }
    };
  }, []);

  const showDrillToast = useCallback((message: string) => {
    setDrillToast(message);
    if (drillToastTimerRef.current !== null) {
      window.clearTimeout(drillToastTimerRef.current);
    }
    drillToastTimerRef.current = window.setTimeout(() => {
      setDrillToast(null);
    }, 5200);
  }, []);

  const pickNextDrillCard = useCallback(
    (
      overrideMode: ArenaModeFilter = drillMode,
      avoidItemId: string | null = drillLastItemId,
      salt: number = 0,
    ): DrillSessionCard | null => {
      const queue = dailyQueue.newDrillQueue;
      if (queue.length === 0) return null;

      // Rotate away from the item just played when multiple pending words exist
      const candidatePool =
        queue.length > 1 && avoidItemId
          ? queue.filter((c) => c.item.item_id !== avoidItemId)
          : queue;
      const chosen = candidatePool[0] ?? queue[0];
      const st = statesMap[chosen.item.item_id] ?? chosen.state;

      const resolvedMode: GameMode =
        overrideMode === 'AUTO'
          ? selectNewDrillGameMode(st, salt)
          : overrideMode === 'G3'
            ? selectNewDrillGameMode(st, salt)
            : overrideMode;

      return {
        uid: `drill-${chosen.item.item_id}-${resolvedMode}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        item: chosen.item,
        gameMode: resolvedMode,
        stimulusVariant: pickNextStimulusVariant(chosen.item, st),
      };
    },
    [dailyQueue.newDrillQueue, drillLastItemId, drillMode, statesMap],
  );

  // Keep active drill card synced with pending queue when inside Sub-tab 1
  useEffect(() => {
    if (subTab !== 'new_drill') return;
    if (dailyQueue.newDrillQueue.length === 0) {
      setDrillActiveCard(null);
      return;
    }
    if (drillMode === 'G3' && dailyQueue.newDrillQueue.length >= 2) {
      return;
    }
    // Check if current card is still pending
    const stillPending =
      drillActiveCard &&
      dailyQueue.newDrillQueue.some(
        (c) => c.item.item_id === drillActiveCard.item.item_id,
      );
    if (!stillPending) {
      setDrillActiveCard(pickNextDrillCard(drillMode, drillLastItemId));
    }
  }, [
    subTab,
    dailyQueue.newDrillQueue,
    drillActiveCard,
    drillMode,
    drillLastItemId,
    pickNextDrillCard,
  ]);

  const handleSwitchDrillMode = (nextMode: ArenaModeFilter) => {
    setDrillMode(nextMode);
    if (nextMode === 'G3') {
      setDrillG3Key((k) => k + 1);
      return;
    }
    if (dailyQueue.newDrillQueue.length === 0) return;

    // Immediately switch the currently shown card to the newly selected mode
    if (drillActiveCard) {
      const st = statesMap[drillActiveCard.item.item_id];
      const resolvedMode: GameMode =
        nextMode === 'AUTO'
          ? st
            ? selectNewDrillGameMode(st, 1)
            : 'G1'
          : nextMode;
      setDrillActiveCard({
        ...drillActiveCard,
        uid: `drill-${drillActiveCard.item.item_id}-${resolvedMode}-${Date.now()}`,
        gameMode: resolvedMode,
      });
    } else {
      setDrillActiveCard(pickNextDrillCard(nextMode, null, 1));
    }
  };

  const handleDrillSingleComplete = async (outcome: GameOutcome) => {
    if (!drillActiveCard || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    try {
      const item = drillActiveCard.item;
      const mode = drillActiveCard.gameMode;
      const currentState = statesMap[item.item_id];
      const prevCompleted = currentState?.drillModesCompleted ?? [];

      const nextCompleted = outcome.isCorrect
        ? Array.from(new Set<GameMode>([...prevCompleted, mode]))
        : prevCompleted;
      const didGraduate =
        outcome.isCorrect && nextCompleted.length >= NEW_DRILL_REQUIRED_MODES;

      const xpDelta = outcome.isCorrect ? 10 : 0;

      await onCommitReview({
        item,
        outcome,
        gameMode: mode,
        stimulusVariant: drillActiveCard.stimulusVariant,
        xpDelta,
        isRetry: false,
        learningStepsMinutes: ARENA_LEARNING_STEPS,
        sourceStage: 'new_drill',
      });

      if (outcome.isCorrect) {
        setDrillCombo((c) => c + 1);
        setDrillSessionXp((x) => x + xpDelta);
      } else {
        setDrillCombo(0);
      }

      if (didGraduate) {
        setDrillGraduatedThisSession((g) => g + 1);
        playSessionFanfare();
        showDrillToast(
          `Đã tốt nghiệp "${item.term}" (${nextCompleted.join(' · ')}) → Chuyển sang Ôn Tập Hằng Ngày FSRS-6!`,
        );
      } else if (outcome.isCorrect && !prevCompleted.includes(mode)) {
        showDrillToast(
          `"${item.term}" đạt ${nextCompleted.length}/${NEW_DRILL_REQUIRED_MODES} dạng G (${nextCompleted.join(' · ')})`,
        );
      }

      setDrillLastItemId(item.item_id);

      // Advance immediately to the next remaining card in the drill queue
      const remainingQueue = dailyQueue.newDrillQueue.filter((c) =>
        didGraduate ? c.item.item_id !== item.item_id : true,
      );

      if (remainingQueue.length === 0) {
        setDrillActiveCard(null);
        return;
      }

      const rotatedPool =
        remainingQueue.length > 1
          ? remainingQueue.filter((c) => c.item.item_id !== item.item_id)
          : remainingQueue;
      const nextEntry = rotatedPool[0] ?? remainingQueue[0];
      const nextState: UserItemState =
        nextEntry.item.item_id === item.item_id && currentState
          ? {
              ...currentState,
              drillModesCompleted: nextCompleted,
              last_game_mode: mode,
              reps: currentState.reps + 1,
            }
          : statesMap[nextEntry.item.item_id] ?? nextEntry.state;

      const nextMode: GameMode =
        drillMode === 'AUTO' || drillMode === 'G3'
          ? selectNewDrillGameMode(nextState, nextCompleted.length + 1)
          : drillMode;

      setDrillActiveCard({
        uid: `drill-${nextEntry.item.item_id}-${nextMode}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        item: nextEntry.item,
        gameMode: nextMode,
        stimulusVariant: pickNextStimulusVariant(nextEntry.item, nextState),
      });
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const handleDrillG3Complete = async (results: ChunkMatchItemResult[]) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    try {
      let earned = 0;
      let graduatedBatch = 0;
      const graduatedTerms: string[] = [];

      for (const res of results) {
        const currentState = statesMap[res.item.item_id];
        const prevCompleted = currentState?.drillModesCompleted ?? [];
        const nextCompleted = res.isCorrect
          ? Array.from(new Set<GameMode>([...prevCompleted, 'G3']))
          : prevCompleted;
        const didGraduate =
          res.isCorrect && nextCompleted.length >= NEW_DRILL_REQUIRED_MODES;

        const xpDelta = res.isCorrect ? 10 : 0;
        earned += xpDelta;

        await onCommitReview({
          item: res.item,
          outcome: {
            grade: res.grade,
            isCorrect: res.isCorrect,
            mode: 'MCQ_BASIC',
            gate: 'F2',
            userAnswer: res.item.term,
            matchType: res.isCorrect ? 'EXACT' : 'WRONG',
            hintLevel: 0,
            latencyMs: 2200,
            usedSlowAudio: false,
          },
          gameMode: 'G3',
          stimulusVariant: 'meaning',
          xpDelta,
          isRetry: false,
          learningStepsMinutes: ARENA_LEARNING_STEPS,
          sourceStage: 'new_drill',
        });

        if (didGraduate) {
          graduatedBatch += 1;
          graduatedTerms.push(res.item.term);
        }
      }

      setDrillSessionXp((x) => x + earned);
      if (graduatedBatch > 0) {
        setDrillGraduatedThisSession((g) => g + graduatedBatch);
        playSessionFanfare();
        showDrillToast(
          `Hoàn thành G3 · ${graduatedBatch} từ (${graduatedTerms.slice(0, 3).join(', ')}) đã tốt nghiệp sang Ôn Tập Hằng Ngày!`,
        );
      } else {
        showDrillToast(
          'Đã ghi nhận dạng G3 ✓ · Tự động chuyển sang Auto để luyện dạng G tiếp theo.',
        );
      }

      // Automatically rotate back to AUTO after finishing a G3 chunk board so user gets fresh modes
      setDrillMode('AUTO');
      setDrillActiveCard(null);
    } finally {
      isSubmittingRef.current = false;
    }
  };

  // =========================================================================
  // SUB-TAB 2: ÔN TẬP HẰNG NGÀY (Lịch FSRS-6 — RELEARNING + DUE)
  // =========================================================================
  const [modeFilter, setModeFilter] = useState<ArenaModeFilter>('AUTO');
  const [sessionQueue, setSessionQueue] = useState<ArenaSessionEntry[]>([]);
  const [cursor, setCursor] = useState(0);
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionFinished, setSessionFinished] = useState(false);
  const [sessionSourceLabel, setSessionSourceLabel] = useState<string>('');

  // Combo Flow (NO heart/life deduction!) & XP
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [retryPassedCount, setRetryPassedCount] = useState(0);
  const [undoBanner, setUndoBanner] = useState<string | null>(null);
  const [historyStack, setHistoryStack] = useState<SessionHistoryStep[]>([]);
  const [sessionWrongItems, setSessionWrongItems] = useState<LexicalItem[]>([]);

  // Dedicated G3 batch mode state
  const [g3Items, setG3Items] = useState<LexicalItem[]>([]);

  const buildEntriesFromItems = useCallback(
    (
      source: Array<{
        item: LexicalItem;
        bucket: 'RELEARNING' | 'DUE' | 'NEW' | 'PRACTICE';
        retrievability: number;
      }>,
      selectedMode: ArenaModeFilter,
    ): ArenaSessionEntry[] => {
      return source.map((entry, idx) => {
        const st = statesMap[entry.item.item_id];
        const gameMode: GameMode =
          selectedMode === 'AUTO'
            ? st
              ? selectGameMode({
                  item: entry.item,
                  state: st,
                  statesMap,
                  reviewLogs,
                })
              : (['G1', 'G2', 'G4'][idx % 3] as GameMode)
            : selectedMode;
        const tier: 1 | 2 | 3 = st ? pickGameTier(st, gameMode) : 1;
        const stimulusVariant: StimulusVariant = st
          ? pickNextStimulusVariant(entry.item, st)
          : 'ex1';

        return {
          uid: `arena-${entry.item.item_id}-${idx}-${Date.now()}`,
          item: entry.item,
          bucket: entry.bucket,
          retrievability: entry.retrievability,
          gameMode,
          tier,
          stimulusVariant,
          isRetry: false,
        };
      });
    },
    [reviewLogs, statesMap],
  );

  const launchSession = useCallback(
    (
      kind: 'due' | 'free',
      overrideMode: ArenaModeFilter = modeFilter,
    ) => {
      setUndoBanner(null);
      setCombo(0);
      setMaxCombo(0);
      setSessionXp(0);
      setCompletedCount(0);
      setRetryPassedCount(0);
      setHistoryStack([]);
      setSessionWrongItems([]);
      setSessionFinished(false);

      const pool =
        kind === 'due'
          ? dailyQueue.reviewSessionQueue.map((c) => ({
              item: c.item,
              bucket:
                c.bucket === 'RELEARNING'
                  ? ('RELEARNING' as const)
                  : ('DUE' as const),
              retrievability: c.retrievability,
            }))
          : lexicon
              .filter(
                (it) =>
                  !statesMap[it.item_id]?.suspended &&
                  !statesMap[it.item_id]?.inNewDrillQueue,
              )
              .slice(0, 12)
              .map((item) => ({
                item,
                bucket: 'PRACTICE' as const,
                retrievability: 0.9,
              }));

      if (pool.length === 0) {
        setSessionActive(false);
        return;
      }

      if (overrideMode === 'G3') {
        setG3Items(pool.slice(0, Math.min(6, pool.length)).map((p) => p.item));
        setSessionQueue([]);
        setCursor(0);
        setSessionSourceLabel(
          kind === 'due'
            ? 'Ôn tập hằng ngày · G3 Ghép cụm'
            : 'Luyện tập tự do · G3 Ghép cụm',
        );
        setSessionActive(true);
        return;
      }

      setG3Items([]);
      const entries = buildEntriesFromItems(pool, overrideMode);
      setSessionQueue(entries);
      setCursor(0);
      setSessionSourceLabel(
        kind === 'due'
          ? dailyQueue.overloadActive
            ? `Phanh Tải: R giảm dần (${entries.length}/25 thẻ)`
            : `Lịch FSRS-6: RELEARNING → DUE (${entries.length} thẻ)`
          : `Luyện tập tự do (${entries.length} thẻ trong kho)`,
      );
      setSessionActive(true);
    },
    [
      buildEntriesFromItems,
      dailyQueue.overloadActive,
      dailyQueue.reviewSessionQueue,
      lexicon,
      modeFilter,
      statesMap,
    ],
  );

  // Auto-start Daily Review session when viewing Sub-tab 2 and due cards exist
  useEffect(() => {
    if (
      subTab === 'daily_review' &&
      !sessionActive &&
      !sessionFinished &&
      dailyQueue.reviewSessionQueue.length > 0
    ) {
      launchSession('due', modeFilter);
    }
  }, [
    subTab,
    dailyQueue.reviewSessionQueue.length,
    launchSession,
    modeFilter,
    sessionActive,
    sessionFinished,
  ]);

  const handleModeSwitch = (nextMode: ArenaModeFilter) => {
    setModeFilter(nextMode);
    if (sessionActive) {
      const kind =
        dailyQueue.reviewSessionQueue.length > 0 ? 'due' : 'free';
      launchSession(kind, nextMode);
    }
  };

  const handleCardComplete = async (outcome: GameOutcome) => {
    const activeEntry = sessionQueue[cursor];
    if (!activeEntry || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    try {
      setUndoBanner(null);
      const nextQueue = [...sessionQueue];
      let xpDelta = 0;
      const prevCombo = combo;

      if (activeEntry.isRetry) {
        if (outcome.isCorrect) {
          xpDelta = 3; // +3 XP Kiên trì, no second FSRS penalty!
          onAwardRetryXp(xpDelta);
          setSessionXp((prev) => prev + xpDelta);
          setRetryPassedCount((prev) => prev + 1);
          const nextCombo = prevCombo + 1;
          setCombo(nextCombo);
          setMaxCombo((m) => Math.max(m, nextCombo));
        } else {
          setCombo(0);
          nextQueue.push({
            ...activeEntry,
            uid: `retry-${activeEntry.item.item_id}-${Date.now()}`,
            isRetry: true,
          });
        }

        setHistoryStack((prev) => [
          ...prev,
          {
            cursorBefore: cursor,
            comboBefore: prevCombo,
            xpDelta,
            itemId: activeEntry.item.item_id,
            wasRetry: true,
          },
        ]);
      } else {
        const nextCombo = outcome.isCorrect ? prevCombo + 1 : 0;
        const comboBonus =
          outcome.isCorrect && nextCombo >= 10
            ? 5
            : outcome.isCorrect && nextCombo >= 5
              ? 3
              : outcome.isCorrect && nextCombo >= 3
                ? 2
                : 0;
        xpDelta = outcome.isCorrect
          ? (outcome.grade === 4 ? 12 : outcome.grade === 3 ? 10 : 7) + comboBonus
          : 0;

        await onCommitReview({
          item: activeEntry.item,
          outcome,
          gameMode: activeEntry.gameMode,
          stimulusVariant: activeEntry.stimulusVariant,
          xpDelta,
          isRetry: false,
          learningStepsMinutes: ARENA_LEARNING_STEPS,
          sourceStage: 'daily_review',
        });

        setCombo(nextCombo);
        if (nextCombo > maxCombo) setMaxCombo(nextCombo);
        setSessionXp((prev) => prev + xpDelta);
        setCompletedCount((c) => c + 1);

        if (!outcome.isCorrect) {
          setSessionWrongItems((prev) =>
            prev.some((it) => it.item_id === activeEntry.item.item_id)
              ? prev
              : [...prev, activeEntry.item],
          );
          const insertAt = Math.min(nextQueue.length, cursor + 5);
          nextQueue.splice(insertAt, 0, {
            ...activeEntry,
            uid: `retry-${activeEntry.item.item_id}-${Date.now()}`,
            isRetry: true,
          });
        }

        setHistoryStack((prev) => [
          ...prev,
          {
            cursorBefore: cursor,
            comboBefore: prevCombo,
            xpDelta,
            itemId: activeEntry.item.item_id,
            wasRetry: false,
          },
        ]);
      }

      setSessionQueue(nextQueue);
      const nextCursor = cursor + 1;
      if (nextCursor >= nextQueue.length) {
        playSessionFanfare();
        setSessionFinished(true);
        setSessionActive(false);
      } else {
        setCardMotion('next');
        setCursor(nextCursor);
      }
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const handleG3Complete = async (results: ChunkMatchItemResult[]) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    try {
      let earned = 0;
      let streak = combo;
      for (const res of results) {
        const xpDelta = res.isCorrect ? 10 : 3;
        earned += xpDelta;
        streak = res.isCorrect ? streak + 1 : 0;
        await onCommitReview({
          item: res.item,
          outcome: {
            grade: res.grade,
            isCorrect: res.isCorrect,
            mode: 'MCQ_BASIC',
            gate: 'F2',
            userAnswer: res.item.term,
            matchType: res.isCorrect ? 'EXACT' : 'WRONG',
            hintLevel: 0,
            latencyMs: 2200,
            usedSlowAudio: false,
          },
          gameMode: 'G3',
          stimulusVariant: 'meaning',
          xpDelta,
          isRetry: false,
          learningStepsMinutes: ARENA_LEARNING_STEPS,
          sourceStage: 'daily_review',
        });
        if (!res.isCorrect) {
          setSessionWrongItems((prev) =>
            prev.some((it) => it.item_id === res.item.item_id)
              ? prev
              : [...prev, res.item],
          );
        }
      }
      setCombo(streak);
      setMaxCombo((m) => Math.max(m, streak));
      setSessionXp((prev) => prev + earned);
      setCompletedCount((c) => c + results.length);
      playSessionFanfare();
      setSessionFinished(true);
      setSessionActive(false);
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const handleUndo = async () => {
    const undone = await onUndoLast();
    if (!undone) {
      setUndoBanner('Chưa có lượt ôn tập nào để hoàn tác.');
      return;
    }

    const lastStep = historyStack[historyStack.length - 1];
    if (lastStep && !lastStep.wasRetry && sessionQueue.length > 0) {
      setSessionQueue((prev) => {
        const idxToDrop = prev.findIndex(
          (entry, idx) =>
            idx > lastStep.cursorBefore &&
            entry.isRetry &&
            entry.item.item_id === lastStep.itemId,
        );
        if (idxToDrop === -1) return prev;
        const copy = [...prev];
        copy.splice(idxToDrop, 1);
        return copy;
      });
      setCardMotion('undo');
      setCursor(lastStep.cursorBefore);
      setCombo(lastStep.comboBefore);
      setSessionXp((prev) => Math.max(0, prev - lastStep.xpDelta));
      setCompletedCount((c) => Math.max(0, c - 1));
      setHistoryStack((prev) => prev.slice(0, -1));
      setSessionFinished(false);
      setSessionActive(true);
    }

    const restoredS = undone.next_state.stability.toFixed(2);
    const restoredD = undone.next_state.difficulty.toFixed(2);
    setUndoBanner(
      `Đã hoàn tác (voided = true) · Khôi phục ${undone.item_id}: S = ${restoredS}, D = ${restoredD}, trạng thái ${undone.next_state.state}, XP ${
        undone.xp_delta ?? 0
      }.`,
    );
  };

  // =========================================================================
  // SUB-TAB 3: LUYỆN NHUẦN NHUYỄN (CHỈ TỪ ĐÃ HỌC — XOAY VÒNG VÔ TẬN G1–G9)
  // =========================================================================
  const [fluencyScope, setFluencyScope] = useState<FluencyScope>('all');
  const [fluencyMode, setFluencyMode] = useState<ArenaModeFilter>('AUTO');
  const [fluencyQueue, setFluencyQueue] = useState<FluencyEntry[]>([]);
  const [fluencyCursor, setFluencyCursor] = useState(0);
  const [fluencyRound, setFluencyRound] = useState(1);
  const [fluencyAnswered, setFluencyAnswered] = useState(0);
  const [fluencyCombo, setFluencyCombo] = useState(0);
  const [fluencyMaxCombo, setFluencyMaxCombo] = useState(0);
  const [fluencyXp, setFluencyXp] = useState(0);
  const [fluencyPaused, setFluencyPaused] = useState(false);
  const [fluencyG3Batch, setFluencyG3Batch] = useState<LexicalItem[]>([]);
  const [fluencyG3Key, setFluencyG3Key] = useState(0);
  const [fluencyMistakeCounts, setFluencyMistakeCounts] = useState<
    Record<string, number>
  >({});

  const fluencyRecentModesRef = useRef<Record<string, GameMode[]>>({});
  const fluencyLastGlobalModeRef = useRef<GameMode | null>(null);
  const fluencyWrongIdsRoundRef = useRef<Set<string>>(new Set());
  const fluencySlowIdsRoundRef = useRef<Set<string>>(new Set());
  const fluencyStepCounterRef = useRef<number>(0);

  // Strict learned-only pool in current studyLevelMode (REVIEW or RELEARNING, never NEW / inNewDrillQueue)
  const learnedItems = useMemo(() => {
    return lexicon.filter((item) => {
      const st = statesMap[item.item_id];
      return Boolean(
        st &&
          !st.suspended &&
          (st.state === 'REVIEW' || st.state === 'RELEARNING') &&
          st.inNewDrillQueue !== true,
      );
    });
  }, [lexicon, statesMap]);

  const todayLearnedItems = useMemo(() => {
    return learnedItems.filter(
      (item) => statesMap[item.item_id]?.graduatedTodayDay === dailyQueue.studyDay,
    );
  }, [dailyQueue.studyDay, learnedItems, statesMap]);

  const weakLearnedItems = useMemo(() => {
    if (learnedItems.length === 0) return [];
    const scored = learnedItems.map((item) => {
      const st = statesMap[item.item_id];
      const lapses = st?.lapses ?? 0;
      const diff = st?.difficulty ?? 5;
      const stab = st?.stability ?? 1;
      const isMarkedWeak = lapses > 0 || diff >= 6.5 || stab < 7;
      const weaknessScore = lapses * 25 + diff * 3 - stab;
      return { item, isMarkedWeak, weaknessScore };
    });
    scored.sort((a, b) => b.weaknessScore - a.weaknessScore);
    const strictWeak = scored.filter((x) => x.isMarkedWeak).map((x) => x.item);
    if (strictWeak.length > 0) return strictWeak;
    return scored.slice(0, Math.min(30, scored.length)).map((x) => x.item);
  }, [learnedItems, statesMap]);

  const activeFluencyPool = useMemo(() => {
    if (fluencyScope === 'today') return todayLearnedItems;
    if (fluencyScope === 'weak') return weakLearnedItems;
    return learnedItems;
  }, [fluencyScope, learnedItems, todayLearnedItems, weakLearnedItems]);

  const buildFluencyRoundEntries = useCallback(
    (
      pool: readonly LexicalItem[],
      selectedMode: ArenaModeFilter,
      wrongIds: ReadonlySet<string>,
      slowIds: ReadonlySet<string>,
      avoidFirstItemId: string | null = null,
    ): FluencyEntry[] => {
      if (pool.length === 0) return [];

      const priorityWrong = shuffleList(
        pool.filter((it) => wrongIds.has(it.item_id)),
      );
      const prioritySlow = shuffleList(
        pool.filter(
          (it) => !wrongIds.has(it.item_id) && slowIds.has(it.item_id),
        ),
      );
      const remaining = shuffleList(
        pool.filter(
          (it) => !wrongIds.has(it.item_id) && !slowIds.has(it.item_id),
        ),
      );

      const ordered = [...priorityWrong, ...prioritySlow, ...remaining];
      if (
        ordered.length > 1 &&
        avoidFirstItemId &&
        ordered[0].item_id === avoidFirstItemId
      ) {
        const first = ordered.shift()!;
        ordered.splice(Math.min(2, ordered.length), 0, first);
      }

      let runningGlobalMode = fluencyLastGlobalModeRef.current;
      const stamp = Date.now();

      return ordered.map((item, idx) => {
        const st = statesMap[item.item_id];
        fluencyStepCounterRef.current += 1;
        const stepIndex = fluencyStepCounterRef.current;

        const gameMode: GameMode =
          selectedMode === 'AUTO' || selectedMode === 'G3'
            ? pickFluencyAutoMode({
                itemId: item.item_id,
                itemLastMode: st?.last_game_mode ?? null,
                globalLastMode: runningGlobalMode,
                recentModesByItem: fluencyRecentModesRef.current,
                stepIndex,
              })
            : selectedMode;

        runningGlobalMode = gameMode;
        const stimulusVariant: StimulusVariant = st
          ? pickNextStimulusVariant(item, st)
          : 'ex1';

        return {
          uid: `fluency-${item.item_id}-${gameMode}-${stamp}-${idx}`,
          item,
          gameMode,
          stimulusVariant,
          isMissReinsert: false,
        };
      });
    },
    [statesMap],
  );

  const startFluencyFresh = useCallback(
    (
      pool: readonly LexicalItem[],
      selectedMode: ArenaModeFilter,
      resetCounters: boolean,
    ) => {
      setFluencyPaused(false);
      if (resetCounters) {
        setFluencyRound(1);
        setFluencyAnswered(0);
        setFluencyCombo(0);
        setFluencyMaxCombo(0);
        setFluencyXp(0);
        setFluencyMistakeCounts({});
        fluencyWrongIdsRoundRef.current = new Set();
        fluencySlowIdsRoundRef.current = new Set();
      }

      if (pool.length === 0) {
        setFluencyQueue([]);
        setFluencyG3Batch([]);
        setFluencyCursor(0);
        return;
      }

      if (selectedMode === 'G3') {
        const shuffled = shuffleList(pool);
        setFluencyG3Batch(shuffled.slice(0, Math.min(5, shuffled.length)));
        setFluencyG3Key((k) => k + 1);
        setFluencyQueue([]);
        setFluencyCursor(0);
        return;
      }

      const entries = buildFluencyRoundEntries(
        pool,
        selectedMode,
        fluencyWrongIdsRoundRef.current,
        fluencySlowIdsRoundRef.current,
        null,
      );
      setFluencyG3Batch([]);
      setFluencyQueue(entries);
      setFluencyCursor(0);
    },
    [buildFluencyRoundEntries],
  );

  // Auto-initialize Fluency Loop when entering Sub-tab 3 (or when level mode / pool changes)
  useEffect(() => {
    if (subTab !== 'fluency_loop' || fluencyPaused) return;
    if (activeFluencyPool.length === 0) {
      if (fluencyQueue.length > 0) setFluencyQueue([]);
      if (fluencyG3Batch.length > 0) setFluencyG3Batch([]);
      return;
    }

    if (fluencyMode === 'G3') {
      if (fluencyG3Batch.length === 0) {
        const shuffled = shuffleList(activeFluencyPool);
        setFluencyG3Batch(shuffled.slice(0, Math.min(5, shuffled.length)));
        setFluencyG3Key((k) => k + 1);
      }
      return;
    }

    const currentEntry = fluencyQueue[fluencyCursor];
    const poolIds = new Set(activeFluencyPool.map((it) => it.item_id));
    if (!currentEntry || !poolIds.has(currentEntry.item.item_id)) {
      const entries = buildFluencyRoundEntries(
        activeFluencyPool,
        fluencyMode,
        fluencyWrongIdsRoundRef.current,
        fluencySlowIdsRoundRef.current,
        null,
      );
      setFluencyQueue(entries);
      setFluencyCursor(0);
    }
  }, [
    subTab,
    fluencyPaused,
    activeFluencyPool,
    fluencyMode,
    fluencyQueue,
    fluencyCursor,
    fluencyG3Batch.length,
    buildFluencyRoundEntries,
  ]);

  const handleSwitchFluencyScope = (nextScope: FluencyScope) => {
    setFluencyScope(nextScope);
    const nextPool =
      nextScope === 'today'
        ? todayLearnedItems
        : nextScope === 'weak'
          ? weakLearnedItems
          : learnedItems;
    startFluencyFresh(nextPool, fluencyMode, false);
  };

  const handleSwitchFluencyMode = (nextMode: ArenaModeFilter) => {
    setFluencyMode(nextMode);
    if (nextMode === 'G3') {
      startFluencyFresh(activeFluencyPool, 'G3', false);
      return;
    }
    setFluencyPaused(false);
    if (activeFluencyPool.length === 0) return;

    // Immediately switch the currently shown card if already playing
    const activeCard = fluencyQueue[fluencyCursor];
    if (activeCard) {
      const st = statesMap[activeCard.item.item_id];
      fluencyStepCounterRef.current += 1;
      const resolvedMode: GameMode =
        nextMode === 'AUTO'
          ? pickFluencyAutoMode({
              itemId: activeCard.item.item_id,
              itemLastMode: st?.last_game_mode ?? null,
              globalLastMode: fluencyLastGlobalModeRef.current,
              recentModesByItem: fluencyRecentModesRef.current,
              stepIndex: fluencyStepCounterRef.current,
            })
          : nextMode;

      const updatedQueue = [...fluencyQueue];
      updatedQueue[fluencyCursor] = {
        ...activeCard,
        uid: `fluency-${activeCard.item.item_id}-${resolvedMode}-${Date.now()}`,
        gameMode: resolvedMode,
      };
      // Also update upcoming cards in this round when selecting a manual mode
      if (nextMode !== 'AUTO') {
        for (let i = fluencyCursor + 1; i < updatedQueue.length; i++) {
          updatedQueue[i] = {
            ...updatedQueue[i],
            gameMode: nextMode,
          };
        }
      }
      setFluencyG3Batch([]);
      setFluencyQueue(updatedQueue);
    } else {
      startFluencyFresh(activeFluencyPool, nextMode, false);
    }
  };

  const handleFluencyCardComplete = async (outcome: GameOutcome) => {
    const activeCard = fluencyQueue[fluencyCursor];
    if (!activeCard || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    try {
      const item = activeCard.item;
      const mode = activeCard.gameMode;

      // Track per-item recent modes (keep last 6) & global last mode
      const prevRecent = fluencyRecentModesRef.current[item.item_id] ?? [];
      fluencyRecentModesRef.current[item.item_id] = [
        ...prevRecent.filter((m) => m !== mode),
        mode,
      ].slice(-6);
      fluencyLastGlobalModeRef.current = mode;

      const nextCombo = outcome.isCorrect ? fluencyCombo + 1 : 0;
      const comboBonus =
        outcome.isCorrect && nextCombo >= 10
          ? 5
          : outcome.isCorrect && nextCombo >= 5
            ? 3
            : outcome.isCorrect && nextCombo >= 3
              ? 2
              : 0;
      const xpDelta = outcome.isCorrect
        ? (outcome.grade === 4 ? 12 : outcome.grade === 3 ? 10 : 8) + comboBonus
        : 0;

      await onCommitReview({
        item,
        outcome,
        gameMode: mode,
        stimulusVariant: activeCard.stimulusVariant,
        xpDelta,
        isRetry: activeCard.isMissReinsert,
        learningStepsMinutes: ARENA_LEARNING_STEPS,
        sourceStage: 'fluency_loop',
      });

      setFluencyAnswered((n) => n + 1);
      setFluencyCombo(nextCombo);
      setFluencyMaxCombo((m) => Math.max(m, nextCombo));
      setFluencyXp((x) => x + xpDelta);

      const nextQueue = [...fluencyQueue];

      if (!outcome.isCorrect) {
        fluencyWrongIdsRoundRef.current.add(item.item_id);
        setFluencyMistakeCounts((prev) => ({
          ...prev,
          [item.item_id]: (prev[item.item_id] ?? 0) + 1,
        }));

        // Re-insert 2–3 cards later with a DIFFERENT G mode to reinforce memory
        const insertAt = Math.min(nextQueue.length, fluencyCursor + 3);
        const neighborBeforeMode = nextQueue[insertAt - 1]?.gameMode ?? mode;
        fluencyStepCounterRef.current += 1;
        const reinforceMode: GameMode =
          fluencyMode === 'AUTO'
            ? pickFluencyAutoMode({
                itemId: item.item_id,
                itemLastMode: mode,
                globalLastMode: neighborBeforeMode,
                recentModesByItem: fluencyRecentModesRef.current,
                stepIndex: fluencyStepCounterRef.current,
                excludeMode: mode,
              })
            : pickFluencyAutoMode({
                itemId: item.item_id,
                itemLastMode: mode,
                globalLastMode: mode,
                recentModesByItem: fluencyRecentModesRef.current,
                stepIndex: fluencyStepCounterRef.current,
                excludeMode: mode,
              });
        const st = statesMap[item.item_id];

        nextQueue.splice(insertAt, 0, {
          uid: `fluency-miss-${item.item_id}-${reinforceMode}-${Date.now()}`,
          item,
          gameMode: reinforceMode,
          stimulusVariant: st ? pickNextStimulusVariant(item, st) : 'ex1',
          isMissReinsert: true,
        });
      } else if (outcome.latencyMs >= 6500 || outcome.grade <= 2) {
        fluencySlowIdsRoundRef.current.add(item.item_id);
      }

      const nextCursor = fluencyCursor + 1;
      if (nextCursor >= nextQueue.length) {
        // Seamless endless rollover -> Round N+1 prioritizing wrong & slow items first!
        const nextRoundEntries = buildFluencyRoundEntries(
          activeFluencyPool,
          fluencyMode,
          fluencyWrongIdsRoundRef.current,
          fluencySlowIdsRoundRef.current,
          item.item_id,
        );
        fluencyWrongIdsRoundRef.current = new Set();
        fluencySlowIdsRoundRef.current = new Set();
        setFluencyRound((r) => r + 1);
        setFluencyQueue(nextRoundEntries);
        setFluencyCursor(0);
      } else {
        // In AUTO mode, guarantee the very next card never repeats the mode just played
        if (fluencyMode === 'AUTO' && nextQueue[nextCursor].gameMode === mode) {
          const upcomingItem = nextQueue[nextCursor].item;
          const upcomingState = statesMap[upcomingItem.item_id];
          fluencyStepCounterRef.current += 1;
          const freshMode = pickFluencyAutoMode({
            itemId: upcomingItem.item_id,
            itemLastMode: upcomingState?.last_game_mode ?? null,
            globalLastMode: mode,
            recentModesByItem: fluencyRecentModesRef.current,
            stepIndex: fluencyStepCounterRef.current,
            excludeMode: mode,
          });
          nextQueue[nextCursor] = {
            ...nextQueue[nextCursor],
            uid: `fluency-${upcomingItem.item_id}-${freshMode}-${Date.now()}`,
            gameMode: freshMode,
          };
        }
        setFluencyQueue(nextQueue);
        setFluencyCursor(nextCursor);
      }
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const handleFluencyG3Complete = async (results: ChunkMatchItemResult[]) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    try {
      let earned = 0;
      let runningCombo = fluencyCombo;
      const missedIds = new Set<string>();

      for (const res of results) {
        const xpDelta = res.isCorrect ? 10 : 0;
        earned += xpDelta;
        runningCombo = res.isCorrect ? runningCombo + 1 : 0;
        if (!res.isCorrect) {
          missedIds.add(res.item.item_id);
        }

        await onCommitReview({
          item: res.item,
          outcome: {
            grade: res.grade,
            isCorrect: res.isCorrect,
            mode: 'MCQ_BASIC',
            gate: 'F2',
            userAnswer: res.item.term,
            matchType: res.isCorrect ? 'EXACT' : 'WRONG',
            hintLevel: 0,
            latencyMs: 2200,
            usedSlowAudio: false,
          },
          gameMode: 'G3',
          stimulusVariant: 'meaning',
          xpDelta,
          isRetry: false,
          learningStepsMinutes: ARENA_LEARNING_STEPS,
          sourceStage: 'fluency_loop',
        });
      }

      setFluencyAnswered((n) => n + results.length);
      setFluencyCombo(runningCombo);
      setFluencyMaxCombo((m) => Math.max(m, runningCombo));
      setFluencyXp((x) => x + earned);
      setFluencyRound((r) => r + 1);

      // Deal the next continuous G3 batch prioritizing missed items
      const priority = activeFluencyPool.filter((it) => missedIds.has(it.item_id));
      const others = shuffleList(
        activeFluencyPool.filter((it) => !missedIds.has(it.item_id)),
      );
      const nextBatch = [...priority, ...others].slice(
        0,
        Math.min(5, activeFluencyPool.length),
      );
      setFluencyG3Batch(nextBatch);
      setFluencyG3Key((k) => k + 1);
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const handleJumpToFluency = () => {
    setFluencyPaused(false);
    setSubTab('fluency_loop');
  };

  const activeEntry = sessionQueue[cursor] ?? null;
  const activeState = activeEntry
    ? statesMap[activeEntry.item.item_id]
    : undefined;

  const fluencyActiveEntry = fluencyQueue[fluencyCursor] ?? null;
  const fluencyActiveState = fluencyActiveEntry
    ? statesMap[fluencyActiveEntry.item.item_id]
    : undefined;

  const drillActiveState = drillActiveCard
    ? statesMap[drillActiveCard.item.item_id]
    : undefined;
  const drillCompletedModes = drillActiveState?.drillModesCompleted ?? [];
  const drillModeAlreadyPassed =
    drillActiveCard !== null &&
    drillCompletedModes.includes(drillActiveCard.gameMode);

  const drillDistractorPool = useMemo(
    () =>
      drillActiveCard
        ? buildGameDistractorPool(lexicon, allLexicon, drillActiveCard.item)
        : lexicon,
    [lexicon, allLexicon, drillActiveCard],
  );

  const dailyDistractorPool = useMemo(
    () =>
      activeEntry
        ? buildGameDistractorPool(lexicon, allLexicon, activeEntry.item)
        : lexicon,
    [lexicon, allLexicon, activeEntry],
  );

  const fluencyDistractorPool = useMemo(
    () =>
      fluencyActiveEntry
        ? buildGameDistractorPool(lexicon, allLexicon, fluencyActiveEntry.item)
        : lexicon,
    [lexicon, allLexicon, fluencyActiveEntry],
  );

  const totalDueNow =
    dailyQueue.totalRelearningCount + dailyQueue.totalDueCount;

  const progressPct = useMemo(() => {
    if (modeFilter === 'G3' && g3Items.length > 0) {
      return sessionFinished ? 100 : 35;
    }
    if (sessionQueue.length === 0) return sessionFinished ? 100 : 0;
    return Math.min(100, Math.round((cursor / sessionQueue.length) * 100));
  }, [cursor, g3Items.length, modeFilter, sessionFinished, sessionQueue.length]);

  const retentionTargetPct = Math.round(settings.desired_retention * 100);
  const activeModeSheetValue: ArenaModeFilter =
    subTab === 'daily_review'
      ? modeFilter
      : subTab === 'new_drill'
        ? drillMode
        : fluencyMode;
  const handleSelectModeFromWheel = (next: ArenaModeFilter) => {
    if (subTab === 'daily_review') {
      handleModeSwitch(next);
    } else if (subTab === 'new_drill') {
      handleSwitchDrillMode(next);
    } else {
      handleSwitchFluencyMode(next);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4 pb-24 sm:pb-10">
      {/* Compact Header & Dark Walnut 3-Mode Segmented Control */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="pixel-hero-title text-2xl tracking-wide sm:text-3xl">
          {subTab === 'new_drill'
            ? 'Luyện sâu từ mới'
            : subTab === 'daily_review'
              ? 'Ôn tập hằng ngày'
              : 'Luyện nhuần nhuyễn'}
        </h1>

        <div className="-mx-1 max-w-full overflow-x-auto px-1">
          <div
            role="tablist"
            aria-label="Chọn chế độ ôn tập"
            className="pixel-segmented inline-flex flex-nowrap items-center gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'new_drill'}
              onClick={() => setSubTab('new_drill')}
              className={`shrink-0 px-2.5 py-1.5 text-[11.5px] whitespace-nowrap sm:px-3 sm:text-xs ${
                subTab === 'new_drill' ? 'pixel-btn-gold' : 'pixel-segmented-item'
              }`}
            >
              <Layers className="h-3.5 w-3.5 shrink-0" />
              <span>Luyện sâu</span>
              {dailyQueue.pendingNewDrillCount > 0 && (
                <span className="font-mono text-[10.5px] font-bold tabular-nums opacity-90 sm:text-[11px]">
                  {dailyQueue.pendingNewDrillCount}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'daily_review'}
              onClick={() => setSubTab('daily_review')}
              className={`shrink-0 px-2.5 py-1.5 text-[11.5px] whitespace-nowrap sm:px-3 sm:text-xs ${
                subTab === 'daily_review' ? 'pixel-btn-gold' : 'pixel-segmented-item'
              }`}
            >
              <CalendarCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Hằng ngày</span>
              {totalDueNow > 0 && (
                <span className="font-mono text-[10.5px] font-bold tabular-nums opacity-95 sm:text-[11px]">
                  {totalDueNow}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'fluency_loop'}
              onClick={() => setSubTab('fluency_loop')}
              className={`shrink-0 px-2.5 py-1.5 text-[11.5px] whitespace-nowrap sm:px-3 sm:text-xs ${
                subTab === 'fluency_loop' ? 'pixel-btn-gold' : 'pixel-segmented-item'
              }`}
            >
              <InfinityIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Nhuần nhuyễn</span>
              <span className="font-mono text-[10.5px] font-semibold tabular-nums opacity-85 sm:text-[11px]">
                {learnedItems.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* MỤC CON 1: LUYỆN SÂU TỪ MỚI (TẦNG 1 — 3/3 DẠNG G KHÁC NHAU)          */}
      {/* =================================================================== */}
      {subTab === 'new_drill' && (
        <div className="animate-glass-enter space-y-3">
          {/* Compact Pixel Parchment Bar (opens ModeWheelModal) */}
          <div className="pixel-subcard !border-[#2A1810] !bg-[#FCF7EC] px-3 py-2.5 !shadow-[inset_0_2px_0_#FFFDF7,0_4px_0_#C4AD87,0_6px_0_rgba(24,12,6,0.42)] sm:px-4">
            <div className="flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-[11px] font-bold tracking-wide text-[#6E5038] uppercase">
                    Chờ luyện
                  </span>
                  <span className="font-mono text-[15px] leading-none font-black text-[#2C1A0E] tabular-nums">
                    {dailyQueue.pendingNewDrillCount}{' '}
                    <span className="font-sans text-[11px] font-bold text-[#6E5038]">từ</span>
                  </span>
                  <span className="pixel-badge !py-[1px] !text-[10.5px]">
                    {drillMode === 'AUTO' ? 'Tự động' : drillMode}
                  </span>
                  {drillCombo > 0 && (
                    <span className="pixel-badge !border-[#8A531E] !bg-[#FBE9B7] !py-[1px] font-mono !text-[10.5px] !text-[#6B3912] tabular-nums">
                      <Flame className="h-3 w-3 text-[#C86E22]" />
                      {drillCombo}x
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] font-medium text-[#6E5038]">
                  Đạt 3/3 dạng để tốt nghiệp
                </p>
              </div>
              <BrassNameplateButton
                label="Chọn dạng G1–G9"
                compactLabel="Chọn dạng"
                onClick={() => setShowModePicker(true)}
              />
            </div>
          </div>

          {/* Graduation / Progress Toast */}
          {drillToast && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-[4px] border-2 border-[#355A2B] bg-[#DCEBD8] px-4 py-3 text-xs font-semibold text-[#1F3A18] shadow-[0_3px_0_rgba(42,24,16,0.2)]"
            >
              <span className="flex items-center gap-2">
                <GraduationCap className="h-4 w-4 shrink-0 text-[#355A2B]" />
                <span>{drillToast}</span>
              </span>
              <button
                type="button"
                onClick={() => setDrillToast(null)}
                className="pixel-btn-cream px-2 py-1 text-xs"
              >
                Ẩn
              </button>
            </div>
          )}

          {/* Case A: 0 Pending Drill Words -> Celebration or Empty Launcher */}
          {dailyQueue.pendingNewDrillCount === 0 ? (
            <section className="pixel-modal p-8 text-center">
              <div className="mb-3 flex justify-center">
                <VintageLeatherSealEmblem
                  label="LUYỆN SÂU"
                  className="h-9 w-28 text-[#8C5E32]/55"
                />
              </div>
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[4px] border-2 border-[#2A1810] bg-[#DCEBD8] text-[#1F3A18] shadow-[0_3px_0_#355A2B]">
                {drillHadItemsOnEntry || drillGraduatedThisSession > 0 ? (
                  <Award className="h-7 w-7" />
                ) : (
                  <Layers className="h-7 w-7" />
                )}
              </div>

              <h2 className="font-vintage mt-4 text-2xl font-bold tracking-tight text-[#2C1A0E]">
                {drillHadItemsOnEntry || drillGraduatedThisSession > 0
                  ? 'Xuất sắc! Toàn bộ từ mới đã tốt nghiệp!'
                  : 'Chưa có từ mới nào đang chờ Luyện Sâu'}
              </h2>

              <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#5B402A]">
                {drillHadItemsOnEntry || drillGraduatedThisSession > 0 ? (
                  <>
                    Tất cả từ trong bể Luyện Sâu đã hoàn thành đủ{' '}
                    <strong className="font-mono text-[#3B5E45]">
                      3/3 dạng game G1–G9
                    </strong>{' '}
                    và chính thức gia nhập lịch <strong>Ôn Tập Hằng Ngày FSRS-6</strong>.
                  </>
                ) : (
                  <>
                    Khi bạn học xong từ mới ở <strong>Tab 1 (Học Mới)</strong>, các từ
                    sẽ tự gom về đây để luyện sâu đủ 3 dạng game G1–G9 trước khi bước vào
                    lịch Ôn Tập Hằng Ngày.
                  </>
                )}
              </p>

              {(drillGraduatedThisSession > 0 || drillSessionXp > 0) && (
                <div className="mx-auto mt-5 grid max-w-sm grid-cols-2 gap-3">
                  <div className="pixel-subcard p-3.5">
                    <p className="text-xs text-[#6E5038]">
                      Vừa tốt nghiệp
                    </p>
                    <p className="mt-1 font-mono text-2xl font-extrabold text-[#3B5E45] tabular-nums">
                      {drillGraduatedThisSession} từ
                    </p>
                  </div>
                  <div className="pixel-subcard p-3.5">
                    <p className="text-xs text-[#6E5038]">
                      XP Luyện Sâu
                    </p>
                    <p className="mt-1 font-mono text-2xl font-extrabold text-[#9E4F19] tabular-nums">
                      +{drillSessionXp}
                    </p>
                  </div>
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setSubTab('daily_review')}
                  className="pixel-btn-gold px-5 py-3 text-sm whitespace-nowrap"
                >
                  <CalendarCheck className="h-4 w-4" />
                  <span>Sang Ôn Tập Hằng Ngày</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('learn')}
                  className="pixel-btn-cream px-5 py-3 text-sm whitespace-nowrap"
                >
                  <BookOpen className="h-4 w-4 text-[#9E4F19]" />
                  <span>Học Thêm Từ Mới</span>
                </button>
              </div>
            </section>
          ) : drillMode === 'G3' ? (
            /* Case B: G3 Chunk Match on Pending Drill Words */
            pendingDrillItems.length >= 2 ? (
              <div className={`animate-glass-enter space-y-3 ${PIXEL_GAME_STAGE_CLASS}`}>
                <div className="pixel-subcard flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                  <span className="font-semibold text-[#2C1A0E]">
                    G3 Ghép cụm · {Math.min(5, pendingDrillItems.length)} từ chờ Luyện Sâu
                  </span>
                  <span className="font-mono text-[#6E5038]">
                    Ghép đúng sẽ cộng mốc G3 ✓ vào tiến độ 3/3 cho từng từ
                  </span>
                </div>
                <Game3ChunkMatch
                  key={`drill-g3-${drillG3Key}`}
                  items={pendingDrillItems.slice(0, 5)}
                  accent={settings.voice_accent}
                  onComplete={(results) => void handleDrillG3Complete(results)}
                />
              </div>
            ) : (
              <div className="pixel-subcard border-[#8A531E] bg-[#FBE9B7] p-5 text-sm text-[#2C1A0E]">
                <p className="font-bold">
                  G3 Ghép cụm cần tối thiểu 2 từ đang chờ Luyện Sâu (hiện còn 1 từ).
                </p>
                <p className="mt-1 text-xs text-[#5B402A]">
                  Hãy chuyển sang <strong>Tự động (Auto)</strong> hoặc chọn G1, G2, G4–G9 để hoàn thành từ cuối cùng này!
                </p>
                <button
                  type="button"
                  onClick={() => handleSwitchDrillMode('AUTO')}
                  className="pixel-btn-gold mt-3 px-4 py-2 text-xs"
                >
                  Chuyển sang Tự động (Auto)
                </button>
              </div>
            )
          ) : (
            /* Case C: Active Single-Card Drill Stage (G1, G2, G4–G9) */
            drillActiveCard &&
            drillActiveState && (
              <div className="space-y-3">
                {/* Per-Card Drill Progress Strip: Đã qua k/3 dạng G khác nhau */}
                <div className="pixel-subcard px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-[#2C1A0E] tabular-nums">
                        Đã qua {Math.min(drillCompletedModes.length, NEW_DRILL_REQUIRED_MODES)}/
                        {NEW_DRILL_REQUIRED_MODES} dạng G khác nhau
                      </span>

                      <div className="flex items-center gap-1">
                        {[0, 1, 2].map((slotIdx) => {
                          const passed = slotIdx < drillCompletedModes.length;
                          return (
                            <span
                              key={slotIdx}
                              className={`h-2.5 w-6 rounded-[2px] border border-[#2A1810] transition-colors ${
                                passed
                                  ? 'bg-[#39D353]'
                                  : 'bg-[#3B2418]/25'
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>

                    {/* Badges for Completed G Modes */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {drillCompletedModes.length > 0 ? (
                        drillCompletedModes.map((gm) => (
                          <span
                            key={gm}
                            className="pixel-badge !border-[#355A2B] !bg-[#DCEBD8] font-mono text-[11px] font-bold !text-[#1F3A18]"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>{gm} ✓</span>
                          </span>
                        ))
                      ) : (
                        <span className="font-mono text-[11px] text-[#6E5038]">
                          Chưa qua dạng G nào · Đang chơi {drillActiveCard.gameMode}
                        </span>
                      )}
                    </div>
                  </div>

                  {drillModeAlreadyPassed && (
                    <p className="mt-2 text-[11px] font-medium text-[#8E531A]">
                      Lưu ý: Từ này đã đạt {drillActiveCard.gameMode} ✓ trước đó — hãy bấm{' '}
                      <button
                        type="button"
                        onClick={() => handleSwitchDrillMode('AUTO')}
                        className="font-bold text-[#9E4F19] underline"
                      >
                        Tự động (Auto)
                      </button>{' '}
                      hoặc chọn một dạng G khác để cộng thêm mốc vào 3/3!
                    </p>
                  )}
                </div>

                {/* Game Stage (All G1–G9 unlocked, smooth glassEnter per card) */}
                <div key={drillActiveCard.uid} className={`animate-glass-enter ${PIXEL_GAME_STAGE_CLASS}`}>
                {drillActiveCard.gameMode === 'G1' && (
                  <Game1Reflex
                    key={drillActiveCard.uid}
                    item={drillActiveCard.item}
                    userState={drillActiveState}
                    lexicon={drillDistractorPool}
                    tier={1}
                    accent={settings.voice_accent}
                    combo={drillCombo}
                    onComplete={(outcome) => void handleDrillSingleComplete(outcome)}
                  />
                )}

                {drillActiveCard.gameMode === 'G2' && (
                  <Game2AudioSpy
                    key={drillActiveCard.uid}
                    cardKey={`${drillActiveCard.uid}_${drillActiveCard.item.item_id}_G2_T1`}
                    item={drillActiveCard.item}
                    userState={drillActiveState}
                    lexicon={drillDistractorPool}
                    tier={1}
                    accent={settings.voice_accent}
                    combo={drillCombo}
                    onComplete={(outcome) => void handleDrillSingleComplete(outcome)}
                  />
                )}

                {drillActiveCard.gameMode === 'G4' && (
                  <Game4WordleRecall
                    key={drillActiveCard.uid}
                    item={drillActiveCard.item}
                    userState={drillActiveState}
                    tier={1}
                    stimulusVariant={drillActiveCard.stimulusVariant}
                    accent={settings.voice_accent}
                    combo={drillCombo}
                    onComplete={(outcome) => void handleDrillSingleComplete(outcome)}
                  />
                )}

                {drillActiveCard.gameMode === 'G5' && (
                  <Game5DualCloze
                    key={drillActiveCard.uid}
                    item={drillActiveCard.item}
                    userState={drillActiveState}
                    tier={1}
                    accent={settings.voice_accent}
                    combo={drillCombo}
                    onComplete={(outcome) => void handleDrillSingleComplete(outcome)}
                  />
                )}

                {drillActiveCard.gameMode === 'G6' && (
                  <Game6TrapBuster
                    key={drillActiveCard.uid}
                    item={drillActiveCard.item}
                    userState={drillActiveState}
                    lexicon={drillDistractorPool}
                    tier={1}
                    accent={settings.voice_accent}
                    combo={drillCombo}
                    onComplete={(outcome) => void handleDrillSingleComplete(outcome)}
                  />
                )}

                {drillActiveCard.gameMode === 'G7' && (
                  <Game7SynonymShowdown
                    key={drillActiveCard.uid}
                    item={drillActiveCard.item}
                    userState={drillActiveState}
                    lexicon={drillDistractorPool}
                    accent={settings.voice_accent}
                    combo={drillCombo}
                    onComplete={(outcome) => void handleDrillSingleComplete(outcome)}
                  />
                )}

                {drillActiveCard.gameMode === 'G8' && (
                  <Game8SentenceArchitect
                    key={drillActiveCard.uid}
                    item={drillActiveCard.item}
                    userState={drillActiveState}
                    lexicon={drillDistractorPool}
                    tier={1}
                    accent={settings.voice_accent}
                    combo={drillCombo}
                    onComplete={(outcome) => void handleDrillSingleComplete(outcome)}
                  />
                )}

                {drillActiveCard.gameMode === 'G9' && (
                  <Game9ParaphraseForge
                    key={drillActiveCard.uid}
                    item={drillActiveCard.item}
                    userState={drillActiveState}
                    accent={settings.voice_accent}
                    combo={drillCombo}
                    onComplete={(outcome) => void handleDrillSingleComplete(outcome)}
                  />
                )}
                </div>
              </div>
            )
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* MỤC CON 2: ÔN TẬP HẰNG NGÀY (LỊCH FSRS-6 — RELEARNING + DUE)         */}
      {/* =================================================================== */}
      {subTab === 'daily_review' && (
        <div className="animate-glass-enter space-y-3">
          {/* UNIFIED Compact 16-bit Pixel Command Bar: Đến hạn + Lịch ngày + Chọn chế độ */}
          <section
            aria-label="Tổng quan ôn tập hằng ngày"
            className="rounded-[4px] border-2 border-[#2A1810] bg-gradient-to-b from-[#FCF7EC] to-[#F3E7CE] p-2.5 shadow-[inset_0_2px_0_#FFFDF7,0_4px_0_#C4AD87,0_7px_0_rgba(24,12,6,0.45)] sm:p-3"
          >
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-2.5">
              {/* Two Compact Recessed Pixel Metric Slots */}
              <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
                {/* Slot 1: Đến hạn hôm nay */}
                <div className="flex min-w-0 flex-col justify-between gap-1 rounded-[3px] border-2 border-[#B99D77] bg-[#FDF9F0] px-2.5 py-2 shadow-[inset_0_2px_0_rgba(110,80,50,0.1)]">
                  <div className="flex items-center justify-between gap-1">
                    <p className="truncate text-[10px] font-extrabold tracking-wide text-[#7A593A] uppercase">
                      Đến hạn
                    </p>
                    <span
                      className={`shrink-0 rounded-[3px] border px-1 py-[1px] font-mono text-[9px] leading-tight font-extrabold whitespace-nowrap tabular-nums sm:text-[9.5px] ${
                        totalDueNow > 0
                          ? 'border-[#7A2013] bg-[#F8DBD0] text-[#7A2013]'
                          : 'border-[#355A2B] bg-[#DCEBD8] text-[#1F3A18]'
                      }`}
                    >
                      {dailyQueue.totalRelearningCount} lại · {dailyQueue.totalDueCount} DUE
                    </span>
                  </div>
                  <p className="flex items-baseline gap-1 leading-none">
                    <span className="font-mono text-[20px] font-black text-[#2C1A0E] tabular-nums sm:text-[22px]">
                      {totalDueNow}
                    </span>
                    <span className="text-[11px] font-bold text-[#6E5038]">
                      thẻ
                    </span>
                  </p>
                </div>

                {/* Slot 2: Lịch hằng ngày */}
                <div className="flex min-w-0 flex-col justify-between gap-1 rounded-[3px] border-2 border-[#B99D77] bg-[#FDF9F0] px-2.5 py-2 shadow-[inset_0_2px_0_rgba(110,80,50,0.1)]">
                  <div className="flex items-center justify-between gap-1">
                    <p className="truncate text-[10px] font-extrabold tracking-wide text-[#7A593A] uppercase">
                      Lịch ngày
                    </p>
                    <span
                      className="shrink-0 rounded-[3px] border border-[#8A531E] bg-[#FBE9B7] px-1 py-[1px] font-mono text-[9px] leading-tight font-extrabold whitespace-nowrap text-[#5C320F] tabular-nums sm:text-[9.5px]"
                      title={`Tỷ lệ nhớ mục tiêu R* = ${retentionTargetPct}%`}
                    >
                      R* {retentionTargetPct}%
                    </span>
                  </div>
                  <p className="flex items-baseline gap-1 leading-none">
                    <span className="font-mono text-[20px] font-black text-[#2C1A0E] tabular-nums sm:text-[22px]">
                      {dailyQueue.dailyScheduledCount}
                    </span>
                    <span className="text-[11px] font-bold text-[#6E5038]">
                      từ
                    </span>
                    {dailyQueue.graduatedTodayCount > 0 && (
                      <span className="font-mono text-[10px] font-extrabold text-[#2E6B32] tabular-nums">
                        +{dailyQueue.graduatedTodayCount}
                      </span>
                    )}
                  </p>
                </div>
              </div>

              {/* Slot 3: Active Mode + Pixel Wheel Trigger */}
              <div className="flex shrink-0 items-center justify-between gap-2.5 border-t-2 border-dashed border-[#CDB593] pt-2 md:justify-end md:border-t-0 md:border-l-2 md:pt-0 md:pl-3">
                <div className="min-w-0 md:text-right">
                  <p className="text-[10px] font-extrabold tracking-wide text-[#7A593A] uppercase">
                    Chế độ
                  </p>
                  <p className="truncate text-[12px] font-black text-[#2C1A0E]">
                    {modeFilter === 'AUTO' ? (
                      <>
                        <span className="sm:hidden">Tự động</span>
                        <span className="hidden sm:inline">Tự động (G1–G9)</span>
                      </>
                    ) : (
                      MODE_SHORT_LABEL[modeFilter]
                    )}
                  </p>
                </div>
                <BrassNameplateButton
                  label="Chọn dạng G1–G9"
                  compactLabel="Chọn G1–G9"
                  onClick={() => setShowModePicker(true)}
                />
              </div>
            </div>
          </section>

          {/* Light Overload Advisory Banner (DUE > 80) — warm parchment tone */}
          {dailyQueue.overloadActive && (
            <div className="pixel-subcard flex flex-col gap-2 !border-[#8A531E] !bg-[#FBE9B7] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#8A531E]" />
                <div className="text-xs leading-relaxed text-[#5B402A]">
                  <p className="font-semibold text-[#2C1A0E]">
                    Lưu ý tồn đọng ({dailyQueue.totalDueCount} thẻ DUE &gt; 80)
                  </p>
                  <p className="mt-0.5">
                    Phiên ôn tự đảo sang R(t, S) giảm dần (tối đa 25 thẻ/phiên để giải tồn đọng nhẹ nhàng). Tab Học mới vẫn mở bình thường nếu bạn muốn học thêm.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Segmented 16-bit FSRS-6 Pixel Progress Bar + 3D Gold Refresh Button */}
          <div className="flex items-center gap-3 px-1 py-0.5">
            <span className="shrink-0 font-mono text-[11.5px] font-bold tracking-wide text-[#F7E8CF] whitespace-nowrap tabular-nums sm:text-xs">
              {sessionActive && modeFilter === 'G3'
                ? 'FSRS-6 • G3'
                : sessionActive && sessionQueue.length > 0
                  ? `FSRS-6 • Thẻ ${Math.min(cursor + 1, sessionQueue.length)}/${sessionQueue.length}`
                  : sessionFinished
                    ? 'FSRS-6 • Hoàn tất'
                    : 'FSRS-6 • 0 thẻ'}
            </span>

            <div
              className="grid h-[18px] min-w-0 flex-1 grid-cols-16 gap-[2px] rounded-[3px] border-2 border-[#2A1810] bg-[#2C1A10] p-[2px] shadow-[inset_0_2px_0_rgba(0,0,0,0.55),0_2px_0_rgba(248,201,88,0.18)]"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Tiến độ phiên ôn FSRS-6"
            >
              {Array.from({ length: 16 }).map((_, segIdx) => {
                const litCount = Math.round((progressPct / 100) * 16);
                const isLit = segIdx < (progressPct > 0 ? Math.max(1, litCount) : 0);
                return (
                  <span
                    key={segIdx}
                    className={`block h-full transition-colors duration-200 ${
                      isLit
                        ? 'bg-gradient-to-b from-[#FFE58F] to-[#D98A28] shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]'
                        : 'bg-[#462D1D]/70'
                    }`}
                  />
                );
              })}
            </div>

            <button
              type="button"
              disabled={!canUndo}
              onClick={() => void handleUndo()}
              aria-label="Hoàn tác lượt ôn gần nhất"
              title="Hoàn tác lượt ôn gần nhất (khôi phục S, D, trạng thái thẻ và XP)"
              className="pixel-btn-gold h-[36px] w-[36px] shrink-0 p-0 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={2.5} />
            </button>
          </div>

          {/* Undo feedback banner */}
          {undoBanner && (
            <div
              role="status"
              className="pixel-subcard animate-glass-enter flex items-center justify-between gap-3 px-4 py-2.5 text-xs font-medium text-[#2C1A0E]"
            >
              <span>{undoBanner}</span>
              <button
                type="button"
                onClick={() => setUndoBanner(null)}
                className="pixel-btn-cream px-2 py-1 text-xs"
              >
                Ẩn
              </button>
            </div>
          )}

          {/* ================= ACTIVE DAILY REVIEW GAME STAGE ================= */}
          {sessionActive && modeFilter === 'G3' && g3Items.length >= 2 && (
            <div className={`animate-glass-enter ${PIXEL_GAME_STAGE_CLASS}`}>
              <Game3ChunkMatch
                items={g3Items}
                accent={settings.voice_accent}
                onComplete={(results) => void handleG3Complete(results)}
              />
            </div>
          )}

          {sessionActive &&
            modeFilter !== 'G3' &&
            activeEntry &&
            activeState && (
              <div className="space-y-3">
                {/* Retry indicator or Card meta strip on Walnut Wood */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#C9B093]">
                  <div className="flex items-center gap-2">
                    {activeEntry.isRetry ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#E4B476]">
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>
                          Câu luyện lại từ hàng đợi sai · Đúng nhận +3 XP Kiên trì (không phạt FSRS lần 2)
                        </span>
                      </span>
                    ) : (
                      <span className="font-mono">
                        {activeEntry.bucket} · R ={' '}
                        {(activeEntry.retrievability * 100).toFixed(0)}% · S ={' '}
                        {activeState.stability.toFixed(1)}d · D ={' '}
                        {activeState.difficulty.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px]">
                    {activeEntry.item.cd} · Bậc {activeEntry.tier}
                  </span>
                </div>

                {/* Boss Truy Nã Leech Panel (auto-opens when lapses >= 4 or boss_active) */}
                {(activeState.boss_active || activeState.lapses >= 4) && (
                  <BossLeechPanel
                    item={activeEntry.item}
                    userState={activeState}
                    onSaveMnemonic={onSaveMnemonic}
                  />
                )}

                {/* Compact Pinned Mnemonic Trigger Bar during Review (tap to open popup) */}
                {!(activeState.boss_active || activeState.lapses >= 4) &&
                  (activeState.customMnemonic || activeState.mnemonic) && (
                    <PinnedMnemonicCallout
                      mnemonic={activeState.customMnemonic || activeState.mnemonic}
                      term={activeEntry.item.term}
                      isLeech={Boolean(activeState.lapses >= 2 || activeState.is_leech)}
                      concealPreview
                      compact
                    />
                  )}

                <div
                  key={activeEntry.uid}
                  className={`${
                    cardMotion === 'undo'
                      ? 'vintage-review-enter-left'
                      : 'vintage-review-promote-up'
                  } ${PIXEL_GAME_STAGE_CLASS}`}
                >

                {activeEntry.gameMode === 'G1' && (
                  <Game1Reflex
                    key={activeEntry.uid}
                    item={activeEntry.item}
                    userState={activeState}
                    lexicon={dailyDistractorPool}
                    tier={activeEntry.tier}
                    accent={settings.voice_accent}
                    combo={combo}
                    onComplete={(outcome) => void handleCardComplete(outcome)}
                  />
                )}

                {activeEntry.gameMode === 'G2' && (
                  <Game2AudioSpy
                    key={activeEntry.uid}
                    cardKey={`${activeEntry.uid}_${activeEntry.item.item_id}_G2_T${activeEntry.tier}`}
                    item={activeEntry.item}
                    userState={activeState}
                    lexicon={dailyDistractorPool}
                    tier={activeEntry.tier}
                    accent={settings.voice_accent}
                    combo={combo}
                    onComplete={(outcome) => void handleCardComplete(outcome)}
                  />
                )}

                {activeEntry.gameMode === 'G4' && (
                  <Game4WordleRecall
                    key={activeEntry.uid}
                    item={activeEntry.item}
                    userState={activeState}
                    tier={activeEntry.tier}
                    stimulusVariant={activeEntry.stimulusVariant}
                    accent={settings.voice_accent}
                    combo={combo}
                    onComplete={(outcome) => void handleCardComplete(outcome)}
                  />
                )}

                {activeEntry.gameMode === 'G5' && (
                  <Game5DualCloze
                    key={activeEntry.uid}
                    item={activeEntry.item}
                    userState={activeState}
                    tier={activeEntry.tier}
                    accent={settings.voice_accent}
                    combo={combo}
                    onComplete={(outcome) => void handleCardComplete(outcome)}
                  />
                )}

                {activeEntry.gameMode === 'G6' && (
                  <Game6TrapBuster
                    key={activeEntry.uid}
                    item={activeEntry.item}
                    userState={activeState}
                    lexicon={dailyDistractorPool}
                    tier={activeEntry.tier}
                    accent={settings.voice_accent}
                    combo={combo}
                    onComplete={(outcome) => void handleCardComplete(outcome)}
                  />
                )}

                {activeEntry.gameMode === 'G7' && (
                  <Game7SynonymShowdown
                    key={activeEntry.uid}
                    item={activeEntry.item}
                    userState={activeState}
                    lexicon={dailyDistractorPool}
                    accent={settings.voice_accent}
                    combo={combo}
                    onComplete={(outcome) => void handleCardComplete(outcome)}
                  />
                )}

                {activeEntry.gameMode === 'G8' && (
                  <Game8SentenceArchitect
                    key={activeEntry.uid}
                    item={activeEntry.item}
                    userState={activeState}
                    lexicon={dailyDistractorPool}
                    tier={activeEntry.tier}
                    accent={settings.voice_accent}
                    combo={combo}
                    onComplete={(outcome) => void handleCardComplete(outcome)}
                  />
                )}

                {activeEntry.gameMode === 'G9' && (
                  <Game9ParaphraseForge
                    key={activeEntry.uid}
                    item={activeEntry.item}
                    userState={activeState}
                    accent={settings.voice_accent}
                    combo={combo}
                    onComplete={(outcome) => void handleCardComplete(outcome)}
                  />
                )}
                </div>
              </div>
            )}

          {/* ================= EMPTY DUE QUEUE LAUNCHER ================= */}
          {!sessionActive && !sessionFinished && (
            <section className="pixel-modal p-8 text-center">
              <div className="pixel-btn-gold mx-auto flex h-12 w-12 items-center justify-center p-0 text-[#2C1A0E]">
                <Swords className="h-6 w-6" />
              </div>
              <h2 className="font-vintage mt-4 text-xl font-bold tracking-tight text-[#2C1A0E]">
                Hiện chưa có thẻ nào đến hạn ôn tập hằng ngày
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#5B402A]">
                {learnedItems.length > 0 ? (
                  <>
                    Bạn đang có{' '}
                    <strong className="font-mono text-[#9E4F19]">
                      {learnedItems.length} từ đã học
                    </strong>{' '}
                    sẵn sàng luyện xoay vòng đa dạng <strong>G1–G9</strong> ngay
                    lập tức mà không làm lệch lịch FSRS-6!
                  </>
                ) : dailyQueue.pendingNewDrillCount > 0 ? (
                  <>
                    Bạn đang có{' '}
                    <strong className="font-mono text-[#9E4F19]">
                      {dailyQueue.pendingNewDrillCount} từ mới
                    </strong>{' '}
                    chờ ở mục <strong>Luyện Sâu Từ Mới</strong> — hoàn thành 3/3 dạng
                    game để đưa chúng vào lịch FSRS-6 hằng ngày!
                  </>
                ) : (
                  <>
                    Bạn có thể nạp 5 từ mới ở <strong>Tab Học mới</strong> để đưa từ vào
                    bể Luyện Sâu, hoặc khởi động ngay một phiên{' '}
                    <strong>Luyện tập tự do (G1–G9)</strong> trên kho từ hiện có (
                    {lexicon.length} từ).
                  </>
                )}
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                {learnedItems.length > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={handleJumpToFluency}
                      className="pixel-btn-gold px-6 py-3 text-sm whitespace-nowrap"
                    >
                      <InfinityIcon className="h-4 w-4" />
                      <span>
                        Luyện Nhuần Nhuyễn ({learnedItems.length} từ đã học · G1–G9)
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </button>

                    {dailyQueue.pendingNewDrillCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setSubTab('new_drill')}
                        className="pixel-btn-cream !border-[#8A531E] !bg-[#FBE9B7] px-4 py-2.5 text-xs whitespace-nowrap"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>
                          Luyện Sâu Từ Mới ({dailyQueue.pendingNewDrillCount})
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onNavigate('learn')}
                      className="pixel-btn-cream px-4 py-2.5 text-xs whitespace-nowrap"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-[#9E4F19]" />
                      <span>Học thêm từ mới</span>
                    </button>
                  </>
                ) : (
                  <>
                    {dailyQueue.pendingNewDrillCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setSubTab('new_drill')}
                        className="pixel-btn-gold px-5 py-2.5 text-sm whitespace-nowrap"
                      >
                        <Layers className="h-4 w-4" />
                        <span>
                          Vào Luyện Sâu Từ Mới ({dailyQueue.pendingNewDrillCount} từ)
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => launchSession('free', modeFilter)}
                      disabled={lexicon.length === 0}
                      className={
                        dailyQueue.pendingNewDrillCount > 0
                          ? 'pixel-btn-cream px-5 py-2.5 text-sm whitespace-nowrap disabled:opacity-50'
                          : 'pixel-btn-gold px-5 py-2.5 text-sm whitespace-nowrap disabled:opacity-50'
                      }
                    >
                      <Play className="h-4 w-4" />
                      <span>
                        Chơi thử tự do ({modeFilter === 'AUTO' ? 'G1–G9' : modeFilter})
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigate('learn')}
                      className="pixel-btn-cream px-5 py-2.5 text-sm whitespace-nowrap"
                    >
                      <BookOpen className="h-4 w-4 text-[#9E4F19]" />
                      <span>Học thêm từ mới</span>
                    </button>
                  </>
                )}
              </div>
            </section>
          )}

          {/* ================= SESSION COMPLETED SCREEN ================= */}
          {sessionFinished && (
            <section className="pixel-modal p-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[4px] border-2 border-[#2A1810] bg-[#DCEBD8] text-[#1F3A18] shadow-[0_3px_0_#355A2B]">
                <Award className="h-7 w-7" />
              </div>
              <h2 className="font-vintage mt-4 text-2xl font-bold tracking-tight text-[#2C1A0E]">
                Hoàn tất phiên Ôn Tập Hằng Ngày!
              </h2>
              <p className="mt-1.5 text-sm text-[#6E5038]">
                Toàn bộ lịch FSRS-6 và nhật ký ReviewLogStore đã được lưu bền vững cục bộ.
              </p>

              <div className="mx-auto mt-6 grid max-w-lg grid-cols-3 gap-3">
                <div className="pixel-subcard p-4">
                  <p className="text-xs text-[#6E5038]">Số thẻ xong</p>
                  <p className="mt-1 font-sans text-2xl font-extrabold text-[#2C1A0E] tabular-nums">
                    {completedCount}
                  </p>
                </div>
                <div className="pixel-subcard p-4">
                  <p className="text-xs text-[#6E5038]">Combo cao nhất</p>
                  <p className="mt-1 font-sans text-2xl font-extrabold text-[#B86B2B] tabular-nums">
                    {maxCombo}x
                  </p>
                </div>
                <div className="pixel-subcard p-4">
                  <p className="text-xs text-[#6E5038]">XP đạt được</p>
                  <p className="mt-1 font-sans text-2xl font-extrabold text-[#9E4F19] tabular-nums">
                    +{sessionXp}
                  </p>
                </div>
              </div>

              {retryPassedCount > 0 && (
                <p className="mt-3 text-xs font-medium text-[#3B5E45]">
                  Đã chinh phục {retryPassedCount} câu ôn lại (+{retryPassedCount * 3} XP Kiên trì).
                </p>
              )}

              {sessionWrongItems.length > 0 && (
                <div className="pixel-subcard mx-auto mt-4 max-w-lg !border-[#8C2E1F] !bg-[#F8E2DC] px-4 py-3 text-center">
                  <p className="text-xs font-medium text-[#6B2318]">
                    Từ cần chú ý ({sessionWrongItems.length}):{' '}
                    <strong className="font-semibold text-[#6B2318]">
                      {sessionWrongItems
                        .slice(0, 5)
                        .map((it) => it.term)
                        .join(', ')}
                      {sessionWrongItems.length > 5 ? '…' : ''}
                    </strong>
                  </p>
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                {dailyQueue.reviewSessionQueue.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => launchSession('due', modeFilter)}
                    className="pixel-btn-gold px-5 py-2.5 text-sm whitespace-nowrap"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>
                      Ôn tiếp ({dailyQueue.reviewSessionQueue.length} thẻ còn lại)
                    </span>
                  </button>
                ) : learnedItems.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleJumpToFluency}
                    className="pixel-btn-gold px-5 py-2.5 text-sm whitespace-nowrap"
                  >
                    <InfinityIcon className="h-4 w-4" />
                    <span>
                      Luyện Nhuần Nhuyễn ({learnedItems.length} từ đã học)
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => launchSession('free', modeFilter)}
                    className="pixel-btn-gold px-5 py-2.5 text-sm whitespace-nowrap"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>Chơi thêm 1 phiên tự do</span>
                  </button>
                )}

                {dailyQueue.pendingNewDrillCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setSubTab('new_drill')}
                    className="pixel-btn-cream !border-[#8A531E] !bg-[#FBE9B7] px-5 py-2.5 text-sm whitespace-nowrap"
                  >
                    <Layers className="h-4 w-4" />
                    <span>Luyện Sâu Từ Mới ({dailyQueue.pendingNewDrillCount})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate('learn')}
                  className="pixel-btn-cream px-5 py-2.5 text-sm whitespace-nowrap"
                >
                  <BookOpen className="h-4 w-4 text-[#9E4F19]" />
                  <span>Học thêm từ mới</span>
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* MỤC CON 3: LUYỆN NHUẦN NHUYỄN (CHỈ TỪ ĐÃ HỌC — XOAY VÒNG G1–G9)      */}
      {/* =================================================================== */}
      {subTab === 'fluency_loop' && (
        <div className="animate-glass-enter space-y-3">
          {/* Compact Pixel Parchment Scope + Mode Bar (opens ModeWheelModal) */}
          <div className="rounded-[4px] border-2 border-[#2A1810] bg-gradient-to-b from-[#FCF7EC] to-[#F3E7CE] p-2.5 shadow-[inset_0_2px_0_#FFFDF7,0_4px_0_#C4AD87,0_7px_0_rgba(24,12,6,0.45)] sm:p-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div
                role="group"
                aria-label="Lọc phạm vi từ đã học"
                className="pixel-segmented flex-wrap"
              >
                {[
                  {
                    id: 'all' as const,
                    label: 'Tất cả',
                    count: learnedItems.length,
                  },
                  {
                    id: 'today' as const,
                    label: 'Hôm nay',
                    count: todayLearnedItems.length,
                  },
                  {
                    id: 'weak' as const,
                    label: 'Từ yếu',
                    count: weakLearnedItems.length,
                  },
                ].map((opt) => {
                  const active = fluencyScope === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSwitchFluencyScope(opt.id)}
                      className={`px-2.5 py-1 text-[11.5px] whitespace-nowrap ${
                        active ? 'pixel-btn-gold' : 'pixel-segmented-item'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span className="font-mono text-[10.5px] opacity-85 tabular-nums">
                        {opt.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-bold text-[#5B402A] tabular-nums">
                <span>
                  Vòng {fluencyRound} • {fluencyAnswered} câu
                </span>
                {fluencyCombo > 0 && (
                  <span className="pixel-badge !border-[#8A531E] !bg-[#FBE9B7] !py-[1px] font-mono !text-[10.5px] !text-[#6B3912]">
                    <Flame className="h-3 w-3 text-[#C86E22]" />
                    {fluencyCombo}x
                  </span>
                )}
                {activeFluencyPool.length > 0 && !fluencyPaused && (
                  <button
                    type="button"
                    onClick={() => setFluencyPaused(true)}
                    className="pixel-btn-cream px-2.5 py-1 font-sans text-[11px] whitespace-nowrap"
                  >
                    <PauseCircle className="h-3.5 w-3.5 text-[#8A531E]" />
                    <span>Dừng</span>
                  </button>
                )}
              </div>
            </div>

            <div className="mt-2 flex items-center justify-between gap-2.5 border-t-2 border-dashed border-[#CDB593] pt-2">
              <p className="min-w-0 truncate text-[12px] text-[#6E5038]">
                Dạng:{' '}
                <strong className="font-extrabold text-[#2C1A0E]">
                  {MODE_SHORT_LABEL[fluencyMode]}
                </strong>
              </p>
              <BrassNameplateButton
                label="Chọn dạng G1–G9"
                compactLabel="Chọn G1–G9"
                onClick={() => setShowModePicker(true)}
              />
            </div>
          </div>

          {/* Case 1: Empty Pool (0 learned words OR 0 words in selected filter) */}
          {activeFluencyPool.length === 0 ? (
            <section className="pixel-modal p-8 text-center">
              <div className="pixel-btn-gold mx-auto flex h-14 w-14 items-center justify-center p-0 text-[#2C1A0E]">
                <InfinityIcon className="h-7 w-7" />
              </div>

              <h2 className="font-vintage mt-4 text-xl font-bold tracking-tight text-[#2C1A0E]">
                {learnedItems.length === 0
                  ? 'Chưa có từ đã học nào để Luyện Nhuần Nhuyễn'
                  : fluencyScope === 'today'
                    ? 'Hôm nay chưa có từ nào tốt nghiệp vào lịch hằng ngày'
                    : 'Không có từ nào khớp bộ lọc này'}
              </h2>

              <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#5B402A]">
                {learnedItems.length === 0 ? (
                  <>
                    Chế độ <strong>Luyện Nhuần Nhuyễn</strong> chỉ lọc riêng các từ bạn
                    đã học (từ đã qua 3/3 dạng G ở <strong>Luyện Sâu Từ Mới</strong> hoặc
                    đã bấm <em>Đã biết từ này</em>).
                  </>
                ) : (
                  <>
                    Bạn vẫn còn{' '}
                    <strong className="font-mono text-[#9E4F19]">
                      {learnedItems.length} từ đã học
                    </strong>{' '}
                    trong kho — chuyển sang bộ lọc <strong>Tất cả đã học</strong> để luyện
                    xoay vòng G1–G9 ngay!
                  </>
                )}
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                {learnedItems.length > 0 && fluencyScope !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => handleSwitchFluencyScope('all')}
                    className="pixel-btn-gold px-5 py-2.5 text-sm whitespace-nowrap"
                  >
                    <InfinityIcon className="h-4 w-4" />
                    <span>Luyện Tất cả đã học ({learnedItems.length} từ)</span>
                  </button>
                ) : null}

                {dailyQueue.pendingNewDrillCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setSubTab('new_drill')}
                    className="pixel-btn-gold px-5 py-2.5 text-sm whitespace-nowrap"
                  >
                    <Layers className="h-4 w-4" />
                    <span>
                      Vào Luyện Sâu Từ Mới ({dailyQueue.pendingNewDrillCount} từ)
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate('learn')}
                  className="pixel-btn-cream px-5 py-2.5 text-sm whitespace-nowrap"
                >
                  <BookOpen className="h-4 w-4 text-[#9E4F19]" />
                  <span>Học thêm từ mới</span>
                </button>
              </div>
            </section>
          ) : fluencyPaused ? (
            /* Case 2: Paused / Stopped Summary Screen */
            <section className="pixel-modal p-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[4px] border-2 border-[#2A1810] bg-[#DCEBD8] text-[#1F3A18] shadow-[0_3px_0_#355A2B]">
                <Award className="h-7 w-7" />
              </div>
              <h2 className="font-vintage mt-4 text-2xl font-bold tracking-tight text-[#2C1A0E]">
                Đã tạm dừng phiên Luyện Nhuần Nhuyễn
              </h2>
              <p className="mt-1.5 text-sm text-[#6E5038]">
                Toàn bộ XP, thống kê luyện tập và đồng bộ đám mây đã được lưu tự động.
              </p>

              <div className="mx-auto mt-6 grid max-w-lg grid-cols-3 gap-3">
                <div className="pixel-subcard p-4">
                  <p className="text-xs text-[#6E5038]">Đã luyện</p>
                  <p className="mt-1 font-sans text-2xl font-extrabold text-[#2C1A0E] tabular-nums">
                    {fluencyAnswered}
                  </p>
                </div>
                <div className="pixel-subcard p-4">
                  <p className="text-xs text-[#6E5038]">Combo cao nhất</p>
                  <p className="mt-1 font-sans text-2xl font-extrabold text-[#B86B2B] tabular-nums">
                    {fluencyMaxCombo}x
                  </p>
                </div>
                <div className="pixel-subcard p-4">
                  <p className="text-xs text-[#6E5038]">XP nhận được</p>
                  <p className="mt-1 font-sans text-2xl font-extrabold text-[#9E4F19] tabular-nums">
                    +{fluencyXp}
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setFluencyPaused(false)}
                  className="pixel-btn-gold px-6 py-3 text-sm whitespace-nowrap"
                >
                  <Play className="h-4 w-4" />
                  <span>Tiếp tục luyện ngay</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    startFluencyFresh(activeFluencyPool, fluencyMode, true)
                  }
                  className="pixel-btn-cream px-5 py-3 text-sm whitespace-nowrap"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Xáo trộn vòng mới từ đầu</span>
                </button>
              </div>
            </section>
          ) : fluencyMode === 'G3' ? (
            /* Case 3: Manual G3 Continuous Chunk Match on Learned Words */
            fluencyG3Batch.length >= 2 ? (
              <div className={`space-y-3 ${PIXEL_GAME_STAGE_CLASS}`}>
                <div className="pixel-subcard flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                  <span className="font-semibold text-[#2C1A0E]">
                    G3 Ghép cụm · Vòng {fluencyRound} ({fluencyG3Batch.length} từ đã học)
                  </span>
                  <span className="font-mono text-[#6E5038]">
                    Hoàn thành sẽ tự phát lô tiếp theo không ngắt quãng
                  </span>
                </div>
                <Game3ChunkMatch
                  key={`fluency-g3-${fluencyG3Key}`}
                  items={fluencyG3Batch}
                  accent={settings.voice_accent}
                  onComplete={(results) => void handleFluencyG3Complete(results)}
                />
              </div>
            ) : (
              <div className="pixel-subcard !border-[#8A531E] !bg-[#FBE9B7] p-5 text-sm text-[#2C1A0E]">
                <p className="font-bold">
                  G3 Ghép cụm cần tối thiểu 2 từ trong bộ lọc hiện tại (hiện có{' '}
                  {activeFluencyPool.length} từ).
                </p>
                <button
                  type="button"
                  onClick={() => handleSwitchFluencyMode('AUTO')}
                  className="pixel-btn-gold mt-3 px-4 py-2 text-xs"
                >
                  Chuyển sang Tự động (Xoay vòng G1–G9)
                </button>
              </div>
            )
          ) : (
            /* Case 4: Active Continuous Single-Card Fluency Loop (All G1–G9 Unlocked) */
            fluencyActiveEntry &&
            fluencyActiveState && (
              <div className="space-y-3">
                {/* Per-Card Fluency Strip */}
                <div className="pixel-subcard flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="pixel-badge !border-[#8A531E] !bg-[#FBE9B7] font-mono text-[11px] font-extrabold !text-[#2C1A0E]">
                      {fluencyActiveEntry.gameMode}
                    </span>
                    {fluencyActiveEntry.isMissReinsert ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#9E4F19]">
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Khắc sâu lại bằng dạng G mới sau lần trả lời sai</span>
                      </span>
                    ) : (
                      <span className="font-mono text-[#5B402A] tabular-nums">
                        Thẻ {Math.min(fluencyCursor + 1, fluencyQueue.length)}/
                        {fluencyQueue.length} · S ={' '}
                        {fluencyActiveState.stability.toFixed(1)}d · D ={' '}
                        {fluencyActiveState.difficulty.toFixed(1)}
                      </span>
                    )}
                    {(fluencyMistakeCounts[fluencyActiveEntry.item.item_id] ?? 0) > 0 && (
                      <span className="font-mono text-[11px] font-bold text-[#A03B2C]">
                        · Sai phiên này:{' '}
                        {fluencyMistakeCounts[fluencyActiveEntry.item.item_id]}
                      </span>
                    )}
                  </div>

                  <span className="font-mono text-[11px] text-[#6E5038]">
                    {fluencyActiveState.due > Date.now()
                      ? 'Luyện sớm · Bảo vệ lịch FSRS-6'
                      : 'Đang đến hạn FSRS-6'}
                  </span>
                </div>

                {/* Boss Truy Nã Leech Panel if applicable */}
                {(fluencyActiveState.boss_active ||
                  fluencyActiveState.lapses >= 4) && (
                  <BossLeechPanel
                    item={fluencyActiveEntry.item}
                    userState={fluencyActiveState}
                    onSaveMnemonic={onSaveMnemonic}
                  />
                )}

                <div key={fluencyActiveEntry.uid} className={`animate-glass-enter ${PIXEL_GAME_STAGE_CLASS}`}>

                {fluencyActiveEntry.gameMode === 'G1' && (
                  <Game1Reflex
                    key={fluencyActiveEntry.uid}
                    item={fluencyActiveEntry.item}
                    userState={fluencyActiveState}
                    lexicon={fluencyDistractorPool}
                    tier={pickGameTier(fluencyActiveState, 'G1')}
                    accent={settings.voice_accent}
                    combo={fluencyCombo}
                    onComplete={(outcome) =>
                      void handleFluencyCardComplete(outcome)
                    }
                  />
                )}

                {fluencyActiveEntry.gameMode === 'G2' && (
                  <Game2AudioSpy
                    key={fluencyActiveEntry.uid}
                    cardKey={`${fluencyActiveEntry.uid}_${fluencyActiveEntry.item.item_id}_G2_T${pickGameTier(fluencyActiveState, 'G2')}`}
                    item={fluencyActiveEntry.item}
                    userState={fluencyActiveState}
                    lexicon={fluencyDistractorPool}
                    tier={pickGameTier(fluencyActiveState, 'G2')}
                    accent={settings.voice_accent}
                    combo={fluencyCombo}
                    onComplete={(outcome) =>
                      void handleFluencyCardComplete(outcome)
                    }
                  />
                )}

                {fluencyActiveEntry.gameMode === 'G4' && (
                  <Game4WordleRecall
                    key={fluencyActiveEntry.uid}
                    item={fluencyActiveEntry.item}
                    userState={fluencyActiveState}
                    tier={pickGameTier(fluencyActiveState, 'G4')}
                    stimulusVariant={fluencyActiveEntry.stimulusVariant}
                    accent={settings.voice_accent}
                    combo={fluencyCombo}
                    onComplete={(outcome) =>
                      void handleFluencyCardComplete(outcome)
                    }
                  />
                )}

                {fluencyActiveEntry.gameMode === 'G5' && (
                  <Game5DualCloze
                    key={fluencyActiveEntry.uid}
                    item={fluencyActiveEntry.item}
                    userState={fluencyActiveState}
                    tier={pickGameTier(fluencyActiveState, 'G5')}
                    accent={settings.voice_accent}
                    combo={fluencyCombo}
                    onComplete={(outcome) =>
                      void handleFluencyCardComplete(outcome)
                    }
                  />
                )}

                {fluencyActiveEntry.gameMode === 'G6' && (
                  <Game6TrapBuster
                    key={fluencyActiveEntry.uid}
                    item={fluencyActiveEntry.item}
                    userState={fluencyActiveState}
                    lexicon={fluencyDistractorPool}
                    tier={pickGameTier(fluencyActiveState, 'G6')}
                    accent={settings.voice_accent}
                    combo={fluencyCombo}
                    onComplete={(outcome) =>
                      void handleFluencyCardComplete(outcome)
                    }
                  />
                )}

                {fluencyActiveEntry.gameMode === 'G7' && (
                  <Game7SynonymShowdown
                    key={fluencyActiveEntry.uid}
                    item={fluencyActiveEntry.item}
                    userState={fluencyActiveState}
                    lexicon={fluencyDistractorPool}
                    accent={settings.voice_accent}
                    combo={fluencyCombo}
                    onComplete={(outcome) =>
                      void handleFluencyCardComplete(outcome)
                    }
                  />
                )}

                {fluencyActiveEntry.gameMode === 'G8' && (
                  <Game8SentenceArchitect
                    key={fluencyActiveEntry.uid}
                    item={fluencyActiveEntry.item}
                    userState={fluencyActiveState}
                    lexicon={fluencyDistractorPool}
                    tier={pickGameTier(fluencyActiveState, 'G8')}
                    accent={settings.voice_accent}
                    combo={fluencyCombo}
                    onComplete={(outcome) =>
                      void handleFluencyCardComplete(outcome)
                    }
                  />
                )}

                {fluencyActiveEntry.gameMode === 'G9' && (
                  <Game9ParaphraseForge
                    key={fluencyActiveEntry.uid}
                    item={fluencyActiveEntry.item}
                    userState={fluencyActiveState}
                    accent={settings.voice_accent}
                    combo={fluencyCombo}
                    onComplete={(outcome) =>
                      void handleFluencyCardComplete(outcome)
                    }
                  />
                )}
                </div>
              </div>
            )
          )}
        </div>
      )}

      {/* Standardized Cozy 16-bit Radial Mode Wheel Modal for G1–G9 */}
      <ModeWheelModal
        isOpen={showModePicker}
        selectedMode={activeModeSheetValue}
        context={subTab}
        onSelectMode={handleSelectModeFromWheel}
        onClose={() => setShowModePicker(false)}
      />
    </div>
  );
}
