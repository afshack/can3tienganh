import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Flame,
  HelpCircle,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  Save,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { dispatchAiLookup } from '../engine/aiTutor';
import { isPhraseOrIdiom, normalizeCefrLevel } from '../engine/queue';
import {
  getActiveComboTierName,
  getTriggeredComboSkill,
  getXianxiaBossById,
  loadBossRecords,
  saveBossMatchResult,
  XIANXIA_BOSSES,
  type XianxiaBossCategory,
  type XianxiaBossConfig,
  type XianxiaBossId,
  type XianxiaBossRecordsMap,
} from '../engine/xianxiaBosses';
import type {
  AppSettings,
  CefrLevel,
  LexicalItem,
  TabId,
  UserItemState,
} from '../types';
import {
  getDuelAudioDiagnostics,
  playAudioSelfTest,
  playBossAttack,
  playComboSkill,
  playDefeat,
  playFastKill,
  playGokuSkill,
  playGokuTransform,
  playShieldBreak,
  playSwordSlash,
  playUiClick,
  playVictory,
  unlockDuelAudio,
} from '../engine/duelAudio';
import { DuelCanvas2D, type DuelCanvasProps } from './DuelCanvas2D';
import {
  getGokuForm,
  getGokuFormRank,
  GOKU_FORM_META,
  resolveGokuSkill,
  type DuelHeroId,
} from './gokuCanvasRenderer';
import { ArchivalCornerFlourish } from './CozyIllustrations';
import { BossWheelModal } from './BossWheelModal';
import { PixelCatMascot } from './PixelStudyArt';
import {
  BOSS_INK_PALETTE,
  BossInkEmblem,
  HeroPortraitInk,
  XianxiaCrossedSwordsIcon,
  XianxiaInfinityIcon,
  XianxiaRectStamp,
} from './XianxiaVintageArt';

function ScrollCornerFlourishes({
  colorClass = 'h-3 w-3 text-[#8B6B4A]/45',
}: {
  colorClass?: string;
}) {
  return (
    <>
      <ArchivalCornerFlourish
        className={`pointer-events-none absolute top-[5px] left-[5px] z-[1] ${colorClass}`}
      />
      <ArchivalCornerFlourish
        className={`pointer-events-none absolute top-[5px] right-[5px] z-[1] -scale-x-100 ${colorClass}`}
      />
      <ArchivalCornerFlourish
        className={`pointer-events-none absolute bottom-[5px] left-[5px] z-[1] -scale-y-100 ${colorClass}`}
      />
      <ArchivalCornerFlourish
        className={`pointer-events-none absolute right-[5px] bottom-[5px] z-[1] -scale-x-100 -scale-y-100 ${colorClass}`}
      />
    </>
  );
}

const HERO_STORAGE_KEY = 'can3_duel_hero';

function loadSavedDuelHero(): DuelHeroId {
  try {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(HERO_STORAGE_KEY);
      if (saved === 'goku' || saved === 'sword_cultivator') {
        return saved;
      }
    }
  } catch {
    // ignore storage read error
  }
  return 'sword_cultivator';
}

export type DuelDirectionMode = 'mixed' | 'en_to_vi' | 'vi_to_en';
export type DuelFormatMode = 'standard' | 'endless';
export type WordSourceMode = 'learned_sequential' | 'direct_challenge';
export type LearnedWordScope = 'b2_plus' | 'all';
export type DirectChallengePack = 'c2' | 'c1_c2' | 'idiom_phrase_b2plus';
export type EndlessPoolType =
  | 'learned_full'
  | 'c1_plus'
  | 'c2_pure'
  | 'idiom_phrase_b2plus';

type QuestionDirection = 'en_to_vi' | 'vi_to_en';
type DuelPhase = 'setup' | 'playing' | 'summary';

interface EndlessDuelSaveData {
  heroId: DuelHeroId;
  bossId: XianxiaBossId;
  poolType: EndlessPoolType;
  learnedScope: LearnedWordScope;
  direction: DuelDirectionMode;
  remainingWordIds: string[];
  totalPoolCount: number;
  playerHp: number;
  combo: number;
  maxCombo: number;
  totalAnswered: number;
  totalCorrect: number;
  totalTimeMs: number;
  wrongWordIds: Record<string, number>;
  savedAt: number;
}

const ENDLESS_SAVE_KEY = 'can3_endless_duel_save';

const ENDLESS_POOL_OPTIONS: ReadonlyArray<{
  id: EndlessPoolType;
  label: string;
  shortDesc: string;
}> = [
  {
    id: 'learned_full',
    label: 'Full Từ Đã Học (Chưa biết)',
    shortDesc: 'Toàn bộ từ LEARNING / REVIEW / RELEARNING',
  },
  {
    id: 'c1_plus',
    label: 'Full Kho C1+ (C1 & C2)',
    shortDesc: 'Toàn bộ C1, C1+, C1–C2, C2 & C2+',
  },
  {
    id: 'c2_pure',
    label: 'Full Kho C2 Thuần',
    shortDesc: 'Toàn bộ từ vựng & cụm mức C2, C2+',
  },
  {
    id: 'idiom_phrase_b2plus',
    label: 'Full Idiom · Cụm · Phrasal Verb (B2+)',
    shortDesc: 'Thành ngữ, Collocation, Phrasal Verb từ B2+',
  },
];

function loadEndlessSave(): EndlessDuelSaveData | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(ENDLESS_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<EndlessDuelSaveData>;
    if (
      !parsed ||
      !Array.isArray(parsed.remainingWordIds) ||
      parsed.remainingWordIds.length === 0 ||
      typeof parsed.totalPoolCount !== 'number' ||
      parsed.totalPoolCount <= 0 ||
      typeof parsed.bossId !== 'string'
    ) {
      return null;
    }
    const validPoolTypes: EndlessPoolType[] = [
      'learned_full',
      'c1_plus',
      'c2_pure',
      'idiom_phrase_b2plus',
    ];
    const poolType: EndlessPoolType = validPoolTypes.includes(
      parsed.poolType as EndlessPoolType,
    )
      ? (parsed.poolType as EndlessPoolType)
      : 'c1_plus';
    const heroId: DuelHeroId =
      parsed.heroId === 'goku' ? 'goku' : 'sword_cultivator';
    const learnedScope: LearnedWordScope =
      parsed.learnedScope === 'all' ? 'all' : 'b2_plus';
    const direction: DuelDirectionMode =
      parsed.direction === 'en_to_vi' || parsed.direction === 'vi_to_en'
        ? parsed.direction
        : 'mixed';

    return {
      heroId,
      bossId: parsed.bossId as XianxiaBossId,
      poolType,
      learnedScope,
      direction,
      remainingWordIds: parsed.remainingWordIds.filter(
        (id): id is string => typeof id === 'string' && id.length > 0,
      ),
      totalPoolCount: parsed.totalPoolCount,
      playerHp: Math.max(1, Math.min(100, Number(parsed.playerHp) || 100)),
      combo: Math.max(0, Number(parsed.combo) || 0),
      maxCombo: Math.max(0, Number(parsed.maxCombo) || 0),
      totalAnswered: Math.max(0, Number(parsed.totalAnswered) || 0),
      totalCorrect: Math.max(0, Number(parsed.totalCorrect) || 0),
      totalTimeMs: Math.max(0, Number(parsed.totalTimeMs) || 0),
      wrongWordIds:
        parsed.wrongWordIds && typeof parsed.wrongWordIds === 'object'
          ? parsed.wrongWordIds
          : {},
      savedAt: Number(parsed.savedAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

function saveEndlessProgress(data: EndlessDuelSaveData): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ENDLESS_SAVE_KEY, JSON.stringify(data));
    }
  } catch {
    // ignore storage quota errors
  }
}

