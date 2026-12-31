import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCheck,
  CheckCircle2,
  Compass,
  FileText,
  Infinity as InfinityIcon,
  Layers,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { dispatchAiLookup } from '../engine/aiTutor';
import { evaluateTextMatch } from '../engine/grader';
import {
  buildGameDistractorPool,
  computeLearnRoadmap,
  getLevelModeMeta,
  hasShownStage1Congrats,
  isPhraseOrIdiom,
  loadSavedLearnTopicKey,
  markStage1CongratsShown,
  normalizeCefrLevel,
  saveLearnTopicKey,
  selectTopicNewBatch,
  type DailyQueueResult,
  type StageCongratsKey,
} from '../engine/queue';
import type {
  AppSettings,
  GameMode,
  HackerMode,
  LexicalGroup,
  LexicalItem,
  StimulusVariant,
  StudyLevelMode,
  TabId,
  UserItemState,
} from '../types';
import {
  playCorrectChime,
  playSessionFanfare,
  playWrongSoft,
} from '../utils/sound';
import { AiMnemonicWidget } from './AiMnemonicWidget';
import { AudioControls } from './games/AudioControls';
import { Game1Reflex } from './games/Game1Reflex';
import { Game2AudioSpy } from './games/Game2AudioSpy';
import {
  Game3ChunkMatch,
  type ChunkMatchItemResult,
} from './games/Game3ChunkMatch';
import type { GameOutcome } from './games/ImmediateExplanationBox';
import { TermHighlight } from './games/TermHighlight';
import {
  CozyBookmarkRibbon,
  CozyCornerBracket,
  CozyGuitarMusicBackdrop,
  CozyOrnamentalDivider,
  CozyTermBrushUnderline,
} from './CozyIllustrations';
import { ItemDetailModal } from './ItemDetailModal';
import { LevelModeSwitcher } from './LevelModeSwitcher';
import { PixelCatMascot } from './PixelStudyArt';
import { isAiSavedTopic, TopicIllustration } from './TopicIcons';
import { TopicWheelModal } from './TopicWheelModal';
import { VintageBookSpinesCluster } from './VintageOrnaments';

export interface CommitReviewPayload {
  item: LexicalItem;
  outcome: GameOutcome;
  gameMode: GameMode;
  stimulusVariant: StimulusVariant;
  xpDelta: number;
  isRetry: boolean;
  learningStepsMinutes?: readonly number[];
  sourceStage?:
    | 'learn_new'
    | 'new_drill'
    | 'daily_review'
    | 'fluency_loop'
    | 'practice';
}

interface LearnNewViewProps {
  lexicon: readonly LexicalItem[];
  allLexicon?: readonly LexicalItem[];
  statesMap: Readonly<Record<string, UserItemState>>;
  dailyQueue: DailyQueueResult;
  settings: AppSettings;
  levelCounts: Record<StudyLevelMode, number>;
  skippedCount: number;
  onCommitReview: (payload: CommitReviewPayload) => Promise<void>;
  onMarkKnownFastTrack: (itemId: string) => Promise<void>;
  onUpdateDailyNewLimit: (limit: number | null) => void;
  onUpdateStudyLevelMode: (mode: StudyLevelMode) => void;
  onUpdateHackerMode: (mode: HackerMode) => void;
  onToggleHackerKeepC1Phrases: () => void;
  onAwardRetryXp: (xpDelta: number) => void;
  onSaveItemMeta?: (
    itemId: string,
    patch: { mnemonic?: string; customMnemonic?: string; suspended?: boolean },
  ) => Promise<void>;
  onNavigate: (tab: TabId) => void;
  onOpenNewDrill: () => void;
}

const DAILY_LIMIT_OPTIONS: ReadonlyArray<{
  value: number | null;
  label: string;
}> = [
  { value: null, label: 'Không giới hạn' },
  { value: 15, label: '15' },
  { value: 20, label: '20' },
  { value: 30, label: '30' },
];

const GROUP_LABELS: Record<LexicalGroup, string> = {
  COLLOCATION: 'Collocation',
  SINGLE_WORD: 'Từ đơn',
  PHRASAL_VERB: 'Cụm động từ',
  IDIOM: 'Thành ngữ',
};

type WizardPhase = 'expose' | 'round1_g1' | 'round2' | 'summary';

interface RoundCard {
  uid: string;
  item: LexicalItem;
  isRetry: boolean;
}

const LEARN_STEPS_MINUTES: readonly number[] = [10, 30];

