import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  BookmarkCheck,
  CheckCircle2,
  Search,
  Send,
  XCircle,
} from 'lucide-react';
import {
  GRADE_LABELS,
  KEY_PREPOSITIONS,
  evaluateTextMatch,
  gradeAnswer,
} from '../../engine/grader';
import type { LexicalItem, UserItemState, VoiceAccent } from '../../types';
import { playCorrectChime, playWrongSoft } from '../../utils/sound';
import {
  ImmediateExplanationBox,
  type GameOutcome,
} from './ImmediateExplanationBox';
import { ReviewCardShell } from './ReviewCardShell';

interface Game6TrapBusterProps {
  item: LexicalItem;
  userState: UserItemState;
  lexicon: readonly LexicalItem[];
  tier: 1 | 2 | 3;
  accent: VoiceAccent;
  combo: number;
  showRetryNotice?: boolean;
  onComplete: (outcome: GameOutcome) => void;
}

const CONFUSABLE_PREPS: Record<string, string[]> = {
  in: ['on', 'out', 'into'],
  out: ['in', 'off', 'away'],
  on: ['in', 'at', 'for'],
  off: ['out', 'down', 'away'],
  to: ['for', 'with', 'at'],
  for: ['to', 'of', 'on'],
  of: ['for', 'from', 'in'],
  with: ['to', 'by', 'for'],
  from: ['of', 'off', 'out'],
  up: ['down', 'out', 'off'],
  down: ['up', 'off', 'out'],
};

const CONFUSABLE_VERBS: Record<string, string[]> = {
  take: ['make', 'do', 'give'],
  make: ['do', 'take', 'have'],
  do: ['make', 'take', 'get'],
  give: ['take', 'make', 'put'],
  pay: ['give', 'make', 'spend'],
  phase: ['fade', 'turn', 'step'],
  mitigate: ['avert', 'abolish', 'prevent'],
  alleviate: ['eliminate', 'curb', 'suppress'],
  curb: ['cure', 'alleviate', 'avoid'],
  avert: ['alleviate', 'mitigate', 'invert'],
};

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Extracts a planted wrong word (trap token) and correct replacement for Tier 1 & Tier 2.
 */
