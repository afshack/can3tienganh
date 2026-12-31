import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Flame, Shield, Swords, X } from 'lucide-react';
import type {
  XianxiaBossCategory,
  XianxiaBossConfig,
  XianxiaBossId,
  XianxiaBossRecordsMap,
} from '../engine/xianxiaBosses';
import { BOSS_INK_PALETTE, BossInkEmblem } from './XianxiaVintageArt';

interface BossWheelModalProps {
  isOpen: boolean;
  bosses: readonly XianxiaBossConfig[];
  selectedBossId: XianxiaBossId;
  bossRecords: XianxiaBossRecordsMap;
  duelFormat?: 'standard' | 'endless';
  endlessPoolCount?: number;
  onSelectBoss: (boss: XianxiaBossConfig) => void;
  onClose: () => void;
}

const NODE_RADIUS_PCT = 38.2;
const DRAG_THRESHOLD_PX = 6;
const MAX_DT_SEC = 0.032;
const COAST_FRICTION = 3.5;
const SPRING_STIFFNESS = 190;
const SPRING_DAMPING = 23.5;
const POINTER_STIFFNESS = 520;
const POINTER_DAMPING = 22;
const MAX_RELEASE_VEL_DEG_PER_SEC = 960;
const WHEEL_ACCUM_THRESHOLD = 34;
const WHEEL_STEP_COOLDOWN_MS = 50;

type MotionMode = 'idle' | 'drag' | 'coast' | 'spring';

const SHORT_REALM_LABELS: Record<XianxiaBossId, string> = {
  outer_disciple: 'Luyện Khí',
  steward: 'Trúc Cơ',
  core_disciple: 'Kim Đan',
  elder: 'Nguyên Anh',
  demon_lord: 'Hóa Thần',
  heavenly_tribulation: 'Độ Kiếp',
  giant_ape: 'Yêu Vương',
  nine_tailed_fox: 'Thiên Hồ',
  azure_dragon: 'Thần Thú',
  sun_wukong: 'Đại Thánh',
  atomic_kaiju: 'Hủy Diệt',
};

