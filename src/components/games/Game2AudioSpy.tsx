import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Headphones, Send, XCircle } from 'lucide-react';
import { GRADE_LABELS, gradeAnswer } from '../../engine/grader';
import { buildTermDistractors } from '../../engine/queue';
import type { LexicalItem, UserItemState, VoiceAccent } from '../../types';
import { playCorrectChime, playWrongSoft } from '../../utils/sound';
import { AudioControls } from './AudioControls';
import {
  ImmediateExplanationBox,
  type GameOutcome,
} from './ImmediateExplanationBox';
import { ReviewCardShell } from './ReviewCardShell';

interface Game2AudioSpyProps {
  item: LexicalItem;
  userState: UserItemState;
  lexicon: readonly LexicalItem[];
  tier: 1 | 2 | 3;
  accent: VoiceAccent;
  combo: number;
  cardKey?: string;
  showRetryNotice?: boolean;
  onComplete: (outcome: GameOutcome) => void;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function maskTermInSentence(sentence: string, item: LexicalItem): string {
  const candidates = [item.term, ...(item.accepted_forms ?? [])]
    .map((c) => c.trim())
    .filter((c) => c.length >= 2)
    .sort((a, b) => b.length - a.length);

  let masked = sentence;
  for (const form of candidates) {
    const regex = new RegExp(`\\b${escapeRegExp(form)}\\b`, 'gi');
    if (regex.test(masked)) {
      masked = masked.replace(regex, '________');
      return masked;
    }
  }
  return masked;
}

export function Game2AudioSpy({
  item,
  userState,
  lexicon,
  tier,
  accent,
  combo,
  cardKey,
  showRetryNotice = true,
  onComplete,
}: Game2AudioSpyProps) {
  const startTimeRef = useRef<number>(Date.now());
  const autoAdvanceRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [usedSlowAudio, setUsedSlowAudio] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [dictationInput, setDictationInput] = useState('');
  const [hadMinorTypo, setHadMinorTypo] = useState(false);
  const [typoNotice, setTypoNotice] = useState<string | null>(null);
  const [correctBadge, setCorrectBadge] = useState<string | null>(null);
  const [pendingWrongOutcome, setPendingWrongOutcome] =
    useState<GameOutcome | null>(null);

  const options = useMemo(
    () => buildTermDistractors(item, lexicon),
    [item, lexicon],
  );

  const audioText =
    tier === 2 && item.ex1.trim().length > 0 ? item.ex1 : item.term;

  const autoPlayKey = cardKey ?? `${item.item_id}_G2_T${tier}`;

  const handleUsedSlowAudio = useCallback(() => {
    setUsedSlowAudio(true);
  }, []);

  const maskedEx1 = useMemo(
    () => (item.ex1.trim() ? maskTermInSentence(item.ex1, item) : ''),
    [item],
  );

  useEffect(() => {
    startTimeRef.current = Date.now();
    setUsedSlowAudio(false);
    setSelectedIndex(null);
    setDictationInput('');
    setHadMinorTypo(false);
    setTypoNotice(null);
    setCorrectBadge(null);
    setPendingWrongOutcome(null);

    if (tier === 3) {
      window.setTimeout(() => inputRef.current?.focus(), 80);
    }

    return () => {
      if (autoAdvanceRef.current !== null) {
        window.clearTimeout(autoAdvanceRef.current);
        autoAdvanceRef.current = null;
      }
    };
  }, [item.item_id, tier]);

  const handleSelectOption = useCallback(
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
        setCorrectBadge(
          `${GRADE_LABELS[graded.grade]}${usedSlowAudio ? ' · Khóa Easy (0.75x)' : ''}`,
        );

        const outcome: GameOutcome = {
          grade: graded.grade,
          isCorrect: true,
          mode: 'AUDIO_DICTATION',
          gate: 'F3',
          userAnswer: chosen.term,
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
          mode: 'AUDIO_DICTATION',
          gate: 'F3',
          userAnswer: chosen.term,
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

  const handleSubmitDictation = (e: React.FormEvent) => {
    e.preventDefault();
    if (pendingWrongOutcome || correctBadge) return;
    const raw = dictationInput.trim();
    if (!raw) return;

    const latencyMs = Math.max(200, Date.now() - startTimeRef.current);
    const graded = gradeAnswer({
      userAnswer: raw,
      item,
      mode: 'AUDIO_DICTATION',
      hint_level: 0,
      latency_ms: latencyMs,
      rt_base_ms: userState.rt_base_ms,
      used_slow_audio: usedSlowAudio,
    });

    if (graded.matchType === 'MINOR_TYPO') {
      playWrongSoft();
      setHadMinorTypo(true);
      setTypoNotice(
        'Lệch đúng 1 ký tự chính tả — hãy sửa lại cho chuẩn (trần tối đa Hard).',
      );
      inputRef.current?.focus();
      return;
    }

    if (graded.matchType === 'EXACT') {
      const cappedGrade = hadMinorTypo && graded.grade > 2 ? 2 : graded.grade;
      playCorrectChime(combo + 1);
      setTypoNotice(null);
      setCorrectBadge(
        `${GRADE_LABELS[cappedGrade]}${
          hadMinorTypo
            ? ' · Đã sửa typo'
            : usedSlowAudio
              ? ' · Khóa Easy (0.75x)'
              : ''
        }`,
      );

      const outcome: GameOutcome = {
        grade: cappedGrade,
        isCorrect: true,
        mode: 'AUDIO_DICTATION',
        gate: 'F3',
        userAnswer: raw,
        matchType: hadMinorTypo ? 'MINOR_TYPO' : 'EXACT',
        hintLevel: 0,
        latencyMs,
        usedSlowAudio,
      };

      autoAdvanceRef.current = window.setTimeout(() => {
        onComplete(outcome);
      }, 650);
      return;
    }

    playWrongSoft();
    setTypoNotice(null);
    setPendingWrongOutcome({
      grade: 1,
      isCorrect: false,
      mode: 'AUDIO_DICTATION',
      gate: 'F3',
      userAnswer: raw,
      matchType: 'WRONG',
      hintLevel: 0,
      latencyMs,
      usedSlowAudio,
    });
  };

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

      if (pendingWrongOutcome && e.key === 'Enter') {
        e.preventDefault();
        onComplete(pendingWrongOutcome);
        return;
      }

      if (tier !== 3 && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < options.length) {
          e.preventDefault();
          handleSelectOption(idx);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectOption, onComplete, options.length, pendingWrongOutcome, tier]);

  return (
    <div className="space-y-5">
      <ReviewCardShell
        cefr={item.cefr}
        catSparkle={Boolean(correctBadge)}
        metaRight={`G2 · Bậc ${tier} · ${item.pos}`}
        promptLabel={
          tier === 1
            ? 'Nghe phát âm và chọn đúng cách viết:'
            : tier === 2
              ? 'Nghe câu ngữ cảnh và bắt đúng cụm từ mục tiêu:'
              : 'Nghe phát âm và gõ chính xác cụm từ tiếng Anh:'
        }
        headline={
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7A5838]">
            <Headphones className="h-3.5 w-3.5 text-[#9E4F19]" />
            <span>
              Phím <kbd className="rounded border border-[#C9B18C] bg-[#EFE1C6] px-1 font-mono text-[10px] font-bold">R</kbd> nghe 1.0x ·{' '}
              <kbd className="rounded border border-[#C9B18C] bg-[#EFE1C6] px-1 font-mono text-[10px] font-bold">S</kbd> chậm 0.75x
            </span>
          </span>
        }
        audioSlot={
          <AudioControls
            text={audioText}
            accent={accent}
            autoPlay
            autoPlayKey={autoPlayKey}
            showEqualizer
            variant="cassette"
            disableShortcuts={tier === 3}
            onUsedSlowAudio={handleUsedSlowAudio}
          />
        }
      >
        <div className="space-y-3.5">
          {tier === 2 && maskedEx1 && (
            <div className="rounded-xl border border-[#C9B18C] bg-[#FFFDF7] px-3.5 py-2.5 text-sm leading-relaxed text-[#2B1B12] shadow-[inset_0_1px_2px_rgba(84,52,22,0.06)]">
              {maskedEx1}
            </div>
          )}

          {tier === 3 && (
            <div className="rounded-xl border border-[#C9B18C] bg-[#FFFDF7] px-3.5 py-2.5 shadow-[inset_0_1px_2px_rgba(84,52,22,0.06)]">
              <p className="text-[11px] font-semibold text-[#7A5838]">
                Gợi ý nghĩa cốt lõi:
              </p>
              <p className="mt-0.5 text-sm font-bold text-[#2B1B12]">
                {item.meaning_vi_core}
              </p>
            </div>
          )}

          {correctBadge && (
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#4F7756]/55 bg-[#E4EFE6] px-3 py-1.5 text-xs font-bold text-[#233E28]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Chính xác! {correctBadge}</span>
            </div>
          )}

          {/* Tier 1 & 2 Options */}
          {tier !== 3 ? (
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
                    onClick={() => handleSelectOption(idx)}
                    className={`vintage-choice-card flex items-center gap-2.5 px-3.5 py-3 text-left ${stateClass}`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border font-mono text-[11px] font-bold ${badgeClass}`}
                    >
                      {['A', 'B', 'C', 'D'][idx] ?? idx + 1}
                    </span>
                    <span className="min-w-0 flex-1 font-mono text-sm font-bold tracking-tight">
                      {opt.term}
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
          ) : (
            /* Tier 3 Pure Dictation Form */
            <form onSubmit={handleSubmitDictation} className="space-y-2.5">
              <div className="flex flex-col gap-2 min-[360px]:flex-row">
                <input
                  ref={inputRef}
                  type="text"
                  value={dictationInput}
                  disabled={Boolean(pendingWrongOutcome || correctBadge)}
                  onChange={(e) => setDictationInput(e.target.value)}
                  placeholder="Gõ cụm từ bạn vừa nghe..."
                  autoComplete="off"
                  spellCheck={false}
                  className={`vintage-input min-w-0 flex-1 px-3.5 py-2.5 font-mono text-sm font-semibold ${
                    typoNotice ? '!border-[#C27330] !bg-[#F8EAD0]' : ''
                  }`}
                />
                <button
                  type="submit"
                  disabled={
                    !dictationInput.trim() || Boolean(pendingWrongOutcome || correctBadge)
                  }
                  className="vintage-btn-sienna inline-flex shrink-0 items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-bold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Kiểm tra</span>
                </button>
              </div>

              {typoNotice && (
                <p className="rounded-lg border border-[#C28A48] bg-[#F5E4C3] px-3 py-2 text-xs font-medium text-[#6B3A0E]">
                  {typoNotice}
                </p>
              )}
            </form>
          )}
        </div>
      </ReviewCardShell>

      {pendingWrongOutcome && (
        <ImmediateExplanationBox
          item={item}
          userState={userState}
          selectedWrongTerm={
            tier !== 3 &&
            selectedIndex !== null &&
            options[selectedIndex] &&
            !options[selectedIndex].isCorrect
              ? options[selectedIndex].term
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
