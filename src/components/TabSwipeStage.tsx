import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { TabId } from '../types';
import { PixelDockIcon, type PixelDockTab } from './PixelStudyArt';
import { NAV_ITEMS } from './Sidebar';

const SHORT_LABELS: Record<TabId, string> = {
  learn: 'Học mới',
  arena: 'Ôn tập',
  practice: 'Games',
  lexicon: 'Kho từ',
  analytics: 'Phân tích',
  settings: 'Cài đặt',
};

const SWIPE_COMMIT_PX = 68;
const SWIPE_FLICK_MIN_PX = 34;
const SWIPE_FLICK_VELOCITY = 0.45;
const EXCLUSION_SELECTOR =
  'input, textarea, select, canvas, [contenteditable="true"], [role="dialog"], [role="slider"], [data-no-tab-swipe], .cozy-flashcard-shell, .flip-scene, .vintage-review-shell, .nav-floating-capsule, .ds-seg-tray';

interface TabSwipeStageProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  disabled?: boolean;
  children: ReactNode;
}

function hasHorizontalScrollAncestor(
  target: EventTarget | null,
  boundary: HTMLElement | null,
): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== boundary) {
    if (el.scrollWidth > el.clientWidth + 4) {
      const ox = window.getComputedStyle(el).overflowX;
      if (ox === 'auto' || ox === 'scroll') return true;
    }
    el = el.parentElement;
  }
  return false;
}

function triggerThresholdHaptic() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(9);
    }
  } catch {
    // Ignore unsupported vibration APIs
  }
}

