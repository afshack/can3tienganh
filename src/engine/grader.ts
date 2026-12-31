import type {
  ExerciseMode,
  FsrsGrade,
  LexicalItem,
  MatchType,
} from '../types';

export const KEY_PREPOSITIONS: ReadonlySet<string> = new Set([
  'in',
  'out',
  'on',
  'off',
  'up',
  'down',
  'to',
  'for',
  'of',
  'with',
  'from',
  'by',
  'at',
  'into',
  'onto',
  'over',
  'under',
  'through',
  'away',
  'back',
  'about',
  'around',
  'against',
  'across',
  'after',
  'along',
  'apart',
  'aside',
  'forward',
]);

export type GradeLabel = 'Again' | 'Hard' | 'Good' | 'Easy';

export const GRADE_LABELS: Readonly<Record<FsrsGrade, GradeLabel>> = {
  1: 'Again',
  2: 'Hard',
  3: 'Good',
  4: 'Easy',
};

/**
 * Normalizes user or reference text for resilient comparison:
 * - lowercases & trims
 * - normalizes curly apostrophes / dashes
 * - strips surrounding punctuation
 * - collapses multiple spaces
 */
export function normalizeAnswer(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\u2018\u2019`]/g, "'")
    .replace(/[\u2013\u2014-]/g, ' ')
    .replace(/[.,!?;:"()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Exact Wagner–Fischer Levenshtein edit distance.
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);

  for (let j = 0; j <= n; j++) {
    prev[j] = j;
  }

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const ai = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ai === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1, // deletion
        curr[j - 1] + 1, // insertion
        prev[j - 1] + cost, // substitution
      );
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[n];
}

/**
 * Checks whether a key preposition/particle in the target expression was altered,
 * omitted, or replaced in the learner's input (e.g., "phase on" vs "phase in").
 */
export function hasKeyPrepositionMismatch(
  normalizedInput: string,
  normalizedTarget: string,
): boolean {
  const targetTokens = normalizedTarget.split(' ').filter(Boolean);
  const inputTokens = normalizedInput.split(' ').filter(Boolean);

  const targetPreps: Array<{ index: number; token: string }> = [];
  for (let i = 0; i < targetTokens.length; i++) {
    if (KEY_PREPOSITIONS.has(targetTokens[i])) {
      targetPreps.push({ index: i, token: targetTokens[i] });
    }
  }

  if (targetPreps.length === 0) {
    return false;
  }

  for (const prep of targetPreps) {
    if (inputTokens[prep.index] !== prep.token) {
      return true;
    }
  }

  return false;
}

export interface TextMatchEvaluation {
  matchType: MatchType;
  distance: number;
  matchedForm: string;
  normalizedInput: string;
  prepositionMismatch: boolean;
}

/**
 * Evaluates text input against term + accepted_forms:
 * - dist === 0 -> EXACT
 * - dist === 1 && target.length >= 6 && !prepositionMismatch -> MINOR_TYPO (capped at Hard)
 * - otherwise -> WRONG
 */
export function evaluateTextMatch(
  userAnswer: string,
  item: Pick<LexicalItem, 'term' | 'accepted_forms'>,
): TextMatchEvaluation {
  const normalizedInput = normalizeAnswer(userAnswer);
  const rawCandidates = [item.term, ...(item.accepted_forms ?? [])];
  const uniqueNormalizedCandidates: Array<{ raw: string; norm: string }> = [];
  const seen = new Set<string>();

  for (const candidate of rawCandidates) {
    const norm = normalizeAnswer(candidate);
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      uniqueNormalizedCandidates.push({ raw: candidate, norm });
    }
  }

  if (normalizedInput.length === 0) {
    return {
      matchType: 'WRONG',
      distance: uniqueNormalizedCandidates[0]?.norm.length ?? 0,
      matchedForm: item.term,
      normalizedInput: '',
      prepositionMismatch: false,
    };
  }

  let bestDistance = Infinity;
  let bestCandidate = uniqueNormalizedCandidates[0] ?? {
    raw: item.term,
    norm: normalizeAnswer(item.term),
  };

  for (const candidate of uniqueNormalizedCandidates) {
    const dist = levenshteinDistance(normalizedInput, candidate.norm);
    if (dist === 0) {
      return {
        matchType: 'EXACT',
        distance: 0,
        matchedForm: candidate.raw,
        normalizedInput,
        prepositionMismatch: false,
      };
    }
    if (dist < bestDistance) {
      bestDistance = dist;
      bestCandidate = candidate;
    }
  }

  const prepositionMismatch = hasKeyPrepositionMismatch(
    normalizedInput,
    bestCandidate.norm,
  );

  if (
    bestDistance === 1 &&
    bestCandidate.norm.length >= 6 &&
    !prepositionMismatch
  ) {
    return {
      matchType: 'MINOR_TYPO',
      distance: 1,
      matchedForm: bestCandidate.raw,
      normalizedInput,
      prepositionMismatch: false,
    };
  }

  return {
    matchType: 'WRONG',
    distance: bestDistance,
    matchedForm: bestCandidate.raw,
    normalizedInput,
    prepositionMismatch,
  };
}

export interface GradeInput {
  userAnswer: string;
  item: Pick<LexicalItem, 'term' | 'accepted_forms'>;
  mode: ExerciseMode;
  hint_level: number; // 0 = none, 1 = light, 2 = strong, 3+ = reveal
  latency_ms: number;
  rt_base_ms: number;
  used_slow_audio: boolean; // 0.75x slow audio button
}

export interface GradeResult extends TextMatchEvaluation {
  grade: FsrsGrade;
  gradeLabel: GradeLabel;
  rtRatio: number;
  capsApplied: string[];
  reasons: string[];
}

/**
 * Automatically maps learner performance to FSRS-6 Grade (1..4) based on:
 * - Match accuracy (EXACT / MINOR_TYPO capped at Hard / WRONG -> Again)
 * - hint_level (0, 1, 2, >=3)
 * - latency_ms vs rt_base_ms
 * - used_slow_audio (0.75x locks out Easy)
 * - mode === 'MCQ_BASIC' (locks out Easy)
 */
export function gradeAnswer(input: GradeInput): GradeResult {
  const {
    userAnswer,
    item,
    mode,
    hint_level,
    latency_ms,
    rt_base_ms,
    used_slow_audio,
  } = input;

  const evaluation = evaluateTextMatch(userAnswer, item);
  const safeBase = Math.max(500, rt_base_ms);
  const safeLatency = Math.max(0, latency_ms);
  const rtRatio = Number((safeLatency / safeBase).toFixed(3));
  const capsApplied: string[] = [];
  const reasons: string[] = [];

  if (evaluation.matchType === 'WRONG') {
    if (evaluation.prepositionMismatch) {
      reasons.push('Sai giới từ khóa (preposition/particle) -> chấm WRONG (Again).');
    } else {
      reasons.push(
        `Không khớp đáp án (khoảng cách Levenshtein = ${evaluation.distance}) -> Again.`,
      );
    }
    return {
      ...evaluation,
      grade: 1,
      gradeLabel: GRADE_LABELS[1],
      rtRatio,
      capsApplied,
      reasons,
    };
  }

  if (hint_level >= 3) {
    capsApplied.push('HINT_REVEAL');
    reasons.push('Mức gợi ý >= 3 (đã lộ đáp án) -> Again.');
    return {
      ...evaluation,
      grade: 1,
      gradeLabel: GRADE_LABELS[1],
      rtRatio,
      capsApplied,
      reasons,
    };
  }

  // Baseline grade from reaction time vs RT_base
  let grade: FsrsGrade;
  if (rtRatio <= 0.75) {
    grade = 4;
    reasons.push(`Phản xạ nhanh (${rtRatio}x RT_base <= 0.75x).`);
  } else if (rtRatio <= 1.5) {
    grade = 3;
    reasons.push(`Phản xạ ổn định (${rtRatio}x RT_base <= 1.50x).`);
  } else {
    grade = 2;
    reasons.push(`Phản xạ chậm (${rtRatio}x RT_base > 1.50x) -> tối đa Hard.`);
  }

  // Cap 1: MINOR_TYPO strictly capped at Hard (2)
  if (evaluation.matchType === 'MINOR_TYPO') {
    capsApplied.push('MINOR_TYPO_HARD_CAP');
    reasons.push('Lỗi chính tả nhẹ (dist = 1, độ dài >= 6, đúng giới từ khóa) -> trần Hard.');
    if (grade > 2) grade = 2;
    if (hint_level >= 2) {
      capsApplied.push('MINOR_TYPO_HEAVY_HINT');
      reasons.push('Lỗi chính tả nhẹ kèm gợi ý sâu (hint_level >= 2) -> Again.');
      grade = 1;
    }
  } else {
    reasons.unshift('Khớp chính xác tuyệt đối (EXACT).');
  }

  // Cap 2: Basic MCQ locks out Easy (max Good = 3)
  if (mode === 'MCQ_BASIC' && grade > 3) {
    grade = 3;
    capsApplied.push('MCQ_BASIC_NO_EASY');
    reasons.push('Chế độ trắc nghiệm cơ bản (MCQ_BASIC) khóa mức Easy -> trần Good.');
  }

  // Cap 3: Slow audio 0.75x locks out Easy (max Good = 3)
  if (used_slow_audio) {
    if (grade > 3) {
      grade = 3;
    }
    capsApplied.push('SLOW_AUDIO_075X_NO_EASY');
    reasons.push('Đã bật nghe chậm 0.75x -> khóa mức Easy (tối đa Good).');
  }

  // Cap 4: Hint level ceilings
  if (hint_level === 1 && grade > 3) {
    grade = 3;
    capsApplied.push('HINT_L1_GOOD_CAP');
    reasons.push('Dùng gợi ý mức 1 -> trần Good.');
  } else if (hint_level === 1 && rtRatio > 1.2 && grade > 2) {
    grade = 2;
    capsApplied.push('HINT_L1_SLOW_HARD_CAP');
    reasons.push('Dùng gợi ý mức 1 và phản xạ > 1.2x RT_base -> trần Hard.');
  } else if (hint_level === 2 && grade > 2) {
    grade = 2;
    capsApplied.push('HINT_L2_HARD_CAP');
    reasons.push('Dùng gợi ý mức 2 -> trần Hard.');
  }

  return {
    ...evaluation,
    grade,
    gradeLabel: GRADE_LABELS[grade],
    rtRatio,
    capsApplied,
    reasons,
  };
}
