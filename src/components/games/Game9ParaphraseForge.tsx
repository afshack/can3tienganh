import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Keyboard, Send } from 'lucide-react';
import { GRADE_LABELS, gradeAnswer } from '../../engine/grader';
import type { LexicalItem, UserItemState, VoiceAccent } from '../../types';
import { playCorrectChime, playWrongSoft } from '../../utils/sound';
import {
  ImmediateExplanationBox,
  type GameOutcome,
} from './ImmediateExplanationBox';
import { ReviewCardShell } from './ReviewCardShell';
import { TermHighlight } from './TermHighlight';

interface Game9ParaphraseForgeProps {
  item: LexicalItem;
  userState: UserItemState;
  accent: VoiceAccent;
  combo: number;
  zeroHintMode?: boolean;
  showRetryNotice?: boolean;
  onComplete: (outcome: GameOutcome) => void;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildParaphraseSentence(item: LexicalItem): {
  simplePhrase: string;
  before: string;
  after: string;
  upgradedFull: string;
} {
  const cleanSynonyms = (item.synonyms ?? [])
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.toLowerCase() !== item.term.toLowerCase());

  const simplePhrase =
    cleanSynonyms[0] ?? `nghĩa: "${item.meaning_vi_core}"`;

  const sourceSentence =
    item.ex1.trim() ||
    item.ex2.trim() ||
    `Authorities decided to ${item.term} to strengthen long-term outcomes.`;

  const forms = [item.term, ...(item.accepted_forms ?? [])]
    .map((f) => f.trim())
    .filter((f) => f.length >= 2)
    .sort((a, b) => b.length - a.length);

  for (const form of forms) {
    const rx = new RegExp(`\\b(${escapeRegExp(form)})\\b`, 'i');
    const m = sourceSentence.match(rx);
    if (m && m.index !== undefined) {
      return {
        simplePhrase,
        before: sourceSentence.slice(0, m.index),
        after: sourceSentence.slice(m.index + m[1].length),
        upgradedFull: sourceSentence,
      };
    }
  }

  const head = item.term.trim().split(/\s+/)[0] ?? '';
  if (head.length >= 4) {
    const stem = head.endsWith('e') ? head.slice(0, -1) : head;
    const rx = new RegExp(`\\b(${escapeRegExp(stem)}[a-z]{0,4})\\b`, 'i');
    const m = sourceSentence.match(rx);
    if (m && m.index !== undefined) {
      return {
        simplePhrase,
        before: sourceSentence.slice(0, m.index),
        after: sourceSentence.slice(m.index + m[1].length),
        upgradedFull: sourceSentence,
      };
    }
  }

  return {
    simplePhrase,
    before: 'In academic writing, replace the basic expression ',
    after: ` to sound more precise (${item.cefr}).`,
    upgradedFull: `In academic writing, use "${item.term}" to sound more precise (${item.cefr}).`,
  };
}

/**
 * G9 — Chuyển Giao & Paraphrase (S >= 14d, unlocks Gate F4)
 * Styled in 100% Vintage Analog Lo-fi Study parchment card shell.
 */
