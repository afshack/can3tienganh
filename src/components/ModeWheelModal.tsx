import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlignLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  GitCompare,
  Headphones,
  Keyboard,
  ListOrdered,
  PenTool,
  ShieldAlert,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { GameMode } from '../types';

export type ModeWheelValue = 'AUTO' | GameMode;
export type ModeWheelContext = 'new_drill' | 'daily_review' | 'fluency_loop';

interface ModeWheelModalProps {
  isOpen: boolean;
  selectedMode: ModeWheelValue;
  context: ModeWheelContext;
  onSelectMode: (mode: ModeWheelValue) => void;
  onClose: () => void;
}

interface ModeWheelSpec {
  id: ModeWheelValue;
  shortLabel: string;
  title: string;
  hubTag: string;
  skillLabel: string;
  difficultyLabel: string;
  description: string;
  icon: LucideIcon;
  accentColor: string;
  tintBg: string;
  isAuto?: boolean;
}

const MODE_SPECS: readonly ModeWheelSpec[] = [
  {
    id: 'AUTO',
    shortLabel: 'AUTO',
    title: 'Tự động thông minh (G1–G9)',
    hubTag: 'Thông minh',
    skillLabel: 'Tổng hợp 4 kỹ năng',
    difficultyLabel: 'Tự thích ứng',
    description:
      'Hệ thống tự chọn dạng bài tối ưu theo trí nhớ và tiến độ từng từ.',
    icon: Sparkles,
    accentColor: '#9A6012',
    tintBg: '#FBF0CB',
    isAuto: true,
  },
  {
    id: 'G1',
    shortLabel: 'G1',
    title: 'Phản xạ Chữ–Nghĩa',
    hubTag: 'Phản xạ',
    skillLabel: 'Nhận diện nghĩa',
    difficultyLabel: 'Cơ bản',
    description:
      'Chạm nhanh đáp án nghĩa đúng để khóa phản xạ thị giác dưới áp lực thời gian.',
    icon: BookOpen,
    accentColor: '#8A4F1C',
    tintBg: '#F7E7C8',
  },
  {
    id: 'G2',
    shortLabel: 'G2',
    title: 'Nghe & Bắt âm',
    hubTag: 'Luyện nghe',
    skillLabel: 'Thính giác & IPA',
    difficultyLabel: 'Cơ bản',
    description:
      'Nghe phát âm bản ngữ và nhận diện chính xác từ vựng trong bối cảnh thực tế.',
    icon: Headphones,
    accentColor: '#3E657A',
    tintBg: '#DFECF0',
  },
  {
    id: 'G3',
    shortLabel: 'G3',
    title: 'Ghép cặp tốc độ',
    hubTag: 'Tốc độ',
    skillLabel: 'Kết nối nhanh',
    difficultyLabel: 'Cơ bản',
    description:
      'Nối đồng thời nhiều cặp từ–nghĩa liên hoàn để làm nóng trí nhớ ngắn hạn.',
    icon: Shuffle,
    accentColor: '#355A2B',
    tintBg: '#DCEBD8',
  },
  {
    id: 'G4',
    shortLabel: 'G4',
    title: 'Gõ từ & Truy hồi',
    hubTag: 'Chính tả',
    skillLabel: 'Truy hồi chủ động',
    difficultyLabel: 'Trung bình',
    description:
      'Tự nhớ và gõ chính xác từng chữ cái của từ từ gợi ý nghĩa và chữ đầu.',
    icon: Keyboard,
    accentColor: '#6D4B28',
    tintBg: '#F2E3C9',
  },
  {
    id: 'G5',
    shortLabel: 'G5',
    title: 'Điền khuyết Ngữ cảnh kép',
    hubTag: 'Ngữ cảnh',
    skillLabel: 'Đọc hiểu & Collocation',
    difficultyLabel: 'Trung bình',
    description:
      'Hoàn thành chỗ trống trong 2 câu song song để hiểu sâu sắc cách dùng từ.',
    icon: AlignLeft,
    accentColor: '#4D6136',
    tintBg: '#E4ECD8',
  },
  {
    id: 'G6',
    shortLabel: 'G6',
    title: 'Phát hiện Bẫy đề thi',
    hubTag: 'Săn bẫy',
    skillLabel: 'Phân biệt dễ nhầm',
    difficultyLabel: 'Nâng cao',
    description:
      'Nhận diện các cặp từ dễ nhầm chính tả, ngữ nghĩa và bẫy trắc nghiệm thường gặp.',
    icon: ShieldAlert,
    accentColor: '#8C281A',
    tintBg: '#F8DDD2',
  },
  {
    id: 'G7',
    shortLabel: 'G7',
    title: 'Đối chiếu Cận đồng nghĩa',
    hubTag: 'Sắc thái',
    skillLabel: 'Đồng/Trái nghĩa',
    difficultyLabel: 'Nâng cao',
    description:
      'So sánh tinh tế sắc thái nghĩa giữa các từ cận đồng nghĩa trong câu văn chuẩn.',
    icon: GitCompare,
    accentColor: '#5B4573',
    tintBg: '#EBE2F2',
  },
  {
    id: 'G8',
    shortLabel: 'G8',
    title: 'Sắp xếp Câu',
    hubTag: 'Cấu trúc',
    skillLabel: 'Ngữ pháp & Trật tự',
    difficultyLabel: 'Nâng cao',
    description:
      'Ghép các mảnh cụm từ thành câu hoàn chỉnh đúng trật tự ngữ pháp tự nhiên.',
    icon: ListOrdered,
    accentColor: '#3E5E52',
    tintBg: '#DCEAE4',
  },
  {
    id: 'G9',
    shortLabel: 'G9',
    title: 'Chuyển giao & Paraphrase',
    hubTag: 'Paraphrase',
    skillLabel: 'Diễn đạt lại',
    difficultyLabel: 'Chuyên sâu',
    description:
      'Viết lại và chuyển đổi diễn đạt để dùng từ linh hoạt như bài đọc hiểu band cao.',
    icon: PenTool,
    accentColor: '#8C431C',
    tintBg: '#F7DFD0',
  },
];

