import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { GRADE_LABELS, KEY_PREPOSITIONS, gradeAnswer } from '../../engine/grader';
import type { LexicalItem, UserItemState, VoiceAccent } from '../../types';
import { playCorrectChime, playMatchPop, playWrongSoft } from '../../utils/sound';
import {
  ImmediateExplanationBox,
  type GameOutcome,
} from './ImmediateExplanationBox';
import { ReviewCardShell } from './ReviewCardShell';

interface Game8SentenceArchitectProps {
  item: LexicalItem;
  userState: UserItemState;
  lexicon: readonly LexicalItem[];
  tier: 1 | 2 | 3;
  accent: VoiceAccent;
  combo: number;
  showRetryNotice?: boolean;
  onComplete: (outcome: GameOutcome) => void;
}

interface BrickTile {
  id: string;
  text: string;
  isDecoy: boolean;
}

const DECOY_PREPOSITIONS = ['on', 'in', 'to', 'for', 'of', 'at', 'out', 'off'];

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

function buildSentenceBricks(
  item: LexicalItem,
  lexicon: readonly LexicalItem[],
  tier: 1 | 2 | 3,
): {
  correctChunks: string[];
  bankTiles: BrickTile[];
  decoyCount: number;
} {
  const base = (
    item.ex1.trim() ||
    item.ex2.trim() ||
    `Teams must ${item.term} to achieve lasting results.`
  ).replace(/\s+/g, ' ');

  const termRx = new RegExp(`(${escapeRegExp(item.term)})`, 'i');
  const rawChunks: string[] = [];

  if (termRx.test(base)) {
    const parts = base.split(termRx);
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      if (trimmed.toLowerCase() === item.term.toLowerCase()) {
        const words = trimmed.split(/\s+/);
        const hasPrep =
          tier >= 2 &&
          words.length === 2 &&
          KEY_PREPOSITIONS.has(words[1].toLowerCase());
        if (hasPrep) {
          rawChunks.push(words[0], words[1]);
        } else {
          rawChunks.push(trimmed);
        }
      } else {
        const words = trimmed.split(/\s+/);
        for (let i = 0; i < words.length; i += 2) {
          rawChunks.push(words.slice(i, i + 2).join(' '));
        }
      }
    }
  } else {
    const words = base.split(/\s+/);
    for (let i = 0; i < words.length; i += 2) {
      rawChunks.push(words.slice(i, i + 2).join(' '));
    }
  }

  const correctChunks: string[] = [];
  for (const ch of rawChunks) {
    if (correctChunks.length >= 7 && correctChunks.length > 0) {
      correctChunks[correctChunks.length - 1] =
        `${correctChunks[correctChunks.length - 1]} ${ch}`;
    } else {
      correctChunks.push(ch);
    }
  }

  const decoys: string[] = [];
  if (tier >= 2) {
    const usedLower = new Set(correctChunks.map((c) => c.toLowerCase()));
    const termWords = item.term.toLowerCase().split(/\s+/);
    const existingPrep = termWords.find((w) => KEY_PREPOSITIONS.has(w));
    if (existingPrep) {
      const decoyPrep = DECOY_PREPOSITIONS.find(
        (p) => p !== existingPrep && !usedLower.has(p),
      );
      if (decoyPrep) decoys.push(decoyPrep);
    }

    const peer = lexicon.find(
      (x) =>
        x.item_id !== item.item_id &&
        (item.confusion_set_ids.includes(x.item_id) || x.pos === item.pos) &&
        !usedLower.has(x.term.toLowerCase()),
    );
    if (peer) decoys.push(peer.term);

    if (decoys.length === 0) {
      decoys.push('against');
    }
    if (tier === 3 && decoys.length < 2) {
      const extraPrep = DECOY_PREPOSITIONS.find(
        (p) => !usedLower.has(p) && !decoys.includes(p),
      );
      if (extraPrep) decoys.push(extraPrep);
    }
  }

  const finalDecoys = tier === 2 ? decoys.slice(0, 1) : decoys.slice(0, 2);

  const tiles: BrickTile[] = [
    ...correctChunks.map((text, idx) => ({
      id: `ok-${idx}`,
      text,
      isDecoy: false,
    })),
    ...finalDecoys.map((text, idx) => ({
      id: `decoy-${idx}`,
      text,
      isDecoy: true,
    })),
  ];

  return {
    correctChunks,
    bankTiles: shuffle(tiles),
    decoyCount: finalDecoys.length,
  };
}

/**
 * G8 — Kiến Trúc Sư Câu (Sentence Architect)
 * Styled in 100% Vintage Analog Lo-fi Study parchment card shell with letterpress phrase bricks.
 */