function buildTrapChallenge(
  item: LexicalItem,
  lexicon: readonly LexicalItem[],
): {
  sentence: string;
  tokens: string[];
  trapTokenIndex: number;
  wrongWord: string;
  correctWord: string;
  choices: string[];
  isPrepOrColloc: boolean;
} {
  const baseSentence =
    item.ex1.trim() ||
    item.ex2.trim() ||
    `Experts strongly advise teams to ${item.term} in modern systems.`;

  const termWords = item.term.trim().split(/\s+/).filter(Boolean);
  const peerItems = lexicon.filter((x) =>
    item.confusion_set_ids.includes(x.item_id),
  );

  let targetWordInSentence = '';
  let wrongReplacement = '';
  let distractorPool: string[] = [];
  let isPrepOrColloc = false;

  if (termWords.length > 1) {
    const prepWord = termWords.find((w) =>
      KEY_PREPOSITIONS.has(w.toLowerCase()),
    );
    if (prepWord) {
      targetWordInSentence = prepWord;
      const alts = CONFUSABLE_PREPS[prepWord.toLowerCase()] ?? ['on', 'in', 'to'];
      wrongReplacement = alts[0];
      distractorPool = alts;
      isPrepOrColloc = true;
    } else {
      targetWordInSentence = termWords[0];
      const alts = CONFUSABLE_VERBS[termWords[0].toLowerCase()] ?? [
        'make',
        'do',
        'give',
      ];
      wrongReplacement = alts[0];
      distractorPool = alts;
      isPrepOrColloc = true;
    }
  } else {
    targetWordInSentence = termWords[0] ?? item.term;
    const lower = targetWordInSentence.toLowerCase();
    const peerTerms = peerItems
      .map((p) => p.term.trim().split(/\s+/)[0])
      .filter((t) => t.toLowerCase() !== lower);
    const verbAlts = CONFUSABLE_VERBS[lower] ?? [];
    const fallbackPeers = lexicon
      .filter(
        (x) =>
          x.item_id !== item.item_id &&
          x.pos === item.pos &&
          x.term.trim().split(/\s+/).length === 1,
      )
      .slice(0, 4)
      .map((x) => x.term.trim());

    distractorPool = Array.from(
      new Set([...peerTerms, ...verbAlts, ...fallbackPeers, 'prevent', 'make', 'do']),
    ).filter((w) => w.toLowerCase() !== lower);
    wrongReplacement = distractorPool[0] ?? 'avoid';
  }

  const rawTokens = baseSentence.split(/\s+/).filter(Boolean);
  const lowerTarget = targetWordInSentence.toLowerCase();
  const stem =
    lowerTarget.endsWith('e') && lowerTarget.length > 3
      ? lowerTarget.slice(0, -1)
      : lowerTarget;

  let foundIdx = rawTokens.findIndex((tok) => {
    const clean = tok.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
    return (
      clean === lowerTarget ||
      (stem.length >= 4 && clean.startsWith(stem) && clean.length <= stem.length + 4)
    );
  });

  const tokens = [...rawTokens];
  let actualCorrect = targetWordInSentence;

  if (foundIdx === -1) {
    const synthetic = `In formal writing, we must ${item.term} carefully to avoid mistakes.`;
    const synTokens = synthetic.split(/\s+/);
    foundIdx = synTokens.findIndex(
      (t) => t.toLowerCase().replace(/[^a-z]/g, '') === lowerTarget,
    );
    if (foundIdx === -1) foundIdx = 5;
    tokens.splice(0, tokens.length, ...synTokens);
  }

  const origTok = tokens[foundIdx];
  const prefixMatch = origTok.match(/^[^a-zA-Z]*/)?.[0] ?? '';
  const suffixMatch = origTok.match(/[^a-zA-Z]*$/)?.[0] ?? '';
  actualCorrect = origTok.slice(
    prefixMatch.length,
    origTok.length - suffixMatch.length,
  );
  if (!actualCorrect) actualCorrect = targetWordInSentence;

  const styledWrong =
    actualCorrect[0] === actualCorrect[0]?.toUpperCase()
      ? wrongReplacement[0].toUpperCase() + wrongReplacement.slice(1)
      : wrongReplacement;

  tokens[foundIdx] = `${prefixMatch}${styledWrong}${suffixMatch}`;

  const uniqueChoices = Array.from(
    new Set([actualCorrect, ...distractorPool.slice(0, 3)]),
  ).slice(0, 4);

  return {
    sentence: baseSentence,
    tokens,
    trapTokenIndex: foundIdx,
    wrongWord: styledWrong,
    correctWord: actualCorrect,
    choices: shuffle(uniqueChoices),
    isPrepOrColloc,
  };
}

/**
 * G6 — Phá Bẫy Đề Thi (Exam Trap Detective)
 * Styled in 100% Vintage Analog Lo-fi Study parchment card shell (NO RPG shields).
 */
