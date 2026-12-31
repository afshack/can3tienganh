import { MS_PER_DAY, retrievability } from './fsrs6';
import type {
  AppSettings,
  CefrLevel,
  ErrorTag,
  FsrsGrade,
  GameMode,
  GateKey,
  HackerMode,
  LexicalGroup,
  LexicalItem,
  ReviewLog,
  StimulusVariant,
  StudyLevelMode,
  UserItemState,
} from '../types';

export interface LevelModeMeta {
  id: StudyLevelMode;
  name: string;
  badge: string;
  cefrRange: string;
  displayName: string;
  shortDesc: string;
  skippedLabel: string;
}

export const STUDY_LEVEL_MODES: readonly StudyLevelMode[] = [
  'FOUNDATION',
  'UNIVERSITY',
  'GOAT',
] as const;

export const LEVEL_MODE_META: Record<StudyLevelMode, LevelModeMeta> = {
  FOUNDATION: {
    id: 'FOUNDATION',
    name: 'Noob',
    badge: 'B1+',
    cefrRange: 'B1–C2',
    displayName: 'Noob (B1+)',
    shortDesc: 'Toàn bộ kho từ B1–C2',
    skippedLabel: '',
  },
  UNIVERSITY: {
    id: 'UNIVERSITY',
    name: 'Pro',
    badge: 'B2+',
    cefrRange: 'B2–C2',
    displayName: 'Pro (B2+)',
    shortDesc: 'Lọc bỏ B1, tập trung B2–C2',
    skippedLabel: 'từ B1',
  },
  GOAT: {
    id: 'GOAT',
    name: 'Hacker',
    badge: 'C1+',
    cefrRange: 'C1–C2',
    displayName: 'Hacker (C1+)',
    shortDesc: 'Full từ hiếm & học thuật C1–C2',
    skippedLabel: 'từ B1–B2',
  },
};

export function getLevelModeMeta(mode: StudyLevelMode = 'FOUNDATION'): LevelModeMeta {
  return LEVEL_MODE_META[mode] ?? LEVEL_MODE_META.FOUNDATION;
}

/**
 * Normalizes raw CEFR tags into 4 canonical tiers:
 * - B1: B1, B1+, B1-B2
 * - B2: B2, B2+, B2-C1
 * - C1: C1, C1+, C1-C2
 * - C2: C2, C2+
 */
export function normalizeCefrLevel(raw?: string | null): CefrLevel {
  const norm = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (norm === 'C2' || norm === 'C2+' || norm.startsWith('C2')) {
    return 'C2';
  }
  if (
    norm === 'C1' ||
    norm === 'C1+' ||
    norm === 'C1-C2' ||
    norm.startsWith('C1')
  ) {
    return 'C1';
  }
  if (
    norm === 'B2' ||
    norm === 'B2+' ||
    norm === 'B2-C1' ||
    norm.startsWith('B2')
  ) {
    return 'B2';
  }
  return 'B1';
}

const PHRASE_OR_IDIOM_POS_KEYWORDS = [
  'idiom',
  'phrasal',
  'collocation',
  'phrase',
  'expr',
  'pv',
  'idm',
  'cụm',
  'thành ngữ',
] as const;

/**
 * Detects Idioms, Collocations, Phrasal Verbs, and multi-word expressions:
 * returns true if `pos` contains any phrase/idiom keyword (case-insensitive)
 * OR `item.term.trim()` contains whitespace OR `item.group` is IDIOM / PHRASAL_VERB / COLLOCATION.
 */
export function isPhraseOrIdiom(
  item: Pick<LexicalItem, 'term' | 'pos'> & { group?: LexicalGroup },
): boolean {
  const term = String(item.term ?? '').trim();
  if (/\s/.test(term)) {
    return true;
  }
  const posLower = String(item.pos ?? '').toLowerCase();
  if (PHRASE_OR_IDIOM_POS_KEYWORDS.some((kw) => posLower.includes(kw))) {
    return true;
  }
  if (
    item.group === 'IDIOM' ||
    item.group === 'PHRASAL_VERB' ||
    item.group === 'COLLOCATION'
  ) {
    return true;
  }
  return false;
}

/**
 * Shared 3-level study filter (preserving internal IDs for IndexedDB & Firebase compatibility):
 * - FOUNDATION (Noob): B1, B2, C1, C2 (returns true for all items)
 * - UNIVERSITY (Pro): B2, C1, C2 (filters out B1)
 * - GOAT (Hacker): C1, C2 (normalized via normalizeCefrLevel)
 */
export function isItemInLevelMode(
  item: Pick<LexicalItem, 'cefr' | 'isCustom'>,
  mode: StudyLevelMode = 'FOUNDATION',
): boolean {
  if (item.isCustom) {
    return true;
  }
  const level = normalizeCefrLevel(item.cefr);
  if (mode === 'GOAT') {
    return level === 'C1' || level === 'C2';
  }
  if (mode === 'UNIVERSITY') {
    return level !== 'B1';
  }
  return true;
}

export function filterLexiconByLevelMode(
  lexicon: readonly LexicalItem[],
  mode: StudyLevelMode = 'FOUNDATION',
): LexicalItem[] {
  return lexicon.filter((item) => isItemInLevelMode(item, mode));
}

/**
 * Provides a safe distractor pool for minigames when the active level (e.g. Hacker C1+)
 * has few items in the target's topic or confusion set, without ever adding lower-level
 * items to the target study/review queues.
 */
export function buildGameDistractorPool(
  scopedLexicon: readonly LexicalItem[],
  fullLexicon?: readonly LexicalItem[],
  targetItem?: LexicalItem | null,
): readonly LexicalItem[] {
  if (!fullLexicon || fullLexicon.length <= scopedLexicon.length) {
    return scopedLexicon;
  }

  const scopedIds = new Set(scopedLexicon.map((x) => x.item_id));
  const missingConfusion =
    targetItem?.confusion_set_ids.some((id) => !scopedIds.has(id)) ?? false;
  const sameTopicCount = targetItem
    ? scopedLexicon.filter(
        (x) => x.item_id !== targetItem.item_id && x.topic === targetItem.topic,
      ).length
    : scopedLexicon.length;

  if (scopedLexicon.length >= 16 && sameTopicCount >= 4 && !missingConfusion) {
    return scopedLexicon;
  }

  const extras: LexicalItem[] = [];
  const added = new Set<string>(scopedIds);
  const pushIfNew = (candidate: LexicalItem) => {
    if (!added.has(candidate.item_id)) {
      added.add(candidate.item_id);
      extras.push(candidate);
    }
  };

  if (targetItem) {
    for (const cid of targetItem.confusion_set_ids) {
      const peer = fullLexicon.find((x) => x.item_id === cid);
      if (peer) pushIfNew(peer);
    }
    const sameTopicPeers = fullLexicon.filter(
      (x) =>
        !added.has(x.item_id) &&
        x.topic === targetItem.topic &&
        x.item_id !== targetItem.item_id,
    );
    // Prioritize B2 before B1 when borrowing fallback distractors
    sameTopicPeers.sort((a, b) => {
      const ra = a.cefr === 'B2' ? 2 : a.cefr === 'B1' ? 1 : 3;
      const rb = b.cefr === 'B2' ? 2 : b.cefr === 'B1' ? 1 : 3;
      return rb - ra;
    });
    for (const p of sameTopicPeers.slice(0, 8)) {
      pushIfNew(p);
    }
  }

  if (scopedLexicon.length + extras.length < 12) {
    const remaining = fullLexicon.filter((x) => !added.has(x.item_id));
    remaining.sort((a, b) => {
      const ra = a.cefr === 'B2' ? 2 : a.cefr === 'B1' ? 1 : 3;
      const rb = b.cefr === 'B2' ? 2 : b.cefr === 'B1' ? 1 : 3;
      return rb - ra;
    });
    for (const r of remaining.slice(0, 12)) {
      pushIfNew(r);
    }
  }

  return extras.length > 0 ? [...scopedLexicon, ...extras] : scopedLexicon;
}