export function Game8SentenceArchitect({
  item,
  userState,
  lexicon,
  tier,
  accent,
  combo,
  showRetryNotice = true,
  onComplete,
}: Game8SentenceArchitectProps) {
  const startTimeRef = useRef<number>(Date.now());
  const autoAdvanceRef = useRef<number | null>(null);

  const puzzle = useMemo(
    () => buildSentenceBricks(item, lexicon, tier),
    [item, lexicon, tier],
  );

  const [placedIds, setPlacedIds] = useState<string[]>([]);
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [shatterDecoys, setShatterDecoys] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [pendingWrongOutcome, setPendingWrongOutcome] =
    useState<GameOutcome | null>(null);

  useEffect(() => {
    startTimeRef.current = Date.now();
    setPlacedIds([]);
    setStatus('idle');
    setShatterDecoys(false);
    setStatusBanner(null);
    setPendingWrongOutcome(null);

    return () => {
      if (autoAdvanceRef.current !== null) {
        window.clearTimeout(autoAdvanceRef.current);
        autoAdvanceRef.current = null;
      }
    };
  }, [item.item_id, tier]);

  const tileById = useMemo(
    () => new Map(puzzle.bankTiles.map((t) => [t.id, t])),
    [puzzle.bankTiles],
  );

  const placedSet = useMemo(() => new Set(placedIds), [placedIds]);
  const placedTiles = placedIds
    .map((id) => tileById.get(id))
    .filter((t): t is BrickTile => Boolean(t));

  const remainingTiles = puzzle.bankTiles.filter((t) => !placedSet.has(t.id));

  const handlePlaceTile = (id: string) => {
    if (status !== 'idle') return;
    playMatchPop();
    setPlacedIds((prev) => [...prev, id]);
  };

  const handleRemoveTile = (id: string) => {
    if (status !== 'idle') return;
    setPlacedIds((prev) => prev.filter((x) => x !== id));
  };

  const handleCheck = () => {
    if (status !== 'idle' || placedTiles.length === 0) return;

    const built = placedTiles.map((t) => t.text).join(' ').replace(/\s+/g, ' ').trim();
    const expected = puzzle.correctChunks.join(' ').replace(/\s+/g, ' ').trim();
    const latencyMs = Math.max(200, Date.now() - startTimeRef.current);

    if (built.toLowerCase() === expected.toLowerCase()) {
      const graded = gradeAnswer({
        userAnswer: item.term,
        item,
        mode: 'CLOZE',
        hint_level: 0,
        latency_ms: latencyMs,
        rt_base_ms: userState.rt_base_ms,
        used_slow_audio: false,
      });

      playCorrectChime(combo + 1);
      setStatus('correct');
      if (puzzle.decoyCount > 0) {
        setShatterDecoys(true);
        setStatusBanner(
          `Đã loại ${puzzle.decoyCount} mảnh nhiễu bẫy! · ${GRADE_LABELS[graded.grade]}`,
        );
      } else {
        setStatusBanner(`Ghép câu chuẩn xác! · ${GRADE_LABELS[graded.grade]}`);
      }

      const outcome: GameOutcome = {
        grade: graded.grade,
        isCorrect: true,
        mode: 'CLOZE',
        gate: 'F4',
        userAnswer: built,
        matchType: 'EXACT',
        hintLevel: 0,
        latencyMs,
        usedSlowAudio: false,
      };

      autoAdvanceRef.current = window.setTimeout(() => {
        onComplete(outcome);
      }, 900);
    } else {
      playWrongSoft();
      setStatus('wrong');
      const usedDecoy = placedTiles.some((t) => t.isDecoy);
      setStatusBanner(
        usedDecoy
          ? 'Bạn đã lắp nhầm mảnh nhiễu bẫy vào câu!'
          : 'Thứ tự cụm từ chưa khớp hoàn toàn với câu chuẩn.',
      );
      setPendingWrongOutcome({
        grade: 1,
        isCorrect: false,
        mode: 'CLOZE',
        gate: 'F4',
        userAnswer: built,
        matchType: 'WRONG',
        hintLevel: 0,
        latencyMs,
        usedSlowAudio: false,
        errorTag: 'PREPOSITION_COLLOCATION',
      });
    }
  };

  return (
    <div className="space-y-4">
      <ReviewCardShell
        cefr={item.cefr}
        promptLabel="Ghép cụm từ thành câu hoàn chỉnh:"
        metaRight={`G8 · Bậc ${tier}`}
        catSparkle={status === 'correct'}
        headline={
          <div className="space-y-0.5">
            <p className="font-vintage text-[16px] font-bold leading-snug text-[#2D1B0F] sm:text-lg">
              {item.meaning_vi_core}{' '}
              <span className="font-mono text-xs font-semibold text-[#8E4822]">
                ({item.pos})
              </span>
            </p>
            {puzzle.decoyCount > 0 && (
              <p className="text-[11px] font-semibold text-[#9E4226]">
                Có {puzzle.decoyCount} mảnh nhiễu bẫy — hãy bỏ lại ngoài câu.
              </p>
            )}
          </div>
        }
      >
        <div className="space-y-3.5">
          {/* Dashed Sentence Slot Rail */}
          <div
            aria-label="Rãnh lắp câu"
            className={`flex min-h-[72px] flex-wrap items-center gap-1.5 rounded-xl border-2 border-dashed p-3 transition-all duration-200 ${
              status === 'correct'
                ? 'border-[#4A7554] bg-[#E4EFE6]'
                : status === 'wrong'
                  ? 'animate-gentle-shake border-[#B24C2B] bg-[#F8E5E2]'
                  : 'border-[#C9AD82] bg-[#FFFBF2]'
            }`}
          >
            {placedTiles.length === 0 ? (
              <span className="text-xs text-[#8E6A47]">
                Chạm lần lượt các mảnh cụm từ bên dưới để xếp vào câu...
              </span>
            ) : (
              placedTiles.map((tile) => (
                <button
                  key={tile.id}
                  type="button"
                  disabled={status !== 'idle'}
                  onClick={() => handleRemoveTile(tile.id)}
                  className={`animate-tile-pop rounded-lg border px-2.5 py-1.5 text-[13.5px] font-semibold transition-all hover:-translate-y-0.5 ${
                    status === 'correct'
                      ? 'border-[#4A7554] bg-[#D7E8D8] text-[#233E2A]'
                      : status === 'wrong' && tile.isDecoy
                        ? 'border-[#B24C2B] bg-[#F3CECA] text-[#6B2318]'
                        : 'border-[#B26A2B] bg-[#F7E8CF] text-[#2D1B0F]'
                  }`}
                >
                  {tile.text}
                </button>
              ))
            )}
          </div>

          {/* Letterpress Brick Bank */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#735030]">
              Kho mảnh từ ({remainingTiles.length} mảnh còn lại):
            </p>
            <div className="flex flex-wrap gap-2">
              {remainingTiles.map((tile) => {
                const isShattering = shatterDecoys && tile.isDecoy;
                return (
                  <button
                    key={tile.id}
                    type="button"
                    disabled={status !== 'idle'}
                    onClick={() => handlePlaceTile(tile.id)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 text-[13.5px] transition-all duration-200 hover:-translate-y-0.5 ${
                      isShattering
                        ? 'animate-decoy-shatter rounded-lg border border-[#B24C2B] bg-[#F8E5E2] font-semibold text-[#7D2E20] line-through'
                        : 'vintage-letter-tile'
                    }`}
                  >
                    {isShattering && (
                      <XCircle className="h-3.5 w-3.5 text-[#9E3223]" />
                    )}
                    <span>{tile.text}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Status & Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#C9AD82] pt-3">
            <button
              type="button"
              disabled={placedIds.length === 0 || status !== 'idle'}
              onClick={() => setPlacedIds([])}
              className="vintage-btn-paper px-3 py-2 text-xs font-bold whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Xếp lại</span>
            </button>

            <button
              type="button"
              disabled={placedTiles.length === 0 || status !== 'idle'}
              onClick={handleCheck}
              className="vintage-btn-sienna px-4 py-2 text-[13px] font-bold whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Kiểm tra câu</span>
            </button>
          </div>

          {statusBanner && (
            <p
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                status === 'correct'
                  ? 'border-[#4A7554]/70 bg-[#E4EFE6] text-[#26452E]'
                  : 'border-[#B24C2B]/70 bg-[#F8E5E2] text-[#7D2E20]'
              }`}
            >
              {status === 'correct' && <CheckCircle2 className="h-3.5 w-3.5" />}
              <span>{statusBanner}</span>
            </p>
          )}
        </div>
      </ReviewCardShell>

      {pendingWrongOutcome && (
        <ImmediateExplanationBox
          item={item}
          userState={userState}
          selectedWrongTerm={placedTiles.find((t) => t.isDecoy)?.text}
          accent={accent}
          showRetryNotice={showRetryNotice}
          onContinue={() => onComplete(pendingWrongOutcome)}
        />
      )}
    </div>
  );
}
