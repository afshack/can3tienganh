import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, RotateCw, XCircle } from 'lucide-react';
import { GRADE_LABELS, gradeAnswer } from '../../engine/grader';
import { buildMeaningDistractors } from '../../engine/queue';
import type {
  FsrsGrade,
  LexicalItem,
  UserItemState,
  VoiceAccent,
} from '../../types';
import { playCorrectChime, playWrongSoft } from '../../utils/sound';
import { PinnedMnemonicCallout } from '../AiMnemonicWidget';
import { AudioControls } from './AudioControls';
import {
  ImmediateExplanationBox,
  type GameOutcome,
} from './ImmediateExplanationBox';
import { ReviewCardShell } from './ReviewCardShell';
import { TermHighlight } from './TermHighlight';

interface Game1ReflexProps {
  item: LexicalItem;
  userState: UserItemState;
  lexicon: readonly LexicalItem[];
  tier: 1 | 2 | 3;
  accent: VoiceAccent;
  combo: number;
  showRetryNotice?: boolean;
  onComplete: (outcome: GameOutcome) => void;
}

const CHOICE_LETTERS = ['A', 'B', 'C', 'D'] as const;

const SELF_CHECK_GRADES: ReadonlyArray<{
  grade: FsrsGrade;
  label: string;
  keyHint: string;
  desc: string;
  tone: string;
}> = [
  {
    grade: 1,
    label: 'Lại',
    keyHint: '1',
    desc: 'Quên / Nhầm',
    tone: 'border-[#8D3428] bg-gradient-to-b from-[#B45345] to-[#963C30] text-[#FFF5EE] shadow-[0_2px_6px_rgba(68,20,14,0.28),inset_0_1px_0_rgba(255,214,204,0.3)] hover:brightness-105',
  },
  {
    grade: 2,
    label: 'Khó',
    keyHint: '2',
    desc: 'Nhớ chậm',
    tone: 'border-[#96682A] bg-gradient-to-b from-[#C79347] to-[#A67430] text-[#FFF9EE] shadow-[0_2px_6px_rgba(68,44,12,0.26),inset_0_1px_0_rgba(255,232,190,0.32)] hover:brightness-105',
  },
  {
    grade: 3,
    label: 'Tốt',
    keyHint: '3',
    desc: 'Nhớ chắc',
    tone: 'border-[#3E5F44] bg-gradient-to-b from-[#5E8665] to-[#486B4E] text-[#F4FAF4] shadow-[0_2px_6px_rgba(28,50,32,0.28),inset_0_1px_0_rgba(214,238,216,0.3)] hover:brightness-105',
  },
  {
    grade: 4,
    label: 'Dễ',
    keyHint: '4',
    desc: 'Bật ngay',
    tone: 'border-[#3E576E] bg-gradient-to-b from-[#5F7D96] to-[#48647C] text-[#F4F8FB] shadow-[0_2px_6px_rgba(24,42,58,0.28),inset_0_1px_0_rgba(212,228,242,0.3)] hover:brightness-105',
  },
];