export const STUDY_DAY_CUTOFF_HOUR = 4; // 04:00 AM local study day boundary
export const OVERLOAD_DUE_THRESHOLD = 80;
export const OVERLOAD_SESSION_CAP = 25;
export const NEW_BATCH_SIZE = 5;
export const NEW_DRILL_BATCH_THRESHOLD = 5;
export const NEW_DRILL_REQUIRED_MODES = 3;
export const CONFUSION_COOLDOWN_DAYS = 3;

export const NEW_DRILL_AUTO_POOL: readonly GameMode[] = [
  'G1',
  'G5',
  'G2',
  'G4',
  'G6',
  'G8',
  'G7',
  'G9',
];

const CEFR_RANK: Record<CefrLevel, number> = {
  B1: 1,
  B2: 2,
  C1: 3,
  C2: 4,
};

const ALL_GROUPS: readonly LexicalGroup[] = [
  'SINGLE_WORD',
  'COLLOCATION',
  'PHRASAL_VERB',
  'IDIOM',
];

/**
 * Returns local study day string (YYYY-MM-DD) where the day rolls over at 04:00 AM local time.
 */
export function getLocalStudyDay(nowMs: number = Date.now()): string {
  const shifted = new Date(nowMs - STUDY_DAY_CUTOFF_HOUR * 60 * 60 * 1000);
  const y = shifted.getFullYear();
  const m = String(shifted.getMonth() + 1).padStart(2, '0');
  const d = String(shifted.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysBetweenStudyDays(dayA: string, dayB: string): number {
  const parse = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, (m || 1) - 1, d || 1);
  };
  return Math.round(Math.abs(parse(dayA) - parse(dayB)) / MS_PER_DAY);
}

export function addStudyDays(studyDay: string, offsetDays: number): string {
  const [y, m, d] = studyDay.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1) + offsetDays * MS_PER_DAY);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export interface QueuedCard {
  item: LexicalItem;
  state: UserItemState;
  bucket: 'RELEARNING' | 'DUE' | 'NEW' | 'NEW_DRILL';
  retrievability: number;
  gameMode: GameMode;
  tier: 1 | 2 | 3;
  stimulusVariant: StimulusVariant;
}

export interface DailyQueueResult {
  studyDay: string;
  newDrillQueue: QueuedCard[]; // Mục con 1: inNewDrillQueue === true
  pendingNewDrillCount: number;
  graduatedTodayCount: number; // Vừa tốt nghiệp sang Ôn hằng ngày hôm nay
  dailyScheduledCount: number; // Tổng từ đang thuộc lịch Ôn tập hằng ngày
  relearningQueue: QueuedCard[];
  dueQueue: QueuedCard[];
  newQueue: QueuedCard[];
  reviewSessionQueue: QueuedCard[]; // Mục con 2: RELEARNING -> DUE (loại trừ inNewDrillQueue)
  combinedQueue: QueuedCard[]; // RELEARNING -> DUE -> NEW
  totalDueCount: number;
  totalRelearningCount: number;
  totalNewAvailable: number;
  introducedTodayCount: number;
  effectiveNewLimit: number | null; // null = Không giới hạn
  isUnlimitedNew: boolean;
  remainingNewToday: number;
  overloadActive: boolean;
  overloadOverridden: boolean;
  newBatch: LexicalItem[]; // Next batch of up to 5 new words
}

/**
 * Picks an uncompleted GameMode across G1-G9 (bypassing S >= 5d/7d/14d locks)
 * for Sub-tab 1 "Luyện Sâu Từ Mới", rotating smoothly and avoiding immediate repeats.
 */
export function selectNewDrillGameMode(
  state: UserItemState,
  salt: number = 0,
): GameMode {
  const completed = new Set<GameMode>(state.drillModesCompleted ?? []);
  const uncompleted = NEW_DRILL_AUTO_POOL.filter((m) => !completed.has(m));
  const pool = uncompleted.length > 0 ? uncompleted : NEW_DRILL_AUTO_POOL;
  const nonRepeat = pool.filter((m) => m !== state.last_game_mode);
  const finalPool = nonRepeat.length > 0 ? nonRepeat : pool;
  const idx = Math.abs(state.reps + state.lapses + completed.size + salt) % finalPool.length;
  return finalPool[idx];
}

/**
 * Rotates stimulus variant so the exact same example sentence never repeats twice in a row.
 */
export function pickNextStimulusVariant(
  item: LexicalItem,
  state: UserItemState,
): StimulusVariant {
  const candidates: StimulusVariant[] = [];
  if (item.ex1.trim()) candidates.push('ex1');
  if (item.ex2.trim()) candidates.push('ex2');
  candidates.push('meaning');

  if (candidates.length === 1) return candidates[0];

  const filtered = candidates.filter((v) => v !== state.last_stimulus_variant);
  if (filtered.length === 0) return candidates[0];

  return filtered[state.reps % filtered.length];
}

/**
 * Selects next GameMode avoiding state.last_game_mode whenever another option exists.
 */
export function pickNextGameMode(
  state: UserItemState,
  allowedModes: readonly GameMode[] = ['G1', 'G2', 'G4'],
): GameMode {
  if (allowedModes.length === 0) return 'G1';
  if (allowedModes.length === 1) return allowedModes[0];

  const nonRepeating = allowedModes.filter((m) => m !== state.last_game_mode);
  const pool = nonRepeating.length > 0 ? nonRepeating : allowedModes;
  return pool[(state.reps + state.lapses) % pool.length];
}

/**
 * Finds the dominant error_tag over the last 14 days for a given item.
 */
export function getDominantErrorTag14d(
  itemId: string,
  reviewLogs: readonly ReviewLog[],
  nowMs: number = Date.now(),
): ErrorTag | null {
  const cutoff = nowMs - 14 * MS_PER_DAY;
  const counts: Record<ErrorTag, number> = {
    SPELLING_AUDIO: 0,
    PREPOSITION_COLLOCATION: 0,
    SEMANTIC_CONFUSION: 0,
    OTHER: 0,
  };

  for (const log of reviewLogs) {
    if (log.entry_type !== 'REVIEW' || log.voided) continue;
    if (log.item_id !== itemId || log.timestamp < cutoff) continue;
    if (!log.error_tag) continue;
    counts[log.error_tag]++;
  }

  let bestTag: ErrorTag | null = null;
  let bestCount = 0;
  for (const tag of [
    'SEMANTIC_CONFUSION',
    'PREPOSITION_COLLOCATION',
    'SPELLING_AUDIO',
  ] as const) {
    if (counts[tag] > bestCount) {
      bestCount = counts[tag];
      bestTag = tag;
    }
  }
  return bestTag;
}

/**
 * In Smart Review Arena, G7 (VS Showdown) ONLY auto-opens when ALL items sharing
 * the same confusion_set_id have reached stability >= 7 days.
 */
