import { MS_PER_DAY, retrievability } from './fsrs6';
import {
  addStudyDays,
  getLocalStudyDay as getStudyDayKey,
  isItemInLevelMode,
} from './queue';
import type {
  AppSettings,
  CefrLevel,
  FsrsGrade,
  GameMode,
  LexicalGroup,
  LexicalItem,
  PhysicsTag,
  ReviewLog,
  StudyLevelMode,
  UserItemState,
} from '../types';

// ============================================================================
// 1. RETRIEVAL-WEIGHTED ANTI-GRIND XP
// ============================================================================

export interface RetrievalXpResult {
  xp: number;
  baseXp: number;
  delayMult: number;
  gradeMult: number;
  antiGrindMult: number;
  overReviewCountToday: number;
  antiGrindCapped: boolean;
}

const BASE_XP_BY_GAME: Record<GameMode, number> = {
  G1: 5,
  G3: 5,
  G2: 10,
  G5: 10,
  G6: 10,
  G4: 15,
  G7: 15,
  G8: 15,
  G9: 15,
};

const PRODUCTION_OR_CONTEXT_GAMES: ReadonlySet<GameMode> = new Set([
  'G4',
  'G5',
  'G6',
  'G7',
  'G8',
  'G9',
]);

/**
 * Counts how many valid over-reviewed (R > 0.95) reviews have already occurred
 * on the current study day (04:00 AM rollover).
 */
export function countOverReviewsToday(
  reviewLogs: readonly ReviewLog[],
  studyDay: string,
): number {
  let count = 0;
  for (const log of reviewLogs) {
    if (log.entry_type !== 'REVIEW' || log.voided) continue;
    if (getStudyDayKey(log.timestamp) !== studyDay) continue;
    if (log.retrievability_at_review > 0.95 && log.prev_state.state === 'REVIEW') {
      count += 1;
    }
  }
  return count;
}

/**
 * Retrieval-Weighted Anti-Grind XP:
 * XP = BaseXP(G1,G3=5 | G2,G5,G6=10 | G4,G7,G8,G9=15)
 *    * DelayMult(t<1d: 0.5 | 1-6d: 1.0 | 7-29d: 1.5 | >=30d: 2.0)
 *    * GradeMult(Again: 0 | Hard: 0.7 | Good: 1.0 | Easy: 1.2)
 *    * AntiGrind(R > 0.95 -> 0.1x, and 0x after 5 such reviews/day)
 */
export function computeRetrievalWeightedXp(params: {
  gameMode: GameMode;
  elapsedDays: number;
  grade: FsrsGrade;
  retrievabilityAtReview: number;
  prevCardState: UserItemState['state'];
  overReviewCountToday: number;
}): RetrievalXpResult {
  const {
    gameMode,
    elapsedDays,
    grade,
    retrievabilityAtReview,
    prevCardState,
    overReviewCountToday,
  } = params;

  const baseXp = BASE_XP_BY_GAME[gameMode] ?? 10;

  const delayMult =
    elapsedDays < 1
      ? 0.5
      : elapsedDays < 7
        ? 1.0
        : elapsedDays < 30
          ? 1.5
          : 2.0;

  const gradeMult =
    grade === 1 ? 0 : grade === 2 ? 0.7 : grade === 3 ? 1.0 : 1.2;

  const isOverReview =
    prevCardState === 'REVIEW' && retrievabilityAtReview > 0.95;

  let antiGrindMult = 1.0;
  let antiGrindCapped = false;
  if (isOverReview) {
    if (overReviewCountToday >= 5) {
      antiGrindMult = 0;
      antiGrindCapped = true;
    } else {
      antiGrindMult = 0.1;
    }
  }

  const rawXp = baseXp * delayMult * gradeMult * antiGrindMult;
  const xp = grade === 1 || antiGrindMult === 0 ? 0 : Math.max(1, Math.round(rawXp));

  return {
    xp,
    baseXp,
    delayMult,
    gradeMult,
    antiGrindMult,
    overReviewCountToday,
    antiGrindCapped,
  };
}

// ============================================================================
// 2. 10 COMPETENCY LEVELS (DUAL CONDITION: XP + CONSOLIDATED S >= 14 DAYS)
// ============================================================================

export interface CompetencyLevelSpec {
  level: number;
  title: string;
  minXp: number;
  minConsolidated: number; // cards with stability >= 14 days
}

