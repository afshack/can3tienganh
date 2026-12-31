import { useEffect, useMemo, useRef, useState } from 'react';
import { Atom, CheckCircle2, Globe2, Keyboard, Send } from 'lucide-react';
import { GRADE_LABELS, gradeAnswer } from '../../engine/grader';
import type {
  ClozeDomain,
  LexicalItem,
  PhysicsTag,
  UserItemState,
  VoiceAccent,
} from '../../types';
import { playCorrectChime, playWrongSoft } from '../../utils/sound';
import { AudioControls } from './AudioControls';
import {
  ImmediateExplanationBox,
  type GameOutcome,
} from './ImmediateExplanationBox';
import { ReviewCardShell } from './ReviewCardShell';

interface Game5DualClozeProps {
  item: LexicalItem;
  userState: UserItemState;
  tier: 1 | 2 | 3;
  accent: VoiceAccent;
  combo: number;
  forcedDomain?: ClozeDomain;
  zeroHintMode?: boolean;
  showRetryNotice?: boolean;
  onComplete: (outcome: GameOutcome) => void;
}

const PHYSICS_THEME: Record<
  PhysicsTag,
  { border: string; badge: string; label: string }
> = {
  Nhiệt: {
    border: 'border-[#C68953]',
    badge: 'border-[#C68953]/70 bg-[#F7E8D2] text-[#7A3F14]',
    label: 'Nhiệt · Vật lý 12',
  },
  Khí: {
    border: 'border-[#6E8E72]',
    badge: 'border-[#6E8E72]/70 bg-[#E6EFE4] text-[#2F4E35]',
    label: 'Khí · Vật lý 12',
  },
  Từ: {
    border: 'border-[#A8855A]',
    badge: 'border-[#A8855A]/70 bg-[#F2E5D0] text-[#5D3F1E]',
    label: 'Từ · Vật lý 12',
  },
  'Hạt nhân': {
    border: 'border-[#B25A48]',
    badge: 'border-[#B25A48]/70 bg-[#F7E4E0] text-[#7D2E20]',
    label: 'Hạt nhân · Vật lý 12',
  },
};

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Finds and punches out the exact term, any accepted form, or closest inflected form
 * (-s / -es / -ed / -ing / -d) inside the sentence without ever crashing.
 */
function punchClozeBlank(
  sentence: string,
  item: LexicalItem,
): { before: string; blankWord: string; after: string; matched: boolean } {
  const cleanSentence = sentence.trim();
  if (!cleanSentence) {
    return { before: '', blankWord: item.term, after: '', matched: false };
  }

  const forms = Array.from(
    new Set(
      [item.term, ...(item.accepted_forms ?? [])]
        .map((f) => f.trim())
        .filter((f) => f.length >= 2),
    ),
  ).sort((a, b) => b.length - a.length);

  for (const form of forms) {
    const rx = new RegExp(`\\b(${escapeRegExp(form)})\\b`, 'i');
    const m = cleanSentence.match(rx);
    if (m && m.index !== undefined) {
      return {
        before: cleanSentence.slice(0, m.index),
        blankWord: m[1],
        after: cleanSentence.slice(m.index + m[1].length),
        matched: true,
      };
    }
  }

  const words = item.term.trim().split(/\s+/).filter(Boolean);
  if (words.length > 0) {
    const head = words[0];
    const stem = head.endsWith('e') && head.length > 3 ? head.slice(0, -1) : head;
    const restPattern =
      words.length > 1
        ? `\\s+${words
            .slice(1)
            .map((w) => escapeRegExp(w))
            .join('\\s+')}`
        : '';
    const inflectRx = new RegExp(
      `\\b(${escapeRegExp(stem)}[a-z]{0,4}${restPattern})\\b`,
      'i',
    );
    const m = cleanSentence.match(inflectRx);
    if (m && m.index !== undefined) {
      return {
        before: cleanSentence.slice(0, m.index),
        blankWord: m[1],
        after: cleanSentence.slice(m.index + m[1].length),
        matched: true,
      };
    }
  }

  return {
    before: `${cleanSentence} → `,
    blankWord: item.term,
    after: '',
    matched: false,
  };
}

/**
 * G5 — Điền Khuyết Ngữ Cảnh Kép (Dual-Domain Cloze)
 * Styled in 100% Vintage Analog Lo-fi Study parchment card shell.
 */