export function canAutoOpenG7(
  item: LexicalItem,
  statesMap: Readonly<Record<string, UserItemState>>,
): boolean {
  if (!item.confusion_set_ids || item.confusion_set_ids.length === 0) {
    return false;
  }
  const selfState = statesMap[item.item_id];
  if (!selfState || selfState.stability < 7) return false;

  let foundPeer = false;
  for (const peerId of item.confusion_set_ids) {
    const peerState = statesMap[peerId];
    if (!peerState) continue;
    foundPeer = true;
    if (peerState.stability < 7) {
      return false;
    }
  }
  return foundPeer;
}

const GATE_TO_GAMES: Record<GateKey, readonly GameMode[]> = {
  F1: ['G1', 'G3'],
  F2: ['G4', 'G5'],
  F3: ['G2', 'G4'],
  F4: ['G6', 'G7', 'G8', 'G9'],
};

/**
 * Weakness-aware game router for Smart Review Arena:
 * - S < 3d: G1 / G2 / G4 (G4 locked at Tier 1)
 * - 3d <= S < 7d: G2 / G4 / G5 (plus G6 / G8 once S >= 5d)
 * - 7d <= S < 14d: G4 / G5 / G6 / G8
 * - S >= 14d: G4 / G5 / G6 / G8 / G9 (+ G7 if all confusion_set peers have S >= 7d)
 * Prioritizes unfilled F1-F4 gates and dominant 14-day error_tag, while avoiding last_game_mode.
 */
export function selectGameMode(params: {
  item: LexicalItem;
  state: UserItemState;
  statesMap: Readonly<Record<string, UserItemState>>;
  reviewLogs: readonly ReviewLog[];
  nowMs?: number;
}): GameMode {
  const { item, state, statesMap, reviewLogs, nowMs = Date.now() } = params;
  const s = state.stability;
  const g7Allowed = canAutoOpenG7(item, statesMap);

  let tierPool: GameMode[];
  if (s < 3) {
    tierPool = ['G1', 'G2', 'G4'];
  } else if (s < 7) {
    tierPool = s >= 5 ? ['G2', 'G4', 'G5', 'G6', 'G8'] : ['G2', 'G4', 'G5'];
  } else if (s < 14) {
    tierPool = ['G4', 'G5', 'G6', 'G8'];
  } else {
    tierPool = g7Allowed
      ? ['G4', 'G5', 'G6', 'G7', 'G8', 'G9']
      : ['G4', 'G5', 'G6', 'G8', 'G9'];
  }

  const dominantError = getDominantErrorTag14d(item.item_id, reviewLogs, nowMs);
  const weakGames = new Set<GameMode>();
  if (dominantError === 'SPELLING_AUDIO') {
    weakGames.add('G2');
    weakGames.add('G4');
  } else if (dominantError === 'PREPOSITION_COLLOCATION') {
    weakGames.add('G6');
    weakGames.add('G8');
  } else if (dominantError === 'SEMANTIC_CONFUSION') {
    if (g7Allowed) weakGames.add('G7');
    weakGames.add('G6');
    weakGames.add('G5');
  }

  // Missing F1-F4 gates to fill
  const missingGateGames = new Set<GameMode>();
  for (const gateKey of ['F1', 'F2', 'F3', 'F4'] as const) {
    if (!state.gates[gateKey].passed || (state.gates[gateKey].spaced_zero_hint_passes ?? 0) === 0) {
      for (const gm of GATE_TO_GAMES[gateKey]) {
        missingGateGames.add(gm);
      }
    }
  }

  // Score each candidate inside tierPool
  let bestMode: GameMode = tierPool[0];
  let bestScore = -Infinity;

  tierPool.forEach((mode, idx) => {
    let score = 10;
    if (mode === state.last_game_mode) score -= 25; // strongly avoid repeating last game
    if (weakGames.has(mode)) score += 18;
    if (missingGateGames.has(mode)) score += 9;
    // Slight preference for advanced games on higher S
    if (s >= 14 && (mode === 'G9' || mode === 'G7')) score += 4;
    if (s >= 7 && s < 14 && (mode === 'G6' || mode === 'G8')) score += 3;
    // Deterministic rotation tiebreaker
    score += ((state.reps + state.lapses + idx) % tierPool.length) * 0.25;

    if (score > bestScore) {
      bestScore = score;
      bestMode = mode;
    }
  });

  return bestMode;
}

/**
 * Determines progressive tier (Bậc 1 / 2 / 3) from FSRS memory strength & gates.
 * Forces G4 Tier 1 when S < 3d.
 */
export function pickGameTier(
  state: UserItemState,
  gameMode?: GameMode,
): 1 | 2 | 3 {
  if (gameMode === 'G4' && state.stability < 3) {
    return 1;
  }
  if (state.state === 'NEW' || state.state === 'LEARNING' || state.reps <= 1) {
    return 1;
  }
  if (state.stability >= 12 || (state.reps >= 4 && state.gates.F2.passed)) {
    return 3;
  }
  return 2;
}

/**
 * Automatically evaluates MASTERED qualification:
 * - S >= 21 days
 * - 0 lapses (grade === 1) in the last 30 days
 * - >= 1 spaced-day (t >= 1d) 0-hint pass across ALL 4 gates F1-F4
 */
export function evaluateMastered(
  state: UserItemState,
  reviewLogs: readonly ReviewLog[],
  nowMs: number = Date.now(),
): boolean {
  if (state.stability < 21) return false;

  const hasAllFourGatesSpaced = (['F1', 'F2', 'F3', 'F4'] as const).every(
    (g) => (state.gates[g].spaced_zero_hint_passes ?? 0) >= 1,
  );
  if (!hasAllFourGatesSpaced) return false;

  const cutoff30d = nowMs - 30 * MS_PER_DAY;
  for (const log of reviewLogs) {
    if (log.entry_type !== 'REVIEW' || log.voided) continue;
    if (log.item_id !== state.item_id) continue;
    if (log.timestamp >= cutoff30d && log.grade === 1) {
      return false;
    }
  }
  return true;
}

/**
 * Applies Boss Truy Nã Leech (lapses >= 4, 3-bar HP) & MASTERED progress after an FSRS update.
 * - Activating Boss: lapses >= 4 sets boss_active = true, boss_hp = 3, is_leech = true.
 * - Hitting Boss: consecutive spaced-day (elapsedDays >= 1 or new studyDay) G >= 3 decrements HP.
 * - Defeating Boss: boss_hp === 0 && stability >= 14d -> +50 XP Bứt phá + Canvas confetti!
 * - SEMANTIC_CONFUSION Boss: returns twin confusion_set_ids to bury for 3 study days (non-blocking for new words).
 */