export const COMPETENCY_LEVELS: readonly CompetencyLevelSpec[] = [
  { level: 1, title: 'Tân Binh Căn 3', minXp: 0, minConsolidated: 0 },
  { level: 2, title: 'Khai Phá Từ Vựng', minXp: 150, minConsolidated: 5 },
  { level: 3, title: 'Người Giữ Nhịp', minXp: 450, minConsolidated: 15 },
  { level: 4, title: 'Thợ Rèn Ngữ Cảnh', minXp: 1000, minConsolidated: 35 },
  { level: 5, title: 'Thám Tử Phá Bẫy', minXp: 1900, minConsolidated: 70 },
  { level: 6, title: 'Kiến Trúc Sư Câu', minXp: 3200, minConsolidated: 120 },
  { level: 7, title: 'Chiến Binh Bứt Phá', minXp: 5000, minConsolidated: 200 },
  { level: 8, title: 'Học Giả B2–C1', minXp: 7500, minConsolidated: 350 },
  { level: 9, title: 'Bậc Thầy Truy Hồi', minXp: 11000, minConsolidated: 550 },
  { level: 10, title: 'Đỉnh Cao Căn 3', minXp: 16000, minConsolidated: 800 },
] as const;

export interface CompetencyLevelStatus {
  current: CompetencyLevelSpec;
  next: CompetencyLevelSpec | null;
  totalXp: number;
  consolidatedCount: number;
  xpProgressPct: number;
  consolidatedProgressPct: number;
  xpMetForNext: boolean;
  consolidatedMetForNext: boolean;
}

export function countConsolidatedWords(
  statesMap: Readonly<Record<string, UserItemState>>,
  scopedLexicon?: readonly LexicalItem[],
): number {
  let count = 0;
  if (scopedLexicon) {
    for (const item of scopedLexicon) {
      const st = statesMap[item.item_id];
      if (st && !st.suspended && st.stability >= 14) {
        count += 1;
      }
    }
    return count;
  }
  for (const st of Object.values(statesMap)) {
    if (!st.suspended && st.stability >= 14) {
      count += 1;
    }
  }
  return count;
}

/**
 * Dual-condition Competency Leveling:
 * Requires BOTH cumulative XP AND consolidated words (S >= 14d) to advance.
 */
export function computeCompetencyLevel(
  totalXp: number,
  consolidatedCount: number,
): CompetencyLevelStatus {
  let current = COMPETENCY_LEVELS[0];
  for (const spec of COMPETENCY_LEVELS) {
    if (totalXp >= spec.minXp && consolidatedCount >= spec.minConsolidated) {
      current = spec;
    } else {
      break;
    }
  }

  const next =
    current.level < COMPETENCY_LEVELS.length
      ? COMPETENCY_LEVELS[current.level]
      : null;

  if (!next) {
    return {
      current,
      next: null,
      totalXp,
      consolidatedCount,
      xpProgressPct: 100,
      consolidatedProgressPct: 100,
      xpMetForNext: true,
      consolidatedMetForNext: true,
    };
  }

  const xpSpan = Math.max(1, next.minXp - current.minXp);
  const wordSpan = Math.max(1, next.minConsolidated - current.minConsolidated);

  const xpProgressPct = Math.min(
    100,
    Math.max(0, Math.round(((totalXp - current.minXp) / xpSpan) * 100)),
  );
  const consolidatedProgressPct = Math.min(
    100,
    Math.max(
      0,
      Math.round(((consolidatedCount - current.minConsolidated) / wordSpan) * 100),
    ),
  );

  return {
    current,
    next,
    totalXp,
    consolidatedCount,
    xpProgressPct,
    consolidatedProgressPct,
    xpMetForNext: totalXp >= next.minXp,
    consolidatedMetForNext: consolidatedCount >= next.minConsolidated,
  };
}

// ============================================================================
// 3. ADAPTIVE STREAK + FREEZE SHIELDS (MAX 2) + 24H REDEMPTION QUEST
// ============================================================================

export interface AdaptiveStreakStatus {
  currentStreak: number;
  bestStreak: number;
  shields: number;
  maxShields: number;
  daysToNextShield: number;
  todayValidReviews: number;
  todayAccuracyPct: number;
  todayThreshold: number;
  todaySecured: boolean;
  redemptionActive: boolean;
  redemptionTargetStreak: number;
  redemptionCompleted: boolean;
}

function getValidReviewsByStudyDay(
  reviewLogs: readonly ReviewLog[],
): Map<string, ReviewLog[]> {
  const revertedIds = new Set<string>();
  for (const log of reviewLogs) {
    if (log.entry_type === 'UNDO' && log.target_log_id) {
      revertedIds.add(log.target_log_id);
    }
  }
  const byDay = new Map<string, ReviewLog[]>();
  for (const log of reviewLogs) {
    if (log.entry_type !== 'REVIEW' || log.voided || revertedIds.has(log.log_id)) {
      continue;
    }
    const day = getStudyDayKey(log.timestamp);
    const list = byDay.get(day);
    if (list) list.push(log);
    else byDay.set(day, [log]);
  }
  return byDay;
}