function clearEndlessSave(): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(ENDLESS_SAVE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function isEndlessPhraseOrIdiom(item: LexicalItem): boolean {
  if (isPhraseOrIdiom(item)) return true;
  const posLower = String(item.pos ?? '').trim().toLowerCase();
  const termTrim = String(item.term ?? '').trim();
  if (termTrim.includes(' ')) return true;
  return (
    posLower.includes('idiom') ||
    posLower.includes('phrasal') ||
    posLower.includes('collocation') ||
    posLower.includes('phrase') ||
    posLower.includes('expr') ||
    posLower.includes('pv') ||
    posLower.includes('idm') ||
    posLower.includes('cụm') ||
    posLower.includes('thành ngữ')
  );
}

interface DuelQuestion {
  uid: string;
  item: LexicalItem;
  direction: QuestionDirection;
  cefrTier: CefrLevel;
}

interface DuelOption {
  id: string;
  label: string;
  isCorrect: boolean;
}

interface DuelAnswerRecord {
  item: LexicalItem;
  cefrTier: CefrLevel;
  direction: QuestionDirection;
  isCorrect: boolean;
  latencyMs: number;
  wasFastKill: boolean;
}

interface SpeedDuelArenaProps {
  lexicon: readonly LexicalItem[];
  allLexicon?: readonly LexicalItem[];
  statesMap: Readonly<Record<string, UserItemState>>;
  settings: AppSettings;
  soundEnabled?: boolean;
  onAwardBonusXp: (xpDelta: number) => void;
  onEnrollWordToFsrs?: (item: LexicalItem) => Promise<void>;
  onNavigate: (tab: TabId) => void;
  onBack?: () => void;
}

const MAX_PLAYER_HP = 100;
const MIN_ELIGIBLE_WORDS = 4;
const FAST_KILL_MS = 1800;
const BASE_PLAYER_DAMAGE = 10;
const FAST_KILL_DAMAGE = 15; // 150% armor-piercing damage

const DIRECTION_OPTIONS: ReadonlyArray<{
  id: DuelDirectionMode;
  label: string;
}> = [
  { id: 'mixed', label: 'Hỗn hợp' },
  { id: 'en_to_vi', label: 'Anh → Việt' },
  { id: 'vi_to_en', label: 'Việt → Anh' },
];

const DIRECT_PACK_OPTIONS: ReadonlyArray<{
  id: DirectChallengePack;
  label: string;
  shortDesc: string;
}> = [
  {
    id: 'c2',
    label: 'Nhảy thẳng C2',
    shortDesc: 'Thuần từ vựng & cụm C2/C2+',
  },
  {
    id: 'c1_c2',
    label: 'Học thuật C1 – C2',
    shortDesc: 'Toàn bộ C1, C1+, C1–C2 & C2',
  },
  {
    id: 'idiom_phrase_b2plus',
    label: 'Idiom · Cụm từ · PV (B2+)',
    shortDesc: 'Thành ngữ, Collocation & Phrasal Verb từ B2+',
  },
];

const OPTION_KEYS = ['A', 'B', 'C', 'D'] as const;

function isB2PlusCefr(raw?: string | null): boolean {
  const tier = normalizeCefrLevel(raw);
  return tier === 'B2' || tier === 'C1' || tier === 'C2';
}

/**
 * Strictly filters words that the user actively studied via "Chưa biết"
 * (LEARNING / REVIEW / RELEARNING — excluding NEW, suspended/skipped, and
 * untouched Fast-Track "Đã biết từ này" cards).
 */
export function getEligibleSpeedDuelWords(
  lexicon: readonly LexicalItem[],
  statesMap: Readonly<Record<string, UserItemState>>,
  onlyB2Plus: boolean = true,
): LexicalItem[] {
  const result: LexicalItem[] = [];

  for (const item of lexicon) {
    if (onlyB2Plus && !isB2PlusCefr(item.cefr)) continue;

    const st = statesMap[item.item_id];
    if (!st || st.suspended) continue;

    const isActiveLearningFlow =
      st.state === 'LEARNING' ||
      st.state === 'REVIEW' ||
      st.state === 'RELEARNING';
    if (!isActiveLearningFlow) continue;

    // Exclude untouched "Đã biết từ này" Fast-Track cards (S=14, D=3, +14d, never drilled/played)
    const isUntouchedFastTrack =
      st.state === 'REVIEW' &&
      st.last_game_mode === null &&
      st.lapses === 0 &&
      !st.inNewDrillQueue &&
      (st.drillModesCompleted?.length ?? 0) === 0 &&
      Math.abs(st.stability - 14) < 0.05 &&
      Math.abs(st.difficulty - 3) < 0.05 &&
      Math.abs(st.scheduled_days - 14) < 0.05 &&
      !st.gates.F2.passed &&
      !st.gates.F3.passed &&
      !st.gates.F4.passed;

    if (isUntouchedFastTrack) continue;

    result.push(item);
  }

  return result;
}

/**
 * Deterministic smart sequential ordering for Mode A (Ôn Tuần Tự Từ Đã Học):
 * 1. Weak words first (lapses > 0, highest lapses first)
 * 2. Followed by remaining learned words in review progression order (earliest due / lowest reps -> stt)
 */
function sortLearnedWordsSequentially(
  words: readonly LexicalItem[],
  statesMap: Readonly<Record<string, UserItemState>>,
): LexicalItem[] {
  return [...words].sort((a, b) => {
    const sa = statesMap[a.item_id];
    const sb = statesMap[b.item_id];
    const lapsesA = sa?.lapses ?? 0;
    const lapsesB = sb?.lapses ?? 0;
    const weakA = lapsesA > 0 ? 1 : 0;
    const weakB = lapsesB > 0 ? 1 : 0;
    if (weakA !== weakB) return weakB - weakA;
    if (lapsesA !== lapsesB) return lapsesB - lapsesA;

    const repsA = sa?.reps ?? 0;
    const repsB = sb?.reps ?? 0;
    if (repsA !== repsB) return repsA - repsB;

    const dueA = sa?.due ?? 0;
    const dueB = sb?.due ?? 0;
    if (dueA !== dueB) return dueA - dueB;

    return a.stt - b.stt;
  });
}

function getDirectChallengePool(
  fullPool: readonly LexicalItem[],
  pack: DirectChallengePack,
): LexicalItem[] {
  const result: LexicalItem[] = [];
  for (const item of fullPool) {
    const tier = normalizeCefrLevel(item.cefr);
    if (pack === 'c2') {
      if (tier === 'C2') result.push(item);
    } else if (pack === 'c1_c2') {
      if (tier === 'C1' || tier === 'C2') result.push(item);
    } else {
      if (
        (tier === 'B2' || tier === 'C1' || tier === 'C2') &&
        isPhraseOrIdiom(item)
      ) {
        result.push(item);
      }
    }
  }
  return result;
}

function shuffleArray<T>(input: readonly T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildSequentialLearnedQuestions(params: {
  orderedWords: readonly LexicalItem[];
  questionCount: number;
  directionMode: DuelDirectionMode;
  startOffset: number;
  matchSeed: number;
}): { questions: DuelQuestion[]; nextOffset: number } {
  const {
    orderedWords,
    questionCount,
    directionMode,
    startOffset,
    matchSeed,
  } = params;
  const n = orderedWords.length;
  if (n < MIN_ELIGIBLE_WORDS) {
    return { questions: [], nextOffset: 0 };
  }

  const pickDir = (
    slotIdx: number,
    prevDir?: QuestionDirection,
  ): QuestionDirection => {
    if (directionMode === 'en_to_vi') return 'en_to_vi';
    if (directionMode === 'vi_to_en') return 'vi_to_en';
    if (prevDir) return prevDir === 'en_to_vi' ? 'vi_to_en' : 'en_to_vi';
    return (slotIdx + matchSeed) % 2 === 0 ? 'en_to_vi' : 'vi_to_en';
  };

  const selected: DuelQuestion[] = [];
  const lastDirById = new Map<string, QuestionDirection>();
  const safeOffset = ((startOffset % n) + n) % n;

  for (let i = 0; i < questionCount; i++) {
    const item = orderedWords[(safeOffset + i) % n];
    const prevDir = lastDirById.get(item.item_id);
    const direction = pickDir(i, prevDir);
    lastDirById.set(item.item_id, direction);
    selected.push({
      uid: `duel-seq-${matchSeed}-${i}-${item.item_id}-${direction}`,
      item,
      direction,
      cefrTier: normalizeCefrLevel(item.cefr),
    });
  }

  return {
    questions: selected,
    nextOffset: (safeOffset + questionCount) % n,
  };
}

function buildDirectChallengeQuestions(params: {
  packWords: readonly LexicalItem[];
  questionCount: number;
  directionMode: DuelDirectionMode;
  matchSeed: number;
}): DuelQuestion[] {
  const { packWords, questionCount, directionMode, matchSeed } = params;
  if (packWords.length < MIN_ELIGIBLE_WORDS) return [];

  const pickDir = (
    slotIdx: number,
    prevDir?: QuestionDirection,
  ): QuestionDirection => {
    if (directionMode === 'en_to_vi') return 'en_to_vi';
    if (directionMode === 'vi_to_en') return 'vi_to_en';
    if (prevDir) return prevDir === 'en_to_vi' ? 'vi_to_en' : 'en_to_vi';
    return (slotIdx + matchSeed) % 2 === 0 ? 'en_to_vi' : 'vi_to_en';
  };

  const selected: DuelQuestion[] = [];
  const lastDirById = new Map<string, QuestionDirection>();

  while (selected.length < questionCount) {
    const batch = shuffleArray(packWords);
    if (
      selected.length > 0 &&
      batch.length > 1 &&
      batch[0].item_id === selected[selected.length - 1].item.item_id
    ) {
      const first = batch.shift()!;
      batch.push(first);
    }
    for (const item of batch) {
      if (selected.length >= questionCount) break;
      const prevDir = lastDirById.get(item.item_id);
      const direction = pickDir(selected.length, prevDir);
      lastDirById.set(item.item_id, direction);
      selected.push({
        uid: `duel-dir-${matchSeed}-${selected.length}-${item.item_id}-${direction}`,
        item,
        direction,
        cefrTier: normalizeCefrLevel(item.cefr),
      });
    }
  }

  return selected;
}

function speakEnglishTerm(text: string, accent: 'en-GB' | 'en-US') {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = accent;
    utter.rate = 0.96;
    const voices = window.speechSynthesis.getVoices();
    const match =
      voices.find((v) => v.lang.toLowerCase() === accent.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    if (match) {
      utter.voice = match;
    }
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors on unsupported devices
  }
}

export function SpeedDuelArena({
  lexicon,
  allLexicon,
  statesMap,
  settings,
  soundEnabled,
  onAwardBonusXp,
  onEnrollWordToFsrs,
  onNavigate,
  onBack,
}: SpeedDuelArenaProps) {
  const fullPool = useMemo(
    () => (allLexicon && allLexicon.length > 0 ? allLexicon : lexicon),
    [allLexicon, lexicon],
  );

  // Honor-only Boss records from localStorage (no grinding/currency)
  const [bossRecords, setBossRecords] = useState<XianxiaBossRecordsMap>(() =>
    loadBossRecords(),
  );

  // Lobby Configuration
  const [phase, setPhase] = useState<DuelPhase>('setup');
  const [duelFormat, setDuelFormat] = useState<DuelFormatMode>('standard');
  const [heroId, setHeroId] = useState<DuelHeroId>(() => loadSavedDuelHero());
  const [bossCategory, setBossCategory] =
    useState<XianxiaBossCategory>('cultivator');
  const [selectedBossId, setSelectedBossId] =
    useState<XianxiaBossId>('outer_disciple');
  const [sourceMode, setSourceMode] =
    useState<WordSourceMode>('learned_sequential');
  const [endlessPoolType, setEndlessPoolType] =
    useState<EndlessPoolType>('c1_plus');
  const [learnedScope, setLearnedScope] = useState<LearnedWordScope>('b2_plus');
  const [directPack, setDirectPack] = useState<DirectChallengePack>('c1_c2');
  const [directionMode, setDirectionMode] =
    useState<DuelDirectionMode>('mixed');
  const [showRules, setShowRules] = useState(false);
  const [bossWheelOpen, setBossWheelOpen] = useState(false);
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [savedEndless, setSavedEndless] = useState<EndlessDuelSaveData | null>(
    () => loadEndlessSave(),
  );

  const handleSelectHero = useCallback((nextHero: DuelHeroId) => {
    unlockDuelAudio();
    if (arenaSoundEnabledRef.current) {
      playUiClick();
    }
    setHeroId(nextHero);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(HERO_STORAGE_KEY, nextHero);
      }
    } catch {
      // ignore storage write error
    }
  }, []);

  // Session-persisted cyclic sequential offsets per learned scope so consecutive matches cover all learned words
  const [sequentialOffsets, setSequentialOffsets] = useState<
    Record<LearnedWordScope, number>
  >({
    b2_plus: 0,
    all: 0,
  });

  // Fast O(1) lexicon map for Endless remainingWordIds & wrongWordsStats lookup
  const lexiconById = useMemo(() => {
    const map = new Map<string, LexicalItem>();
    for (const item of fullPool) {
      map.set(item.item_id, item);
    }
    return map;
  }, [fullPool]);

  // Compute learned pools (Mode A & Endless Pool 1)
  const learnedB2PlusOrdered = useMemo(() => {
    const raw = getEligibleSpeedDuelWords(fullPool, statesMap, true);
    return sortLearnedWordsSequentially(raw, statesMap);
  }, [fullPool, statesMap]);

  const learnedAllOrdered = useMemo(() => {
    const raw = getEligibleSpeedDuelWords(fullPool, statesMap, false);
    return sortLearnedWordsSequentially(raw, statesMap);
  }, [fullPool, statesMap]);

  const activeLearnedOrdered =
    learnedScope === 'b2_plus' ? learnedB2PlusOrdered : learnedAllOrdered;

  // Compute Direct Challenge packs (Mode B) — zero Tab 2 prerequisite
  const directPackPools = useMemo(() => {
    return {
      c2: getDirectChallengePool(fullPool, 'c2'),
      c1_c2: getDirectChallengePool(fullPool, 'c1_c2'),
      idiom_phrase_b2plus: getDirectChallengePool(
        fullPool,
        'idiom_phrase_b2plus',
      ),
    };
  }, [fullPool]);

  // Compute 4 Endless Marathon pools (strictly unique item_ids)
  const endlessPools = useMemo(() => {
    const c1Plus: LexicalItem[] = [];
    const c2Pure: LexicalItem[] = [];
    const idiomB2Plus: LexicalItem[] = [];
    const seenC1 = new Set<string>();
    const seenC2 = new Set<string>();
    const seenIdiom = new Set<string>();

    for (const item of fullPool) {
      const tier = normalizeCefrLevel(item.cefr);
      if ((tier === 'C1' || tier === 'C2') && !seenC1.has(item.item_id)) {
        seenC1.add(item.item_id);
        c1Plus.push(item);
      }
      if (tier === 'C2' && !seenC2.has(item.item_id)) {
        seenC2.add(item.item_id);
        c2Pure.push(item);
      }
      if (
        isB2PlusCefr(item.cefr) &&
        isEndlessPhraseOrIdiom(item) &&
        !seenIdiom.has(item.item_id)
      ) {
        seenIdiom.add(item.item_id);
        idiomB2Plus.push(item);
      }
    }

    return {
      learned_full: activeLearnedOrdered,
      c1_plus: c1Plus,
      c2_pure: c2Pure,
      idiom_phrase_b2plus: idiomB2Plus,
    };
  }, [fullPool, activeLearnedOrdered]);

  const activeDirectPool = directPackPools[directPack];
  const activeEndlessPool = endlessPools[endlessPoolType];
  const activePoolCount =
    duelFormat === 'endless'
      ? activeEndlessPool.length
      : sourceMode === 'learned_sequential'
        ? activeLearnedOrdered.length
        : activeDirectPool.length;

  const activeBoss: XianxiaBossConfig = useMemo(
    () => getXianxiaBossById(selectedBossId),
    [selectedBossId],
  );

  // Pre-index full lexicon ONCE by (cefrTier + pos), (pos), (phrase + pos), (cefrTier) for instant zero-lag distractors
  const distractorIndex = useMemo(() => {
    const byCefrPos = new Map<string, LexicalItem[]>();
    const byCefr = new Map<CefrLevel, LexicalItem[]>();
    const byPos = new Map<string, LexicalItem[]>();
    const phrasesB2Plus: LexicalItem[] = [];
    const b2PlusAll: LexicalItem[] = [];

    const pushToMap = <K,>(map: Map<K, LexicalItem[]>, key: K, item: LexicalItem) => {
      const bucket = map.get(key);
      if (bucket) bucket.push(item);
      else map.set(key, [item]);
    };

    for (const item of fullPool) {
      const tier = normalizeCefrLevel(item.cefr);
      const posKey = String(item.pos ?? '')
        .trim()
        .toLowerCase();
      pushToMap(byCefr, tier, item);
      if (posKey) {
        pushToMap(byPos, posKey, item);
        pushToMap(byCefrPos, `${tier}|${posKey}`, item);
      }
      if (tier !== 'B1') {
        b2PlusAll.push(item);
        if (isPhraseOrIdiom(item)) {
          phrasesB2Plus.push(item);
        }
      }
    }

    return {
      all: fullPool,
      b2PlusAll,
      phrasesB2Plus,
      byCefr,
      byPos,
      byCefrPos,
    };
  }, [fullPool]);

  // Active Match State
  const [matchSeed, setMatchSeed] = useState<number>(1);
  const [activeMatchFormat, setActiveMatchFormat] =
    useState<DuelFormatMode>('standard');
  const [activeMatchSourceMode, setActiveMatchSourceMode] =
    useState<WordSourceMode>('learned_sequential');
  const [activeEndlessPoolType, setActiveEndlessPoolType] =
    useState<EndlessPoolType>('c1_plus');
  const [questions, setQuestions] = useState<DuelQuestion[]>([]);
  const [questionIndex, setQuestionIndex] = useState<number>(0);
  const [remainingWordIds, setRemainingWordIds] = useState<string[]>([]);
  const [totalPoolCount, setTotalPoolCount] = useState<number>(0);
  const [endlessTurnCounter, setEndlessTurnCounter] = useState<number>(0);
  const [wrongWordsStats, setWrongWordsStats] = useState<Record<string, number>>(
    {},
  );
  const [endlessTotals, setEndlessTotals] = useState<{
    totalAnswered: number;
    totalCorrect: number;
    totalTimeMs: number;
  }>({ totalAnswered: 0, totalCorrect: 0, totalTimeMs: 0 });
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [playerHp, setPlayerHp] = useState<number>(MAX_PLAYER_HP);
  const [botHp, setBotHp] = useState<number>(activeBoss.maxBotHp);
  const [combo, setCombo] = useState<number>(0);
  const [maxCombo, setMaxCombo] = useState<number>(0);
  const [battleStatus, setBattleStatus] = useState<
    'playing' | 'victory' | 'defeat'
  >('playing');
  const [lastAction, setLastAction] =
    useState<DuelCanvasProps['lastAction']>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [answerRecords, setAnswerRecords] = useState<DuelAnswerRecord[]>([]);
  const [earnedXp, setEarnedXp] = useState<number>(0);
  const [bossAttackProgress, setBossAttackProgress] = useState<number>(0);
  const [bossGlanceNotice, setBossGlanceNotice] = useState<boolean>(false);
  const [skillBannerText, setSkillBannerText] = useState<string | null>(null);

  // Opt-in "+ Đưa vào FSRS" tracking for Mode B Summary
  const [enrolledIds, setEnrolledIds] = useState<Record<string, boolean>>({});
  const [enrollingId, setEnrollingId] = useState<string | null>(null);

  // Arena quick audio toggle (defaults ON if prop/setting is undefined, independently toggleable)
  const resolvedIncomingSound =
    soundEnabled !== undefined
      ? soundEnabled
      : settings?.sound_enabled !== undefined
        ? settings.sound_enabled
        : true;
  const [arenaSoundEnabled, setArenaSoundEnabled] = useState<boolean>(
    () => resolvedIncomingSound,
  );
  const arenaSoundEnabledRef = useRef<boolean>(resolvedIncomingSound);
  const prevIncomingSoundRef = useRef<boolean>(resolvedIncomingSound);

  const [audioDiagBanner, setAudioDiagBanner] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);
  const audioDiagTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (prevIncomingSoundRef.current !== resolvedIncomingSound) {
      prevIncomingSoundRef.current = resolvedIncomingSound;
      setArenaSoundEnabled(resolvedIncomingSound);
      arenaSoundEnabledRef.current = resolvedIncomingSound;
    }
  }, [resolvedIncomingSound]);

  const showAudioDiagMessage = useCallback((text: string, isError: boolean) => {
    setAudioDiagBanner({ text, isError });
    if (audioDiagTimeoutRef.current !== null) {
      window.clearTimeout(audioDiagTimeoutRef.current);
    }
    audioDiagTimeoutRef.current = window.setTimeout(() => {
      setAudioDiagBanner(null);
      audioDiagTimeoutRef.current = null;
    }, 4000);
  }, []);

  const handleToggleArenaSound = useCallback(() => {
    const nextEnabled = !arenaSoundEnabledRef.current;
    arenaSoundEnabledRef.current = nextEnabled;
    setArenaSoundEnabled(nextEnabled);
    if (nextEnabled) {
      unlockDuelAudio();
      playUiClick();
    }
  }, []);

  const handleTestAudio = useCallback(() => {
    unlockDuelAudio();
    if (!arenaSoundEnabledRef.current) {
      arenaSoundEnabledRef.current = true;
      setArenaSoundEnabled(true);
    }

    const immediate = getDuelAudioDiagnostics();
    showAudioDiagMessage(
      `Trạng thái loa: ${immediate.state} · Đang phát tiếng thử...`,
      false,
    );

    void playAudioSelfTest().then((diag) => {
      if (diag.lastError) {
        showAudioDiagMessage(
          `Trạng thái loa: ${diag.state} · Lỗi: ${diag.lastError}`,
          true,
        );
      } else if (diag.playbackMode === 'html_audio_fallback') {
        showAudioDiagMessage(
          `Trạng thái loa: ${diag.state} (dự phòng WAV) · Đã phát tiếng thử`,
          false,
        );
      } else {
        showAudioDiagMessage(
          `Trạng thái loa: ${diag.state} · Đã phát tiếng thử`,
          diag.state !== 'running',
        );
      }
    });
  }, [showAudioDiagMessage]);

  // Refs for race-free timers & fresh metrics inside finishMatch
  const isAnsweringRef = useRef<boolean>(false);
  const matchFinishedRef = useRef<boolean>(false);
  const isPausedRef = useRef<boolean>(false);
  const activeMatchFormatRef = useRef<DuelFormatMode>('standard');
  const remainingWordIdsRef = useRef<string[]>([]);
  const totalPoolCountRef = useRef<number>(0);
  const wrongWordsStatsRef = useRef<Record<string, number>>({});
  const endlessTotalsRef = useRef<{
    totalAnswered: number;
    totalCorrect: number;
    totalTimeMs: number;
  }>({ totalAnswered: 0, totalCorrect: 0, totalTimeMs: 0 });
  const comboRef = useRef<number>(0);
  const actionCounterRef = useRef<number>(0);
  const questionStartMsRef = useRef<number>(Date.now());
  const playerHpRef = useRef<number>(MAX_PLAYER_HP);
  const botHpRef = useRef<number>(activeBoss.maxBotHp);
  const maxComboRef = useRef<number>(0);
  const answerRecordsRef = useRef<DuelAnswerRecord[]>([]);
  const botTimeoutRef = useRef<number | null>(null);
  const botTickIntervalRef = useRef<number | null>(null);
  const advanceTimeoutRef = useRef<number | null>(null);
  const summaryDelayRef = useRef<number | null>(null);
  const glanceTimeoutRef = useRef<number | null>(null);
  const skillBannerTimeoutRef = useRef<number | null>(null);
  const botCycleStartRef = useRef<number>(Date.now());
  const botCycleDurationRef = useRef<number>(3600);

  // Display mode: Fullscreen & Landscape (Xoay ngang)
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isLandscape, setIsLandscape] = useState<boolean>(false);
  const [viewport, setViewport] = useState<{ vw: number; vh: number }>(() => {
    if (typeof window === 'undefined') return { vw: 1024, vh: 768 };
    return {
      vw: Math.round(window.visualViewport?.width ?? window.innerWidth),
      vh: Math.round(window.visualViewport?.height ?? window.innerHeight),
    };
  });
  const wasNativeFsRef = useRef<boolean>(false);

  const isImmersive = isFullscreen || isLandscape;
  const isPortraitViewport = viewport.vh > viewport.vw;
  const isSimulatedLandscape = isLandscape && isPortraitViewport;
  const effectiveStageHeight = isSimulatedLandscape ? viewport.vw : viewport.vh;
  const isCompactLandscapeHeight = isLandscape && effectiveStageHeight < 500;

  const requestNativeFullscreen = useCallback(() => {
    try {
      const rootEl = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (document.fullscreenElement) {
        wasNativeFsRef.current = true;
        return;
      }
      if (typeof rootEl.requestFullscreen === 'function') {
        void rootEl
          .requestFullscreen()
          .then(() => {
            wasNativeFsRef.current = true;
          })
          .catch(() => {});
      } else if (typeof rootEl.webkitRequestFullscreen === 'function') {
        void Promise.resolve(rootEl.webkitRequestFullscreen())
          .then(() => {
            wasNativeFsRef.current = true;
          })
          .catch(() => {});
      }
    } catch {
      // Fallback to CSS full-viewport overlay silently
    }
  }, []);

  const exitNativeFullscreen = useCallback(() => {
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      if (doc.fullscreenElement && typeof doc.exitFullscreen === 'function') {
        void doc.exitFullscreen().catch(() => {});
      } else if (
        doc.webkitFullscreenElement &&
        typeof doc.webkitExitFullscreen === 'function'
      ) {
        void Promise.resolve(doc.webkitExitFullscreen()).catch(() => {});
      }
    } catch {
      // Ignore browser exit errors
    } finally {
      wasNativeFsRef.current = false;
    }
  }, []);

  const lockLandscapeOrientation = useCallback(() => {
    try {
      const orient = screen.orientation as
        | (ScreenOrientation & {
            lock?: (orientation: string) => Promise<void>;
          })
        | undefined;
      if (orient && typeof orient.lock === 'function') {
        void orient.lock('landscape').catch(() => {});
      }
    } catch {
      // Fallback to simulated 90° CSS landscape on portrait devices
    }
  }, []);

  const unlockOrientation = useCallback(() => {
    try {
      if (
        screen.orientation &&
        typeof screen.orientation.unlock === 'function'
      ) {
        screen.orientation.unlock();
      }
    } catch {
      // Ignore unlock errors
    }
  }, []);

  const exitImmersiveMode = useCallback(() => {
    setIsLandscape(false);
    setIsFullscreen(false);
    unlockOrientation();
    exitNativeFullscreen();
  }, [exitNativeFullscreen, unlockOrientation]);

  const toggleFullscreen = useCallback(() => {
    if (isImmersive) {
      exitImmersiveMode();
    } else {
      setIsFullscreen(true);
      requestNativeFullscreen();
    }
  }, [exitImmersiveMode, isImmersive, requestNativeFullscreen]);

  const toggleLandscape = useCallback(() => {
    if (isLandscape) {
      setIsLandscape(false);
      unlockOrientation();
    } else {
      setIsLandscape(true);
      setIsFullscreen(true);
      requestNativeFullscreen();
      lockLandscapeOrientation();
    }
  }, [
    isLandscape,
    lockLandscapeOrientation,
    requestNativeFullscreen,
    unlockOrientation,
  ]);

  const handleBackToTab3 = useCallback(() => {
    exitImmersiveMode();
    onBack?.();
  }, [exitImmersiveMode, onBack]);

  const handleNavigateLearn = useCallback(() => {
    exitImmersiveMode();
    onNavigate('learn');
  }, [exitImmersiveMode, onNavigate]);

  // Track exact visual viewport size & orientation so CSS rotate-90 fits edge-to-edge on portrait screens
  useEffect(() => {
    const syncViewport = () => {
      const vw = Math.round(window.visualViewport?.width ?? window.innerWidth);
      const vh = Math.round(
        window.visualViewport?.height ?? window.innerHeight,
      );
      setViewport((prev) =>
        prev.vw === vw && prev.vh === vh ? prev : { vw, vh },
      );
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
    };
  }, []);

  // Lock background scroll & support Escape key when in immersive Fullscreen/Landscape mode
  useEffect(() => {
    if (!isImmersive) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        exitImmersiveMode();
      }
    };
    const handleFsChange = () => {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
      };
      const stillInNativeFs = Boolean(
        doc.fullscreenElement || doc.webkitFullscreenElement,
      );
      if (!stillInNativeFs && wasNativeFsRef.current) {
        wasNativeFsRef.current = false;
        setIsLandscape(false);
        setIsFullscreen(false);
        unlockOrientation();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, [exitImmersiveMode, isImmersive, unlockOrientation]);

  useEffect(() => {
    return () => {
      unlockOrientation();
      exitNativeFullscreen();
    };
  }, [exitNativeFullscreen, unlockOrientation]);

  const renderImmersivePortal = (content: ReactNode, scrollable: boolean) => {
    if (!isImmersive || typeof document === 'undefined') {
      return content;
    }

    const stageStyle: CSSProperties = isSimulatedLandscape
      ? {
          position: 'fixed',
          top: '50%',
          left: '50%',
          width: `${viewport.vh}px`,
          height: `${viewport.vw}px`,
          transform: 'translate(-50%, -50%) rotate(90deg)',
          transformOrigin: 'center center',
        }
      : {
          position: 'fixed',
          inset: 0,
          width: '100vw',
          height: '100dvh',
        };

    return createPortal(
      <div className="fixed inset-0 z-[90] overflow-hidden bg-[#DFCEB3]">
        <div
          style={stageStyle}
          className={`flex flex-col bg-[#DFCEB3] ${
            scrollable
              ? 'overflow-y-auto px-4 py-3 sm:px-6 sm:py-4'
              : isLandscape
                ? 'overflow-hidden px-3 py-2 sm:px-5 sm:py-3'
                : 'overflow-hidden px-3 py-2.5 sm:px-5 sm:py-4'
          }`}
        >
          {content}
        </div>
      </div>,
      document.body,
    );
  };

  const renderDisplayControls = (compact = false) => {
    const btnPad = compact
      ? 'rounded-xl px-2.5 py-1 text-[11px]'
      : 'rounded-2xl px-3 py-1.5 text-xs';

    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onPointerDown={() => {
            if (!arenaSoundEnabledRef.current) {
              unlockDuelAudio();
            }
          }}
          onClick={handleToggleArenaSound}
          aria-pressed={arenaSoundEnabled}
          aria-label={arenaSoundEnabled ? 'Tắt âm thanh Đấu Trường' : 'Bật âm thanh Đấu Trường'}
          title={arenaSoundEnabled ? 'Âm thanh đang bật (bấm để tắt)' : 'Âm thanh đang tắt (bấm để bật)'}
          className={`tactile-press inline-flex items-center gap-1 font-bold whitespace-nowrap transition-colors ${btnPad} ${
            arenaSoundEnabled
              ? 'glass-control border-emerald-500/35 text-emerald-700 dark:border-emerald-400/35 dark:text-emerald-300'
              : 'glass-control text-slate-400 dark:text-slate-500'
          }`}
        >
          {arenaSoundEnabled ? (
            <Volume2 className="h-3.5 w-3.5" />
          ) : (
            <VolumeX className="h-3.5 w-3.5" />
          )}
          <span className={compact ? 'hidden sm:inline' : ''}>
            {arenaSoundEnabled ? 'Âm thanh' : 'Đã tắt'}
          </span>
        </button>

        <button
          type="button"
          onPointerDown={() => unlockDuelAudio()}
          onClick={handleTestAudio}
          title="Phát thử chuông & tiếng kiếm để kiểm tra loa"
          className={`glass-control tactile-press inline-flex items-center gap-1 font-bold whitespace-nowrap text-emerald-700 transition-colors hover:border-emerald-400/60 dark:text-emerald-300 ${btnPad}`}
        >
          <span aria-hidden="true">🔊</span>
          <span>{compact ? 'Thử loa' : 'Thử âm thanh'}</span>
        </button>

        <button
          type="button"
          onClick={toggleLandscape}
          aria-pressed={isLandscape}
          title={isLandscape ? 'Chuyển về màn hình dọc' : 'Xoay ngang Đấu Trường'}
          className={`tactile-press inline-flex items-center gap-1 font-bold whitespace-nowrap transition-colors ${btnPad} ${
            isLandscape
              ? 'glass-pill border-transparent text-white shadow-sm'
              : 'glass-control text-slate-700 dark:text-slate-200'
          }`}
        >
          <RotateCw
            className={`h-3.5 w-3.5 transition-transform duration-300 ${
              isLandscape ? 'rotate-90' : ''
            }`}
          />
          <span>{isLandscape ? 'Xoay dọc' : 'Xoay ngang'}</span>
        </button>

        <button
          type="button"
          onClick={toggleFullscreen}
          aria-pressed={isImmersive}
          title={isImmersive ? 'Thoát toàn màn hình' : 'Mở toàn màn hình'}
          className={`tactile-press inline-flex items-center gap-1 font-bold whitespace-nowrap transition-colors ${btnPad} ${
            isImmersive && !isLandscape
              ? 'glass-pill border-transparent text-white shadow-sm'
              : 'glass-control text-slate-700 dark:text-slate-200'
          }`}
        >
          {isImmersive ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
          <span className={compact ? 'hidden sm:inline' : ''}>
            {isImmersive ? 'Thu nhỏ' : 'Toàn màn hình'}
          </span>
        </button>
      </div>
    );
  };

  const clearAllTimers = useCallback(() => {
    if (botTimeoutRef.current !== null) {
      window.clearTimeout(botTimeoutRef.current);
      botTimeoutRef.current = null;
    }
    if (botTickIntervalRef.current !== null) {
      window.clearInterval(botTickIntervalRef.current);
      botTickIntervalRef.current = null;
    }
    if (advanceTimeoutRef.current !== null) {
      window.clearTimeout(advanceTimeoutRef.current);
      advanceTimeoutRef.current = null;
    }
    if (summaryDelayRef.current !== null) {
      window.clearTimeout(summaryDelayRef.current);
      summaryDelayRef.current = null;
    }
    if (glanceTimeoutRef.current !== null) {
      window.clearTimeout(glanceTimeoutRef.current);
      glanceTimeoutRef.current = null;
    }
    if (skillBannerTimeoutRef.current !== null) {
      window.clearTimeout(skillBannerTimeoutRef.current);
      skillBannerTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearAllTimers();
      if (audioDiagTimeoutRef.current !== null) {
        window.clearTimeout(audioDiagTimeoutRef.current);
        audioDiagTimeoutRef.current = null;
      }
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // ignore
      }
    };
  }, [clearAllTimers]);

  const activeQuestion = useMemo<DuelQuestion | null>(() => {
    if (activeMatchFormat === 'endless') {
      const currentId = remainingWordIds[0];
      if (!currentId) return null;
      const item = lexiconById.get(currentId);
      if (!item) return null;
      const direction: QuestionDirection =
        directionMode === 'en_to_vi'
          ? 'en_to_vi'
          : directionMode === 'vi_to_en'
            ? 'vi_to_en'
            : (endlessTurnCounter + matchSeed) % 2 === 0
              ? 'en_to_vi'
              : 'vi_to_en';
      return {
        uid: `endless-${matchSeed}-${endlessTurnCounter}-${item.item_id}-${direction}`,
        item,
        direction,
        cefrTier: normalizeCefrLevel(item.cefr),
      };
    }
    return questions[questionIndex] ?? null;
  }, [
    activeMatchFormat,
    remainingWordIds,
    lexiconById,
    directionMode,
    endlessTurnCounter,
    matchSeed,
    questions,
    questionIndex,
  ]);

  // Build 4 shuffled options per question (3 distractors from matching level/POS group), memoized per question
  const currentOptions = useMemo<DuelOption[]>(() => {
    if (!activeQuestion) return [];
    const target = activeQuestion.item;
    const isEnToVi = activeQuestion.direction === 'en_to_vi';

    const targetTermNorm = target.term.trim().toLowerCase();
    const targetMeaningNorm = target.meaning_vi_core.trim().toLowerCase();
    const posKey = String(target.pos ?? '')
      .trim()
      .toLowerCase();
    const tier = activeQuestion.cefrTier;
    const isTargetPhrase = isPhraseOrIdiom(target);

    const usedIds = new Set<string>([target.item_id]);
    const usedLabels = new Set<string>([
      isEnToVi ? targetMeaningNorm : targetTermNorm,
    ]);
    const distractors: DuelOption[] = [];

    const sampleFromPool = (pool: readonly LexicalItem[] | undefined) => {
      if (!pool || pool.length === 0 || distractors.length >= 3) return;
      const attempts = Math.min(pool.length * 2, 48);
      for (let i = 0; i < attempts && distractors.length < 3; i++) {
        const cand = pool[Math.floor(Math.random() * pool.length)];
        if (!cand || usedIds.has(cand.item_id)) continue;
        const label = isEnToVi ? cand.meaning_vi_core : cand.term;
        const labelNorm = label.trim().toLowerCase();
        if (!labelNorm || usedLabels.has(labelNorm)) continue;
        usedIds.add(cand.item_id);
        usedLabels.add(labelNorm);
        distractors.push({
          id: cand.item_id,
          label,
          isCorrect: false,
        });
      }
      if (distractors.length < 3) {
        for (const cand of pool) {
          if (distractors.length >= 3) break;
          if (usedIds.has(cand.item_id)) continue;
          const label = isEnToVi ? cand.meaning_vi_core : cand.term;
          const labelNorm = label.trim().toLowerCase();
          if (!labelNorm || usedLabels.has(labelNorm)) continue;
          usedIds.add(cand.item_id);
          usedLabels.add(labelNorm);
          distractors.push({
            id: cand.item_id,
            label,
            isCorrect: false,
          });
        }
      }
    };

    // Priority 1: Phrase/Idiom pack keeps phrase distractors authentic
    const isIdiomPack =
      (activeMatchFormat === 'endless' &&
        activeEndlessPoolType === 'idiom_phrase_b2plus') ||
      (activeMatchFormat === 'standard' &&
        activeMatchSourceMode === 'direct_challenge' &&
        directPack === 'idiom_phrase_b2plus');
    if (isIdiomPack && isTargetPhrase) {
      sampleFromPool(distractorIndex.phrasesB2Plus);
    }
    // Priority 2: Same CEFR tier + same POS
    if (posKey) {
      sampleFromPool(distractorIndex.byCefrPos.get(`${tier}|${posKey}`));
    }
    // Priority 3: Same CEFR tier
    sampleFromPool(distractorIndex.byCefr.get(tier));
    // Priority 4: Same POS across B2+ / full pool
    if (posKey) {
      sampleFromPool(distractorIndex.byPos.get(posKey));
    }
    // Priority 5: Fallback B2+ then full pool
    sampleFromPool(distractorIndex.b2PlusAll);
    sampleFromPool(distractorIndex.all);

    const correctOption: DuelOption = {
      id: target.item_id,
      label: isEnToVi ? target.meaning_vi_core : target.term,
      isCorrect: true,
    };

    return shuffleArray([correctOption, ...distractors]);
  }, [
    activeQuestion,
    activeMatchFormat,
    activeMatchSourceMode,
    activeEndlessPoolType,
    directPack,
    distractorIndex,
  ]);

  const persistCurrentEndlessSnapshot = useCallback(
    (overrideRemaining?: string[], overrideHp?: number, overrideCombo?: number) => {
      if (activeMatchFormatRef.current !== 'endless') return;
      const rem = overrideRemaining ?? remainingWordIdsRef.current;
      if (rem.length === 0) {
        clearEndlessSave();
        setSavedEndless(null);
        return;
      }
      const snapshot: EndlessDuelSaveData = {
        heroId,
        bossId: activeBoss.id,
        poolType: activeEndlessPoolType,
        learnedScope,
        direction: directionMode,
        remainingWordIds: rem,
        totalPoolCount: totalPoolCountRef.current,
        playerHp: overrideHp ?? playerHpRef.current,
        combo: overrideCombo ?? comboRef.current,
        maxCombo: maxComboRef.current,
        totalAnswered: endlessTotalsRef.current.totalAnswered,
        totalCorrect: endlessTotalsRef.current.totalCorrect,
        totalTimeMs: endlessTotalsRef.current.totalTimeMs,
        wrongWordIds: { ...wrongWordsStatsRef.current },
        savedAt: Date.now(),
      };
      saveEndlessProgress(snapshot);
      setSavedEndless(snapshot);
    },
    [activeBoss.id, activeEndlessPoolType, directionMode, heroId, learnedScope],
  );

  const finishMatch = useCallback(
    (outcome: 'victory' | 'defeat') => {
      if (matchFinishedRef.current) return;
      matchFinishedRef.current = true;
      isAnsweringRef.current = true;
      isPausedRef.current = false;
      setIsPaused(false);
      clearAllTimers();

      setBattleStatus(outcome);

      const isEndless = activeMatchFormatRef.current === 'endless';
      if (isEndless) {
        // Clear saved endless run on victory or defeat
        clearEndlessSave();
        setSavedEndless(null);

        const clearedWords = Math.max(
          0,
          totalPoolCountRef.current - remainingWordIdsRef.current.length,
        );
        const xpBonus =
          Math.floor(clearedWords / 2) + (outcome === 'victory' ? 50 : 0);
        setEarnedXp(xpBonus);
        if (xpBonus > 0) {
          onAwardBonusXp(xpBonus);
        }

        const totals = endlessTotalsRef.current;
        const accPct =
          totals.totalAnswered > 0
            ? Math.round((totals.totalCorrect / totals.totalAnswered) * 100)
            : 0;
        const avgSec =
          totals.totalAnswered > 0
            ? totals.totalTimeMs / totals.totalAnswered / 1000
            : 0;

        const updatedRecords = saveBossMatchResult({
          bossId: activeBoss.id,
          victory: outcome === 'victory',
          accuracyPct: accPct,
          avgSec,
          maxCombo: maxComboRef.current,
        });
        setBossRecords(updatedRecords);
      } else {
        const xpBonus = outcome === 'victory' ? 35 : 20; // +20 completion, +15 victory bonus
        setEarnedXp(xpBonus);
        onAwardBonusXp(xpBonus);

        // Persist lightweight honor-only record (defeated / bestAccuracy / bestAvgSec / maxCombo)
        const recs = answerRecordsRef.current;
        const totalAns = recs.length;
        const correctCnt = recs.filter((r) => r.isCorrect).length;
        const accPct =
          totalAns > 0 ? Math.round((correctCnt / totalAns) * 100) : 0;
        const avgSec =
          totalAns > 0
            ? recs.reduce((acc, r) => acc + r.latencyMs, 0) / totalAns / 1000
            : 0;

        const updatedRecords = saveBossMatchResult({
          bossId: activeBoss.id,
          victory: outcome === 'victory',
          accuracyPct: accPct,
          avgSec,
          maxCombo: maxComboRef.current,
        });
        setBossRecords(updatedRecords);
      }

      if (arenaSoundEnabledRef.current) {
        if (outcome === 'victory') {
          playVictory();
        } else {
          playDefeat();
        }
      }

      summaryDelayRef.current = window.setTimeout(() => {
        setPhase('summary');
      }, 700);
    },
    [activeBoss.id, clearAllTimers, onAwardBonusXp],
  );

  // Schedule Boss real-time gathering-qi & strike cadence
  const scheduleBotAttackCycle = useCallback(() => {
    if (botTimeoutRef.current !== null) {
      window.clearTimeout(botTimeoutRef.current);
      botTimeoutRef.current = null;
    }
    if (botTickIntervalRef.current !== null) {
      window.clearInterval(botTickIntervalRef.current);
      botTickIntervalRef.current = null;
    }

    if (matchFinishedRef.current || isPausedRef.current) return;

    const { minDelayMs, maxDelayMs, accuracy, bossDamage } = activeBoss;
    const delayMs = Math.round(
      minDelayMs + Math.random() * (maxDelayMs - minDelayMs),
    );
    botCycleStartRef.current = Date.now();
    botCycleDurationRef.current = delayMs;
    setBossAttackProgress(0);

    botTickIntervalRef.current = window.setInterval(() => {
      if (matchFinishedRef.current || isPausedRef.current) return;
      const elapsed = Date.now() - botCycleStartRef.current;
      const prog = Math.min(1, elapsed / botCycleDurationRef.current);
      setBossAttackProgress(prog);
    }, 50);

    botTimeoutRef.current = window.setTimeout(() => {
      if (matchFinishedRef.current || isPausedRef.current) return;
      setBossAttackProgress(0);

      // Boss accuracy roll: higher-realm Bosses land blows far more reliably
      const landsHit = Math.random() <= accuracy;
      if (!landsHit) {
        setBossGlanceNotice(true);
        if (glanceTimeoutRef.current !== null) {
          window.clearTimeout(glanceTimeoutRef.current);
        }
        glanceTimeoutRef.current = window.setTimeout(() => {
          setBossGlanceNotice(false);
        }, 900);
        scheduleBotAttackCycle();
        return;
      }

      const nextHp = Math.max(0, playerHpRef.current - bossDamage);
      playerHpRef.current = nextHp;
      setPlayerHp(nextHp);
      comboRef.current = 0;
      setCombo(0);
      actionCounterRef.current += 1;
      setLastAction({
        id: actionCounterRef.current,
        type: 'bot_hit',
        damage: bossDamage,
      });

      if (arenaSoundEnabledRef.current) {
        playBossAttack(activeBoss.id);
      }

      if (nextHp <= 0) {
        finishMatch('defeat');
      } else {
        scheduleBotAttackCycle();
      }
    }, delayMs);
  }, [activeBoss, finishMatch]);

  // Start / Rematch with selected Boss & Format (Standard or Endless Marathon)
  const startMatch = useCallback(
    (bossOverrideId?: XianxiaBossId, formatOverride?: DuelFormatMode) => {
      const targetFormat = formatOverride ?? duelFormat;
      const targetBoss = bossOverrideId
        ? getXianxiaBossById(bossOverrideId)
        : activeBoss;
      if (bossOverrideId && bossOverrideId !== selectedBossId) {
        setSelectedBossId(bossOverrideId);
      }

      const seedToUse = matchSeed + 1;

      if (targetFormat === 'endless') {
        if (activeEndlessPool.length < MIN_ELIGIBLE_WORDS) return;
        const uniqueShuffledIds = shuffleArray(
          activeEndlessPool.map((item) => item.item_id),
        );
        const poolTotal = uniqueShuffledIds.length;

        clearAllTimers();
        matchFinishedRef.current = false;
        isAnsweringRef.current = false;
        isPausedRef.current = false;
        activeMatchFormatRef.current = 'endless';
        remainingWordIdsRef.current = uniqueShuffledIds;
        totalPoolCountRef.current = poolTotal;
        wrongWordsStatsRef.current = {};
        endlessTotalsRef.current = {
          totalAnswered: 0,
          totalCorrect: 0,
          totalTimeMs: 0,
        };
        comboRef.current = 0;
        playerHpRef.current = MAX_PLAYER_HP;
        botHpRef.current = poolTotal;
        maxComboRef.current = 0;
        answerRecordsRef.current = [];
        questionStartMsRef.current = Date.now();

        setMatchSeed(seedToUse);
        setActiveMatchFormat('endless');
        setActiveEndlessPoolType(endlessPoolType);
        setRemainingWordIds(uniqueShuffledIds);
        setTotalPoolCount(poolTotal);
        setEndlessTurnCounter(0);
        setWrongWordsStats({});
        setEndlessTotals({ totalAnswered: 0, totalCorrect: 0, totalTimeMs: 0 });
        setIsPaused(false);
        setQuestions([]);
        setQuestionIndex(0);
        setPlayerHp(MAX_PLAYER_HP);
        setBotHp(poolTotal);
        setCombo(0);
        setMaxCombo(0);
        setBattleStatus('playing');
        setLastAction(null);
        setSelectedOptionId(null);
        setAnswerRecords([]);
        setEarnedXp(0);
        setBossAttackProgress(0);
        setBossGlanceNotice(false);
        setSkillBannerText(null);
        setEnrolledIds({});
        setPhase('playing');
        return;
      }

      let built: DuelQuestion[] = [];

      if (sourceMode === 'learned_sequential') {
        if (activeLearnedOrdered.length < MIN_ELIGIBLE_WORDS) return;
        const currentOffset = sequentialOffsets[learnedScope] ?? 0;
        const res = buildSequentialLearnedQuestions({
          orderedWords: activeLearnedOrdered,
          questionCount: targetBoss.questionCount,
          directionMode,
          startOffset: currentOffset,
          matchSeed: seedToUse,
        });
        built = res.questions;
        setSequentialOffsets((prev) => ({
          ...prev,
          [learnedScope]: res.nextOffset,
        }));
      } else {
        if (activeDirectPool.length < MIN_ELIGIBLE_WORDS) return;
        built = buildDirectChallengeQuestions({
          packWords: activeDirectPool,
          questionCount: targetBoss.questionCount,
          directionMode,
          matchSeed: seedToUse,
        });
      }

      if (built.length === 0) return;

      clearAllTimers();
      matchFinishedRef.current = false;
      isAnsweringRef.current = false;
      isPausedRef.current = false;
      activeMatchFormatRef.current = 'standard';
      remainingWordIdsRef.current = [];
      totalPoolCountRef.current = 0;
      wrongWordsStatsRef.current = {};
      comboRef.current = 0;
      playerHpRef.current = MAX_PLAYER_HP;
      botHpRef.current = targetBoss.maxBotHp;
      maxComboRef.current = 0;
      answerRecordsRef.current = [];
      questionStartMsRef.current = Date.now();

      setMatchSeed(seedToUse);
      setActiveMatchFormat('standard');
      setActiveMatchSourceMode(sourceMode);
      setIsPaused(false);
      setQuestions(built);
      setQuestionIndex(0);
      setPlayerHp(MAX_PLAYER_HP);
      setBotHp(targetBoss.maxBotHp);
      setCombo(0);
      setMaxCombo(0);
      setBattleStatus('playing');
      setLastAction(null);
      setSelectedOptionId(null);
      setAnswerRecords([]);
      setEarnedXp(0);
      setBossAttackProgress(0);
      setBossGlanceNotice(false);
      setSkillBannerText(null);
      setEnrolledIds({});
      setPhase('playing');
    },
    [
      activeBoss,
      activeDirectPool,
      activeEndlessPool,
      activeLearnedOrdered,
      clearAllTimers,
      directionMode,
      duelFormat,
      endlessPoolType,
      learnedScope,
      matchSeed,
      selectedBossId,
      sequentialOffsets,
      sourceMode,
    ],
  );

  // Resume saved Endless Marathon run from localStorage
  const resumeEndlessMatch = useCallback(() => {
    const save = savedEndless ?? loadEndlessSave();
    if (!save) return;
    const validRemaining = save.remainingWordIds.filter((id) =>
      lexiconById.has(id),
    );
    if (validRemaining.length === 0) {
      clearEndlessSave();
      setSavedEndless(null);
      return;
    }

    const restoredBoss = getXianxiaBossById(save.bossId);
    setHeroId(save.heroId);
    setSelectedBossId(restoredBoss.id);
    setBossCategory(restoredBoss.category);
    setDuelFormat('endless');
    setEndlessPoolType(save.poolType);
    setLearnedScope(save.learnedScope);
    setDirectionMode(save.direction);

    const restoredTotal = Math.max(save.totalPoolCount, validRemaining.length);
    const seedToUse = matchSeed + 1;

    clearAllTimers();
    matchFinishedRef.current = false;
    isAnsweringRef.current = false;
    isPausedRef.current = false;
    activeMatchFormatRef.current = 'endless';
    remainingWordIdsRef.current = validRemaining;
    totalPoolCountRef.current = restoredTotal;
    wrongWordsStatsRef.current = { ...save.wrongWordIds };
    endlessTotalsRef.current = {
      totalAnswered: save.totalAnswered,
      totalCorrect: save.totalCorrect,
      totalTimeMs: save.totalTimeMs,
    };
    comboRef.current = save.combo;
    playerHpRef.current = save.playerHp;
    botHpRef.current = validRemaining.length;
    maxComboRef.current = save.maxCombo;
    answerRecordsRef.current = [];
    questionStartMsRef.current = Date.now();

    setMatchSeed(seedToUse);
    setActiveMatchFormat('endless');
    setActiveEndlessPoolType(save.poolType);
    setRemainingWordIds(validRemaining);
    setTotalPoolCount(restoredTotal);
    setEndlessTurnCounter(0);
    setWrongWordsStats({ ...save.wrongWordIds });
    setEndlessTotals({
      totalAnswered: save.totalAnswered,
      totalCorrect: save.totalCorrect,
      totalTimeMs: save.totalTimeMs,
    });
    setIsPaused(false);
    setQuestions([]);
    setQuestionIndex(0);
    setPlayerHp(save.playerHp);
    setBotHp(validRemaining.length);
    setCombo(save.combo);
    setMaxCombo(save.maxCombo);
    setBattleStatus('playing');
    setLastAction(null);
    setSelectedOptionId(null);
    setAnswerRecords([]);
    setEarnedXp(0);
    setBossAttackProgress(0);
    setBossGlanceNotice(false);
    setSkillBannerText(null);
    setEnrolledIds({});
    setPhase('playing');
  }, [clearAllTimers, lexiconById, matchSeed, savedEndless]);

  const handlePauseEndless = useCallback(() => {
    if (
      activeMatchFormatRef.current !== 'endless' ||
      matchFinishedRef.current ||
      battleStatus !== 'playing'
    ) {
      return;
    }
    unlockDuelAudio();
    if (arenaSoundEnabledRef.current) {
      playUiClick();
    }
    isPausedRef.current = true;
    setIsPaused(true);
    setBossAttackProgress(0);
    if (botTimeoutRef.current !== null) {
      window.clearTimeout(botTimeoutRef.current);
      botTimeoutRef.current = null;
    }
    if (botTickIntervalRef.current !== null) {
      window.clearInterval(botTickIntervalRef.current);
      botTickIntervalRef.current = null;
    }
  }, [battleStatus]);

  const handleResumeFromPause = useCallback(() => {
    unlockDuelAudio();
    if (arenaSoundEnabledRef.current) {
      playUiClick();
    }
    isPausedRef.current = false;
    setIsPaused(false);
    questionStartMsRef.current = Date.now();
    if (!matchFinishedRef.current && !isAnsweringRef.current) {
      scheduleBotAttackCycle();
    }
  }, [scheduleBotAttackCycle]);

  const handleSaveAndExitEndless = useCallback(() => {
    unlockDuelAudio();
    if (arenaSoundEnabledRef.current) {
      playUiClick();
    }
    persistCurrentEndlessSnapshot();
    clearAllTimers();
    isPausedRef.current = false;
    setIsPaused(false);
    matchFinishedRef.current = true;
    isAnsweringRef.current = false;
    setDuelFormat('endless');
    setPhase('setup');
  }, [clearAllTimers, persistCurrentEndlessSnapshot]);

  // Trigger boss attack cycle on every new question (respects Pause state)
  useEffect(() => {
    if (
      phase !== 'playing' ||
      battleStatus !== 'playing' ||
      !activeQuestion ||
      isPaused
    ) {
      return;
    }
    questionStartMsRef.current = Date.now();
    scheduleBotAttackCycle();

    return () => {
      if (botTimeoutRef.current !== null) {
        window.clearTimeout(botTimeoutRef.current);
        botTimeoutRef.current = null;
      }
      if (botTickIntervalRef.current !== null) {
        window.clearInterval(botTickIntervalRef.current);
        botTickIntervalRef.current = null;
      }
    };
  }, [phase, battleStatus, activeQuestion?.uid, isPaused, scheduleBotAttackCycle]);

  const handleSelectOption = (option: DuelOption) => {
    unlockDuelAudio();
    if (
      !activeQuestion ||
      isAnsweringRef.current ||
      matchFinishedRef.current ||
      isPausedRef.current ||
      battleStatus !== 'playing'
    ) {
      return;
    }

    isAnsweringRef.current = true;
    setSelectedOptionId(option.id);
    setBossAttackProgress(0);

    if (botTimeoutRef.current !== null) {
      window.clearTimeout(botTimeoutRef.current);
      botTimeoutRef.current = null;
    }
    if (botTickIntervalRef.current !== null) {
      window.clearInterval(botTickIntervalRef.current);
      botTickIntervalRef.current = null;
    }

    const latencyMs = Math.max(120, Date.now() - questionStartMsRef.current);
    const isFastKill = option.isCorrect && latencyMs < FAST_KILL_MS;
    const isEndless = activeMatchFormatRef.current === 'endless';

    const nextRecord: DuelAnswerRecord = {
      item: activeQuestion.item,
      cefrTier: activeQuestion.cefrTier,
      direction: activeQuestion.direction,
      isCorrect: option.isCorrect,
      latencyMs,
      wasFastKill: isFastKill,
    };
    if (!isEndless) {
      answerRecordsRef.current = [...answerRecordsRef.current, nextRecord];
      setAnswerRecords(answerRecordsRef.current);
    } else {
      const nextTotals = {
        totalAnswered: endlessTotalsRef.current.totalAnswered + 1,
        totalCorrect:
          endlessTotalsRef.current.totalCorrect + (option.isCorrect ? 1 : 0),
        totalTimeMs: endlessTotalsRef.current.totalTimeMs + latencyMs,
      };
      endlessTotalsRef.current = nextTotals;
      setEndlessTotals(nextTotals);
    }

    let nextEndlessQueue: string[] | null = null;

    if (option.isCorrect) {
      const nextCombo = combo + 1;
      comboRef.current = nextCombo;
      setCombo(nextCombo);
      if (nextCombo > maxComboRef.current) {
        maxComboRef.current = nextCombo;
        setMaxCombo(nextCombo);
      }

      const triggeredSkill = getTriggeredComboSkill(nextCombo);
      const baseDmg = isFastKill ? FAST_KILL_DAMAGE : BASE_PLAYER_DAMAGE;
      const totalDmg = baseDmg + (triggeredSkill ? triggeredSkill.bonusDamage : 0);

      const actionType: NonNullable<DuelCanvasProps['lastAction']>['type'] =
        triggeredSkill
          ? 'combo_skill'
          : isFastKill
            ? 'fast_kill'
            : 'player_hit';

      const isGoku = heroId === 'goku';
      const prevGokuForm = isGoku ? getGokuForm(combo) : 'base';
      const nextGokuForm = isGoku ? getGokuForm(nextCombo) : 'base';
      const didGokuTransform =
        isGoku &&
        nextGokuForm !== 'base' &&
        getGokuFormRank(nextGokuForm) > getGokuFormRank(prevGokuForm);

      const gokuSkill = isGoku
        ? resolveGokuSkill(nextGokuForm, latencyMs, isFastKill)
        : null;

      if (didGokuTransform) {
        const meta = GOKU_FORM_META[nextGokuForm];
        setSkillBannerText(`${meta.transformCallout} · ${gokuSkill?.name ?? ''} · x${nextCombo}`);
        if (skillBannerTimeoutRef.current !== null) {
          window.clearTimeout(skillBannerTimeoutRef.current);
        }
        skillBannerTimeoutRef.current = window.setTimeout(() => {
          setSkillBannerText(null);
        }, 1350);
      } else if (isGoku && gokuSkill) {
        setSkillBannerText(
          `${gokuSkill.name} · ${(latencyMs / 1000).toFixed(2)}s (${gokuSkill.speedLabel})${isEndless ? ` · +${isFastKill ? 7 : 4} HP` : ''}`,
        );
        if (skillBannerTimeoutRef.current !== null) {
          window.clearTimeout(skillBannerTimeoutRef.current);
        }
        skillBannerTimeoutRef.current = window.setTimeout(() => {
          setSkillBannerText(null);
        }, 1050);
      } else if (!isGoku && triggeredSkill) {
        setSkillBannerText(
          `${triggeredSkill.name} · x${nextCombo}${isEndless ? ` · +${isFastKill ? 7 : 4} HP` : ''}`,
        );
        if (skillBannerTimeoutRef.current !== null) {
          window.clearTimeout(skillBannerTimeoutRef.current);
        }
        skillBannerTimeoutRef.current = window.setTimeout(() => {
          setSkillBannerText(null);
        }, 1250);
      } else if (!isGoku && isFastKill) {
        setSkillBannerText(
          `Thuấn Sát · ${(latencyMs / 1000).toFixed(2)}s (150%)${isEndless ? ' · +7 HP' : ''}`,
        );
        if (skillBannerTimeoutRef.current !== null) {
          window.clearTimeout(skillBannerTimeoutRef.current);
        }
        skillBannerTimeoutRef.current = window.setTimeout(() => {
          setSkillBannerText(null);
        }, 900);
      } else if (isEndless) {
        setSkillBannerText('Quét -1 từ · Hồi +4 HP');
        if (skillBannerTimeoutRef.current !== null) {
          window.clearTimeout(skillBannerTimeoutRef.current);
        }
        skillBannerTimeoutRef.current = window.setTimeout(() => {
          setSkillBannerText(null);
        }, 700);
      }

      if (isEndless) {
        // Endless: remove strictly 1 cleared word -> Boss HP decreases by exactly 1
        nextEndlessQueue = remainingWordIdsRef.current.slice(1);
        remainingWordIdsRef.current = nextEndlessQueue;
        const nextBotHp = nextEndlessQueue.length;
        botHpRef.current = nextBotHp;
        setBotHp(nextBotHp);

        // Sustain heal for long marathons (+7 HP on Fast Kill, +4 HP normal)
        const healAmount = isFastKill ? 7 : 4;
        const healedHp = Math.min(MAX_PLAYER_HP, playerHpRef.current + healAmount);
        playerHpRef.current = healedHp;
        setPlayerHp(healedHp);

        // Auto-save every 5 correct answers
        if (
          nextEndlessQueue.length > 0 &&
          endlessTotalsRef.current.totalCorrect % 5 === 0
        ) {
          persistCurrentEndlessSnapshot(nextEndlessQueue, healedHp, nextCombo);
        }
      } else {
        const nextBotHp = Math.max(0, botHpRef.current - totalDmg);
        botHpRef.current = nextBotHp;
        setBotHp(nextBotHp);
      }

      actionCounterRef.current += 1;
      setLastAction({
        id: actionCounterRef.current,
        type: actionType,
        damage: totalDmg,
        comboAtHit: nextCombo,
        responseTimeMs: latencyMs,
      });

      if (arenaSoundEnabledRef.current) {
        if (isGoku) {
          const audioForm =
            nextGokuForm === 'ssj1'
              ? 'ssj2'
              : nextGokuForm === 'ssj4'
                ? 'ssg'
                : nextGokuForm === 'ssj3' || nextGokuForm === 'ssbkk'
                  ? 'mui'
                  : nextGokuForm;
          if (didGokuTransform && audioForm !== 'base') {
            playGokuTransform(audioForm);
            window.setTimeout(() => {
              if (arenaSoundEnabledRef.current) {
                playGokuSkill(audioForm, isFastKill, gokuSkill?.id);
              }
            }, 110);
          } else {
            playGokuSkill(audioForm, isFastKill, gokuSkill?.id);
          }
        } else if (triggeredSkill) {
          playComboSkill(nextCombo);
        } else if (isFastKill) {
          playFastKill();
        } else {
          playSwordSlash();
        }
      }

      if (isEndless) {
        if (nextEndlessQueue && nextEndlessQueue.length === 0) {
          setRemainingWordIds([]);
          finishMatch('victory');
          return;
        }
      } else if (botHpRef.current <= 0) {
        finishMatch('victory');
        return;
      }
    } else {
      comboRef.current = 0;
      setCombo(0);
      const missDmg = Math.max(8, Math.round(activeBoss.bossDamage * 0.75));
      const nextPlayerHp = Math.max(0, playerHpRef.current - missDmg);
      playerHpRef.current = nextPlayerHp;
      setPlayerHp(nextPlayerHp);

      if (isEndless) {
        // Boss loses 0 HP; re-insert wrong word 3..6 turns ahead (or end if < 4 left)
        const currentQueue = remainingWordIdsRef.current;
        if (currentQueue.length > 0) {
          const [wrongId, ...tail] = currentQueue;
          const nextQueue = [...tail];
          if (currentQueue.length < 4) {
            nextQueue.push(wrongId);
          } else {
            const offset = 3 + Math.floor(Math.random() * 4); // 3..6
            const insertIdx = Math.min(nextQueue.length, offset);
            nextQueue.splice(insertIdx, 0, wrongId);
          }
          nextEndlessQueue = nextQueue;
          remainingWordIdsRef.current = nextQueue;

          const prevCount = wrongWordsStatsRef.current[wrongId] ?? 0;
          const nextWrongStats = {
            ...wrongWordsStatsRef.current,
            [wrongId]: prevCount + 1,
          };
          wrongWordsStatsRef.current = nextWrongStats;
          setWrongWordsStats(nextWrongStats);
        }
      }

      actionCounterRef.current += 1;
      setLastAction({
        id: actionCounterRef.current,
        type: 'player_miss',
        damage: missDmg,
      });

      if (arenaSoundEnabledRef.current) {
        playShieldBreak();
      }

      if (nextPlayerHp <= 0) {
        finishMatch('defeat');
        return;
      }
    }

    const nextIdx = questionIndex + 1;
    const feedbackDelay = option.isCorrect ? 360 : 680;

    advanceTimeoutRef.current = window.setTimeout(() => {
      if (matchFinishedRef.current) return;
      if (isEndless) {
        if (nextEndlessQueue) {
          setRemainingWordIds(nextEndlessQueue);
        }
        setSelectedOptionId(null);
        setEndlessTurnCounter((c) => c + 1);
        isAnsweringRef.current = false;
        return;
      }

      if (nextIdx >= questions.length) {
        const playerHpRatio = playerHpRef.current / MAX_PLAYER_HP;
        const bossHpRatio = botHpRef.current / activeBoss.maxBotHp;
        finishMatch(playerHpRatio >= bossHpRatio ? 'victory' : 'defeat');
      } else {
        setSelectedOptionId(null);
        setQuestionIndex(nextIdx);
        isAnsweringRef.current = false;
      }
    }, feedbackDelay);
  };

  const handleExitBattle = () => {
    clearAllTimers();
    isPausedRef.current = false;
    setIsPaused(false);
    matchFinishedRef.current = true;
    isAnsweringRef.current = false;
    setPhase('setup');
  };

  const handleManualEnrollToFsrs = async (item: LexicalItem) => {
    if (!onEnrollWordToFsrs || enrollingId === item.item_id || enrolledIds[item.item_id]) {
      return;
    }
    setEnrollingId(item.item_id);
    try {
      await onEnrollWordToFsrs(item);
      setEnrolledIds((prev) => ({ ...prev, [item.item_id]: true }));
    } finally {
      setEnrollingId(null);
    }
  };

  // Summary metrics (supports both Standard & Endless Marathon)
  const summaryMetrics = useMemo(() => {
    if (activeMatchFormat === 'endless') {
      const totalAnswered = endlessTotals.totalAnswered;
      const correctCount = endlessTotals.totalCorrect;
      const accuracyPct =
        totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;
      const avgSec =
        totalAnswered > 0 ? endlessTotals.totalTimeMs / totalAnswered / 1000 : 0;

      const endlessWrongList = Object.entries(wrongWordsStats)
        .filter(([, count]) => count > 0)
        .map(([itemId, wrongCount]) => {
          const item = lexiconById.get(itemId);
          if (!item) return null;
          return {
            item,
            cefrTier: normalizeCefrLevel(item.cefr),
            hadWrong: true,
            wrongCount,
            worstLatencyMs: 0,
          };
        })
        .filter(
          (
            e,
          ): e is {
            item: LexicalItem;
            cefrTier: CefrLevel;
            hadWrong: boolean;
            wrongCount: number;
            worstLatencyMs: number;
          } => e !== null,
        )
        .sort((a, b) => b.wrongCount - a.wrongCount || a.item.stt - b.item.stt);

      return {
        totalAnswered,
        correctCount,
        fastKillCount: 0,
        accuracyPct,
        avgSec,
        reviewList: endlessWrongList,
      };
    }

    const totalAnswered = answerRecords.length;
    const correctCount = answerRecords.filter((r) => r.isCorrect).length;
    const fastKillCount = answerRecords.filter((r) => r.wasFastKill).length;
    const accuracyPct =
      totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;
    const avgSec =
      totalAnswered > 0
        ? answerRecords.reduce((acc, r) => acc + r.latencyMs, 0) /
          totalAnswered /
          1000
        : 0;

    const byItemId = new Map<
      string,
      {
        item: LexicalItem;
        cefrTier: CefrLevel;
        hadWrong: boolean;
        wrongCount: number;
        worstLatencyMs: number;
      }
    >();
    for (const rec of answerRecords) {
      const existing = byItemId.get(rec.item.item_id);
      if (!existing) {
        byItemId.set(rec.item.item_id, {
          item: rec.item,
          cefrTier: rec.cefrTier,
          hadWrong: !rec.isCorrect,
          wrongCount: rec.isCorrect ? 0 : 1,
          worstLatencyMs: rec.latencyMs,
        });
      } else {
        existing.hadWrong = existing.hadWrong || !rec.isCorrect;
        if (!rec.isCorrect) existing.wrongCount += 1;
        existing.worstLatencyMs = Math.max(
          existing.worstLatencyMs,
          rec.latencyMs,
        );
      }
    }

    const reviewList = Array.from(byItemId.values())
      .sort((a, b) => {
        if (a.hadWrong !== b.hadWrong) return a.hadWrong ? -1 : 1;
        return b.worstLatencyMs - a.worstLatencyMs;
      })
      .filter((entry, idx) => entry.hadWrong || idx < 5)
      .slice(0, 8);

    return {
      totalAnswered,
      correctCount,
      fastKillCount,
      accuracyPct,
      avgSec,
      reviewList,
    };
  }, [
    activeMatchFormat,
    answerRecords,
    endlessTotals,
    wrongWordsStats,
    lexiconById,
  ]);

  const defeatedBossCount = useMemo(
    () => XIANXIA_BOSSES.filter((b) => bossRecords[b.id]?.defeated).length,
    [bossRecords],
  );

  // =========================================================================
  // VIEW 1: ULTRA-COMPACT "ĐÀI XUẤT CHIẾN" LOBBY (1-VIEWPORT LANDSCAPE TABLET)
  // =========================================================================
  if (phase === 'setup') {
    const canStartMatch = activePoolCount >= MIN_ELIGIBLE_WORDS;
    const activeLearnedCursor =
      activeLearnedOrdered.length > 0
        ? ((sequentialOffsets[learnedScope] ?? 0) % activeLearnedOrdered.length) + 1
        : 0;
    const activeBossRecord = bossRecords[activeBoss.id];
    const isActiveBossDefeated = Boolean(activeBossRecord?.defeated);
    const isActiveBossSupreme =
      activeBoss.id === 'heavenly_tribulation' ||
      activeBoss.id === 'atomic_kaiju';
    const activeBossInk = BOSS_INK_PALETTE[activeBoss.id];
    const isGokuHero = heroId === 'goku';

    const sourceSummaryLabel =
      duelFormat === 'endless'
        ? `${ENDLESS_POOL_OPTIONS.find((p) => p.id === endlessPoolType)?.label ?? 'Kho Vô Tận'}${
            endlessPoolType === 'learned_full'
              ? learnedScope === 'b2_plus'
                ? ' · B2+'
                : ' · B1–C2'
              : ''
          } · ${activePoolCount.toLocaleString('vi-VN')} từ`
        : sourceMode === 'learned_sequential'
          ? `Ôn Tuần Tự · ${learnedScope === 'b2_plus' ? 'Pro (B2+)' : 'B1–C2'} · ${activePoolCount.toLocaleString('vi-VN')} từ`
          : `${DIRECT_PACK_OPTIONS.find((p) => p.id === directPack)?.label ?? 'Nhảy thẳng'} · ${activePoolCount.toLocaleString('vi-VN')} từ`;

    const handleToggleHero = () => {
      handleSelectHero(isGokuHero ? 'sword_cultivator' : 'goku');
    };

    const handleBossPickedFromWheel = (boss: XianxiaBossConfig) => {
      unlockDuelAudio();
      if (arenaSoundEnabledRef.current) {
        playUiClick();
      }
      setBossCategory(boss.category);
      setSelectedBossId(boss.id);
    };

    const wordSourceModal =
      sourceModalOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="duel-source-modal-title"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setSourceModalOpen(false);
              }}
              className="source-modal-backdrop fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-4"
            >
              <div className="source-modal-shell flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden">
                <header className="flex items-center justify-between gap-2 border-b-2 border-[#22120B] bg-gradient-to-b from-[#5A3926] to-[#3B2418] px-4 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border-2 border-[#22120B] bg-gradient-to-b from-[#FBE08C] to-[#C98524] text-[#2C1A0E]">
                      <BookOpen className="h-4 w-4" />
                    </span>
                    <h2
                      id="duel-source-modal-title"
                      className="text-sm font-black tracking-wide text-[#FFE9B3] uppercase"
                    >
                      {duelFormat === 'endless'
                        ? 'Chọn kho từ Vô Tận (4 kho)'
                        : 'Chọn nguồn từ Đấu Chuẩn'}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSourceModalOpen(false)}
                    aria-label="Đóng chọn nguồn từ"
                    className="pixel-btn-cream flex h-8 w-8 shrink-0 items-center justify-center p-0"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </header>

                <div className="overflow-y-auto p-3.5 sm:p-4">
                  <div className="vintage-parchment-card space-y-3 p-3.5 sm:p-4">
                    {duelFormat === 'endless' ? (
                      <>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[#3B2616]">
                            Quét sạch 100% kho từ để hạ Boss
                          </span>
                          <span className="font-mono font-bold text-[#9A3C1E] tabular-nums">
                            HP Boss: {activeEndlessPool.length.toLocaleString('vi-VN')} từ
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {ENDLESS_POOL_OPTIONS.map((poolOpt) => {
                            const isSelected = endlessPoolType === poolOpt.id;
                            const poolCount = endlessPools[poolOpt.id].length;
                            return (
                              <button
                                key={poolOpt.id}
                                type="button"
                                onPointerDown={() => unlockDuelAudio()}
                                onClick={() => {
                                  unlockDuelAudio();
                                  if (arenaSoundEnabledRef.current) playUiClick();
                                  setEndlessPoolType(poolOpt.id);
                                  if (poolOpt.id !== 'learned_full') {
                                    setSourceModalOpen(false);
                                  }
                                }}
                                aria-pressed={isSelected}
                                className={`flex flex-col justify-between gap-1.5 p-3 text-left active:scale-[0.98] ${
                                  isSelected ? 'pixel-subcard-active' : 'pixel-subcard'
                                }`}
                              >
                                <div className="relative z-[2] flex items-start justify-between gap-1.5">
                                  <p className="font-vintage text-[13px] leading-snug font-bold text-[#2B1B12]">
                                    {poolOpt.label}
                                  </p>
                                  <span
                                    className={`pixel-badge min-w-[34px] shrink-0 font-mono tabular-nums ${
                                      isSelected
                                        ? '!border-[#8A531E] !bg-[#F8C958] !text-[#2B1B12]'
                                        : '!border-[#B99D77] !bg-[#EFE3CA] !text-[#6B4A28]'
                                    }`}
                                  >
                                    {poolCount}
                                  </span>
                                </div>
                                <p className="relative z-[2] text-[11px] leading-snug text-[#5B4028]">
                                  {poolOpt.shortDesc}
                                </p>
                              </button>
                            );
                          })}
                        </div>

                        {endlessPoolType === 'learned_full' && (
                          <div className="space-y-2 border-t border-dashed border-[#C6AF8B] pt-3">
                            <p className="text-[11.5px] font-bold text-[#4F351F]">
                              Phạm vi từ đã học:
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setLearnedScope('b2_plus');
                                  setSourceModalOpen(false);
                                }}
                                className={`px-2.5 py-2 text-[11.5px] whitespace-nowrap ${
                                  learnedScope === 'b2_plus'
                                    ? 'pixel-btn-gold'
                                    : 'pixel-btn-cream'
                                }`}
                              >
                                <span>Pro (B2+)</span>
                                <span className="font-mono tabular-nums">
                                  · {learnedB2PlusOrdered.length}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setLearnedScope('all');
                                  setSourceModalOpen(false);
                                }}
                                className={`px-2.5 py-2 text-[11.5px] whitespace-nowrap ${
                                  learnedScope === 'all'
                                    ? 'pixel-btn-gold'
                                    : 'pixel-btn-cream'
                                }`}
                              >
                                <span>Tất cả (B1–C2)</span>
                                <span className="font-mono tabular-nums">
                                  · {learnedAllOrdered.length}
                                </span>
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        {sourceMode === 'learned_sequential' &&
                          activeLearnedOrdered.length > 0 && (
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-[#3B2616]">
                                Chọn nguồn từ ra đề
                              </span>
                              <span className="font-mono font-semibold text-[#664B32] tabular-nums">
                                Tuần tự #{activeLearnedCursor}/{activeLearnedOrdered.length}
                              </span>
                            </div>
                          )}

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={() => setSourceMode('learned_sequential')}
                            aria-pressed={sourceMode === 'learned_sequential'}
                            className={`flex items-center justify-between gap-2 p-3 text-left active:scale-[0.98] ${
                              sourceMode === 'learned_sequential'
                                ? 'pixel-subcard-active'
                                : 'pixel-subcard'
                            }`}
                          >
                            <div className="relative z-[2] min-w-0">
                              <p className="font-vintage text-[13px] leading-tight font-bold text-[#2B1B12]">
                                Ôn Tuần Tự Đã Học
                              </p>
                              <p className="mt-0.5 text-[11px] leading-snug text-[#5C412A]">
                                Ưu tiên từ hay sai, duyệt nối tiếp
                              </p>
                            </div>
                            <span
                              className={`pixel-badge relative z-[2] min-w-[34px] shrink-0 font-mono tabular-nums ${
                                sourceMode === 'learned_sequential'
                                  ? '!border-[#8A531E] !bg-[#F8C958] !text-[#2B1B12]'
                                  : '!border-[#B99D77] !bg-[#EFE3CA] !text-[#5C412A]'
                              }`}
                            >
                              {activeLearnedOrdered.length}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setSourceMode('direct_challenge')}
                            aria-pressed={sourceMode === 'direct_challenge'}
                            className={`flex items-center justify-between gap-2 p-3 text-left active:scale-[0.98] ${
                              sourceMode === 'direct_challenge'
                                ? 'pixel-subcard-active'
                                : 'pixel-subcard'
                            }`}
                          >
                            <div className="relative z-[2] min-w-0">
                              <p className="font-vintage text-[13px] leading-tight font-bold text-[#2B1B12]">
                                Thử Thách Nhảy Thẳng
                              </p>
                              <p className="mt-0.5 text-[11px] leading-snug text-[#5C412A]">
                                Đánh ngay từ kho C1–C2 / Idiom
                              </p>
                            </div>
                            <span
                              className={`pixel-badge relative z-[2] min-w-[34px] shrink-0 font-mono tabular-nums ${
                                sourceMode === 'direct_challenge'
                                  ? '!border-[#8A531E] !bg-[#F8C958] !text-[#2B1B12]'
                                  : '!border-[#B99D77] !bg-[#EFE3CA] !text-[#5C412A]'
                              }`}
                            >
                              {activeDirectPool.length}
                            </span>
                          </button>
                        </div>

                        {sourceMode === 'learned_sequential' ? (
                          <div className="grid grid-cols-1 gap-2 border-t border-dashed border-[#C6AF8B] pt-3 sm:grid-cols-2">
                            <button
                              type="button"
                              onClick={() => {
                                setLearnedScope('b2_plus');
                                setSourceModalOpen(false);
                              }}
                              aria-pressed={learnedScope === 'b2_plus'}
                              className={`px-3 py-2 text-[12px] whitespace-nowrap ${
                                learnedScope === 'b2_plus'
                                  ? 'pixel-btn-gold'
                                  : 'pixel-btn-cream'
                              }`}
                            >
                              <span>
                                Pro (B2+) đã học ·{' '}
                                <span className="font-mono tabular-nums">
                                  {learnedB2PlusOrdered.length}
                                </span>
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setLearnedScope('all');
                                setSourceModalOpen(false);
                              }}
                              aria-pressed={learnedScope === 'all'}
                              className={`px-3 py-2 text-[12px] whitespace-nowrap ${
                                learnedScope === 'all'
                                  ? 'pixel-btn-gold'
                                  : 'pixel-btn-cream'
                              }`}
                            >
                              <span>
                                Tất cả đã học (B1–C2) ·{' '}
                                <span className="font-mono tabular-nums">
                                  {learnedAllOrdered.length}
                                </span>
                              </span>
                            </button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 gap-2 border-t border-dashed border-[#C6AF8B] pt-3 sm:grid-cols-3">
                            {DIRECT_PACK_OPTIONS.map((pack) => {
                              const active = directPack === pack.id;
                              const count = directPackPools[pack.id].length;
                              return (
                                <button
                                  key={pack.id}
                                  type="button"
                                  onClick={() => {
                                    setDirectPack(pack.id);
                                    setSourceModalOpen(false);
                                  }}
                                  className={`flex flex-col justify-between p-2.5 text-left active:scale-[0.98] ${
                                    active ? 'pixel-subcard-active' : 'pixel-subcard'
                                  }`}
                                >
                                  <div className="relative z-[2] flex items-center justify-between gap-2">
                                    <span className="font-vintage text-xs font-bold text-[#2B1B12]">
                                      {pack.label}
                                    </span>
                                    <span className="font-mono text-[11px] font-bold text-[#8B4D18] tabular-nums">
                                      {count}
                                    </span>
                                  </div>
                                  <span className="relative z-[2] mt-1 text-[10.5px] leading-snug text-[#5C412A]">
                                    {pack.shortDesc}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}

                    <div className="flex justify-end border-t border-[#D6C19D] pt-2.5">
                      <button
                        type="button"
                        onClick={() => setSourceModalOpen(false)}
                        className="pixel-btn-gold px-4 py-1.5 text-xs font-extrabold"
                      >
                        Xong
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null;

    const setupContent = (
      <div
        className={
          isImmersive
            ? 'mx-auto w-full max-w-5xl space-y-2.5 pb-4'
            : 'animate-glass-enter space-y-2.5 pb-20 sm:pb-6'
        }
      >
        {/* BAND 1: COMPACT HEADER & 5 UTILITY BUTTONS */}
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={handleBackToTab3}
                className="pixel-btn-wood px-2.5 py-1.5 text-[11.5px] whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Quay lại</span>
              </button>
            )}
            <h1 className="font-vintage text-xl font-bold tracking-tight text-[#F6E8D5] drop-shadow-[0_2px_4px_rgba(10,5,1,0.6)] sm:text-2xl">
              Đấu Trường 2D
            </h1>
            <span className="vintage-ticket-badge tabular-nums">
              {defeatedBossCount}/{XIANXIA_BOSSES.length} Boss
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowRules((v) => !v)}
              aria-expanded={showRules}
              className={`px-2.5 py-1 text-[11px] whitespace-nowrap ${
                showRules ? 'pixel-btn-gold' : 'pixel-btn-wood'
              }`}
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Luật đấu</span>
            </button>
            {renderDisplayControls(true)}
          </div>
        </header>

        {/* Live speaker diagnostic banner */}
        {audioDiagBanner && (
          <div
            role="status"
            aria-live="polite"
            className={`animate-glass-enter flex items-center justify-between gap-2 rounded-[4px] border-2 px-3 py-1.5 text-xs font-semibold ${
              audioDiagBanner.isError
                ? 'border-[#8C281A] bg-[#F7DDD5] text-[#6B1D12]'
                : 'border-[#355A2B] bg-[#DCEBD8] text-[#1F3A18]'
            }`}
          >
            <span className="truncate font-mono text-[11px]">{audioDiagBanner.text}</span>
            <button
              type="button"
              onClick={() => setAudioDiagBanner(null)}
              className="shrink-0 text-[11px] underline opacity-80 hover:opacity-100"
            >
              Đóng
            </button>
          </div>
        )}

        {/* Collapsible rules */}
        {showRules && (
          <div className="pixel-subcard animate-glass-enter flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs text-[#4F3722]">
            <p className="relative z-[2] leading-relaxed">
              Thuần kỹ năng — 11 Boss mở sẵn, không ảnh hưởng lịch FSRS-6. Trả lời dưới{' '}
              <strong className="font-mono text-[#A33D20]">1.8s</strong> kích{' '}
              <strong>Thuấn Sát (150%)</strong>; chuỗi{' '}
              <strong className="font-mono text-[#9B6318]">x3 / x5 / x10</strong> khai mở Thần Thông.
            </p>
            <button
              type="button"
              onClick={() => setShowRules(false)}
              className="relative z-[2] text-xs font-semibold text-[#A33D20] hover:underline"
            >
              Ẩn
            </button>
          </div>
        )}

        {/* SINGLE COMPACT "ĐÀI XUẤT CHIẾN" PARCHMENT CARD */}
        <section className="vintage-parchment-card relative p-3 sm:p-4">
          {/* Peeking Pixel Cat Accent (desktop/tablet top-right, unobtrusive) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-7 right-3 z-20 hidden sm:block"
          >
            <PixelCatMascot
              variant="cheer"
              size={48}
              className="drop-shadow-[0_3px_0_rgba(26,14,8,0.5)]"
            />
          </div>

          <div className="space-y-3">
            {/* BAND 2: CENTER ARENA — HERO vs BOSS */}
            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_auto_1fr] sm:gap-3">
              {/* Left Card: Hero */}
              <div
                role="button"
                tabIndex={0}
                onPointerDown={() => unlockDuelAudio()}
                onClick={handleToggleHero}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleToggleHero();
                  }
                }}
                aria-label={`Đổi nhân vật xuất chiến. Đang chọn ${isGokuHero ? 'Son Goku' : 'Cổ Nguyệt Phương Nguyên'}`}
                className="pixel-subcard-active flex cursor-pointer flex-col justify-between gap-2.5 p-3 text-left transition-transform active:scale-[0.99]"
              >
                <div
                  key={heroId}
                  className="hero-swap-anim relative z-[2] flex items-center gap-3"
                >
                  <HeroPortraitInk
                    heroId={heroId}
                    className="h-14 w-14 shrink-0 sm:h-16 sm:w-16"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="pixel-badge !border-[#355A2B] !bg-[#DCEBD8] !text-[#1F3A18]">
                        Nhân vật
                      </span>
                      <span
                        aria-hidden="true"
                        className="inline-flex items-center gap-1"
                      >
                        <span
                          className={`h-2 w-2 rounded-[2px] border border-[#2A1810] ${
                            !isGokuHero ? 'bg-[#D98A28]' : 'bg-[#D5C3A2]'
                          }`}
                        />
                        <span
                          className={`h-2 w-2 rounded-[2px] border border-[#2A1810] ${
                            isGokuHero ? 'bg-[#D98A28]' : 'bg-[#D5C3A2]'
                          }`}
                        />
                      </span>
                      <span className="font-mono text-[10px] font-bold text-[#6E5038] tabular-nums">
                        {isGokuHero ? '2/2' : '1/2'}
                      </span>
                    </div>
                    <h2 className="font-vintage truncate text-[15.5px] leading-tight font-bold text-[#2B1B12] sm:text-[17px]">
                      {isGokuHero ? 'Son Goku' : 'Cổ Nguyệt Phương Nguyên'}
                    </h2>
                    <p className="truncate text-[11px] font-medium text-[#5C412A]">
                      {isGokuHero
                        ? '8 Dạng Biến Hình · 24 Chiêu Thức'
                        : '9 Cảnh Giới · 27 Sát Chiêu Cổ Trùng'}
                    </p>
                  </div>
                </div>

                <div className="relative z-[2] flex items-center justify-between gap-2 border-t border-[#C6AF8B]/70 pt-2">
                  <span className="font-mono text-[10.5px] font-semibold text-[#6B5038]">
                    {isGokuHero ? 'Biến hình theo Combo' : 'Ngự Kiếm · Thần Lôi'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleHero();
                    }}
                    className="pixel-btn-cream shrink-0 px-2.5 py-1 text-[11.5px] font-bold whitespace-nowrap"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    <span>Đổi nhân vật</span>
                  </button>
                </div>
              </div>

              {/* Center Badge: 3D Brass VS Crest */}
              <div className="flex items-center justify-center py-0.5 sm:py-0">
                <div
                  aria-hidden="true"
                  className="duel-vs-shield flex h-10 w-10 items-center justify-center font-mono text-sm font-black tracking-tight sm:h-12 sm:w-12 sm:text-base"
                >
                  VS
                </div>
              </div>

              {/* Right Card: Boss Target (opens BossWheelModal) */}
              <div
                role="button"
                tabIndex={0}
                onPointerDown={() => unlockDuelAudio()}
                onClick={() => {
                  unlockDuelAudio();
                  if (arenaSoundEnabledRef.current) playUiClick();
                  setBossWheelOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setBossWheelOpen(true);
                  }
                }}
                aria-label={`Đổi Boss. Đang chọn ${activeBoss.name} (${activeBoss.realm})`}
                className="pixel-subcard-active flex cursor-pointer flex-col justify-between gap-2.5 !border-[#8C281A] p-3 text-left transition-transform active:scale-[0.99]"
              >
                <div className="relative z-[2] flex items-center gap-3">
                  <BossInkEmblem
                    bossId={activeBoss.id}
                    className="h-14 w-14 shrink-0 sm:h-16 sm:w-16"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="pixel-badge font-bold uppercase"
                        style={{
                          borderColor: activeBossInk,
                          backgroundColor: '#F7EDD6',
                          color: activeBossInk,
                        }}
                      >
                        {activeBoss.realm}
                      </span>
                      {isActiveBossDefeated && (
                        <XianxiaRectStamp
                          label="Đã hạ"
                          tone="sage"
                          className="xianxia-seal-stamp"
                        />
                      )}
                      {isActiveBossSupreme && !isActiveBossDefeated && (
                        <XianxiaRectStamp label="Tối thượng" tone="vermilion" />
                      )}
                    </div>
                    <h2 className="font-vintage truncate text-[15.5px] leading-tight font-bold text-[#2B1B12] sm:text-[17px]">
                      {activeBoss.name}
                    </h2>
                    <p className="truncate font-mono text-[10.5px] font-semibold text-[#5C412A] tabular-nums">
                      {duelFormat === 'endless'
                        ? `Vô Tận • ${activeBoss.cadenceLabel} • DMG ${activeBoss.bossDamage} • HP ${activeEndlessPool.length.toLocaleString('vi-VN')} • Chuẩn ${Math.round(activeBoss.accuracy * 100)}%`
                        : `${activeBoss.questionCount} câu • ${activeBoss.cadenceLabel} • DMG ${activeBoss.bossDamage} • HP ${activeBoss.maxBotHp} • Chuẩn ${Math.round(activeBoss.accuracy * 100)}%`}
                    </p>
                  </div>
                </div>

                <div className="relative z-[2] flex items-center justify-between gap-2 border-t border-[#C6AF8B]/70 pt-2">
                  <span className="font-mono text-[10.5px] font-bold text-[#6E5038] tabular-nums">
                    Cấp {activeBoss.order}/{XIANXIA_BOSSES.length}
                    {activeBossRecord && activeBossRecord.bestAccuracy > 0
                      ? ` · RL ${activeBossRecord.bestAccuracy}%`
                      : ''}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      unlockDuelAudio();
                      if (arenaSoundEnabledRef.current) playUiClick();
                      setBossWheelOpen(true);
                    }}
                    className="pixel-btn-gold shrink-0 px-2.5 py-1 text-[11.5px] font-extrabold whitespace-nowrap"
                  >
                    <span aria-hidden="true">🎡</span>
                    <span>Đổi Boss (11 cấp)</span>
                  </button>
                </div>
              </div>
            </div>

            {/* BAND 3: COMPACT 3-CONTROL SETUP BAR */}
            <div className="grid grid-cols-1 gap-2.5 border-t border-dashed border-[#C6AF8B] pt-3 md:grid-cols-3">
              {/* Group 1: Thể thức */}
              <div className="space-y-1">
                <span className="block text-[10.5px] font-extrabold tracking-[0.04em] text-[#5C412A] uppercase">
                  Thể thức
                </span>
                <div className="pixel-segmented !grid w-full grid-cols-2 !gap-1 !p-1">
                  <button
                    type="button"
                    onPointerDown={() => unlockDuelAudio()}
                    onClick={() => {
                      unlockDuelAudio();
                      if (arenaSoundEnabledRef.current) playUiClick();
                      setDuelFormat('standard');
                    }}
                    aria-pressed={duelFormat === 'standard'}
                    className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11.5px] font-bold whitespace-nowrap ${
                      duelFormat === 'standard'
                        ? 'pixel-btn-gold'
                        : 'pixel-segmented-item'
                    }`}
                  >
                    <XianxiaCrossedSwordsIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>Đấu Chuẩn</span>
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => unlockDuelAudio()}
                    onClick={() => {
                      unlockDuelAudio();
                      if (arenaSoundEnabledRef.current) playUiClick();
                      setDuelFormat('endless');
                    }}
                    aria-pressed={duelFormat === 'endless'}
                    className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11.5px] font-bold whitespace-nowrap ${
                      duelFormat === 'endless'
                        ? 'pixel-btn-gold'
                        : 'pixel-segmented-item'
                    }`}
                  >
                    <XianxiaInfinityIcon className="h-3 w-4 shrink-0" />
                    <span>Vô Tận</span>
                  </button>
                </div>
                <p className="truncate text-[10.5px] text-[#7A593C]">
                  {duelFormat === 'endless'
                    ? 'Đúng -1 HP · Hồi +4/+7 HP quét sạch kho'
                    : 'Trận nhanh theo số câu cố định của Boss'}
                </p>
              </div>

              {/* Group 2: Chiều hỏi */}
              <div className="space-y-1">
                <span className="block text-[10.5px] font-extrabold tracking-[0.04em] text-[#5C412A] uppercase">
                  Chiều hỏi
                </span>
                <div className="pixel-segmented !grid w-full grid-cols-3 !gap-1 !p-1">
                  {DIRECTION_OPTIONS.map((opt) => {
                    const active = directionMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDirectionMode(opt.id)}
                        aria-pressed={active}
                        className={`px-1.5 py-1.5 text-[11px] font-bold whitespace-nowrap ${
                          active ? 'pixel-btn-gold' : 'pixel-segmented-item'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <p className="truncate text-[10.5px] text-[#7A593C]">
                  Phản xạ nghĩa Anh – Việt hoặc xen kẽ
                </p>
              </div>

              {/* Group 3: Nguồn từ (Compact Trigger -> Word Source Modal) */}
              <div className="space-y-1">
                <span className="block text-[10.5px] font-extrabold tracking-[0.04em] text-[#5C412A] uppercase">
                  Nguồn từ
                </span>
                <button
                  type="button"
                  onPointerDown={() => unlockDuelAudio()}
                  onClick={() => {
                    unlockDuelAudio();
                    if (arenaSoundEnabledRef.current) playUiClick();
                    setSourceModalOpen(true);
                  }}
                  className="pixel-control flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[12px] font-bold text-[#2B1B12]"
                >
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#8A531E]" />
                    <span className="truncate tabular-nums">{sourceSummaryLabel}</span>
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-[#6B4A28]" />
                </button>
                <p className="truncate text-[10.5px] text-[#7A593C]">
                  Chạm để đổi kho từ vựng &amp; phạm vi CEFR
                </p>
              </div>
            </div>

            {/* Saved Endless Marathon Resume Banner */}
            {duelFormat === 'endless' &&
              savedEndless &&
              (() => {
                const savedBoss = getXianxiaBossById(savedEndless.bossId);
                const savedCleared = Math.max(
                  0,
                  savedEndless.totalPoolCount -
                    savedEndless.remainingWordIds.length,
                );
                const savedPoolLabel =
                  ENDLESS_POOL_OPTIONS.find(
                    (p) => p.id === savedEndless.poolType,
                  )?.label ?? 'Kho Vô Tận';
                return (
                  <div className="pixel-subcard-active animate-glass-enter flex flex-col gap-2.5 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative z-[2] min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-[#7D351A]">
                        <Save className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Trận Vô Tận đang dở: Đã quét{' '}
                          <span className="font-mono tabular-nums">
                            {savedCleared}/{savedEndless.totalPoolCount}
                          </span>{' '}
                          từ vs {savedBoss.name}
                        </span>
                      </div>
                      <p className="truncate font-mono text-[10.5px] text-[#593922] tabular-nums">
                        {savedPoolLabel} ·{' '}
                        {savedEndless.heroId === 'goku'
                          ? 'Son Goku'
                          : 'Cổ Nguyệt Phương Nguyên'}{' '}
                        · HP {savedEndless.playerHp}/{MAX_PLAYER_HP} · Combo{' '}
                        {savedEndless.combo}x
                      </p>
                    </div>
                    <div className="relative z-[2] flex shrink-0 flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onPointerDown={() => unlockDuelAudio()}
                        onClick={() => {
                          unlockDuelAudio();
                          if (arenaSoundEnabledRef.current) playUiClick();
                          resumeEndlessMatch();
                        }}
                        className="pixel-btn-gold px-3 py-1.5 text-xs whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Đánh tiếp ngay</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          clearEndlessSave();
                          setSavedEndless(null);
                        }}
                        className="pixel-btn-cream px-2.5 py-1.5 text-xs text-[#8A3122] whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Xóa</span>
                      </button>
                    </div>
                  </div>
                );
              })()}

            {/* Low-word warning if active pool is below minimum */}
            {!canStartMatch && (
              <div className="pixel-subcard flex flex-col gap-2 !border-[#8A531E] !bg-[#FBE9B7] px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="relative z-[2] text-xs text-[#3A2213]">
                  Cần tối thiểu{' '}
                  <strong className="font-mono">{MIN_ELIGIBLE_WORDS} từ</strong>{' '}
                  (hiện{' '}
                  <strong className="font-mono tabular-nums">
                    {activePoolCount}/{MIN_ELIGIBLE_WORDS}
                  </strong>
                  ). Đổi kho từ hoặc học thêm từ mới để khai chiến.
                </p>
                <div className="relative z-[2] flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (duelFormat === 'endless') {
                        setEndlessPoolType('c1_plus');
                      } else {
                        setSourceMode('direct_challenge');
                      }
                    }}
                    className="pixel-btn-gold px-2.5 py-1 text-[11.5px] whitespace-nowrap"
                  >
                    {duelFormat === 'endless' ? 'Chọn Full Kho C1+' : 'Nhảy thẳng C1–C2'}
                  </button>
                  <button
                    type="button"
                    onClick={handleNavigateLearn}
                    className="pixel-btn-cream px-2.5 py-1 text-[11.5px] whitespace-nowrap"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Học mới</span>
                  </button>
                </div>
              </div>
            )}

            {/* BAND 4: PROMINENT LAUNCH BAR */}
            <footer className="sticky bottom-2 z-20 flex flex-col gap-2.5 rounded-[5px] border-2 border-[#3B2418] bg-[#F4E6C8]/95 px-3.5 py-2.5 shadow-[inset_0_1.5px_0_rgba(255,255,255,0.72),0_4px_12px_rgba(20,10,4,0.28)] backdrop-blur-xs sm:static sm:flex-row sm:items-center sm:justify-between sm:bg-[#EFE0BF] sm:shadow-[inset_0_1.5px_0_rgba(255,255,255,0.6)]">
              <div className="min-w-0 space-y-0.5">
                <p className="truncate text-xs font-extrabold text-[#2B1B12]">
                  Đối thủ:{' '}
                  <span style={{ color: activeBossInk }}>{activeBoss.name}</span>{' '}
                  <span className="font-mono font-bold text-[#6E5038] tabular-nums">
                    • {activePoolCount.toLocaleString('vi-VN')} từ sẵn sàng
                  </span>
                </p>
                <p className="truncate font-mono text-[10.5px] text-[#664B32] tabular-nums">
                  {duelFormat === 'endless'
                    ? `Vô Tận • +1 XP / 2 từ (+50 quét sạch) • ${activeBoss.cadenceLabel}`
                    : `${activeBoss.questionCount} câu • ${activeBoss.cadenceLabel} • +20 XP xong / +15 XP thắng`}
                </p>
              </div>

              <button
                type="button"
                disabled={!canStartMatch}
                onPointerDown={() => unlockDuelAudio()}
                onClick={() => {
                  unlockDuelAudio();
                  if (arenaSoundEnabledRef.current) {
                    playUiClick();
                  }
                  startMatch();
                }}
                className="pixel-btn-crimson w-full shrink-0 px-7 py-2.5 font-vintage text-[15px] tracking-wide disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
              >
                <Swords className="h-4 w-4 shrink-0" />
                <span>
                  {duelFormat === 'endless' ? 'Khai Chiến Vô Tận' : 'Khai Chiến'}
                </span>
              </button>
            </footer>
          </div>
        </section>

        {/* Radial Boss Wheel Modal (11 Bosses / 2 Branches) */}
        <BossWheelModal
          isOpen={bossWheelOpen}
          bosses={XIANXIA_BOSSES}
          selectedBossId={selectedBossId}
          bossRecords={bossRecords}
          duelFormat={duelFormat}
          endlessPoolCount={activeEndlessPool.length}
          onSelectBoss={handleBossPickedFromWheel}
          onClose={() => setBossWheelOpen(false)}
        />

        {/* Compact Word Source Modal */}
        {wordSourceModal}
      </div>
    );

    return renderImmersivePortal(setupContent, true);
  }

  // =========================================================================
  // VIEW 2: ACTIVE 2D CULTIVATION DUEL (PORTRAIT SINGLE-FRAME + WIDE LANDSCAPE)
  // =========================================================================
  if (phase === 'playing' && activeQuestion) {
    const isEnPrompt = activeQuestion.direction === 'en_to_vi';
    const isEndlessMatch = activeMatchFormat === 'endless';
    const endlessClearedCount = isEndlessMatch
      ? Math.max(0, totalPoolCount - remainingWordIds.length)
      : 0;
    const endlessWrongUniqueCount = isEndlessMatch
      ? Object.values(wrongWordsStats).filter((cnt) => cnt > 0).length
      : 0;
    const chargePct = isPaused ? 0 : Math.round(bossAttackProgress * 100);
    const activeComboTitle = getActiveComboTierName(combo);

    const renderAnswerOption = (
      opt: DuelOption,
      idx: number,
      density: 'landscape-compact' | 'landscape-roomy' | 'portrait',
    ) => {
      const isSelected = selectedOptionId === opt.id;
      const revealState = selectedOptionId !== null;
      let stateClasses =
        'border-[#967754] bg-[#FCF7EC] text-[#2C1A0E] shadow-[inset_0_2px_0_#FFFFFF,0_3px_0_#CDB593] hover:border-[#8A531E] hover:bg-[#FFFDF7]';

      if (revealState) {
        if (opt.isCorrect) {
          stateClasses =
            'border-[#355A2B] bg-[#DCEBD8] text-[#1F3A18] shadow-[0_3px_0_#284621]';
        } else if (isSelected) {
          stateClasses =
            'border-[#8C281A] bg-[#F5DFD8] text-[#6B1D13] shadow-[0_3px_0_#5C1D0D]';
        } else {
          stateClasses =
            'opacity-55 border-[#C9AA7F] bg-[#EAD7B6] text-[#7A573B] shadow-[0_2px_0_#CDB593]';
        }
      }

      const isCompact = density === 'landscape-compact';
      const isPortrait = density === 'portrait';

      return (
        <button
          key={`${activeQuestion.uid}-${opt.id}`}
          type="button"
          disabled={revealState || battleStatus !== 'playing' || isPaused}
          onPointerDown={() => unlockDuelAudio()}
          onClick={() => {
            unlockDuelAudio();
            handleSelectOption(opt);
          }}
          className={`tactile-press touch-manipulation select-none flex w-full items-center text-left rounded-[3px] border-2 transition-colors ${
            isCompact
              ? 'h-full min-h-[48px] gap-2 px-2.5 py-1.5'
              : isPortrait
                ? 'h-full min-h-[58px] gap-2 px-3 py-2 sm:min-h-[66px] sm:gap-3 sm:px-4 sm:py-2.5'
                : 'h-full min-h-[58px] gap-2.5 px-3.5 py-2.5'
          } ${stateClasses}`}
        >
          <span
            className={`flex shrink-0 items-center justify-center rounded-[2px] border-2 font-mono font-extrabold ${
              isCompact
                ? 'h-6 w-6 text-[11px]'
                : 'h-6 w-6 text-[11px] sm:h-7 sm:w-7 sm:text-xs'
            } ${
              revealState && opt.isCorrect
                ? 'border-[#284621] bg-[#355A2B] text-[#FFF6E5]'
                : revealState && isSelected
                  ? 'border-[#5C1D0D] bg-[#B53D1F] text-[#FFF6E5]'
                  : 'border-[#967754] bg-[#E5D3B3] text-[#4E321D]'
            }`}
          >
            {OPTION_KEYS[idx]}
          </span>
          <span
            className={`flex-1 font-bold leading-snug line-clamp-3 ${
              isCompact
                ? 'text-xs'
                : isPortrait
                  ? 'text-[13px] sm:text-sm'
                  : 'text-sm'
            }`}
          >
            {opt.label}
          </span>
          {revealState && opt.isCorrect && (
            <CheckCircle2
              className={`shrink-0 text-emerald-600 dark:text-emerald-400 ${
                isCompact ? 'h-4 w-4' : 'h-4 w-4 sm:h-5 sm:w-5'
              }`}
            />
          )}
          {revealState && isSelected && !opt.isCorrect && (
            <XCircle
              className={`shrink-0 text-rose-600 dark:text-rose-400 ${
                isCompact ? 'h-4 w-4' : 'h-4 w-4 sm:h-5 sm:w-5'
              }`}
            />
          )}
        </button>
      );
    };

    const botCadenceBar = (
      <div className="flex shrink-0 items-center gap-2 px-1">
        <span
          className={`font-mono text-[10px] font-bold whitespace-nowrap transition-colors ${
            isPaused
              ? 'text-amber-600 dark:text-amber-300'
              : bossGlanceNotice
                ? 'text-emerald-600 dark:text-emerald-400'
                : chargePct >= 75
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {isPaused
            ? 'Đang tạm dừng...'
            : bossGlanceNotice
              ? 'Né đòn thành công!'
              : skillBannerText
                ? skillBannerText
                : 'Tụ Khí Boss'}
        </span>
        <div className="h-2.5 flex-1 overflow-hidden rounded-[2px] border-2 border-[#2A1810] bg-[#3B2418] p-[1px]">
          <div
            className={`h-full w-full origin-left rounded-[1px] transition-transform duration-75 ${
              chargePct >= 75
                ? 'bg-gradient-to-r from-[#E0633F] to-[#B53D1F]'
                : chargePct >= 45
                  ? 'bg-gradient-to-r from-[#E59824] to-[#D96A20]'
                  : 'bg-gradient-to-r from-[#F8C958] to-[#D98A28]'
            }`}
            style={{
              transform: `scaleX(${Math.max(0.02, isPaused ? 0 : bossAttackProgress)})`,
            }}
          />
        </div>
        <span className="font-mono text-[10px] font-bold text-slate-500 tabular-nums dark:text-slate-400">
          {isEndlessMatch
            ? `${endlessClearedCount}/${totalPoolCount}`
            : `${Math.min(questionIndex + 1, questions.length)}/${questions.length}`}
        </span>
      </div>
    );

    const battleTopBar = (
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
          <Swords
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: activeBoss.themeColor }}
          />
          <span className="truncate">{activeBoss.name}</span>
          {isEndlessMatch ? (
            <span className="pixel-badge shrink-0 !border-[#355A2B] !bg-[#DCEBD8] font-mono whitespace-nowrap tabular-nums !text-[#1F3A18]">
              <span>Đã quét: {endlessClearedCount}/{totalPoolCount} từ</span>
              {endlessWrongUniqueCount > 0 && (
                <span className="text-[#8C281A]">
                  · Sai {endlessWrongUniqueCount}
                </span>
              )}
            </span>
          ) : (
            <>
              <span className="hidden text-slate-400 sm:inline">·</span>
              <span className="hidden truncate font-mono text-slate-500 sm:inline dark:text-slate-400">
                {activeBoss.realm} ({activeBoss.cadenceLabel})
              </span>
            </>
          )}
          {heroId === 'goku' ? (
            <span className="hidden shrink-0 whitespace-nowrap font-mono text-[11px] font-extrabold text-orange-600 md:inline dark:text-amber-300">
              · {GOKU_FORM_META[getGokuForm(combo)].name}
            </span>
          ) : (
            activeComboTitle && (
              <span className="hidden shrink-0 whitespace-nowrap font-mono text-[11px] font-extrabold text-amber-600 md:inline dark:text-amber-300">
                · {activeComboTitle}
              </span>
            )
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {renderDisplayControls(true)}
          {isEndlessMatch && (
            <button
              type="button"
              onClick={handlePauseEndless}
              className="pixel-btn-gold px-2.5 py-1 text-[11px] whitespace-nowrap"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>Tạm dừng</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExitBattle}
            className="pixel-btn-wood px-2.5 py-1 text-[11px] whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Thoát</span>
          </button>
        </div>
      </div>
    );

    const battleAudioDiagBar = audioDiagBanner ? (
      <div
        role="status"
        aria-live="polite"
        className={`flex shrink-0 items-center justify-between gap-2 rounded-[4px] border-2 px-3 py-1 font-mono text-[11px] font-semibold ${
          audioDiagBanner.isError
            ? 'border-[#8C281A] bg-[#F7DDD5] text-[#6B1D12]'
            : 'border-[#355A2B] bg-[#DCEBD8] text-[#1F3A18]'
        }`}
      >
        <span className="truncate">{audioDiagBanner.text}</span>
      </div>
    ) : null;

    const pauseOverlayModal =
      isEndlessMatch && isPaused ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tạm dừng trận Vô Tận"
          className="pixel-modal-backdrop fixed inset-0 z-[110] flex items-center justify-center p-4"
        >
          <div className="pixel-modal animate-glass-enter max-h-[88vh] w-full max-w-sm overflow-y-auto p-5 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[3px] border-2 border-[#8A531E] bg-[#FBE9B7] text-[#8B4F0A]">
              <Pause className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-vintage text-lg font-bold text-[#2C1A0E]">
                Tạm Dừng · Vô Tận
              </h3>
              <p className="font-mono text-xs text-[#6E5038] tabular-nums">
                Đã quét {endlessClearedCount}/{totalPoolCount} từ · Còn{' '}
                {remainingWordIds.length} từ
              </p>
              <p className="font-mono text-[11px] text-[#6E5038] tabular-nums">
                {activeBoss.name} · HP {playerHp}/{MAX_PLAYER_HP} · Combo {combo}x
              </p>
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onPointerDown={() => unlockDuelAudio()}
                onClick={handleResumeFromPause}
                className="pixel-btn-gold w-full px-5 py-3 text-sm"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Tiếp tục đánh</span>
              </button>
              <button
                type="button"
                onPointerDown={() => unlockDuelAudio()}
                onClick={handleSaveAndExitEndless}
                className="pixel-btn-cream w-full px-5 py-2.5 text-sm text-[#1F3A18]"
              >
                <Save className="h-4 w-4" />
                <span>Lưu &amp; Thoát tạm</span>
              </button>
            </div>
          </div>
        </div>
      ) : null;

    const canvasProps: DuelCanvasProps = {
      heroId,
      bossId: activeBoss.id,
      bossName: activeBoss.name,
      bossRealm: activeBoss.realm,
      playerHp,
      maxHp: MAX_PLAYER_HP,
      botHp: isEndlessMatch ? remainingWordIds.length : botHp,
      maxBotHp: isEndlessMatch ? Math.max(1, totalPoolCount) : activeBoss.maxBotHp,
      combo,
      questionIndex: isEndlessMatch
        ? Math.max(0, totalPoolCount - remainingWordIds.length)
        : questionIndex,
      totalQuestions: isEndlessMatch ? Math.max(1, totalPoolCount) : questions.length,
      bossAttackProgress: isPaused ? 0 : bossAttackProgress,
      status: battleStatus,
      lastAction,
      soundEnabled: arenaSoundEnabled,
    };

    // -----------------------------------------------------------------------
    // 2A. FULL-WIDTH LONG WIDESCREEN LANDSCAPE ARENA + BOTTOM BATTLE DECK
    // -----------------------------------------------------------------------
    if (isLandscape) {
      const landscapeContent = (
        <div className="mx-auto flex h-full w-full max-w-6xl min-h-0 flex-col gap-1.5">
          {pauseOverlayModal}
          {battleTopBar}
          {battleAudioDiagBar}

          <div className="min-h-[140px] flex-1 w-full overflow-hidden rounded-[4px] border-2 border-[#2A1810] shadow-[0_5px_0_rgba(20,10,6,0.55)]">
            <DuelCanvas2D {...canvasProps} />
          </div>

          {botCadenceBar}

          <div
            className={`grid shrink-0 grid-cols-12 gap-2 ${
              isCompactLandscapeHeight ? 'h-[120px]' : 'h-[158px]'
            }`}
          >
            <section
              key={activeQuestion.uid}
              className={`vintage-parchment-card animate-glass-enter col-span-4 flex h-full min-h-0 flex-col justify-between ${
                isCompactLandscapeHeight ? 'px-3 py-2' : 'px-4 py-3'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1 font-mono text-[10px] text-[#6E5038]">
                  <span className="truncate font-sans font-bold text-[#2C1A0E]">
                    {isEnPrompt ? 'Anh → Việt' : 'Việt → Anh'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-extrabold ${
                      activeQuestion.cefrTier === 'C2'
                        ? 'text-[#A03B2C]'
                        : activeQuestion.cefrTier === 'C1'
                          ? 'text-[#9E4F19]'
                          : activeQuestion.cefrTier === 'B2'
                            ? 'text-[#8E531A]'
                            : 'text-[#3B5E45]'
                    }`}
                  >
                    {activeQuestion.cefrTier}
                  </span>
                </div>

                {isEnPrompt && (
                  <button
                    type="button"
                    onClick={() =>
                      speakEnglishTerm(
                        activeQuestion.item.term,
                        settings.voice_accent,
                      )
                    }
                    aria-label={`Phát âm ${activeQuestion.item.term}`}
                    className="pixel-btn-cream shrink-0 px-2 py-0.5 text-[10px] text-[#9E4F19] whitespace-nowrap"
                  >
                    <Volume2 className="h-3 w-3" />
                    <span>Nghe</span>
                  </button>
                )}
              </div>

              <div className="my-auto text-center">
                <h2
                  className={`font-vintage font-bold tracking-tight text-[#2C1A0E] ${
                    isCompactLandscapeHeight
                      ? isEnPrompt
                        ? 'line-clamp-2 text-base leading-tight'
                        : 'line-clamp-2 text-xs leading-snug'
                      : isEnPrompt
                        ? 'line-clamp-2 text-xl leading-tight'
                        : 'line-clamp-3 text-sm leading-snug'
                  }`}
                >
                  {isEnPrompt
                    ? activeQuestion.item.term
                    : activeQuestion.item.meaning_vi_core}
                </h2>
                {isEnPrompt && activeQuestion.item.ipa && (
                  <p className="mt-0.5 truncate font-mono text-[10px] text-[#6E5038]">
                    {activeQuestion.item.ipa}
                  </p>
                )}
              </div>

              <div className="text-center font-mono text-[10px] text-[#6E5038]">
                {activeQuestion.item.pos}
              </div>
            </section>

            <div
              role="group"
              aria-label="Chọn đáp án"
              className="col-span-8 grid h-full min-h-0 grid-cols-2 grid-rows-2 gap-1.5 sm:gap-2"
            >
              {currentOptions.map((opt, idx) =>
                renderAnswerOption(
                  opt,
                  idx,
                  isCompactLandscapeHeight
                    ? 'landscape-compact'
                    : 'landscape-roomy',
                ),
              )}
            </div>
          </div>
        </div>
      );

      return renderImmersivePortal(landscapeContent, false);
    }

    // -----------------------------------------------------------------------
    // 2B. SINGLE-FRAME PORTRAIT LAYOUT (EMBEDDED & FULLSCREEN FIT IN 1 SCREEN)
    // -----------------------------------------------------------------------
    const portraitContent = (
      <div
        className={
          isFullscreen
            ? 'mx-auto flex h-full w-full max-w-2xl min-h-0 flex-col gap-2'
            : 'animate-glass-enter mx-auto flex max-w-3xl flex-col gap-2 pb-24'
        }
      >
        {pauseOverlayModal}
        {battleTopBar}
        {battleAudioDiagBar}

        <div
          className={`overflow-hidden rounded-[4px] border-2 border-[#2A1810] shadow-[0_5px_0_rgba(20,10,6,0.55)] ${
            isFullscreen
              ? 'min-h-[165px] max-h-[42dvh] flex-1 w-full'
              : 'h-[158px] w-full sm:h-[205px]'
          }`}
        >
          <DuelCanvas2D {...canvasProps} />
        </div>

        {botCadenceBar}

        <section
          key={activeQuestion.uid}
          className="vintage-parchment-card animate-glass-enter shrink-0 px-4 py-2.5 sm:px-5 sm:py-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[#6E5038]">
              <span className="font-sans font-bold text-[#2C1A0E]">
                {isEnPrompt ? 'Anh → Việt' : 'Việt → Anh'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{activeQuestion.item.pos}</span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-extrabold ${
                  activeQuestion.cefrTier === 'C2'
                    ? 'text-[#A03B2C]'
                    : activeQuestion.cefrTier === 'C1'
                      ? 'text-[#9E4F19]'
                      : activeQuestion.cefrTier === 'B2'
                        ? 'text-[#8E531A]'
                        : 'text-[#3B5E45]'
                }`}
              >
                {activeQuestion.cefrTier}
              </span>
            </div>

            {isEnPrompt && (
              <button
                type="button"
                onClick={() =>
                  speakEnglishTerm(
                    activeQuestion.item.term,
                    settings.voice_accent,
                  )
                }
                aria-label={`Phát âm ${activeQuestion.item.term}`}
                className="pixel-btn-cream px-2.5 py-1 text-[11px] text-[#9E4F19] whitespace-nowrap"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Nghe</span>
              </button>
            )}
          </div>

          <div className="mt-1.5 text-center sm:mt-2">
            <h2
              className={`font-vintage font-bold tracking-tight text-[#2C1A0E] ${
                isEnPrompt
                  ? 'text-xl sm:text-2xl'
                  : 'line-clamp-2 text-base leading-snug sm:text-xl'
              }`}
            >
              {isEnPrompt
                ? activeQuestion.item.term
                : activeQuestion.item.meaning_vi_core}
            </h2>
            {isEnPrompt && activeQuestion.item.ipa && (
              <p className="mt-0.5 font-mono text-[11px] text-[#6E5038]">
                {activeQuestion.item.ipa}
              </p>
            )}
          </div>
        </section>

        <div
          role="group"
          aria-label="Chọn đáp án"
          className={`grid grid-cols-2 grid-rows-2 gap-2 sm:gap-2.5 ${
            isFullscreen ? 'h-[146px] shrink-0 sm:h-[168px]' : ''
          }`}
        >
          {currentOptions.map((opt, idx) =>
            renderAnswerOption(opt, idx, 'portrait'),
          )}
        </div>
      </div>
    );

    return renderImmersivePortal(portraitContent, false);
  }

  // =========================================================================
  // VIEW 3: POST-MATCH SUMMARY SCREEN (STANDARD + ENDLESS MARATHON)
  // =========================================================================
  const isVictory = battleStatus === 'victory';
  const isEndlessSummary = activeMatchFormat === 'endless';
  const endlessClearedCount = isEndlessSummary
    ? Math.max(0, totalPoolCount - remainingWordIds.length)
    : 0;
  const endlessPoolLabel =
    ENDLESS_POOL_OPTIONS.find((p) => p.id === activeEndlessPoolType)?.label ??
    'Kho Vô Tận';

  const summaryContent = (
    <div
      className={
        isImmersive
          ? 'mx-auto w-full max-w-3xl space-y-4 pb-6'
          : 'animate-glass-enter mx-auto max-w-3xl space-y-4 pb-28'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack ? handleBackToTab3 : () => setPhase('setup')}
          className="pixel-btn-wood px-3.5 py-2 text-xs whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{onBack ? 'Quay lại Tab 2' : 'Về Sảnh Đấu Trường'}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden font-mono text-xs text-[#C9B093] tabular-nums sm:inline">
            {isEndlessSummary
              ? `${activeBoss.name} · Vô Tận ${endlessClearedCount}/${totalPoolCount} từ`
              : `${activeBoss.name} (${activeBoss.realm}) · ${questions.length} câu`}
          </span>
          {renderDisplayControls(false)}
        </div>
      </div>

      {audioDiagBanner && (
        <div
          role="status"
          aria-live="polite"
          className={`animate-glass-enter flex items-center justify-between gap-2 rounded-[4px] border-2 px-3.5 py-2 text-xs font-semibold ${
            audioDiagBanner.isError
              ? 'border-[#8C281A] bg-[#F7DDD5] text-[#6B1D12]'
              : 'border-[#355A2B] bg-[#DCEBD8] text-[#1F3A18]'
          }`}
        >
          <span className="truncate font-mono text-[11px]">{audioDiagBanner.text}</span>
          <button
            type="button"
            onClick={() => setAudioDiagBanner(null)}
            className="shrink-0 text-[11px] underline opacity-80 hover:opacity-100"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Main Summary Card */}
      <section className="vintage-parchment-card p-6 text-center space-y-5">
        <div>
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-[3px] border-2 ${
              isVictory
                ? 'border-[#355A2B] bg-[#DCEBD8] text-[#1F3A18]'
                : 'border-[#8C281A] bg-[#F7DDD5] text-[#6B1D12]'
            }`}
          >
            {isVictory ? (
              <Trophy className="h-7 w-7" />
            ) : (
              <Shield className="h-7 w-7" />
            )}
          </div>

          <h2 className="font-vintage mt-3 text-2xl font-bold tracking-tight text-[#2C1A0E]">
            {isEndlessSummary
              ? isVictory
                ? 'QUÉT SẠCH 100% KHO TỪ!'
                : `BẠI TRẬN · ĐÃ QUÉT ${endlessClearedCount}/${totalPoolCount} TỪ`
              : isVictory
                ? `Đã Trảm ${activeBoss.name}!`
                : `${activeBoss.name} đã áp đảo!`}
          </h2>
          <p className="mt-1 font-mono text-xs text-[#6E5038] tabular-nums">
            {isEndlessSummary
              ? `${activeBoss.name} (${activeBoss.realm}) · ${endlessPoolLabel} · Bạn: ${playerHp}/${MAX_PLAYER_HP} HP`
              : `${activeBoss.realm} · Bạn: ${playerHp}/${MAX_PLAYER_HP} HP · Boss: ${botHp}/${activeBoss.maxBotHp} HP${
                  summaryMetrics.fastKillCount > 0
                    ? ` · Thuấn Sát: ${summaryMetrics.fastKillCount}`
                    : ''
                }`}
          </p>
        </div>

        {/* 4 Tabular Metrics */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="pixel-subcard p-3.5">
            <p className="text-[11px] font-semibold text-[#6E5038]">
              {isEndlessSummary ? 'Chính xác / Đã quét' : 'Chính xác'}
            </p>
            <p className="mt-1 font-sans text-xl font-extrabold text-[#2C1A0E] tabular-nums">
              {summaryMetrics.accuracyPct}%
            </p>
            <p className="font-mono text-[11px] text-[#6E5038] tabular-nums">
              {isEndlessSummary
                ? `${endlessClearedCount}/${totalPoolCount} từ`
                : `${summaryMetrics.correctCount}/${summaryMetrics.totalAnswered} câu`}
            </p>
          </div>

          <div className="pixel-subcard p-3.5">
            <p className="text-[11px] font-semibold text-[#6E5038]">
              Combo cao nhất
            </p>
            <p className="mt-1 inline-flex items-center gap-1 font-sans text-xl font-extrabold text-[#B86B2B] tabular-nums">
              <Flame className="h-4 w-4" />
              {maxCombo}x
            </p>
          </div>

          <div className="pixel-subcard p-3.5">
            <p className="text-[11px] font-semibold text-[#6E5038]">
              Tốc độ TB
            </p>
            <p className="mt-1 inline-flex items-center gap-1 font-sans text-xl font-extrabold text-[#8E531A] tabular-nums">
              <Clock className="h-4 w-4" />
              {summaryMetrics.avgSec.toFixed(2)}s
            </p>
            <p className="text-[11px] text-[#6E5038]">
              mỗi câu
            </p>
          </div>

          <div className="pixel-subcard p-3.5">
            <p className="text-[11px] font-semibold text-[#6E5038]">
              XP thưởng
            </p>
            <p className="mt-1 inline-flex items-center gap-1 font-sans text-xl font-extrabold text-[#3B5E45] tabular-nums">
              <Zap className="h-4 w-4" />+{earnedXp}
            </p>
            <p className="text-[10px] text-[#6E5038]">
              {isEndlessSummary
                ? isVictory
                  ? '+1 XP/2 từ · +50 quét sạch'
                  : '+1 XP mỗi 2 từ đã quét'
                : isVictory
                  ? '+20 xong · +15 thắng'
                  : '+20 hoàn thành'}
            </p>
          </div>
        </div>

        {/* 2 Primary Replay CTAs */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onPointerDown={() => unlockDuelAudio()}
            onClick={() => {
              unlockDuelAudio();
              if (arenaSoundEnabledRef.current) {
                playUiClick();
              }
              startMatch(undefined, isEndlessSummary ? 'endless' : 'standard');
            }}
            className="pixel-btn-gold px-6 py-3 text-sm whitespace-nowrap"
          >
            <RefreshCw className="h-4 w-4" />
            <span>{isEndlessSummary ? 'Đánh lại từ đầu' : 'Tái Chiến Boss Này'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="pixel-btn-cream px-5 py-3 text-sm whitespace-nowrap"
          >
            <Swords className="h-4 w-4 text-[#9E4F19]" />
            <span>
              {isEndlessSummary ? 'Về Sảnh chọn Boss / Kho' : 'Chọn Boss Khác'}
            </span>
          </button>
        </div>
      </section>

      {/* Perfect Endless Clear Badge when zero mistakes */}
      {isEndlessSummary && isVictory && summaryMetrics.reviewList.length === 0 && (
        <section className="rounded-[4px] border-2 border-[#355A2B] bg-[#DCEBD8] px-5 py-3.5 text-center text-xs font-bold text-[#1F3A18]">
          Hoàn mỹ 100% — Không bấm sai bất kỳ từ nào trong toàn bộ {totalPoolCount} từ!
        </section>
      )}

      {/* Wrong & Slowest Words Breakdown with Hỏi AI + Opt-in "+ Đưa vào FSRS" */}
      {summaryMetrics.reviewList.length > 0 && (
        <section className="vintage-parchment-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-vintage text-sm font-bold text-[#2C1A0E]">
              {isEndlessSummary
                ? 'Toàn bộ các từ từng bấm sai trong trận'
                : 'Các từ trả lời sai / phản xạ chậm nhất'}
            </h3>
            <span className="font-mono text-xs text-[#6E5038] tabular-nums">
              {isEndlessSummary
                ? `${summaryMetrics.reviewList.length} từ từng sai (xếp theo số lần sai)`
                : `${summaryMetrics.reviewList.length} từ cần chú ý`}
            </span>
          </div>

          <div className="divide-y divide-[#D4BA94]">
            {summaryMetrics.reviewList.map((entry) => {
              const currentState = statesMap[entry.item.item_id];
              const isNewWord =
                !currentState ||
                (currentState.state === 'NEW' && !currentState.inNewDrillQueue);
              const allowOptInFsrs = isEndlessSummary
                ? activeEndlessPoolType !== 'learned_full'
                : activeMatchSourceMode === 'direct_challenge';
              const showAddToFsrs =
                allowOptInFsrs &&
                Boolean(onEnrollWordToFsrs) &&
                (isNewWord || Boolean(enrolledIds[entry.item.item_id]));
              const isAlreadyAdded = Boolean(enrolledIds[entry.item.item_id]);
              const isAdding = enrollingId === entry.item.item_id;

              return (
                <div
                  key={entry.item.item_id}
                  className="flex flex-col gap-2 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-[#2C1A0E]">
                        {entry.item.term}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#9E4F19]">
                        {entry.cefrTier}
                      </span>
                      <span
                        className={`font-mono text-[11px] font-bold tabular-nums ${
                          entry.hadWrong
                            ? 'text-[#A03B2C]'
                            : 'text-[#8E531A]'
                        }`}
                      >
                        {isEndlessSummary
                          ? `Sai ${entry.wrongCount} lần`
                          : `${entry.hadWrong ? 'Trả lời sai' : 'Phản xạ chậm'} · ${(entry.worstLatencyMs / 1000).toFixed(1)}s`}
                      </span>
                    </div>
                    <p className="text-xs text-[#5B402A]">
                      {entry.item.meaning_vi_core}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-center">
                    {showAddToFsrs && (
                      <button
                        type="button"
                        disabled={isAlreadyAdded || isAdding}
                        onClick={() => void handleManualEnrollToFsrs(entry.item)}
                        className={`px-3 py-2 text-xs whitespace-nowrap ${
                          isAlreadyAdded
                            ? 'pixel-badge !border-[#355A2B] !bg-[#DCEBD8] !text-[#1F3A18]'
                            : 'pixel-btn-gold'
                        }`}
                      >
                        {isAlreadyAdded ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>Đã đưa vào FSRS</span>
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" />
                            <span>{isAdding ? 'Đang thêm...' : '+ Đưa vào FSRS'}</span>
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (isImmersive) {
                          exitImmersiveMode();
                        }
                        dispatchAiLookup({
                          text: entry.item.term,
                          contextSentence:
                            entry.item.ex1 ||
                            entry.item.ex2 ||
                            entry.item.meaning_vi_core,
                          mode: 'quick',
                        });
                      }}
                      className="pixel-btn-cream px-3.5 py-2 text-xs text-[#9E4F19] whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Hỏi AI</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );

  return renderImmersivePortal(summaryContent, true);
}