export function Game9ParaphraseForge({
  item,
  userState,
  accent,
  combo,
  zeroHintMode = false,
  showRetryNotice = true,
  onComplete,
}: Game9ParaphraseForgeProps) {
  const startTimeRef = useRef<number>(Date.now());
  const autoAdvanceRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [typed, setTyped] = useState('');
  const [hadMinorTypo, setHadMinorTypo] = useState(false);
  const [status, setStatus] = useState<'idle' | 'typo' | 'upgraded' | 'wrong'>(
    'idle',
  );
  const [message, setMessage] = useState<string | null>(null);
  const [pendingWrongOutcome, setPendingWrongOutcome] =
    useState<GameOutcome | null>(null);

  const prompt = useMemo(() => buildParaphraseSentence(item), [item]);

  useEffect(() => {
    startTimeRef.current = Date.now();
    setTyped('');
    setHadMinorTypo(false);
    setStatus('idle');
    setMessage(null);
    setPendingWrongOutcome(null);
    window.setTimeout(() => inputRef.current?.focus(), 60);

    return () => {
      if (autoAdvanceRef.current !== null) {
        window.clearTimeout(autoAdvanceRef.current);
        autoAdvanceRef.current = null;
      }
    };
  }, [item.item_id]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (status === 'upgraded' || pendingWrongOutcome) return;
    const raw = typed.trim();
    if (!raw) return;

    const latencyMs = Math.max(200, Date.now() - startTimeRef.current);
    const graded = gradeAnswer({
      userAnswer: raw,
      item,
      mode: 'TYPING',
      hint_level: 0,
      latency_ms: latencyMs,
      rt_base_ms: userState.rt_base_ms,
      used_slow_audio: false,
    });

    if (graded.matchType === 'MINOR_TYPO') {
      playWrongSoft();
      setHadMinorTypo(true);
      setStatus('typo');
      setMessage(
        'Lệch đúng 1 ký tự chính tả — rèn lại chuẩn để hoàn tất nâng cấp (trần Hard).',
      );
      inputRef.current?.focus();
      return;
    }

    if (graded.matchType === 'EXACT') {
      const finalGrade = hadMinorTypo && graded.grade > 2 ? 2 : graded.grade;
      playCorrectChime(combo + 2);
      setStatus('upgraded');
      setMessage(
        `Nâng cấp ${item.cefr} thành công! Mở khóa Cổng F4 · ${GRADE_LABELS[finalGrade]}`,
      );

      const outcome: GameOutcome = {
        grade: finalGrade,
        isCorrect: true,
        mode: 'TYPING',
        gate: 'F4',
        userAnswer: raw,
        matchType: hadMinorTypo ? 'MINOR_TYPO' : 'EXACT',
        hintLevel: 0,
        latencyMs,
        usedSlowAudio: false,
      };

      autoAdvanceRef.current = window.setTimeout(() => {
        onComplete(outcome);
      }, 950);
      return;
    }

    playWrongSoft();
    setStatus('wrong');
    setPendingWrongOutcome({
      grade: 1,
      isCorrect: false,
      mode: 'TYPING',
      gate: 'F4',
      userAnswer: raw,
      matchType: 'WRONG',
      hintLevel: 0,
      latencyMs,
      usedSlowAudio: false,
      errorTag: graded.prepositionMismatch
        ? 'PREPOSITION_COLLOCATION'
        : 'SEMANTIC_CONFUSION',
    });
  };

  return (
    <div className="space-y-4">
      <ReviewCardShell
        cefr={item.cefr}
        promptLabel={
          status === 'upgraded'
            ? `Bản nâng cấp học thuật (${item.cefr}) đã xong:`
            : `Nâng cấp phần gạch chân sang cụm chuẩn ${item.cefr}:`
        }
        metaRight={`G9 · ${item.pos}`}
        catSparkle={status === 'upgraded'}
        cardClassName={
          status === 'upgraded'
            ? 'animate-upgrade-flip ring-2 ring-[#4A7554]/60'
            : ''
        }
        headline={
          !zeroHintMode ? (
            <p className="text-xs font-medium text-[#6C4B30]">
              Nghĩa mục tiêu:{' '}
              <strong className="text-[#2D1B0F]">{item.meaning_vi_core}</strong>
            </p>
          ) : undefined
        }
      >
        <div className="space-y-3.5">
          {status === 'upgraded' ? (
            <div className="rounded-xl border border-[#4A7554] bg-[#EFF6F0] p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#2D5538]">
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>Upgraded {item.cefr} Expression</span>
              </p>
              <p className="mt-1.5 text-[16px] leading-relaxed font-semibold text-[#2D1B0F]">
                {prompt.before}
                <span className="mx-1 rounded-md bg-[#DCEAD8] px-2 py-0.5 text-[#233E2A]">
                  <TermHighlight term={item.term} group={item.group} />
                </span>
                {prompt.after}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#C9AD82] bg-[#FFFBF2] p-4 text-[15px] leading-relaxed font-medium text-[#2D1B0F] sm:text-base">
              <span>{prompt.before}</span>
              <span className="mx-1 inline-block rounded-md bg-[#F6E4C2] px-2 py-0.5 font-semibold text-[#7A3F14] underline decoration-[#B24C2B] decoration-2 underline-offset-4">
                {prompt.simplePhrase}
              </span>
              <span>{prompt.after}</span>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-2 min-[360px]:flex-row min-[360px]:items-center"
          >
            <div className="relative flex-1">
              <Keyboard className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9B7752]" />
              <input
                ref={inputRef}
                type="text"
                value={typed}
                disabled={status === 'upgraded' || Boolean(pendingWrongOutcome)}
                onChange={(e) => {
                  setTyped(e.target.value);
                  if (status === 'typo') setStatus('idle');
                }}
                placeholder={`Nâng cấp thay "${prompt.simplePhrase}"...`}
                autoComplete="off"
                spellCheck={false}
                className={`vintage-input w-full py-2.5 pr-3 pl-9 text-sm ${
                  status === 'typo'
                    ? 'border-[#B26A2B] bg-[#FDF1DB] text-[#6E340F]'
                    : ''
                }`}
              />
            </div>

            <button
              type="submit"
              disabled={
                !typed.trim() ||
                status === 'upgraded' ||
                Boolean(pendingWrongOutcome)
              }
              className="vintage-btn-sienna shrink-0 px-4 py-2.5 text-[13px] font-bold whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Rèn nâng cấp</span>
            </button>
          </form>

          {message && !pendingWrongOutcome && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
                status === 'upgraded'
                  ? 'border-[#4A7554]/70 bg-[#E4EFE6] text-[#26452E]'
                  : 'border-[#B87D3E]/70 bg-[#F9ECD4] text-[#6E3C12]'
              }`}
            >
              {status === 'upgraded' && (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              <span>{message}</span>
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
