import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  Volume2,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  AiTutorError,
  generateMicroReadingPassage,
  loadMicroReadingHistory,
  saveMicroReadingHistory,
  upsertMicroReadingHistory,
  type MicroReadingPassage,
  type MicroReadingTopic,
  type MicroReadingWrongWordsTarget,
} from '../engine/aiTutor';
import { getLevelModeMeta } from '../engine/queue';
import type {
  AppSettings,
  LexicalItem,
  ReviewLog,
  UserItemState,
} from '../types';
import { playSessionFanfare, speakEnglish } from '../utils/sound';

interface MicroReadingLabProps {
  lexicon: readonly LexicalItem[];
  allLexicon?: readonly LexicalItem[];
  statesMap: Readonly<Record<string, UserItemState>>;
  reviewLogs: readonly ReviewLog[];
  studyDay: string;
  settings: AppSettings;
  initialTarget?: MicroReadingWrongWordsTarget | null;
  onConsumeInitialTarget?: () => void;
  onAwardXp: (xpDelta: number) => void;
}

type WordSourceKind = 'wrong' | 'today' | 'weak' | 'random';

const TOPICS: readonly MicroReadingTopic[] = [
  'Đời sống',
  'Công nghệ',
  'Khoa học – Vật lý',
  'Chuẩn đề đọc THPT',
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function countPassageWords(text: string): number {
  return text
    .replace(/\*\*/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function formatHistoryTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

function renderHighlightedPassage(passage: string) {
  const parts = passage.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((segment, index) => {
    if (segment.startsWith('**') && segment.endsWith('**') && segment.length > 4) {
      const inner = segment.slice(2, -2);
      return (
        <mark
          key={index}
          className="rounded-md border-b border-[#B86B2B]/50 bg-[#D99652]/28 px-1 py-0.5 font-bold text-[#7A350E]"
        >
          {inner}
        </mark>
      );
    }
    return <span key={index}>{segment}</span>;
  });
}

export function MicroReadingLab({
  lexicon,
  allLexicon,
  statesMap,
  reviewLogs,
  studyDay,
  settings,
  initialTarget,
  onConsumeInitialTarget,
  onAwardXp,
}: MicroReadingLabProps) {
  const levelMeta = getLevelModeMeta(settings.studyLevelMode);

  const [source, setSource] = useState<WordSourceKind>('today');
  const [wrongItemIds, setWrongItemIds] = useState<string[]>([]);
  const [topic, setTopic] = useState<MicroReadingTopic>('Chuẩn đề đọc THPT');
  const [randomSeed, setRandomSeed] = useState<number>(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [history, setHistory] = useState<MicroReadingPassage[]>(() =>
    loadMicroReadingHistory(),
  );
  const [activePassage, setActivePassage] = useState<MicroReadingPassage | null>(
    null,
  );
  const [showTranslation, setShowTranslation] = useState<boolean>(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [xpEarnedBanner, setXpEarnedBanner] = useState<number | null>(null);

  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const lookupPool = useMemo(
    () => (allLexicon && allLexicon.length > 0 ? allLexicon : lexicon),
    [allLexicon, lexicon],
  );

  const activePool = useMemo(
    () => lexicon.filter((it) => !statesMap[it.item_id]?.suspended),
    [lexicon, statesMap],
  );

  const todaySourceMeta = useMemo(() => {
    const startOfTodayMs = Date.now() - 24 * 60 * 60 * 1000;
    const recentLogItemIds = new Set<string>();
    for (let i = reviewLogs.length - 1; i >= 0; i--) {
      const log = reviewLogs[i];
      if (!log.voided && log.timestamp >= startOfTodayMs) {
        recentLogItemIds.add(log.item_id);
      }
    }

    const todayItems = activePool.filter((it) => {
      const st = statesMap[it.item_id];
      return (
        st?.introduced_study_day === studyDay ||
        st?.graduatedTodayDay === studyDay ||
        recentLogItemIds.has(it.item_id)
      );
    });

    todayItems.sort(
      (a, b) =>
        (statesMap[b.item_id]?.updated_at ?? 0) -
        (statesMap[a.item_id]?.updated_at ?? 0),
    );

    if (todayItems.length >= 5) {
      return {
        items: todayItems.slice(0, 12),
        note: `Đã tìm thấy ${todayItems.length} từ vừa học/ôn hôm nay.`,
      };
    }

    const seenIds = new Set(todayItems.map((it) => it.item_id));
    const recentlyStudied = activePool
      .filter((it) => {
        if (seenIds.has(it.item_id)) return false;
        const st = statesMap[it.item_id];
        return st && (st.state !== 'NEW' || st.reps > 0);
      })
      .sort(
        (a, b) =>
          (statesMap[b.item_id]?.updated_at ?? 0) -
          (statesMap[a.item_id]?.updated_at ?? 0),
      );

    const combined = [...todayItems, ...recentlyStudied];
    if (combined.length < 7) {
      const combinedIds = new Set(combined.map((it) => it.item_id));
      for (const it of activePool) {
        if (!combinedIds.has(it.item_id)) {
          combined.push(it);
          combinedIds.add(it.item_id);
        }
        if (combined.length >= 12) break;
      }
    }

    return {
      items: combined.slice(0, 12),
      note:
        todayItems.length > 0
          ? `Hôm nay có ${todayItems.length} từ, đã bổ sung thêm từ học gần đây để đủ 5–7 từ.`
          : 'Hôm nay bạn chưa học từ mới nào — đã tự gợi ý các từ gần đây trong kho.',
    };
  }, [activePool, statesMap, reviewLogs, studyDay]);

  const weakSourceMeta = useMemo(() => {
    const weakItems = activePool
      .filter((it) => {
        const st = statesMap[it.item_id];
        return (
          st &&
          (st.is_leech ||
            st.boss_active ||
            st.lapses >= 1 ||
            st.state === 'RELEARNING' ||
            (st.reps > 0 && st.difficulty >= 6))
        );
      })
      .sort((a, b) => {
        const sa = statesMap[a.item_id];
        const sb = statesMap[b.item_id];
        const scoreA =
          (sa?.boss_active ? 100 : 0) +
          (sa?.is_leech ? 50 : 0) +
          (sa?.lapses ?? 0) * 10 +
          (sa?.difficulty ?? 0);
        const scoreB =
          (sb?.boss_active ? 100 : 0) +
          (sb?.is_leech ? 50 : 0) +
          (sb?.lapses ?? 0) * 10 +
          (sb?.difficulty ?? 0);
        return scoreB - scoreA;
      });

    if (weakItems.length >= 5) {
      return {
        items: weakItems.slice(0, 12),
        note: `Ưu tiên ${weakItems.length} từ từng quên, Leech hoặc có độ khó FSRS cao.`,
      };
    }

    const seen = new Set(weakItems.map((it) => it.item_id));
    const fallback = activePool
      .filter((it) => !seen.has(it.item_id))
      .sort(
        (a, b) =>
          (statesMap[b.item_id]?.difficulty ?? 0) -
          (statesMap[a.item_id]?.difficulty ?? 0),
      );
    return {
      items: [...weakItems, ...fallback].slice(0, 12),
      note:
        weakItems.length > 0
          ? `Có ${weakItems.length} từ hay sai, đã bổ sung thêm từ có độ khó cao.`
          : 'Chưa có từ nào ghi nhận sai/Leech — đã chọn các từ trọng tâm theo độ khó.',
    };
  }, [activePool, statesMap]);

  const randomSourceMeta = useMemo(() => {
    const copy = [...activePool];
    // Deterministic lightweight shuffle driven by randomSeed
    let s = randomSeed * 2654435761 + copy.length;
    const nextRand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(nextRand() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return {
      items: copy.slice(0, 12),
      note: `Bốc ngẫu nhiên theo cấp độ ${levelMeta.displayName} (${activePool.length.toLocaleString('vi-VN')} từ khả dụng).`,
    };
  }, [activePool, levelMeta.displayName, randomSeed]);

  const wrongItemIdSet = useMemo(() => new Set(wrongItemIds), [wrongItemIds]);

  const wrongSourceMeta = useMemo(() => {
    const byId = new Map<string, LexicalItem>();
    for (const it of lookupPool) {
      byId.set(it.item_id, it);
    }
    const missed: LexicalItem[] = [];
    for (const id of wrongItemIds) {
      const found = byId.get(id);
      if (found) missed.push(found);
    }

    if (missed.length === 0) {
      return {
        items: weakSourceMeta.items,
        defaultSelectedIds: weakSourceMeta.items.slice(0, 6).map((it) => it.item_id),
        note: 'Chưa có danh sách từ vừa sai — đã chuyển sang gợi ý từ yếu.',
      };
    }

    const seen = new Set(missed.map((it) => it.item_id));
    const extras: LexicalItem[] = [];
    for (const it of [...weakSourceMeta.items, ...todaySourceMeta.items]) {
      if (!seen.has(it.item_id)) {
        extras.push(it);
        seen.add(it.item_id);
      }
      if (missed.length + extras.length >= 12) break;
    }

    const combined = [...missed, ...extras].slice(0, 12);
    const targetCount =
      missed.length >= 3
        ? Math.min(7, missed.length)
        : Math.min(5, combined.length);
    const defaultSelectedIds = combined
      .slice(0, targetCount)
      .map((it) => it.item_id);

    const note =
      missed.length >= 3
        ? `Đã nạp sẵn ${missed.length} từ bạn vừa làm sai trong phiên Ôn tập để lồng vào bài đọc.`
        : `Đã nạp sẵn ${missed.length} từ vừa sai và bổ sung thêm ${Math.max(0, targetCount - missed.length)} từ yếu để đủ ngữ cảnh bài đọc.`;

    return {
      items: combined,
      defaultSelectedIds,
      note,
    };
  }, [lookupPool, wrongItemIds, weakSourceMeta.items, todaySourceMeta.items]);

  const candidateMeta =
    source === 'wrong'
      ? wrongSourceMeta
      : source === 'today'
        ? todaySourceMeta
        : source === 'weak'
          ? weakSourceMeta
          : randomSourceMeta;

  // Auto-select suggested words whenever candidate source changes
  useEffect(() => {
    if (source === 'wrong') {
      setSelectedIds(wrongSourceMeta.defaultSelectedIds);
      return;
    }
    const defaultCount = Math.min(6, candidateMeta.items.length);
    setSelectedIds(candidateMeta.items.slice(0, defaultCount).map((it) => it.item_id));
  }, [source, randomSeed, candidateMeta.items, wrongSourceMeta.defaultSelectedIds]);

  const selectedItems = useMemo(() => {
    const idSet = new Set(selectedIds);
    return candidateMeta.items.filter((it) => idSet.has(it.item_id));
  }, [candidateMeta.items, selectedIds]);

  const minRequiredWords =
    source === 'wrong'
      ? Math.min(3, Math.max(1, candidateMeta.items.length))
      : activePool.length < 5
        ? Math.min(3, activePool.length)
        : 5;
  const canGenerate =
    selectedItems.length >= minRequiredWords && selectedItems.length <= 7 && !loading;

  const toggleCandidate = (itemId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(itemId)) {
        return prev.filter((id) => id !== itemId);
      }
      if (prev.length >= 7) {
        return prev;
      }
      return [...prev, itemId];
    });
  };

  const runGenerateReading = async (
    itemsToUse: readonly LexicalItem[],
    topicToUse: MicroReadingTopic = topic,
  ) => {
    if (itemsToUse.length < 3) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setErrorMsg(null);
    setXpEarnedBanner(null);

    try {
      const levelBand =
        settings.studyLevelMode === 'GOAT'
          ? 'C1–C2 (Hacker)'
          : settings.studyLevelMode === 'UNIVERSITY'
            ? 'B2–C1 (Pro THPT)'
            : 'B1–B2 (Noob nền tảng)';

      const created = await generateMicroReadingPassage({
        words: itemsToUse.slice(0, 7).map((it) => ({
          term: it.term,
          meaning: it.meaning_vi_core,
          pos: it.pos,
        })),
        topic: topicToUse,
        levelLabel: levelBand,
        signal: controller.signal,
      });

      const nextHistory = upsertMicroReadingHistory(created);
      setHistory(nextHistory);
      setActivePassage(created);
      setShowTranslation(false);
      setAnswers({});
      setSubmitted(false);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMsg(
        err instanceof AiTutorError
          ? err.message
          : 'Không thể tạo bài đọc hiểu AI lúc này. Vui lòng thử lại.',
      );
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  };

  const handleGenerateReading = async () => {
    if (!canGenerate) return;
    await runGenerateReading(selectedItems, topic);
  };

  // Hydrate initialTarget when launched from Tab 3 ("Tạo bài Đọc Hiểu AI từ X từ vừa sai")
  useEffect(() => {
    if (!initialTarget || initialTarget.itemIds.length === 0) return;

    const byId = new Map<string, LexicalItem>();
    for (const it of lookupPool) {
      byId.set(it.item_id, it);
    }
    const missed: LexicalItem[] = [];
    for (const id of initialTarget.itemIds) {
      const found = byId.get(id);
      if (found) missed.push(found);
    }
    if (missed.length === 0) {
      onConsumeInitialTarget?.();
      return;
    }

    const seen = new Set(missed.map((it) => it.item_id));
    const extras: LexicalItem[] = [];
    for (const it of [...weakSourceMeta.items, ...todaySourceMeta.items]) {
      if (!seen.has(it.item_id)) {
        extras.push(it);
        seen.add(it.item_id);
      }
      if (missed.length + extras.length >= 7) break;
    }
    const combined = [...missed, ...extras];
    const targetCount =
      missed.length >= 3
        ? Math.min(7, missed.length)
        : Math.min(5, combined.length);
    const chosenItems = combined.slice(0, targetCount);

    setWrongItemIds(missed.map((it) => it.item_id));
    setSource('wrong');
    setSelectedIds(chosenItems.map((it) => it.item_id));
    onConsumeInitialTarget?.();

    if (initialTarget.autoGenerate !== false && chosenItems.length >= 3) {
      void runGenerateReading(chosenItems, topic);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTarget, lookupPool]);

  const handleOpenHistoryPassage = (entry: MicroReadingPassage) => {
    setActivePassage(entry);
    setShowTranslation(false);
    setErrorMsg(null);
    setXpEarnedBanner(null);

    const restoredAnswers: Record<number, number> = {};
    if (Array.isArray(entry.userAnswers)) {
      entry.userAnswers.forEach((val, idx) => {
        if (typeof val === 'number' && val >= 0) {
          restoredAnswers[idx] = val;
        }
      });
    }
    setAnswers(restoredAnswers);
    setSubmitted(Boolean(entry.submitted));
  };

  const handleDeleteHistoryPassage = (id: string) => {
    const next = saveMicroReadingHistory(history.filter((p) => p.id !== id));
    setHistory(next);
    if (activePassage?.id === id) {
      setActivePassage(null);
      setAnswers({});
      setSubmitted(false);
    }
  };

  const handleSubmitQuiz = () => {
    if (!activePassage) return;
    const totalQ = activePassage.questions.length;
    const userAnswersArray = activePassage.questions.map((_, idx) =>
      typeof answers[idx] === 'number' ? answers[idx] : -1,
    );
    const correctCount = activePassage.questions.reduce(
      (acc, q, idx) => (userAnswersArray[idx] === q.correctIndex ? acc + 1 : acc),
      0,
    );

    const shouldAwardXp = !activePassage.xpAwarded && correctCount > 0;
    const gainedXp = shouldAwardXp ? correctCount * 15 : 0;

    if (gainedXp > 0) {
      onAwardXp(gainedXp);
      setXpEarnedBanner(gainedXp);
    } else {
      setXpEarnedBanner(0);
    }

    if (correctCount >= Math.max(2, totalQ - 1)) {
      playSessionFanfare();
    }

    const updated: MicroReadingPassage = {
      ...activePassage,
      userAnswers: userAnswersArray,
      submitted: true,
      score: correctCount,
      xpAwarded: activePassage.xpAwarded || gainedXp > 0,
    };

    setActivePassage(updated);
    setSubmitted(true);
    setHistory(upsertMicroReadingHistory(updated));
  };

  const handleRetryCurrentQuiz = () => {
    if (!activePassage) return;
    setAnswers({});
    setSubmitted(false);
    setXpEarnedBanner(null);
  };

  const allQuestionsAnswered =
    activePassage !== null &&
    activePassage.questions.every((_, idx) => typeof answers[idx] === 'number');

  const currentScore = activePassage
    ? activePassage.questions.reduce(
        (acc, q, idx) => (answers[idx] === q.correctIndex ? acc + 1 : acc),
        0,
      )
    : 0;

  return (
    <div className="space-y-6">
      {/* Configuration Card: Word Source + Candidates + Topic */}
      <section className="vintage-parchment-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#B86524]/50 bg-[#F4E3C5] text-[#9E4F19]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-vintage text-lg font-bold tracking-tight text-[#2C1A0E]">
                Đọc Hiểu Ngắn AI (Micro-Reading 120–160 từ)
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[#5B402A]">
                Lồng khéo 5–7 từ mục tiêu vào đoạn văn chuẩn đề THPT kèm 3 câu hỏi gài bẫy. Trả lời đúng nhận{' '}
                <strong className="font-mono text-[#9E4F19]">+15 XP/câu</strong> và tự lưu offline 5 bài gần nhất.
              </p>
            </div>
          </div>

          <span className="shrink-0 font-mono text-xs font-semibold text-[#6E5038] tabular-nums">
            Đã chọn {selectedItems.length}/7 từ
          </span>
        </div>

        {/* Source Picker */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#2C1A0E]">
              1. Nguồn chọn từ mục tiêu (5–7 từ)
            </p>
            {source === 'random' && (
              <button
                type="button"
                onClick={() => setRandomSeed((s) => s + 1)}
                className="tactile-press inline-flex items-center gap-1.5 rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] px-2.5 py-1 text-xs font-semibold text-[#2C1A0E] whitespace-nowrap transition-colors hover:border-[#9E4F19] hover:bg-[#F5E8CE]"
              >
                <Shuffle className="h-3.5 w-3.5 text-[#9E4F19]" />
                <span>Đổi danh sách ngẫu nhiên</span>
              </button>
            )}
          </div>

          <div
            className={`grid grid-cols-1 gap-2 ${
              wrongItemIds.length > 0 ? 'sm:grid-cols-4' : 'sm:grid-cols-3'
            }`}
          >
            {(
              [
                ...(wrongItemIds.length > 0
                  ? [
                      {
                        id: 'wrong' as const,
                        label: `Từ vừa sai (${wrongItemIds.length})`,
                      },
                    ]
                  : []),
                { id: 'today' as const, label: 'Từ vừa học hôm nay' },
                { id: 'weak' as const, label: 'Từ yếu & Hay sai' },
                {
                  id: 'random' as const,
                  label: `Ngẫu nhiên (${levelMeta.displayName})`,
                },
              ]
            ).map((opt) => {
              const active = source === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSource(opt.id)}
                  className={`tactile-press min-h-[42px] rounded-2xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'vintage-amber-btn border-[#9E4F19] text-[#FFF6E5]'
                      : 'border-[#C9AA7F] bg-[#EFE3CB] text-[#2C1A0E] hover:border-[#9E4F19] hover:bg-[#F5E8CE]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <p className="text-xs text-[#6E5038]">
            {candidateMeta.note} Bấm vào từng thẻ từ bên dưới để chọn lại (tối thiểu {minRequiredWords}, tối đa 7 từ).
          </p>

          {/* Selectable Candidate Word Cards */}
          {candidateMeta.items.length === 0 ? (
            <p className="rounded-2xl border border-[#C9AA7F] bg-[#EFE3CB] p-4 text-xs text-[#5B402A]">
              Kho từ đang trống. Hãy đợi tải xong dữ liệu hoặc mở Tab Kho từ.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {candidateMeta.items.map((item) => {
                const isSelected = selectedIds.includes(item.item_id);
                const disabledAdd = !isSelected && selectedIds.length >= 7;
                const st = statesMap[item.item_id];
                return (
                  <button
                    key={item.item_id}
                    type="button"
                    disabled={disabledAdd}
                    onClick={() => toggleCandidate(item.item_id)}
                    aria-pressed={isSelected}
                    className={`tactile-press flex items-start justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-colors disabled:opacity-45 ${
                      isSelected
                        ? 'border-[#9E4F19] bg-[#F4E3C5]'
                        : 'border-[#C9AA7F] bg-[#FBF4E6] hover:border-[#9E4F19] hover:bg-[#F5E8CE]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="truncate font-mono text-xs font-bold text-[#2C1A0E]">
                          {item.term}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-[#6E5038]">
                          {item.cefr}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[#5B402A]">
                        {item.meaning_vi_core}
                      </p>
                      {wrongItemIdSet.has(item.item_id) ? (
                        <p className="mt-0.5 font-mono text-[10px] font-semibold text-[#9E3526]">
                          Vừa làm sai trong phiên ôn
                        </p>
                      ) : (
                        st &&
                        st.lapses > 0 && (
                          <p className="mt-0.5 font-mono text-[10px] text-[#9E3526]">
                            Quên {st.lapses} lần
                          </p>
                        )
                      )}
                    </div>
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        isSelected
                          ? 'border-[#9E4F19] bg-[#B86524] text-[#FFF6E5]'
                          : 'border-[#BFA07A] bg-[#FBF4E6]'
                      }`}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Topic Picker + Generate CTA */}
        <div className="flex flex-col gap-4 border-t border-[#D4BA94] pt-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#2C1A0E]">
              2. Chủ đề bài đọc
            </p>
            <div className="flex flex-wrap gap-2">
              {TOPICS.map((t) => {
                const active = topic === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTopic(t)}
                    className={`tactile-press rounded-xl border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'vintage-amber-btn border-[#9E4F19] text-[#FFF6E5]'
                        : 'border-[#C9AA7F] bg-[#EFE3CB] text-[#2C1A0E] hover:border-[#9E4F19]'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={!canGenerate}
            onClick={() => void handleGenerateReading()}
            className="vintage-amber-btn tactile-press inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-bold text-[#FFF6E5] whitespace-nowrap disabled:opacity-45"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>AI đang biên soạn bài đọc...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Tạo bài đọc ngay ({selectedItems.length} từ)</span>
              </>
            )}
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B86524] bg-[#F4E3C5] p-3.5 text-xs"
          >
            <div className="flex items-start gap-2 text-[#6E340F]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9E4F19]" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleGenerateReading()}
              className="tactile-press inline-flex items-center gap-1.5 rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] px-3 py-1.5 font-semibold text-[#9E4F19] whitespace-nowrap hover:border-[#9E4F19]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Thử lại</span>
            </button>
          </div>
        )}
      </section>

      {/* Active Reading Passage + 3 THPT Questions */}
      {loading && !activePassage && (
        <section className="vintage-parchment-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#9E4F19]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Đang dệt {selectedItems.length} từ mục tiêu thành bài đọc {topic}...</span>
          </div>
          <div className="h-6 w-2/3 animate-pulse rounded-lg bg-[#DFCEAF]" />
          <div className="h-28 w-full animate-pulse rounded-2xl bg-[#E8D9BD]" />
          <div className="h-20 w-full animate-pulse rounded-2xl bg-[#E8D9BD]" />
        </section>
      )}

      {activePassage && (
        <article className="vintage-parchment-card animate-glass-enter rounded-3xl p-5 sm:p-7 space-y-6">
          {/* Header Metadata & Actions */}
          <div className="flex flex-col gap-3 border-b border-[#D4BA94] pb-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#6E5038]">
                <span>{activePassage.topic}</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums">
                  {countPassageWords(activePassage.passage)} từ
                </span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums">
                  {activePassage.targetWords.length} từ mục tiêu
                </span>
              </p>
              <h3 className="font-vintage text-xl font-bold tracking-tight text-[#2C1A0E] sm:text-2xl">
                {activePassage.title}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  speakEnglish(activePassage.passage.replace(/\*\*/g, ''), {
                    accent: settings.voice_accent,
                    rate: 1,
                  })
                }
                className="tactile-press inline-flex items-center gap-1.5 rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] px-3 py-2 text-xs font-semibold text-[#9E4F19] whitespace-nowrap transition-colors hover:border-[#9E4F19] hover:bg-[#F5E8CE]"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Nghe đoạn văn</span>
              </button>

              <button
                type="button"
                onClick={() => setShowTranslation((v) => !v)}
                className="tactile-press inline-flex items-center gap-1.5 rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] px-3 py-2 text-xs font-semibold text-[#2C1A0E] whitespace-nowrap transition-colors hover:border-[#9E4F19] hover:bg-[#F5E8CE]"
              >
                {showTranslation ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>Ẩn dịch nghĩa</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    <span>Xem dịch nghĩa</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Target words inline index */}
          <div className="text-xs text-[#6E5038]">
            <span className="font-semibold text-[#2C1A0E]">
              Từ mục tiêu trong bài:{' '}
            </span>
            <span className="font-mono font-semibold text-[#9E4F19]">
              {activePassage.targetWords.join(' · ')}
            </span>
          </div>

          {/* English Reading Passage (explicit user-select: text for Smart Selection AI Lookup) */}
          <div className="space-y-2.5">
            <div
              className="select-text cursor-text rounded-2xl border border-[#C9AA7F] bg-[#FBF4E6] p-5 text-[15px] leading-[1.85] text-[#2C1A0E] shadow-inner sm:text-base"
              style={{ userSelect: 'text', WebkitUserSelect: 'text' }}
            >
              {renderHighlightedPassage(activePassage.passage)}
            </div>
            <p className="text-[11px] text-[#6E5038]">
              Mẹo: Nhấn giữ hoặc tô xanh bất kỳ từ lạ nào trong đoạn văn trên để mở thanh Tra cứu AI &amp; bấm <strong>+ Lưu vào Kho FSRS</strong> ngay lập tức.
            </p>
          </div>

          {/* Collapsible Vietnamese Translation (hidden by default) */}
          {showTranslation && activePassage.translationVi && (
            <div className="animate-glass-enter rounded-2xl border border-[#C9AA7F]/80 bg-[#EFE3CB] p-4 text-sm leading-relaxed text-[#3E2716]">
              <p className="mb-1 text-xs font-bold text-[#6E5038]">
                Bản dịch tiếng Việt
              </p>
              <p>{activePassage.translationVi}</p>
            </div>
          )}

          {/* 3 THPT Multiple-Choice Questions */}
          <div className="space-y-5 border-t border-[#D4BA94] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-vintage text-sm font-bold text-[#2C1A0E]">
                Câu hỏi Đọc Hiểu Chuẩn THPT ({activePassage.questions.length} câu · +15 XP/câu đúng)
              </h4>
              {submitted && (
                <span className="font-mono text-xs font-bold text-[#9E4F19] tabular-nums">
                  Kết quả: {currentScore}/{activePassage.questions.length} câu đúng
                </span>
              )}
            </div>

            <div className="space-y-4">
              {activePassage.questions.map((q, qIdx) => {
                const chosen = answers[qIdx];
                const isCorrect = submitted && chosen === q.correctIndex;

                return (
                  <div
                    key={qIdx}
                    className="rounded-2xl border border-[#C9AA7F]/80 bg-[#FBF4E6]/85 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p
                        className="select-text text-sm font-bold leading-relaxed text-[#2C1A0E]"
                        style={{ userSelect: 'text', WebkitUserSelect: 'text' }}
                      >
                        <span className="font-mono text-[#9E4F19]">
                          Câu {qIdx + 1}.
                        </span>{' '}
                        {q.question}
                      </p>
                      {submitted && (
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 text-xs font-bold whitespace-nowrap ${
                            isCorrect
                              ? 'text-[#3B5F45]'
                              : 'text-[#A63322]'
                          }`}
                        >
                          {isCorrect ? (
                            <>
                              <CheckCircle2 className="h-4 w-4" />
                              <span>Đúng</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="h-4 w-4" />
                              <span>Sai</span>
                            </>
                          )}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {q.options.map((opt, optIdx) => {
                        const isPicked = chosen === optIdx;
                        const isRightOpt = optIdx === q.correctIndex;

                        let optionClasses =
                          'border-[#C9AA7F] bg-[#EFE3CB] text-[#2C1A0E] hover:border-[#9E4F19] hover:bg-[#F5E8CE]';
                        if (!submitted && isPicked) {
                          optionClasses =
                            'border-[#B86B2B] bg-[#F4DFBC] text-[#54280B] shadow-xs';
                        } else if (submitted && isRightOpt) {
                          optionClasses =
                            'border-[#4F775A] bg-[#DFEBDC] text-[#233E2A]';
                        } else if (submitted && isPicked && !isRightOpt) {
                          optionClasses =
                            'border-[#B84A39] bg-[#F5DFD8] text-[#6B2318]';
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={submitted}
                            onClick={() =>
                              setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                            }
                            className={`tactile-press flex min-h-[44px] items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs leading-relaxed font-medium transition-colors disabled:cursor-default ${optionClasses}`}
                          >
                            <span className="mt-0.5 font-mono text-xs font-extrabold shrink-0">
                              {OPTION_LETTERS[optIdx] ?? optIdx + 1}.
                            </span>
                            <span className="flex-1">{opt}</span>
                          </button>
                        );
                      })}
                    </div>

                    {submitted && (
                      <div className="rounded-xl border border-[#D4BA94] bg-[#EFE3CB] px-3.5 py-2.5 text-xs leading-relaxed text-[#5B402A]">
                        <span className="font-bold text-[#2C1A0E]">
                          Giải thích ({OPTION_LETTERS[q.correctIndex]}):{' '}
                        </span>
                        {q.explanationVi}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Submit / Result Summary Bar */}
            {!submitted ? (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs text-[#6E5038]">
                  Chọn đủ đáp án cả {activePassage.questions.length} câu rồi bấm nộp bài để chấm điểm &amp; nhận XP.
                </p>
                <button
                  type="button"
                  disabled={!allQuestionsAnswered}
                  onClick={handleSubmitQuiz}
                  className="vintage-amber-btn tactile-press inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-6 py-2.5 text-sm font-bold text-[#FFF6E5] whitespace-nowrap disabled:opacity-45"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Nộp bài &amp; Chấm điểm</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3 rounded-2xl border border-[#C9AA7F] bg-[#EFE3CB] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="flex items-center gap-2 text-sm font-extrabold text-[#2C1A0E]">
                    <span>
                      Hoàn thành: {currentScore}/{activePassage.questions.length} câu đúng
                    </span>
                    {xpEarnedBanner !== null && xpEarnedBanner > 0 && (
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-extrabold text-[#9E4F19]">
                        <Zap className="h-3.5 w-3.5 text-[#B86524]" />
                        +{xpEarnedBanner} XP
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#5B402A]">
                    {xpEarnedBanner && xpEarnedBanner > 0
                      ? 'Đã cộng XP vào hồ sơ và tự lưu bài đọc vào lịch sử offline (5 bài gần nhất).'
                      : 'Bài đọc đã lưu sẵn offline để bạn ôn lại bất cứ lúc nào không tốn lượt AI.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRetryCurrentQuiz}
                    className="tactile-press inline-flex items-center gap-1.5 rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] px-3.5 py-2 text-xs font-semibold text-[#2C1A0E] whitespace-nowrap transition-colors hover:border-[#9E4F19]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Làm lại 3 câu</span>
                  </button>
                  <button
                    type="button"
                    disabled={!canGenerate}
                    onClick={() => void handleGenerateReading()}
                    className="vintage-amber-btn tactile-press inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-[#FFF6E5] whitespace-nowrap disabled:opacity-45"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Tạo bài đọc mới</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </article>
      )}

      {/* Offline History: 5 Most Recent Passages */}
      <section className="vintage-parchment-card rounded-3xl p-5 sm:p-6 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#9E4F19]" />
            <h3 className="font-vintage text-sm font-bold text-[#2C1A0E]">
              Lịch sử đọc offline ({history.length}/5 bài gần nhất)
            </h3>
          </div>
          <span className="text-[11px] text-[#6E5038]">
            Mở lại 0ms · Không tốn lượt AI
          </span>
        </div>

        {history.length === 0 ? (
          <p className="text-xs text-[#5B402A]">
            Chưa có bài đọc nào được lưu. Khi tạo và nộp bài đọc hiểu đầu tiên, ứng dụng sẽ tự lưu tối đa 5 bài gần nhất tại đây.
          </p>
        ) : (
          <div className="divide-y divide-[#D4BA94]">
            {history.map((entry) => {
              const isActive = activePassage?.id === entry.id;
              return (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0 ${
                    isActive ? 'opacity-100' : 'opacity-90'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenHistoryPassage(entry)}
                    className="min-w-0 flex-1 text-left group"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span
                        className={`truncate text-sm font-bold group-hover:text-[#9E4F19] ${
                          isActive
                            ? 'text-[#9E4F19]'
                            : 'text-[#2C1A0E]'
                        }`}
                      >
                        {entry.title}
                      </span>
                      {entry.submitted && typeof entry.score === 'number' && (
                        <span className="font-mono text-xs font-bold text-[#2E5739] tabular-nums">
                          {entry.score}/{entry.questions.length} đúng
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-[#6E5038]">
                      <span>{entry.topic}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="h-3 w-3" />
                        {formatHistoryTime(entry.createdAt)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate font-mono">
                        {entry.targetWords.slice(0, 4).join(', ')}
                        {entry.targetWords.length > 4 ? '…' : ''}
                      </span>
                    </p>
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenHistoryPassage(entry)}
                      className="tactile-press rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] px-3 py-1.5 text-xs font-semibold text-[#2C1A0E] whitespace-nowrap transition-colors hover:border-[#9E4F19] hover:bg-[#F5E8CE]"
                    >
                      {isActive ? 'Đang mở' : 'Đọc lại'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteHistoryPassage(entry.id)}
                      aria-label={`Xóa bài đọc ${entry.title}`}
                      className="tactile-press flex h-8 w-8 items-center justify-center rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] text-[#6E5038] transition-colors hover:border-[#B84A39] hover:text-[#9E3526]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
