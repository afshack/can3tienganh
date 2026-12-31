import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Keyboard, Lock, Send } from 'lucide-react';
import {
  GRADE_LABELS,
  evaluateTextMatch,
  gradeAnswer,
  normalizeAnswer,
} from '../../engine/grader';
import type {
  LexicalItem,
  StimulusVariant,
  UserItemState,
  VoiceAccent,
} from '../../types';
import {
  playCorrectChime,
  playWrongSoft,
} from '../../utils/sound';
import { AudioControls } from './AudioControls';
import {
  ImmediateExplanationBox,
  type GameOutcome,
} from './ImmediateExplanationBox';
import { ReviewCardShell } from './ReviewCardShell';

interface Game4WordleRecallProps {
  item: LexicalItem;
  userState: UserItemState;
  tier: 1 | 2 | 3;
  stimulusVariant: StimulusVariant;
  accent: VoiceAccent;
  combo: number;
  showRetryNotice?: boolean;
  onComplete: (outcome: GameOutcome) => void;
}

interface CharDiffCell {
  char: string;
  status: 'match' | 'wrong' | 'missing';
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function maskSentence(sentence: string, item: LexicalItem): string {
  const forms = [item.term, ...(item.accepted_forms ?? [])]
    .map((f) => f.trim())
    .filter((f) => f.length >= 2)
    .sort((a, b) => b.length - a.length);

  for (const form of forms) {
    const rx = new RegExp(`\\b${escapeRegExp(form)}\\b`, 'gi');
    if (rx.test(sentence)) {
      return sentence.replace(rx, '________');
    }
  }
  return sentence;
}

/**
 * Character-by-character comparison between user's typed input and target term.
 */
function buildCharDiff(userRaw: string, targetRaw: string): {
  typedCells: CharDiffCell[];
  expectedCells: CharDiffCell[];
} {
  const userNorm = normalizeAnswer(userRaw);
  const targetNorm = normalizeAnswer(targetRaw);
  const maxLen = Math.max(userNorm.length, targetNorm.length);

  const typedCells: CharDiffCell[] = [];
  const expectedCells: CharDiffCell[] = [];

  for (let i = 0; i < maxLen; i++) {
    const u = userNorm[i];
    const t = targetNorm[i];

    if (u !== undefined) {
      typedCells.push({
        char: u === ' ' ? '␣' : u,
        status: u === t ? 'match' : 'wrong',
      });
    }
    if (t !== undefined) {
      expectedCells.push({
        char: t === ' ' ? '␣' : t,
        status: u === t ? 'match' : 'missing',
      });
    }
  }

  return { typedCells, expectedCells };
}

/**
 * G4 — Gọi Từ từ Nghĩa (Wordle-style Active Recall):
 * - Bouncing letter tiles on keystroke (.animate-tile-pop + playKeyTick)
 * - Tier 1: exact letter boxes + first letter of each word
 * - Tier 2: word count + pos + blank letter boxes
 * - Tier 3: freeform blank tiles without length clue
 * - MINOR_TYPO (dist = 1): yellow/amber highlight forcing fix (ceiling Hard)
 * - WRONG: character-by-character diff + ImmediateExplanationBox + 1x Retype Lock-in
 */
export function Game4WordleRecall({
  item,
  userState,
  tier,
  stimulusVariant,
  accent,
  combo,
  showRetryNotice = true,
  onComplete,
}: Game4WordleRecallProps) {
  const startTimeRef = useRef<number>(Date.now());
  const autoAdvanceRef = useRef<number | null>(null);
  const mainInputRef = useRef<HTMLInputElement | null>(null);
  const lockInInputRef = useRef<HTMLInputElement | null>(null);

  const [typed, setTyped] = useState('');
  const [popIndex, setPopIndex] = useState<number>(-1);
  const [usedSlowAudio, setUsedSlowAudio] = useState(false);
  const [tileStatus, setTileStatus] = useState<
    'idle' | 'typo' | 'correct' | 'wrong'
  >('idle');
  const [hadMinorTypo, setHadMinorTypo] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pendingWrongOutcome, setPendingWrongOutcome] =
    useState<GameOutcome | null>(null);

  // Retype Lock-in state for WRONG answers
  const [retypeValue, setRetypeValue] = useState('');
  const [retypeUnlocked, setRetypeUnlocked] = useState(false);

  const targetWords = useMemo(
    () => item.term.trim().split(/\s+/).filter(Boolean),
    [item.term],
  );
  const targetNormalized = useMemo(() => normalizeAnswer(item.term), [item.term]);

