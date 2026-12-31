import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Search, X } from 'lucide-react';
import { PixelCatMascot } from './PixelStudyArt';

export interface CozyFilterOption {
  value: string;
  label: string;
  count?: number;
  icon?: React.ReactNode;
  highlight?: 'ai';
}

export interface CozyFilterSheetProps {
  isOpen: boolean;
  title: string;
  options: CozyFilterOption[];
  selectedValue: string;
  searchPlaceholder?: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}

const CLOSE_ANIMATION_MS = 220;

export function CozyFilterSheet({
  isOpen,
  title,
  options,
  selectedValue,
  searchPlaceholder = 'Tìm nhanh lựa chọn...',
  onSelect,
  onClose,
}: CozyFilterSheetProps) {
  const [mounted, setMounted] = useState<boolean>(isOpen);
  const [animState, setAnimState] = useState<'open' | 'closing'>('closing');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef<boolean>(isOpen);
  const closeTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const showQuickSearch = options.length > 15;

  // Manage smooth slide-up / slide-down lifecycle without re-triggering on mount flip
  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (isOpen) {
      setSearchQuery('');
      mountedRef.current = true;
      setMounted(true);
      setAnimState('closing');
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = window.requestAnimationFrame(() => {
          setAnimState('open');
        });
      });
    } else if (mountedRef.current) {
      setAnimState('closing');
      closeTimerRef.current = window.setTimeout(() => {
        mountedRef.current = false;
        setMounted(false);
        closeTimerRef.current = null;
      }, CLOSE_ANIMATION_MS);
    }

    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [isOpen]);

  // Lock background scroll while sheet is mounted & handle Escape key
  useEffect(() => {
    if (!mounted) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mounted, onClose]);

  const filteredOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [options, searchQuery]);

  if (!mounted || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Dimmed backdrop */}
      <button
        type="button"
        aria-label="Đóng bảng chọn"
        onClick={onClose}
        data-state={animState}
        className="cozy-sheet-backdrop absolute inset-0 cursor-default"
      />

      {/* Sliding container holding BOTH cat mascot & parchment sheet together */}
      <div
        data-state={animState}
        className="cozy-sheet-slide relative z-10 w-full max-w-[460px] pt-[54px] sm:pt-[56px]"
      >
        <PixelCatMascot
          variant="search"
          size={82}
          className="pointer-events-none absolute top-[-6px] right-4 z-20 drop-shadow-[0_4px_0_rgba(26,14,8,0.55)] sm:right-6"
        />

        <div className="cozy-sheet-panel flex max-h-[82vh] flex-col overflow-hidden sm:rounded-[24px] sm:border-b-[1.5px]">
          {/* Wooden Drag Handle */}
          <div className="relative z-[2] flex justify-center pt-2.5 pb-1">
            <span
              aria-hidden="true"
              className="h-[5px] w-11 rounded-full border border-[#8A5A2F]/50 bg-gradient-to-b from-[#C7935B] to-[#9E6B38] shadow-[inset_0_1px_0_rgba(255,238,204,0.55)]"
            />
          </div>

          {/* Header: Bold title + tiny golden star + stitched close square */}
          <div className="relative z-[2] flex items-center justify-between gap-3 px-4 pt-1 pb-3">
            <div className="flex min-w-0 items-center gap-1.5">
              <h2 className="font-vintage truncate text-[21px] font-bold tracking-tight text-[#4B2B14] sm:text-[22px]">
                {title}
              </h2>
              <svg
                viewBox="0 0 18 18"
                fill="none"
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-[#E5A944]"
              >
                <path
                  d="M9 1L10.9 6.6L16.5 8.5L10.9 10.4L9 16L7.1 10.4L1.5 8.5L7.1 6.6L9 1Z"
                  fill="currentColor"
                />
              </svg>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="cozy-sheet-close-btn tactile-press inline-flex h-[36px] w-[36px] shrink-0 items-center justify-center active:scale-95"
            >
              <X className="h-4.5 w-4.5 text-[#3B210E]" strokeWidth={2.5} />
            </button>
          </div>

          {/* Optional Quick Search (> 15 options) */}
          {showQuickSearch && (
            <div className="relative z-[2] px-4 pb-2.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8C6440]"
                  strokeWidth={2}
                />
                <input
                  type="text"
                  inputMode="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="h-[38px] w-full rounded-[11px] border border-[#D2BA94] bg-[#FCF6EA] py-1.5 pr-9 pl-9 text-[13px] font-medium text-[#2B1B12] shadow-[inset_0_1.5px_3px_rgba(92,58,28,0.12)] placeholder:text-[#8E6F4E] focus:border-[#D9822B] focus:bg-[#FFFDF7] focus:outline-none focus:ring-2 focus:ring-[#E59B42]/28"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="absolute top-1/2 right-2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#8C6440] transition-colors hover:bg-[#EBD8B8] hover:text-[#4B2B14]"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2.2} />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Scrollable Option List */}
          <div
            ref={listRef}
            className="relative z-[2] max-h-[78vh] overflow-y-auto overscroll-contain px-3.5 pb-[max(18px,env(safe-area-inset-bottom))]"
            role="listbox"
            aria-label={title}
          >
            {filteredOptions.length === 0 ? (
              <div className="py-10 text-center text-sm font-medium text-[#7C5B3E]">
                Không tìm thấy lựa chọn phù hợp.
              </div>
            ) : (
              <div className="space-y-1">
                {filteredOptions.map((opt, idx) => {
                  const isSelected = opt.value === selectedValue;
                  const isAiRow = opt.highlight === 'ai';
                  const showDivider =
                    !isSelected &&
                    !isAiRow &&
                    idx < filteredOptions.length - 1 &&
                    filteredOptions[idx + 1]?.value !== selectedValue &&
                    filteredOptions[idx + 1]?.highlight !== 'ai';

                  return (
                    <div key={opt.value}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onSelect(opt.value);
                          onClose();
                        }}
                        className={`flex w-full items-center gap-3 rounded-[14px] px-2.5 py-2.5 text-left transition-all active:scale-[0.99] ${
                          isSelected
                            ? 'cozy-sheet-row-selected'
                            : isAiRow
                              ? 'cozy-sheet-row-ai hover:brightness-[1.02]'
                              : 'border border-transparent hover:bg-[#EAD8B8]/45'
                        }`}
                      >
                        {/* Optional Icon Box (36x36px cream rounded square) */}
                        {opt.icon && (
                          <span
                            className={`flex h-[36px] w-[36px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] border shadow-[inset_0_1px_0_rgba(255,253,245,0.8)] ${
                              isSelected
                                ? 'border-[#C89448] bg-[#FCF3DC]'
                                : isAiRow
                                  ? 'border-[#DFB456] bg-[#FCF0CA]'
                                  : 'border-[#D7BE98] bg-[#F5E9CE]'
                            }`}
                          >
                            {opt.icon}
                          </span>
                        )}

                        {/* Label */}
                        <span
                          className={`min-w-0 flex-1 text-[13.5px] leading-snug sm:text-[14px] ${
                            isSelected
                              ? 'font-bold text-[#2B1B12]'
                              : 'font-semibold text-[#3B2414]'
                          }`}
                        >
                          {opt.label}
                        </span>

                        {/* Count Pill Badge */}
                        {typeof opt.count === 'number' && (
                          <span
                            className={`inline-flex h-[24px] min-w-[34px] shrink-0 items-center justify-center rounded-full border px-2 font-mono text-[11.5px] font-bold tabular-nums ${
                              isSelected
                                ? 'border-[#C99142] bg-[#F9E8BE] text-[#5C320F]'
                                : 'border-[#D7BE94] bg-[#F2E3C4] text-[#5B3D24]'
                            }`}
                          >
                            {opt.count}
                          </span>
                        )}

                        {/* Circular Radio / Check Indicator */}
                        <span
                          aria-hidden="true"
                          className={`flex h-[21px] w-[21px] shrink-0 items-center justify-center rounded-full border-[1.75px] transition-colors ${
                            isSelected
                              ? 'border-[#B8691F] bg-gradient-to-b from-[#EFA548] to-[#D67F28] text-[#FFF7E8] shadow-[0_1px_3px_rgba(148,82,18,0.35)]'
                              : 'border-[#966840] bg-transparent text-transparent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        </span>
                      </button>

                      {showDivider && (
                        <div className="mx-3 border-b border-[#C9AD82]/45" />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
