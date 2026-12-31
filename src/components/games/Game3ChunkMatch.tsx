import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Link2,
  Volume2,
} from 'lucide-react';
import type { FsrsGrade, LexicalItem, VoiceAccent } from '../../types';
import { playMatchPop, playWrongSoft, speakEnglish } from '../../utils/sound';
import { AiCompareBox } from '../AiCompareBox';
import { ReviewCardShell } from './ReviewCardShell';
import { TermHighlight } from './TermHighlight';

export interface ChunkMatchItemResult {
  item: LexicalItem;
  mistakes: number;
  grade: FsrsGrade;
  isCorrect: boolean;
}

export interface ConfusedPairRecord {
  termItem: LexicalItem;
  wrongMeaningItem: LexicalItem;
}

interface Game3ChunkMatchProps {
  items: readonly LexicalItem[];
  accent: VoiceAccent;
  onComplete: (
    results: ChunkMatchItemResult[],
    confusedPairs: ConfusedPairRecord[],
  ) => void;
}

function shuffleArray<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * G3 — Ghép Cụm Nguyên Vẹn (Chunk Match):
 * Pairs 4–6 intact expressions with their core Vietnamese meanings.
 * Emerald glow + collapse on match, soft shake + confused-pair logging on mismatch,
 * strictly NO countdown timer.
 */
