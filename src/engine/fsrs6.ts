import type {
  CardState,
  FsrsGrade,
  GateKey,
  UserItemState,
} from '../types';

/**
 * 21 default FSRS-6 parameters (W[0]..W[20]).
 */
export const FSRS6_DEFAULT_WEIGHTS: readonly number[] = [
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722,
  0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425,
  0.0912, 0.0658, 0.1542,
] as const;

export const MS_PER_MINUTE = 60 * 1000;
export const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const DEFAULT_RETENTION_TARGET = 0.9;
export const DEFAULT_MAX_INTERVAL = 36500;
export const EXAM_COUNTDOWN_WINDOW_DAYS = 45;
export const DEFAULT_LEARNING_STEPS_MINUTES: readonly number[] = [1, 10] as const;
export const DEFAULT_RELEARNING_STEPS_MINUTES: readonly number[] = [10] as const;

export function getDecay(w: readonly number[] = FSRS6_DEFAULT_WEIGHTS): number {
  return -w[20];
}

export function getFactor(w: readonly number[] = FSRS6_DEFAULT_WEIGHTS): number {
  const decay = getDecay(w);
  return Math.pow(0.9, 1 / decay) - 1;
}

export const DECAY = getDecay(FSRS6_DEFAULT_WEIGHTS);
export const FACTOR = getFactor(FSRS6_DEFAULT_WEIGHTS);

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Retrievability R(t, S) = (1 + FACTOR * t / S) ^ DECAY
 */
export function retrievability(
  elapsedDays: number,
  stability: number,
  w: readonly number[] = FSRS6_DEFAULT_WEIGHTS,
): number {
  if (stability <= 0) return 0;
  const t = Math.max(0, elapsedDays);
  const decay = getDecay(w);
  const factor = getFactor(w);
  return Math.pow(1 + (factor * t) / stability, decay);
}

/**
 * Optimal interval I = max(1, min(I_max, round((S / FACTOR) * (R_target^(1/DECAY) - 1))))
 */
export function nextInterval(
  stability: number,
  desiredRetention: number = DEFAULT_RETENTION_TARGET,
  maxInterval: number = DEFAULT_MAX_INTERVAL,
  w: readonly number[] = FSRS6_DEFAULT_WEIGHTS,
): number {
  const decay = getDecay(w);
  const factor = getFactor(w);
  const safeS = Math.max(0.1, stability);
  const safeR = clamp(desiredRetention, 0.7, 0.99);
  const raw = (safeS / factor) * (Math.pow(safeR, 1 / decay) - 1);
  return Math.max(1, Math.min(maxInterval, Math.round(raw)));
}

/**
 * Initial stability S0(G) = W[G - 1]
 * Only called on LEARNING -> REVIEW graduation (anti-Again-tax).
 */
export function initS0(
  grade: FsrsGrade,
  w: readonly number[] = FSRS6_DEFAULT_WEIGHTS,
): number {
  return Math.max(0.1, w[grade - 1]);
}

/**
 * Initial difficulty D0(G) = clamp(W[4] - exp(W[5] * (G - 1)) + 1, 1, 10)
 * Only called on LEARNING -> REVIEW graduation (anti-Again-tax).
 */
export function initD0(
  grade: FsrsGrade,
  w: readonly number[] = FSRS6_DEFAULT_WEIGHTS,
): number {
  const raw = w[4] - Math.exp(w[5] * (grade - 1)) + 1;
  return clamp(raw, 1, 10);
}

/**
 * Next difficulty with linear damping and mean reversion toward D0(4).
 */
export function nextD(
  difficulty: number,
  grade: FsrsGrade,
  w: readonly number[] = FSRS6_DEFAULT_WEIGHTS,
): number {
  const deltaD = -w[6] * (grade - 3);
  const damped = difficulty + deltaD * ((10 - difficulty) / 9);
  const d0Easy = initD0(4, w);
  const reverted = w[7] * d0Easy + (1 - w[7]) * damped;
  return clamp(reverted, 1, 10);
}

/**
 * Post-recall stability (Hard=2, Good=3, Easy=4).
 */