export function Game5DualCloze({
  item,
  userState,
  tier,
  accent,
  combo,
  forcedDomain,
  zeroHintMode = false,
  showRetryNotice = true,
  onComplete,
}: Game5DualClozeProps) {
  const startTimeRef = useRef<number>(Date.now());
  const autoAdvanceRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [answer, setAnswer] = useState('');
  const [usedSlowAudio, setUsedSlowAudio] = useState(false);
  const [hadMinorTypo, setHadMinorTypo] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusKind, setStatusKind] = useState<'idle' | 'typo' | 'ok'>('idle');
  const [pendingWrongOutcome, setPendingWrongOutcome] =
    useState<GameOutcome | null>(null);

  const effectiveTier: 1 | 2 | 3 = zeroHintMode ? 3 : tier;

  const hasValidEx2 =
    item.physics_tag !== 'NONE' &&
    item.ex2.trim().length > 0 &&
    item.physics_tag in PHYSICS_THEME;

  const activeDomain: ClozeDomain = useMemo(() => {
    if (forcedDomain === 'ex2' && hasValidEx2) return 'ex2';
    if (forcedDomain === 'ex1') return 'ex1';
    if (!hasValidEx2) return 'ex1';
    if (!item.ex1.trim()) return 'ex2';
    if (userState.last_cloze_domain === 'ex1') return 'ex2';
    if (userState.last_cloze_domain === 'ex2') return 'ex1';
    return userState.reps % 2 === 1 ? 'ex2' : 'ex1';
  }, [forcedDomain, hasValidEx2, item.ex1, userState.last_cloze_domain, userState.reps]);

  const rawSentence =
    activeDomain === 'ex2' && hasValidEx2 ? item.ex2 : item.ex1 || item.ex2;

  const cloze = useMemo(
    () => punchClozeBlank(rawSentence, item),
    [rawSentence, item],
  );

  const gradingItem = useMemo(() => {
    const extraForms = Array.from(
      new Set([
        item.term,
        ...(item.accepted_forms ?? []),
        ...(cloze.matched ? [cloze.blankWord] : []),
      ]),
    );
    return {
      term: item.term,
      accepted_forms: extraForms,
    };
  }, [item, cloze]);

  useEffect(() => {
    startTimeRef.current = Date.now();
    setAnswer('');
    setUsedSlowAudio(false);
    setHadMinorTypo(false);
    setStatusMsg(null);
    setStatusKind('idle');
    setPendingWrongOutcome(null);
    window.setTimeout(() => inputRef.current?.focus(), 60);

    return () => {
      if (autoAdvanceRef.current !== null) {
        window.clearTimeout(autoAdvanceRef.current);
        autoAdvanceRef.current = null;
      }
    };
  }, [item.item_id, effectiveTier, activeDomain]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (statusKind === 'ok' || pendingWrongOutcome) return;
    const raw = answer.trim();
    if (!raw) return;

    const latencyMs = Math.max(200, Date.now() - startTimeRef.current);
    const hintLevel = effectiveTier === 1 ? 1 : 0;

    const graded = gradeAnswer({
      userAnswer: raw,
      item: gradingItem,
      mode: 'CLOZE',
      hint_level: hintLevel,
      latency_ms: latencyMs,
      rt_base_ms: userState.rt_base_ms,
      used_slow_audio: usedSlowAudio,
    });

    if (graded.matchType === 'MINOR_TYPO') {
      playWrongSoft();
      setHadMinorTypo(true);
      setStatusKind('typo');
      setStatusMsg(
        'Chính tả lệch đúng 1 ký tự — hãy chỉnh lại chuẩn để chốt đáp án (trần Hard).',
      );
      inputRef.current?.focus();
      return;
    }

    if (graded.matchType === 'EXACT') {
      const finalGrade = hadMinorTypo && graded.grade > 2 ? 2 : graded.grade;
      playCorrectChime(combo + 1);
      setStatusKind('ok');
      setStatusMsg(
        `Chính xác! "${cloze.blankWord}" · ${GRADE_LABELS[finalGrade]}`,
      );

      const outcome: GameOutcome = {
        grade: finalGrade,
        isCorrect: true,
        mode: 'CLOZE',
        gate: 'F2',
        userAnswer: raw,
        matchType: hadMinorTypo ? 'MINOR_TYPO' : 'EXACT',
        hintLevel,
        latencyMs,
        usedSlowAudio,
        clozeDomain: activeDomain,
      };

      autoAdvanceRef.current = window.setTimeout(() => {
        onComplete(outcome);
      }, 650);
      return;
    }

    playWrongSoft();
    setPendingWrongOutcome({
      grade: 1,
      isCorrect: false,
      mode: 'CLOZE',
      gate: 'F2',
      userAnswer: raw,
      matchType: 'WRONG',
      hintLevel,
      latencyMs,
      usedSlowAudio,
      errorTag: graded.prepositionMismatch
        ? 'PREPOSITION_COLLOCATION'
        : 'SPELLING_AUDIO',
      clozeDomain: activeDomain,
    });
  };

  const isPhysics = activeDomain === 'ex2' && hasValidEx2;
  const physStyle =
    isPhysics && item.physics_tag !== 'NONE'
      ? PHYSICS_THEME[item.physics_tag]
      : null;

  const firstLetterHint = item.term
    .trim()
    .split(/\s+/)
    .map((w) => `${w[0] ?? ''}${'_'.repeat(Math.max(1, w.length - 1))}`)
    .join(' ');

  return (
    <div className="space-y-4">
      <ReviewCardShell
        cefr={item.cefr}
        promptLabel={
          isPhysics
            ? `Điền từ vào ngữ cảnh Vật lý 12 (${item.physics_tag}):`
            : 'Điền từ vào ngữ cảnh học thuật (Ex1):'
        }
        metaRight={`G5 · Bậc ${effectiveTier}`}
        catSparkle={statusKind === 'ok'}
        headline={
          <div className="space-y-1.5">
            {effectiveTier === 1 && (
              <p className="text-[15px] font-bold leading-snug text-[#2D1B0F] sm:text-base">
                {item.meaning_vi_core}{' '}
                <span className="ml-1 font-mono text-xs font-semibold text-[#9E4F19]">
                  ({firstLetterHint})
                </span>
              </p>
            )}
            {effectiveTier === 2 && (
              <p className="font-mono text-xs font-semibold text-[#5E3F24]">
                Từ loại: ({item.pos}) · không gợi ý nghĩa tiếng Việt
              </p>
            )}
            {effectiveTier === 3 && (
              <p className="text-xs font-medium text-[#6C4B30]">
                0 gợi ý tiếng Việt · chấp nhận dạng chia trong câu.
              </p>
            )}

            <div className="pt-0.5">
              {physStyle ? (
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-bold ${physStyle.badge}`}
                >
                  <Atom className="h-3 w-3" />
                  <span>{physStyle.label}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#6E8E72]/70 bg-[#E6EFE4] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#2F4E35]">
                  <Globe2 className="h-3 w-3" />
                  <span>Thực tế · Ex1</span>
                </span>
              )}
            </div>
          </div>
        }
        audioSlot={
          <AudioControls
            text={rawSentence}
            accent={accent}
            variant="cassette"
            disableShortcuts
            onUsedSlowAudio={() => setUsedSlowAudio(true)}
          />
        }
      >
        <div className="space-y-3.5">
          {/* Aged Cloze Reading Slip */}
          <div
            className={`rounded-xl border border-dashed bg-[#FFFBF2] px-4 py-3.5 text-[15px] leading-relaxed font-medium text-[#2D1B0F] shadow-[inset_0_1px_2px_rgba(90,56,28,0.08)] sm:text-base ${
              physStyle ? physStyle.border : 'border-[#C9AD82]'
            }`}
          >
            <span>{cloze.before}</span>
            <span
              className={`mx-1 inline-block rounded-md border-b-2 px-2 py-0.5 font-mono text-[14px] font-bold sm:text-[15px] ${
                statusKind === 'ok'
                  ? 'border-[#4A7554] bg-[#E4EFE6] text-[#26452E]'
                  : pendingWrongOutcome
                    ? 'border-[#B24C2B] bg-[#F8E5E2] text-[#7D2E20]'
                    : 'border-[#B24C2B] bg-[#F7E8CF] text-[#8A3B1E]'
              }`}
            >
              {statusKind === 'ok' || pendingWrongOutcome
                ? cloze.blankWord
                : answer.trim() || '________'}
            </span>
            <span>{cloze.after}</span>
          </div>

          {/* Single-row Input + Sienna Leather CTA */}
          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-2 min-[360px]:flex-row min-[360px]:items-center"
          >
            <div className="relative flex-1">
              <Keyboard className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9B7752]" />
              <input
                ref={inputRef}
                type="text"
                value={answer}
                disabled={statusKind === 'ok' || Boolean(pendingWrongOutcome)}
                onChange={(e) => {
                  setAnswer(e.target.value);
                  if (statusKind === 'typo') setStatusKind('idle');
                }}
                placeholder={
                  effectiveTier === 1
                    ? `Nhập (${firstLetterHint})...`
                    : 'Nhập từ cần điền...'
                }
                autoComplete="off"
                spellCheck={false}
                className={`vintage-input w-full py-2.5 pr-3 pl-9 text-sm ${
                  statusKind === 'typo'
                    ? 'border-[#B26A2B] bg-[#FDF1DB] text-[#6E340F]'
                    : ''
                }`}
              />
            </div>

            <button
              type="submit"
              disabled={
                !answer.trim() ||
                statusKind === 'ok' ||
                Boolean(pendingWrongOutcome)
              }
              className="vintage-btn-sienna shrink-0 px-4 py-2.5 text-[13px] font-bold whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Điền vào câu</span>
            </button>
          </form>

          {statusMsg && !pendingWrongOutcome && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
                statusKind === 'ok'
                  ? 'border-[#4A7554]/70 bg-[#E4EFE6] text-[#26452E]'
                  : 'border-[#B87D3E]/70 bg-[#F9ECD4] text-[#6E3C12]'
              }`}
            >
              {statusKind === 'ok' && (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              <span>{statusMsg}</span>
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