export function TabSwipeStage({
  activeTab,
  onSelectTab,
  disabled = false,
  children,
}: TabSwipeStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const prevTabRef = useRef<TabId>(activeTab);
  const settleTimerRef = useRef<number | null>(null);

  const [peekState, setPeekState] = useState<{
    side: 'left' | 'right';
    tabId: TabId;
    ready: boolean;
  } | null>(null);

  const touchRef = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    locked: 'h' | 'v' | null;
    blocked: boolean;
    crossedThreshold: boolean;
    activeIdx: number;
    targetIdx: number | null;
  } | null>(null);

  // Trigger directional entrance smoothly before first paint (single mount, zero flicker)
  useLayoutEffect(() => {
    const prev = prevTabRef.current;
    if (prev === activeTab) return;
    const prevIdx = NAV_ITEMS.findIndex((n) => n.id === prev);
    const nextIdx = NAV_ITEMS.findIndex((n) => n.id === activeTab);
    prevTabRef.current = activeTab;

    const content = contentRef.current;
    if (content && prevIdx !== -1 && nextIdx !== -1 && nextIdx !== prevIdx) {
      content.classList.remove(
        'animate-glass-enter',
        'tab-stage-enter-right',
        'tab-stage-enter-left',
      );
      // Force reflow once so rapid tab switches re-trigger smoothly
      void content.offsetWidth;
      content.classList.add(
        nextIdx > prevIdx ? 'tab-stage-enter-right' : 'tab-stage-enter-left',
      );
    }

    if (typeof window !== 'undefined' && window.scrollY > 140) {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [activeTab]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
    };
  }, []);

  // Native touch listeners for crisp horizontal swipe-to-switch-tab with zero scroll jank
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const clearInlineTransforms = () => {
      const content = contentRef.current;
      if (!content) return;
      content.style.transition = '';
      content.style.transform = '';
      content.style.opacity = '';
    };

    const onTouchStart = (e: TouchEvent) => {
      if (disabled || e.touches.length !== 1) {
        touchRef.current = null;
        return;
      }

      const target = e.target;
      const selectionText =
        typeof window !== 'undefined' ? window.getSelection()?.toString().trim() : '';

      const blocked =
        Boolean(selectionText) ||
        (target instanceof Element && Boolean(target.closest(EXCLUSION_SELECTOR))) ||
        hasHorizontalScrollAncestor(target, stage);

      const t = e.touches[0];
      const activeIdx = Math.max(
        0,
        NAV_ITEMS.findIndex((n) => n.id === prevTabRef.current),
      );

      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
        clearInlineTransforms();
      }

      touchRef.current = {
        startX: t.clientX,
        startY: t.clientY,
        lastX: t.clientX,
        lastTime: performance.now(),
        velocityX: 0,
        locked: null,
        blocked,
        crossedThreshold: false,
        activeIdx,
        targetIdx: null,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      const st = touchRef.current;
      if (!st || st.blocked || e.touches.length !== 1) return;

      const t = e.touches[0];
      const dx = t.clientX - st.startX;
      const dy = t.clientY - st.startY;

      if (st.locked === null) {
        const absX = Math.abs(dx);
        const absY = Math.abs(dy);
        if (absX < 14 && absY < 14) return;
        if (absX > absY * 1.48 && absX >= 14) {
          st.locked = 'h';
        } else if (absY >= 12) {
          st.locked = 'v';
          return;
        } else {
          return;
        }
      }

      if (st.locked !== 'h') return;

      const now = performance.now();
      const dt = Math.max(4, now - st.lastTime);
      const instantVx = (t.clientX - st.lastX) / dt;
      st.velocityX = st.velocityX * 0.45 + instantVx * 0.55;
      st.lastX = t.clientX;
      st.lastTime = now;

      const candidateIdx = st.activeIdx + (dx < 0 ? 1 : -1);
      const hasTarget = candidateIdx >= 0 && candidateIdx < NAV_ITEMS.length;
      st.targetIdx = hasTarget ? candidateIdx : null;

      const content = contentRef.current;
      if (content) {
        const absDx = Math.abs(dx);
        const sign = dx < 0 ? -1 : 1;
        const offset = hasTarget
          ? sign * Math.min(72, absDx * 0.34)
          : sign * Math.min(20, absDx * 0.14);
        const opacity = hasTarget ? Math.max(0.86, 1 - absDx / 680) : 1;

        content.style.transition = 'none';
        content.style.transform = `translate3d(${offset.toFixed(1)}px, 0, 0)`;
        content.style.opacity = opacity.toFixed(3);
      }

      if (hasTarget) {
        const ready =
          Math.abs(dx) >= SWIPE_COMMIT_PX ||
          (Math.abs(dx) >= SWIPE_FLICK_MIN_PX && Math.abs(st.velocityX) >= SWIPE_FLICK_VELOCITY);
        if (ready && !st.crossedThreshold) {
          st.crossedThreshold = true;
          triggerThresholdHaptic();
        } else if (!ready && st.crossedThreshold) {
          st.crossedThreshold = false;
        }

        const nextTabId = NAV_ITEMS[candidateIdx].id;
        setPeekState((prev) => {
          const side = dx < 0 ? 'right' : 'left';
          if (prev && prev.side === side && prev.tabId === nextTabId && prev.ready === ready) {
            return prev;
          }
          return { side, tabId: nextTabId, ready };
        });
      } else {
        setPeekState(null);
      }
    };

    const finishSwipe = (e: TouchEvent, allowCommit: boolean) => {
      const st = touchRef.current;
      touchRef.current = null;
      if (!st || st.locked !== 'h') {
        setPeekState(null);
        return;
      }

      const endX = e.changedTouches[0]?.clientX ?? st.lastX;
      const dx = endX - st.startX;
      const absDx = Math.abs(dx);
      const shouldCommit =
        allowCommit &&
        st.targetIdx !== null &&
        (absDx >= SWIPE_COMMIT_PX ||
          (absDx >= SWIPE_FLICK_MIN_PX && Math.abs(st.velocityX) >= SWIPE_FLICK_VELOCITY));

      setPeekState(null);

      if (shouldCommit && st.targetIdx !== null) {
        clearInlineTransforms();
        onSelectTab(NAV_ITEMS[st.targetIdx].id);
        return;
      }

      // Smooth spring snap-back and remove inline transform afterward
      const content = contentRef.current;
      if (content) {
        content.style.transition =
          'transform 240ms cubic-bezier(0.22, 1.18, 0.36, 1), opacity 180ms ease';
        content.style.transform = 'translate3d(0, 0, 0)';
        content.style.opacity = '1';
        settleTimerRef.current = window.setTimeout(() => {
          clearInlineTransforms();
          settleTimerRef.current = null;
        }, 250);
      }
    };

    const onTouchEnd = (e: TouchEvent) => finishSwipe(e, true);
    const onTouchCancel = (e: TouchEvent) => finishSwipe(e, false);

    stage.addEventListener('touchstart', onTouchStart, { passive: true });
    stage.addEventListener('touchmove', onTouchMove, { passive: true });
    stage.addEventListener('touchend', onTouchEnd, { passive: true });
    stage.addEventListener('touchcancel', onTouchCancel, { passive: true });

    return () => {
      stage.removeEventListener('touchstart', onTouchStart);
      stage.removeEventListener('touchmove', onTouchMove);
      stage.removeEventListener('touchend', onTouchEnd);
      stage.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [disabled, onSelectTab]);

  return (
    <div ref={stageRef} className="relative">
      {/* Floating Edge Tab Peek Indicator during horizontal swipe */}
      {peekState && (
        <div
          aria-hidden="true"
          className={`tab-swipe-peek pointer-events-none fixed top-1/2 z-40 flex items-center gap-1.5 -translate-y-1/2 ${
            peekState.side === 'left' ? 'left-3' : 'right-3'
          } ${peekState.ready ? 'tab-swipe-peek-ready' : ''}`}
        >
          {peekState.side === 'left' && (
            <ChevronLeft className="h-4 w-4 shrink-0" strokeWidth={2.8} />
          )}
          <PixelDockIcon tab={peekState.tabId as PixelDockTab} size={17} />
          <span className="text-[12px] font-black whitespace-nowrap">
            {SHORT_LABELS[peekState.tabId]}
          </span>
          {peekState.side === 'right' && (
            <ChevronRight className="h-4 w-4 shrink-0" strokeWidth={2.8} />
          )}
        </div>
      )}

      <div
        ref={contentRef}
        className="animate-glass-enter"
        onAnimationEnd={(e) => {
          if (e.target !== e.currentTarget) return;
          e.currentTarget.classList.remove(
            'tab-stage-enter-right',
            'tab-stage-enter-left',
          );
        }}
      >
        <div key={activeTab}>{children}</div>
      </div>
    </div>
  );
}