export function nextS_recall(
  difficulty: number,
  stability: number,
  r: number,
  grade: 2 | 3 | 4,
  w: readonly number[] = FSRS6_DEFAULT_WEIGHTS,
): number {
  const hardPenalty = grade === 2 ? w[15] : 1;
  const easyBonus = grade === 4 ? w[16] : 1;
  const safeS = Math.max(0.1, stability);
  const safeR = clamp(r, 0, 1);

  const growthFactor =
    Math.exp(w[8]) *
    (11 - difficulty) *
    Math.pow(safeS, -w[9]) *
    (Math.exp(w[10] * (1 - safeR)) - 1) *
    hardPenalty *
    easyBonus;

  return Math.max(0.1, safeS * (1 + growthFactor));
}

/**
 * Post-lapse stability (Again=1), bounded below by 0.1 and above by S / exp(W[17] * W[18]).
 */
export function nextS_forget(
  difficulty: number,
  stability: number,
  r: number,
  w: readonly number[] = FSRS6_DEFAULT_WEIGHTS,
): number {
  const safeS = Math.max(0.1, stability);
  const safeD = clamp(difficulty, 1, 10);
  const safeR = clamp(r, 0, 1);

  const raw =
    w[11] *
    Math.pow(safeD, -w[12]) *
    (Math.pow(safeS + 1, w[13]) - 1) *
    Math.exp(w[14] * (1 - safeR));

  const upperBound = safeS / Math.exp(w[17] * w[18]);
  return Math.max(0.1, Math.min(raw, upperBound));
}

/**
 * Same-day review stability S'(S, G) = S * exp(W[17] * (G - 3 + W[18])) * S^(-W[19]).
 * For Good/Easy (G >= 3), stability growth multiplier is floored at 1.
 */
export function nextS_sameDay(
  stability: number,
  grade: FsrsGrade,
  w: readonly number[] = FSRS6_DEFAULT_WEIGHTS,
): number {
  const safeS = Math.max(0.1, stability);
  const factor =
    Math.exp(w[17] * (grade - 3 + w[18])) * Math.pow(safeS, -w[19]);
  const effectiveFactor = grade >= 3 ? Math.max(1, factor) : factor;
  return Math.max(0.1, safeS * effectiveFactor);
}

/**
 * Exam Countdown Cap (activated when examDaysRemaining is in 1..45 days).
 * Ensures cards are reviewed at least once safely before exam day and never exceed 45d.
 */
export function computeExamIntervalCap(
  examDaysRemaining: number | null | undefined,
): number | null {
  if (
    typeof examDaysRemaining !== 'number' ||
    !Number.isFinite(examDaysRemaining) ||
    examDaysRemaining <= 0 ||
    examDaysRemaining > EXAM_COUNTDOWN_WINDOW_DAYS
  ) {
    return null;
  }
  const wholeDays = Math.floor(examDaysRemaining);
  if (wholeDays <= 1) return 1;
  return Math.max(
    1,
    Math.min(EXAM_COUNTDOWN_WINDOW_DAYS, wholeDays - 1, Math.round(wholeDays * 0.85)),
  );
}

export interface FuzzBalanceOptions {
  enableFuzz?: boolean;
  dailyLoadByOffset?: Readonly<Record<number, number>>;
  maxInterval?: number;
  examDaysRemaining?: number | null;
  easyDays?: readonly number[];
  nowMs?: number;
  rng?: () => number;
}

export interface FuzzBalanceResult {
  intervalDays: number;
  minFuzzDays: number;
  maxFuzzDays: number;
  fuzzApplied: boolean;
  loadBalanced: boolean;
  examCapApplied: boolean;
  effectiveMaxInterval: number;
}

function filterOutEasyDays(
  candidates: readonly number[],
  easyDays: readonly number[] | undefined,
  nowMs: number,
): number[] {
  if (!easyDays || easyDays.length === 0 || easyDays.length >= 7) {
    return [...candidates];
  }
  const easySet = new Set(easyDays);
  const nonEasy = candidates.filter((dayOffset) => {
    const dow = new Date(nowMs + dayOffset * MS_PER_DAY).getDay();
    return !easySet.has(dow);
  });
  return nonEasy.length > 0 ? nonEasy : [...candidates];
}

/**
 * Applies Exam Countdown Cap (<= 45d), ±5% fuzzing when I >= 4,
 * Easy Days avoidance, and Load Balancing (choosing the least loaded day within the ±5% fuzz range).
 */
