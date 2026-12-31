import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { TabId } from '../types';
import { PixelDockIcon, type PixelDockTab } from './PixelStudyArt';
import { NAV_ITEMS } from './Sidebar';

const RAIL_EXPANDED_KEY = 'can3_nav_rail_expanded';
const SPRING_SETTLE_EASING = 'cubic-bezier(0.22, 1.22, 0.36, 1)';
const DRAG_THRESHOLD_PX = 6;

const SHORT_LABELS: Record<TabId, string> = {
  learn: 'Học mới',
  arena: 'Ôn tập',
  practice: 'Games',
  lexicon: 'Kho từ',
  analytics: 'Phân tích',
  settings: 'Cài đặt',
};

interface NavCounters {
  remainingNewToday: number;
  totalArenaDueCount: number;
  lexiconCount: number;
}

interface CompactDesktopRailProps extends NavCounters {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
}

interface CompactMobileDockProps extends NavCounters {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
}

function getBadgeMeta(tabId: TabId, counters: NavCounters) {
  if (tabId === 'learn' && counters.remainingNewToday > 0) {
    return {
      text: counters.remainingNewToday > 99 ? '99+' : String(counters.remainingNewToday),
      rawCount: counters.remainingNewToday,
      tooltipSuffix: `${counters.remainingNewToday} từ mới hôm nay`,
      tone: 'gold' as const,
    };
  }
  if (tabId === 'arena' && counters.totalArenaDueCount > 0) {
    return {
      text: counters.totalArenaDueCount > 99 ? '99+' : String(counters.totalArenaDueCount),
      rawCount: counters.totalArenaDueCount,
      tooltipSuffix: `${counters.totalArenaDueCount} thẻ cần ôn`,
      tone: 'crimson' as const,
    };
  }
  if (tabId === 'lexicon' && counters.lexiconCount > 0) {
    return {
      text: String(counters.lexiconCount),
      rawCount: counters.lexiconCount,
      tooltipSuffix: `${counters.lexiconCount} mục từ`,
      tone: 'muted' as const,
    };
  }
  return null;
}

function triggerTickHaptic() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(7);
    }
  } catch {
    // Ignore unsupported vibration APIs
  }
}

