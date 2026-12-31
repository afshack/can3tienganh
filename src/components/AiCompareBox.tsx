import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
  Scale,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  AiCompareResult,
  AiTutorError,
  compareConfusedTerms,
  getCachedTermComparison,
} from '../engine/aiTutor';

export interface AiCompareBoxProps {
  wrongTerm: string;
  correctTerm: string;
  contextSentence?: string;
  compact?: boolean;
  className?: string;
}

const HAS_ENGLISH_RE = /[A-Za-z]{2,}/;

export const AiCompareBox: React.FC<AiCompareBoxProps> = ({
  wrongTerm,
  correctTerm,
  contextSentence,
  compact = false,
  className = '',
}) => {
  const cleanWrong = wrongTerm.trim().replace(/\s+/g, ' ');
  const cleanCorrect = correctTerm.trim().replace(/\s+/g, ' ');

  const isValidPair =
    cleanWrong.length > 0 &&
    cleanCorrect.length > 0 &&
    HAS_ENGLISH_RE.test(cleanWrong) &&
    HAS_ENGLISH_RE.test(cleanCorrect) &&
    cleanWrong.toLowerCase() !== cleanCorrect.toLowerCase();

  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiCompareResult | null>(null);
  const [hasCache, setHasCache] = useState(false);

  useEffect(() => {
    setExpanded(false);
    setLoading(false);
    setError(null);
    if (!isValidPair) {
      setResult(null);
      setHasCache(false);
      return;
    }
    const cached = getCachedTermComparison(cleanWrong, cleanCorrect);
    setResult(cached);
    setHasCache(Boolean(cached));
  }, [cleanWrong, cleanCorrect, isValidPair]);

  if (!isValidPair) return null;

  const runCompare = async (bypassCache = false) => {
    setExpanded(true);
    setError(null);
    if (!bypassCache && result) {
      return;
    }
    setLoading(true);
    try {
      const res = await compareConfusedTerms({
        wrongTerm: cleanWrong,
        correctTerm: cleanCorrect,
        contextSentence,
        bypassCache,
      });
      setResult(res);
      setHasCache(true);
    } catch (err) {
      if (err instanceof AiTutorError) {
        setError(err.message);
      } else {
        setError('Không thể so sánh cặp từ lúc này. Vui lòng thử lại.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = () => {
    if (expanded) {
      setExpanded(false);
      return;
    }
    void runCompare(false);
  };

  return (
    <div className={`space-y-2 ${className}`}>
      <button
        type="button"
        onClick={handleToggle}
        disabled={loading}
        className={`w-full inline-flex items-center justify-between gap-2 rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] text-[#2C1A0E] hover:border-[#9E4F19] hover:bg-[#F5E8CE] transition-all shadow-xs ${
          compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-xs sm:text-sm'
        }`}
      >
        <span className="inline-flex items-center gap-2 font-bold text-left min-w-0">
          {loading ? (
            <Loader2 className="w-4 h-4 shrink-0 animate-spin text-[#9E4F19]" />
          ) : (
            <Scale className="w-4 h-4 shrink-0 text-[#9E4F19]" />
          )}
          <span className="truncate">
            So sánh{' '}
            <span className="text-[#9E3526] underline decoration-dotted underline-offset-2">
              {cleanWrong}
            </span>{' '}
            vs{' '}
            <span className="text-[#2D5538] underline decoration-dotted underline-offset-2">
              {cleanCorrect}
            </span>
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 shrink-0">
          {hasCache && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full border border-[#4F775A]/45 bg-[#DFEBDC] text-[#233E2A]">
              <Zap className="w-2.5 h-2.5" />
              0ms
            </span>
          )}
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-[#6E5038]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#6E5038]" />
          )}
        </span>
      </button>

      {expanded && (
        <div className="rounded-xl border border-[#C9AA7F] bg-[#F4E8D2] p-3.5 sm:p-4 space-y-3 text-left">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#9E4F19]">
              <Sparkles className="w-3.5 h-3.5" />
              Phân biệt trực diện: {cleanWrong} vs {cleanCorrect}
            </div>
            {result && !loading && (
              <button
                type="button"
                onClick={() => void runCompare(true)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6E5038] hover:text-[#9E4F19]"
                title="Làm mới phân tích AI"
              >
                <RefreshCw className="w-3 h-3" />
                Làm mới
              </button>
            )}
          </div>

          {loading && (
            <div className="flex items-center gap-2.5 py-3 text-xs text-[#5B402A]">
              <Loader2 className="w-4 h-4 animate-spin text-[#9E4F19] shrink-0" />
              <span>Gia sư AI đang đối chiếu sắc thái &amp; collocation...</span>
            </div>
          )}

          {error && !loading && (
            <div className="flex items-start justify-between gap-2 rounded-lg border border-[#B84A39] bg-[#F5DFD8] p-2.5 text-xs text-[#6B2318]">
              <span className="inline-flex items-start gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </span>
              <button
                type="button"
                onClick={() => void runCompare(true)}
                className="shrink-0 font-bold underline"
              >
                Thử lại
              </button>
            </div>
          )}

          {result && !loading && (
            <div className="space-y-2.5 text-xs sm:text-sm leading-relaxed">
              <div className="rounded-lg border border-[#D4BA94] bg-[#FBF4E6] p-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#9E4F19] mb-1">
                  1. Khác nhau cốt lõi về sắc thái
                </p>
                <p className="text-[#2C1A0E] whitespace-pre-line">
                  {result.comparison.nuanceDiff}
                </p>
              </div>

              <div className="rounded-lg border border-[#D4BA94] bg-[#FBF4E6] p-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#7A5433] mb-1">
                  2. Giới từ &amp; Collocation đi kèm
                </p>
                <p className="text-[#2C1A0E] whitespace-pre-line">
                  {result.comparison.collocations}
                </p>
              </div>

              <div className="rounded-lg border border-[#D4BA94] bg-[#FBF4E6] p-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#2D5538] mb-1">
                  3. Cặp ví dụ đối chiếu trực diện
                </p>
                <p className="text-[#2C1A0E] whitespace-pre-line">
                  {result.comparison.examplePair}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
