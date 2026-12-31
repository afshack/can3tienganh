import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  Eye,
  Flame,
  Loader2,
  Pencil,
  Pin,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AiTutorError,
  dispatchPinMnemonic,
  generateAiMnemonic,
} from '../engine/aiTutor';
import type { LexicalItem, UserItemState } from '../types';

/**
 * Normalizes common LaTeX arrow markers emitted by AI into crisp Unicode arrows.
 */
function normalizeMnemonicText(raw: string): string {
  return raw
    .replace(/\$\s*\\rightarrow\s*\$/g, '→')
    .replace(/\\rightarrow/g, '→')
    .replace(/\$\s*\\leftarrow\s*\$/g, '←')
    .replace(/\\leftarrow/g, '←')
    .replace(/\$\s*\\leftrightarrow\s*\$/g, '↔')
    .replace(/\\leftrightarrow/g, '↔')
    .replace(/\$\s*\\Rightarrow\s*\$/g, '⇒')
    .replace(/\\Rightarrow/g, '⇒');
}

function stripMnemonicFormatting(raw: string): string {
  return normalizeMnemonicText(raw)
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s*\n+\s*/g, ' · ')
    .trim();
}

function renderInlineMnemonicTokens(line: string) {
  const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-bold text-[#2C1A0E]">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return (
        <em key={idx} className="italic text-[#6E4420]">
          {token.slice(1, -1)}
        </em>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={idx}
          className="rounded border border-[#D4BA94] bg-[#EFE3CB] px-1.5 py-0.5 font-mono text-[12px] text-[#2C1A0E]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

function FormattedMnemonicText({ text }: { text: string }) {
  const paragraphs = normalizeMnemonicText(text)
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-[#3E2716]">
      {paragraphs.map((line, idx) => (
        <p key={idx}>{renderInlineMnemonicTokens(line)}</p>
      ))}
    </div>
  );
}

export interface PinnedMnemonicCalloutProps {
  mnemonic?: string | null;
  term?: string;
  isLeech?: boolean;
  compact?: boolean;
  concealPreview?: boolean;
  onEdit?: () => void;
  className?: string;
}

export const PinnedMnemonicCallout: React.FC<PinnedMnemonicCalloutProps> = ({
  mnemonic,
  term,
  isLeech = false,
  compact = false,
  concealPreview = false,
  onEdit,
  className = '',
}) => {
  const [popupMounted, setPopupMounted] = useState(false);
  const [popupState, setPopupState] = useState<'entering' | 'open' | 'closing'>('entering');
  const closeTimerRef = useRef<number | null>(null);
  const rafOuterRef = useRef<number | null>(null);
  const rafInnerRef = useRef<number | null>(null);
  const text = (mnemonic ?? '').trim();

  const clearMotionTimers = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (rafOuterRef.current !== null) {
      window.cancelAnimationFrame(rafOuterRef.current);
      rafOuterRef.current = null;
    }
    if (rafInnerRef.current !== null) {
      window.cancelAnimationFrame(rafInnerRef.current);
      rafInnerRef.current = null;
    }
  };

  const openPopup = () => {
    clearMotionTimers();
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setPopupMounted(true);
      setPopupState('open');
      return;
    }
    setPopupMounted(true);
    setPopupState('entering');
    rafOuterRef.current = window.requestAnimationFrame(() => {
      rafInnerRef.current = window.requestAnimationFrame(() => {
        setPopupState('open');
      });
    });
  };

  const closePopup = () => {
    if (!popupMounted) return;
    clearMotionTimers();
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setPopupMounted(false);
      setPopupState('entering');
      return;
    }
    setPopupState('closing');
    closeTimerRef.current = window.setTimeout(() => {
      setPopupMounted(false);
      setPopupState('entering');
      closeTimerRef.current = null;
    }, 200);
  };

  useEffect(() => () => clearMotionTimers(), []);

  // Reset modal cleanly when moving to another card or clearing mnemonic
  useEffect(() => {
    clearMotionTimers();
    setPopupMounted(false);
    setPopupState('entering');
  }, [text, term]);

  // Escape key closes the popup without triggering underlying card shortcuts
  useEffect(() => {
    if (!popupMounted || popupState === 'closing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closePopup();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [popupMounted, popupState]);

  if (!text) return null;

  const plainPreview = stripMnemonicFormatting(text);

  const modal =
    popupMounted && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pinned-mnemonic-modal-title"
            data-state={popupState}
            onClick={(e) => {
              e.stopPropagation();
              closePopup();
            }}
            className="mnemonic-popup-backdrop fixed inset-0 z-[80] flex items-center justify-center p-4"
          >
            <div
              data-state={popupState}
              onClick={(e) => e.stopPropagation()}
              className="vintage-parchment-card vintage-book-folio mnemonic-popup-panel relative flex max-h-[84vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl p-5 sm:p-6"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[#C9AA7F]/70 pb-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Pin
                      className={`h-4 w-4 shrink-0 ${
                        isLeech ? 'text-[#8C2D20]' : 'text-[#9E4F19]'
                      }`}
                    />
                    <span
                      className={`text-[11px] font-extrabold uppercase tracking-wider ${
                        isLeech ? 'text-[#8C2D20]' : 'text-[#9E4F19]'
                      }`}
                    >
                      {isLeech ? 'Mẹo cấp cứu từ lì' : 'Mẹo nhớ đã ghim'}
                    </span>
                  </div>
                  <h3
                    id="pinned-mnemonic-modal-title"
                    className="font-vintage mt-1 truncate text-xl font-bold text-[#2C1A0E]"
                  >
                    {term ? term : 'Mẹo học từ vựng'}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={closePopup}
                  aria-label="Đóng mẹo nhớ"
                  className="glass-control tactile-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#6E5038] hover:text-[#2C1A0E]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Scrollable formatted content */}
              <div className="my-4 max-h-[54vh] overflow-y-auto pr-1">
                <div
                  className={`rounded-xl border p-4 ${
                    isLeech
                      ? 'border-[#C98A55] bg-[#F5DFD8]/65'
                      : 'border-[#C9AA7F] bg-[#FBF4E6]/90'
                  }`}
                >
                  <FormattedMnemonicText text={text} />
                </div>
              </div>

              {/* Actions Footer */}
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#C9AA7F]/70 pt-3.5">
                {onEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      closePopup();
                      onEdit();
                    }}
                    className="glass-control tactile-press inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-[#5B402A] hover:text-[#2C1A0E]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Sửa mẹo</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={closePopup}
                  className="vintage-amber-btn tactile-press inline-flex min-h-[42px] items-center justify-center rounded-xl px-5 py-2 text-xs font-bold text-[#FFF6E5]"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          openPopup();
        }}
        aria-haspopup="dialog"
        aria-expanded={popupMounted && popupState !== 'closing'}
        aria-label={
          term ? `Mở mẹo nhớ cho ${term}` : 'Mở mẹo nhớ đã ghim'
        }
        className={`tactile-press group flex w-full min-w-0 overflow-hidden items-center justify-between gap-2.5 rounded-xl border text-left shadow-xs transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E4F19] ${
          isLeech
            ? 'border-[#C98A55] bg-[#F5DFD8]/85 hover:bg-[#F2CFC5]'
            : 'border-[#C9AA7F] bg-[#EFE3CB]/90 hover:border-[#9E4F19] hover:bg-[#F5E8CE]'
        } ${compact ? 'min-h-[40px] px-3 py-1.5' : 'min-h-[44px] px-3.5 py-2'} ${className}`}
      >
        <span className="inline-flex shrink-0 items-center gap-1.5">
          <Pin
            className={`h-3.5 w-3.5 shrink-0 ${
              isLeech ? 'text-[#8C2D20]' : 'text-[#9E4F19]'
            }`}
          />
          <span
            className={`text-xs font-extrabold tracking-wide whitespace-nowrap ${
              isLeech ? 'text-[#8C2D20]' : 'text-[#9E4F19]'
            }`}
          >
            {isLeech ? 'Mẹo từ lì' : 'Mẹo'}
          </span>
        </span>

        <span className="min-w-0 flex-1 truncate text-xs text-[#593E29]">
          {concealPreview ? 'Nhấn để mở mẹo học đã ghim' : plainPreview}
        </span>

        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
            isLeech
              ? 'border-[#C98A55]/70 bg-[#FBF1EE] text-[#8C2D20]'
              : 'border-[#C9AA7F] bg-[#FBF4E6] text-[#8F4817] group-hover:border-[#9E4F19]'
          }`}
        >
          <Eye className="h-3 w-3 shrink-0" />
          <span>Xem</span>
        </span>
      </button>
      {modal}
    </>
  );
};

export interface AiMnemonicWidgetProps {
  item: LexicalItem;
  userState?: UserItemState | null;
  onSaveMnemonic?: (itemId: string, mnemonic: string) => void | Promise<void>;
  showPinnedPreview?: boolean;
  compact?: boolean;
  honeyStyle?: boolean;
  className?: string;
}

export const AiMnemonicWidget: React.FC<AiMnemonicWidgetProps> = ({
  item,
  userState,
  onSaveMnemonic,
  showPinnedPreview = true,
  compact = false,
  honeyStyle = false,
  className = '',
}) => {
  const lapses = userState?.lapses ?? 0;
  const isLeechRescue = Boolean(
    userState && (lapses >= 2 || userState.is_leech || userState.boss_active),
  );
  const existingPinned = (
    userState?.customMnemonic ||
    userState?.mnemonic ||
    ''
  ).trim();

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pinnedJustNow, setPinnedJustNow] = useState(false);
  const [draft, setDraft] = useState('');
  const [localPinned, setLocalPinned] = useState(existingPinned);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    abortRef.current?.abort();
    setOpen(false);
    setLoading(false);
    setSaving(false);
    setPinnedJustNow(false);
    setDraft('');
    setError(null);
    setLocalPinned(existingPinned);
  }, [item.item_id, existingPinned]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleGenerate = async (bypassCache = false) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setOpen(true);
    setLoading(true);
    setError(null);
    setPinnedJustNow(false);
    try {
      const res = await generateAiMnemonic({
        itemId: item.item_id,
        term: item.term,
        meaning: item.meaning_vi_core,
        pos: item.pos,
        trap: item.trap,
        isLeech: isLeechRescue,
        bypassCache,
        signal: controller.signal,
      });
      setDraft(res.mnemonic);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof AiTutorError) {
        setError(err.message);
      } else {
        setError('Không thể tạo mẹo nhớ AI lúc này. Vui lòng thử lại.');
      }
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  };

  const handlePin = async () => {
    const cleaned = draft.trim();
    if (!cleaned) return;
    setSaving(true);
    try {
      if (onSaveMnemonic) {
        await onSaveMnemonic(item.item_id, cleaned);
      } else {
        dispatchPinMnemonic(item.item_id, cleaned);
      }
      setLocalPinned(cleaned);
      setPinnedJustNow(true);
      setTimeout(() => {
        setOpen(false);
      }, 900);
    } finally {
      setSaving(false);
    }
  };

  const displayPinned = localPinned || existingPinned;

  const openEditorWithPinned = () => {
    setDraft(displayPinned);
    setOpen(true);
    setPinnedJustNow(false);
  };

  return (
    <div className={`space-y-2 ${className}`}>
      {showPinnedPreview && displayPinned && !open && (
        <PinnedMnemonicCallout
          mnemonic={displayPinned}
          term={item.term}
          isLeech={isLeechRescue}
          compact={compact}
          onEdit={openEditorWithPinned}
        />
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleGenerate()}
          disabled={loading}
          className={`inline-flex items-center gap-1.5 font-bold transition-all active:scale-95 ${
            honeyStyle
              ? 'cozy-btn-honey px-4 py-2 text-xs sm:text-[13px]'
              : `rounded-xl shadow-xs ${
                  compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
                } ${
                  isLeechRescue
                    ? 'vintage-amber-btn text-[#FFF6E5]'
                    : 'border border-[#C9AA7F] bg-[#EFE3CB] text-[#8F4817] hover:border-[#9E4F19] hover:bg-[#F5E8CE]'
                }`
          } ${
            honeyStyle && isLeechRescue
              ? '!border-[#B86524] !bg-gradient-to-b !from-[#E89B48] !to-[#C46B22] !text-[#FFF7E8]'
              : ''
          }`}
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : isLeechRescue ? (
            <Flame className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>
            {isLeechRescue
              ? 'Cấp cứu từ lì · Tạo mẹo nhớ AI'
              : displayPinned
                ? 'Tạo mẹo nhớ AI mới'
                : 'Tạo mẹo nhớ AI'}
          </span>
          {isLeechRescue && lapses >= 2 && (
            <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#2C1A0E]/25 text-[10px] font-extrabold">
              Quên {lapses} lần
            </span>
          )}
        </button>

        {displayPinned && !open && (
          <button
            type="button"
            onClick={openEditorWithPinned}
            className="text-xs font-semibold text-[#6E5038] hover:text-[#9E4F19] underline underline-offset-2"
          >
            Sửa mẹo đã ghim
          </button>
        )}
      </div>

      {open && (
        <div
          className={`animate-sheet-up rounded-xl p-3.5 space-y-2.5 border bg-[#F4E8D2] ${
            isLeechRescue ? 'border-[#B86524]' : 'border-[#C9AA7F]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide ${
                isLeechRescue ? 'text-[#8C2D20]' : 'text-[#9E4F19]'
              }`}
            >
              {isLeechRescue ? (
                <Flame className="w-3.5 h-3.5" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {isLeechRescue
                ? `Cấp cứu từ lì: ${item.term}`
                : `Mẹo nhớ AI cho ${item.term}`}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded-lg text-[#6E5038] hover:text-[#2C1A0E]"
              aria-label="Đóng khung mẹo nhớ AI"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {loading ? (
            <div className="flex items-center gap-2 py-3 text-xs text-[#5B402A]">
              <Loader2 className="w-4 h-4 animate-spin text-[#B86524] shrink-0" />
              <span>AI đang chiết tự &amp; chế mẹo nhớ dễ thuộc nhất...</span>
            </div>
          ) : error ? (
            <div className="flex items-start justify-between gap-2 rounded-lg border border-[#B84A39] bg-[#F5DFD8] p-2.5 text-xs text-[#6B2318]">
              <span className="inline-flex items-start gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </span>
              <button
                type="button"
                onClick={() => void handleGenerate()}
                className="shrink-0 font-bold underline"
              >
                Thử lại
              </button>
            </div>
          ) : (
            <>
              <textarea
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setPinnedJustNow(false);
                }}
                rows={3}
                placeholder="Bạn có thể chỉnh sửa lại mẹo nhớ theo cách dễ thuộc nhất trước khi ghim..."
                className="w-full rounded-xl border border-[#BFA07A] bg-[#FBF4E6] px-3 py-2 text-xs sm:text-sm text-[#2C1A0E] placeholder:text-[#8A694A] focus:border-[#9E4F19] focus:outline-none resize-y"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleGenerate(true)}
                  disabled={loading}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#5B402A] hover:bg-[#E6D4B6] transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Đổi mẹo khác
                </button>
                <button
                  type="button"
                  onClick={() => void handlePin()}
                  disabled={saving || !draft.trim()}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shadow-sm disabled:opacity-50 ${
                    pinnedJustNow
                      ? 'border border-[#4F775A] bg-[#4F775A] text-[#FFF6E5]'
                      : 'vintage-amber-btn text-[#FFF6E5]'
                  }`}
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : pinnedJustNow ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Pin className="w-3.5 h-3.5" />
                  )}
                  {pinnedJustNow ? 'Đã ghim lên thẻ!' : 'Ghim lên thẻ này'}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
