import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Compass, Sparkles, X } from 'lucide-react';
import { isAiSavedTopic, TopicIllustration } from './TopicIcons';

export interface TopicWheelItem {
  key: string;
  cd: string;
  topic: string;
  totalCount: number;
  learnedCount: number;
  remainingNewCount: number;
  isCompleted: boolean;
}

interface TopicWheelModalProps {
  isOpen: boolean;
  topics: readonly TopicWheelItem[];
  selectedTopicKey: string;
  completedTopicsCount: number;
  stageTitle?: string;
  onSelectTopic: (topicKey: string) => void;
  onClose: () => void;
}

const NODE_RADIUS_PCT = 39.2;
const DRAG_THRESHOLD_PX = 6;
const MAX_DT_SEC = 0.032;
const COAST_FRICTION = 3.6;
const SPRING_STIFFNESS = 195;
const SPRING_DAMPING = 24;
const POINTER_STIFFNESS = 520;
const POINTER_DAMPING = 22;
const MAX_RELEASE_VEL_DEG_PER_SEC = 920;
const WHEEL_ACCUM_THRESHOLD = 34;
const WHEEL_STEP_COOLDOWN_MS = 50;

type MotionMode = 'idle' | 'drag' | 'coast' | 'spring';

function normalizeAngleDelta(delta: number): number {
  let d = delta;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function getShortNodeLabel(item: TopicWheelItem): string {
  if (isAiSavedTopic(item)) return 'AI';
  const match = item.cd.match(/(\d{1,2})/);
  if (match) return `CĐ ${match[1]}`;
  return item.cd.trim().slice(0, 5) || 'CĐ';
}

function getBadgeLabel(item: TopicWheelItem): string {
  return isAiSavedTopic(item) ? 'Tự lưu AI' : item.cd;
}

function triggerHapticTick(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(6);
    }
  } catch {
    // Ignore unsupported vibration APIs
  }
}