/**
 * Adaptive Streak (SDT-aligned, no punitive hearts):
 * - Daily keep-streak threshold: 10 valid reviews/day (or clearing the entire due queue if < 10 cards).
 * - Freeze Shields: max 2 shields; auto-awarded after every 5 consecutive on-time days.
 * - Streak break when shields == 0 -> opens 24h Streak Redemption quest (clear today's queue with >= 80% accuracy).
 */
export function computeAdaptiveStreak(params: {
  reviewLogs: readonly ReviewLog[];
  remainingDueCount: number;
  studyDay: string;
}): AdaptiveStreakStatus {
  const { reviewLogs, remainingDueCount, studyDay } = params;
  const byDay = getValidReviewsByStudyDay(reviewLogs);

  const todayLogs = byDay.get(studyDay) ?? [];
  const todayValidReviews = todayLogs.length;
  const todayCorrect = todayLogs.filter((l) => l.grade >= 2).length;
  const todayAccuracyPct =
    todayValidReviews > 0
      ? Math.round((todayCorrect / todayValidReviews) * 100)
      : 0;

  const totalDueWorkloadToday = todayValidReviews + remainingDueCount;
  const todayThreshold =
    totalDueWorkloadToday > 0 && totalDueWorkloadToday < 10
      ? totalDueWorkloadToday
      : 10;

  const todayQueueCleared = remainingDueCount === 0 && todayValidReviews > 0;
  const todaySecured = todayValidReviews >= 10 || todayQueueCleared;

  // Walk past days chronologically from earliest activity day up to yesterday
  const pastDays = Array.from(byDay.keys())
    .filter((d) => d < studyDay)
    .sort();

  let streak = 0;
  let bestStreak = 0;
  let shields = 0;
  let consecutiveOnTime = 0;
  let brokenYesterday = false;
  let brokenStreakBefore = 0;

  if (pastDays.length > 0) {
    const yesterday = addStudyDays(studyDay, -1);
    let cursorDay = pastDays[0];
    // Safety bound of 400 days so corrupted timestamps never stall the browser
    const minStartDay = addStudyDays(studyDay, -400);
    if (cursorDay < minStartDay) cursorDay = minStartDay;

    while (cursorDay <= yesterday) {
      const dayCount = (byDay.get(cursorDay) ?? []).length;
      const qualified = dayCount >= 10 || (dayCount >= 4 && dayCount > 0);
      if (qualified) {
        streak += 1;
        consecutiveOnTime += 1;
        if (consecutiveOnTime % 5 === 0 && shields < 2) {
          shields += 1;
        }
        if (streak > bestStreak) bestStreak = streak;
        brokenYesterday = false;
      } else if (streak > 0) {
        if (shields > 0) {
          // Shield absorbs the missed day without breaking the streak
          shields -= 1;
          consecutiveOnTime = 0;
          brokenYesterday = false;
        } else {
          if (cursorDay === yesterday) {
            brokenYesterday = true;
            brokenStreakBefore = streak;
          } else {
            brokenYesterday = false;
            brokenStreakBefore = 0;
          }
          streak = 0;
          consecutiveOnTime = 0;
        }
      }
      cursorDay = addStudyDays(cursorDay, 1);
    }
  }

  // Evaluate 24h Redemption Quest when streak broke yesterday with 0 shields
  const redemptionCompleted =
    brokenYesterday &&
    brokenStreakBefore > 0 &&
    remainingDueCount === 0 &&
    todayValidReviews > 0 &&
    todayAccuracyPct >= 80;

  const redemptionActive =
    brokenYesterday && brokenStreakBefore > 0 && !redemptionCompleted;

  let currentStreak = streak;
  if (redemptionCompleted) {
    currentStreak = brokenStreakBefore + 1;
    consecutiveOnTime = 1;
  } else if (todaySecured) {
    currentStreak = streak + 1;
    consecutiveOnTime += 1;
    if (consecutiveOnTime % 5 === 0 && shields < 2) {
      shields += 1;
    }
  }

  if (currentStreak > bestStreak) bestStreak = currentStreak;
  const daysToNextShield =
    shields >= 2 ? 0 : 5 - (consecutiveOnTime % 5);

  return {
    currentStreak,
    bestStreak,
    shields,
    maxShields: 2,
    daysToNextShield,
    todayValidReviews,
    todayAccuracyPct,
    todayThreshold,
    todaySecured,
    redemptionActive,
    redemptionTargetStreak: brokenStreakBefore,
    redemptionCompleted,
  };
}