export function applyBossAndMasteryProgress(params: {
  item: LexicalItem;
  prevState: UserItemState;
  nextState: UserItemState;
  grade: FsrsGrade;
  errorTag?: ErrorTag;
  reviewLogs: readonly ReviewLog[];
  studyDay: string;
  nowMs?: number;
}): {
  updatedState: UserItemState;
  bossDefeated: boolean;
  bonusXp: number;
  twinsToBury: string[];
  buryUntilDay: string | null;
} {
  const {
    item,
    prevState,
    nextState,
    grade,
    errorTag,
    reviewLogs,
    studyDay,
    nowMs = Date.now(),
  } = params;

  let bossActive = Boolean(prevState.boss_active || nextState.lapses >= 4);
  let bossHp = prevState.boss_active ? (prevState.boss_hp ?? 3) : bossActive ? 3 : 0;
  let bossLastHitDay = prevState.boss_last_hit_day ?? null;
  let bossDefeatedCount = prevState.boss_defeated_count ?? 0;
  let bossDefeated = false;
  let bonusXp = 0;

  if (bossActive) {
    if (grade === 1) {
      // Mistake resets the 3 consecutive spaced-day hits back to 3 HP
      bossHp = 3;
      bossLastHitDay = null;
    } else if (grade >= 3) {
      const isSpacedDay =
        nextState.elapsed_days >= 1 ||
        (bossLastHitDay !== null && bossLastHitDay !== studyDay) ||
        bossLastHitDay === null;
      if (isSpacedDay && bossLastHitDay !== studyDay) {
        bossHp = Math.max(0, bossHp - 1);
        bossLastHitDay = studyDay;
      }

      if (bossHp === 0 && nextState.stability >= 14) {
        bossActive = false;
        bossDefeated = true;
        bossDefeatedCount += 1;
        bonusXp = 50; // +50 XP Bứt phá
      }
    }
  }

  // Check if dominant error or current error is SEMANTIC_CONFUSION on a Boss card
  const dominant14d = getDominantErrorTag14d(item.item_id, reviewLogs, nowMs);
  const isSemanticBoss =
    bossActive &&
    (errorTag === 'SEMANTIC_CONFUSION' || dominant14d === 'SEMANTIC_CONFUSION') &&
    item.confusion_set_ids.length > 0;

  const twinsToBury = isSemanticBoss ? [...item.confusion_set_ids] : [];
  const buryUntilDay = isSemanticBoss ? addStudyDays(studyDay, 3) : null;

  const isMastered = evaluateMastered(nextState, reviewLogs, nowMs);

  const updatedState: UserItemState = {
    ...nextState,
    is_leech: bossActive,
    boss_active: bossActive,
    boss_hp: bossActive ? bossHp : 0,
    boss_last_hit_day: bossActive ? bossLastHitDay : null,
    boss_defeated_count: bossDefeatedCount,
    is_mastered: isMastered,
  };

  return {
    updatedState,
    bossDefeated,
    bonusXp,
    twinsToBury,
    buryUntilDay,
  };
}

/**
 * Checks whether candidate item conflicts with any excluded item via confusion_set_ids
 * (bidirectional check or shared confusion_set_id).
 */
function hasConfusionConflict(
  candidate: LexicalItem,
  blockedItemIds: ReadonlySet<string>,
  blockedConfusionTargets: ReadonlySet<string>,
): boolean {
  if (blockedItemIds.has(candidate.item_id)) return true;
  if (blockedConfusionTargets.has(candidate.item_id)) return true;

  for (const peerId of candidate.confusion_set_ids) {
    if (blockedItemIds.has(peerId)) return true;
    if (blockedConfusionTargets.has(peerId)) return true;
  }
  return false;
}

function registerBlockedConfusion(
  item: LexicalItem,
  blockedItemIds: Set<string>,
  blockedConfusionTargets: Set<string>,
): void {
  blockedItemIds.add(item.item_id);
  for (const peerId of item.confusion_set_ids) {
    blockedConfusionTargets.add(peerId);
  }
}

/**
 * Selects daily new words respecting:
 * - Unlimited mode when limit === null (or capped quota when finite number)
 * - CEFR priority (B1 -> B2 -> C1 -> C2) & balanced representation across the 4 lexical groups
 * - Flexible confusion_set_id rule:
 *   Pass 1 prioritizes words with NO confusion_set_id conflict against words introduced today/last 3 days or already selected.
 *   Pass 2 falls back to drawing remaining NEW words (even if sharing confusion_set_id) so the learner never gets stuck mid-deck.
 */
export function selectNewWords(params: {
  lexicon: readonly LexicalItem[];
  statesMap: Readonly<Record<string, UserItemState>>;
  reviewLogs: readonly ReviewLog[];
  studyDay: string;
  limit: number | null;
  studyLevelMode?: StudyLevelMode;
}): {
  selected: LexicalItem[];
  introducedTodayCount: number;
} {
  const {
    lexicon,
    statesMap,
    reviewLogs,
    studyDay,
    limit,
    studyLevelMode = 'FOUNDATION',
  } = params;
  const scopedLexicon = filterLexiconByLevelMode(lexicon, studyLevelMode);
  const lexiconById = new Map<string, LexicalItem>(
    scopedLexicon.map((item) => [item.item_id, item]),
  );

  const blockedItemIds = new Set<string>();
  const blockedConfusionTargets = new Set<string>();
  const introducedTodayIds = new Set<string>();

  // 1. Collect items introduced today OR within the last 3 study days from UserItemStateStore
  for (const item of scopedLexicon) {
    const st = statesMap[item.item_id];
    if (!st?.introduced_study_day) continue;
    const diffDays = daysBetweenStudyDays(studyDay, st.introduced_study_day);
    if (diffDays === 0) {
      introducedTodayIds.add(item.item_id);
    }
    if (diffDays <= CONFUSION_COOLDOWN_DAYS) {
      registerBlockedConfusion(item, blockedItemIds, blockedConfusionTargets);
    }
  }

  // Also check recent non-voided review logs (first introduction on recent 3 days)
  for (const log of reviewLogs) {
    if (log.entry_type !== 'REVIEW' || log.voided) continue;
    if (log.prev_state.state !== 'NEW') continue;
    const logDay = getLocalStudyDay(log.timestamp);
    const diffDays = daysBetweenStudyDays(studyDay, logDay);
    const item = lexiconById.get(log.item_id);
    if (!item) continue;
    if (diffDays === 0) {
      introducedTodayIds.add(item.item_id);
    }
    if (diffDays <= CONFUSION_COOLDOWN_DAYS) {
      registerBlockedConfusion(item, blockedItemIds, blockedConfusionTargets);
    }
  }

  // 2. Pool of eligible NEW non-suspended items sorted by CEFR ascending, then STT ascending
  const eligible = scopedLexicon
    .filter((item) => {
      const st = statesMap[item.item_id];
      return st && st.state === 'NEW' && !st.suspended;
    })
    .sort(
      (a, b) => CEFR_RANK[a.cefr] - CEFR_RANK[b.cefr] || a.stt - b.stt,
    );

  const UNLIMITED_NEW_BATCH_PRECOMPUTE_CAP = 100;
  const remainingQuota =
    limit === null
      ? Math.min(UNLIMITED_NEW_BATCH_PRECOMPUTE_CAP, eligible.length)
      : Math.max(0, limit - introducedTodayIds.size);

  if (remainingQuota === 0 || eligible.length === 0) {
    return { selected: [], introducedTodayCount: introducedTodayIds.size };
  }

  // Group into 4 buckets while preserving CEFR -> STT priority inside each bucket
  const buckets = new Map<LexicalGroup, LexicalItem[]>();
  for (const g of ALL_GROUPS) {
    buckets.set(g, []);
  }
  for (const item of eligible) {
    buckets.get(item.group)?.push(item);
  }

  const selected: LexicalItem[] = [];
  const groupCount: Record<LexicalGroup, number> = {
    SINGLE_WORD: 0,
    COLLOCATION: 0,
    PHRASAL_VERB: 0,
    IDIOM: 0,
  };

  // Helper: pick next best item across the 4 balanced groups (optionally enforcing confusion_set_id separation)
  const pickNextBalanced = (avoidConfusion: boolean): boolean => {
    let bestPick: { item: LexicalItem; group: LexicalGroup; index: number } | null =
      null;
    let bestScore = Infinity;

    for (const g of ALL_GROUPS) {
      const list = buckets.get(g)!;
      for (let i = 0; i < list.length; i++) {
        const candidate = list[i];
        if (
          avoidConfusion &&
          hasConfusionConflict(
            candidate,
            blockedItemIds,
            blockedConfusionTargets,
          )
        ) {
          continue;
        }
        // Score favors balanced 4 groups AND lower CEFR level
        const score =
          groupCount[g] * 10 + CEFR_RANK[candidate.cefr] * 2 + i * 0.001;
        if (score < bestScore) {
          bestScore = score;
          bestPick = { item: candidate, group: g, index: i };
        }
        break; // list is already CEFR/STT sorted
      }
    }

    if (!bestPick) return false;

    selected.push(bestPick.item);
    groupCount[bestPick.group]++;
    buckets.get(bestPick.group)!.splice(bestPick.index, 1);
    registerBlockedConfusion(
      bestPick.item,
      blockedItemIds,
      blockedConfusionTargets,
    );
    return true;
  };

  // Pass 1: Prefer conflict-free words (no shared confusion_set_id with recent 3 days or same batch)
  while (selected.length < remainingQuota) {
    if (!pickNextBalanced(true)) break;
  }

  // Pass 2 (Flexible fallback): If only confusion-set peers remain in the deck, allow drawing them normally
  while (selected.length < remainingQuota) {
    if (!pickNextBalanced(false)) break;
  }

  return {
    selected,
    introducedTodayCount: introducedTodayIds.size,
  };
}