export function Game1Reflex({
  item,
  userState,
  lexicon,
  tier,
  accent,
  combo,
  showRetryNotice = true,
  onComplete,
}: Game1ReflexProps) {
  const startTimeRef = useRef<number>(Date.now());
  const autoAdvanceRef = useRef<number | null>(null);

  const [usedSlowAudio, setUsedSlowAudio] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [pendingWrongOutcome, setPendingWrongOutcome] =
    useState<GameOutcome | null>(null);
  const [correctBadge, setCorrectBadge] = useState<string | null>(null);

  // Tier 3 flip card state
  const [isFlipped, setIsFlipped] = useState(false);
  const [tier3Locked, setTier3Locked] = useState(false);

  const options = useMemo(
    () => buildMeaningDistractors(item, lexicon),
    [item, lexicon],
  );

  // Reset when item or tier changes
  useEffect(() => {
    startTimeRef.current = Date.now();
    setUsedSlowAudio(false);
    setSelectedIndex(null);
    setPendingWrongOutcome(null);
    setCorrectBadge(null);
    setIsFlipped(false);
    setTier3Locked(false);

    return () => {
      if (autoAdvanceRef.current !== null) {
        window.clearTimeout(autoAdvanceRef.current);
        autoAdvanceRef.current = null;
      }
    };
  }, [item.item_id, tier]);

  const handleSelectMcq = useCallback(
    (idx: number) => {
      if (selectedIndex !== null) return;
      const chosen = options[idx];
      if (!chosen) return;

      const latencyMs = Math.max(200, Date.now() - startTimeRef.current);
      setSelectedIndex(idx);

      if (chosen.isCorrect) {
        const graded = gradeAnswer({
          userAnswer: item.term,
          item,
          mode: 'MCQ_BASIC',
          hint_level: 0,
          latency_ms: latencyMs,
          rt_base_ms: userState.rt_base_ms,
          used_slow_audio: usedSlowAudio,
        });

        playCorrectChime(combo + 1);
        setCorrectBadge(`${GRADE_LABELS[graded.grade]} · Trần Good (MCQ)`);

        const outcome: GameOutcome = {
          grade: graded.grade,
          isCorrect: true,
          mode: 'MCQ_BASIC',
          gate: 'F1',
          userAnswer: chosen.meaning,
          matchType: 'EXACT',
          hintLevel: 0,
          latencyMs,
          usedSlowAudio,
        };

        autoAdvanceRef.current = window.setTimeout(() => {
          onComplete(outcome);
        }, 620);
      } else {
        playWrongSoft();
        setPendingWrongOutcome({
          grade: 1,
          isCorrect: false,
          mode: 'MCQ_BASIC',
          gate: 'F1',
          userAnswer: chosen.meaning,
          matchType: 'WRONG',
          hintLevel: 0,
          latencyMs,
          usedSlowAudio,
        });
      }
    },
    [
      combo,
      item,
      onComplete,
      options,
      selectedIndex,
      usedSlowAudio,
      userState.rt_base_ms,
    ],
  );

  const handleTier3Grade = useCallback(
    (rawGrade: FsrsGrade) => {
      if (!isFlipped || tier3Locked) return;
      const effectiveGrade: FsrsGrade =
        usedSlowAudio && rawGrade === 4 ? 3 : rawGrade;
      const latencyMs = Math.max(200, Date.now() - startTimeRef.current);
      setTier3Locked(true);

      const outcome: GameOutcome = {
        grade: effectiveGrade,
        isCorrect: effectiveGrade >= 2,
        mode: 'CLOZE',
        gate: 'F1',
        userAnswer: item.meaning_vi_core,
        matchType: effectiveGrade >= 2 ? 'EXACT' : 'WRONG',
        hintLevel: 0,
        latencyMs,
        usedSlowAudio,
      };

      if (effectiveGrade === 1) {
        playWrongSoft();
        setPendingWrongOutcome(outcome);
      } else {
        playCorrectChime(combo + 1);
        onComplete(outcome);
      }
    },
    [combo, isFlipped, item.meaning_vi_core, onComplete, tier3Locked, usedSlowAudio],
  );

  // Keyboard shortcuts: 1-4 for options / grades, Space to flip in Tier 3, Enter to continue after wrong
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        e.isComposing ||
        (!!target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable));
      if (isTyping) return;

      if (pendingWrongOutcome) {
        if (e.key === 'Enter') {
          e.preventDefault();
          onComplete(pendingWrongOutcome);
        }
        return;
      }

      if (tier === 3) {
        if (e.code === 'Space' && !isFlipped) {
          e.preventDefault();
          setIsFlipped(true);
          return;
        }
        if (isFlipped && ['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault();
          handleTier3Grade(Number(e.key) as FsrsGrade);
        }
        return;
      }

      if (['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < options.length) {
          e.preventDefault();
          handleSelectMcq(idx);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleSelectMcq,
    handleTier3Grade,
    isFlipped,
    onComplete,
    options.length,
    pendingWrongOutcome,
    tier,
  ]);

  // ---------------- Tier 3: CSS 3D Flip Card Self-Check ----------------
  if (tier === 3) {
    return (
      <div className="space-y-4">
        <ReviewCardShell
          cefr={item.cefr}
          metaRight={`G1 · Bậc 3 · ${item.pos}`}
          promptLabel="Lật thẻ kiểm tra nghĩa và tự chấm độ nhớ:"
        >
          <div className="space-y-3.5">
            <div className="flip-scene">
              <div
                onClick={() => {
                  if (!isFlipped) setIsFlipped(true);
                }}
                role="button"
                tabIndex={0}
                aria-label={isFlipped ? 'Mặt sau thẻ nghĩa' : 'Nhấn để lật thẻ xem nghĩa'}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !isFlipped) {
                    e.preventDefault();
                    setIsFlipped(true);
                  }
                }}
                className={`flip-card relative min-h-[210px] w-full cursor-pointer rounded-2xl ${
                  isFlipped ? 'is-flipped' : ''
                }`}
              >
                {/* Front Face */}
                <div
                  className={`flip-face flex min-h-[210px] w-full min-w-0 flex-col items-center justify-center rounded-2xl border border-[#C9B18C] bg-gradient-to-b from-[#FFFDF7] to-[#F5E8CE] p-5 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] ${
                    isFlipped ? 'pointer-events-none' : 'pointer-events-auto'
                  }`}
                >
                  <p className="font-vintage text-3xl font-extrabold tracking-tight text-[#2B1B12] sm:text-4xl">
                    <TermHighlight term={item.term} group={item.group} />
                  </p>

                  <div
                    className="mt-4"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <AudioControls
                      text={item.term}
                      accent={accent}
                      variant="cassette"
                      onUsedSlowAudio={() => setUsedSlowAudio(true)}
                    />
                  </div>

                  <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-[#7A5838]">
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>Chạm thẻ hoặc nhấn Space để lật xem nghĩa</span>
                  </div>
                </div>

                {/* Back Face */}
                <div
                  className={`flip-face flip-face-back flex min-h-[210px] w-full min-w-0 flex-col justify-between rounded-2xl border border-[#C9B18C] bg-gradient-to-b from-[#FFFDF7] to-[#F5E8CE] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] ${
                    isFlipped ? 'pointer-events-auto' : 'pointer-events-none'
                  }`}
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-vintage text-xl font-bold text-[#2B1B12]">
                        <TermHighlight term={item.term} group={item.group} />
                      </p>
                      <span className="font-mono text-xs text-[#7A5838]">
                        {item.pos} · {item.cefr}
                      </span>
                    </div>
                    <p className="text-base font-bold leading-snug text-[#8F4216] sm:text-lg">
                      {item.meaning_vi_core}
                    </p>
                    {item.meaning_vi_nuance &&
                      item.meaning_vi_nuance.trim() !== item.meaning_vi_core.trim() && (
                        <p className="text-xs leading-relaxed text-[#593E29]">
                          {item.meaning_vi_nuance}
                        </p>
                      )}
                    {(userState.customMnemonic || userState.mnemonic) && (
                      <div
                        className="pt-0.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <PinnedMnemonicCallout
                          mnemonic={userState.customMnemonic || userState.mnemonic}
                          term={item.term}
                          isLeech={Boolean(
                            userState.lapses >= 2 ||
                              userState.is_leech ||
                              userState.boss_active,
                          )}
                          compact
                        />
                      </div>
                    )}
                  </div>

                  {item.ex1 && (
                    <p className="mt-3 border-t border-dashed border-[#C9B18C] pt-2.5 text-xs italic leading-relaxed text-[#593E29]">
                      “{item.ex1}”
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Self-check grading buttons after flip */}
            {isFlipped && !pendingWrongOutcome && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SELF_CHECK_GRADES.map((btn) => {
                  const lockedEasy = btn.grade === 4 && usedSlowAudio;
                  return (
                    <button
                      key={btn.grade}
                      type="button"
                      disabled={tier3Locked || lockedEasy}
                      onClick={() => handleTier3Grade(btn.grade)}
                      className={`flex flex-col items-center justify-center rounded-xl border px-3 py-2.5 text-center transition-all active:scale-[0.98] ${
                        lockedEasy
                          ? 'cursor-not-allowed border-[#D4BA94] bg-[#E8D9BE] text-[#9A7D60]'
                          : btn.tone
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-sm font-bold">
                        <span>{btn.label}</span>
                        <kbd className="rounded border border-current/25 px-1 font-mono text-[10px]">
                          {btn.keyHint}
                        </kbd>
                      </span>
                      <span className="mt-0.5 text-[10.5px] opacity-85">
                        {lockedEasy ? 'Khóa (0.75x)' : btn.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </ReviewCardShell>

        {pendingWrongOutcome && (
          <ImmediateExplanationBox
            item={item}
            userState={userState}
            accent={accent}
            showRetryNotice={showRetryNotice}
            onContinue={() => onComplete(pendingWrongOutcome)}
          />
        )}
      </div>
    );
  }

  // ---------------- Tier 1 & 2: 4-Option Meaning Reflex ----------------
  return (
    <div className="space-y-4">
      <ReviewCardShell
        cefr={item.cefr}
        catSparkle={Boolean(correctBadge)}
        metaRight={`G1 · Bậc ${tier} · ${item.pos}`}
        promptLabel="Chọn nghĩa cốt lõi chính xác của cụm từ:"
        headline={
          <h2 className="font-vintage text-2xl font-extrabold tracking-tight text-[#2B1B12] sm:text-3xl">
            <TermHighlight term={item.term} group={item.group} />
          </h2>
        }
        audioSlot={
          <AudioControls
            text={item.term}
            accent={accent}
            variant="cassette"
            onUsedSlowAudio={() => setUsedSlowAudio(true)}
          />
        }
      >
        <div className="space-y-3">
          {correctBadge && (
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#4F7756]/55 bg-[#E4EFE6] px-3 py-1.5 text-xs font-bold text-[#233E28]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Chính xác! {correctBadge}</span>
            </div>
          )}

          {/* 4 Vintage Choice Cards Grid */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {options.map((opt, idx) => {
              const isPicked = selectedIndex === idx;
              const isRevealed = selectedIndex !== null;
              let stateClass = '';
              let badgeClass = 'border-[#C9B18C] bg-[#F2E5CD] text-[#5C3D22]';

              if (isRevealed) {
                if (opt.isCorrect) {
                  stateClass = 'vintage-choice-correct';
                  badgeClass = 'border-[#4F7756] bg-[#CFE3D2] text-[#233E28]';
                } else if (isPicked && !opt.isCorrect) {
                  stateClass = 'vintage-choice-wrong';
                  badgeClass = 'border-[#A94438] bg-[#EFCAC4] text-[#6B2118]';
                } else {
                  stateClass = 'opacity-60';
                }
              }

              return (
                <button
                  key={opt.itemId}
                  type="button"
                  disabled={isRevealed}
                  onClick={() => handleSelectMcq(idx)}
                  className={`vintage-choice-card flex items-start gap-2.5 px-3.5 py-3 text-left ${stateClass}`}
                >
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border font-mono text-[11px] font-bold ${badgeClass}`}
                  >
                    {CHOICE_LETTERS[idx] ?? idx + 1}
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-semibold leading-snug">
                    {opt.meaning}
                  </span>
                  {isRevealed && opt.isCorrect && (
                    <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#3E6A46]" />
                  )}
                  {isRevealed && isPicked && !opt.isCorrect && (
                    <XCircle className="h-4.5 w-4.5 shrink-0 text-[#A94438]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </ReviewCardShell>

      {pendingWrongOutcome && (
        <ImmediateExplanationBox
          item={item}
          userState={userState}
          selectedWrongTerm={
            selectedIndex !== null && options[selectedIndex] && !options[selectedIndex].isCorrect
              ? lexicon.find((x) => x.item_id === options[selectedIndex].itemId)?.term
              : undefined
          }
          accent={accent}
          showRetryNotice={showRetryNotice}
          onContinue={() => onComplete(pendingWrongOutcome)}
        />
      )}
    </div>
  );
}