// ============================================================================
// 4. 3 DAILY QUESTS (SDT: COMPETENCE, DEPTH, AUTONOMY)
// ============================================================================

export interface DailyQuestItem {
  id: 'retention' | 'depth' | 'autonomy';
  title: string;
  subtitle: string;
  progressText: string;
  progressPct: number;
  completed: boolean;
}

export function computeDailyQuests(params: {
  reviewLogs: readonly ReviewLog[];
  statesMap: Readonly<Record<string, UserItemState>>;
  remainingDueCount: number;
  introducedTodayCount: number;
  settings: AppSettings;
  studyDay: string;
}): DailyQuestItem[] {
  const {
    reviewLogs,
    statesMap,
    remainingDueCount,
    introducedTodayCount,
    settings,
    studyDay,
  } = params;

  const byDay = getValidReviewsByStudyDay(reviewLogs);
  const todayLogs = byDay.get(studyDay) ?? [];
  const todayTotal = todayLogs.length;

  // Quest 1: Bảo toàn — clear >= 80% due cards OR >= 15 reviews today
  const estimatedInitialDue = todayTotal + remainingDueCount;
  const dueClearedPct =
    estimatedInitialDue > 0
      ? Math.round((todayTotal / estimatedInitialDue) * 100)
      : todayTotal > 0
        ? 100
        : 0;
  const q1Done = (estimatedInitialDue > 0 && dueClearedPct >= 80) || todayTotal >= 15;
  const q1Pct = q1Done
    ? 100
    : Math.max(
        Math.min(100, Math.round((todayTotal / 15) * 100)),
        Math.min(100, Math.round((dueClearedPct / 80) * 100)),
      );

  // Quest 2: Chiều sâu — 1 production/contextual session (>= 5 items in G4..G9) with >= 80% accuracy
  const prodLogs = todayLogs.filter(
    (l) => l.game_mode && PRODUCTION_OR_CONTEXT_GAMES.has(l.game_mode),
  );
  const prodCorrect = prodLogs.filter((l) => l.grade >= 2).length;
  const prodAcc =
    prodLogs.length > 0 ? Math.round((prodCorrect / prodLogs.length) * 100) : 0;
  const q2Done = prodLogs.length >= 5 && prodAcc >= 80;
  const q2Pct = q2Done
    ? 100
    : Math.min(95, Math.round((Math.min(prodLogs.length, 5) / 5) * 100));

  // Quest 3: Tự chọn — introduce >= 1 batch (5 words) when unlimited (or daily_new_limit if set) OR clear 5 Boss Leech reviews
  const newTarget =
    settings.daily_new_limit === null ? 5 : Math.max(5, settings.daily_new_limit);
  const bossReviewsToday = todayLogs.filter((l) => {
    const st = statesMap[l.item_id];
    return (
      l.prev_state.boss_active ||
      l.prev_state.lapses >= 4 ||
      Boolean(st?.boss_active) ||
      Boolean(l.boss_defeated)
    );
  }).length;

  const q3Done = introducedTodayCount >= newTarget || bossReviewsToday >= 5;
  const q3Pct = q3Done
    ? 100
    : Math.max(
        Math.min(100, Math.round((introducedTodayCount / newTarget) * 100)),
        Math.min(100, Math.round((bossReviewsToday / 5) * 100)),
      );

  return [
    {
      id: 'retention',
      title: '1. Bảo toàn trí nhớ',
      subtitle: 'Dọn ≥ 80% thẻ đến hạn hôm nay hoặc hoàn thành ≥ 15 lượt ôn.',
      progressText: `${todayTotal} lượt · ${dueClearedPct}% hàng đợi`,
      progressPct: q1Pct,
      completed: q1Done,
    },
    {
      id: 'depth',
      title: '2. Chiều sâu sản sinh',
      subtitle: 'Hoàn thành ≥ 5 câu ngữ cảnh/sản sinh (G4–G9) đạt ≥ 80% chính xác.',
      progressText: `${prodLogs.length}/5 câu · ${prodAcc}% đúng`,
      progressPct: q2Pct,
      completed: q2Done,
    },
    {
      id: 'autonomy',
      title: '3. Tự chọn lộ trình',
      subtitle:
        settings.daily_new_limit === null
          ? 'Nạp ít nhất 1 lô (5 từ mới) HOẶC xử lý 5 lượt Boss Leech.'
          : `Nạp đủ hạn mức (${newTarget} từ mới) HOẶC xử lý 5 lượt Boss Leech.`,
      progressText: `Mới: ${introducedTodayCount}/${newTarget} · Boss: ${bossReviewsToday}/5`,
      progressPct: q3Pct,
      completed: q3Done,
    },
  ];
}