/**
 * Builds the smart daily study queue:
 * Priority: RELEARNING -> DUE -> NEW
 * - DUE <= 80: R(t, S) ascending (most at-risk first)
 * - DUE > 80: Overload Guardrail -> R(t, S) descending, capped at 25 cards/session, effective_new_limit = 0 (unless manually overridden)
 */
export function buildDailyQueue(params: {
  lexicon: readonly LexicalItem[];
  statesMap: Readonly<Record<string, UserItemState>>;
  reviewLogs: readonly ReviewLog[];
  settings: AppSettings;
  nowMs?: number;
}): DailyQueueResult {
  const { lexicon, statesMap, reviewLogs, settings, nowMs = Date.now() } = params;
  const studyDay = getLocalStudyDay(nowMs);
  const studyLevelMode = settings.studyLevelMode ?? 'FOUNDATION';
  const scopedLexicon = filterLexiconByLevelMode(lexicon, studyLevelMode);

  const newDrillRaw: Array<{
    item: LexicalItem;
    state: UserItemState;
    r: number;
  }> = [];
  const relearningRaw: Array<{
    item: LexicalItem;
    state: UserItemState;
    r: number;
  }> = [];
  const dueRaw: Array<{
    item: LexicalItem;
    state: UserItemState;
    r: number;
  }> = [];
  let totalNewAvailable = 0;
  let dailyScheduledCount = 0;
  let graduatedTodayCount = 0;

  for (const item of scopedLexicon) {
    const state = statesMap[item.item_id];
    if (!state || state.suspended) continue;

    if (state.state === 'NEW' && !state.inNewDrillQueue) {
      totalNewAvailable++;
      continue;
    }

    const elapsedDays =
      state.last_review !== null
        ? Math.max(0, (nowMs - state.last_review) / MS_PER_DAY)
        : 0;
    const r =
      state.stability > 0 ? retrievability(elapsedDays, state.stability) : 0.9;

    // Tier 1 (Mục con 1): Words waiting to complete 3/3 distinct G modes in Luyện Sâu Từ Mới
    if (state.inNewDrillQueue) {
      newDrillRaw.push({ item, state, r });
      continue;
    }

    // Tier 2 (Mục con 2): Daily FSRS-6 review pool
    dailyScheduledCount++;
    if (state.graduatedTodayDay === studyDay) {
      graduatedTodayCount++;
    }

    if (state.state === 'RELEARNING' || state.state === 'LEARNING') {
      if (state.due <= nowMs) {
        relearningRaw.push({ item, state, r });
      }
      continue;
    }

    if (state.state === 'REVIEW' && state.due <= nowMs) {
      // Skip review twins temporarily buried for 3 days by a SEMANTIC_CONFUSION Boss (never affects NEW words)
      if (state.buried_until_day && state.buried_until_day > studyDay) {
        continue;
      }
      dueRaw.push({ item, state, r });
    }
  }

  // Sort newDrillRaw: fewest completed modes first, then earliest updated
  newDrillRaw.sort(
    (a, b) =>
      (a.state.drillModesCompleted?.length ?? 0) -
        (b.state.drillModesCompleted?.length ?? 0) ||
      a.state.updated_at - b.state.updated_at ||
      a.item.stt - b.item.stt,
  );

  // Sort RELEARNING by earliest due first
  relearningRaw.sort((a, b) => a.state.due - b.state.due);

  const totalDueCount = dueRaw.length;
  const overloadActive = totalDueCount > OVERLOAD_DUE_THRESHOLD;
  const overloadOverridden = settings.overload_override_day === studyDay;

  if (overloadActive) {
    // Backlog recovery mode: R descending (highest retrievability / easiest wins first)
    dueRaw.sort((a, b) => b.r - a.r || a.item.stt - b.item.stt);
  } else {
    // Standard optimal retention mode: R ascending (closest to forgetting first)
    dueRaw.sort((a, b) => a.r - b.r || a.item.stt - b.item.stt);
  }

  const toQueuedCard = (
    entry: { item: LexicalItem; state: UserItemState; r: number },
    bucket: 'RELEARNING' | 'DUE' | 'NEW' | 'NEW_DRILL',
    idx: number = 0,
  ): QueuedCard => {
    const gameMode =
      bucket === 'NEW_DRILL'
        ? selectNewDrillGameMode(entry.state, idx)
        : bucket === 'NEW'
          ? pickNextGameMode(entry.state, ['G1', 'G2', 'G4'])
          : selectGameMode({
              item: entry.item,
              state: entry.state,
              statesMap,
              reviewLogs,
              nowMs,
            });
    return {
      item: entry.item,
      state: entry.state,
      bucket,
      retrievability: entry.r,
      gameMode,
      tier: bucket === 'NEW_DRILL' ? 1 : pickGameTier(entry.state, gameMode),
      stimulusVariant: pickNextStimulusVariant(entry.item, entry.state),
    };
  };

  const newDrillQueue = newDrillRaw.map((e, idx) =>
    toQueuedCard(e, 'NEW_DRILL', idx),
  );
  const relearningQueue = relearningRaw.map((e, idx) =>
    toQueuedCard(e, 'RELEARNING', idx),
  );
  const dueQueueFull = dueRaw.map((e, idx) => toQueuedCard(e, 'DUE', idx));
  const dueQueue = overloadActive
    ? dueQueueFull.slice(0, OVERLOAD_SESSION_CAP)
    : dueQueueFull;

  // Never hard-lock new words on overload; keep user's chosen limit (default null = unlimited)
  const effectiveNewLimit: number | null = settings.daily_new_limit;
  const isUnlimitedNew = effectiveNewLimit === null;

  const { selected: newItems, introducedTodayCount } = selectNewWords({
    lexicon: scopedLexicon,
    statesMap,
    reviewLogs,
    studyDay,
    limit: effectiveNewLimit,
    studyLevelMode,
  });

  const newQueue = newItems.map((item, idx) =>
    toQueuedCard({ item, state: statesMap[item.item_id], r: 1 }, 'NEW', idx),
  );

  const reviewSessionQueue = overloadActive
    ? [...relearningQueue, ...dueQueue].slice(0, OVERLOAD_SESSION_CAP)
    : [...relearningQueue, ...dueQueue];

  const combinedQueue = [...reviewSessionQueue, ...newQueue];

  const remainingNewToday = isUnlimitedNew
    ? totalNewAvailable
    : Math.min(
        totalNewAvailable,
        Math.max(0, effectiveNewLimit - introducedTodayCount),
      );

  return {
    studyDay,
    newDrillQueue,
    pendingNewDrillCount: newDrillQueue.length,
    graduatedTodayCount,
    dailyScheduledCount,
    relearningQueue,
    dueQueue,
    newQueue,
    reviewSessionQueue,
    combinedQueue,
    totalDueCount,
    totalRelearningCount: relearningQueue.length,
    totalNewAvailable,
    introducedTodayCount,
    effectiveNewLimit,
    isUnlimitedNew,
    remainingNewToday,
    overloadActive,
    overloadOverridden,
    newBatch: newItems.slice(0, NEW_BATCH_SIZE),
  };
}