function normalizeAngleDelta(delta: number): number {
  let d = delta;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function isSupremeBossConfig(boss: XianxiaBossConfig): boolean {
  return (
    boss.order === 6 ||
    boss.order === 11 ||
    boss.id === 'heavenly_tribulation' ||
    boss.id === 'atomic_kaiju'
  );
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

export function BossWheelModal({
  isOpen,
  bosses,
  selectedBossId,
  bossRecords,
  duelFormat = 'standard',
  endlessPoolCount = 0,
  onSelectBoss,
  onClose,
}: BossWheelModalProps) {
  const [mounted, setMounted] = useState(isOpen);
  const [closing, setClosing] = useState(false);
  const [branch, setBranch] = useState<XianxiaBossCategory>('cultivator');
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

  const branchCounts = useMemo(() => {
    let cultivator = 0;
    let beast = 0;
    for (const b of bosses) {
      if (b.category === 'cultivator') cultivator += 1;
      else beast += 1;
    }
    return { cultivator, beast };
  }, [bosses]);

  const branchBosses = useMemo(
    () => bosses.filter((b) => b.category === branch),
    [bosses, branch],
  );

  const count = branchBosses.length;
  const stepAngle = count > 0 ? 360 / count : 360;

  const prevStepAngleRef = useRef(stepAngle);
  const prevCountRef = useRef(count);
  prevStepAngleRef.current = stepAngle;
  prevCountRef.current = count;

  const activeBoss = branchBosses[activeIndex] ?? branchBosses[0] ?? null;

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
    const sigmaBase = Math.max(curStep, 40);

    for (let i = 0; i < curCount; i++) {
      const nodeEl = nodes[i];
      if (!nodeEl) continue;

      const relDeg = ((((i * curStep + deg) % 360) + 540) % 360) - 180;
      const distDeg = Math.abs(relDeg);
      const normDist = distDeg / sigmaBase;
      const proximity = Math.exp(-(normDist * normDist) * 1.45);
      const farRatio = Math.max(0, 1 - distDeg / 180);

      const scale = 0.88 + 0.07 * farRatio + 0.25 * proximity;
      const opacity = 0.74 + 0.14 * farRatio + 0.12 * proximity;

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
              Math.min(340, pointerTiltVelRef.current + dir * 220),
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

        const handoffSpeed = Math.max(125, curStep * 2.5);
        if (Math.abs(vel) < handoffSpeed) {
          const projected = angle + vel * 0.085;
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

  const runIntroSpinToIndex = useCallback(
    (targetIdx: number, listLen: number) => {
      stopPhysicsLoop();
      const safeStep = listLen > 0 ? 360 / listLen : 360;
      prevCountRef.current = listLen;
      prevStepAngleRef.current = safeStep;
      const targetDeg = -targetIdx * safeStep;
      lastNotchIdxRef.current = targetIdx;
      setActiveIndex(targetIdx);
      targetRef.current = targetDeg;
      velocityRef.current = 0;
      pointerTiltRef.current = 0;
      pointerTiltVelRef.current = 0;

      if (prefersReducedMotion || listLen <= 1) {
        rotationRef.current = targetDeg;
        modeRef.current = 'idle';
        window.requestAnimationFrame(() => applyTransforms(targetDeg, 0));
        return;
      }

      const startDeg = targetDeg - 38;
      rotationRef.current = startDeg;
      velocityRef.current = 110;
      modeRef.current = 'spring';
      window.requestAnimationFrame(() => {
        applyTransforms(startDeg, 0);
        startPhysicsLoop();
      });
    },
    [applyTransforms, prefersReducedMotion, startPhysicsLoop, stopPhysicsLoop],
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
    }, 165);
  }, [closing, onClose, prefersReducedMotion, stopPhysicsLoop]);

  const confirmBoss = useCallback(
    (boss: XianxiaBossConfig) => {
      if (confirmedRef.current) return;
      confirmedRef.current = true;
      onSelectBoss(boss);
      requestClose();
    },
    [onSelectBoss, requestClose],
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
      const baseAngle =
        modeRef.current === 'spring'
          ? targetRef.current
          : Math.round(rotationRef.current / stepAngle) * stepAngle;
      const nextDeg = baseAngle - direction * stepAngle;
      const kick = Math.sign(nextDeg - rotationRef.current) * 95;
      springToAngle(nextDeg, kick);
    },
    [count, springToAngle, stepAngle],
  );

  const handleSwitchBranch = useCallback(
    (nextBranch: XianxiaBossCategory) => {
      if (nextBranch === branch) return;
      dragRef.current = null;
      setIsDragging(false);
      nodeRefs.current = [];
      setBranch(nextBranch);
      const nextList = bosses.filter((b) => b.category === nextBranch);
      const foundIdx = nextList.findIndex((b) => b.id === selectedBossId);
      const targetIdx = foundIdx >= 0 ? foundIdx : 0;
      runIntroSpinToIndex(targetIdx, nextList.length);
    },
    [bosses, branch, runIntroSpinToIndex, selectedBossId],
  );

  // Ensure DOM transforms stay phase-locked when branch list or mount state updates
  useEffect(() => {
    if (!mounted) return;
    applyTransforms(rotationRef.current, pointerTiltRef.current);
  }, [applyTransforms, branchBosses, mounted]);

  // Mount & opening silky spin
  useEffect(() => {
    if (isOpen) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setClosing(false);
      confirmedRef.current = false;
      nodeRefs.current = [];
      setMounted(true);

      const currentBoss = bosses.find((b) => b.id === selectedBossId) ?? bosses[0];
      const initialBranch: XianxiaBossCategory = currentBoss?.category ?? 'cultivator';
      setBranch(initialBranch);

      const initialList = bosses.filter((b) => b.category === initialBranch);
      const initialIdx = Math.max(
        0,
        initialList.findIndex((b) => b.id === selectedBossId),
      );
      runIntroSpinToIndex(initialIdx, initialList.length);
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
      } else if (e.key === 'Enter' && activeBoss) {
        const target = e.target as HTMLElement | null;
        if (target && target.closest('button')) return;
        e.preventDefault();
        confirmBoss(activeBoss);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeBoss, confirmBoss, mounted, requestClose, stepBy]);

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

    d.samples.push({ t: now, d: stepDelta });
    while (d.samples.length > 10 || (d.samples.length > 1 && now - d.samples[0].t > 100)) {
      d.samples.shift();
    }

    const nextDeg = rotationRef.current + stepDelta;
    rotationRef.current = nextDeg;

    syncNotchIndex(nextDeg, stepDelta);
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

    if (d.movedDist <= DRAG_THRESHOLD_PX) {
      modeRef.current = 'idle';
      if (d.tappedHub && activeBoss) {
        confirmBoss(activeBoss);
        return;
      }
      if (d.tappedIndex !== null) {
        const tappedBoss = branchBosses[d.tappedIndex];
        if (!tappedBoss) return;
        if (d.tappedIndex === activeIndex) {
          confirmBoss(tappedBoss);
        } else {
          rotateToIndexShortest(d.tappedIndex);
        }
        return;
      }
      const snapped = Math.round(rotationRef.current / stepAngle) * stepAngle;
      springToAngle(snapped);
      return;
    }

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
    const minCoastSpeed = Math.max(140, stepAngle * 2.8);
    if (Math.abs(releaseVel) >= minCoastSpeed) {
      modeRef.current = 'coast';
      startPhysicsLoop();
    } else {
      const snapped =
        Math.round((rotationRef.current + releaseVel * 0.065) / stepAngle) * stepAngle;
      springToAngle(snapped);
    }
  };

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

  const tickMarks = useMemo(() => {
    const marks: Array<{ angle: number; major: boolean }> = [];
    for (let i = 0; i < 36; i++) {
      marks.push({ angle: i * 10, major: i % 3 === 0 });
    }
    return marks;
  }, []);

  const defeatedTotal = useMemo(
    () => bosses.filter((b) => bossRecords[b.id]?.defeated).length,
    [bosses, bossRecords],
  );

  if (!mounted || !activeBoss || typeof document === 'undefined') return null;

  const activeRecord = bossRecords[activeBoss.id];
  const isActiveDefeated = Boolean(activeRecord?.defeated);
  const isActiveSupreme = isSupremeBossConfig(activeBoss);
  const isCurrentSelected = activeBoss.id === selectedBossId;
  const activeInkColor = BOSS_INK_PALETTE[activeBoss.id];
  const isEndless = duelFormat === 'endless';
  const displayHp =
    isEndless && endlessPoolCount > 0 ? endlessPoolCount : activeBoss.maxBotHp;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="boss-wheel-modal-title"
      data-state={closing ? 'closing' : 'open'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
      className="boss-wheel-backdrop fixed inset-0 z-[10000] flex items-center justify-center p-2.5 sm:p-4"
    >
      <div
        data-state={closing ? 'closing' : 'open'}
        className="boss-wheel-modal-shell flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden"
      >
        {/* Top Wood & Brass Header */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#22120B] bg-gradient-to-b from-[#5A3926] to-[#3B2418] px-3.5 py-2.5 sm:px-5 sm:py-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border-2 border-[#22120B] bg-gradient-to-b from-[#FBE08C] to-[#C98524] text-[#2C1A0E] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_2px_0_#1D0F09]">
              <Swords className="h-4.5 w-4.5" />
            </span>
            <h2
              id="boss-wheel-modal-title"
              className="text-sm font-black tracking-wide text-[#FFE9B3] uppercase drop-shadow-[0_2px_0_#1B0E08] sm:text-base"
            >
              Chọn Boss ({bosses.length} cấp)
            </h2>
            <span className="pixel-badge !border-[#22120B] !bg-[#2A1810] !text-[#F6D383] !shadow-none tabular-nums">
              {defeatedTotal}/{bosses.length} đã hạ
            </span>
          </div>

          <button
            type="button"
            onClick={requestClose}
            aria-label="Đóng vòng xoay Boss"
            className="pixel-btn-cream flex h-9 w-9 shrink-0 items-center justify-center p-0"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </header>

        {/* 2-Branch Segmented Switcher */}
        <div className="border-b-2 border-[#22120B] bg-[#341F14] px-3 py-2 sm:px-5">
          <div className="pixel-segmented !grid w-full grid-cols-2 !gap-1 !p-1">
            <button
              type="button"
              onClick={() => handleSwitchBranch('cultivator')}
              aria-pressed={branch === 'cultivator'}
              className={`px-2 py-1.5 text-[11.5px] font-bold whitespace-nowrap sm:text-[12.5px] ${
                branch === 'cultivator' ? 'pixel-btn-gold' : 'pixel-segmented-item'
              }`}
            >
              Tu Sĩ &amp; Thiên Kiếp ({branchCounts.cultivator})
            </button>
            <button
              type="button"
              onClick={() => handleSwitchBranch('beast')}
              aria-pressed={branch === 'beast'}
              className={`px-2 py-1.5 text-[11.5px] font-bold whitespace-nowrap sm:text-[12.5px] ${
                branch === 'beast' ? 'pixel-btn-gold' : 'pixel-segmented-item'
              }`}
            >
              Thần Thú &amp; Cự Thú ({branchCounts.beast})
            </button>
          </div>
        </div>

        {/* Responsive Main Body: Stacked on portrait mobile / 2-Col on md+ */}
        <div className="flex flex-1 flex-col items-center gap-3.5 overflow-y-auto px-3 py-3.5 sm:px-5 sm:py-4 md:flex-row md:items-center md:gap-5">
          {/* Left / Top: Interactive Radial Boss Wheel */}
          <div className="flex shrink-0 flex-col items-center">
            <div className="relative pt-3">
              {/* 12 o'clock Glowing Pixel Brass Pointer */}
              <div
                aria-hidden="true"
                className="boss-wheel-pointer pointer-events-none absolute top-0 left-1/2 z-30 -translate-x-1/2"
              >
                <div ref={pointerTiltElRef} className="origin-top will-change-transform">
                  <svg viewBox="0 0 28 24" shapeRendering="crispEdges" className="h-6 w-7">
                    <rect x="0" y="0" width="28" height="4" fill="#2A1810" />
                    <rect x="2" y="4" width="24" height="4" fill="#2A1810" />
                    <rect x="6" y="8" width="16" height="4" fill="#2A1810" />
                    <rect x="10" y="12" width="8" height="4" fill="#2A1810" />
                    <rect x="12" y="16" width="4" height="4" fill="#2A1810" />
                    <rect x="4" y="2" width="20" height="4" fill="#FFF0A8" />
                    <rect x="6" y="6" width="16" height="4" fill="#F5BE42" />
                    <rect x="10" y="10" width="8" height="4" fill="#E09427" />
                    <rect x="12" y="14" width="4" height="2" fill="#FFF5C8" />
                  </svg>
                </div>
              </div>

              {/* Wheel Outer Frame */}
              <div
                ref={wheelRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
                onWheel={handleWheel}
                role="listbox"
                aria-label="Vòng xoay chọn Boss"
                className={`boss-wheel-outer relative h-[272px] w-[272px] touch-none select-none sm:h-[304px] sm:w-[304px] md:h-[336px] md:w-[336px] ${
                  isDragging ? 'cursor-grabbing' : 'cursor-grab'
                }`}
              >
                {/* Highlight pool under pointer */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-1/2 z-[1] h-28 w-28 -translate-x-1/2 rounded-full bg-[radial-gradient(circle_at_50%_20%,rgba(255,222,122,0.48)_0%,rgba(242,166,65,0.16)_48%,transparent_76%)]"
                />

                {/* Double Brass Rim & Pixel Degree Ticks */}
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
                    strokeOpacity="0.62"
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

                {/* Rotating Boss Nodes Disc */}
                <div
                  ref={discRef}
                  className="wheel-disc-gpu absolute inset-0 z-10"
                >
                  {branchBosses.map((boss, idx) => {
                    const baseAngleDeg = -90 + idx * stepAngle;
                    const rad = (baseAngleDeg * Math.PI) / 180;
                    const leftPct = 50 + NODE_RADIUS_PCT * Math.cos(rad);
                    const topPct = 50 + NODE_RADIUS_PCT * Math.sin(rad);

                    const isNodeActive = idx === activeIndex;
                    const isDefeated = Boolean(bossRecords[boss.id]?.defeated);
                    const isSupreme = isSupremeBossConfig(boss);

                    return (
                      <div
                        key={boss.id}
                        ref={(el) => {
                          nodeRefs.current[idx] = el;
                        }}
                        data-wheel-index={idx}
                        role="option"
                        aria-selected={isNodeActive}
                        aria-label={`${boss.name} (${boss.realm})`}
                        className={`boss-node-btn absolute flex h-[64px] w-[62px] flex-col items-center justify-center p-1 sm:h-[68px] sm:w-[68px] md:h-[72px] md:w-[72px] ${
                          isNodeActive
                            ? 'boss-node-btn-active'
                            : isDefeated
                              ? 'boss-node-btn-done'
                              : isSupreme
                                ? 'boss-node-btn-supreme'
                                : ''
                        }`}
                        style={{
                          left: `${leftPct}%`,
                          top: `${topPct}%`,
                        }}
                      >
                        {isDefeated && (
                          <span
                            aria-hidden="true"
                            title="Đã hạ"
                            className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-[2px] border border-[#1E1009] bg-[#39D353] shadow-[0_1px_0_#1E0F09]"
                          />
                        )}
                        {isSupreme && !isDefeated && (
                          <span
                            aria-hidden="true"
                            title="Boss Tối Thượng"
                            className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-[2px] border border-[#240E08] bg-[#B33520] text-[#FFE899] shadow-[0_1px_0_#1E0F09]"
                          >
                            <Flame className="h-2.5 w-2.5" />
                          </span>
                        )}

                        <BossInkEmblem
                          bossId={boss.id}
                          className="h-9 w-9 shrink-0 sm:h-10 sm:w-10"
                        />
                        <span
                          className={`mt-0.5 max-w-full truncate text-[9px] leading-none font-extrabold tracking-tight sm:text-[9.5px] ${
                            isNodeActive ? 'text-[#2C140A]' : 'text-[#4D331E]'
                          }`}
                        >
                          {SHORT_REALM_LABELS[boss.id]}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Clickable Center Hub: Enlarged Aimed Boss Avatar, HP & Tier */}
                <button
                  type="button"
                  data-wheel-hub="true"
                  onClick={() => confirmBoss(activeBoss)}
                  aria-label={`Chọn nhanh ${activeBoss.name}`}
                  style={{ left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}
                  className="boss-wheel-hub-btn absolute z-20 flex h-[106px] w-[106px] flex-col items-center justify-center p-1.5 text-center sm:h-[118px] sm:w-[118px] md:h-[126px] md:w-[126px]"
                >
                  <div
                    key={activeBoss.id}
                    className="wheel-hub-swap flex flex-col items-center justify-center"
                  >
                    <BossInkEmblem
                      bossId={activeBoss.id}
                      className="h-11 w-11 shrink-0 sm:h-13 sm:w-13 md:h-14 md:w-14"
                    />
                    <span className="mt-0.5 font-mono text-[10px] leading-tight font-black text-[#8C281A] tabular-nums sm:text-[10.5px]">
                      HP {displayHp.toLocaleString('vi-VN')}
                    </span>
                    <span className="font-mono text-[9.5px] leading-tight font-bold text-[#6E5038] tabular-nums">
                      Cấp {activeBoss.order}/{bosses.length}
                    </span>
                  </div>
                </button>
              </div>
            </div>

            <p className="mt-2.5 text-center text-[11px] font-semibold text-[#DEC39C]">
              Kéo xoay · Lăn chuột · Phím ← → · Chạm tâm để chọn nhanh
            </p>
          </div>

          {/* Right / Bottom: Parchment Boss Profile Card */}
          <div className="flex w-full min-w-0 flex-1 flex-col gap-3">
            <article className="vintage-parchment-card p-3.5 sm:p-4">
              <div
                key={activeBoss.id}
                className="boss-wheel-preview-swap space-y-2.5"
              >
                {/* Realm & Status Badges */}
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="pixel-badge font-bold uppercase"
                      style={{
                        borderColor: activeInkColor,
                        backgroundColor: '#F7EDD6',
                        color: activeInkColor,
                      }}
                    >
                      {activeBoss.realm}
                    </span>

                    {isActiveDefeated && (
                      <span className="pixel-badge !border-[#355A2B] !bg-[#DCEBD8] !text-[#1F3A18]">
                        ĐÃ HẠ
                      </span>
                    )}
                    {isActiveSupreme && (
                      <span className="pixel-badge !border-[#8C281A] !bg-[#F8DBD0] !text-[#7A1E13]">
                        TỐI THƯỢNG
                      </span>
                    )}
                    {isCurrentSelected && (
                      <span className="pixel-badge !border-[#8A531E] !bg-[#FBE7B5] !text-[#4B2B11]">
                        Đang chọn
                      </span>
                    )}
                  </div>

                  {activeRecord && activeRecord.bestAccuracy > 0 && (
                    <span className="font-mono text-[11px] font-black text-[#2E5D1A] tabular-nums">
                      RL {activeRecord.bestAccuracy}%
                    </span>
                  )}
                </div>

                {/* Boss Header & Quote */}
                <div className="flex items-start gap-2.5">
                  <BossInkEmblem
                    bossId={activeBoss.id}
                    className="hidden h-13 w-13 sm:block"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-vintage text-[17px] leading-snug font-bold text-[#2B1B12] sm:text-[19px]">
                      {activeBoss.name}
                    </h3>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-[#6B4E35]">
                      {activeBoss.titleQuote}
                    </p>
                  </div>
                </div>

                {/* 4 Crisp Pixel Stat Badges */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="pixel-subcard px-2 py-1.5 text-center">
                    <p className="relative z-[2] text-[10px] font-bold text-[#7A593C] uppercase">
                      {isEndless ? 'Chế độ' : 'Số câu'}
                    </p>
                    <p className="relative z-[2] font-mono text-[13px] font-black text-[#2B1B12] tabular-nums">
                      {isEndless ? 'Vô Tận' : activeBoss.questionCount}
                    </p>
                  </div>
                  <div className="pixel-subcard px-2 py-1.5 text-center">
                    <p className="relative z-[2] text-[10px] font-bold text-[#7A593C] uppercase">
                      Nhịp đòn
                    </p>
                    <p className="relative z-[2] font-mono text-[12px] font-black text-[#2B1B12] tabular-nums">
                      {activeBoss.cadenceLabel}
                    </p>
                  </div>
                  <div className="pixel-subcard px-2 py-1.5 text-center">
                    <p className="relative z-[2] text-[10px] font-bold text-[#7A593C] uppercase">
                      DMG
                    </p>
                    <p className="relative z-[2] font-mono text-[13px] font-black text-[#8C281A] tabular-nums">
                      {activeBoss.bossDamage}
                    </p>
                  </div>
                  <div className="pixel-subcard px-2 py-1.5 text-center">
                    <p className="relative z-[2] text-[10px] font-bold text-[#7A593C] uppercase">
                      HP
                    </p>
                    <p className="relative z-[2] font-mono text-[13px] font-black text-[#335A3E] tabular-nums">
                      {displayHp.toLocaleString('vi-VN')}
                    </p>
                  </div>
                </div>

                {/* Accuracy Threshold Strip */}
                <div className="flex items-center justify-between rounded-[4px] border border-[#C6AF8B] bg-[#EFE3CA] px-2.5 py-1.5 text-[11.5px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#5C412A]">
                    <Shield className="h-3.5 w-3.5 text-[#8A531E]" />
                    Chuẩn vượt ải
                  </span>
                  <span className="font-mono font-black text-[#2B1B12] tabular-nums">
                    {Math.round(activeBoss.accuracy * 100)}%
                  </span>
                </div>
              </div>

              {/* Navigation & Confirm Buttons */}
              <div className="mt-3.5 flex flex-col gap-2">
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
                  onClick={() => confirmBoss(activeBoss)}
                  className="pixel-btn-gold w-full px-4 py-2.5 text-sm font-extrabold"
                >
                  <Swords className="h-4 w-4 shrink-0" />
                  <span>Chọn Boss này</span>
                </button>
              </div>
            </article>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