export function Game6TrapBuster({
  item,
  userState,
  lexicon,
  tier,
  accent,
  combo,
  showRetryNotice = true,
  onComplete,
}: Game6TrapBusterProps) {
  const startTimeRef = useRef<number>(Date.now());
  const autoAdvanceRef = useRef<number | null>(null);

  const challenge = useMemo(
    () => buildTrapChallenge(item, lexicon),
    [item, lexicon],
  );

  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [spottedTrap, setSpottedTrap] = useState(false);
  const [wrongSpotClicks, setWrongSpotClicks] = useState<number[]>([]);
  const [typedFix, setTypedFix] = useState('');
  const [fixResolved, setFixResolved] = useState<'idle' | 'ok' | 'wrong'>('idle');
  const [pendingWrongOutcome, setPendingWrongOutcome] =
    useState<GameOutcome | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(null);

  const tier3Options = useMemo(() => {
    const peers = lexicon.filter((x) =>
      item.confusion_set_ids.includes(x.item_id),
    );
    const samePos = lexicon.filter(
      (x) =>
        x.item_id !== item.item_id &&
        !item.confusion_set_ids.includes(x.item_id) &&
        x.pos === item.pos,
    );
    const distractors = [...peers, ...samePos]
      .filter((x) => x.term.toLowerCase() !== item.term.toLowerCase())
      .slice(0, 3);
    return shuffle([item, ...distractors]);
  }, [item, lexicon]);

  const tier3BlankedParagraph = useMemo(() => {
    const base = item.ex1.trim() || item.ex2.trim();
    const rx = new RegExp(`\\b${escapeRegExp(item.term)}\\b`, 'i');
    const firstSentence = rx.test(base)
      ? base.replace(rx, '________')
      : `In this context, specialists need to ________ rather than rely on a rough synonym.`;
    const nuanceCue = item.meaning_vi_nuance
      ? `(${item.meaning_vi_nuance})`
      : `(${item.meaning_vi_core})`;
    return { firstSentence, nuanceCue };
  }, [item]);

  useEffect(() => {
    startTimeRef.current = Date.now();
    setSelectedChoice(null);
    setSpottedTrap(false);
    setWrongSpotClicks([]);
    setTypedFix('');
    setFixResolved('idle');
    setPendingWrongOutcome(null);
    setSuccessNote(null);

    return () => {
      if (autoAdvanceRef.current !== null) {
        window.clearTimeout(autoAdvanceRef.current);
        autoAdvanceRef.current = null;
      }
    };
  }, [item.item_id, tier]);

  const finishCorrect = (
    userAns: string,
    gate: 'F2' | 'F4',
    mode: 'TRAP_DUEL' | 'MCQ_BASIC',
    hintLevel: number = 0,
  ) => {
    const latencyMs = Math.max(200, Date.now() - startTimeRef.current);
    const graded = gradeAnswer({
      userAnswer: item.term,
      item,
      mode,
      hint_level: hintLevel,
      latency_ms: latencyMs,
      rt_base_ms: userState.rt_base_ms,
      used_slow_audio: false,
    });
    const finalGrade =
      wrongSpotClicks.length >= 2 && graded.grade > 2 ? 2 : graded.grade;

    playCorrectChime(combo + 1);
    setSuccessNote(`Phá bẫy thành công! ${GRADE_LABELS[finalGrade]}`);

    const outcome: GameOutcome = {
      grade: finalGrade,
      isCorrect: true,
      mode,
      gate,
      userAnswer: userAns,
      matchType: 'EXACT',
      hintLevel,
      latencyMs,
      usedSlowAudio: false,
    };

    autoAdvanceRef.current = window.setTimeout(() => {
      onComplete(outcome);
    }, 750);
  };

  const triggerWrong = (userAns: string, gate: 'F2' | 'F4') => {
    const latencyMs = Math.max(200, Date.now() - startTimeRef.current);
    playWrongSoft();
    setPendingWrongOutcome({
      grade: 1,
      isCorrect: false,
      mode: 'TRAP_DUEL',
      gate,
      userAnswer: userAns,
      matchType: 'WRONG',
      hintLevel: 0,
      latencyMs,
      usedSlowAudio: false,
      errorTag: challenge.isPrepOrColloc
        ? 'PREPOSITION_COLLOCATION'
        : 'SEMANTIC_CONFUSION',
    });
  };

  // ---------------- TIER 2: INTERACTIVE TRAP DETECTIVE ----------------
  if (tier === 2) {
    const handleTokenClick = (idx: number) => {
      if (spottedTrap || pendingWrongOutcome) return;
      if (idx === challenge.trapTokenIndex) {
        playCorrectChime(2);
        setSpottedTrap(true);
      } else {
        playWrongSoft();
        setWrongSpotClicks((prev) =>
          prev.includes(idx) ? prev : [...prev, idx],
        );
      }
    };

    const handleResolveFix = (choiceWord: string) => {
      if (fixResolved !== 'idle' || pendingWrongOutcome) return;
      const isRight =
        choiceWord.trim().toLowerCase() ===
          challenge.correctWord.toLowerCase() ||
        evaluateTextMatch(choiceWord, item).matchType === 'EXACT';

      if (isRight) {
        setFixResolved('ok');
        finishCorrect(choiceWord, 'F4', 'TRAP_DUEL');
      } else {
        setFixResolved('wrong');
        triggerWrong(choiceWord, 'F4');
      }
    };

    return (
      <div className="space-y-4">
        <ReviewCardShell
          cefr={item.cefr}
          promptLabel={
            spottedTrap
              ? 'Đã phát hiện từ bẫy — chọn hoặc gõ từ sửa đúng:'
              : 'Chạm trực tiếp vào 1 từ sai (bẫy đề thi) trong câu:'
          }
          metaRight="G6 · Bậc 2"
          catSparkle={fixResolved === 'ok'}
          cardClassName={
            spottedTrap ? 'ring-2 ring-[#C28A48]/70 transition-shadow' : ''
          }
          headline={
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7D4B23]">
              {spottedTrap ? (
                <BookmarkCheck className="h-3.5 w-3.5 text-[#8A4E1E]" />
              ) : (
                <Search className="h-3.5 w-3.5 text-[#B24C2B]" />
              )}
              <span>{item.trap_type || 'Phát hiện & gỡ bẫy'} · Cổng F4</span>
            </p>
          }
        >
          <div className="space-y-3.5">
            {/* Clickable Token Sentence */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-dashed border-[#C9AD82] bg-[#F5E9D3]/75 p-3">
              {challenge.tokens.map((tok, idx) => {
                const isTrap = idx === challenge.trapTokenIndex;
                const wasWrongClick = wrongSpotClicks.includes(idx);

                let tokenCls = 'vintage-letter-tile px-2.5 py-1.5 text-[13.5px]';
                if (spottedTrap && isTrap) {
                  tokenCls =
                    fixResolved === 'ok'
                      ? 'rounded-lg border border-[#4A7554] bg-[#E4EFE6] px-2.5 py-1.5 text-[13.5px] font-bold text-[#26452E]'
                      : 'rounded-lg border border-[#B24C2B] bg-[#F8E5E2] px-2.5 py-1.5 text-[13.5px] font-bold text-[#7D2E20] line-through';
                } else if (wasWrongClick) {
                  tokenCls =
                    'animate-gentle-shake rounded-lg border border-[#C9AD82] bg-[#E8D9BF] px-2.5 py-1.5 text-[13.5px] font-semibold text-[#8A6848]';
                }

                return (
                  <button
                    key={`${tok}-${idx}`}
                    type="button"
                    disabled={spottedTrap}
                    onClick={() => handleTokenClick(idx)}
                    className={`transition-colors ${tokenCls}`}
                  >
                    {spottedTrap && isTrap && fixResolved === 'ok'
                      ? challenge.correctWord
                      : tok}
                  </button>
                );
              })}
            </div>

            {/* Brick-Red Archival Trap Notice */}
            {spottedTrap && (
              <div className="space-y-3">
                <div className="rounded-xl border border-[#B24C2B]/70 bg-[#F8E5E2] p-3.5">
                  <p className="flex items-center gap-1.5 text-[11.5px] font-extrabold uppercase tracking-wide text-[#8E321E]">
                    <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
                    <span>Bẫy đề thi · {item.trap_type || 'Nhận diện lỗi'}</span>
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5C2217]">
                    {item.trap ||
                      `Cụm từ chuẩn là "${item.term}" (${item.meaning_vi_core}), tránh nhầm với "${challenge.wrongWord}".`}
                  </p>
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[#5E3F24]">
                    Bước 2: Chọn nhanh từ sửa đúng (hoặc tự gõ):
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {challenge.choices.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        disabled={fixResolved !== 'idle'}
                        onClick={() => handleResolveFix(ch)}
                        className="vintage-choice-card justify-center px-3 py-2 font-mono text-[13px] font-bold disabled:opacity-50"
                      >
                        {ch}
                      </button>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (typedFix.trim()) handleResolveFix(typedFix);
                    }}
                    className="flex flex-col gap-2 min-[360px]:flex-row"
                  >
                    <input
                      type="text"
                      value={typedFix}
                      disabled={fixResolved !== 'idle'}
                      onChange={(e) => setTypedFix(e.target.value)}
                      placeholder="Hoặc gõ từ sửa đúng..."
                      className="vintage-input flex-1 px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={!typedFix.trim() || fixResolved !== 'idle'}
                      className="vintage-btn-sienna shrink-0 px-4 py-2 text-xs font-bold whitespace-nowrap"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Gỡ bẫy</span>
                    </button>
                  </form>
                </div>
              </div>
            )}

            {successNote && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#4A7554]/70 bg-[#E4EFE6] px-3 py-1.5 text-xs font-semibold text-[#26452E]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{successNote}</span>
              </div>
            )}
          </div>
        </ReviewCardShell>

        {pendingWrongOutcome && (
          <ImmediateExplanationBox
            item={item}
            userState={userState}
            selectedWrongTerm={pendingWrongOutcome.userAnswer || undefined}
            accent={accent}
            showRetryNotice={showRetryNotice}
            onContinue={() => onComplete(pendingWrongOutcome)}
          />
        )}
      </div>
    );
  }

  // ---------------- TIER 1: KEY VERB / PREPOSITION COMPLETION ----------------
  if (tier === 1) {
    const blankedTerm = item.term.replace(
      new RegExp(`\\b${escapeRegExp(challenge.correctWord)}\\b`, 'i'),
      '____',
    );

    const handleTier1Pick = (choice: string) => {
      if (selectedChoice !== null) return;
      setSelectedChoice(choice);
      if (choice.toLowerCase() === challenge.correctWord.toLowerCase()) {
        finishCorrect(choice, 'F2', 'MCQ_BASIC');
      } else {
        triggerWrong(choice, 'F2');
      }
    };

    return (
      <div className="space-y-4">
        <ReviewCardShell
          cefr={item.cefr}
          promptLabel="Hoàn thiện chính xác động từ / giới từ khóa:"
          metaRight="G6 · Bậc 1"
          catSparkle={Boolean(successNote)}
          headline={
            <p className="font-vintage text-[17px] font-bold leading-snug text-[#2D1B0F] sm:text-lg">
              {item.meaning_vi_core}
            </p>
          }
        >
          <div className="space-y-3.5">
            <div className="rounded-xl border border-dashed border-[#C9AD82] bg-[#FFFBF2] px-4 py-3 text-center font-mono text-xl font-extrabold tracking-tight text-[#8E3A1E] sm:text-2xl">
              {blankedTerm === item.term ? `____ (${item.pos})` : blankedTerm}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {challenge.choices.map((ch) => {
                const isPicked = selectedChoice === ch;
                const isCorrect =
                  ch.toLowerCase() === challenge.correctWord.toLowerCase();
                let stateCls = '';
                if (selectedChoice !== null) {
                  if (isCorrect) stateCls = 'vintage-choice-correct';
                  else if (isPicked) stateCls = 'vintage-choice-wrong';
                  else stateCls = 'opacity-55';
                }

                return (
                  <button
                    key={ch}
                    type="button"
                    disabled={selectedChoice !== null}
                    onClick={() => handleTier1Pick(ch)}
                    className={`vintage-choice-card justify-center gap-1.5 px-3 py-3 font-mono text-sm font-bold ${stateCls}`}
                  >
                    <span>{ch}</span>
                    {selectedChoice !== null && isCorrect && (
                      <CheckCircle2 className="h-4 w-4 text-[#2F5C38]" />
                    )}
                    {selectedChoice !== null && isPicked && !isCorrect && (
                      <XCircle className="h-4 w-4 text-[#9E3223]" />
                    )}
                  </button>
                );
              })}
            </div>

            {successNote && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#4A7554]/70 bg-[#E4EFE6] px-3 py-1.5 text-xs font-semibold text-[#26452E]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{successNote}</span>
              </div>
            )}
          </div>
        </ReviewCardShell>

        {pendingWrongOutcome && (
          <ImmediateExplanationBox
            item={item}
            userState={userState}
            selectedWrongTerm={
              selectedChoice
                ? blankedTerm !== item.term
                  ? blankedTerm.replace('____', selectedChoice)
                  : selectedChoice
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

  // ---------------- TIER 3: NUANCE SELECTION IN SHORT PARAGRAPH ----------------
  const handleTier3Pick = (chosen: LexicalItem) => {
    if (selectedChoice !== null) return;
    setSelectedChoice(chosen.item_id);
    if (chosen.item_id === item.item_id) {
      finishCorrect(chosen.term, 'F4', 'TRAP_DUEL');
    } else {
      triggerWrong(chosen.term, 'F4');
    }
  };

  return (
    <div className="space-y-4">
      <ReviewCardShell
        cefr={item.cefr}
        promptLabel="Chọn từ chuẩn sắc thái trong đoạn trích:"
        metaRight="G6 · Bậc 3"
        catSparkle={Boolean(successNote)}
        headline={
          <p className="text-xs font-semibold text-[#8E4822]">
            {item.trap_type || 'Sắc thái học thuật'} · Cổng F4
          </p>
        }
      >
        <div className="space-y-3.5">
          <div className="rounded-xl border border-dashed border-[#C9AD82] bg-[#FFFBF2] px-4 py-3.5">
            <p className="text-[15px] leading-relaxed font-medium text-[#2D1B0F]">
              {tier3BlankedParagraph.firstSentence}
            </p>
            <p className="mt-2 text-xs font-semibold text-[#8E4822]">
              Yêu cầu sắc thái: {tier3BlankedParagraph.nuanceCue}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {tier3Options.map((opt, idx) => {
              const isPicked = selectedChoice === opt.item_id;
              const isCorrect = opt.item_id === item.item_id;
              let stateCls = '';
              if (selectedChoice !== null) {
                if (isCorrect) stateCls = 'vintage-choice-correct';
                else if (isPicked) stateCls = 'vintage-choice-wrong';
                else stateCls = 'opacity-55';
              }

              return (
                <button
                  key={opt.item_id}
                  type="button"
                  disabled={selectedChoice !== null}
                  onClick={() => handleTier3Pick(opt)}
                  className={`vintage-choice-card gap-2.5 px-3.5 py-3 text-left ${stateCls}`}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#C9AD82] bg-[#F5E9D3] font-mono text-[11px] font-bold text-[#6E4521]">
                    {idx + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-mono text-[13.5px] font-bold">
                    {opt.term}
                  </span>
                  <span className="font-mono text-[10.5px] text-[#7D5632]">
                    {opt.cefr}
                  </span>
                </button>
              );
            })}
          </div>

          {successNote && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#4A7554]/70 bg-[#E4EFE6] px-3 py-1.5 text-xs font-semibold text-[#26452E]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{successNote}</span>
            </div>
          )}
        </div>
      </ReviewCardShell>

      {pendingWrongOutcome && (
        <ImmediateExplanationBox
          item={item}
          userState={userState}
          selectedWrongTerm={
            selectedChoice
              ? tier3Options.find((opt) => opt.item_id === selectedChoice)?.term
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