export function LearnNewView({
  lexicon,
  allLexicon,
  statesMap,
  dailyQueue,
  settings,
  levelCounts,
  skippedCount,
  onCommitReview,
  onMarkKnownFastTrack,
  onUpdateDailyNewLimit,
  onUpdateStudyLevelMode,
  onUpdateHackerMode,
  onToggleHackerKeepC1Phrases,
  onAwardRetryXp,
  onSaveItemMeta,
  onNavigate,
  onOpenNewDrill,
}: LearnNewViewProps) {
  const levelMeta = getLevelModeMeta(settings.studyLevelMode);
  const fullPool = useMemo(
    () => (allLexicon && allLexicon.length > 0 ? allLexicon : lexicon),
    [allLexicon, lexicon],
  );
  const lexiconById = useMemo(() => {
    const map: Record<string, LexicalItem> = {};
    for (const item of fullPool) {
      map[item.item_id] = item;
    }
    return map;
  }, [fullPool]);

  // 2-Stage Roadmap (Noob / Pro / Hacker c1_to_c2 / Hacker c2_direct) + Topic breakdown
  const roadmap = useMemo(
    () =>
      computeLearnRoadmap({
        lexicon: fullPool,
        statesMap,
        settings,
      }),
    [fullPool, statesMap, settings],
  );

  const availableC1PhrasesCount = useMemo(() => {
    let count = 0;
    for (const item of fullPool) {
      if (
        !item.isCustom &&
        normalizeCefrLevel(item.cefr) === 'C1' &&
        isPhraseOrIdiom(item)
      ) {
        count++;
      }
    }
    return count;
  }, [fullPool]);

  const [selectedTopicKey, setSelectedTopicKey] = useState<string>(
    () => loadSavedLearnTopicKey() ?? '',
  );
  const [topicWheelOpen, setTopicWheelOpen] = useState<boolean>(false);
  const [congratsModal, setCongratsModal] = useState<{
    key: StageCongratsKey;
    title: string;
    message: string;
    stage2Total: number;
  } | null>(null);

  const [phase, setPhase] = useState<WizardPhase>('expose');
  const [batchItems, setBatchItems] = useState<LexicalItem[]>([]);
  const [exposeIndex, setExposeIndex] = useState(0);
  const [round2Choice, setRound2Choice] = useState<'G3' | 'G2'>('G3');

  // Fast-check "Đã biết từ này" state
  const [fastCheckOpen, setFastCheckOpen] = useState(false);
  const [fastCheckInput, setFastCheckInput] = useState('');
  const [fastCheckFeedback, setFastCheckFeedback] = useState<{
    kind: 'ok' | 'fail';
    text: string;
  } | null>(null);
  const [fastTrackedTerms, setFastTrackedTerms] = useState<string[]>([]);
  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const fastInputRef = useRef<HTMLInputElement | null>(null);
  const activeDetailItem = detailItemId ? lexiconById[detailItemId] ?? null : null;

  // Cozy Lo-fi deck transition & micro-interaction states
  const [cardTransition, setCardTransition] = useState<
    | { kind: 'idle' }
    | { kind: 'next'; exitingItem: LexicalItem }
    | { kind: 'prev'; pushedBackItem: LexicalItem }
  >({ kind: 'idle' });
  const transitionTimerRef = useRef<number | null>(null);
  const [ornamentPulseKey, setOrnamentPulseKey] = useState(0);
  const [knownGlowActive, setKnownGlowActive] = useState(false);
  const knownGlowTimerRef = useRef<number | null>(null);
  const [catBurstKey, setCatBurstKey] = useState(0);
  const [knownSparkleKey, setKnownSparkleKey] = useState(0);
  const [swipeOffsetX, setSwipeOffsetX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const swipeRef = useRef<{
    startX: number;
    startY: number;
    locked: 'x' | 'y' | null;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      if (knownGlowTimerRef.current !== null) {
        window.clearTimeout(knownGlowTimerRef.current);
      }
    };
  }, []);

  // Round 1 & Round 2 queues
  const [roundCards, setRoundCards] = useState<RoundCard[]>([]);
  const [roundCursor, setRoundCursor] = useState(0);
  const [combo, setCombo] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [retryXpCount, setRetryXpCount] = useState(0);

  // Keep selectedTopicKey valid whenever stage/level/topics update
  useEffect(() => {
    if (roadmap.topics.length === 0) return;
    const exists = roadmap.topics.some((t) => t.key === selectedTopicKey);
    if (!exists) {
      const firstIncomplete =
        roadmap.topics.find((t) => t.remainingNewCount > 0) ?? roadmap.topics[0];
      setSelectedTopicKey(firstIncomplete.key);
      saveLearnTopicKey(firstIncomplete.key);
    }
  }, [roadmap.topics, selectedTopicKey]);

  const activeTopic = useMemo(() => {
    if (roadmap.topics.length === 0) return null;
    return (
      roadmap.topics.find((t) => t.key === selectedTopicKey) ?? roadmap.topics[0]
    );
  }, [roadmap.topics, selectedTopicKey]);

  const nextIncompleteTopic = useMemo(() => {
    if (roadmap.topics.length === 0) return null;
    const currentIdx = roadmap.topics.findIndex((t) => t.key === activeTopic?.key);
    const startIdx = currentIdx >= 0 ? currentIdx : 0;
    for (let offset = 1; offset <= roadmap.topics.length; offset++) {
      const candidate =
        roadmap.topics[(startIdx + offset) % roadmap.topics.length];
      if (
        candidate &&
        candidate.remainingNewCount > 0 &&
        candidate.key !== activeTopic?.key
      ) {
        return candidate;
      }
    }
    return null;
  }, [roadmap.topics, activeTopic?.key]);

  const completedTopicsCount = useMemo(
    () => roadmap.topics.filter((t) => t.isCompleted).length,
    [roadmap.topics],
  );

  // Strict per-topic NEW batch sorted ascending by normalized CEFR (B1 -> B2 -> C1 -> C2)
  const topicNextBatch = useMemo(() => {
    if (!activeTopic) return [];
    return selectTopicNewBatch({
      activePool: roadmap.activePool,
      topicKey: activeTopic.key,
      statesMap,
      limit: dailyQueue.effectiveNewLimit,
      introducedTodayCount: dailyQueue.introducedTodayCount,
      batchSize: 5,
    });
  }, [
    activeTopic,
    roadmap.activePool,
    statesMap,
    dailyQueue.effectiveNewLimit,
    dailyQueue.introducedTodayCount,
  ]);

  // Trigger Stage 1 -> Stage 2 Celebration Modal ONCE per level mode when Stage 1 reaches 0 NEW words
  useEffect(() => {
    if (
      roadmap.hasTwoStages &&
      roadmap.stage1Completed &&
      roadmap.stage2Total > 0 &&
      roadmap.congratsKey &&
      !hasShownStage1Congrats(roadmap.congratsKey)
    ) {
      markStage1CongratsShown(roadmap.congratsKey);
      playSessionFanfare();
      setCongratsModal({
        key: roadmap.congratsKey,
        title: roadmap.congratsTitle,
        message: roadmap.congratsMessage,
        stage2Total: roadmap.stage2Total,
      });
    }
  }, [
    roadmap.hasTwoStages,
    roadmap.stage1Completed,
    roadmap.stage2Total,
    roadmap.congratsKey,
    roadmap.congratsTitle,
    roadmap.congratsMessage,
  ]);

  const batchContextKey = `${roadmap.studyLevelMode}|${roadmap.hackerMode}|${roadmap.hackerKeepC1Phrases}|${roadmap.activeStage}|${activeTopic?.key ?? ''}`;
  const prevBatchContextKeyRef = useRef<string>(batchContextKey);

  // Hydrate initial expose batch if empty
  useEffect(() => {
    if (phase === 'expose' && batchItems.length === 0 && topicNextBatch.length > 0) {
      setBatchItems(topicNextBatch);
      setExposeIndex(0);
      setRound2Choice(topicNextBatch.length >= 4 ? 'G3' : 'G2');
    }
  }, [phase, batchItems.length, topicNextBatch]);

  // Immediately re-sync exposure batch whenever level, hacker options, stage, or active topic changes
  useEffect(() => {
    if (prevBatchContextKeyRef.current === batchContextKey) return;
    prevBatchContextKeyRef.current = batchContextKey;
    if (phase === 'expose') {
      setBatchItems(topicNextBatch);
      setExposeIndex(0);
      setFastCheckOpen(false);
      setFastCheckInput('');
      setFastCheckFeedback(null);
      setRound2Choice(topicNextBatch.length >= 4 ? 'G3' : 'G2');
    }
  }, [batchContextKey, phase, topicNextBatch]);

  const currentExposeItem = batchItems[exposeIndex] ?? null;

  const handleSelectTopic = (topicKey: string) => {
    setSelectedTopicKey(topicKey);
    saveLearnTopicKey(topicKey);
    const nextBatch = selectTopicNewBatch({
      activePool: roadmap.activePool,
      topicKey,
      statesMap,
      limit: dailyQueue.effectiveNewLimit,
      introducedTodayCount: dailyQueue.introducedTodayCount,
      batchSize: 5,
    });
    setBatchItems(nextBatch);
    setExposeIndex(0);
    setPhase('expose');
    setFastCheckOpen(false);
    setFastCheckInput('');
    setFastCheckFeedback(null);
    setFastTrackedTerms([]);
    setRoundCards([]);
    setRoundCursor(0);
    setCombo(0);
    setSessionXp(0);
    setRetryXpCount(0);
    setRound2Choice(nextBatch.length >= 4 ? 'G3' : 'G2');
  };

  const handleEnterStage2FromCongrats = () => {
    setCongratsModal(null);
    const firstC2Topic =
      roadmap.topics.find((t) => t.remainingNewCount > 0) ?? roadmap.topics[0];
    if (firstC2Topic) {
      handleSelectTopic(firstC2Topic.key);
    }
  };

  const startNextBatch = () => {
    setBatchItems(topicNextBatch);
    setExposeIndex(0);
    setPhase('expose');
    setFastCheckOpen(false);
    setFastCheckInput('');
    setFastCheckFeedback(null);
    setFastTrackedTerms([]);
    setRoundCards([]);
    setRoundCursor(0);
    setCombo(0);
    setSessionXp(0);
    setRetryXpCount(0);
    setRound2Choice(topicNextBatch.length >= 4 ? 'G3' : 'G2');
  };

  const triggerDeckTransition = (
    direction: 'next' | 'prev',
    outgoingItem: LexicalItem | null,
  ) => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    setOrnamentPulseKey((k) => k + 1);
    if (!outgoingItem) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setCardTransition({ kind: 'idle' });
      return;
    }
    if (direction === 'next') {
      setCardTransition({ kind: 'next', exitingItem: outgoingItem });
    } else {
      setCardTransition({ kind: 'prev', pushedBackItem: outgoingItem });
    }
    transitionTimerRef.current = window.setTimeout(() => {
      setCardTransition({ kind: 'idle' });
      transitionTimerRef.current = null;
    }, 340);
  };

  const goToExposeIndex = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(batchItems.length - 1, nextIdx));
    if (clamped === exposeIndex) return;
    const direction: 'next' | 'prev' = clamped > exposeIndex ? 'next' : 'prev';
    triggerDeckTransition(direction, currentExposeItem);
    setExposeIndex(clamped);
    setFastCheckOpen(false);
    setFastCheckFeedback(null);
  };

  const handleCardTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (fastCheckOpen || Boolean(detailItemId) || batchItems.length <= 1) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      target.closest('button, input, textarea, select, a, kbd, [role="button"]')
    ) {
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    swipeRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      locked: null,
    };
  };

  const handleCardTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    const s = swipeRef.current;
    if (!s) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dx = touch.clientX - s.startX;
    const dy = touch.clientY - s.startY;
    if (s.locked === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      s.locked = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'x' : 'y';
      if (s.locked === 'x') {
        setIsSwiping(true);
      }
    }
    if (s.locked !== 'x') return;
    const atStart = exposeIndex === 0 && dx > 0;
    const atEnd = exposeIndex === batchItems.length - 1 && dx < 0;
    const damped = atStart || atEnd ? dx * 0.25 : dx * 0.85;
    setSwipeOffsetX(Math.max(-130, Math.min(130, damped)));
  };

  const handleCardTouchEnd = () => {
    const s = swipeRef.current;
    swipeRef.current = null;
    if (!s || s.locked !== 'x') {
      setIsSwiping(false);
      setSwipeOffsetX(0);
      return;
    }
    const threshold = 58;
    const offset = swipeOffsetX;
    setIsSwiping(false);
    setSwipeOffsetX(0);
    if (offset <= -threshold && exposeIndex < batchItems.length - 1) {
      goToExposeIndex(exposeIndex + 1);
    } else if (offset >= threshold && exposeIndex > 0) {
      goToExposeIndex(exposeIndex - 1);
    }
  };

  const triggerKnownGlow = () => {
    setKnownSparkleKey((k) => k + 1);
    setCatBurstKey((k) => k + 1);
    setKnownGlowActive(false);
    if (knownGlowTimerRef.current !== null) {
      window.clearTimeout(knownGlowTimerRef.current);
    }
    window.requestAnimationFrame(() => {
      setKnownGlowActive(true);
      knownGlowTimerRef.current = window.setTimeout(() => {
        setKnownGlowActive(false);
        knownGlowTimerRef.current = null;
      }, 680);
    });
  };

  const handleOpenFastCheck = () => {
    triggerKnownGlow();
    setFastCheckOpen(true);
    setFastCheckInput('');
    setFastCheckFeedback(null);
    window.setTimeout(() => fastInputRef.current?.focus(), 60);
  };

  const handleSubmitFastCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentExposeItem) return;
    const raw = fastCheckInput.trim();
    if (!raw) return;

    const match = evaluateTextMatch(raw, currentExposeItem);
    if (match.matchType === 'EXACT') {
      const masteredItem = currentExposeItem;
      playCorrectChime(4);
      triggerKnownGlow();
      await onMarkKnownFastTrack(masteredItem.item_id);
      setFastTrackedTerms((prev) => [...prev, masteredItem.term]);
      setSessionXp((prev) => prev + 8);
      setFastCheckFeedback({
        kind: 'ok',
        text: `Chuẩn xác! "${masteredItem.term}" đã lên thẳng REVIEW (S = 14, D = 3, +14 ngày, mở cổng F1).`,
      });

      const remaining = batchItems.filter(
        (it) => it.item_id !== masteredItem.item_id,
      );
      window.setTimeout(() => {
        setFastCheckOpen(false);
        setFastCheckInput('');
        setFastCheckFeedback(null);
        if (remaining.length > 0) {
          triggerDeckTransition('next', masteredItem);
        }
        setBatchItems(remaining);
        setExposeIndex((prevIdx) =>
          Math.min(prevIdx, Math.max(0, remaining.length - 1)),
        );
        if (remaining.length === 0) {
          playSessionFanfare();
          setPhase('summary');
        }
      }, 900);
    } else {
      playWrongSoft();
      setFastCheckFeedback({
        kind: 'fail',
        text: `Chưa khớp (đáp án chuẩn: "${currentExposeItem.term}"). Giữ lại từ này trong lô học để ghi nhớ chắc nhé.`,
      });
    }
  };

  const beginRound1 = () => {
    if (batchItems.length === 0) {
      playSessionFanfare();
      setPhase('summary');
      return;
    }
    const cards: RoundCard[] = batchItems.map((item, i) => ({
      uid: `r1-${item.item_id}-${i}`,
      item,
      isRetry: false,
    }));
    setTopicWheelOpen(false);
    setRoundCards(cards);
    setRoundCursor(0);
    setPhase('round1_g1');
  };

  const beginRound2 = () => {
    if (batchItems.length === 0) {
      playSessionFanfare();
      setPhase('summary');
      return;
    }
    const effectiveChoice: 'G3' | 'G2' =
      round2Choice === 'G3' && batchItems.length >= 2 ? 'G3' : 'G2';
    setRound2Choice(effectiveChoice);
    if (effectiveChoice === 'G2') {
      const cards: RoundCard[] = batchItems.map((item, i) => ({
        uid: `r2-${item.item_id}-${i}`,
        item,
        isRetry: false,
      }));
      setRoundCards(cards);
      setRoundCursor(0);
    }
    setPhase('round2');
  };

  const isSubmittingRef = useRef<boolean>(false);

  const handleCardRoundComplete = async (
    outcome: GameOutcome,
    mode: 'G1' | 'G2',
  ) => {
    const activeCard = roundCards[roundCursor];
    if (!activeCard || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    try {
      const nextQueue = [...roundCards];

      if (activeCard.isRetry) {
        if (outcome.isCorrect) {
          onAwardRetryXp(3);
          setSessionXp((prev) => prev + 3);
          setRetryXpCount((prev) => prev + 1);
          setCombo((prev) => prev + 1);
        } else {
          setCombo(0);
          nextQueue.push({
            uid: `retry-${activeCard.item.item_id}-${Date.now()}`,
            item: activeCard.item,
            isRetry: true,
          });
        }
      } else {
        const xpGain = outcome.isCorrect ? 5 : 0;
        await onCommitReview({
          item: activeCard.item,
          outcome,
          gameMode: mode,
          stimulusVariant: 'meaning',
          xpDelta: xpGain,
          isRetry: false,
          learningStepsMinutes: LEARN_STEPS_MINUTES,
          sourceStage: 'learn_new',
        });

        if (outcome.isCorrect) {
          setCombo((prev) => prev + 1);
          setSessionXp((prev) => prev + xpGain);
        } else {
          setCombo(0);
          // Re-queue after >= 4 cards or at end of batch
          const insertAt = Math.min(nextQueue.length, roundCursor + 5);
          nextQueue.splice(insertAt, 0, {
            uid: `retry-${activeCard.item.item_id}-${Date.now()}`,
            item: activeCard.item,
            isRetry: true,
          });
        }
      }

      setRoundCards(nextQueue);
      const nextIdx = roundCursor + 1;

      if (nextIdx >= nextQueue.length) {
        if (phase === 'round1_g1') {
          beginRound2();
        } else {
          playSessionFanfare();
          setPhase('summary');
        }
      } else {
        setRoundCursor(nextIdx);
      }
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const handleRound2G3Complete = async (results: ChunkMatchItemResult[]) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    try {
      let earned = 0;
      for (const res of results) {
        const xpDelta = res.isCorrect ? 6 : 2;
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
          learningStepsMinutes: LEARN_STEPS_MINUTES,
          sourceStage: 'learn_new',
        });
      }
      setSessionXp((prev) => prev + earned);
      playSessionFanfare();
      setPhase('summary');
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const activeRoundCard = roundCards[roundCursor] ?? null;
  const activeRoundState = activeRoundCard
    ? statesMap[activeRoundCard.item.item_id]
    : undefined;
  const activeRoundDistractorPool = useMemo(
    () =>
      activeRoundCard
        ? buildGameDistractorPool(lexicon, allLexicon, activeRoundCard.item)
        : lexicon,
    [lexicon, allLexicon, activeRoundCard],
  );

  const progressPct = useMemo(() => {
    if (phase === 'expose') {
      return batchItems.length > 0
        ? Math.round(((exposeIndex + 1) / batchItems.length) * 100)
        : 0;
    }
    if (phase === 'round1_g1' || (phase === 'round2' && round2Choice === 'G2')) {
      return roundCards.length > 0
        ? Math.round((roundCursor / roundCards.length) * 100)
        : 0;
    }
    return phase === 'summary' ? 100 : 50;
  }, [phase, batchItems.length, exposeIndex, round2Choice, roundCards.length, roundCursor]);

  const renderLimitSwitcher = () => (
    <div
      role="group"
      aria-label="Hạn mức từ mới mỗi ngày"
      className="pixel-segmented flex-wrap"
    >
      <span className="px-2 text-[11px] font-semibold text-[#C9B093]">
        Hạn mức/ngày:
      </span>
      {DAILY_LIMIT_OPTIONS.map((opt) => {
        const active = settings.daily_new_limit === opt.value;
        return (
          <button
            key={opt.label}
            type="button"
            onClick={() => onUpdateDailyNewLimit(opt.value)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold whitespace-nowrap ${
              active ? 'pixel-btn-gold' : 'pixel-segmented-item'
            }`}
          >
            {opt.value === null && <InfinityIcon className="h-3.5 w-3.5" />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );

  const renderStageAndTopicShell = () => (
    <div className="space-y-4">
      {/* Compact Stage Header & Progress Card */}
      <section className="vintage-parchment-card relative overflow-hidden p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="pixel-badge">
              {roadmap.hasTwoStages ? `Chặng ${roadmap.activeStage}/2` : 'Hacker C2'}
            </span>
            <span className="text-sm font-bold text-[#2C1A0E]">
              {roadmap.activeStageTitle}
            </span>
            <span className="font-mono text-xs font-medium text-[#6E5038] tabular-nums">
              ({roadmap.activeStageProgressPct}% · còn {roadmap.activeStageRemainingNew.toLocaleString('vi-VN')} từ)
            </span>
          </div>

          {roadmap.topics.length > 0 && (
            <button
              type="button"
              data-tour="topic-wheel"
              onClick={() => setTopicWheelOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={topicWheelOpen}
              className="pixel-btn-cream px-2.5 py-1.5 text-xs whitespace-nowrap"
            >
              {activeTopic ? (
                <TopicIllustration
                  cd={activeTopic.cd}
                  topic={activeTopic.topic}
                  keyId={activeTopic.key}
                  className="h-5 w-5 shrink-0"
                />
              ) : (
                <Compass className="h-3.5 w-3.5 shrink-0 text-[#A04212]" />
              )}
              <span className="max-w-[160px] truncate font-bold">
                {activeTopic
                  ? `${isAiSavedTopic(activeTopic) ? 'Tự lưu AI' : activeTopic.cd} · ${activeTopic.topic}`
                  : 'Chọn chủ đề'}
              </span>
              <Compass className="h-3.5 w-3.5 shrink-0 text-[#9E4F19]" />
            </button>
          )}
        </div>

        <div className="h-3 w-full overflow-hidden rounded-[2px] border-2 border-[#2A1810] bg-[#3B2418] p-[2px]">
          <div
            className="h-full rounded-[1px] bg-gradient-to-r from-[#C86E22] via-[#EFA849] to-[#FBD17B] transition-all duration-300"
            style={{ width: `${roadmap.activeStageProgressPct}%` }}
          />
        </div>

        {/* Compact Hacker Quick Switcher */}
        {settings.studyLevelMode === 'GOAT' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div
              role="group"
              aria-label="Lộ trình Hacker"
              className="pixel-segmented flex-wrap"
            >
              <button
                type="button"
                onClick={() => onUpdateHackerMode('c1_to_c2')}
                className={`px-2.5 py-1 text-xs font-bold whitespace-nowrap ${
                  roadmap.hackerMode === 'c1_to_c2'
                    ? 'pixel-btn-gold'
                    : 'pixel-segmented-item'
                }`}
              >
                C1 → C2
              </button>
              <button
                type="button"
                onClick={() => onUpdateHackerMode('c2_direct')}
                className={`px-2.5 py-1 text-xs font-bold whitespace-nowrap ${
                  roadmap.hackerMode === 'c2_direct'
                    ? 'pixel-btn-gold'
                    : 'pixel-segmented-item'
                }`}
              >
                Nhảy thẳng C2
              </button>
            </div>

            {roadmap.hackerMode === 'c2_direct' && (
              <button
                type="button"
                role="switch"
                aria-checked={roadmap.hackerKeepC1Phrases}
                onClick={onToggleHackerKeepC1Phrases}
                className={`px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  roadmap.hackerKeepC1Phrases
                    ? 'pixel-btn-gold'
                    : 'pixel-btn-cream'
                }`}
              >
                <span>
                  Giữ Idiom/Cụm C1
                  {availableC1PhrasesCount > 0 ? ` (+${availableC1PhrasesCount})` : ''}
                </span>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-[2px] border border-[#2A1810]/60 transition-colors ${
                    roadmap.hackerKeepC1Phrases
                      ? 'bg-[#2A1810]/35'
                      : 'bg-[#BC9E77]'
                  }`}
                >
                  <span
                    className={`inline-block h-2.5 w-2.5 rounded-[1px] bg-[#FFF6E5] transition-transform ${
                      roadmap.hackerKeepC1Phrases
                        ? 'translate-x-3.5'
                        : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );

  const renderTopicWheelModal = () => (
    <TopicWheelModal
      isOpen={topicWheelOpen}
      topics={roadmap.topics}
      selectedTopicKey={activeTopic?.key ?? selectedTopicKey}
      completedTopicsCount={completedTopicsCount}
      stageTitle={roadmap.hasTwoStages ? `Chặng ${roadmap.activeStage}/2` : 'Hacker C2'}
      onSelectTopic={handleSelectTopic}
      onClose={() => setTopicWheelOpen(false)}
    />
  );

  const renderCongratsModal = () => {
    if (!congratsModal) return null;
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="stage1-congrats-title"
        className="pixel-modal-backdrop fixed inset-0 z-[60] flex items-center justify-center p-4"
      >
        <div className="pixel-modal animate-glass-enter max-h-[88vh] w-full max-w-lg overflow-y-auto p-6 text-center sm:p-8">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleEnterStage2FromCongrats}
              aria-label="Đóng thông báo chúc mừng"
              className="pixel-btn-cream flex h-9 w-9 items-center justify-center p-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mx-auto -mt-4 flex h-16 w-16 items-center justify-center rounded-[3px] border-2 border-[#8A531E] bg-[#F3DC9B] text-[#9E4F19]">
            <Trophy className="h-8 w-8" />
          </div>

          <p className="mt-4">
            <span className="pixel-badge">Hoàn thành 100% Chặng 1</span>
          </p>
          <h2
            id="stage1-congrats-title"
            className="font-vintage mt-2 text-2xl font-bold tracking-tight text-[#2C1A0E]"
          >
            {congratsModal.title}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#5C412B]">
            {congratsModal.message}
          </p>

          <div className="pixel-subcard mx-auto mt-5 flex items-center justify-center gap-3 !bg-[#EFE3CB] px-4 py-3 text-xs font-semibold text-[#2C1A0E]">
            <Sparkles className="h-4 w-4 shrink-0 text-[#B86B2B]" />
            <span>
              Chặng 2 đã sẵn sàng với{' '}
              <strong className="font-mono text-[#9E4F19] tabular-nums">
                {congratsModal.stage2Total.toLocaleString('vi-VN')} từ C2
              </strong>{' '}
              chia theo từng chủ đề.
            </span>
          </div>

          <button
            type="button"
            onClick={handleEnterStage2FromCongrats}
            className="pixel-btn-gold mt-6 inline-flex w-full items-center justify-center gap-2 px-6 py-3.5 text-sm font-bold"
          >
            <span>Bước sang Chặng 2: Chinh phục C2</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  };

  // ---------------- Empty Topic / Daily Quota / All NEW Words Learned ----------------
  if (phase === 'expose' && batchItems.length === 0) {
    const hitFiniteCap =
      dailyQueue.effectiveNewLimit !== null &&
      dailyQueue.introducedTodayCount >= dailyQueue.effectiveNewLimit &&
      roadmap.activeStageRemainingNew > 0;
    const topicCompletedButStageHasMore =
      Boolean(activeTopic?.isCompleted) &&
      nextIncompleteTopic !== null &&
      !hitFiniteCap;

    return (
      <section className="mx-auto max-w-4xl space-y-5">
        {renderCongratsModal()}
        {renderTopicWheelModal()}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#E4B476]">
              Tab 1 · Học Mới · Ngày học {dailyQueue.studyDay}
            </p>
            <p className="text-xs font-medium text-[#C9B093]">
              Đã nạp hôm nay:{' '}
              <strong className="font-mono text-[#F6E8D5]">
                {dailyQueue.introducedTodayCount} từ
              </strong>{' '}
              · Còn lại trong chặng:{' '}
              <strong className="font-mono text-[#F6E8D5]">
                {roadmap.activeStageRemainingNew} từ mới
              </strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <LevelModeSwitcher
              mode={settings.studyLevelMode}
              counts={levelCounts}
              onChange={onUpdateStudyLevelMode}
              compact
            />
            {renderLimitSwitcher()}
          </div>
        </div>

        {renderStageAndTopicShell()}

        <div className="vintage-parchment-card animate-glass-enter p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[3px] border-2 border-[#355A2B] bg-[#DCEBD8] text-[#2F4816]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h1 className="font-vintage mt-4 text-2xl font-bold tracking-tight text-[#2C1A0E]">
            {topicCompletedButStageHasMore && activeTopic
              ? `Chúc mừng! Đã hoàn thành chủ đề ${activeTopic.cd}: ${activeTopic.topic}`
              : roadmap.activeStageRemainingNew === 0
                ? 'Đã chinh phục toàn bộ từ mới trong chặng này!'
                : `Đã đạt mức ${dailyQueue.effectiveNewLimit} từ mới hôm nay`}
          </h1>
          <p className="mt-2 text-sm text-[#6E5038]">
            {topicCompletedButStageHasMore && nextIncompleteTopic
              ? `Chủ đề này đã sạch từ mới ở ${roadmap.activeStageTitle}. Chủ đề tiếp theo "${nextIncompleteTopic.cd}: ${nextIncompleteTopic.topic}" đang có ${nextIncompleteTopic.remainingNewCount} từ mới chờ bạn.`
              : hitFiniteCap
                ? `Bạn đã nạp ${dailyQueue.introducedTodayCount}/${dailyQueue.effectiveNewLimit} từ hôm nay. Bật Không giới hạn để tiếp tục học các lô 5 từ ngay lập tức.`
                : 'Toàn bộ từ mới trong lộ trình hiện tại đã được đưa vào FSRS-6. Hãy luyện sâu hoặc ôn tập tại Đấu trường!'}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {topicCompletedButStageHasMore && nextIncompleteTopic && (
              <button
                type="button"
                onClick={() => handleSelectTopic(nextIncompleteTopic.key)}
                className="pixel-btn-gold px-5 py-2.5 text-sm"
              >
                <ArrowRight className="h-4 w-4 shrink-0" />
                <span>
                  Học tiếp: {nextIncompleteTopic.cd} · {nextIncompleteTopic.topic} (
                  {nextIncompleteTopic.remainingNewCount} từ mới)
                </span>
              </button>
            )}

            {hitFiniteCap && (
              <button
                type="button"
                onClick={() => onUpdateDailyNewLimit(null)}
                className="pixel-btn-gold px-5 py-2.5 text-sm whitespace-nowrap"
              >
                <InfinityIcon className="h-4 w-4" />
                <span>Mở Không giới hạn &amp; học tiếp →</span>
              </button>
            )}

            {dailyQueue.pendingNewDrillCount > 0 && (
              <button
                type="button"
                onClick={onOpenNewDrill}
                className="pixel-btn-cream px-5 py-2.5 text-sm !text-[#9E4F19] whitespace-nowrap"
              >
                <Sparkles className="h-4 w-4" />
                <span>Luyện Sâu Từ Mới ({dailyQueue.pendingNewDrillCount} từ) →</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('arena')}
              className={`px-5 py-2.5 text-sm whitespace-nowrap ${
                hitFiniteCap || topicCompletedButStageHasMore
                  ? 'pixel-btn-cream'
                  : 'pixel-btn-gold'
              }`}
            >
              <Swords className="h-4 w-4" />
              <span>Sang Đấu trường ôn</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('lexicon')}
              className="pixel-btn-cream px-5 py-2.5 text-sm whitespace-nowrap"
            >
              <Layers className="h-4 w-4" />
              <span>Mở Kho từ</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  const nextBatchCount = Math.min(5, topicNextBatch.length);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {renderCongratsModal()}
      {renderTopicWheelModal()}

      {/* Clean Single-Row Header on Dark Walnut Wood */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div>
            <h1 className="font-vintage text-3xl font-bold tracking-tight text-[#F6E8D5] drop-shadow-[0_2px_4px_rgba(10,5,1,0.6)]">
              {phase === 'expose' && `Học lô ${batchItems.length} từ`}
              {phase === 'round1_g1' && 'Kiểm tra nhanh · Vòng 1'}
              {phase === 'round2' && `Kiểm tra nhanh · Vòng 2 (${round2Choice})`}
              {phase === 'summary' && 'Hoàn tất lô học mới!'}
            </h1>
            <p className="mt-1 font-mono text-xs text-[#C9B093] tabular-nums">
              Hôm nay +{dailyQueue.introducedTodayCount}
              {dailyQueue.effectiveNewLimit !== null
                ? `/${dailyQueue.effectiveNewLimit}`
                : ''}{' '}
              · Chờ luyện sâu {dailyQueue.pendingNewDrillCount} · +{sessionXp} XP
            </p>
          </div>
          <VintageBookSpinesCluster className="hidden h-12 w-22 shrink-0 text-[#DFB278]/45 md:block" />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <LevelModeSwitcher
            mode={settings.studyLevelMode}
            counts={levelCounts}
            onChange={onUpdateStudyLevelMode}
            compact
          />
          {renderLimitSwitcher()}
        </div>
      </div>

      {/* Unified Compact Stage & Topic Bar */}
      {renderStageAndTopicShell()}

      {/* Compact Advisory When DUE > 80 */}
      {dailyQueue.overloadActive && (
        <div className="pixel-subcard flex flex-wrap items-center justify-between gap-2 !border-[#8A531E] !bg-[#FBE9B7] px-4 py-3 text-xs text-[#2C1A0E]">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#B86B2B]" />
            <span>
              Đang có <strong className="font-mono text-[#9E4F19] tabular-nums">{dailyQueue.totalDueCount}</strong> thẻ đến hạn — có thể xen kẽ ôn ở Đấu trường.
            </span>
          </span>
          <button
            type="button"
            onClick={() => onNavigate('arena')}
            className="font-bold text-[#9E4F19] underline-offset-2 hover:underline"
          >
            Sang Ôn tập
          </button>
        </div>
      )}

      {/* Clean Pixel Amber Progress Bar + Glowing Step Labels on Walnut Wood */}
      <div className="space-y-2 pt-1">
        <div className="h-3 w-full overflow-hidden rounded-[2px] border-2 border-[#2A1810] bg-[#20120B] p-[2px]">
          <div
            className="h-full rounded-[1px] bg-gradient-to-r from-[#C86E22] via-[#EFA849] to-[#FBD17B] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-xs font-medium text-[#B89A7C]">
          <span
            className={
              phase === 'expose'
                ? 'font-bold text-[#F5C06B] drop-shadow-[0_0_8px_rgba(245,176,86,0.55)]'
                : ''
            }
          >
            1. Làm quen
          </span>
          <span
            className={
              phase === 'round1_g1'
                ? 'font-bold text-[#F5C06B] drop-shadow-[0_0_8px_rgba(245,176,86,0.55)]'
                : ''
            }
          >
            2. Vòng 1 (G1)
          </span>
          <span
            className={
              phase === 'round2'
                ? 'font-bold text-[#F5C06B] drop-shadow-[0_0_8px_rgba(245,176,86,0.55)]'
                : ''
            }
          >
            3. Vòng 2 ({round2Choice})
          </span>
        </div>
      </div>

      {/* ================= STAGE 1: PROGRESSIVE DISCLOSURE (STRICTLY 4 ELEMENTS) ================= */}
      {phase === 'expose' && currentExposeItem && (
        <div className="space-y-5 overflow-x-clip">
          {/* Cozy Raised Amber Step Slider ("Từ 1 / 5") */}
          <div className="flex items-center gap-3.5">
            <div className="relative flex h-7 flex-1 items-center">
              {/* Recessed track groove */}
              <div className="h-3 w-full overflow-hidden rounded-[2px] border-2 border-[#2A1810] bg-[#21130C] p-[2px]">
                <div
                  className="h-full rounded-[1px] bg-gradient-to-r from-[#C86F22] via-[#EFA848] to-[#F7C766] transition-all duration-300"
                  style={{
                    width:
                      batchItems.length > 1
                        ? `${Math.max(8, (exposeIndex / (batchItems.length - 1)) * 100)}%`
                        : '100%',
                  }}
                />
              </div>

              {/* Clickable Step Dots aligned exactly to thumb knob positions */}
              <div className="pointer-events-none absolute inset-0">
                {batchItems.map((it, idx) => {
                  const ratio =
                    batchItems.length > 1 ? idx / (batchItems.length - 1) : 0.5;
                  return (
                    <button
                      key={it.item_id}
                      type="button"
                      onClick={() => goToExposeIndex(idx)}
                      aria-label={`Từ ${idx + 1}: ${it.term}`}
                      style={{
                        left: `calc(12px + (100% - 24px) * ${ratio})`,
                      }}
                      className="pointer-events-auto absolute top-1/2 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[2px] focus-visible:outline-2 focus-visible:outline-[#E4B476]"
                    >
                      <span
                        className={`h-2 w-2 rounded-[1px] transition-all duration-300 ${
                          idx < exposeIndex
                            ? 'bg-[#FFEFC2]'
                            : idx === exposeIndex
                              ? 'opacity-0'
                              : 'bg-[#7A593C]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Raised Grooved Amber Slider Knob */}
              <div
                aria-hidden="true"
                className="cozy-slider-thumb pointer-events-none absolute top-1/2 flex h-6 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-[3px] rounded-[2px] border-2 border-[#2A1810]"
                style={{
                  left:
                    batchItems.length > 1
                      ? `calc(12px + (100% - 24px) * ${exposeIndex / (batchItems.length - 1)})`
                      : '50%',
                }}
              >
                <span className="h-3 w-[1.5px] bg-[#5D2E0C]/70" />
                <span className="h-3 w-[1.5px] bg-[#5D2E0C]/70" />
              </div>

              {/* Native Drag/Touch Scrubber */}
              {batchItems.length > 1 && (
                <input
                  type="range"
                  min={0}
                  max={batchItems.length - 1}
                  step={1}
                  value={exposeIndex}
                  aria-label="Chọn từ trong lô học"
                  onChange={(e) => goToExposeIndex(Number(e.target.value))}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              )}
            </div>

            <span className="shrink-0 font-mono text-xs font-bold text-[#F3D9B1] tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]">
              Từ {exposeIndex + 1} / {batchItems.length}
            </span>
          </div>

          {/* Universal Cozy Lo-fi Stacked Flashcard Deck */}
          <div className="cozy-flashcard-shell overflow-visible">
            {/* Backing deck layers giving real paper stack depth */}
            {batchItems.length >= 3 && (
              <div aria-hidden="true" className="cozy-flashcard-layer-2" />
            )}
            {batchItems.length >= 2 && (
              <div aria-hidden="true" className="cozy-flashcard-layer-1" />
            )}

            {/* Top-left draped amber bookmark ribbon (sways subtly on card change) */}
            <div
              key={`ribbon-${ornamentPulseKey}`}
              className={`pointer-events-none absolute top-[15px] left-6 z-20 sm:left-8 ${
                ornamentPulseKey > 0 ? 'cozy-bookmark-sway' : ''
              }`}
            >
              <CozyBookmarkRibbon className="h-12 w-8 drop-shadow-[0_4px_6px_rgba(32,16,6,0.42)] sm:h-[54px] sm:w-9" />
            </div>

            {/* Top-right cream-caramel cat mascot with round glasses & brown headphones */}
            <div
              key={`cat-${ornamentPulseKey}-${catBurstKey}`}
              className={`pointer-events-none absolute top-[-18px] right-2 z-20 sm:top-[-22px] sm:right-5 ${
                ornamentPulseKey > 0 || catBurstKey > 0 ? 'cozy-cat-bounce' : ''
              }`}
            >
              <PixelCatMascot
                variant={catBurstKey > 0 ? 'cheer' : 'study'}
                size={76}
                className="drop-shadow-[0_4px_0_rgba(26,14,8,0.55)] sm:scale-110"
              />
            </div>

            {/* Pushed-back ghost card during Previous transition */}
            {cardTransition.kind === 'prev' && (
              <div
                aria-hidden="true"
                className="cozy-flashcard-main cozy-flashcard-overlay cozy-card-push-back z-[2] overflow-hidden opacity-90"
              >
                <div className="px-4 pt-10 pb-5 sm:px-7 sm:pt-11 sm:pb-6">
                  <p className="font-mono text-xs text-[#7A573B]">
                    {cardTransition.pushedBackItem.cd} ·{' '}
                    {cardTransition.pushedBackItem.topic}
                  </p>
                  <p className="font-vintage mt-4 text-3xl font-bold text-[#2B1B12]/70 sm:text-4xl">
                    {cardTransition.pushedBackItem.term}
                  </p>
                </div>
              </div>
            )}

            {/* Main Active Flashcard Face */}
            <article
              key={`active-${currentExposeItem.item_id}`}
              onTouchStart={handleCardTouchStart}
              onTouchMove={handleCardTouchMove}
              onTouchEnd={handleCardTouchEnd}
              onTouchCancel={handleCardTouchEnd}
              style={
                swipeOffsetX !== 0
                  ? {
                      transform: `translate3d(${swipeOffsetX}px, ${-Math.abs(swipeOffsetX) * 0.04}px, 0) rotate(${swipeOffsetX * 0.032}deg)`,
                      transition: isSwiping ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }
                  : undefined
              }
              className={`cozy-flashcard-main relative min-h-[372px] sm:min-h-[390px] ${
                cardTransition.kind === 'prev' ? 'z-[5] cozy-card-enter-left' : 'z-[3]'
              } ${
                cardTransition.kind === 'next' ? 'cozy-card-promote-up' : ''
              } ${knownGlowActive ? 'cozy-card-known-glow' : ''}`}
            >
              {/* 4 Vintage Bronze/Leather Corner Guards */}
              <CozyCornerBracket position="tl" className="z-10" />
              <CozyCornerBracket position="tr" className="z-10" />
              <CozyCornerBracket position="bl" className="z-10" />
              <CozyCornerBracket position="br" className="z-10" />

              {/* Clipped inner surface holding subtle acoustic guitar watermark & content */}
              <div className="relative z-[2] flex h-full flex-col overflow-hidden rounded-[17px] px-4 pt-10 pb-5 sm:px-7 sm:pt-11 sm:pb-6">
                {/* Warm Hand-Drawn Classic Acoustic Guitar & Music Staff Backdrop */}
                <CozyGuitarMusicBackdrop className="pointer-events-none absolute right-[-6px] bottom-[54px] h-[116px] w-[184px] opacity-[0.42] sm:right-2 sm:bottom-[50px] sm:h-[132px] sm:w-[208px]" />

                {/* Metadata Row: Stitched CEFR Badge + POS/Group + Topic */}
                <div className="relative z-[2] flex flex-col gap-1.5 text-xs font-mono text-[#6E5038]">
                  <div className="flex flex-wrap items-center gap-2 pr-14 sm:pr-20">
                    <span className="pixel-badge shrink-0">
                      {currentExposeItem.cefr}
                    </span>
                    <span className="font-semibold text-[#5C412B]">
                      {currentExposeItem.pos} · {GROUP_LABELS[currentExposeItem.group]}
                    </span>
                  </div>
                  <p className="truncate text-[11.5px] font-medium text-[#7A573B] sm:text-xs">
                    {currentExposeItem.cd} · {currentExposeItem.topic}
                  </p>
                </div>

                {/* Word Focus Box: slightly darker warm cream box containing word + brush underline + raised paper audio buttons */}
                <div className="pixel-subcard relative z-[2] mt-4 !bg-[#F2E4C8] px-4 pt-4 pb-3.5 sm:px-5 sm:pt-5 sm:pb-4">
                  <div className="inline-block max-w-full">
                    <h2 className="font-vintage text-[29px] leading-tight font-bold tracking-tight text-[#2B1B12] sm:text-[36px]">
                      <TermHighlight
                        term={currentExposeItem.term}
                        group={currentExposeItem.group}
                      />
                    </h2>
                    <CozyTermBrushUnderline className="mt-0.5" />
                  </div>

                  <div className="mt-4">
                    <AudioControls
                      text={currentExposeItem.term}
                      accent={settings.voice_accent}
                      variant="paper"
                      disableShortcuts={fastCheckOpen || Boolean(detailItemId)}
                    />
                  </div>
                </div>

                {/* Vintage Ornamental Filigree Divider with Amber Diamond */}
                <div className="relative z-[2] my-4">
                  <CozyOrnamentalDivider />
                </div>

                {/* Core Vietnamese Meaning */}
                <div className="relative z-[2]">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A573B]">
                    Nghĩa cốt lõi
                  </p>
                  <p className="mt-1 text-[21px] leading-snug font-bold text-[#2B1B12] sm:text-[23px]">
                    {currentExposeItem.meaning_vi_core}
                  </p>
                </div>

                {/* Honey-Gold Stitched "Tạo mẹo nhớ AI" Button & Leech Rescue */}
                <div className="relative z-[2]">
                  <AiMnemonicWidget
                    item={currentExposeItem}
                    userState={statesMap[currentExposeItem.item_id]}
                    compact
                    honeyStyle
                    className="mt-4"
                  />
                </div>

                {/* Single-Row Stitched Quick Actions: Chi tiết + Hỏi AI + Đã biết từ này */}
                <div className="relative z-[2] mt-5 flex items-center justify-between gap-1.5 border-t border-[#C9AA7F]/55 pt-4 sm:gap-2">
                  {!fastCheckOpen && (
                    <>
                      <button
                        type="button"
                        onClick={() => setDetailItemId(currentExposeItem.item_id)}
                        aria-haspopup="dialog"
                        className="pixel-btn-cream shrink-0 px-2.5 py-2 text-[11.5px] font-bold whitespace-nowrap sm:px-3.5 sm:text-xs"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#8E4314]" />
                        <span>Chi tiết</span>
                      </button>

                      <div className="relative flex min-w-0 items-center justify-end gap-1.5 sm:gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            dispatchAiLookup({
                              text: currentExposeItem.term,
                              contextSentence:
                                currentExposeItem.ex1 ||
                                currentExposeItem.ex2 ||
                                currentExposeItem.meaning_vi_core,
                              mode: 'quick',
                            })
                          }
                          className="pixel-btn-cream shrink-0 px-2.5 py-2 text-[11.5px] font-bold !text-[#8E4314] whitespace-nowrap sm:px-3.5 sm:text-xs"
                        >
                          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#C87A24]" />
                          <span>Hỏi AI</span>
                        </button>

                        <div className="relative shrink-0">
                          {knownSparkleKey > 0 && (
                            <div
                              key={`sparks-${knownSparkleKey}`}
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-x-0 -top-2 flex justify-around"
                            >
                              <span
                                style={{ ['--spark-dx' as string]: '-10px' }}
                                className="cozy-sparkle-particle h-2 w-2 rounded-[1px] bg-[#F6C85F]"
                              />
                              <span
                                style={{ ['--spark-dx' as string]: '4px' }}
                                className="cozy-sparkle-particle h-1.5 w-1.5 rounded-[1px] bg-[#8FC79A]"
                              />
                              <span
                                style={{ ['--spark-dx' as string]: '14px' }}
                                className="cozy-sparkle-particle h-2 w-2 rounded-[1px] bg-[#FBE08C]"
                              />
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={handleOpenFastCheck}
                            className="pixel-btn-cream !border-[#355A2B] !bg-[#DCEBD8] px-2.5 py-2 text-[11.5px] font-bold !text-[#1F3A18] whitespace-nowrap sm:px-3.5 sm:text-xs"
                          >
                            <CheckCheck className="h-3.5 w-3.5 shrink-0 text-[#3B7352]" />
                            <span>Đã biết từ này</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* 0-Hint Fast-Check Modal/Panel */}
                {fastCheckOpen && (
                  <div className="pixel-subcard animate-glass-enter relative z-[2] mt-4 !bg-[#EFE3CB] p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="flex items-center gap-1.5 text-xs font-bold text-[#2E4B35]">
                          <ShieldCheck className="h-4 w-4" />
                          <span>Kiểm tra nhanh 0 gợi ý (Fast-Track)</span>
                        </p>
                        <p className="mt-1 text-xs text-[#5C412B]">
                          Gõ lại chính xác cụm từ tiếng Anh ứng với nghĩa{' '}
                          <strong className="text-[#2C1A0E]">
                            “{currentExposeItem.meaning_vi_core}”
                          </strong>
                          . Đúng sẽ chuyển thẳng sang REVIEW (S = 14, D = 3, +14 ngày, mở F1).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setFastCheckOpen(false);
                          setFastCheckFeedback(null);
                        }}
                        className="text-xs font-semibold text-[#6E5038] hover:text-[#2C1A0E]"
                      >
                        Đóng
                      </button>
                    </div>

                    <form
                      onSubmit={handleSubmitFastCheck}
                      className="mt-3 flex flex-col gap-2 sm:flex-row"
                    >
                      <input
                        ref={fastInputRef}
                        type="text"
                        value={fastCheckInput}
                        onChange={(e) => setFastCheckInput(e.target.value)}
                        placeholder="Gõ chính xác cụm từ tiếng Anh..."
                        autoComplete="off"
                        spellCheck={false}
                        className="pixel-control flex-1 px-3.5 py-2 font-mono text-sm font-semibold text-[#2C1A0E] placeholder:text-[#8E6F50]"
                      />
                      <button
                        type="submit"
                        disabled={!fastCheckInput.trim()}
                        className="pixel-btn-gold px-4 py-2 text-xs font-bold whitespace-nowrap disabled:opacity-50"
                      >
                        Xác nhận đã biết
                      </button>
                    </form>

                    {fastCheckFeedback && (
                      <p
                        className={`mt-2.5 text-xs font-semibold ${
                          fastCheckFeedback.kind === 'ok'
                            ? 'text-[#355A3E]'
                            : 'text-[#A63322]'
                        }`}
                      >
                        {fastCheckFeedback.text}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </article>

            {/* Exiting ghost card flying smoothly left on Next / Known */}
            {cardTransition.kind === 'next' && (
              <div
                aria-hidden="true"
                className="cozy-flashcard-main cozy-flashcard-overlay cozy-card-exit-left z-[8]"
              >
                <CozyCornerBracket position="tl" className="z-10" />
                <CozyCornerBracket position="tr" className="z-10" />
                <CozyCornerBracket position="bl" className="z-10" />
                <CozyCornerBracket position="br" className="z-10" />
                <div className="relative z-[2] h-full overflow-hidden rounded-[17px] px-4 pt-10 pb-5 sm:px-7 sm:pt-11 sm:pb-6">
                  <div className="flex flex-col gap-1.5 text-xs font-mono text-[#6E5038]">
                    <div className="flex items-center gap-2 pr-14">
                      <span className="pixel-badge shrink-0">
                        {cardTransition.exitingItem.cefr}
                      </span>
                      <span className="font-semibold text-[#5C412B]">
                        {cardTransition.exitingItem.pos} ·{' '}
                        {GROUP_LABELS[cardTransition.exitingItem.group]}
                      </span>
                    </div>
                    <p className="truncate text-[11.5px] text-[#7A573B]">
                      {cardTransition.exitingItem.cd} ·{' '}
                      {cardTransition.exitingItem.topic}
                    </p>
                  </div>
                  <div className="pixel-subcard mt-4 !bg-[#F2E4C8] px-4 py-4">
                    <p className="font-vintage text-[29px] leading-tight font-bold text-[#2B1B12] sm:text-[36px]">
                      {cardTransition.exitingItem.term}
                    </p>
                    <CozyTermBrushUnderline className="mt-0.5" />
                  </div>
                  <div className="my-4">
                    <CozyOrnamentalDivider />
                  </div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7A573B]">
                    Nghĩa cốt lõi
                  </p>
                  <p className="mt-1 text-[21px] font-bold text-[#2B1B12]">
                    {cardTransition.exitingItem.meaning_vi_core}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Navigation Controls & Round 2 Picker on Dark Walnut Wood */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              disabled={exposeIndex === 0}
              onClick={() => goToExposeIndex(exposeIndex - 1)}
              className="pixel-btn-wood px-4 py-2.5 text-sm font-semibold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Từ trước</span>
            </button>

            <div className="flex flex-wrap items-center justify-end gap-3">
              {exposeIndex === batchItems.length - 1 ? (
                <>
                  <div className="pixel-segmented flex-wrap text-xs">
                    <button
                      type="button"
                      onClick={() => setRound2Choice('G3')}
                      disabled={batchItems.length < 2}
                      className={`px-2.5 py-1 font-bold whitespace-nowrap ${
                        round2Choice === 'G3'
                          ? 'pixel-btn-gold'
                          : 'pixel-segmented-item'
                      }`}
                    >
                      Vòng 2: G3 Ghép cụm
                    </button>
                    <button
                      type="button"
                      onClick={() => setRound2Choice('G2')}
                      className={`px-2.5 py-1 font-bold whitespace-nowrap ${
                        round2Choice === 'G2'
                          ? 'pixel-btn-gold'
                          : 'pixel-segmented-item'
                      }`}
                    >
                      Vòng 2: G2 Âm thanh
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={beginRound1}
                    className="pixel-btn-gold px-5 py-2.5 text-sm whitespace-nowrap"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>Bắt đầu 2 vòng gợi nhớ sơ cấp</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => goToExposeIndex(exposeIndex + 1)}
                  className="pixel-btn-gold px-5 py-2.5 text-sm whitespace-nowrap"
                >
                  <span>Từ tiếp theo</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= STAGE 2A: ROUND 1 (G1 REFLEX) ================= */}
      {phase === 'round1_g1' && activeRoundCard && activeRoundState && (
        <div className="space-y-4">
          <div className="pixel-subcard flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
            <span className="font-semibold text-[#2B1B12]">
              Vòng 1/2 · G1 Phản xạ Chữ–Nghĩa · Câu {roundCursor + 1}/{roundCards.length}
              {activeRoundCard.isRetry && (
                <span className="ml-2 font-mono font-bold text-[#B86B2B]">
                  (Luyện lại · +3 XP Kiên trì)
                </span>
              )}
            </span>
            <span className="font-mono text-[#6B4E36]">
              Bước LEARNING [10p, 30p] · Không phạt độ khó D khi sai
            </span>
          </div>

          <div key={activeRoundCard.uid} className="animate-glass-enter">
            <Game1Reflex
              item={activeRoundCard.item}
              userState={activeRoundState}
              lexicon={activeRoundDistractorPool}
              tier={1}
              accent={settings.voice_accent}
              combo={combo}
              onComplete={(outcome) => void handleCardRoundComplete(outcome, 'G1')}
            />
          </div>
        </div>
      )}

      {/* ================= STAGE 2B: ROUND 2 (G3 CHUNK MATCH OR G2 AUDIO SPY) ================= */}
      {phase === 'round2' && round2Choice === 'G3' && (
        <div className="animate-glass-enter">
          <Game3ChunkMatch
            items={batchItems}
            accent={settings.voice_accent}
            onComplete={(results) => void handleRound2G3Complete(results)}
          />
        </div>
      )}

      {phase === 'round2' &&
        round2Choice === 'G2' &&
        activeRoundCard &&
        activeRoundState && (
          <div className="space-y-4">
            <div className="pixel-subcard flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
              <span className="font-semibold text-[#2B1B12]">
                Vòng 2/2 · G2 Điệp viên Âm thanh · Câu {roundCursor + 1}/{roundCards.length}
                {activeRoundCard.isRetry && (
                  <span className="ml-2 font-mono font-bold text-[#B86B2B]">
                    (Luyện lại · +3 XP Kiên trì)
                  </span>
                )}
              </span>
              <span className="font-mono text-[#6B4E36]">
                Bước LEARNING [10p, 30p] · Không phạt D
              </span>
            </div>

            <div key={activeRoundCard.uid} className="animate-glass-enter">
              <Game2AudioSpy
                item={activeRoundCard.item}
                userState={activeRoundState}
                lexicon={activeRoundDistractorPool}
                tier={1}
                accent={settings.voice_accent}
                combo={combo}
                onComplete={(outcome) => void handleCardRoundComplete(outcome, 'G2')}
              />
            </div>
          </div>
        )}

      {/* ================= COMPLETION SUMMARY ================= */}
      {phase === 'summary' && (
        <section className="vintage-parchment-card animate-glass-enter p-6 sm:p-8">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-[3px] border-2 border-[#355A2B] bg-[#DCEBD8] text-[#1F3A18]">
              <Award className="h-7 w-7" />
            </div>
            <h2 className="font-vintage mt-4 text-2xl font-bold tracking-tight text-[#2C1A0E]">
              Hoàn thành lô học mới!
            </h2>
            <p className="mt-1.5 max-w-lg text-sm text-[#5B402A]">
              Các từ vừa học đã được gom vào bể{' '}
              <span className="font-semibold text-[#2C1A0E]">
                Luyện Sâu Từ Mới
              </span>{' '}
              (trạng thái <span className="font-mono font-semibold text-[#2C1A0E]">LEARNING</span>) — vượt qua đủ 3/3 dạng game G1–G9 để chính thức tốt nghiệp sang Ôn Tập Hằng Ngày.
            </p>

            <div className="mt-6 grid w-full max-w-lg grid-cols-3 gap-3">
              <div className="pixel-subcard !bg-[#EFE3CB] p-4">
                <p className="text-xs text-[#6E5038]">XP phiên này</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-[#9E4F19] tabular-nums">
                  +{sessionXp}
                </p>
              </div>
              <div className="pixel-subcard !bg-[#EFE3CB] p-4">
                <p className="text-xs text-[#6E5038]">Chờ Luyện Sâu</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-[#2E5739] tabular-nums">
                  {dailyQueue.pendingNewDrillCount}
                </p>
              </div>
              <div className="pixel-subcard !bg-[#EFE3CB] p-4">
                <p className="text-xs text-[#6E5038]">Đã biết (+14d)</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-[#2C1A0E] tabular-nums">
                  {fastTrackedTerms.length}
                </p>
              </div>
            </div>

            <p className="mt-4 text-xs font-medium text-[#5B402A]">
              Đã nạp hôm nay:{' '}
              <strong className="font-mono text-[#2C1A0E] tabular-nums">
                {dailyQueue.introducedTodayCount} từ
              </strong>{' '}
              · Còn lại trong chủ đề:{' '}
              <strong className="font-mono text-[#2C1A0E] tabular-nums">
                {activeTopic?.remainingNewCount ?? 0} từ mới
              </strong>{' '}
              · Toàn chặng:{' '}
              <strong className="font-mono text-[#2C1A0E] tabular-nums">
                {roadmap.activeStageRemainingNew} từ
              </strong>
            </p>

            {retryXpCount > 0 && (
              <p className="mt-2 text-xs font-semibold text-[#2E5739]">
                Gồm {retryXpCount} lần vượt qua câu ôn lại (+{retryXpCount * 3} XP Kiên trì).
              </p>
            )}

            {/* Topic Completed Banner when active topic just hit 0 NEW words */}
            {activeTopic?.isCompleted && (
              <div className="pixel-subcard mt-5 w-full max-w-xl !border-[#355A2B] !bg-[#DCEBD8] p-4 text-center">
                <p className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#233E2A]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    Chúc mừng! Đã hoàn thành 100% chủ đề {activeTopic.cd}: {activeTopic.topic}!
                  </span>
                </p>
                {nextIncompleteTopic && (
                  <button
                    type="button"
                    onClick={() => handleSelectTopic(nextIncompleteTopic.key)}
                    className="pixel-btn-gold mt-3 px-5 py-2.5 text-xs sm:text-sm font-bold"
                  >
                    <ArrowRight className="h-4 w-4 shrink-0" />
                    <span>
                      Chuyển sang chủ đề tiếp theo: {nextIncompleteTopic.cd} ·{' '}
                      {nextIncompleteTopic.topic} ({nextIncompleteTopic.remainingNewCount} từ mới)
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* Prominent Batch Handoff Card when >= 5 words accumulated in New Drill Queue */}
            {dailyQueue.pendingNewDrillCount >= 5 && (
              <div className="pixel-subcard-active mt-6 w-full max-w-xl p-5 text-left">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <p className="font-mono text-xs font-bold text-[#9E4F19]">
                      Tầng 1 → Tầng 2 · Bể Luyện Sâu đã sẵn sàng
                    </p>
                    <p className="text-sm font-bold text-[#2C1A0E]">
                      Đã gom đủ {dailyQueue.pendingNewDrillCount} từ mới chờ củng cố sâu
                    </p>
                    <p className="text-xs leading-relaxed text-[#5B402A]">
                      Chơi trọn bộ G1–G9 và vượt qua 3/3 dạng game khác nhau cho mỗi từ để chốt vào lịch Ôn Tập Hằng Ngày.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenNewDrill}
                  className="pixel-btn-gold mt-4 flex w-full items-center justify-center gap-2 px-6 py-3.5 text-sm font-bold whitespace-nowrap sm:text-base"
                >
                  <Swords className="h-4 w-4 shrink-0" />
                  <span>
                    Đã gom đủ {dailyQueue.pendingNewDrillCount} từ mới → Chuyển sang Luyện Sâu (G1–G9)
                  </span>
                </button>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {nextBatchCount > 0 ? (
                <button
                  type="button"
                  onClick={startNextBatch}
                  className={
                    dailyQueue.pendingNewDrillCount >= 5
                      ? 'pixel-btn-cream px-5 py-3 text-sm font-semibold whitespace-nowrap'
                      : 'pixel-btn-gold px-6 py-3 text-base font-bold whitespace-nowrap'
                  }
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Học tiếp {nextBatchCount} từ chủ đề này →</span>
                </button>
              ) : activeTopic?.isCompleted && nextIncompleteTopic ? (
                <button
                  type="button"
                  onClick={() => handleSelectTopic(nextIncompleteTopic.key)}
                  className="pixel-btn-gold px-6 py-3 text-sm sm:text-base font-bold"
                >
                  <ArrowRight className="h-4 w-4 shrink-0" />
                  <span>
                    Sang chủ đề tiếp theo ({nextIncompleteTopic.remainingNewCount} từ mới) →
                  </span>
                </button>
              ) : roadmap.activeStageRemainingNew > 0 &&
                dailyQueue.effectiveNewLimit !== null ? (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateDailyNewLimit(null);
                    setBatchItems([]);
                    setPhase('expose');
                  }}
                  className="pixel-btn-gold px-6 py-3 text-base font-bold whitespace-nowrap"
                >
                  <InfinityIcon className="h-4 w-4" />
                  <span>Mở Không giới hạn &amp; học tiếp →</span>
                </button>
              ) : null}

              {dailyQueue.pendingNewDrillCount > 0 && dailyQueue.pendingNewDrillCount < 5 && (
                <button
                  type="button"
                  onClick={onOpenNewDrill}
                  className="pixel-btn-cream px-5 py-3 text-sm font-semibold whitespace-nowrap"
                >
                  <Swords className="h-4 w-4 text-[#9E4F19]" />
                  <span>Luyện Sâu ngay ({dailyQueue.pendingNewDrillCount}/5 từ)</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigate('arena')}
                className="pixel-btn-cream px-5 py-3 text-sm font-semibold whitespace-nowrap"
              >
                <Swords className="h-4 w-4" />
                <span>Sang Ôn Tập Hằng Ngày</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Full Lexicon Item Detail Modal (same popup as Kho từ) */}
      <ItemDetailModal
        item={activeDetailItem}
        state={
          activeDetailItem ? statesMap[activeDetailItem.item_id] : undefined
        }
        lexiconById={lexiconById}
        onClose={() => setDetailItemId(null)}
        onSelectPeer={(peerId) => setDetailItemId(peerId)}
        onSaveMeta={onSaveItemMeta ?? (async () => {})}
      />
    </div>
  );
}