export function applyFuzzLoadBalanceAndExamCap(
  baseIntervalDays: number,
  options: FuzzBalanceOptions = {},
): FuzzBalanceResult {
  const {
    enableFuzz = true,
    dailyLoadByOffset,
    maxInterval = DEFAULT_MAX_INTERVAL,
    examDaysRemaining = null,
    easyDays,
    nowMs = Date.now(),
    rng = Math.random,
  } = options;

  const examCap = computeExamIntervalCap(examDaysRemaining);
  const effectiveMax = examCap !== null ? Math.min(maxInterval, examCap) : maxInterval;
  const examCapApplied = examCap !== null && baseIntervalDays > effectiveMax;
  const cappedBase = Math.max(1, Math.min(effectiveMax, Math.round(baseIntervalDays)));

  if (!enableFuzz || cappedBase < 4) {
    let resolvedDay = cappedBase;
    if (easyDays && easyDays.length > 0 && easyDays.length < 7) {
      const easySet = new Set(easyDays);
      const baseDow = new Date(nowMs + cappedBase * MS_PER_DAY).getDay();
      if (easySet.has(baseDow)) {
        // Gently shift within [1, effectiveMax] (±1..+2d) to avoid landing on an Easy Day
        const probes = [cappedBase + 1, cappedBase - 1, cappedBase + 2].filter(
          (d) => d >= 1 && d <= effectiveMax,
        );
        const nonEasyProbe = probes.find(
          (d) => !easySet.has(new Date(nowMs + d * MS_PER_DAY).getDay()),
        );
        if (nonEasyProbe !== undefined) {
          resolvedDay = nonEasyProbe;
        }
      }
    }

    return {
      intervalDays: resolvedDay,
      minFuzzDays: cappedBase,
      maxFuzzDays: cappedBase,
      fuzzApplied: false,
      loadBalanced: resolvedDay !== cappedBase,
      examCapApplied,
      effectiveMaxInterval: effectiveMax,
    };
  }

  const delta = Math.max(1, Math.round(cappedBase * 0.05));
  const minFuzzDays = Math.max(2, cappedBase - delta);
  const maxFuzzDays = Math.min(effectiveMax, cappedBase + delta);

  if (maxFuzzDays <= minFuzzDays) {
    return {
      intervalDays: minFuzzDays,
      minFuzzDays,
      maxFuzzDays: minFuzzDays,
      fuzzApplied: false,
      loadBalanced: false,
      examCapApplied,
      effectiveMaxInterval: effectiveMax,
    };
  }

  const rawCandidates: number[] = [];
  for (let d = minFuzzDays; d <= maxFuzzDays; d++) {
    rawCandidates.push(d);
  }
  const candidates = filterOutEasyDays(rawCandidates, easyDays, nowMs);

  if (dailyLoadByOffset && Object.keys(dailyLoadByOffset).length > 0) {
    let minLoad = Infinity;
    for (const day of candidates) {
      const load = dailyLoadByOffset[day] ?? 0;
      if (load < minLoad) minLoad = load;
    }
    const lowestLoadDays = candidates.filter(
      (day) => (dailyLoadByOffset[day] ?? 0) === minLoad,
    );
    const chosen =
      lowestLoadDays[Math.floor(clamp(rng(), 0, 0.999999) * lowestLoadDays.length)];
    return {
      intervalDays: chosen,
      minFuzzDays,
      maxFuzzDays,
      fuzzApplied: true,
      loadBalanced: true,
      examCapApplied,
      effectiveMaxInterval: effectiveMax,
    };
  }

  const chosen =
    candidates[Math.floor(clamp(rng(), 0, 0.999999) * candidates.length)];
  return {
    intervalDays: chosen,
    minFuzzDays,
    maxFuzzDays,
    fuzzApplied: true,
    loadBalanced: Boolean(easyDays && easyDays.length > 0 && candidates.length < rawCandidates.length),
    examCapApplied,
    effectiveMaxInterval: effectiveMax,
  };
}

export interface ScheduleReviewOptions {
  nowMs?: number;
  desiredRetention?: number;
  maxInterval?: number;
  examDaysRemaining?: number | null;
  easyDays?: readonly number[];
  enableFuzz?: boolean;
  dailyLoadByOffset?: Readonly<Record<number, number>>;
  learningStepsMinutes?: readonly number[];
  relearningStepsMinutes?: readonly number[];
  weights?: readonly number[];
  gate?: GateKey;
  hintLevel?: number;
  rng?: () => number;
}