const CONTEXT_META: Record<
  ModeWheelContext,
  { badge: string; autoTitle: string; autoDescription: string }
> = {
  new_drill: {
    badge: 'Luyện sâu',
    autoTitle: 'Tự động luân phiên dạng chưa đạt',
    autoDescription:
      'Ưu tiên các dạng bài từ mới chưa hoàn thành để sớm đủ mốc 3/3 tốt nghiệp.',
  },
  daily_review: {
    badge: 'Hằng ngày',
    autoTitle: 'Tự động thông minh (FSRS · G1–G9)',
    autoDescription:
      'Tự chọn dạng bài phù hợp nhất với độ vững trí nhớ R(t, S) của từng thẻ đến hạn.',
  },
  fluency_loop: {
    badge: 'Nhuần nhuyễn',
    autoTitle: 'Tự động xoay vòng liên tục G1–G9',
    autoDescription:
      'Đảo liên tục các dạng bài khác nhau để tránh nhàm chán và rèn phản xạ toàn diện.',
  },
};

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

function triggerHapticTick(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(6);
    }
  } catch {
    // Ignore unsupported vibration APIs
  }
}

export function ModeWheelModal({
  isOpen,
  selectedMode,
  context,
  onSelectMode,
  onClose,
}: ModeWheelModalProps) {
  const count = MODE_SPECS.length;
  const stepAngle = 360 / count;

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
  const velocityRef = useRef(0);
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

  const activeSpec = MODE_SPECS[activeIndex] ?? MODE_SPECS[0];
  const ctxMeta = CONTEXT_META[context];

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

    const nodes = nodeRefs.current;
    const rawIdx = Math.round(-deg / stepAngle);
    const closestIdx = ((rawIdx % count) + count) % count;

    for (let i = 0; i < count; i++) {
      const nodeEl = nodes[i];
      if (!nodeEl) continue;

      const relDeg = ((((i * stepAngle + deg) % 360) + 540) % 360) - 180;
      const distDeg = Math.abs(relDeg);
      const normDist = distDeg / stepAngle;
      const proximity = Math.exp(-(normDist * normDist) * 1.45);
      const farRatio = Math.max(0, 1 - distDeg / 180);

      const scale = 0.89 + 0.07 * farRatio + 0.22 * proximity;
      const opacity = 0.76 + 0.14 * farRatio + 0.1 * proximity;

      nodeEl.style.transform = `translate3d(-50%, -50%, 0) rotate(${(-deg).toFixed(3)}deg) scale(${scale.toFixed(4)})`;
      nodeEl.style.opacity = opacity.toFixed(3);
      nodeEl.style.zIndex = i === closestIdx ? '20' : proximity > 0.18 ? '14' : '10';
    }
  }, [count, stepAngle]);

  const syncNotchIndex = useCallback(
    (deg: number, kickDir?: number) => {
      const raw = Math.round(-deg / stepAngle);
      const nextIdx = ((raw % count) + count) % count;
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
    [count, prefersReducedMotion, stepAngle],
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

      if (mode === 'coast') {
        vel *= Math.exp(-COAST_FRICTION * dt);
        angle += vel * dt;

        const handoffSpeed = Math.max(115, stepAngle * 2.8);
        if (Math.abs(vel) < handoffSpeed) {
          const projected = angle + vel * 0.08;
          targetRef.current = Math.round(projected / stepAngle) * stepAngle;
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
  }, [applyTransforms, stepAngle, syncNotchIndex]);

  const springToAngle = useCallback(
    (nextTargetDeg: number, impulseVel = 0) => {
      targetRef.current = nextTargetDeg;
      if (prefersReducedMotion) {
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

  const confirmMode = useCallback(
    (modeId: ModeWheelValue) => {
      if (confirmedRef.current) return;
      confirmedRef.current = true;
      onSelectMode(modeId);
      requestClose();
    },
    [onSelectMode, requestClose],
  );

  const rotateToIndexShortest = useCallback(
    (targetIdx: number) => {
      const normalizedIdx = ((targetIdx % count) + count) % count;
      const targetMod = -normalizedIdx * stepAngle;
      const delta = normalizeAngleDelta(targetMod - rotationRef.current);
      springToAngle(rotationRef.current + delta);
    },
    [count, springToAngle, stepAngle],
  );

  const stepBy = useCallback(
    (direction: 1 | -1) => {
      const baseAngle =
        modeRef.current === 'spring'
          ? targetRef.current
          : Math.round(rotationRef.current / stepAngle) * stepAngle;
      const nextDeg = baseAngle - direction * stepAngle;
      const kick = Math.sign(nextDeg - rotationRef.current) * 85;
      springToAngle(nextDeg, kick);
    },
    [springToAngle, stepAngle],
  );

  useEffect(() => {
    if (!mounted) return;
    applyTransforms(rotationRef.current, pointerTiltRef.current);
  }, [applyTransforms, mounted]);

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
        MODE_SPECS.findIndex((m) => m.id === selectedMode),
      );
      const targetDeg = -initialIdx * stepAngle;
      lastNotchIdxRef.current = initialIdx;
      setActiveIndex(initialIdx);
      targetRef.current = targetDeg;
      velocityRef.current = 0;
      pointerTiltRef.current = 0;
      pointerTiltVelRef.current = 0;

      if (prefersReducedMotion) {
        rotationRef.current = targetDeg;
        modeRef.current = 'idle';
        window.requestAnimationFrame(() => applyTransforms(targetDeg, 0));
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
    // Only run opening intro sequence when isOpen changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    return () => {
      stopPhysicsLoop();
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, [stopPhysicsLoop]);

  useEffect(() => {
    if (!mounted) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mounted]);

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
      } else if (e.key === 'Enter') {
        const target = e.target as HTMLElement | null;
        if (target && target.closest('button')) return;
        e.preventDefault();
        confirmMode(activeSpec.id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeSpec.id, confirmMode, mounted, requestClose, stepBy]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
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
      if (d.tappedHub) {
        confirmMode(activeSpec.id);
        return;
      }
      if (d.tappedIndex !== null) {
        const tappedSpec = MODE_SPECS[d.tappedIndex];
        if (!tappedSpec) return;
        if (d.tappedIndex === activeIndex) {
          confirmMode(tappedSpec.id);
        } else {
          rotateToIndexShortest(d.tappedIndex);
        }
        return;
      }
      springToAngle(Math.round(rotationRef.current / stepAngle) * stepAngle);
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
      springToAngle(Math.round(rotationRef.current / stepAngle) * stepAngle);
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

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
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
    for (let i = 0; i < 30; i++) {
      marks.push({ angle: i * 12, major: i % 3 === 0 });
    }
    return marks;
  }, []);

  if (!mounted || typeof document === 'undefined') return null;

  const ActiveIcon = activeSpec.icon;
  const isCurrentSelected = activeSpec.id === selectedMode;
  const displayTitle = activeSpec.isAuto ? ctxMeta.autoTitle : activeSpec.title;
  const displayDescription = activeSpec.isAuto
    ? ctxMeta.autoDescription
    : activeSpec.description;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mode-wheel-modal-title"
      data-state={closing ? 'closing' : 'open'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
      className="topic-wheel-backdrop fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-5"
    >
      <div
        data-state={closing ? 'closing' : 'open'}
        className="topic-wheel-modal-shell flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden"
      >
        {/* Top Wood & Brass Header */}
        <header className="flex items-center justify-between gap-2 border-b-2 border-[#22120B] bg-gradient-to-b from-[#5A3926] to-[#3B2418] px-4 py-3 sm:px-5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border-2 border-[#22120B] bg-gradient-to-b from-[#FBE08C] to-[#C98524] text-[#2C1A0E] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_2px_0_#1D0F09]">
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <h2
              id="mode-wheel-modal-title"
              className="text-sm font-black tracking-wide text-[#FFE9B3] uppercase drop-shadow-[0_2px_0_#1B0E08] sm:text-base"
            >
              Chọn dạng ôn tập
            </h2>
            <span className="pixel-badge !border-[#22120B] !bg-[#2A1810] !text-[#F6D383] !shadow-none">
              {ctxMeta.badge} · G1–G9
            </span>
          </div>

          <button
            type="button"
            onClick={requestClose}
            aria-label="Đóng vòng xoay dạng ôn tập"
            className="pixel-btn-cream flex h-9 w-9 shrink-0 items-center justify-center p-0"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </header>

        {/* Responsive Main Body */}
        <div className="flex flex-1 flex-col items-center gap-4 overflow-y-auto px-3 py-4 sm:px-5 sm:py-5 md:flex-row md:items-center md:gap-6">
          {/* Left / Top: Interactive Radial Mode Wheel */}
          <div className="flex shrink-0 flex-col items-center">
            <div className="relative pt-3">
              {/* 12 o'clock Glowing Pixel Brass Pointer */}
              <div
                aria-hidden="true"
                className="compass-wheel-pointer pointer-events-none absolute top-0 left-1/2 z-30 -translate-x-1/2"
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
                aria-label="Vòng xoay chọn dạng ôn tập G1–G9"
                className={`compass-wheel-outer relative h-[282px] w-[282px] touch-none select-none sm:h-[312px] sm:w-[312px] md:h-[344px] md:w-[344px] ${
                  isDragging ? 'cursor-grabbing' : 'cursor-grab'
                }`}
              >
                {/* Soft Warm Highlight Pool under 12 o'clock Pointer */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-1/2 z-[1] h-28 w-28 -translate-x-1/2 rounded-full bg-[radial-gradient(circle_at_50%_20%,rgba(255,222,122,0.45)_0%,rgba(242,184,75,0.14)_48%,transparent_76%)]"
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

                {/* Rotating Disc Containing AUTO + G1–G9 Nodes */}
                <div ref={discRef} className="wheel-disc-gpu absolute inset-0 z-10">
                  {MODE_SPECS.map((spec, idx) => {
                    const baseAngleDeg = -90 + idx * stepAngle;
                    const rad = (baseAngleDeg * Math.PI) / 180;
                    const leftPct = 50 + NODE_RADIUS_PCT * Math.cos(rad);
                    const topPct = 50 + NODE_RADIUS_PCT * Math.sin(rad);
                    const isNodeActive = idx === activeIndex;
                    const isSelectedNow = spec.id === selectedMode;
                    const Icon = spec.icon;

                    return (
                      <div
                        key={spec.id}
                        ref={(el) => {
                          nodeRefs.current[idx] = el;
                        }}
                        data-wheel-index={idx}
                        role="option"
                        aria-selected={isNodeActive}
                        aria-label={`${spec.shortLabel}: ${spec.title}`}
                        className={`compass-node-btn absolute flex h-[54px] w-[50px] flex-col items-center justify-center p-0.5 sm:h-[58px] sm:w-[54px] md:h-[62px] md:w-[58px] ${
                          isNodeActive
                            ? 'compass-node-btn-active'
                            : spec.isAuto
                              ? 'compass-node-btn-ai'
                              : isSelectedNow
                                ? 'compass-node-btn-done'
                                : ''
                        }`}
                        style={{
                          left: `${leftPct}%`,
                          top: `${topPct}%`,
                        }}
                      >
                        {isSelectedNow && !isNodeActive && (
                          <span
                            aria-hidden="true"
                            title="Đang chọn"
                            className="absolute -top-1 -right-1 h-3 w-3 rounded-[2px] border border-[#1E1009] bg-[#39D353] shadow-[0_1px_0_#1E1009]"
                          />
                        )}
                        {spec.isAuto && !isSelectedNow && (
                          <Sparkles
                            aria-hidden="true"
                            className="absolute -top-1 -right-1 h-3 w-3 text-[#FFE48A] drop-shadow-[0_1px_1px_#2A1810]"
                          />
                        )}
                        <Icon
                          className="h-5 w-5 shrink-0 sm:h-5.5 sm:w-5.5"
                          style={{ color: isNodeActive ? '#2C1A0E' : spec.accentColor }}
                          strokeWidth={2.2}
                        />
                        <span
                          className={`mt-0.5 font-mono text-[10px] leading-none font-black tracking-tight tabular-nums ${
                            isNodeActive ? 'text-[#2C1A0E]' : 'text-[#4D331E]'
                          }`}
                        >
                          {spec.shortLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Clickable Center Hub */}
                <button
                  type="button"
                  data-wheel-hub="true"
                  onClick={() => confirmMode(activeSpec.id)}
                  aria-label={`Chọn nhanh ${activeSpec.shortLabel}: ${displayTitle}`}
                  style={{ left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}
                  className="compass-hub-btn absolute z-20 flex h-[108px] w-[108px] flex-col items-center justify-center p-2 text-center sm:h-[118px] sm:w-[118px] md:h-[128px] md:w-[128px]"
                >
                  <div
                    key={activeSpec.id}
                    className="wheel-hub-swap flex flex-col items-center justify-center"
                  >
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-[5px] border-2 border-[#2A1810] shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_2px_0_#1E0F09] sm:h-11 sm:w-11"
                      style={{ backgroundColor: activeSpec.tintBg }}
                    >
                      <ActiveIcon
                        className="h-5.5 w-5.5 sm:h-6 sm:w-6"
                        style={{ color: activeSpec.accentColor }}
                        strokeWidth={2.2}
                      />
                    </span>
                    <span className="mt-1 font-mono text-[13px] leading-tight font-black text-[#2C1A0E] tabular-nums">
                      {activeSpec.shortLabel}
                    </span>
                    <span className="text-[10px] leading-tight font-bold text-[#7A593C]">
                      {activeSpec.hubTag}
                    </span>
                  </div>
                </button>
              </div>
            </div>

            <p className="mt-3 text-center text-[11px] font-semibold text-[#DEC39C]">
              Kéo xoay · Lăn chuột · Phím ← → · Chạm tâm để chọn nhanh
            </p>
          </div>

          {/* Right / Bottom: Parchment Preview Card */}
          <div className="flex w-full min-w-0 flex-1 flex-col gap-3">
            <article className="vintage-parchment-card p-4 sm:p-5">
              <div
                key={activeSpec.id}
                className="topic-wheel-preview-swap space-y-3"
              >
                {/* Badges Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="pixel-badge font-mono font-black"
                      style={{
                        borderColor: activeSpec.accentColor,
                        backgroundColor: activeSpec.tintBg,
                        color: activeSpec.accentColor,
                      }}
                    >
                      {activeSpec.shortLabel}
                    </span>
                    <span className="pixel-badge !border-[#8A531E] !bg-[#EFE0C0] !text-[#5B3314]">
                      {ctxMeta.badge}
                    </span>
                    {isCurrentSelected && (
                      <span className="pixel-badge !border-[#355A2B] !bg-[#DCEBD8] !text-[#1F3A18]">
                        Đang chọn
                      </span>
                    )}
                  </div>

                  <span className="font-mono text-[11px] font-bold text-[#7A593C] tabular-nums">
                    {activeIndex + 1}/{MODE_SPECS.length}
                  </span>
                </div>

                {/* Full Readable Title + Description */}
                <div className="flex items-start gap-3">
                  <div
                    className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-[5px] border-2 sm:flex"
                    style={{
                      borderColor: activeSpec.accentColor,
                      backgroundColor: activeSpec.tintBg,
                    }}
                  >
                    <ActiveIcon
                      className="h-7 w-7"
                      style={{ color: activeSpec.accentColor }}
                      strokeWidth={2.2}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[16px] leading-snug font-extrabold text-[#2B1B12] sm:text-[18px]">
                      {displayTitle}
                    </h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-[#5E432C]">
                      {displayDescription}
                    </p>
                  </div>
                </div>

                {/* 2 Compact Stat Cards */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="pixel-subcard px-2.5 py-2">
                    <p className="relative z-[2] text-[10px] font-bold tracking-wide text-[#7A593C] uppercase">
                      Kỹ năng trọng tâm
                    </p>
                    <p className="relative z-[2] mt-0.5 text-[12px] font-extrabold text-[#2B1B12]">
                      {activeSpec.skillLabel}
                    </p>
                  </div>
                  <div className="pixel-subcard px-2.5 py-2">
                    <p className="relative z-[2] text-[10px] font-bold tracking-wide text-[#7A593C] uppercase">
                      Mức độ
                    </p>
                    <p
                      className="relative z-[2] mt-0.5 text-[12px] font-extrabold"
                      style={{ color: activeSpec.accentColor }}
                    >
                      {activeSpec.difficultyLabel}
                    </p>
                  </div>
                </div>
              </div>

              {/* Navigation & Primary CTA Controls */}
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
                  onClick={() => confirmMode(activeSpec.id)}
                  className="pixel-btn-gold w-full px-4 py-3 text-sm font-extrabold"
                >
                  <SlidersHorizontal className="h-4 w-4 shrink-0" />
                  <span>Chọn dạng này</span>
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