export function CompactDesktopRail({
  activeTab,
  onSelectTab,
  remainingNewToday,
  totalArenaDueCount,
  lexiconCount,
}: CompactDesktopRailProps) {
  const [expanded, setExpanded] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(RAIL_EXPANDED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [dragHoverIndex, setDragHoverIndex] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const navRef = useRef<HTMLElement | null>(null);
  const itemBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const iconWrapRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const indicatorRef = useRef<HTMLDivElement | null>(null);
  const hasMeasuredRef = useRef(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startY: number;
    startTop: number;
    lastY: number;
    lastTime: number;
    velocityY: number;
    moved: boolean;
    activeIdx: number;
    previewIdx: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(RAIL_EXPANDED_KEY, expanded ? '1' : '0');
    } catch {
      // Ignore storage errors in private mode
    }
  }, [expanded]);

  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((n) => n.id === activeTab),
  );
  const displayIndex = dragHoverIndex ?? activeIndex;

  const getSlotMetrics = useCallback(() => {
    const navEl = navRef.current;
    if (!navEl) return null;
    const navRect = navEl.getBoundingClientRect();
    const slots = NAV_ITEMS.map((_, idx) => {
      const btn = itemBtnRefs.current[idx];
      if (!btn) return null;
      const r = btn.getBoundingClientRect();
      return {
        top: r.top - navRect.top,
        left: r.left - navRect.left,
        width: r.width,
        height: r.height,
        centerY: r.top - navRect.top + r.height / 2,
      };
    });
    if (slots.some((s) => s === null)) return null;
    return slots as Array<{
      top: number;
      left: number;
      width: number;
      height: number;
      centerY: number;
    }>;
  }, []);

  const positionIndicatorToIndex = useCallback(
    (idx: number, instant = false) => {
      const ind = indicatorRef.current;
      const slots = getSlotMetrics();
      if (!ind || !slots || !slots[idx]) return;
      const slot = slots[idx];
      ind.style.transition = instant
        ? 'none'
        : `transform 300ms ${SPRING_SETTLE_EASING}, width 240ms cubic-bezier(0.16, 1, 0.3, 1), height 240ms cubic-bezier(0.16, 1, 0.3, 1), opacity 160ms ease`;
      ind.style.width = `${slot.width}px`;
      ind.style.height = `${slot.height}px`;
      ind.style.transform = `translate3d(${slot.left}px, ${slot.top}px, 0)`;
      ind.style.opacity = '1';
      hasMeasuredRef.current = true;
    },
    [getSlotMetrics],
  );

  const resetIconScales = useCallback((instant = false) => {
    iconWrapRefs.current.forEach((el) => {
      if (!el) return;
      el.style.transition = instant
        ? 'none'
        : `transform 260ms ${SPRING_SETTLE_EASING}`;
      el.style.transform = 'translate3d(0, 0, 0) scale(1)';
    });
  }, []);

  const applyIconProximityY = useCallback(
    (centerY: number) => {
      const slots = getSlotMetrics();
      if (!slots) return;
      slots.forEach((slot, idx) => {
        const el = iconWrapRefs.current[idx];
        if (!el) return;
        const dist = Math.abs(slot.centerY - centerY);
        const norm = Math.min(1, dist / 64);
        const influence = Math.exp(-norm * norm * 3.1);
        const scale = 1 + influence * 0.16;
        const shiftX = expanded ? 0 : influence * 2.5;
        el.style.transition = 'transform 80ms ease-out';
        el.style.transform = `translate3d(${shiftX.toFixed(2)}px, 0, 0) scale(${scale.toFixed(3)})`;
      });
    },
    [expanded, getSlotMetrics],
  );

  useLayoutEffect(() => {
    if (dragStateRef.current) return;
    positionIndicatorToIndex(activeIndex, !hasMeasuredRef.current);
  }, [activeIndex, expanded, positionIndicatorToIndex]);

  useEffect(() => {
    const navEl = navRef.current;
    if (!navEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (!dragStateRef.current) {
        positionIndicatorToIndex(activeIndex, true);
      }
    });
    ro.observe(navEl);
    return () => ro.disconnect();
  }, [activeIndex, positionIndicatorToIndex]);

  const handleRailPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const navEl = navRef.current;
    const slots = getSlotMetrics();
    if (!navEl || !slots) return;

    const navRect = navEl.getBoundingClientRect();
    const localY = e.clientY - navRect.top;
    const minTop = slots[0].top;
    const maxBottom = slots[slots.length - 1].top + slots[slots.length - 1].height;
    if (localY < minTop - 8 || localY > maxBottom + 8) return;

    // Find closest slot for start tracking
    let closestIdx = activeIndex;
    let bestDist = Infinity;
    slots.forEach((slot, idx) => {
      const d = Math.abs(slot.centerY - localY);
      if (d < bestDist) {
        bestDist = d;
        closestIdx = idx;
      }
    });

    dragStateRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startTop: slots[closestIdx].top,
      lastY: e.clientY,
      lastTime: performance.now(),
      velocityY: 0,
      moved: false,
      activeIdx: activeIndex,
      previewIdx: closestIdx,
    };
  };

  const handleRailPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const ds = dragStateRef.current;
    if (!ds || e.pointerId !== ds.pointerId) return;

    const deltaY = e.clientY - ds.startY;
    if (!ds.moved) {
      if (Math.abs(deltaY) < DRAG_THRESHOLD_PX) return;
      ds.moved = true;
      setIsDragging(true);
      setDragHoverIndex(ds.previewIdx);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure
      }
    }

    const navEl = navRef.current;
    const ind = indicatorRef.current;
    const slots = getSlotMetrics();
    if (!navEl || !ind || !slots) return;

    const now = performance.now();
    const dt = Math.max(4, now - ds.lastTime);
    ds.velocityY = (e.clientY - ds.lastY) / dt;
    ds.lastY = e.clientY;
    ds.lastTime = now;

    const navRect = navEl.getBoundingClientRect();
    const localY = e.clientY - navRect.top;
    const minTop = slots[0].top;
    const maxTop = slots[slots.length - 1].top;
    const activeSlot = slots[ds.previewIdx] ?? slots[0];
    const rawTop = localY - activeSlot.height / 2;

    // Gentle rubber-band past edges
    let clampedTop = rawTop;
    if (rawTop < minTop) {
      clampedTop = minTop - Math.min(10, (minTop - rawTop) * 0.22);
    } else if (rawTop > maxTop) {
      clampedTop = maxTop + Math.min(10, (rawTop - maxTop) * 0.22);
    }

    const stretchY = 1 + Math.min(0.08, Math.abs(ds.velocityY) * 0.06);
    ind.style.transition = 'none';
    ind.style.width = `${activeSlot.width}px`;
    ind.style.height = `${activeSlot.height}px`;
    ind.style.transform = `translate3d(${activeSlot.left}px, ${clampedTop.toFixed(2)}px, 0) scaleY(${stretchY.toFixed(3)})`;

    applyIconProximityY(clampedTop + activeSlot.height / 2);

    // Closest slot update
    let nearest = ds.previewIdx;
    let minD = Infinity;
    slots.forEach((slot, idx) => {
      const d = Math.abs(slot.centerY - (clampedTop + activeSlot.height / 2));
      if (d < minD) {
        minD = d;
        nearest = idx;
      }
    });

    if (nearest !== ds.previewIdx) {
      ds.previewIdx = nearest;
      setDragHoverIndex(nearest);
      triggerTickHaptic();
    }
  };

  const finishRailDrag = (e: ReactPointerEvent<HTMLElement>, commit: boolean) => {
    const ds = dragStateRef.current;
    if (!ds || e.pointerId !== ds.pointerId) return;

    const wasMoved = ds.moved;
    let targetIdx = ds.previewIdx;
    if (wasMoved && commit && Math.abs(ds.velocityY) > 0.55) {
      targetIdx = Math.max(
        0,
        Math.min(NAV_ITEMS.length - 1, targetIdx + (ds.velocityY > 0 ? 1 : -1)),
      );
    }

    dragStateRef.current = null;
    if (wasMoved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
      setIsDragging(false);
      setDragHoverIndex(null);
      resetIconScales(false);
      positionIndicatorToIndex(commit ? targetIdx : activeIndex, false);
      if (commit && NAV_ITEMS[targetIdx].id !== activeTab) {
        onSelectTab(NAV_ITEMS[targetIdx].id);
      }
    }
  };

  const counters: NavCounters = {
    remainingNewToday,
    totalArenaDueCount,
    lexiconCount,
  };

  return (
    <aside
      aria-label="Thanh công cụ điều hướng"
      className={`vintage-wood-sidebar nav-rail-shell hidden lg:sticky lg:top-0 lg:z-20 lg:flex lg:h-screen lg:shrink-0 lg:flex-col lg:border-r-2 lg:border-[#22120B] lg:shadow-[4px_0_0_rgba(20,10,6,0.42),8px_0_20px_rgba(8,4,1,0.5)] ${
        expanded ? 'lg:w-[216px]' : 'lg:w-[74px]'
      }`}
    >
      {/* Tactile Brass Latch Toggle on the Seam */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-label={expanded ? 'Thu gọn thanh điều hướng' : 'Mở rộng thanh điều hướng'}
        title={expanded ? 'Thu gọn thanh bên' : 'Mở rộng thanh bên'}
        className="nav-rail-latch hidden lg:flex"
      >
        {expanded ? (
          <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.8} />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.8} />
        )}
      </button>

      {/* Compact Brand Header */}
      <div
        className={`relative flex h-16 items-center border-b-2 border-[#22120B] bg-gradient-to-b from-[#4B2F20] to-[#341F14] shadow-[inset_0_2px_0_rgba(255,227,138,0.16)] ${
          expanded ? 'px-3' : 'justify-center px-2'
        }`}
      >
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-label="Căn 3 Study — bấm để đóng mở thanh điều hướng"
          className={`flex items-center rounded-[7px] border-2 border-[#22120B] bg-gradient-to-b from-[#5E3A26] to-[#3B2316] shadow-[inset_0_2px_0_rgba(255,227,138,0.3),0_3px_0_#1E1009] transition-colors hover:border-[#C99342] ${
            expanded ? 'w-full gap-2.5 px-2.5 py-1.5' : 'h-10 w-10 justify-center p-0'
          }`}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] border-2 border-[#22120B] bg-gradient-to-b from-[#FFE38A] via-[#F2B84B] to-[#C77B23] font-mono text-[13px] font-black text-[#2A1810] shadow-[inset_0_1px_0_rgba(255,255,255,0.55)]">
            √3
          </span>
          {expanded && (
            <span className="min-w-0 truncate text-[12.5px] font-black tracking-[0.04em] whitespace-nowrap text-[#FFE38A] uppercase drop-shadow-[0_2px_0_#2A1810]">
              CĂN 3 STUDY
            </span>
          )}
        </button>
        <div
          aria-hidden="true"
          className="vintage-spine-band pointer-events-none absolute inset-x-2.5 -bottom-[2px]"
        />
      </div>

      {/* 6 Bookmark-Key Navigation Slots with Gliding Indicator + Vertical Drag Scrub */}
      <nav
        ref={navRef}
        aria-label="Điều hướng chính"
        onPointerDown={handleRailPointerDown}
        onPointerMove={handleRailPointerMove}
        onPointerUp={(e) => finishRailDrag(e, true)}
        onPointerCancel={(e) => finishRailDrag(e, false)}
        className={`relative flex flex-1 touch-none flex-col gap-2 overflow-visible py-4 select-none ${
          expanded ? 'px-2.5' : 'items-center px-2'
        } ${isDragging ? 'cursor-grabbing' : ''}`}
      >
        {/* Single GPU-Composited Gliding Brass Highlight + Bookmark Ribbon */}
        <div
          ref={indicatorRef}
          aria-hidden="true"
          style={{ opacity: 0 }}
          className={`nav-rail-glide-indicator pointer-events-none absolute top-0 left-0 z-0 ${
            expanded ? 'rounded-[8px]' : 'rounded-[9px]'
          } ${isDragging ? 'nav-rail-glide-dragging' : ''}`}
        >
          <span
            className={`nav-rail-glide-ribbon pointer-events-none absolute top-1/2 h-7 w-[5px] -translate-y-1/2 rounded-r-[3px] border-y border-r border-[#22120B] bg-gradient-to-b from-[#FFF1A8] via-[#F5BE42] to-[#C98524] shadow-[0_0_10px_rgba(248,201,84,0.72)] ${
              expanded ? '-left-[11px]' : '-left-[16px]'
            }`}
          />
        </div>

        {NAV_ITEMS.map((item, idx) => {
          const isActive = activeTab === item.id;
          const isHighlighted = displayIndex === idx;
          const dockTab = item.id as PixelDockTab;
          const badge = getBadgeMeta(item.id, counters);

          return (
            <div key={item.id} className={expanded ? 'w-full' : 'flex flex-col items-center'}>
              {idx === 3 && (
                <div
                  aria-hidden="true"
                  className={`vintage-spine-band my-1.5 opacity-80 ${
                    expanded ? 'w-full' : 'w-8'
                  }`}
                />
              )}

              <div className="group relative z-10">
                <button
                  ref={(el) => {
                    itemBtnRefs.current[idx] = el;
                  }}
                  type="button"
                  data-tour={`nav-${item.id}`}
                  onClick={() => {
                    if (suppressClickRef.current) return;
                    onSelectTab(item.id);
                  }}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`nav-keycap-btn relative flex items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F8C954] ${
                    expanded
                      ? 'w-full justify-between gap-2.5 rounded-[8px] px-2.5 py-2 text-left'
                      : 'h-11 w-11 justify-center rounded-[9px] p-0'
                  } ${
                    isHighlighted
                      ? 'nav-keycap-btn-glide-active text-[#FFE38A]'
                      : 'text-[#D8BE9E] hover:text-[#FFF0D4]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      ref={(el) => {
                        iconWrapRefs.current[idx] = el;
                      }}
                      className="relative flex shrink-0 items-center justify-center will-change-transform"
                    >
                      <PixelDockIcon tab={dockTab} size={expanded ? 20 : 22} />
                      {/* Compact numeric pip when collapsed */}
                      {!expanded && badge && badge.tone !== 'muted' && (
                        <span
                          aria-hidden="true"
                          className={`absolute -top-2 -right-2.5 inline-flex h-[16px] min-w-[16px] items-center justify-center rounded-[3px] border border-[#1E1009] px-1 font-mono text-[9px] leading-none font-black tabular-nums shadow-[0_1px_0_#1A0D07] ${
                            badge.tone === 'crimson'
                              ? 'bg-[#D95B38] text-[#FFF8EB]'
                              : 'bg-[#F5C358] text-[#2A1810]'
                          }`}
                        >
                          {badge.text}
                        </span>
                      )}
                    </span>

                    {expanded && (
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] leading-tight font-bold whitespace-nowrap transition-colors duration-150">
                          {item.label}
                        </span>
                        <span className="block truncate text-[10px] leading-tight text-[#BEA07D]">
                          {item.stepHint}
                        </span>
                      </span>
                    )}
                  </span>

                  {expanded && badge && (
                    <span
                      className={`shrink-0 rounded-[4px] border border-[#22120B] px-1.5 py-0.5 font-mono text-[10.5px] leading-none font-extrabold tabular-nums shadow-[0_1px_0_#1D1009] transition-colors duration-150 ${
                        badge.tone === 'crimson'
                          ? 'bg-[#B33D22] text-[#FFF6E5]'
                          : badge.tone === 'gold'
                            ? isHighlighted
                              ? 'bg-[#FFE38A] text-[#2A1810]'
                              : 'bg-[#4D301F] text-[#F5D69E]'
                            : 'bg-[#362115] text-[#D8BE9E]'
                      }`}
                    >
                      {badge.text}
                    </span>
                  )}
                </button>

                {/* Hover Vintage Parchment Nameplate Tooltip (collapsed mode only) */}
                {!expanded && (
                  <div
                    role="tooltip"
                    data-dragging-show={isDragging && isHighlighted ? 'true' : undefined}
                    className={`nav-rail-tooltip pointer-events-none ${
                      isDragging && isHighlighted ? 'nav-rail-tooltip-drag-visible' : ''
                    } ${isDragging && !isHighlighted ? '!opacity-0' : ''}`}
                  >
                    <div className="flex items-center gap-2 whitespace-nowrap">
                      <span className="text-[12.5px] font-extrabold text-[#2B1B12]">
                        {item.label}
                      </span>
                      {badge && (
                        <span
                          className={`rounded-[3px] border px-1.5 py-0.5 font-mono text-[10px] leading-none font-black tabular-nums ${
                            badge.tone === 'crimson'
                              ? 'border-[#7A2013] bg-[#F8DBD0] text-[#7A2013]'
                              : badge.tone === 'gold'
                                ? 'border-[#8A531E] bg-[#FBE7B5] text-[#4B2B11]'
                                : 'border-[#8A6D4A] bg-[#EFE3CA] text-[#5C412A]'
                          }`}
                        >
                          {badge.text}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[10.5px] font-medium whitespace-nowrap text-[#6E5038]">
                      {badge ? badge.tooltipSuffix : item.stepHint}
                    </p>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Quiet Compact Footer */}
      <div
        className={`relative border-t-2 border-[#22120B] bg-[#21130C]/85 py-2.5 text-center shadow-[inset_0_1px_0_rgba(242,184,75,0.18)] ${
          expanded ? 'px-3' : 'px-1'
        }`}
      >
        {expanded ? (
          <>
            <p className="text-[11.5px] font-extrabold tracking-wide text-[#F2D7A9]">
              Căn 3 Study Group
            </p>
            <p className="mt-0.5 text-[10px] text-[#B89878]">
              Kéo dọc ray để lướt tab
            </p>
          </>
        ) : (
          <p
            aria-label="Căn 3 Study Group"
            className="font-mono text-[10px] font-black tracking-tight text-[#C9A06B]"
          >
            C3
          </p>
        )}
      </div>
    </aside>
  );
}

export function CompactMobileDock({
  activeTab,
  onSelectTab,
  remainingNewToday,
  totalArenaDueCount,
  lexiconCount,
}: CompactMobileDockProps) {
  const [dragHoverIndex, setDragHoverIndex] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const iconRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const hasMeasuredRef = useRef(false);
  const suppressClickRef = useRef(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    moved: boolean;
    previewIdx: number;
  } | null>(null);

  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((n) => n.id === activeTab),
  );
  const highlightedIndex = dragHoverIndex ?? activeIndex;

  const counters: NavCounters = {
    remainingNewToday,
    totalArenaDueCount,
    lexiconCount,
  };

  const getTrackGeometry = useCallback(() => {
    const track = trackRef.current;
    if (!track) return null;
    const width = track.clientWidth;
    if (width <= 0) return null;
    const count = NAV_ITEMS.length;
    const slotW = width / count;
    return { width, slotW, count };
  }, []);

  const positionThumbAtX = useCallback(
    (x: number, slotW: number, opts?: { instant?: boolean; stretch?: number; press?: number }) => {
      const thumb = thumbRef.current;
      const bubble = bubbleRef.current;
      if (thumb) {
        thumb.style.transition = opts?.instant
          ? 'none'
          : `transform 310ms ${SPRING_SETTLE_EASING}, width 220ms cubic-bezier(0.16, 1, 0.3, 1)`;
        thumb.style.width = `${slotW}px`;
        const sx = opts?.stretch ?? 1;
        const sy = opts?.press ?? 1;
        thumb.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
        thumb.style.opacity = '1';
      }
      if (bubble) {
        const trackW = slotW * NAV_ITEMS.length;
        const rawCenter = x + slotW / 2;
        const clampedCenter = Math.max(46, Math.min(trackW - 46, rawCenter));
        bubble.style.transition = opts?.instant
          ? 'opacity 140ms ease'
          : `transform 120ms ease-out, opacity 140ms ease`;
        bubble.style.transform = `translate3d(${clampedCenter.toFixed(2)}px, 0, 0) translateX(-50%)`;
      }
      hasMeasuredRef.current = true;
    },
    [],
  );

  const positionThumbToIndex = useCallback(
    (idx: number, instant = false) => {
      const geo = getTrackGeometry();
      if (!geo) return;
      positionThumbAtX(idx * geo.slotW, geo.slotW, { instant, stretch: 1, press: 1 });
    },
    [getTrackGeometry, positionThumbAtX],
  );

  const resetIconProximity = useCallback(() => {
    iconRefs.current.forEach((el) => {
      if (!el) return;
      el.style.transition = `transform 280ms ${SPRING_SETTLE_EASING}`;
      el.style.transform = 'translate3d(0, 0, 0) scale(1)';
    });
  }, []);

  const applyIconProximityX = useCallback((thumbCenterX: number, slotW: number) => {
    iconRefs.current.forEach((el, idx) => {
      if (!el) return;
      const center = (idx + 0.5) * slotW;
      const norm = Math.min(1.4, Math.abs(center - thumbCenterX) / slotW);
      const influence = Math.exp(-norm * norm * 2.1);
      const scale = 1 + influence * 0.2;
      const liftY = -influence * 3.5;
      el.style.transition = 'transform 70ms ease-out';
      el.style.transform = `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`;
    });
  }, []);

  useLayoutEffect(() => {
    if (dragStateRef.current) return;
    positionThumbToIndex(activeIndex, !hasMeasuredRef.current);
  }, [activeIndex, positionThumbToIndex]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (!dragStateRef.current) {
        positionThumbToIndex(activeIndex, true);
      }
    });
    ro.observe(track);
    return () => ro.disconnect();
  }, [activeIndex, positionThumbToIndex]);

  const handleDockPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const track = trackRef.current;
    const geo = getTrackGeometry();
    if (!track || !geo) return;

    const rect = track.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const tappedIdx = Math.max(0, Math.min(geo.count - 1, Math.floor(localX / geo.slotW)));

    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocityX: 0,
      moved: false,
      previewIdx: tappedIdx,
    };

    // Immediate gentle tactile press feedback under finger
    if (tappedIdx === activeIndex) {
      positionThumbAtX(activeIndex * geo.slotW, geo.slotW, {
        instant: false,
        stretch: 0.97,
        press: 0.94,
      });
    }
  };

  const handleDockPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const ds = dragStateRef.current;
    if (!ds || e.pointerId !== ds.pointerId) return;

    const deltaX = e.clientX - ds.startX;
    if (!ds.moved) {
      if (Math.abs(deltaX) < DRAG_THRESHOLD_PX) return;
      ds.moved = true;
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure
      }
    }

    const track = trackRef.current;
    const geo = getTrackGeometry();
    if (!track || !geo) return;

    const now = performance.now();
    const dt = Math.max(4, now - ds.lastTime);
    const instantVel = (e.clientX - ds.lastX) / dt;
    ds.velocityX = ds.velocityX * 0.45 + instantVel * 0.55;
    ds.lastX = e.clientX;
    ds.lastTime = now;

    const rect = track.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const rawX = localX - geo.slotW / 2;
    const maxX = geo.width - geo.slotW;

    // Tactile rubber-band past capsule ends
    let x = rawX;
    if (rawX < 0) {
      x = -Math.min(12, Math.abs(rawX) * 0.25);
    } else if (rawX > maxX) {
      x = maxX + Math.min(12, (rawX - maxX) * 0.25);
    }

    // Subtle liquid-brass momentum stretch while gliding fast
    const speedFactor = Math.min(0.085, Math.abs(ds.velocityX) * 0.065);
    positionThumbAtX(x, geo.slotW, {
      instant: true,
      stretch: 1 + speedFactor,
      press: 1 - speedFactor * 0.32,
    });
    applyIconProximityX(x + geo.slotW / 2, geo.slotW);

    const nearestIdx = Math.max(0, Math.min(geo.count - 1, Math.round(rawX / geo.slotW)));
    if (nearestIdx !== ds.previewIdx) {
      ds.previewIdx = nearestIdx;
      setDragHoverIndex(nearestIdx);
      triggerTickHaptic();
    } else if (dragHoverIndex === null) {
      setDragHoverIndex(nearestIdx);
    }
  };

  const finishDockDrag = (e: ReactPointerEvent<HTMLDivElement>, commit: boolean) => {
    const ds = dragStateRef.current;
    if (!ds || e.pointerId !== ds.pointerId) return;

    const geo = getTrackGeometry();
    const wasMoved = ds.moved;
    let targetIdx = ds.previewIdx;

    if (wasMoved && commit && Math.abs(ds.velocityX) > 0.52 && geo) {
      targetIdx = Math.max(
        0,
        Math.min(geo.count - 1, targetIdx + (ds.velocityX > 0 ? 1 : -1)),
      );
    }

    dragStateRef.current = null;

    if (wasMoved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 90);
      setIsDragging(false);
      setDragHoverIndex(null);
      resetIconProximity();
      positionThumbToIndex(commit ? targetIdx : activeIndex, false);
      if (commit && NAV_ITEMS[targetIdx].id !== activeTab) {
        onSelectTab(NAV_ITEMS[targetIdx].id);
      }
    } else {
      // Restore pressed thumb cleanly for a normal tap
      positionThumbToIndex(activeIndex, false);
    }
  };

  const previewItem = NAV_ITEMS[highlightedIndex] ?? NAV_ITEMS[activeIndex];
  const previewBadge = getBadgeMeta(previewItem.id, counters);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[max(0.6rem,env(safe-area-inset-bottom))] z-30 flex justify-center px-2.5 lg:hidden">
      <nav
        aria-label="Điều hướng di động"
        className="nav-floating-capsule pointer-events-auto relative w-full max-w-[404px] p-1.5 select-none"
      >
        <div
          ref={trackRef}
          onPointerDown={handleDockPointerDown}
          onPointerMove={handleDockPointerMove}
          onPointerUp={(e) => finishDockDrag(e, true)}
          onPointerCancel={(e) => finishDockDrag(e, false)}
          className={`relative flex w-full touch-none items-center ${
            isDragging ? 'cursor-grabbing' : ''
          }`}
        >
          {/* Floating Parchment Preview Bubble while dragging across tabs */}
          <div
            ref={bubbleRef}
            aria-hidden="true"
            className={`nav-dock-drag-bubble pointer-events-none absolute -top-11 left-0 z-30 flex items-center gap-1.5 whitespace-nowrap ${
              isDragging ? 'nav-dock-drag-bubble-open' : ''
            }`}
          >
            <PixelDockIcon tab={previewItem.id as PixelDockTab} size={15} />
            <span className="text-[11.5px] font-black text-[#2B1B12]">
              {SHORT_LABELS[previewItem.id]}
            </span>
            {previewBadge && previewBadge.tone !== 'muted' && (
              <span
                className={`rounded-[3px] border px-1 py-0.5 font-mono text-[9.5px] leading-none font-black tabular-nums ${
                  previewBadge.tone === 'crimson'
                    ? 'border-[#7A2013] bg-[#D95B38] text-[#FFF8EB]'
                    : 'border-[#8A531E] bg-[#F5C358] text-[#2A1810]'
                }`}
              >
                {previewBadge.text}
              </span>
            )}
          </div>

          {/* Single GPU-Composited Gliding Golden Brass Thumb */}
          <div
            ref={thumbRef}
            aria-hidden="true"
            style={{ opacity: 0 }}
            className={`nav-dock-glide-thumb pointer-events-none absolute top-0 bottom-0 left-0 z-0 ${
              isDragging ? 'nav-dock-glide-thumb-dragging' : ''
            }`}
          >
            {/* Glowing Brass Top-Rim Notch glides locked to the thumb */}
            <span className="pointer-events-none absolute -top-[9px] left-1/2 h-[4px] w-5 -translate-x-1/2 rounded-full bg-gradient-to-r from-[#E09427] via-[#FFF0A8] to-[#E09427] shadow-[0_0_9px_rgba(255,227,138,0.9)]" />
          </div>

          {/* 6 Equal Fixed-Width Slots — Zero Layout Shift */}
          {NAV_ITEMS.map((item, idx) => {
            const isActive = activeTab === item.id;
            const isHighlighted = highlightedIndex === idx;
            const dockTab = item.id as PixelDockTab;
            const badge = getBadgeMeta(item.id, counters);
            const showPip = badge && badge.tone !== 'muted';

            return (
              <button
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                type="button"
                data-tour={`nav-${item.id}`}
                onClick={() => {
                  if (suppressClickRef.current) return;
                  onSelectTab(item.id);
                }}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                className="nav-dock-slot relative z-10 flex h-[48px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[10px] px-0.5 focus-visible:outline-2 focus-visible:outline-[#F8C954]"
              >
                <span
                  ref={(el) => {
                    iconRefs.current[idx] = el;
                  }}
                  className="relative flex items-center justify-center will-change-transform"
                >
                  <PixelDockIcon tab={dockTab} size={20} />

                  {showPip && (
                    <span
                      aria-hidden="true"
                      className={`absolute -top-1.5 -right-2.5 inline-flex h-[15px] min-w-[15px] items-center justify-center rounded-[4px] border border-[#1E1009] px-0.5 font-mono text-[8.5px] leading-none font-black tabular-nums shadow-[0_1px_0_#1A0D07] ${
                        badge.tone === 'crimson'
                          ? 'bg-[#D95B38] text-[#FFF8EB]'
                          : isHighlighted
                            ? 'bg-[#2A1810] text-[#FFE89A]'
                            : 'bg-[#F5C358] text-[#2A1810]'
                      }`}
                    >
                      {badge.text}
                    </span>
                  )}
                </span>

                <span
                  className={`max-w-full truncate text-[9.5px] leading-none tracking-[-0.015em] whitespace-nowrap transition-colors duration-150 sm:text-[10.5px] ${
                    isHighlighted
                      ? 'font-black text-[#2A1810]'
                      : 'font-semibold text-[#DEC39C]'
                  }`}
                >
                  {SHORT_LABELS[item.id]}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