  const contextSentence = useMemo(() => {
    if (stimulusVariant === 'ex2' && item.ex2.trim()) {
      return { label: `Ngữ cảnh Vật lý (${item.physics_tag})`, text: maskSentence(item.ex2, item) };
    }
    if (stimulusVariant === 'ex1' && item.ex1.trim()) {
      return { label: 'Ngữ cảnh học thuật (Ex1)', text: maskSentence(item.ex1, item) };
    }
    return null;
  }, [item, stimulusVariant]);

  useEffect(() => {
    startTimeRef.current = Date.now();
    setTyped('');
    setPopIndex(-1);
    setUsedSlowAudio(false);
    setTileStatus('idle');
    setHadMinorTypo(false);
    setStatusMessage(null);
    setPendingWrongOutcome(null);
    setRetypeValue('');
    setRetypeUnlocked(false);

    window.setTimeout(() => mainInputRef.current?.focus(), 60);

    return () => {
      if (autoAdvanceRef.current !== null) {
        window.clearTimeout(autoAdvanceRef.current);
        autoAdvanceRef.current = null;
      }
    };
  }, [item.item_id, tier, stimulusVariant]);

  const handleInputChange = (nextVal: string) => {
    if (tileStatus === 'correct' || pendingWrongOutcome) return;
    if (nextVal.length > typed.length) {
      setPopIndex(nextVal.length - 1);
    } else {
      setPopIndex(-1);
    }
    setTyped(nextVal);
    if (tileStatus === 'typo') {
      setTileStatus('idle');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tileStatus === 'correct' || pendingWrongOutcome) return;
    const raw = typed.trim();
    if (!raw) return;

    const latencyMs = Math.max(200, Date.now() - startTimeRef.current);
    const graded = gradeAnswer({
      userAnswer: raw,
      item,
      mode: 'TYPING',
      hint_level: tier === 1 ? 1 : 0,
      latency_ms: latencyMs,
      rt_base_ms: userState.rt_base_ms,
      used_slow_audio: usedSlowAudio,
    });

    if (graded.matchType === 'MINOR_TYPO') {
      playWrongSoft();
      setHadMinorTypo(true);
      setTileStatus('typo');
      setStatusMessage(
        'Chính tả lệch đúng 1 ký tự (ô màu vàng) — hãy sửa lại chuẩn để tiếp tục (trần Hard).',
      );
      mainInputRef.current?.focus();
      return;
    }

    if (graded.matchType === 'EXACT') {
      const finalGrade = hadMinorTypo && graded.grade > 2 ? 2 : graded.grade;
      playCorrectChime(combo + 1);
      setTileStatus('correct');
      setStatusMessage(
        `Chính xác! ${GRADE_LABELS[finalGrade]}${
          hadMinorTypo ? ' (trần Hard sau sửa typo)' : ''
        }`,
      );

      const outcome: GameOutcome = {
        grade: finalGrade,
        isCorrect: true,
        mode: 'TYPING',
        gate: 'F2',
        userAnswer: raw,
        matchType: hadMinorTypo ? 'MINOR_TYPO' : 'EXACT',
        hintLevel: tier === 1 ? 1 : 0,
        latencyMs,
        usedSlowAudio,
      };

      autoAdvanceRef.current = window.setTimeout(() => {
        onComplete(outcome);
      }, 650);
      return;
    }

    // WRONG -> character-by-character diff + ImmediateExplanationBox + Retype Lock-in
    playWrongSoft();
    setTileStatus('wrong');
    setStatusMessage(
      graded.prepositionMismatch
        ? 'Sai giới từ khóa (preposition/particle) — xem diff bên dưới và gõ chốt 1 lần.'
        : 'Chưa khớp đáp án — xem so sánh từng ký tự và gõ lại đúng 1 lần để khóa nhớ.',
    );

    setPendingWrongOutcome({
      grade: 1,
      isCorrect: false,
      mode: 'TYPING',
      gate: 'F2',
      userAnswer: raw,
      matchType: 'WRONG',
      hintLevel: tier === 1 ? 1 : 0,
      latencyMs,
      usedSlowAudio,
    });

    window.setTimeout(() => lockInInputRef.current?.focus(), 120);
  };

  const handleRetypeChange = (val: string) => {
    setRetypeValue(val);
    const check = evaluateTextMatch(val, item);
    if (check.matchType === 'EXACT') {
      setRetypeUnlocked(true);
      playCorrectChime(1);
    } else {
      setRetypeUnlocked(false);
    }
  };

  const diffResult = useMemo(
    () => (pendingWrongOutcome ? buildCharDiff(typed, item.term) : null),
    [pendingWrongOutcome, typed, item.term],
  );

