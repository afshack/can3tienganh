import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  PenTool,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  AiTutorError,
  dispatchAiLookup,
  evaluateAndUpgradeSentence,
  type SentenceUpgradeResult,
  type SentenceUpgradeTarget,
} from '../engine/aiTutor';
import type { AppSettings, LexicalItem, UserItemState } from '../types';
import { playSessionFanfare, speakEnglish } from '../utils/sound';

interface SentenceUpgradeLabProps {
  lexicon: readonly LexicalItem[];
  allLexicon?: readonly LexicalItem[];
  statesMap: Readonly<Record<string, UserItemState>>;
  settings: AppSettings;
  initialTarget?: SentenceUpgradeTarget | null;
  onConsumeInitialTarget?: () => void;
  onAwardXp: (xpDelta: number) => void;
}

function lexicalItemToTarget(item: LexicalItem): SentenceUpgradeTarget {
  return {
    itemId: item.item_id,
    term: item.term,
    ipa: item.ipa,
    pos: item.pos,
    cefr: item.cefr,
    meaning: item.meaning_vi_core,
  };
}

export function SentenceUpgradeLab({
  lexicon,
  allLexicon,
  statesMap,
  settings,
  initialTarget,
  onConsumeInitialTarget,
  onAwardXp,
}: SentenceUpgradeLabProps) {
  const fullPool = allLexicon && allLexicon.length > 0 ? allLexicon : lexicon;

  // Prioritize learned / weak words in the active level pool
  const suggestedPool = useMemo(() => {
    const active = lexicon.filter((it) => !statesMap[it.item_id]?.suspended);
    const studied = active
      .filter((it) => {
        const st = statesMap[it.item_id];
        return st && (st.state !== 'NEW' || st.reps > 0 || st.lapses > 0);
      })
      .sort((a, b) => {
        const sa = statesMap[a.item_id];
        const sb = statesMap[b.item_id];
        const wA = (sa?.lapses ?? 0) * 10 + (sa?.difficulty ?? 0);
        const wB = (sb?.lapses ?? 0) * 10 + (sb?.difficulty ?? 0);
        return wB - wA;
      });
    return studied.length > 0 ? studied : active;
  }, [lexicon, statesMap]);

  const pickDifferentSuggestedWord = useCallback(
    (excludeTerm?: string): SentenceUpgradeTarget | null => {
      if (suggestedPool.length === 0) return null;
      const lowerExclude = (excludeTerm ?? '').trim().toLowerCase();
      const candidates =
        suggestedPool.length > 1
          ? suggestedPool.filter(
              (it) => it.term.trim().toLowerCase() !== lowerExclude,
            )
          : suggestedPool;
      const picked =
        candidates[Math.floor(Math.random() * candidates.length)] ??
        suggestedPool[0];
      return lexicalItemToTarget(picked);
    },
    [suggestedPool],
  );

  const [target, setTarget] = useState<SentenceUpgradeTarget | null>(() => {
    if (initialTarget?.term) return initialTarget;
    return pickDifferentSuggestedWord();
  });

  const [sentence, setSentence] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<SentenceUpgradeResult | null>(null);
  const [xpAwardedThisTurn, setXpAwardedThisTurn] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<'pro' | 'hacker' | null>(null);
  const [showPicker, setShowPicker] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const awardedSignaturesRef = useRef<Set<string>>(new Set());
  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Hydrate initialTarget if launched from Tab 2, Tab 5, or Smart Selection Lookup
  useEffect(() => {
    if (!initialTarget?.term) return;
    const matchInPool = fullPool.find(
      (it) =>
        (initialTarget.itemId && it.item_id === initialTarget.itemId) ||
        it.term.trim().toLowerCase() === initialTarget.term.trim().toLowerCase(),
    );
    const enriched: SentenceUpgradeTarget = matchInPool
      ? {
          ...lexicalItemToTarget(matchInPool),
          ipa: initialTarget.ipa || matchInPool.ipa,
          meaning: initialTarget.meaning || matchInPool.meaning_vi_core,
        }
      : initialTarget;

    setTarget(enriched);
    setSentence('');
    setResult(null);
    setErrorMsg(null);
    setXpAwardedThisTurn(false);
    setShowPicker(false);
    onConsumeInitialTarget?.();
    window.setTimeout(() => textareaRef.current?.focus(), 80);
  }, [initialTarget, fullPool, onConsumeInitialTarget]);

  // Ensure a default target is loaded if lexicon finishes hydrating after mount
  useEffect(() => {
    if (!target && suggestedPool.length > 0) {
      setTarget(pickDifferentSuggestedWord());
    }
  }, [target, suggestedPool, pickDifferentSuggestedWord]);

  const matchedLexiconItem = useMemo(() => {
    if (!target) return null;
    return (
      fullPool.find(
        (it) =>
          (target.itemId && it.item_id === target.itemId) ||
          it.term.trim().toLowerCase() === target.term.trim().toLowerCase(),
      ) ?? null
    );
  }, [fullPool, target]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return suggestedPool.slice(0, 8);
    return fullPool
      .filter(
        (it) =>
          it.term.toLowerCase().includes(q) ||
          it.meaning_vi_core.toLowerCase().includes(q),
      )
      .slice(0, 10);
  }, [fullPool, suggestedPool, searchQuery]);

  const handleSwapWord = () => {
    abortRef.current?.abort();
    setLoading(false);
    const next = pickDifferentSuggestedWord(target?.term);
    if (!next) return;
    setTarget(next);
    setSentence('');
    setResult(null);
    setErrorMsg(null);
    setXpAwardedThisTurn(false);
  };

  const handleSelectTarget = (item: LexicalItem) => {
    abortRef.current?.abort();
    setLoading(false);
    setTarget(lexicalItemToTarget(item));
    setSentence('');
    setResult(null);
    setErrorMsg(null);
    setXpAwardedThisTurn(false);
    setShowPicker(false);
    setSearchQuery('');
    window.setTimeout(() => textareaRef.current?.focus(), 60);
  };

  const handleEvaluate = async () => {
    if (!target) return;
    const trimmed = sentence.trim();
    if (trimmed.length < 4) {
      setErrorMsg('Hãy viết một câu tiếng Anh hoàn chỉnh trước khi bấm chấm.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setErrorMsg(null);
    setXpAwardedThisTurn(false);

    try {
      const res = await evaluateAndUpgradeSentence({
        term: target.term,
        meaning: target.meaning,
        pos: target.pos,
        sentence: trimmed,
        signal: controller.signal,
      });

      setResult(res);

      const sig = `${target.term.toLowerCase()}::${trimmed.toLowerCase()}`;
      if (res.evaluation.score >= 7 && !awardedSignaturesRef.current.has(sig)) {
        awardedSignaturesRef.current.add(sig);
        onAwardXp(10);
        setXpAwardedThisTurn(true);
        playSessionFanfare();
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMsg(
        err instanceof AiTutorError
          ? err.message
          : 'Không thể chấm & nâng cấp câu lúc này. Vui lòng thử lại.',
      );
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  };

  const handleCopyText = async (text: string, kind: 'pro' | 'hacker') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard API unavailable
    }
  };

  const wordCount = sentence.trim() ? sentence.trim().split(/\s+/).length : 0;
  const termToken = target?.term.trim().toLowerCase().split(/\s+/)[0] ?? '';
  const likelyMissingTerm =
    sentence.trim().length > 10 &&
    termToken.length >= 3 &&
    !sentence.toLowerCase().includes(termToken.slice(0, Math.min(4, termToken.length)));

  const scoreValue = result?.evaluation.score ?? 0;
  const scoreTone =
    scoreValue >= 7
      ? 'text-emerald-600 dark:text-emerald-400'
      : scoreValue >= 5
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-rose-600 dark:text-rose-400';

  const scoreVerdict =
    scoreValue >= 8
      ? 'Rất tự nhiên · Chuẩn bản xứ'
      : scoreValue >= 7
        ? 'Tốt · Đạt ngưỡng thưởng +10 XP'
        : scoreValue >= 5
          ? 'Khá ổn · Cần mài giũa thêm collocation'
          : 'Cần sửa lỗi ngữ pháp / ngữ cảnh';

  return (
    <div className="space-y-6">
      {/* Target Word Card */}
      <section className="vintage-parchment-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#B86524]/50 bg-[#F4E3C5] text-[#9E4F19]">
              <PenTool className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-vintage text-lg font-bold tracking-tight text-[#2C1A0E]">
                Đặt Câu &amp; Nâng Cấp Mức Hacker (C1–C2)
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[#5B402A]">
                Chủ động đặt câu với từ mục tiêu để AI chấm độ tự nhiên (0–10), sửa lỗi collocation và nâng cấp song song lên Bản Pro (B2) &amp; Bản Hacker (C1–C2). Đạt từ{' '}
                <strong className="font-mono text-[#9E4F19]">7/10</strong> nhận{' '}
                <strong className="font-mono text-[#9E4F19]">+10 XP</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowPicker((v) => !v)}
              className="tactile-press inline-flex items-center gap-1.5 rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] px-3 py-2 text-xs font-semibold text-[#2C1A0E] whitespace-nowrap transition-colors hover:border-[#9E4F19] hover:bg-[#F5E8CE]"
            >
              <Search className="h-3.5 w-3.5 text-[#9E4F19]" />
              <span>Chọn từ khác</span>
            </button>
            <button
              type="button"
              onClick={handleSwapWord}
              disabled={suggestedPool.length <= 1}
              className="tactile-press inline-flex items-center gap-1.5 rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] px-3 py-2 text-xs font-semibold text-[#2C1A0E] whitespace-nowrap transition-colors hover:border-[#9E4F19] hover:bg-[#F5E8CE] disabled:opacity-45"
            >
              <Shuffle className="h-3.5 w-3.5 text-[#9E4F19]" />
              <span>Đổi từ khác</span>
            </button>
          </div>
        </div>

        {/* Optional Quick Word Picker Drawer */}
        {showPicker && (
          <div className="animate-glass-enter rounded-2xl border border-[#C9AA7F] bg-[#EFE3CB] p-4 space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8A694A]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Gõ từ tiếng Anh hoặc nghĩa tiếng Việt để chọn..."
                className="w-full rounded-xl border border-[#BFA07A] bg-[#FBF4E6] py-2 pr-3 pl-9 text-xs text-[#2C1A0E] placeholder:text-[#8A694A] focus:border-[#9E4F19] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {searchMatches.map((it) => (
                <button
                  key={it.item_id}
                  type="button"
                  onClick={() => handleSelectTarget(it)}
                  className="tactile-press flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors hover:bg-[#FBF4E6]"
                >
                  <span className="truncate font-mono font-bold text-[#2C1A0E]">
                    {it.term}{' '}
                    <span className="font-sans font-normal text-[#5B402A]">
                      — {it.meaning_vi_core}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-[#6E5038]">
                    {it.cefr}
                  </span>
                </button>
              ))}
              {searchMatches.length === 0 && (
                <p className="col-span-full py-2 text-center text-xs text-[#6E5038]">
                  Không tìm thấy từ khớp với “{searchQuery}”.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Active Target Word Display */}
        {target ? (
          <div className="rounded-2xl border border-[#C9AA7F] bg-[#FBF4E6] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <h3 className="font-vintage text-2xl font-bold tracking-tight text-[#2C1A0E] sm:text-3xl">
                    {target.term}
                  </h3>
                  {target.ipa && (
                    <span className="font-mono text-sm text-[#6E5038]">
                      {target.ipa}
                    </span>
                  )}
                </div>
                <p className="text-xs font-medium text-[#6E5038]">
                  {[target.pos, target.cefr].filter(Boolean).join(' · ') || 'Từ vựng mục tiêu'}
                  {matchedLexiconItem && statesMap[matchedLexiconItem.item_id]?.lapses > 0 && (
                    <span className="font-mono font-semibold text-[#9E3526]">
                      {' '}
                      · Đã quên {statesMap[matchedLexiconItem.item_id].lapses} lần
                    </span>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    speakEnglish(target.term, {
                      accent: settings.voice_accent,
                      rate: 1,
                    })
                  }
                  className="tactile-press inline-flex items-center gap-1.5 rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] px-3 py-1.5 text-xs font-semibold text-[#9E4F19] whitespace-nowrap transition-colors hover:border-[#9E4F19] hover:bg-[#F5E8CE]"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Nghe</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    dispatchAiLookup({
                      text: target.term,
                      contextSentence:
                        matchedLexiconItem?.ex1 || target.meaning || '',
                      mode: 'family',
                    })
                  }
                  className="tactile-press inline-flex items-center gap-1.5 rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] px-3 py-1.5 text-xs font-semibold text-[#2C1A0E] whitespace-nowrap transition-colors hover:border-[#9E4F19] hover:bg-[#F5E8CE]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#9E4F19]" />
                  <span>Xem Collocation</span>
                </button>
              </div>
            </div>

            {target.meaning && (
              <p className="border-t border-[#D4BA94] pt-2.5 text-sm font-semibold text-[#2C1A0E]">
                Nghĩa: {target.meaning}
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs text-[#6E5038]">
            Đang tải danh sách từ vựng...
          </p>
        )}

        {/* User Sentence Composer */}
        <div className="space-y-3">
          <label
            htmlFor="sentence-upgrade-input"
            className="block text-xs font-semibold text-[#2C1A0E]"
          >
            Câu tiếng Anh của bạn (dùng từ “{target?.term ?? '...'}” trong ngữ cảnh thực tế)
          </label>
          <textarea
            ref={textareaRef}
            id="sentence-upgrade-input"
            rows={3}
            value={sentence}
            onChange={(e) => {
              setSentence(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !loading) {
                e.preventDefault();
                void handleEvaluate();
              }
            }}
            placeholder={
              target
                ? `Ví dụ: Write a natural English sentence using "${target.term}"... (Ctrl+Enter để gửi)`
                : 'Nhập câu tiếng Anh của bạn...'
            }
            className="w-full rounded-2xl border border-[#BFA07A] bg-[#FBF4E6] px-4 py-3 text-sm leading-relaxed text-[#2C1A0E] placeholder:text-[#8A694A] focus:border-[#9E4F19] focus:outline-none"
          />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-[#6E5038]">
              <span className="font-mono tabular-nums">{wordCount} từ</span>
              {likelyMissingTerm && (
                <span className="ml-2 font-medium text-[#8A4514]">
                  · Gợi ý: Đừng quên lồng từ “{target?.term}” vào câu nhé.
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={loading || !target || sentence.trim().length < 4}
              onClick={() => void handleEvaluate()}
              className="vintage-amber-btn tactile-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-6 py-2.5 text-sm font-bold text-[#FFF6E5] whitespace-nowrap disabled:opacity-45"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>AI đang chấm &amp; nâng cấp...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>AI Chấm &amp; Nâng cấp</span>
                </>
              )}
            </button>
          </div>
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
              onClick={() => void handleEvaluate()}
              className="tactile-press inline-flex items-center gap-1.5 rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] px-3 py-1.5 font-semibold text-[#9E4F19] whitespace-nowrap hover:border-[#9E4F19]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Thử lại</span>
            </button>
          </div>
        )}
      </section>

      {/* 4-Section Result Card */}
      {loading && !result && (
        <section className="vintage-parchment-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#9E4F19]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Gia sư AI đang phân tích độ tự nhiên và viết bản Pro (B2) / Hacker (C1–C2)...</span>
          </div>
          <div className="h-12 w-1/2 animate-pulse rounded-xl bg-[#DFCEAF]" />
          <div className="h-20 w-full animate-pulse rounded-2xl bg-[#E8D9BD]" />
          <div className="h-24 w-full animate-pulse rounded-2xl bg-[#E8D9BD]" />
        </section>
      )}

      {result && (
        <section className="vintage-parchment-card animate-glass-enter rounded-3xl p-5 sm:p-7 space-y-6">
          {/* 1. Naturalness Score (0-10) + Concise Feedback */}
          <div className="flex flex-col gap-4 border-b border-[#D4BA94] pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#6E5038]">
                1. Điểm độ tự nhiên &amp; Nhận xét
              </p>
              <div className="flex flex-wrap items-baseline gap-3">
                <span
                  className={`font-mono text-3xl font-extrabold tabular-nums sm:text-4xl ${scoreTone}`}
                >
                  {result.evaluation.score}/10
                </span>
                <span className={`text-sm font-bold ${scoreTone}`}>
                  {scoreVerdict}
                </span>
                {xpAwardedThisTurn && (
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-extrabold text-[#9E4F19]">
                    <Zap className="h-3.5 w-3.5 text-[#B86524]" />
                    <span>+10 XP đã cộng vào hồ sơ</span>
                  </span>
                )}
              </div>
              <p className="text-sm leading-relaxed text-[#2C1A0E]">
                {result.evaluation.feedbackVi}
              </p>
            </div>
          </div>

          {/* 2. Grammar / Preposition / Collocation Corrections */}
          <div className="space-y-2 border-b border-[#D4BA94] pb-5">
            <div className="flex items-center gap-2">
              {result.evaluation.hasErrors ? (
                <AlertCircle className="h-4 w-4 shrink-0 text-[#B86524]" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#3B6347]" />
              )}
              <h3 className="font-vintage text-sm font-bold text-[#2C1A0E]">
                2. Sửa lỗi ngữ pháp · giới từ · collocation
              </h3>
            </div>
            <p className="select-text text-sm leading-relaxed text-[#2C1A0E]">
              {result.evaluation.corrections}
            </p>
          </div>

          {/* 3. Pro Version (B2) */}
          <div className="space-y-2.5 border-b border-[#D4BA94] pb-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-vintage text-sm font-bold text-[#2C1A0E]">
                3. Bản Pro (B2) · Tự nhiên như người bản xứ
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    speakEnglish(result.evaluation.proVersion, {
                      accent: settings.voice_accent,
                      rate: 1,
                    })
                  }
                  className="tactile-press inline-flex items-center gap-1 rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] px-2.5 py-1 text-xs font-semibold text-[#9E4F19] whitespace-nowrap transition-colors hover:border-[#9E4F19]"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Nghe</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(result.evaluation.proVersion, 'pro')
                  }
                  className="tactile-press inline-flex items-center gap-1 rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] px-2.5 py-1 text-xs font-semibold text-[#2C1A0E] whitespace-nowrap transition-colors hover:border-[#9E4F19]"
                >
                  {copiedKey === 'pro' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#3B6347]" />
                      <span>Đã chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Chép</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            <p
              className="select-text rounded-2xl border border-[#C9AA7F] bg-[#FBF4E6] px-4 py-3 text-[15px] leading-relaxed font-medium text-[#2C1A0E]"
              style={{ userSelect: 'text', WebkitUserSelect: 'text' }}
            >
              {result.evaluation.proVersion}
            </p>
          </div>

          {/* 4. Hacker Version (C1-C2) + Bullet Explanations */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-vintage text-sm font-bold text-[#9E4F19]">
                4. Bản Hacker (C1–C2) · Học thuật &amp; Collocation đắt giá
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    speakEnglish(result.evaluation.hackerVersion, {
                      accent: settings.voice_accent,
                      rate: 1,
                    })
                  }
                  className="tactile-press inline-flex items-center gap-1 rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] px-2.5 py-1 text-xs font-semibold text-[#9E4F19] whitespace-nowrap transition-colors hover:border-[#9E4F19]"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Nghe</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyText(result.evaluation.hackerVersion, 'hacker')
                  }
                  className="tactile-press inline-flex items-center gap-1 rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] px-2.5 py-1 text-xs font-semibold text-[#2C1A0E] whitespace-nowrap transition-colors hover:border-[#9E4F19]"
                >
                  {copiedKey === 'hacker' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#3B6347]" />
                      <span>Đã chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Chép</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <p
              className="select-text rounded-2xl border border-[#B86B2B]/55 bg-[#F4E3C5] px-4 py-3.5 text-[15px] leading-relaxed font-semibold text-[#2C1A0E]"
              style={{ userSelect: 'text', WebkitUserSelect: 'text' }}
            >
              {result.evaluation.hackerVersion}
            </p>

            {result.evaluation.hackerNotes.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="text-xs font-bold text-[#6E5038]">
                  Vì sao Bản Hacker hay &amp; ăn điểm hơn:
                </p>
                <ul className="space-y-1.5 pl-4 text-xs leading-relaxed text-[#5B402A] list-disc">
                  {result.evaluation.hackerNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Footer Quick Next Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D4BA94] pt-4">
            <p className="text-[11px] text-[#6E5038]">
              Mẹo: Tô xanh bất kỳ cụm từ đắt giá nào ở Bản Pro/Hacker để tra cứu &amp; lưu ngay vào Kho FSRS.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSentence('');
                  setResult(null);
                  setXpAwardedThisTurn(false);
                  textareaRef.current?.focus();
                }}
                className="tactile-press rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] px-3.5 py-2 text-xs font-semibold text-[#2C1A0E] whitespace-nowrap transition-colors hover:border-[#9E4F19]"
              >
                Viết lại câu khác
              </button>
              <button
                type="button"
                onClick={handleSwapWord}
                className="vintage-amber-btn tactile-press inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-[#FFF6E5] whitespace-nowrap"
              >
                <Shuffle className="h-3.5 w-3.5" />
                <span>Luyện từ tiếp theo</span>
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