/**
 * Dynamically builds 4 shuffled meaning options (1 target + 3 distractors prioritizing same pos & cefr).
 */
export function buildMeaningDistractors(
  target: LexicalItem,
  lexicon: readonly LexicalItem[],
  studyLevelMode?: StudyLevelMode,
): Array<{ itemId: string; meaning: string; isCorrect: boolean }> {
  let others = lexicon.filter(
    (x) =>
      x.item_id !== target.item_id &&
      (!studyLevelMode || isItemInLevelMode(x, studyLevelMode)) &&
      x.meaning_vi_core.trim().toLowerCase() !==
        target.meaning_vi_core.trim().toLowerCase(),
  );

  // Fallback to full pool if strict level filter leaves fewer than 3 distractors
  if (others.length < 3 && studyLevelMode) {
    const existingIds = new Set(others.map((x) => x.item_id));
    const fallback = lexicon.filter(
      (x) =>
        x.item_id !== target.item_id &&
        !existingIds.has(x.item_id) &&
        x.meaning_vi_core.trim().toLowerCase() !==
          target.meaning_vi_core.trim().toLowerCase(),
    );
    others = [...others, ...fallback];
  }

  const scored = others.map((candidate) => {
    let score = 0;
    if (candidate.pos === target.pos) score += 4;
    if (candidate.cefr === target.cefr) score += 3;
    if (candidate.group === target.group) score += 2;
    if (target.confusion_set_ids.includes(candidate.item_id)) score += 5;
    if (studyLevelMode && isItemInLevelMode(candidate, studyLevelMode)) score += 3;
    // Small deterministic jitter based on item_id to keep distractors varied
    score += ((candidate.stt * 17 + target.stt * 31) % 7) * 0.1;
    return { candidate, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const distractors = scored.slice(0, 3).map((s) => ({
    itemId: s.candidate.item_id,
    meaning: s.candidate.meaning_vi_core,
    isCorrect: false,
  }));

  const options = [
    {
      itemId: target.item_id,
      meaning: target.meaning_vi_core,
      isCorrect: true,
    },
    ...distractors,
  ];

  // Deterministic-yet-varied shuffle per item + current minute bucket
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return options;
}

/**
 * Dynamically builds 4 shuffled confusable term options for G2 Audio Spy (Bậc 1 & Bậc 2).
 */
export function buildTermDistractors(
  target: LexicalItem,
  lexicon: readonly LexicalItem[],
  studyLevelMode?: StudyLevelMode,
): Array<{ itemId: string; term: string; isCorrect: boolean }> {
  let others = lexicon.filter(
    (x) =>
      x.item_id !== target.item_id &&
      (!studyLevelMode || isItemInLevelMode(x, studyLevelMode)) &&
      x.term.trim().toLowerCase() !== target.term.trim().toLowerCase(),
  );

  // Fallback to full pool if strict level filter leaves fewer than 3 distractors
  if (others.length < 3 && studyLevelMode) {
    const existingIds = new Set(others.map((x) => x.item_id));
    const fallback = lexicon.filter(
      (x) =>
        x.item_id !== target.item_id &&
        !existingIds.has(x.item_id) &&
        x.term.trim().toLowerCase() !== target.term.trim().toLowerCase(),
    );
    others = [...others, ...fallback];
  }

  const targetFirstWord = target.term.trim().toLowerCase().split(/\s+/)[0];
  const targetFirstLetter = target.term.trim().toLowerCase()[0] ?? '';

  const scored = others.map((candidate) => {
    let score = 0;
    if (target.confusion_set_ids.includes(candidate.item_id)) score += 8;
    const candFirstWord = candidate.term.trim().toLowerCase().split(/\s+/)[0];
    if (candFirstWord === targetFirstWord) score += 6;
    if (candidate.group === target.group) score += 3;
    if (candidate.pos === target.pos) score += 2;
    if (candidate.term.trim().toLowerCase()[0] === targetFirstLetter) score += 2;
    if (studyLevelMode && isItemInLevelMode(candidate, studyLevelMode)) score += 3;
    score += Math.random() * 1.5;
    return { candidate, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const distractors = scored.slice(0, 3).map((s) => ({
    itemId: s.candidate.item_id,
    term: s.candidate.term,
    isCorrect: false,
  }));

  const options = [
    { itemId: target.item_id, term: target.term, isCorrect: true },
    ...distractors,
  ];

  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return options;
}

// =========================================================================
// TAB 2 TOPIC-BASED LEARNING & 2-STAGE LEVEL ROADMAP (NOOB / PRO / HACKER)
// =========================================================================

const STAGE1_CONGRATS_STORAGE_KEY = 'can3_learn_stage1_congrats_v1';
const SAVED_LEARN_TOPIC_STORAGE_KEY = 'can3_learn_selected_topic_v1';

export type StageCongratsKey = 'FOUNDATION' | 'UNIVERSITY' | 'GOAT_C1_TO_C2';

export interface LearnTopicSummary {
  key: string;
  cd: string;
  topic: string;
  cdOrder: number;
  totalCount: number;
  learnedCount: number;
  remainingNewCount: number;
  isCompleted: boolean;
  cefrCounts: Record<CefrLevel, number>;
}

export interface LearnRoadmapResult {
  studyLevelMode: StudyLevelMode;
  hackerMode: HackerMode;
  hackerKeepC1Phrases: boolean;
  hasTwoStages: boolean;
  activeStage: 1 | 2;
  stage1Completed: boolean;
  stage1Total: number;
  stage1Learned: number;
  stage1RemainingNew: number;
  stage2Total: number;
  stage2Learned: number;
  stage2RemainingNew: number;
  activeStageTotal: number;
  activeStageLearned: number;
  activeStageRemainingNew: number;
  activeStageProgressPct: number;
  activeStageTitle: string;
  activeStageSubtitle: string;
  c1PhrasesIncludedCount: number;
  congratsKey: StageCongratsKey | null;
  congratsTitle: string;
  congratsMessage: string;
  activePool: LexicalItem[];
  topics: LearnTopicSummary[];
}

export function normalizeCdLabel(cd?: string | null): string {
  const raw = String(cd ?? '').trim();
  if (!raw) return 'Chủ đề';
  return raw.replace(/^CĐ\s*(\d+)/i, 'CĐ $1');
}

export function extractCdSortOrder(cd?: string | null): number {
  const m = String(cd ?? '').match(/(\d+)/);
  return m ? Number(m[1]) : 999;
}

export function getItemTopicKey(item: Pick<LexicalItem, 'topic'>): string {
  const clean = String(item.topic ?? '').trim();
  return clean || 'Chủ đề chung';
}

/**
 * In Tab 2, a word counts as "chưa học (NEW)" only when its state is still NEW,
 * not suspended, and not already moved into the New Drill Queue.
 * Once the user either pushes it into FSRS (LEARNING/REVIEW) or Fast-Tracks/suspends it,
 * it counts as "đã học xong ở Tab 2".
 */
export function isNewItemForLearnTab(state?: UserItemState | null): boolean {
  if (!state) return true;
  return state.state === 'NEW' && !state.suspended && !state.inNewDrillQueue;
}

export function hasShownStage1Congrats(key: StageCongratsKey): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(STAGE1_CONGRATS_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    return Boolean(parsed?.[key]);
  } catch {
    return false;
  }
}

export function markStage1CongratsShown(key: StageCongratsKey): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const raw = window.localStorage.getItem(STAGE1_CONGRATS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    parsed[key] = true;
    window.localStorage.setItem(
      STAGE1_CONGRATS_STORAGE_KEY,
      JSON.stringify(parsed),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedLearnTopicKey(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const val = window.localStorage.getItem(SAVED_LEARN_TOPIC_STORAGE_KEY);
    return val && val.trim().length > 0 ? val.trim() : null;
  } catch {
    return null;
  }
}

export function saveLearnTopicKey(topicKey: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (!topicKey.trim()) return;
    window.localStorage.setItem(SAVED_LEARN_TOPIC_STORAGE_KEY, topicKey.trim());
  } catch {
    // Ignore storage quota errors
  }
}

function buildTopicSummaries(
  items: readonly LexicalItem[],
  statesMap: Readonly<Record<string, UserItemState>>,
): LearnTopicSummary[] {
  const map = new Map<
    string,
    {
      cd: string;
      topic: string;
      cdOrder: number;
      totalCount: number;
      learnedCount: number;
      remainingNewCount: number;
      cefrCounts: Record<CefrLevel, number>;
    }
  >();

  for (const item of items) {
    const key = getItemTopicKey(item);
    const cdNorm = normalizeCdLabel(item.cd);
    const cdOrder = extractCdSortOrder(cdNorm);
    const level = normalizeCefrLevel(item.cefr);
    const isNew = isNewItemForLearnTab(statesMap[item.item_id]);

    let bucket = map.get(key);
    if (!bucket) {
      bucket = {
        cd: cdNorm,
        topic: key,
        cdOrder,
        totalCount: 0,
        learnedCount: 0,
        remainingNewCount: 0,
        cefrCounts: { B1: 0, B2: 0, C1: 0, C2: 0 },
      };
      map.set(key, bucket);
    } else if (cdOrder < bucket.cdOrder) {
      bucket.cd = cdNorm;
      bucket.cdOrder = cdOrder;
    }

    bucket.totalCount++;
    bucket.cefrCounts[level]++;
    if (isNew) {
      bucket.remainingNewCount++;
    } else {
      bucket.learnedCount++;
    }
  }

  return Array.from(map.entries())
    .map(([key, b]) => ({
      key,
      cd: b.cd,
      topic: b.topic,
      cdOrder: b.cdOrder,
      totalCount: b.totalCount,
      learnedCount: b.learnedCount,
      remainingNewCount: b.remainingNewCount,
      isCompleted: b.totalCount > 0 && b.remainingNewCount === 0,
      cefrCounts: b.cefrCounts,
    }))
    .sort(
      (a, b) =>
        a.cdOrder - b.cdOrder || a.topic.localeCompare(b.topic, 'vi'),
    );
}

/**
 * Computes the 2-stage topic-based learning roadmap for Tab 2:
 * - Noob (FOUNDATION): Stage 1 (B1 -> B2 -> C1) -> unlock Stage 2 (C2)
 * - Pro (UNIVERSITY): Stage 1 (B2 -> C1) -> unlock Stage 2 (C2)
 * - Hacker (GOAT):
 *   - c1_to_c2: Stage 1 (C1) -> unlock Stage 2 (C2)
 *   - c2_direct: Direct C2 (+ C1 idioms/collocations/phrasal verbs when hackerKeepC1Phrases is true)
 */
export function computeLearnRoadmap(params: {
  lexicon: readonly LexicalItem[];
  statesMap: Readonly<Record<string, UserItemState>>;
  settings: Pick<
    AppSettings,
    'studyLevelMode' | 'hackerMode' | 'hackerKeepC1Phrases'
  >;
}): LearnRoadmapResult {
  const { lexicon, statesMap, settings } = params;
  const studyLevelMode: StudyLevelMode = settings.studyLevelMode ?? 'FOUNDATION';
  const hackerMode: HackerMode =
    settings.hackerMode === 'c2_direct' ? 'c2_direct' : 'c1_to_c2';
  const hackerKeepC1Phrases: boolean = settings.hackerKeepC1Phrases !== false;

  const isNew = (it: LexicalItem) => isNewItemForLearnTab(statesMap[it.item_id]);

  // Special direct mode: Hacker -> Nhảy thẳng C2
  if (studyLevelMode === 'GOAT' && hackerMode === 'c2_direct') {
    const c2DirectPool: LexicalItem[] = [];
    let c1PhrasesIncludedCount = 0;

    for (const item of lexicon) {
      if (item.isCustom) {
        c2DirectPool.push(item);
        continue;
      }
      const level = normalizeCefrLevel(item.cefr);
      if (level === 'C2') {
        c2DirectPool.push(item);
      } else if (level === 'C1' && hackerKeepC1Phrases && isPhraseOrIdiom(item)) {
        c2DirectPool.push(item);
        c1PhrasesIncludedCount++;
      }
    }

    const total = c2DirectPool.length;
    const remainingNew = c2DirectPool.filter(isNew).length;
    const learned = total - remainingNew;
    const progressPct = total > 0 ? Math.round((learned / total) * 100) : 100;

    return {
      studyLevelMode,
      hackerMode,
      hackerKeepC1Phrases,
      hasTwoStages: false,
      activeStage: 2,
      stage1Completed: true,
      stage1Total: 0,
      stage1Learned: 0,
      stage1RemainingNew: 0,
      stage2Total: total,
      stage2Learned: learned,
      stage2RemainingNew: remainingNew,
      activeStageTotal: total,
      activeStageLearned: learned,
      activeStageRemainingNew: remainingNew,
      activeStageProgressPct: progressPct,
      activeStageTitle: hackerKeepC1Phrases
        ? 'Hacker: Nhảy thẳng C2 (+ Cụm/Idiom C1)'
        : 'Hacker: Thuần C2',
      activeStageSubtitle: hackerKeepC1Phrases
        ? `Gồm toàn bộ C2 và ${c1PhrasesIncludedCount.toLocaleString('vi-VN')} Idiom / Collocation / Phrasal Verb bậc C1 (bỏ qua từ đơn C1).`
        : 'Chỉ giữ thuần từ vựng & cụm từ bậc C2 theo từng chủ đề.',
      c1PhrasesIncludedCount,
      congratsKey: null,
      congratsTitle: '',
      congratsMessage: '',
      activePool: c2DirectPool,
      topics: buildTopicSummaries(c2DirectPool, statesMap),
    };
  }

  // Standard 2-Stage Roadmap (Noob, Pro, or Hacker c1_to_c2)
  const stage1Items: LexicalItem[] = [];
  const stage2Items: LexicalItem[] = [];

  for (const item of lexicon) {
    if (item.isCustom) {
      stage1Items.push(item);
      continue;
    }
    const level = normalizeCefrLevel(item.cefr);
    if (level === 'C2') {
      stage2Items.push(item);
      continue;
    }
    if (studyLevelMode === 'FOUNDATION') {
      // B1, B2, C1
      stage1Items.push(item);
    } else if (studyLevelMode === 'UNIVERSITY') {
      // B2, C1
      if (level === 'B2' || level === 'C1') {
        stage1Items.push(item);
      }
    } else {
      // GOAT (c1_to_c2): C1 only in Stage 1
      if (level === 'C1') {
        stage1Items.push(item);
      }
    }
  }

  const stage1Total = stage1Items.length;
  const stage1RemainingNew = stage1Items.filter(isNew).length;
  const stage1Learned = stage1Total - stage1RemainingNew;
  const stage1Completed = stage1Total > 0 && stage1RemainingNew === 0;

  const stage2Total = stage2Items.length;
  const stage2RemainingNew = stage2Items.filter(isNew).length;
  const stage2Learned = stage2Total - stage2RemainingNew;

  const activeStage: 1 | 2 =
    stage1Completed && stage2Total > 0 ? 2 : 1;
  const activePool = activeStage === 2 ? stage2Items : stage1Items;
  const activeStageTotal = activeStage === 2 ? stage2Total : stage1Total;
  const activeStageLearned = activeStage === 2 ? stage2Learned : stage1Learned;
  const activeStageRemainingNew =
    activeStage === 2 ? stage2RemainingNew : stage1RemainingNew;
  const activeStageProgressPct =
    activeStageTotal > 0
      ? Math.round((activeStageLearned / activeStageTotal) * 100)
      : 100;

  let activeStageTitle = '';
  let activeStageSubtitle = '';
  let congratsKey: StageCongratsKey = 'FOUNDATION';
  let congratsTitle = 'Mở khóa Chặng 2: Chinh phục C2!';
  let congratsMessage =
    'Chúc mừng bạn đã chinh phục 100% từ vựng theo chủ đề từ mức C1 đổ xuống! Đã mở khóa chặng C2!';

  if (studyLevelMode === 'FOUNDATION') {
    congratsKey = 'FOUNDATION';
    activeStageTitle =
      activeStage === 1
        ? 'Chặng 1/2: Noob (B1 → B2 → C1)'
        : 'Chặng 2/2: Chinh phục C2';
    activeStageSubtitle =
      activeStage === 1
        ? `Học trọn từng chủ đề theo thứ tự tăng dần B1 → B2 → C1. Xong 100% sẽ mở khóa ${stage2Total} từ C2.`
        : 'Bạn đã hoàn tất toàn bộ B1–C1! Đang chinh phục kho C2 theo từng chủ đề.';
  } else if (studyLevelMode === 'UNIVERSITY') {
    congratsKey = 'UNIVERSITY';
    congratsMessage =
      'Chúc mừng bạn đã chinh phục 100% từ vựng theo chủ đề từ mức C1 đổ xuống (B2–C1)! Đã mở khóa chặng C2!';
    activeStageTitle =
      activeStage === 1
        ? 'Chặng 1/2: Pro (B2 → C1)'
        : 'Chặng 2/2: Chinh phục C2';
    activeStageSubtitle =
      activeStage === 1
        ? `Học trọn từng chủ đề theo thứ tự B2 → C1. Xong 100% sẽ mở khóa ${stage2Total} từ C2.`
        : 'Bạn đã hoàn tất toàn bộ B2–C1! Đang chinh phục kho C2 theo từng chủ đề.';
  } else {
    congratsKey = 'GOAT_C1_TO_C2';
    congratsMessage =
      'Chúc mừng bạn đã chinh phục 100% từ vựng theo chủ đề mức C1! Đã mở khóa chặng C2!';
    activeStageTitle =
      activeStage === 1
        ? 'Chặng 1/2: Hacker (C1)'
        : 'Chặng 2/2: Chinh phục C2';
    activeStageSubtitle =
      activeStage === 1
        ? `Hoàn tất 100% từ bậc C1 theo từng chủ đề để tự động mở khóa ${stage2Total} từ C2.`
        : 'Bạn đã hoàn tất toàn bộ C1! Đang chinh phục đỉnh cao C2 theo từng chủ đề.';
  }

  return {
    studyLevelMode,
    hackerMode,
    hackerKeepC1Phrases,
    hasTwoStages: true,
    activeStage,
    stage1Completed,
    stage1Total,
    stage1Learned,
    stage1RemainingNew,
    stage2Total,
    stage2Learned,
    stage2RemainingNew,
    activeStageTotal,
    activeStageLearned,
    activeStageRemainingNew,
    activeStageProgressPct,
    activeStageTitle,
    activeStageSubtitle,
    c1PhrasesIncludedCount: 0,
    congratsKey,
    congratsTitle,
    congratsMessage,
    activePool,
    topics: buildTopicSummaries(activePool, statesMap),
  };
}

/**
 * Selects the next batch of NEW words strictly from the selected topic,
 * ordered strictly ascending by normalized CEFR level (B1 -> B2 -> C1 -> C2), then STT.
 * Lightly prefers avoiding confusion-set collisions within the same CEFR tier when alternatives exist.
 */
export function selectTopicNewBatch(params: {
  activePool: readonly LexicalItem[];
  topicKey: string;
  statesMap: Readonly<Record<string, UserItemState>>;
  limit: number | null;
  introducedTodayCount: number;
  batchSize?: number;
}): LexicalItem[] {
  const {
    activePool,
    topicKey,
    statesMap,
    limit,
    introducedTodayCount,
    batchSize = NEW_BATCH_SIZE,
  } = params;

  const remainingDailyQuota =
    limit === null
      ? batchSize
      : Math.max(0, limit - introducedTodayCount);

  if (remainingDailyQuota === 0) return [];

  const targetSize = Math.min(batchSize, remainingDailyQuota);

  const eligible = activePool
    .filter(
      (item) =>
        getItemTopicKey(item) === topicKey &&
        isNewItemForLearnTab(statesMap[item.item_id]),
    )
    .sort((a, b) => {
      const rankDiff =
        CEFR_RANK[normalizeCefrLevel(a.cefr)] -
        CEFR_RANK[normalizeCefrLevel(b.cefr)];
      if (rankDiff !== 0) return rankDiff;
      return a.stt - b.stt;
    });

  if (eligible.length <= targetSize) {
    return eligible;
  }

  // Group strictly by CEFR tier so we NEVER pull a higher CEFR word before lower CEFR words in the same topic,
  // while still preferring non-confusable items within the same CEFR tier.
  const selected: LexicalItem[] = [];
  const blockedIds = new Set<string>();
  const blockedTargets = new Set<string>();
  const tiers: readonly CefrLevel[] = ['B1', 'B2', 'C1', 'C2'];

  for (const tier of tiers) {
    if (selected.length >= targetSize) break;
    const tierItems = eligible.filter(
      (it) => normalizeCefrLevel(it.cefr) === tier,
    );
    if (tierItems.length === 0) continue;

    const pickedInTier = new Set<string>();

    // Pass 1: conflict-free items inside this CEFR tier
    for (const candidate of tierItems) {
      if (selected.length >= targetSize) break;
      if (hasConfusionConflict(candidate, blockedIds, blockedTargets)) {
        continue;
      }
      selected.push(candidate);
      pickedInTier.add(candidate.item_id);
      registerBlockedConfusion(candidate, blockedIds, blockedTargets);
    }

    // Pass 2: remaining items inside this CEFR tier
    for (const candidate of tierItems) {
      if (selected.length >= targetSize) break;
      if (pickedInTier.has(candidate.item_id)) continue;
      selected.push(candidate);
      pickedInTier.add(candidate.item_id);
      registerBlockedConfusion(candidate, blockedIds, blockedTargets);
    }
  }

  return selected;
}