export interface ScheduleReviewResult {
  nextState: UserItemState;
  retrievabilityAtReview: number;
  scheduledDays: number;
  graduated: boolean;
  sameDayReview: boolean;
  fuzzInfo: FuzzBalanceResult | null;
}

export function updateGates(
  gates: UserItemState['gates'],
  gate: GateKey | undefined,
  grade: FsrsGrade,
  nowMs: number,
  elapsedDays: number,
  hintLevel: number,
): UserItemState['gates'] {
  if (!gate) return gates;
  const current = gates[gate];
  const passedNow = grade >= 2;
  const spacedZeroHint = passedNow && elapsedDays >= 1 && hintLevel === 0;
  return {
    ...gates,
    [gate]: {
      passed: current.passed || passedNow,
      passes: current.passes + (passedNow ? 1 : 0),
      attempts: current.attempts + 1,
      last_passed_at: passedNow ? nowMs : current.last_passed_at,
      spaced_zero_hint_passes:
        (current.spaced_zero_hint_passes ?? 0) + (spacedZeroHint ? 1 : 0),
    },
  };
}

/**
 * Full FSRS-6 review scheduler with:
 * - Anti-Again-tax graduation (initS0/D0 only invoked on LEARNING -> REVIEW)
 * - Same-day stability formula
 * - Recall / Forget formulas with exact bounds
 * - Fuzzing ±5% (I >= 4) + Load Balancing + Exam Countdown Cap (<= 45d)
 * - 4-Gate (F1..F4) and Leech tracking
 */
