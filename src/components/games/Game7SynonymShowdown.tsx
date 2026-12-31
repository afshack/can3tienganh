import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Scale,
  Sparkles,
} from 'lucide-react';
import { dispatchAiLookup } from '../../engine/aiTutor';
import { GRADE_LABELS, gradeAnswer } from '../../engine/grader';
import type { LexicalItem, UserItemState, VoiceAccent } from '../../types';
import { playCorrectChime, playWrongSoft } from '../../utils/sound';
import { AiCompareBox } from '../AiCompareBox';
import { AiMnemonicWidget } from '../AiMnemonicWidget';
import type { GameOutcome } from './ImmediateExplanationBox';
import { ReviewCardShell } from './ReviewCardShell';
import { TermHighlight } from './TermHighlight';

interface Game7SynonymShowdownProps {
  item: LexicalItem;
  userState: UserItemState;
  lexicon: readonly LexicalItem[];
  accent: VoiceAccent;
  combo: number;
  onComplete: (outcome: GameOutcome) => void;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function maskInSentence(sentence: string, target: LexicalItem): string {
  const clean = sentence.trim();
  const forms = [target.term, ...(target.accepted_forms ?? [])]
    .map((f) => f.trim())
    .filter((f) => f.length >= 2)
    .sort((a, b) => b.length - a.length);

  for (const f of forms) {
    const rx = new RegExp(`\\b${escapeRegExp(f)}\\b`, 'i');
    if (rx.test(clean)) return clean.replace(rx, '________');
  }
  const head = target.term.trim().split(/\s+/)[0] ?? '';
  if (head.length >= 4) {
    const stem = head.endsWith('e') ? head.slice(0, -1) : head;
    const rx = new RegExp(`\\b${escapeRegExp(stem)}[a-z]{0,4}\\b`, 'i');
    if (rx.test(clean)) return clean.replace(rx, '________');
  }
  return `${clean} [________]`;
}

/**
 * G7 — Đối Chiếu Cận Đồng Nghĩa (VS Showdown)
 * Styled in 100% Vintage Analog Lo-fi Study parchment card shell.
 */
export function Game7SynonymShowdown({
  item,
  userState,
  lexicon,
  combo,
  onComplete,
}: Game7SynonymShowdownProps) {
  const startTimeRef = useRef<number>(Date.now());
  const autoAdvanceRef = useRef<number | null>(null);

  const rival: LexicalItem | null = useMemo(() => {
    const peers = lexicon.filter(
      (x) =>
        x.item_id !== item.item_id &&
        item.confusion_set_ids.includes(x.item_id),
    );
    if (peers.length > 0) {
      return peers[userState.reps % peers.length];
    }
    const fallback = lexicon.filter(
      (x) =>
        x.item_id !== item.item_id &&
        (x.pos === item.pos || x.topic === item.topic || x.cd === item.cd),
    );
    if (fallback.length > 0) {
      return fallback[(item.stt + userState.reps) % fallback.length];
    }
    return lexicon.find((x) => x.item_id !== item.item_id) ?? null;
  }, [item, lexicon, userState.reps]);

  const [swappedOrder, setSwappedOrder] = useState(false);
  const [slot1Pick, setSlot1Pick] = useState<string | null>(null);
  const [slot2Pick, setSlot2Pick] = useState<string | null>(null);
  const [resolved, setResolved] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const [pendingWrongOutcome, setPendingWrongOutcome] =
    useState<GameOutcome | null>(null);

  useEffect(() => {
    startTimeRef.current = Date.now();
    setSwappedOrder(Math.random() < 0.5);
    setSlot1Pick(null);
    setSlot2Pick(null);
    setResolved('idle');
    setStatusLabel(null);
    setPendingWrongOutcome(null);

    return () => {
      if (autoAdvanceRef.current !== null) {
        window.clearTimeout(autoAdvanceRef.current);
        autoAdvanceRef.current = null;
      }
    };
  }, [item.item_id, rival?.item_id]);

  if (!rival) {
    return (
      <ReviewCardShell cefr={item.cefr} promptLabel="Đối chiếu cận đồng nghĩa" metaRight="G7">
        <p className="text-sm text-[#5E3F24]">
          Cần tối thiểu 2 từ trong kho để mở bài Đối chiếu cận đồng nghĩa (G7).
        </p>
      </ReviewCardShell>
    );
  }

  const card1Target = swappedOrder ? rival : item;
  const card2Target = swappedOrder ? item : rival;

  const sentence1 = maskInSentence(
    card1Target.ex1 || card1Target.ex2,
    card1Target,
  );
  const sentence2 = maskInSentence(
    card2Target.ex1 || card2Target.ex2,
    card2Target,
  );

  const handleAssignSlot1 = (chosenId: string) => {
    if (resolved !== 'idle') return;
    const otherId = chosenId === item.item_id ? rival.item_id : item.item_id;
    setSlot1Pick(chosenId);
    setSlot2Pick(otherId);

    const isExact =
      chosenId === card1Target.item_id && otherId === card2Target.item_id;
    const latencyMs = Math.max(200, Date.now() - startTimeRef.current);

    if (isExact) {
      const graded = gradeAnswer({
        userAnswer: item.term,
        item,
        mode: 'TRAP_DUEL',
        hint_level: 0,
        latency_ms: latencyMs,
        rt_base_ms: userState.rt_base_ms,
        used_slow_audio: false,
      });
      playCorrectChime(combo + 1);
      setResolved('correct');
      setStatusLabel(`Phân biệt sắc thái chuẩn xác! ${GRADE_LABELS[graded.grade]}`);

      const outcome: GameOutcome = {
        grade: graded.grade,
        isCorrect: true,
        mode: 'TRAP_DUEL',
        gate: 'F4',
        userAnswer: item.term,
        matchType: 'EXACT',
        hintLevel: 0,
        latencyMs,
        usedSlowAudio: false,
      };

      autoAdvanceRef.current = window.setTimeout(() => {
        onComplete(outcome);
      }, 750);
    } else {
      playWrongSoft();
      setResolved('wrong');
      setPendingWrongOutcome({
        grade: 1,
        isCorrect: false,
        mode: 'TRAP_DUEL',
        gate: 'F4',
        userAnswer: rival.term,
        matchType: 'WRONG',
        hintLevel: 0,
        latencyMs,
        usedSlowAudio: false,
        errorTag: 'SEMANTIC_CONFUSION',
        confusedWithId: rival.item_id,
      });
    }
  };

  return (
    <div className="space-y-4">
      <ReviewCardShell
        cefr={item.cefr}
        promptLabel="Phân biệt cặp từ dễ nhầm theo ngữ cảnh:"
        metaRight="G7 · Cổng F4"
        catSparkle={resolved === 'correct'}
      >
        <div className="space-y-3.5">
          {/* Compact A vs B Ledger Strip */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#C9AD82] bg-[#F5E9D3]/80 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10px] font-bold uppercase text-[#8E4822]">
                A · {item.pos}
              </p>
              <p className="truncate font-vintage text-[15px] font-extrabold text-[#2D1B0F] sm:text-base">
                <TermHighlight term={item.term} group={item.group} />
              </p>
            </div>

            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#B8986A] bg-[#FFFBF2] text-[#7D4B23]">
              <Scale className="h-4 w-4" />
            </div>

            <div className="min-w-0 flex-1 text-right">
              <p className="font-mono text-[10px] font-bold uppercase text-[#6E4D2E]">
                B · {rival.pos}
              </p>
              <p className="truncate font-vintage text-[15px] font-extrabold text-[#2D1B0F] sm:text-base">
                <TermHighlight term={rival.term} group={rival.group} />
              </p>
            </div>
          </div>

          {/* 2 Parallel Contrasting Sentence Slips */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div
              className={`rounded-xl border border-dashed bg-[#FFFBF2] p-3.5 transition-colors ${
                resolved === 'correct'
                  ? 'border-[#4A7554] bg-[#EFF6F0]'
                  : resolved === 'wrong'
                    ? 'animate-gentle-shake border-[#B24C2B] bg-[#FBEFED]'
                    : 'border-[#C9AD82]'
              }`}
            >
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#735030]">
                Câu 1 — Chọn từ khớp:
              </p>
              <p className="mt-1.5 text-[14px] leading-relaxed font-medium text-[#2D1B0F]">
                {sentence1}
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2">
                {[item, rival].map((cand) => {
                  const picked = slot1Pick === cand.item_id;
                  const isTrue = cand.item_id === card1Target.item_id;
                  let stateCls = '';
                  if (resolved !== 'idle' && isTrue) {
                    stateCls = 'vintage-choice-correct';
                  } else if (resolved === 'wrong' && picked) {
                    stateCls = 'vintage-choice-wrong';
                  } else if (resolved !== 'idle') {
                    stateCls = 'opacity-55';
                  }

                  return (
                    <button
                      key={cand.item_id}
                      type="button"
                      disabled={resolved !== 'idle'}
                      onClick={() => handleAssignSlot1(cand.item_id)}
                      className={`vintage-choice-card justify-center px-2.5 py-2 font-mono text-xs font-bold ${stateCls}`}
                    >
                      <span className="truncate">{cand.term}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              className={`rounded-xl border border-dashed bg-[#FFFBF2] p-3.5 transition-colors ${
                resolved === 'correct'
                  ? 'border-[#4A7554] bg-[#EFF6F0]'
                  : resolved === 'wrong'
                    ? 'border-[#B24C2B]/80'
                    : 'border-[#C9AD82]'
              }`}
            >
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#735030]">
                Câu 2 — Tự ghép từ còn lại:
              </p>
              <p className="mt-1.5 text-[14px] leading-relaxed font-medium text-[#2D1B0F]">
                {sentence2}
              </p>

              <div className="mt-3 rounded-lg border border-dashed border-[#C9AD82] bg-[#F5E9D3]/60 px-3 py-2 text-xs font-medium text-[#5E3F24]">
                {slot2Pick ? (
                  <span>
                    Đáp án câu 2:{' '}
                    <strong className="font-mono text-[#8E3A1E]">
                      {card2Target.term}
                    </strong>
                  </span>
                ) : (
                  <span>Chọn từ cho Câu 1 để khóa cặp cho Câu 2.</span>
                )}
              </div>
            </div>
          </div>

          {statusLabel && resolved === 'correct' && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#4A7554]/70 bg-[#E4EFE6] px-3 py-1.5 text-xs font-semibold text-[#26452E]">
              <CheckCircle2 className="h-4 w-4" />
              <span>{statusLabel}</span>
            </div>
          )}
        </div>
      </ReviewCardShell>

      {/* Vintage 2-Row Comparison Archival Slip on Mismatch */}
      {resolved === 'wrong' && pendingWrongOutcome && (
        <div
          role="region"
          aria-label="Bảng So Sánh 2 Dòng"
          className="vintage-parchment-card rounded-2xl border border-[#B24C2B]/70 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#8E321E]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>So sánh 2 từ dễ nhầm · Đã lưu cặp lỗi</span>
            </p>
            <Scale className="h-4 w-4 text-[#B24C2B]" />
          </div>

          <div className="mt-3 space-y-2">
            {[item, rival].map((entry, idx) => (
              <div
                key={entry.item_id}
                className="rounded-xl border border-[#C9AD82] bg-[#FFFBF2] p-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-mono text-sm font-extrabold text-[#8E3A1E]">
                    {idx === 0 ? 'A.' : 'B.'} {entry.term}
                  </p>
                  <span className="text-xs font-semibold text-[#2D1B0F]">
                    {entry.meaning_vi_core}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#5E3F24]">
                  <strong className="text-[#8E4822]">Sắc thái / Bẫy:</strong>{' '}
                  {entry.trap || entry.meaning_vi_nuance || entry.ex1}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-3 space-y-2">
            <AiCompareBox
              wrongTerm={rival.term}
              correctTerm={item.term}
              contextSentence={sentence1}
            />
            <AiMnemonicWidget
              item={item}
              userState={userState}
              compact
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                dispatchAiLookup({
                  text: `${item.term} vs ${rival.term}`,
                  contextSentence: sentence1,
                  mode: 'exam',
                })
              }
              className="cozy-ai-pill px-3 py-1.5 text-xs font-bold whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Hỏi AI phân biệt cặp này</span>
            </button>

            <button
              type="button"
              onClick={() => onComplete(pendingWrongOutcome)}
              className="vintage-btn-sienna px-4 py-2 text-[13px] font-bold whitespace-nowrap"
            >
              <span>Đã hiểu rõ — Tiếp tục</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