  // Build visual Wordle tiles for Tier 1, Tier 2, and Tier 3
  const renderWordleTiles = () => {
    const typedLower = typed.toLowerCase();

    if (tier === 3) {
      // Tier 3: blank letterpress tiles with zero length/first-letter hint
      const slotCount = Math.max(7, Math.min(12, typed.length + 1));
      const chars = Array.from({ length: slotCount }, (_, i) => typed[i] ?? '');
      return (
        <div
          onClick={() => mainInputRef.current?.focus()}
          className="flex cursor-text flex-wrap items-center justify-center gap-1.5"
        >
          {chars.map((ch, idx) => {
            const isFilled = ch.length > 0;
            const isCursor = idx === typed.length && tileStatus === 'idle';
            const isWrongChar =
              tileStatus === 'typo' &&
              isFilled &&
              typedLower[idx] !== targetNormalized[idx];

            return (
              <span
                key={idx}
                className={`flex h-[clamp(36px,9.2vw,44px)] w-[clamp(30px,7.8vw,38px)] items-center justify-center rounded-[9px] font-mono text-sm font-extrabold uppercase transition-colors sm:text-base ${
                  popIndex === idx ? 'animate-tile-pop' : ''
                } ${
                  tileStatus === 'correct' && isFilled
                    ? 'border-[1.8px] border-[#4F7756] bg-[#E4EFE6] text-[#233E28] shadow-[0_2px_0_#9AB89F]'
                    : isWrongChar || (tileStatus === 'typo' && isFilled)
                      ? 'border-[1.8px] border-[#B86524] bg-[#F5E4C5] text-[#6E340F] shadow-[0_2px_0_#C89A5B]'
                      : tileStatus === 'wrong' && isFilled
                        ? 'border-[1.8px] border-[#A94438] bg-[#F8E5E2] text-[#6B2118] shadow-[0_2px_0_#C98C84]'
                        : isCursor
                          ? 'border-[2px] border-[#B24C2B] bg-[#F7E5C8] text-[#2B1B12] shadow-[0_2px_0_#C48962,inset_0_0_0_1px_rgba(178,76,43,0.18)]'
                          : isFilled
                            ? 'border-[1.6px] border-[#8A6138] bg-[#FFFDF7] text-[#2B1B12] shadow-[0_2px_0_#C8B08A]'
                            : 'border-[1.5px] border-dashed border-[#C7AD86] bg-[#F5EAD3]/80 text-[#9B7D5C]'
                }`}
              >
                {ch === ' ' ? '·' : ch}
              </span>
            );
          })}
        </div>
      );
    }

    // Tier 1 & Tier 2: word-grouped responsive exact slot boxes (no orphan single-box wrap!)
    const typedWords = typed.split(' ');
    let globalCharCursor = 0;

    return (
      <div
        onClick={() => mainInputRef.current?.focus()}
        className="flex cursor-text flex-wrap items-center justify-center gap-x-4 gap-y-2.5"
      >
        {targetWords.map((word, wIdx) => {
          const userWord = typedWords[wIdx] ?? '';
          const wordStartOffset = globalCharCursor;
          globalCharCursor += word.length + 1;
          // Auto-scale box width smoothly for long words so an entire word stays on 1 line
          const wordLen = word.length;
          const sizeClass =
            wordLen >= 11
              ? 'h-[clamp(28px,7.2vw,38px)] w-[clamp(21px,5.8vw,32px)] text-xs sm:text-sm'
              : wordLen >= 8
                ? 'h-[clamp(32px,8.2vw,42px)] w-[clamp(25px,6.8vw,36px)] text-sm sm:text-base'
                : 'h-[clamp(36px,9.4vw,44px)] w-[clamp(30px,8vw,40px)] text-sm sm:text-base';

          return (
            <div key={`${word}-${wIdx}`} className="flex flex-nowrap items-center gap-[5px]">
              {Array.from(word).map((targetCh, cIdx) => {
                const typedCh = userWord[cIdx] ?? '';
                const isFilled = typedCh.length > 0;
                const flatPos = wordStartOffset + cIdx;
                const isPop = popIndex === flatPos;
                const isActiveSlot =
                  tileStatus === 'idle' &&
                  wIdx === Math.max(0, typedWords.length - 1) &&
                  cIdx === userWord.length;
                const showGhostFirst =
                  tier === 1 && cIdx === 0 && !isFilled && tileStatus !== 'correct';
                const charMatches =
                  isFilled && typedCh.toLowerCase() === targetCh.toLowerCase();

                let boxClass =
                  'border-[1.5px] border-dashed border-[#C7AD86] bg-[#F5EAD3]/80 text-[#2B1B12]';

                if (tileStatus === 'correct') {
                  boxClass =
                    'border-[1.8px] border-[#4F7756] bg-[#E4EFE6] text-[#233E28] shadow-[0_2px_0_#9AB89F]';
                } else if (tileStatus === 'typo') {
                  boxClass =
                    isFilled && !charMatches
                      ? 'animate-gentle-shake border-[1.8px] border-[#B86524] bg-[#F4DFB8] text-[#6E340F]'
                      : 'border-[1.6px] border-[#C78F4E] bg-[#F6E9D2] text-[#6E340F]';
                } else if (tileStatus === 'wrong') {
                  boxClass = charMatches
                    ? 'border-[1.8px] border-[#4F7756] bg-[#E4EFE6] text-[#233E28]'
                    : 'border-[1.8px] border-[#A94438] bg-[#F8E5E2] text-[#6B2118]';
                } else if (isActiveSlot) {
                  boxClass =
                    'border-[2px] border-[#B24C2B] bg-[#F7E5C8] text-[#2B1B12] shadow-[0_2px_0_#C48962,inset_0_0_0_1px_rgba(178,76,43,0.16)]';
                } else if (isFilled) {
                  boxClass =
                    'border-[1.6px] border-[#8A6138] bg-[#FFFDF7] text-[#2B1B12] shadow-[0_2px_0_#C8B08A]';
                }

                return (
                  <span
                    key={cIdx}
                    className={`flex shrink-0 items-center justify-center rounded-[9px] font-mono font-extrabold uppercase transition-colors ${sizeClass} ${
                      isPop ? 'animate-tile-pop' : ''
                    } ${boxClass}`}
                  >
                    {isFilled ? (
                      typedCh
                    ) : showGhostFirst ? (
                      <span className="text-[#B24C2B]/60">
                        {targetCh}
                      </span>
                    ) : (
                      ''
                    )}
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <ReviewCardShell
        cefr={item.cefr}
        catSparkle={tileStatus === 'correct'}
        metaRight={
          tier === 3
            ? `G4 · Bậc 3`
            : `G4 · ${targetWords.length} từ · ${item.pos}`
        }
        promptLabel="Gõ cụm từ tiếng Anh tương ứng với nghĩa:"
        headline={
          <div>
            <h2 className="font-vintage text-[19px] leading-snug font-extrabold tracking-tight text-[#2B1B12] sm:text-2xl">
              {item.meaning_vi_core}
            </h2>
            {item.meaning_vi_nuance && tier === 1 && (
              <p className="mt-0.5 text-xs leading-snug text-[#6E5038]">
                {item.meaning_vi_nuance}
              </p>
            )}
          </div>
        }
        audioSlot={
          <AudioControls
            text={item.term}
            accent={accent}
            variant="cassette"
            disableShortcuts
            onUsedSlowAudio={() => setUsedSlowAudio(true)}
          />
        }
      >
        <div className="space-y-4">
          {contextSentence && (
            <div className="rounded-xl border border-[#C9B18C] bg-[#FFFDF7] px-3.5 py-2.5 text-xs leading-relaxed text-[#4A321F] shadow-[inset_0_1px_2px_rgba(84,52,22,0.06)]">
              <span className="mr-1.5 font-bold text-[#9E4F19]">
                {contextSentence.label}:
              </span>
              {contextSentence.text}
            </div>
          )}

          {/* Responsive Word-Grouped Letterpress Tiles */}
          <div className="py-1">{renderWordleTiles()}</div>

          {/* Recessed Ivory Input + Burnt-Sienna Button (1 row on >=360px) */}
          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-2 min-[360px]:flex-row min-[360px]:items-stretch"
          >
            <div className="relative min-w-0 flex-1">
              <Keyboard className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8C6A48]" />
              <input
                ref={mainInputRef}
                type="text"
                value={typed}
                disabled={tileStatus === 'correct' || Boolean(pendingWrongOutcome)}
                onChange={(e) => handleInputChange(e.target.value)}
                placeholder={
                  tier === 1
                    ? `Bắt đầu bằng "${targetWords[0]?.[0] ?? ''}"...`
                    : 'Nhập đáp án tiếng Anh...'
                }
                autoComplete="off"
                spellCheck={false}
                className={`vintage-input h-[44px] w-full pr-3 pl-9 font-mono text-[13px] font-semibold ${
                  tileStatus === 'typo' ? '!border-[#B86524] !bg-[#F8EAD0]' : ''
                }`}
              />
            </div>
            <button
              type="submit"
              disabled={
                !typed.trim() ||
                tileStatus === 'correct' ||
                Boolean(pendingWrongOutcome)
              }
              className="vintage-btn-sienna inline-flex h-[44px] shrink-0 items-center justify-center gap-1.5 px-4 text-[13px] font-bold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-55"
            >
              <Send className="h-3.5 w-3.5 shrink-0" />
              <span>Chấm đáp án</span>
            </button>
          </form>

          {/* Inline Status (Correct / Minor Typo) */}
          {statusMessage && !pendingWrongOutcome && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-bold ${
                tileStatus === 'correct'
                  ? 'border-[#4F7756]/55 bg-[#E4EFE6] text-[#233E28]'
                  : 'border-[#C28A48] bg-[#F5E4C3] text-[#6B3A0E]'
              }`}
            >
              {tileStatus === 'correct' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
              <span>{statusMessage}</span>
            </div>
          )}
        </div>
      </ReviewCardShell>

      {/* WRONG Answer: Character-by-character Diff + ImmediateExplanationBox + Retype Lock-in */}
      {pendingWrongOutcome && diffResult && (
        <ImmediateExplanationBox
          item={item}
          userState={userState}
          accent={accent}
          headline={statusMessage ?? 'Chưa khớp — so sánh từng ký tự và gõ lại đúng 1 lần'}
          continueLabel={retypeUnlocked ? 'Tiếp tục' : 'Gõ đúng để mở khóa'}
          lockContinue={!retypeUnlocked}
          showRetryNotice={showRetryNotice}
          onContinue={() => {
            if (retypeUnlocked) {
              onComplete(pendingWrongOutcome);
            }
          }}
        >
          <div className="space-y-3 rounded-lg border border-[#C9AA7F] bg-[#FBF4E6] p-4">
            <p className="text-xs font-semibold text-[#2C1A0E]">
              So sánh từng ký tự (Character Diff)
            </p>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-2 w-16 text-[11px] font-medium text-[#6E5038]">
                  Bạn gõ:
                </span>
                {diffResult.typedCells.map((cell, i) => (
                  <span
                    key={`u-${i}`}
                    className={`inline-flex h-7 min-w-6 items-center justify-center rounded px-1.5 font-mono text-xs font-bold ${
                      cell.status === 'match'
                        ? 'bg-[#DFEBDC] text-[#233E2A]'
                        : 'bg-[#F5DFD8] text-[#6B2318] line-through'
                    }`}
                  >
                    {cell.char}
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-2 w-16 text-[11px] font-medium text-[#6E5038]">
                  Chuẩn:
                </span>
                {diffResult.expectedCells.map((cell, i) => (
                  <span
                    key={`e-${i}`}
                    className={`inline-flex h-7 min-w-6 items-center justify-center rounded px-1.5 font-mono text-xs font-bold ${
                      cell.status === 'match'
                        ? 'bg-[#DFEBDC] text-[#233E2A]'
                        : 'bg-[#F4DFB8] text-[#6E340F]'
                    }`}
                  >
                    {cell.char}
                  </span>
                ))}
              </div>
            </div>

            {/* Retype Lock-in */}
            <div className="border-t border-[#D4BA94] pt-3">
              <label
                htmlFor="g4-retype-lockin"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#2C1A0E]"
              >
                <Lock className="h-3.5 w-3.5 text-[#9E4F19]" />
                <span>
                  Retype Lock-in: gõ lại chính xác{' '}
                  <span className="font-mono text-[#9E4F19]">
                    {item.term}
                  </span>{' '}
                  1 lần để chốt nhớ
                </span>
              </label>
              <div className="mt-2 flex items-center gap-2">
                <input
                  id="g4-retype-lockin"
                  ref={lockInInputRef}
                  type="text"
                  value={retypeValue}
                  onChange={(e) => handleRetypeChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && retypeUnlocked) {
                      e.preventDefault();
                      onComplete(pendingWrongOutcome);
                    }
                  }}
                  placeholder={`Gõ "${item.term}"...`}
                  autoComplete="off"
                  spellCheck={false}
                  className={`flex-1 rounded-lg border px-3 py-2 font-mono text-sm font-semibold outline-none placeholder:text-[#8A694A] ${
                    retypeUnlocked
                      ? 'border-[#4F775A] bg-[#DFEBDC] text-[#233E2A]'
                      : 'border-[#BFA07A] bg-[#EFE3CB] text-[#2C1A0E] focus:border-[#9E4F19]'
                  }`}
                />
                {retypeUnlocked && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2D5538]">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Đã chốt!</span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </ImmediateExplanationBox>
      )}
    </div>
  );
}