// ============================================================================
// 5. DYNAMIC VERIFICATION MILESTONES (100 / 250 / 500 / 1000+ BASED ON LEXICON)
// ============================================================================

export interface MilestoneStep {
  target: number;
  exposedPct: number;
  masteredPct: number;
  exposedReached: boolean;
  masteredReached: boolean;
}

export interface MilestoneSummary {
  totalLexicon: number;
  exposedCount: number;
  masteredCount: number;
  consolidatedCount: number;
  nextMilestone: number;
  steps: MilestoneStep[];
}

export function isVerifiedMastered(state: UserItemState | undefined): boolean {
  if (!state || state.suspended) return false;
  if (state.is_mastered) return true;
  const allGatesPassed =
    state.gates.F1.passed &&
    state.gates.F2.passed &&
    state.gates.F3.passed &&
    state.gates.F4.passed;
  return state.stability >= 21 && allGatesPassed;
}

export function computeMilestones(
  lexicon: readonly LexicalItem[],
  statesMap: Readonly<Record<string, UserItemState>>,
): MilestoneSummary {
  const totalLexicon = lexicon.length;
  let exposedCount = 0;
  let masteredCount = 0;
  let consolidatedCount = 0;

  for (const item of lexicon) {
    const st = statesMap[item.item_id];
    if (!st || st.suspended) continue;
    if (st.state !== 'NEW' || st.reps > 0) exposedCount += 1;
    if (st.stability >= 14) consolidatedCount += 1;
    if (isVerifiedMastered(st)) masteredCount += 1;
  }

  // Dynamic milestone targets up to 2,000+ words:
  // 100 / 250 / 500 / 1.000 / 1.500 / [Total words of active level mode] (e.g. 2.000 or 1.870)
  const baseMilestones = [100, 250, 500, 1000, 1500];
  let targets: number[];
  if (totalLexicon <= 20) {
    // Starter sample deck: show full 2,000-word milestone roadmap
    targets = [...baseMilestones, 2000];
  } else {
    targets = baseMilestones.filter((t) => t < totalLexicon);
    for (let step = 2000; step < totalLexicon; step += 500) {
      targets.push(step);
    }
    if (!targets.includes(totalLexicon)) {
      targets.push(totalLexicon);
    }
  }

  const steps: MilestoneStep[] = targets.map((target) => ({
    target,
    exposedPct: Math.min(100, Math.round((exposedCount / target) * 100)),
    masteredPct: Math.min(100, Math.round((masteredCount / target) * 100)),
    exposedReached: exposedCount >= target,
    masteredReached: masteredCount >= target,
  }));

  const nextMilestone =
    targets.find((t) => masteredCount < t) ?? targets[targets.length - 1];

  return {
    totalLexicon,
    exposedCount,
    masteredCount,
    consolidatedCount,
    nextMilestone,
    steps,
  };
}

// ============================================================================
// 6. RETENTION ANALYTICS (K_hat, True Retention 7d/30d, 5-Tier S, 4D Heatmap, 14d Forecast)
// ============================================================================

export interface TrueRetentionWindow {
  days: 7 | 30;
  retentionPct: number | null;
  passedCount: number;
  totalCount: number;
  meetsTarget: boolean;
}

export interface StabilityTierBar {
  id: 'new' | 'forming' | 'familiar' | 'solid' | 'longterm';
  label: string;
  rangeLabel: string;
  count: number;
  pct: number;
}

export interface HeatmapCell {
  key: string;
  label: string;
  sublabel?: string;
  itemCount: number;
  reviewCount: number;
  errorCount: number;
  accuracyPct: number | null;
  severity: 'none' | 'strong' | 'watch' | 'weak';
}

export interface ForecastDayPoint {
  dayOffset: number;
  studyDay: string;
  shortLabel: string;
  weekdayLabel: string;
  dueCount: number;
  isEasyDay: boolean;
}

export interface RetentionAnalyticsResult {
  kHat: number;
  lexiconTotal: number;
  studyLevelMode: StudyLevelMode;
  skippedB1Count: number;
  skippedCount: number;
  kHatPct: number;
  targetRetentionPct: number;
  trueRetention7d: TrueRetentionWindow;
  trueRetention30d: TrueRetentionWindow;
  stabilityTiers: StabilityTierBar[];
  heatmapTopics: HeatmapCell[];
  heatmapCefr: HeatmapCell[];
  heatmapGroups: HeatmapCell[];
  heatmapPhysics: HeatmapCell[];
  physicsNoneCount: number;
  forecast14d: ForecastDayPoint[];
  maxForecastDue: number;
}