export function scheduleReview(
  current: UserItemState,
  grade: FsrsGrade,
  options: ScheduleReviewOptions = {},
): ScheduleReviewResult {
  const {
    nowMs = Date.now(),
    desiredRetention = DEFAULT_RETENTION_TARGET,
    maxInterval = DEFAULT_MAX_INTERVAL,
    examDaysRemaining = null,
    easyDays,
    enableFuzz = true,
    dailyLoadByOffset,
    learningStepsMinutes = DEFAULT_LEARNING_STEPS_MINUTES,
    relearningStepsMinutes = DEFAULT_RELEARNING_STEPS_MINUTES,
    weights = FSRS6_DEFAULT_WEIGHTS,
    gate,
    hintLevel = 0,
    rng = Math.random,
  } = options;

  const elapsedDays =
    current.last_review !== null
      ? Math.max(0, (nowMs - current.last_review) / MS_PER_DAY)
      : 0;
  const updatedGates = updateGates(
    current.gates,
    gate,
    grade,
    nowMs,
    elapsedDays,
    hintLevel,
  );

  // --- Phase 1: NEW or LEARNING (anti-Again-tax: initS0/D0 only on graduation!) ---
  if (current.state === 'NEW' || current.state === 'LEARNING') {
    const steps =
      learningStepsMinutes.length > 0
        ? learningStepsMinutes
        : DEFAULT_LEARNING_STEPS_MINUTES;

    // Easy graduates directly to REVIEW with initS0(4) / initD0(4)
    if (grade === 4) {
      const s0 = initS0(4, weights);
      const d0 = initD0(4, weights);
      const rawI = nextInterval(s0, desiredRetention, maxInterval, weights);
      const fuzzInfo = applyFuzzLoadBalanceAndExamCap(rawI, {
        enableFuzz,
        dailyLoadByOffset,
        maxInterval,
        examDaysRemaining,
        easyDays,
        nowMs,
        rng,
      });

      const nextState: UserItemState = {
        ...current,
        state: 'REVIEW',
        stability: s0,
        difficulty: d0,
        reps: current.reps + 1,
        scheduled_days: fuzzInfo.intervalDays,
        elapsed_days: elapsedDays,
        last_review: nowMs,
        due: nowMs + fuzzInfo.intervalDays * MS_PER_DAY,
        learning_step: 0,
        gates: updatedGates,
        updated_at: nowMs,
      };

      return {
        nextState,
        retrievabilityAtReview: 1,
        scheduledDays: fuzzInfo.intervalDays,
        graduated: true,
        sameDayReview: false,
        fuzzInfo,
      };
    }

    // Again during NEW/LEARNING: stays in LEARNING step 0, NEVER invokes initS0(1)/initD0(1)
    if (grade === 1) {
      const stepMinutes = steps[0];
      const nextState: UserItemState = {
        ...current,
        state: 'LEARNING',
        stability: current.stability,
        difficulty: current.difficulty,
        reps: current.reps + 1,
        scheduled_days: 0,
        elapsed_days: elapsedDays,
        last_review: nowMs,
        due: nowMs + stepMinutes * MS_PER_MINUTE,
        learning_step: 0,
        gates: updatedGates,
        updated_at: nowMs,
      };

      return {
        nextState,
        retrievabilityAtReview: 1,
        scheduledDays: 0,
        graduated: false,
        sameDayReview: false,
        fuzzInfo: null,
      };
    }

    // Hard during NEW/LEARNING: holds/repeats learning step without graduating
    if (grade === 2) {
      const idx = Math.min(current.learning_step, steps.length - 1);
      const hardMinutes =
        steps.length >= 2 && idx === 0
          ? Math.round((steps[0] + steps[1]) / 2)
          : Math.round(steps[idx] * 1.5);
      const nextState: UserItemState = {
        ...current,
        state: 'LEARNING',
        stability: current.stability,
        difficulty: current.difficulty,
        reps: current.reps + 1,
        scheduled_days: 0,
        elapsed_days: elapsedDays,
        last_review: nowMs,
        due: nowMs + hardMinutes * MS_PER_MINUTE,
        learning_step: idx,
        gates: updatedGates,
        updated_at: nowMs,
      };

      return {
        nextState,
        retrievabilityAtReview: 1,
        scheduledDays: 0,
        graduated: false,
        sameDayReview: false,
        fuzzInfo: null,
      };
    }

    // Good (grade === 3): advance learning step; graduate LEARNING -> REVIEW once all steps completed
    const nextStep = current.state === 'NEW' ? 1 : current.learning_step + 1;
    if (nextStep < steps.length) {
      const stepMinutes = steps[nextStep];
      const nextState: UserItemState = {
        ...current,
        state: 'LEARNING',
        stability: current.stability,
        difficulty: current.difficulty,
        reps: current.reps + 1,
        scheduled_days: 0,
        elapsed_days: elapsedDays,
        last_review: nowMs,
        due: nowMs + stepMinutes * MS_PER_MINUTE,
        learning_step: nextStep,
        gates: updatedGates,
        updated_at: nowMs,
      };

      return {
        nextState,
        retrievabilityAtReview: 1,
        scheduledDays: 0,
        graduated: false,
        sameDayReview: false,
        fuzzInfo: null,
      };
    }

    // Graduating LEARNING -> REVIEW: first time initS0/initD0 are called!
    const s0 = initS0(3, weights);
    const d0 = initD0(3, weights);
    const rawI = nextInterval(s0, desiredRetention, maxInterval, weights);
    const fuzzInfo = applyFuzzLoadBalanceAndExamCap(rawI, {
      enableFuzz,
      dailyLoadByOffset,
      maxInterval,
      examDaysRemaining,
      easyDays,
      nowMs,
      rng,
    });

    const nextState: UserItemState = {
      ...current,
      state: 'REVIEW',
      stability: s0,
      difficulty: d0,
      reps: current.reps + 1,
      scheduled_days: fuzzInfo.intervalDays,
      elapsed_days: elapsedDays,
      last_review: nowMs,
      due: nowMs + fuzzInfo.intervalDays * MS_PER_DAY,
      learning_step: 0,
      gates: updatedGates,
      updated_at: nowMs,
    };

    return {
      nextState,
      retrievabilityAtReview: 1,
      scheduledDays: fuzzInfo.intervalDays,
      graduated: true,
      sameDayReview: false,
      fuzzInfo,
    };
  }

  // --- Phase 2: RELEARNING ---
  if (current.state === 'RELEARNING') {
    const reSteps =
      relearningStepsMinutes.length > 0
        ? relearningStepsMinutes
        : DEFAULT_RELEARNING_STEPS_MINUTES;

    if (grade === 1 || grade === 2) {
      const mins =
        grade === 1 ? reSteps[0] : Math.round(reSteps[0] * 1.5);
      const nextState: UserItemState = {
        ...current,
        state: 'RELEARNING',
        reps: current.reps + 1,
        elapsed_days: elapsedDays,
        last_review: nowMs,
        due: nowMs + mins * MS_PER_MINUTE,
        learning_step: 0,
        gates: updatedGates,
        updated_at: nowMs,
      };
      return {
        nextState,
        retrievabilityAtReview: retrievability(elapsedDays, current.stability, weights),
        scheduledDays: 0,
        graduated: false,
        sameDayReview: elapsedDays < 1,
        fuzzInfo: null,
      };
    }

    // Good/Easy graduates back from RELEARNING -> REVIEW
    const updatedD = nextD(current.difficulty, grade, weights);
    const nextS =
      elapsedDays < 1
        ? nextS_sameDay(current.stability, grade, weights)
        : nextS_recall(
            updatedD,
            current.stability,
            retrievability(elapsedDays, current.stability, weights),
            grade,
            weights,
          );
    const rawI = nextInterval(nextS, desiredRetention, maxInterval, weights);
    const fuzzInfo = applyFuzzLoadBalanceAndExamCap(rawI, {
      enableFuzz,
      dailyLoadByOffset,
      maxInterval,
      examDaysRemaining,
      easyDays,
      nowMs,
      rng,
    });

    const nextState: UserItemState = {
      ...current,
      state: 'REVIEW',
      stability: nextS,
      difficulty: updatedD,
      reps: current.reps + 1,
      scheduled_days: fuzzInfo.intervalDays,
      elapsed_days: elapsedDays,
      last_review: nowMs,
      due: nowMs + fuzzInfo.intervalDays * MS_PER_DAY,
      learning_step: 0,
      gates: updatedGates,
      updated_at: nowMs,
    };

    return {
      nextState,
      retrievabilityAtReview: retrievability(elapsedDays, current.stability, weights),
      scheduledDays: fuzzInfo.intervalDays,
      graduated: true,
      sameDayReview: elapsedDays < 1,
      fuzzInfo,
    };
  }

  // --- Phase 3: REVIEW ---
  const r = retrievability(elapsedDays, current.stability, weights);
  const sameDayReview = elapsedDays < 1;
  const updatedD = nextD(current.difficulty, grade, weights);

  if (grade === 1) {
    const newS = sameDayReview
      ? nextS_sameDay(current.stability, 1, weights)
      : nextS_forget(current.difficulty, current.stability, r, weights);
    const newLapses = current.lapses + 1;
    const becameLeech = newLapses >= current.leech_threshold;
    const reStepMins =
      relearningStepsMinutes[0] ?? DEFAULT_RELEARNING_STEPS_MINUTES[0];

    const nextState: UserItemState = {
      ...current,
      state: 'RELEARNING' as CardState,
      stability: newS,
      difficulty: updatedD,
      reps: current.reps + 1,
      lapses: newLapses,
      scheduled_days: 0,
      elapsed_days: elapsedDays,
      last_review: nowMs,
      due: nowMs + reStepMins * MS_PER_MINUTE,
      learning_step: 0,
      gates: updatedGates,
      is_leech: current.is_leech || becameLeech,
      leech_count:
        becameLeech && !current.is_leech
          ? current.leech_count + 1
          : current.leech_count,
      updated_at: nowMs,
    };

    return {
      nextState,
      retrievabilityAtReview: r,
      scheduledDays: 0,
      graduated: false,
      sameDayReview,
      fuzzInfo: null,
    };
  }

  const newS = sameDayReview
    ? nextS_sameDay(current.stability, grade, weights)
    : nextS_recall(updatedD, current.stability, r, grade, weights);

  const rawI = nextInterval(newS, desiredRetention, maxInterval, weights);
  const fuzzInfo = applyFuzzLoadBalanceAndExamCap(rawI, {
    enableFuzz,
    dailyLoadByOffset,
    maxInterval,
    examDaysRemaining,
    easyDays,
    nowMs,
    rng,
  });

  const nextState: UserItemState = {
    ...current,
    state: 'REVIEW',
    stability: newS,
    difficulty: updatedD,
    reps: current.reps + 1,
    scheduled_days: fuzzInfo.intervalDays,
    elapsed_days: elapsedDays,
    last_review: nowMs,
    due: nowMs + fuzzInfo.intervalDays * MS_PER_DAY,
    learning_step: 0,
    gates: updatedGates,
    updated_at: nowMs,
  };

  return {
    nextState,
    retrievabilityAtReview: r,
    scheduledDays: fuzzInfo.intervalDays,
    graduated: false,
    sameDayReview,
    fuzzInfo,
  };
}