export function Game3ChunkMatch({
  items,
  accent,
  onComplete,
}: Game3ChunkMatchProps) {
  const activeItems = useMemo(() => items.slice(0, 6), [items]);
  const itemKey = activeItems.map((i) => i.item_id).join(',');

  const [leftOrder, setLeftOrder] = useState<LexicalItem[]>([]);
  const [rightOrder, setRightOrder] = useState<LexicalItem[]>([]);
  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);
  const [selectedRightId, setSelectedRightId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [flashingId, setFlashingId] = useState<string | null>(null);
  const [mismatchPair, setMismatchPair] = useState<{
    leftId: string;
    rightId: string;
  } | null>(null);
  const [mistakesMap, setMistakesMap] = useState<Record<string, number>>({});
  const [confusedPairs, setConfusedPairs] = useState<ConfusedPairRecord[]>([]);

  useEffect(() => {
    setLeftOrder(shuffleArray(activeItems));
    setRightOrder(shuffleArray(activeItems));
    setSelectedLeftId(null);
    setSelectedRightId(null);
    setMatchedIds([]);
    setFlashingId(null);
    setMismatchPair(null);
    setMistakesMap({});
    setConfusedPairs([]);
  }, [itemKey, activeItems]);

  const itemById = useMemo(
    () => new Map(activeItems.map((it) => [it.item_id, it])),
    [activeItems],
  );

  const matchedSet = useMemo(() => new Set(matchedIds), [matchedIds]);
  const allMatched =
    activeItems.length > 0 && matchedIds.length === activeItems.length;

  const evaluatePair = (leftId: string, rightId: string) => {
    if (leftId === rightId) {
      playMatchPop();
      setFlashingId(leftId);
      setSelectedLeftId(null);
      setSelectedRightId(null);
      setMismatchPair(null);

      window.setTimeout(() => {
        setMatchedIds((prev) =>
          prev.includes(leftId) ? prev : [...prev, leftId],
        );
        setFlashingId((prev) => (prev === leftId ? null : prev));
      }, 360);
    } else {
      playWrongSoft();
      setMismatchPair({ leftId, rightId });
      setMistakesMap((prev) => ({
        ...prev,
        [leftId]: (prev[leftId] ?? 0) + 1,
      }));

      const termItem = itemById.get(leftId);
      const wrongMeaningItem = itemById.get(rightId);
      if (termItem && wrongMeaningItem) {
        setConfusedPairs((prev) => {
          const exists = prev.some(
            (p) =>
              p.termItem.item_id === leftId &&
              p.wrongMeaningItem.item_id === rightId,
          );
          return exists ? prev : [...prev, { termItem, wrongMeaningItem }];
        });
      }

      window.setTimeout(() => {
        setMismatchPair(null);
        setSelectedLeftId(null);
        setSelectedRightId(null);
      }, 520);
    }
  };

  const handleClickLeft = (id: string) => {
    if (matchedSet.has(id) || mismatchPair || flashingId) return;
    if (selectedLeftId === id) {
      setSelectedLeftId(null);
      return;
    }
    if (selectedRightId) {
      evaluatePair(id, selectedRightId);
    } else {
      setSelectedLeftId(id);
    }
  };

  const handleClickRight = (id: string) => {
    if (matchedSet.has(id) || mismatchPair || flashingId) return;
    if (selectedRightId === id) {
      setSelectedRightId(null);
      return;
    }
    if (selectedLeftId) {
      evaluatePair(selectedLeftId, id);
    } else {
      setSelectedRightId(id);
    }
  };

  const handleFinish = () => {
    const results: ChunkMatchItemResult[] = activeItems.map((item) => {
      const mistakes = mistakesMap[item.item_id] ?? 0;
      const grade: FsrsGrade = mistakes === 0 ? 3 : mistakes === 1 ? 2 : 1;
      return {
        item,
        mistakes,
        grade,
        isCorrect: mistakes === 0,
      };
    });
    onComplete(results, confusedPairs);
  };

  return (
    <ReviewCardShell
      cefr={activeItems[0]?.cefr ?? 'B2'}
      catSparkle={allMatched}
      metaRight={`G3 · ${matchedIds.length}/${activeItems.length} cặp`}
      promptLabel={
        <span className="inline-flex items-center gap-1.5">
          <Link2 className="h-3.5 w-3.5 shrink-0 text-[#9E4F19]" />
          <span>Ghép cụm từ tiếng Anh nguyên vẹn với nghĩa cốt lõi bên cạnh:</span>
        </span>
      }
      headline={
        confusedPairs.length > 0 ? (
          <span className="font-mono text-[11px] font-bold text-[#A94438]">
            Cặp nhầm đã ghi nhận: {confusedPairs.length}
          </span>
        ) : undefined
      }
    >
      {/* Matching Board (2 columns) */}
      {!allMatched && (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {/* Left Column: Intact Terms */}
          <div className="space-y-2">
            <p className="px-0.5 text-[11px] font-bold uppercase tracking-wide text-[#7A5838]">
              Cụm từ tiếng Anh
            </p>
            {leftOrder.map((item) => {
              const isMatched = matchedSet.has(item.item_id);
              const isFlashing = flashingId === item.item_id;
              const isSelected = selectedLeftId === item.item_id;
              const isMismatch = mismatchPair?.leftId === item.item_id;

              if (isMatched) {
                return (
                  <div
                    key={item.item_id}
                    className="flex items-center justify-between rounded-xl border border-[#4F7756]/45 bg-[#E4EFE6]/80 px-3.5 py-2 text-xs text-[#2B4E32] opacity-70 transition-all"
                  >
                    <span className="font-semibold line-through decoration-[#4F7756]/60">
                      {item.term}
                    </span>
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4F7756]" />
                  </div>
                );
              }

              return (
                <div
                  key={item.item_id}
                  className={`flex items-center gap-1.5 transition-all ${
                    isFlashing
                      ? 'animate-match-flash rounded-[10px] border-[1.5px] border-[#4F7756] bg-[#E4EFE6]'
                      : isMismatch
                        ? 'animate-gentle-shake rounded-[10px] border-[1.5px] border-[#A94438] bg-[#F8E5E2]'
                        : isSelected
                          ? 'rounded-[10px] border-[1.5px] border-[#A84A28] bg-[#F5DFB0] shadow-[0_2px_0_#C28F46]'
                          : 'vintage-letter-tile'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleClickLeft(item.item_id)}
                    className="flex-1 px-3.5 py-2.5 text-left focus-visible:outline-none"
                  >
                    <p className="text-sm font-bold text-[#2B1B12]">
                      <TermHighlight term={item.term} group={item.group} />
                    </p>
                    <p className="mt-0.5 font-mono text-[10.5px] text-[#7A5838]">
                      {item.pos} · {item.cefr}
                    </p>
                  </button>
                  <button
                    type="button"
                    aria-label={`Nghe phát âm ${item.term}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      speakEnglish(item.term, { accent, rate: 1.0 });
                    }}
                    className="mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#7A5B40] transition-colors hover:bg-[#EAD8B8] hover:text-[#9E4F19]"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Right Column: Core Meanings */}
          <div className="space-y-2">
            <p className="px-0.5 text-[11px] font-bold uppercase tracking-wide text-[#7A5838]">
              Nghĩa cốt lõi tiếng Việt
            </p>
            {rightOrder.map((item) => {
              const isMatched = matchedSet.has(item.item_id);
              const isFlashing = flashingId === item.item_id;
              const isSelected = selectedRightId === item.item_id;
              const isMismatch = mismatchPair?.rightId === item.item_id;

              if (isMatched) {
                return (
                  <div
                    key={item.item_id}
                    className="flex items-center justify-between rounded-xl border border-[#4F7756]/45 bg-[#E4EFE6]/80 px-3.5 py-2 text-xs text-[#2B4E32] opacity-70 transition-all"
                  >
                    <span className="truncate line-through decoration-[#4F7756]/60">
                      {item.meaning_vi_core}
                    </span>
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4F7756]" />
                  </div>
                );
              }

              return (
                <button
                  key={item.item_id}
                  type="button"
                  onClick={() => handleClickRight(item.item_id)}
                  className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left transition-all ${
                    isFlashing
                      ? 'animate-match-flash rounded-[10px] border-[1.5px] border-[#4F7756] bg-[#E4EFE6] text-[#233E28]'
                      : isMismatch
                        ? 'animate-gentle-shake rounded-[10px] border-[1.5px] border-[#A94438] bg-[#F8E5E2] text-[#6B2118]'
                        : isSelected
                          ? 'rounded-[10px] border-[1.5px] border-[#A84A28] bg-[#F5DFB0] text-[#3D1F0B] shadow-[0_2px_0_#C28F46]'
                          : 'vintage-letter-tile'
                  }`}
                >
                  <span className="text-sm font-medium leading-snug">
                    {item.meaning_vi_core}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Completion Panel + Confused Pairs Breakdown */}
      {allMatched && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#4F7756]/55 bg-[#E4EFE6] p-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-6 w-6 shrink-0 text-[#3E6A46]" />
              <div>
                <h3 className="font-vintage text-base font-bold text-[#233E28]">
                  Hoàn tất ghép {activeItems.length} cụm từ nguyên vẹn!
                </h3>
                <p className="text-xs text-[#3C5C41]">
                  {confusedPairs.length === 0
                    ? 'Chuẩn 100% không nhầm cặp nào.'
                    : `Có ${confusedPairs.length} lần nhầm cặp — xem nhanh ghi chú bẫy bên dưới trước khi đi tiếp.`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleFinish}
              className="vintage-btn-sienna inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold whitespace-nowrap"
            >
              <span>Tiếp tục</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {confusedPairs.length > 0 && (
            <div className="space-y-2.5 border-t border-dashed border-[#C9B18C] pt-3.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#8A4A14]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Cặp dễ nhầm vừa ghi nhận (sẽ ưu tiên ôn lại):</span>
              </p>
              {confusedPairs.map((pair, idx) => (
                <div
                  key={`${pair.termItem.item_id}-${pair.wrongMeaningItem.item_id}-${idx}`}
                  className="rounded-xl border border-[#C99654]/65 bg-[#F6E8CC] p-3 text-xs"
                >
                  <p className="font-semibold text-[#2B1B12]">
                    <span className="font-mono text-[#9E4F19]">
                      {pair.termItem.term}
                    </span>{' '}
                    = {pair.termItem.meaning_vi_core}
                    <span className="mx-1.5 text-[#8A694A]">≠</span>
                    <span className="text-[#A94438]">
                      {pair.wrongMeaningItem.term} ({pair.wrongMeaningItem.meaning_vi_core})
                    </span>
                  </p>
                  {pair.termItem.trap && (
                    <p className="mt-1 text-[#593E29]">
                      Bẫy: {pair.termItem.trap}
                    </p>
                  )}
                  <div className="mt-2">
                    <AiCompareBox
                      wrongTerm={pair.wrongMeaningItem.term}
                      correctTerm={pair.termItem.term}
                      contextSentence={pair.termItem.ex1 || pair.termItem.ex2 || ''}
                      compact
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </ReviewCardShell>
  );
}