const GROUP_LABELS: Record<LexicalGroup, string> = {
  COLLOCATION: 'Collocation',
  SINGLE_WORD: 'Từ đơn học thuật',
  PHRASAL_VERB: 'Cụm động từ',
  IDIOM: 'Thành ngữ (Idiom)',
};

const WEEKDAY_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;

function classifySeverity(
  accuracyPct: number | null,
  reviewCount: number,
): HeatmapCell['severity'] {
  if (accuracyPct === null || reviewCount === 0) return 'none';
  if (accuracyPct >= 85) return 'strong';
  if (accuracyPct >= 70) return 'watch';
  return 'weak';
}

export function computeRetentionAnalytics(params: {
  lexicon: readonly LexicalItem[];
  statesMap: Readonly<Record<string, UserItemState>>;
  reviewLogs: readonly ReviewLog[];
  settings: AppSettings;
  studyDay: string;
  nowMs?: number;
}): RetentionAnalyticsResult {
  const {
    lexicon,
    statesMap,
    reviewLogs,
    settings,
    studyDay,
    nowMs = Date.now(),
  } = params;

  const studyLevelMode: StudyLevelMode = settings.studyLevelMode ?? 'FOUNDATION';
  const scopedLexicon = lexicon.filter((item) =>
    isItemInLevelMode(item, studyLevelMode),
  );
  const skippedCount = Math.max(0, lexicon.length - scopedLexicon.length);
  const skippedB1Count =
    studyLevelMode === 'UNIVERSITY'
      ? skippedCount
      : studyLevelMode === 'GOAT'
        ? skippedCount
        : 0;

  const targetRetentionPct = Math.round(settings.desired_retention * 100);
  const itemById = new Map<string, LexicalItem>();
  for (const item of scopedLexicon) {
    itemById.set(item.item_id, item);
  }

  // 1. K_hat = sum(R_i) and 5-tier stability counts (scoped to active studyLevelMode)
  let kHat = 0;
  const tierCounts = {
    new: 0,
    forming: 0,
    familiar: 0,
    solid: 0,
    longterm: 0,
  };

  for (const item of scopedLexicon) {
    const st = statesMap[item.item_id];
    if (!st || st.suspended) continue;

    if (st.state === 'NEW' || st.stability <= 0) {
      tierCounts.new += 1;
      continue;
    }

    const elapsed =
      st.last_review !== null
        ? Math.max(0, (nowMs - st.last_review) / MS_PER_DAY)
        : 0;
    kHat += retrievability(elapsed, st.stability);

    if (st.stability < 3) tierCounts.forming += 1;
    else if (st.stability < 14) tierCounts.familiar += 1;
    else if (st.stability < 45) tierCounts.solid += 1;
    else tierCounts.longterm += 1;
  }

  const activeTotal = Math.max(1, scopedLexicon.length);
  const stabilityTiers: StabilityTierBar[] = [
    {
      id: 'new',
      label: 'Mới',
      rangeLabel: 'S = 0',
      count: tierCounts.new,
      pct: Math.round((tierCounts.new / activeTotal) * 100),
    },
    {
      id: 'forming',
      label: 'Hình thành',
      rangeLabel: '< 3d',
      count: tierCounts.forming,
      pct: Math.round((tierCounts.forming / activeTotal) * 100),
    },
    {
      id: 'familiar',
      label: 'Quen thuộc',
      rangeLabel: '3–13d',
      count: tierCounts.familiar,
      pct: Math.round((tierCounts.familiar / activeTotal) * 100),
    },
    {
      id: 'solid',
      label: 'Vững',
      rangeLabel: '14–44d',
      count: tierCounts.solid,
      pct: Math.round((tierCounts.solid / activeTotal) * 100),
    },
    {
      id: 'longterm',
      label: 'Dài hạn',
      rangeLabel: '≥ 45d',
      count: tierCounts.longterm,
      pct: Math.round((tierCounts.longterm / activeTotal) * 100),
    },
  ];

  // 2. Active valid review logs (non-voided, non-undone)
  const revertedIds = new Set<string>();
  for (const log of reviewLogs) {
    if (log.entry_type === 'UNDO' && log.target_log_id) {
      revertedIds.add(log.target_log_id);
    }
  }
  const activeLogs = reviewLogs.filter(
    (l) => l.entry_type === 'REVIEW' && !l.voided && !revertedIds.has(l.log_id),
  );

  // 3. True Retention (t >= 1 day spaced reviews) for 7d & 30d
  const computeWindow = (days: 7 | 30): TrueRetentionWindow => {
    const cutoff = nowMs - days * MS_PER_DAY;
    let totalCount = 0;
    let passedCount = 0;
    for (const log of activeLogs) {
      if (log.timestamp < cutoff) continue;
      if (!itemById.has(log.item_id)) continue;
      // Spaced review: elapsed_days >= 1 OR prev_state was REVIEW with >= 1d since last_review
      const elapsed = log.next_state.elapsed_days ?? 0;
      if (elapsed >= 1) {
        totalCount += 1;
        if (log.grade >= 2) passedCount += 1;
      }
    }
    const retentionPct =
      totalCount > 0 ? Math.round((passedCount / totalCount) * 1000) / 10 : null;
    return {
      days,
      retentionPct,
      passedCount,
      totalCount,
      meetsTarget:
        retentionPct !== null && retentionPct >= targetRetentionPct,
    };
  };

  const trueRetention7d = computeWindow(7);
  const trueRetention30d = computeWindow(30);

  // 4. 4-Dimensional Weakness Heatmap
  const topicBuckets = new Map<
    string,
    { label: string; sublabel: string; itemCount: number; reviews: number; errors: number }
  >();
  const cefrBuckets = new Map<
    CefrLevel,
    { itemCount: number; reviews: number; errors: number }
  >([
    ['B1', { itemCount: 0, reviews: 0, errors: 0 }],
    ['B2', { itemCount: 0, reviews: 0, errors: 0 }],
    ['C1', { itemCount: 0, reviews: 0, errors: 0 }],
    ['C2', { itemCount: 0, reviews: 0, errors: 0 }],
  ]);
  const groupBuckets = new Map<
    LexicalGroup,
    { itemCount: number; reviews: number; errors: number }
  >([
    ['COLLOCATION', { itemCount: 0, reviews: 0, errors: 0 }],
    ['SINGLE_WORD', { itemCount: 0, reviews: 0, errors: 0 }],
    ['PHRASAL_VERB', { itemCount: 0, reviews: 0, errors: 0 }],
    ['IDIOM', { itemCount: 0, reviews: 0, errors: 0 }],
  ]);
  const physicsBuckets = new Map<
    PhysicsTag,
    { itemCount: number; reviews: number; errors: number }
  >([
    ['Nhiệt', { itemCount: 0, reviews: 0, errors: 0 }],
    ['Khí', { itemCount: 0, reviews: 0, errors: 0 }],
    ['Từ', { itemCount: 0, reviews: 0, errors: 0 }],
    ['Hạt nhân', { itemCount: 0, reviews: 0, errors: 0 }],
  ]);

  let physicsNoneCount = 0;

  for (const item of scopedLexicon) {
    const topicKey = `${item.cd}::${item.topic}`;
    const tb = topicBuckets.get(topicKey);
    if (tb) tb.itemCount += 1;
    else {
      topicBuckets.set(topicKey, {
        label: item.topic,
        sublabel: item.cd,
        itemCount: 1,
        reviews: 0,
        errors: 0,
      });
    }

    const normCefr = (raw: string): CefrLevel | null => {
      const u = String(raw ?? '').trim().toUpperCase();
      if (u.startsWith('C2')) return 'C2';
      if (u.startsWith('C1')) return 'C1';
      if (u.startsWith('B2')) return 'B2';
      if (u.startsWith('B1')) return 'B1';
      return null;
    };

    const cefrKey = normCefr(item.cefr);
    const cb = cefrKey ? cefrBuckets.get(cefrKey) : undefined;
    if (cb) cb.itemCount += 1;

    const gb = groupBuckets.get(item.group);
    if (gb) gb.itemCount += 1;

    if (item.physics_tag === 'NONE') {
      physicsNoneCount += 1;
    } else {
      const pb = physicsBuckets.get(item.physics_tag);
      if (pb) pb.itemCount += 1;
    }
  }

  for (const log of activeLogs) {
    const item = itemById.get(log.item_id);
    if (!item) continue;
    const isErr = log.grade === 1 ? 1 : 0;

    const tb = topicBuckets.get(`${item.cd}::${item.topic}`);
    if (tb) {
      tb.reviews += 1;
      tb.errors += isErr;
    }

    const uCefr = String(item.cefr ?? '').trim().toUpperCase();
    const cefrKey: CefrLevel | null = uCefr.startsWith('C2')
      ? 'C2'
      : uCefr.startsWith('C1')
        ? 'C1'
        : uCefr.startsWith('B2')
          ? 'B2'
          : uCefr.startsWith('B1')
            ? 'B1'
            : null;
    const cb = cefrKey ? cefrBuckets.get(cefrKey) : undefined;
    if (cb) {
      cb.reviews += 1;
      cb.errors += isErr;
    }

    const gb = groupBuckets.get(item.group);
    if (gb) {
      gb.reviews += 1;
      gb.errors += isErr;
    }

    if (item.physics_tag !== 'NONE') {
      const pb = physicsBuckets.get(item.physics_tag);
      if (pb) {
        pb.reviews += 1;
        pb.errors += isErr;
      }
    }
  }

  const toHeatmapCell = (
    key: string,
    label: string,
    data: { itemCount: number; reviews: number; errors: number },
    sublabel?: string,
  ): HeatmapCell => {
    const acc =
      data.reviews > 0
        ? Math.round(((data.reviews - data.errors) / data.reviews) * 100)
        : null;
    return {
      key,
      label,
      sublabel,
      itemCount: data.itemCount,
      reviewCount: data.reviews,
      errorCount: data.errors,
      accuracyPct: acc,
      severity: classifySeverity(acc, data.reviews),
    };
  };

  const heatmapTopics = Array.from(topicBuckets.entries())
    .map(([key, v]) => toHeatmapCell(key, v.label, v, v.sublabel))
    .sort((a, b) => {
      const numA = Number((a.sublabel ?? '').replace(/\D+/g, '')) || 999;
      const numB = Number((b.sublabel ?? '').replace(/\D+/g, '')) || 999;
      return numA - numB || a.label.localeCompare(b.label, 'vi');
    });

  const visibleCefrLevels: readonly CefrLevel[] =
    studyLevelMode === 'GOAT'
      ? ['C1', 'C2']
      : studyLevelMode === 'UNIVERSITY'
        ? ['B2', 'C1', 'C2']
        : ['B1', 'B2', 'C1', 'C2'];

  const heatmapCefr = visibleCefrLevels.map((lvl) =>
    toHeatmapCell(lvl, `CEFR ${lvl}`, cefrBuckets.get(lvl)!),
  );

  const heatmapGroups = (
    ['COLLOCATION', 'SINGLE_WORD', 'PHRASAL_VERB', 'IDIOM'] as const
  ).map((g) => toHeatmapCell(g, GROUP_LABELS[g], groupBuckets.get(g)!));

  const heatmapPhysics = (
    ['Nhiệt', 'Khí', 'Từ', 'Hạt nhân'] as const
  ).map((p) => toHeatmapCell(p, `Vật lý 12 · ${p}`, physicsBuckets.get(p)!));

  // 5. 14-day review workload forecast (scoped to active studyLevelMode)
  const easyDaysSet = new Set(settings.easy_days ?? []);
  const forecastCounts = new Array<number>(14).fill(0);

  for (const item of scopedLexicon) {
    const st = statesMap[item.item_id];
    if (!st || st.suspended || st.state === 'NEW') continue;
    if (st.due <= nowMs) {
      forecastCounts[0] += 1;
    } else {
      const offsetDays = Math.floor((st.due - nowMs) / MS_PER_DAY);
      if (offsetDays >= 0 && offsetDays < 14) {
        forecastCounts[offsetDays] += 1;
      }
    }
  }

  const forecast14d: ForecastDayPoint[] = forecastCounts.map((dueCount, i) => {
    const dayKey = addStudyDays(studyDay, i);
    const [y, m, d] = dayKey.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const wd = dt.getDay();
    return {
      dayOffset: i,
      studyDay: dayKey,
      shortLabel: i === 0 ? 'Hôm nay' : `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`,
      weekdayLabel: WEEKDAY_VI[wd] ?? '',
      dueCount,
      isEasyDay: easyDaysSet.has(wd),
    };
  });

  const maxForecastDue = Math.max(1, ...forecast14d.map((p) => p.dueCount));

  return {
    kHat: Math.round(kHat * 10) / 10,
    lexiconTotal: scopedLexicon.length,
    studyLevelMode,
    skippedB1Count,
    skippedCount,
    kHatPct:
      scopedLexicon.length > 0
        ? Math.min(100, Math.round((kHat / scopedLexicon.length) * 100))
        : 0,
    targetRetentionPct,
    trueRetention7d,
    trueRetention30d,
    stabilityTiers,
    heatmapTopics,
    heatmapCefr,
    heatmapGroups,
    heatmapPhysics,
    physicsNoneCount,
    forecast14d,
    maxForecastDue,
  };
}