export function TopicWheelModal({
  isOpen,
  topics,
  selectedTopicKey,
  completedTopicsCount,
  stageTitle,
  onSelectTopic,
  onClose,
}: TopicWheelModalProps) {
  const count = topics.length;
  const stepAngle = count > 0 ? 360 / count : 360;

  const [mounted, setMounted] = useState(isOpen);
  const [closing, setClosing] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const wheelRef = useRef<HTMLDivElement | null>(null);
  const discRef = useRef<HTMLDivElement | null>(null);
  const pointerTiltElRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef<Array<HTMLDivElement | null>>([]);

  // Direct-DOM physics state (zero React re-renders per frame)
  const rotationRef = useRef(0);
  const velocityRef = useRef(0); // deg/sec
  const targetRef = useRef(0);
  const modeRef = useRef<MotionMode>('idle');
  const lastFrameTimeRef = useRef(0);
  const physicsRafRef = useRef<number | null>(null);

  // Tactile 12 o'clock brass pointer tilt spring
  const pointerTiltRef = useRef(0);
  const pointerTiltVelRef = useRef(0);

  const closeTimerRef = useRef<number | null>(null);
  const wheelAccumRef = useRef(0);
  const lastWheelStepAtRef = useRef(0);
  const lastNotchIdxRef = useRef(-1);
  const confirmedRef = useRef(false);
  const prevStepAngleRef = useRef(stepAngle);
  const prevCountRef = useRef(count);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    cx: number;
    cy: number;
    startX: number;
    startY: number;
    lastAngle: number;
    lastAngleTime: number;
    samples: Array<{ t: number; d: number }>;
    movedDist: number;
    tappedIndex: number | null;
    tappedHub: boolean;
  } | null>(null);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  // Keep refs synced for rAF loop without recreating callbacks
  prevStepAngleRef.current = stepAngle;
  prevCountRef.current = count;

  const activeTopic = topics[activeIndex] ?? topics[0] ?? null;

  const applyTransforms = useCallback((deg: number, pointerTiltDeg = pointerTiltRef.current) => {
    const discEl = discRef.current;
    if (discEl) {
      discEl.style.transform = `translate3d(0, 0, 0) rotate(${deg.toFixed(3)}deg)`;
    }

    const pointerEl = pointerTiltElRef.current;
    if (pointerEl) {
      if (Math.abs(pointerTiltDeg) < 0.02) {
        pointerEl.style.transform = 'translate3d(0, 0, 0) rotate(0deg)';
      } else {
        const dipY = Math.min(2, Math.abs(pointerTiltDeg) * 0.22);
        pointerEl.style.transform = `translate3d(0, ${dipY.toFixed(2)}px, 0) rotate(${pointerTiltDeg.toFixed(2)}deg)`;
      }
    }

    const curCount = prevCountRef.current;
    const curStep = prevStepAngleRef.current;
    if (curCount === 0) return;

    const nodes = nodeRefs.current;
    const rawIdx = Math.round(-deg / curStep);
    const closestIdx = ((rawIdx % curCount) + curCount) % curCount;
    const sigmaBase = Math.max(curStep, 28);

    for (let i = 0; i < curCount; i++) {
      const nodeEl = nodes[i];
      if (!nodeEl) continue;

      const relDeg = ((((i * curStep + deg) % 360) + 540) % 360) - 180;
      const distDeg = Math.abs(relDeg);
      const normDist = distDeg / sigmaBase;
      const proximity = Math.exp(-(normDist * normDist) * 1.45);
      const farRatio = Math.max(0, 1 - distDeg / 180);

      const scale = 0.9 + 0.07 * farRatio + 0.21 * proximity;
      const opacity = 0.76 + 0.14 * farRatio + 0.1 * proximity;

      nodeEl.style.transform = `translate3d(-50%, -50%, 0) rotate(${(-deg).toFixed(3)}deg) scale(${scale.toFixed(4)})`;
      nodeEl.style.opacity = opacity.toFixed(3);
      nodeEl.style.zIndex = i === closestIdx ? '20' : proximity > 0.18 ? '14' : '10';
    }
  }, []);

  const syncNotchIndex = useCallback(
    (deg: number, kickDir?: number) => {
      if (prevCountRef.current === 0) return;
      const raw = Math.round(-deg / prevStepAngleRef.current);
      const nextIdx = ((raw % prevCountRef.current) + prevCountRef.current) % prevCountRef.current;
      if (lastNotchIdxRef.current !== nextIdx) {
        const hadPrev = lastNotchIdxRef.current !== -1;
        lastNotchIdxRef.current = nextIdx;
        setActiveIndex(nextIdx);
        if (hadPrev) {
          triggerHapticTick();
          if (!prefersReducedMotion) {
            const dir = kickDir !== undefined && kickDir !== 0 ? Math.sign(kickDir) : 1;
            pointerTiltVelRef.current = Math.max(
              -340,
              Math.min(340, pointerTiltVelRef.current + dir * 210),
            );
          }
        }
      }
    },
    [prefersReducedMotion],
  );

  const stopPhysicsLoop = useCallback(() => {
    if (physicsRafRef.current !== null) {
      window.cancelAnimationFrame(physicsRafRef.current);
      physicsRafRef.current = null;
    }
  }, []);

  const startPhysicsLoop = useCallback(() => {
    if (physicsRafRef.current !== null) return;
    lastFrameTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(MAX_DT_SEC, Math.max(0.001, (now - lastFrameTimeRef.current) / 1000));
      lastFrameTimeRef.current = now;

      const mode = modeRef.current;
      let angle = rotationRef.current;
      let vel = velocityRef.current;
      const curStep = prevStepAngleRef.current;

      if (mode === 'coast') {
        vel *= Math.exp(-COAST_FRICTION * dt);
        angle += vel * dt;

        const handoffSpeed = Math.max(115, curStep * 2.8);
        if (Math.abs(vel) < handoffSpeed) {
          const projected = angle + vel * 0.08;
          targetRef.current = Math.round(projected / curStep) * curStep;
          modeRef.current = 'spring';
        }
      } else if (mode === 'spring') {
        const disp = angle - targetRef.current;
        const accel = -SPRING_STIFFNESS * disp - SPRING_DAMPING * vel;
        vel += accel * dt;
        angle += vel * dt;

        if (Math.abs(disp) < 0.03 && Math.abs(vel) < 0.7) {
          angle = targetRef.current;
          vel = 0;
          modeRef.current = 'idle';
        }
      }

      rotationRef.current = angle;
      velocityRef.current = vel;

      // Update tactile pointer pawl spring
      let pTilt = pointerTiltRef.current;
      let pVel = pointerTiltVelRef.current;
      if (Math.abs(pTilt) > 0.02 || Math.abs(pVel) > 0.4) {
        const pAccel = -POINTER_STIFFNESS * pTilt - POINTER_DAMPING * pVel;
        pVel += pAccel * dt;
        pTilt += pVel * dt;
        if (Math.abs(pTilt) < 0.03 && Math.abs(pVel) < 0.5) {
          pTilt = 0;
          pVel = 0;
        }
        pointerTiltRef.current = pTilt;
        pointerTiltVelRef.current = pVel;
      }

      if (mode !== 'drag') {
        syncNotchIndex(angle, vel);
      }
      applyTransforms(angle, pTilt);

      const pointerActive = Math.abs(pTilt) > 0.02 || Math.abs(pVel) > 0.4;
      const wheelActive = modeRef.current === 'coast' || modeRef.current === 'spring';

      if (wheelActive || pointerActive) {
        physicsRafRef.current = window.requestAnimationFrame(tick);
      } else {
        physicsRafRef.current = null;
      }
    };

    physicsRafRef.current = window.requestAnimationFrame(tick);
  }, [applyTransforms, syncNotchIndex]);

  const springToAngle = useCallback(
    (nextTargetDeg: number, impulseVel = 0) => {
      targetRef.current = nextTargetDeg;
      if (prefersReducedMotion || prevCountRef.current <= 1) {
        stopPhysicsLoop();
        modeRef.current = 'idle';
        rotationRef.current = nextTargetDeg;
        velocityRef.current = 0;
        pointerTiltRef.current = 0;
        pointerTiltVelRef.current = 0;
        syncNotchIndex(nextTargetDeg);
        applyTransforms(nextTargetDeg, 0);
        return;
      }
      if (impulseVel !== 0) {
        velocityRef.current += impulseVel;
      }
      modeRef.current = 'spring';
      startPhysicsLoop();
    },
    [applyTransforms, prefersReducedMotion, startPhysicsLoop, stopPhysicsLoop, syncNotchIndex],
  );

  const requestClose = useCallback(() => {
    if (closing) return;
    stopPhysicsLoop();
    modeRef.current = 'idle';
    if (prefersReducedMotion) {
      setClosing(false);
      setMounted(false);
      onClose();
      return;
    }
    setClosing(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setClosing(false);
      setMounted(false);
      onClose();
    }, 170);
  }, [closing, onClose, prefersReducedMotion, stopPhysicsLoop]);

  const confirmTopic = useCallback(
    (topicKey: string) => {
      if (confirmedRef.current) return;
      confirmedRef.current = true;
      onSelectTopic(topicKey);
      requestClose();
    },
    [onSelectTopic, requestClose],
  );

  const rotateToIndexShortest = useCallback(
    (targetIdx: number) => {
      if (count === 0) return;
      const normalizedIdx = ((targetIdx % count) + count) % count;
      const targetMod = -normalizedIdx * stepAngle;
      const delta = normalizeAngleDelta(targetMod - rotationRef.current);
      const nextDeg = rotationRef.current + delta;
      springToAngle(nextDeg);
    },
    [count, springToAngle, stepAngle],
  );

  const stepBy = useCallback(
    (direction: 1 | -1) => {
      if (count <= 1) return;
      // Preserve queued targets during rapid taps so fast clicks glide continuously
      const baseAngle =
        modeRef.current === 'spring'
          ? targetRef.current
          : Math.round(rotationRef.current / stepAngle) * stepAngle;
      const nextDeg = baseAngle - direction * stepAngle;
      const kick = Math.sign(nextDeg - rotationRef.current) * 85;
      springToAngle(nextDeg, kick);
    },
    [count, springToAngle, stepAngle],
  );

  // Sync DOM transforms immediately whenever mounted or topic list changes
  useEffect(() => {
    if (!mounted) return;
    applyTransforms(rotationRef.current, pointerTiltRef.current);
  }, [applyTransforms, count, mounted]);

  // Mount & opening silky compass astrolabe spin
  useEffect(() => {
    if (isOpen) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setClosing(false);
      confirmedRef.current = false;
      setMounted(true);

      const initialIdx = Math.max(
        0,
        topics.findIndex((t) => t.key === selectedTopicKey),
      );
      const targetDeg = -initialIdx * stepAngle;
      lastNotchIdxRef.current = initialIdx;
      setActiveIndex(initialIdx);
      targetRef.current = targetDeg;
      velocityRef.current = 0;
      pointerTiltRef.current = 0;
      pointerTiltVelRef.current = 0;

      if (prefersReducedMotion || count <= 1) {
        rotationRef.current = targetDeg;
        modeRef.current = 'idle';
        applyTransforms(targetDeg, 0);
      } else {
        const startDeg = targetDeg - 36;
        rotationRef.current = startDeg;
        velocityRef.current = 90;
        modeRef.current = 'spring';
        window.requestAnimationFrame(() => {
          applyTransforms(startDeg, 0);
          startPhysicsLoop();
        });
      }
    } else if (mounted && !closing) {
      stopPhysicsLoop();
      setMounted(false);
    }
    // Only trigger opening sequence when isOpen changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Cleanup timers & RAFs on unmount
  useEffect(() => {
    return () => {
      stopPhysicsLoop();
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, [stopPhysicsLoop]);

  // Lock body scroll while open
  useEffect(() => {
    if (!mounted) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mounted]);

  // Keyboard navigation: ArrowLeft, ArrowRight, Enter, Escape
  useEffect(() => {
    if (!mounted) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        requestClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepBy(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepBy(1);
      } else if (e.key === 'Enter' && activeTopic) {
        const target = e.target as HTMLElement | null;
        if (target && target.closest('button')) return;
        e.preventDefault();
        confirmTopic(activeTopic.key);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTopic, confirmTopic, mounted, requestClose, stepBy]);

  // Pointer Events drag rotation with zero-rerender direct DOM tracking & velocity ring buffer
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (count === 0 || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const wheelEl = wheelRef.current;
    if (!wheelEl) return;

    stopPhysicsLoop();
    modeRef.current = 'drag';
    velocityRef.current = 0;

    const target = e.target as HTMLElement | null;
    const nodeBtn = target?.closest<HTMLElement>('[data-wheel-index]');
    const tappedIndex = nodeBtn ? Number(nodeBtn.dataset.wheelIndex) : null;
    const tappedHub = Boolean(target?.closest('[data-wheel-hub="true"]'));

    const rect = wheelEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const startAngle = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
    const now = performance.now();

    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      cx,
      cy,
      startX: e.clientX,
      startY: e.clientY,
      lastAngle: startAngle,
      lastAngleTime: now,
      samples: [],
      movedDist: 0,
      tappedIndex: tappedIndex !== null && Number.isFinite(tappedIndex) ? tappedIndex : null,
      tappedHub,
    };

    try {
      wheelEl.setPointerCapture(e.pointerId);
    } catch {
      // Safe ignore if browser rejects capture
    }
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || !d.active || d.pointerId !== e.pointerId) return;

    const totalDx = e.clientX - d.startX;
    const totalDy = e.clientY - d.startY;
    const dist = Math.hypot(totalDx, totalDy);
    if (dist > d.movedDist) d.movedDist = dist;

    if (d.movedDist <= 2) return;

    const now = performance.now();
    const angle = (Math.atan2(e.clientY - d.cy, e.clientX - d.cx) * 180) / Math.PI;
    const stepDelta = normalizeAngleDelta(angle - d.lastAngle);

    d.lastAngle = angle;
    d.lastAngleTime = now;

    // Keep recent 100ms window for silky fling velocity estimation
    d.samples.push({ t: now, d: stepDelta });
    while (d.samples.length > 10 || (d.samples.length > 1 && now - d.samples[0].t > 100)) {
      d.samples.shift();
    }

    const nextDeg = rotationRef.current + stepDelta;
    rotationRef.current = nextDeg;

    syncNotchIndex(nextDeg, stepDelta);
    // Subtle drag follow-through on pointer tilt
    pointerTiltRef.current = Math.max(-7, Math.min(7, pointerTiltRef.current * 0.72 + stepDelta * 0.42));
    applyTransforms(nextDeg, pointerTiltRef.current);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || !d.active || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setIsDragging(false);

    try {
      wheelRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Safe ignore
    }

    // Distinguish tap vs drag
    if (d.movedDist <= DRAG_THRESHOLD_PX) {
      modeRef.current = 'idle';
      if (d.tappedHub && activeTopic) {
        confirmTopic(activeTopic.key);
        return;
      }
      if (d.tappedIndex !== null) {
        const tappedTopic = topics[d.tappedIndex];
        if (!tappedTopic) return;
        if (d.tappedIndex === activeIndex) {
          confirmTopic(tappedTopic.key);
        } else {
          rotateToIndexShortest(d.tappedIndex);
        }
        return;
      }
      const snapped = Math.round(rotationRef.current / stepAngle) * stepAngle;
      springToAngle(snapped);
      return;
    }

    // Estimate release angular velocity (deg/sec) — zero out if finger paused before lifting
    const now = performance.now();
    let releaseVel = 0;
    if (now - d.lastAngleTime < 90 && d.samples.length >= 2) {
      const oldest = d.samples[0];
      const elapsedSec = Math.max(0.012, (d.lastAngleTime - oldest.t) / 1000);
      let sumDeg = 0;
      for (let i = 1; i < d.samples.length; i++) sumDeg += d.samples[i].d;
      releaseVel = Math.max(
        -MAX_RELEASE_VEL_DEG_PER_SEC,
        Math.min(MAX_RELEASE_VEL_DEG_PER_SEC, sumDeg / elapsedSec),
      );
    }

    if (prefersReducedMotion) {
      const snapped = Math.round(rotationRef.current / stepAngle) * stepAngle;
      springToAngle(snapped);
      return;
    }

    velocityRef.current = releaseVel;
    const minCoastSpeed = Math.max(130, stepAngle * 3.1);
    if (Math.abs(releaseVel) >= minCoastSpeed) {
      modeRef.current = 'coast';
      startPhysicsLoop();
    } else {
      const snapped =
        Math.round((rotationRef.current + releaseVel * 0.06) / stepAngle) * stepAngle;
      springToAngle(snapped);
    }
  };

  // Smooth accumulated mouse-wheel & trackpad rotation
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (count <= 1) return;
    const dominant = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(dominant) < 2) return;

    const now = performance.now();
    if (now - lastWheelStepAtRef.current < WHEEL_STEP_COOLDOWN_MS) return;

    wheelAccumRef.current += dominant;
    if (Math.abs(wheelAccumRef.current) >= WHEEL_ACCUM_THRESHOLD) {
      const dir: 1 | -1 = wheelAccumRef.current > 0 ? 1 : -1;
      wheelAccumRef.current = 0;
      lastWheelStepAtRef.current = now;
      stepBy(dir);
    }
  };

  // Decorative brass compass tick marks (36 fine ticks + 12 major ticks)
  const tickMarks = useMemo(() => {
    const marks: Array<{ angle: number; major: boolean }> = [];
    for (let i = 0; i < 36; i++) {
      marks.push({ angle: i * 10, major: i % 3 === 0 });
    }
    return marks;
  }, []);

  if (!mounted || topics.length === 0 || !activeTopic) return null;

  const isActiveAi = isAiSavedTopic(activeTopic);
  const activePct =
    activeTopic.totalCount > 0
      ? Math.round((activeTopic.learnedCount / activeTopic.totalCount) * 100)
      : 100;
  const activeDisplayPct =
    activeTopic.learnedCount > 0 ? Math.max(activePct, 4) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="topic-wheel-modal-title"
      data-state={closing ? 'closing' : 'open'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
      className="topic-wheel-backdrop fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5"
    >
      <div
        data-state={closing ? 'closing' : 'open'}
        className="topic-wheel-modal-shell flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden"
      >
        {/* Top Wood & Brass Header */}
        <header className="flex items-center justify-between gap-2 border-b-2 border-[#22120B] bg-gradient-to-b from-[#5A3926] to-[#3B2418] px-4 py-3 sm:px-5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border-2 border-[#22120B] bg-gradient-to-b from-[#FBE08C] to-[#C98524] text-[#2C1A0E] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_2px_0_#1D0F09]">
              <Compass className="h-4.5 w-4.5" />
            </span>
            <h2
              id="topic-wheel-modal-title"
              className="text-sm font-black tracking-wide text-[#FFE9B3] uppercase drop-shadow-[0_2px_0_#1B0E08] sm:text-base"
            >
              Chọn chủ đề học
            </h2>
            <span className="pixel-badge !border-[#22120B] !bg-[#2A1810] !text-[#F6D383] !shadow-none tabular-nums">
              {completedTopicsCount}/{topics.length} hoàn thành
            </span>
          </div>

          <button
            type="button"
            onClick={requestClose}
            aria-label="Đóng vòng xoay chủ đề"
            className="pixel-btn-cream flex h-9 w-9 shrink-0 items-center justify-center p-0"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </header>

        {/* Responsive Main Body: Vertical Stack (mobile) / 2-Col (md+) */}
        <div className="flex flex-1 flex-col items-center gap-4 overflow-y-auto px-3 py-4 sm:px-5 sm:py-5 md:flex-row md:items-center md:gap-6">
          {/* Left / Top Column: Interactive Radial Compass Wheel */}
          <div className="flex shrink-0 flex-col items-center">
            <div className="relative pt-3">
              {/* 12 o'clock Glowing Pixel Brass Pointer */}
              <div
                aria-hidden="true"
                className="compass-wheel-pointer pointer-events-none absolute top-0 left-1/2 z-30 -translate-x-1/2"
              >
                <div ref={pointerTiltElRef} className="origin-top will-change-transform">
                  <svg
                    viewBox="0 0 28 24"
                    shapeRendering="crispEdges"
                    className="h-6 w-7"
                  >
                    {/* Pixel triangle outline */}
                    <rect x="0" y="0" width="28" height="4" fill="#2A1810" />
                    <rect x="2" y="4" width="24" height="4" fill="#2A1810" />
                    <rect x="6" y="8" width="16" height="4" fill="#2A1810" />
                    <rect x="10" y="12" width="8" height="4" fill="#2A1810" />
                    <rect x="12" y="16" width="4" height="4" fill="#2A1810" />
                    {/* Inner glowing brass core */}
                    <rect x="4" y="2" width="20" height="4" fill="#FFF0A8" />
                    <rect x="6" y="6" width="16" height="4" fill="#F5BE42" />
                    <rect x="10" y="10" width="8" height="4" fill="#E09427" />
                    <rect x="12" y="14" width="4" height="2" fill="#FFF5C8" />
                  </svg>
                </div>
              </div>

              {/* Wheel Outer Frame (280px mobile -> 340px tablet/laptop) */}
              <div
                ref={wheelRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
                onWheel={handleWheel}
                role="listbox"
                aria-label="Vòng xoay chọn chủ đề"
                className={`compass-wheel-outer relative h-[282px] w-[282px] touch-none select-none sm:h-[312px] sm:w-[312px] md:h-[344px] md:w-[344px] ${
                  isDragging ? 'cursor-grabbing' : 'cursor-grab'
                }`}
              >
                {/* Soft Warm Highlight Pool under 12 o'clock Pointer */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-1/2 z-[1] h-28 w-28 -translate-x-1/2 rounded-full bg-[radial-gradient(circle_at_50%_20%,rgba(255,222,122,0.45)_0%,rgba(242,184,75,0.14)_48%,transparent_76%)]"
                />

                {/* Brass Double Rim & Pixel Degree Tick Marks SVG */}
                <svg
                  viewBox="0 0 200 200"
                  aria-hidden="true"
                  shapeRendering="crispEdges"
                  className="pointer-events-none absolute inset-0 z-[2] h-full w-full"
                >
                  <circle
                    cx="100"
                    cy="100"
                    r="95"
                    fill="none"
                    stroke="#D9A64C"
                    strokeWidth="1.2"
                    strokeOpacity="0.6"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r="58"
                    fill="none"
                    stroke="#C99342"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                    strokeOpacity="0.55"
                  />
                  {tickMarks.map(({ angle, major }) => (
                    <g key={angle} transform={`rotate(${angle} 100 100)`}>
                      <rect
                        x={major ? 98.8 : 99.3}
                        y={major ? 3.5 : 5}
                        width={major ? 2.4 : 1.4}
                        height={major ? 6.5 : 3.6}
                        fill={major ? '#FFE38A' : '#B98A46'}
                        opacity={major ? 0.92 : 0.6}
                      />
                    </g>
                  ))}
                </svg>

                {/* Rotating Disc Containing All Topic Nodes */}
                <div
                  ref={discRef}
                  className="wheel-disc-gpu absolute inset-0 z-10"
                >
                  {topics.map((item, idx) => {
                    const baseAngleDeg = -90 + idx * stepAngle;
                    const rad = (baseAngleDeg * Math.PI) / 180;
                    const leftPct = 50 + NODE_RADIUS_PCT * Math.cos(rad);
                    const topPct = 50 + NODE_RADIUS_PCT * Math.sin(rad);
                    const isNodeActive = idx === activeIndex;
                    const isAi = isAiSavedTopic(item);

                    return (
                      <div
                        key={item.key}
                        ref={(el) => {
                          nodeRefs.current[idx] = el;
                        }}
                        data-wheel-index={idx}
                        role="option"
                        aria-selected={isNodeActive}
                        aria-label={`${getBadgeLabel(item)}: ${item.topic}`}
                        className={`compass-node-btn absolute flex h-[50px] w-[46px] flex-col items-center justify-center p-0.5 sm:h-[54px] sm:w-[50px] md:h-[58px] md:w-[54px] ${
                          isNodeActive
                            ? 'compass-node-btn-active'
                            : item.isCompleted
                              ? 'compass-node-btn-done'
                              : isAi
                                ? 'compass-node-btn-ai'
                                : ''
                        }`}
                        style={{
                          left: `${leftPct}%`,
                          top: `${topPct}%`,
                        }}
                      >
                        {item.isCompleted && (
                          <span
                            aria-hidden="true"
                            className="absolute -top-1 -right-1 h-3 w-3 rounded-[2px] border border-[#1E1009] bg-[#39D353] shadow-[0_1px_0_#1E1009]"
                          />
                        )}
                        {isAi && !item.isCompleted && (
                          <Sparkles
                            aria-hidden="true"
                            className="absolute -top-1 -right-1 h-3 w-3 text-[#FFE48A] drop-shadow-[0_1px_1px_#2A1810]"
                          />
                        )}
                        <TopicIllustration
                          cd={item.cd}
                          topic={item.topic}
                          keyId={item.key}
                          className="h-7 w-7 shrink-0 sm:h-7.5 sm:w-7.5 md:h-8 md:w-8"
                        />
                        <span
                          className={`mt-0.5 max-w-full truncate text-[9.5px] leading-none font-extrabold tracking-tight tabular-nums md:text-[10px] ${
                            isNodeActive ? 'text-[#2C1A0E]' : 'text-[#4D331E]'
                          }`}
                        >
                          {getShortNodeLabel(item)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Center Hub: Clickable Parchment Disc showing Active Topic Icon & Count */}
                <button
                  type="button"
                  data-wheel-hub="true"
                  onClick={() => confirmTopic(activeTopic.key)}
                  aria-label={`Chọn nhanh ${getBadgeLabel(activeTopic)}: ${activeTopic.topic}`}
                  style={{ left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}
                  className="compass-hub-btn absolute z-20 flex h-[108px] w-[108px] flex-col items-center justify-center p-2 text-center sm:h-[118px] sm:w-[118px] md:h-[128px] md:w-[128px]"
                >
                  <div
                    key={activeTopic.key}
                    className="wheel-hub-swap flex flex-col items-center justify-center"
                  >
                    <TopicIllustration
                      cd={activeTopic.cd}
                      topic={activeTopic.topic}
                      keyId={activeTopic.key}
                      className="h-11 w-11 shrink-0 sm:h-12 sm:w-12 md:h-14 md:w-14"
                    />
                    <span className="mt-0.5 text-[11px] leading-tight font-black text-[#2C1A0E]">
                      {getShortNodeLabel(activeTopic)}
                    </span>
                    <span
                      className={`font-mono text-[10.5px] leading-tight font-extrabold tabular-nums ${
                        activeTopic.isCompleted ? 'text-[#2E5D1A]' : 'text-[#9E4F19]'
                      }`}
                    >
                      {activeTopic.isCompleted
                        ? 'Xong ✓'
                        : `+${activeTopic.remainingNewCount} từ`}
                    </span>
                  </div>
                </button>
              </div>
            </div>

            <p className="mt-3 text-center text-[11px] font-semibold text-[#DEC39C]">
              Kéo xoay · Lăn chuột · Phím ← → · Chạm tâm để chọn nhanh
            </p>
          </div>

          {/* Right / Bottom Column: Aged Parchment Preview Card */}
          <div className="flex w-full min-w-0 flex-1 flex-col gap-3">
            <article className="vintage-parchment-card p-4 sm:p-5">
              <div
                key={activeTopic.key}
                className="topic-wheel-preview-swap space-y-3"
              >
                {/* Badges Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`pixel-badge ${
                        isActiveAi
                          ? '!border-[#B87D18] !bg-[#F3DC9B] !text-[#5B3611]'
                          : activeTopic.isCompleted
                            ? '!border-[#355A2B] !bg-[#DCE7C9] !text-[#2F4816]'
                            : '!border-[#965C22] !bg-[#FBE7B5] !text-[#4B2B11]'
                      }`}
                    >
                      {getBadgeLabel(activeTopic)}
                    </span>
                    {activeTopic.key === selectedTopicKey && (
                      <span className="pixel-badge !border-[#8A531E] !bg-[#EFE0C0] !text-[#5B3314]">
                        Đang học
                      </span>
                    )}
                    {stageTitle && (
                      <span className="text-[11px] font-semibold text-[#7A593C]">
                        {stageTitle}
                      </span>
                    )}
                  </div>

                  <span
                    className={`font-mono text-sm font-black tabular-nums ${
                      activeTopic.isCompleted
                        ? 'text-[#2E5D1A]'
                        : isActiveAi
                          ? 'text-[#9A6012]'
                          : 'text-[#A04F14]'
                    }`}
                  >
                    {activeTopic.isCompleted
                      ? 'Xong ✓'
                      : `+${activeTopic.remainingNewCount} từ mới`}
                  </span>
                </div>

                {/* Full Readable Topic Title (never truncated) */}
                <div className="flex items-start gap-3">
                  <div
                    className={`hidden h-14 w-14 shrink-0 items-center justify-center rounded-[4px] border-2 sm:flex ${
                      isActiveAi
                        ? 'border-[#C98A22] bg-[#FBF0CB]'
                        : 'border-[#8A531E] bg-[#F4E6C8]'
                    }`}
                  >
                    <TopicIllustration
                      cd={activeTopic.cd}
                      topic={activeTopic.topic}
                      keyId={activeTopic.key}
                      className="h-11 w-11"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[16px] leading-snug font-extrabold text-[#2B1B12] sm:text-[18px]">
                      {activeTopic.topic}
                    </h3>
                    <p className="mt-1 font-mono text-xs font-semibold text-[#6E5038] tabular-nums">
                      Đã học {activeTopic.learnedCount.toLocaleString('vi-VN')}/
                      {activeTopic.totalCount.toLocaleString('vi-VN')} từ ({activePct}%)
                    </p>
                  </div>
                </div>

                {/* Segmented Pixel Progress Track */}
                <div className="vintage-fader-bar !h-3.5">
                  <div
                    className={
                      activeTopic.isCompleted
                        ? 'cozy-progress-fill-done'
                        : isActiveAi
                          ? 'cozy-progress-fill-gold'
                          : 'vintage-fader-fill'
                    }
                    style={{
                      width: `${activeDisplayPct}%`,
                      ...(activeTopic.isCompleted || isActiveAi
                        ? { position: 'relative' }
                        : { right: activeDisplayPct >= 99 ? '2px' : undefined }),
                    }}
                  />
                </div>
              </div>

              {/* Step & Primary CTA Controls */}
              <div className="mt-4 flex flex-col gap-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => stepBy(-1)}
                    className="pixel-btn-cream px-3 py-2 text-xs font-bold whitespace-nowrap"
                  >
                    <ChevronLeft className="h-4 w-4 shrink-0" />
                    <span>Trước</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => stepBy(1)}
                    className="pixel-btn-cream px-3 py-2 text-xs font-bold whitespace-nowrap"
                  >
                    <span>Sau</span>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => confirmTopic(activeTopic.key)}
                  className="pixel-btn-gold w-full px-4 py-3 text-sm font-extrabold"
                >
                  <Compass className="h-4 w-4 shrink-0" />
                  <span>Học chủ đề này</span>
                </button>
              </div>
            </article>
          </div>
        </div>
      </div>
    </div>
  );
}
