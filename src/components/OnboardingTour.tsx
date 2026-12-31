import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Brain,
  Compass,
  Gamepad2,
  HelpCircle,
  Layers,
  Library,
  Settings,
  ShieldAlert,
  Sparkles,
  Swords,
  Target,
  WifiOff,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { StudyLevelMode, TabId } from '../types';

export interface OnboardingTourProps {
  isOpen: boolean;
  activeTab: TabId;
  studyLevelMode: StudyLevelMode;
  activeLexiconCount: number;
  onSelectTab: (tab: TabId) => void;
  onComplete: (jumpToTab?: TabId) => void;
  onOpenFullGuide: () => void;
}

type TourPhase = 'intro' | 'walkthrough';
type PreferredPlacement = 'bottom' | 'top' | 'right' | 'left';

interface TourStep {
  id: string;
  sectionLabel: string;
  title: string;
  summary: string;
  bullets: readonly string[];
  beginnerTip: string;
  icon: LucideIcon;
  targetSelector: string;
  requiredTab?: TabId;
  placement: PreferredPlacement;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface ViewportBox {
  width: number;
  height: number;
  offsetTop: number;
  offsetLeft: number;
}

const SPOTLIGHT_PAD = 6;
const VIEWPORT_MARGIN = 12;

function getViewportBox(): ViewportBox {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 800, offsetTop: 0, offsetLeft: 0 };
  }
  const vv = window.visualViewport;
  return {
    width: vv ? Math.round(vv.width) : window.innerWidth,
    height: vv ? Math.round(vv.height) : window.innerHeight,
    offsetTop: vv ? Math.round(vv.offsetTop) : 0,
    offsetLeft: vv ? Math.round(vv.offsetLeft) : 0,
  };
}

function findVisibleTarget(selector?: string): HTMLElement | null {
  if (!selector || typeof document === 'undefined') return null;
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));
  for (const el of nodes) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const style = window.getComputedStyle(el);
      if (style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0') {
        return el;
      }
    }
  }
  return null;
}

function buildWalkthroughSteps(): readonly TourStep[] {
  return [
    {
      id: 'topic-wheel',
      sectionLabel: 'Khu vực 1 · Học mới',
      title: 'Vòng xoay Chủ đề & Lô 5 từ gọn nhẹ',
      summary:
        'Bấm nút la bàn này để xoay chọn 1 trong 11 chủ đề (và mục Tự lưu AI). Mỗi lượt chỉ nạp gọn 5 từ để không gây quá tải bộ nhớ làm việc.',
      bullets: [
        'Mỗi từ đi qua 2 chặng: làm quen ngắn gọn → kiểm tra phản xạ ngay.',
        'Đã thuộc sẵn từ nào? Bấm "Đã biết từ này" và gõ đúng không gợi ý để đẩy thẳng lịch ôn lên +14 ngày.',
      ],
      beginnerTip:
        'Người mới nên học 2–4 lô (10–20 từ) mỗi ngày trong tuần đầu để lịch ôn nhẹ nhàng, đều đặn.',
      icon: Compass,
      targetSelector: '[data-tour="topic-wheel"]',
      requiredTab: 'learn',
      placement: 'bottom',
    },
    {
      id: 'nav-learn',
      sectionLabel: 'Mục 1 · Học mới',
      title: 'Thanh điều hướng mượt — kéo lướt đổi tab',
      summary:
        'Cả 6 khu vực luôn sẵn sàng 1 chạm. Trên điện thoại bạn có thể nhấn giữ và kéo ngang thanh viên nang đáy; trên máy tính kéo dọc thanh bên hoặc thu gọn/mở rộng bằng chốt đồng.',
      bullets: [
        'Huy hiệu vàng trên mục Học mới báo số từ mới gợi ý còn lại hôm nay.',
        'Bạn cũng có thể vuốt ngang màn hình (trên điện thoại/máy tính bảng) để chuyển tab cực nhanh.',
      ],
      beginnerTip:
        'Hãy luôn hoàn thành mục Ôn tập trước khi nạp nhiều từ mới để trí nhớ không bị dồn tải.',
      icon: BookOpen,
      targetSelector: '[data-tour="nav-learn"]',
      requiredTab: 'learn',
      placement: 'right',
    },
    {
      id: 'nav-arena',
      sectionLabel: 'Mục 2 · Ôn tập',
      title: 'Đấu Trường Ôn Tập Thông Minh (G1–G9)',
      summary:
        'Nơi dọn sạch các thẻ đến hạn (DUE) mỗi ngày. Thuật toán tự chọn dạng bài phù hợp nhất theo điểm yếu từng từ — hoặc bạn bấm mở Vòng xoay G1–G9 để tự chọn.',
      bullets: [
        'Huy hiệu đỏ báo số thẻ đang cần ôn ngay hôm nay.',
        'Hỗ trợ phím tắt 1–4 chọn đáp án, R nghe lại, S nghe chậm 0.75x và Undo hoàn tác nếu bấm nhầm.',
      ],
      beginnerTip:
        'Thẻ mới học xong sẽ đi qua mục Luyện sâu (tốt nghiệp 3/3 dạng G khác nhau) trước khi vào lịch dài hạn.',
      icon: Swords,
      targetSelector: '[data-tour="nav-arena"]',
      requiredTab: 'learn',
      placement: 'right',
    },
    {
      id: 'nav-practice',
      sectionLabel: 'Mục 3 · Games',
      title: 'Đấu Trường 2D (11 Boss) & Luyện Đề THPT',
      summary:
        'Rèn phản xạ từ vựng tốc độ cao hoàn toàn thuần kỹ năng, có Vòng xoay chọn 11 cấp Boss mở sẵn và tab Luyện Đề THPT thực chiến.',
      bullets: [
        'Hỗ trợ chế độ Toàn màn hình và Xoay ngang cho trải nghiệm như game arcade.',
        'Đánh trận không làm hỏng lịch ôn FSRS-6; bảng tổng kết cho phép chọn "+ Đưa vào FSRS" từ mới.',
      ],
      beginnerTip:
        'Trả lời nhanh dưới 1.8s để kích đòn chí mạng và nối chuỗi combo nhận XP thưởng.',
      icon: Gamepad2,
      targetSelector: '[data-tour="nav-practice"]',
      requiredTab: 'learn',
      placement: 'right',
    },
    {
      id: 'nav-lexicon',
      sectionLabel: 'Mục 4 · Kho từ',
      title: 'Kho Từ Học Thuật & Sổ Tay AI',
      summary:
        'Tra cứu đầy đủ nghĩa lõi, sắc thái, đồng/trái nghĩa, ví dụ thực tế + Vật lý 12 và bẫy đề thi. Tự ghi chú mẹo nhớ (Mnemonic) ngay trong thẻ từ.',
      bullets: [
        'Bôi đen bất kỳ từ hoặc cụm từ nào (kể cả trong khung chi tiết) để gọi Gia sư AI giải thích và lưu thẳng vào Tự lưu AI.',
        'Hỗ trợ lọc đa chiều theo chủ đề, CEFR, nhóm từ và trạng thái trí nhớ.',
      ],
      beginnerTip:
        'Khi học chế độ Pro/Hacker, bạn vẫn xem tra cứu được từ cấp thấp hơn mà không đẩy chúng vào lịch ôn.',
      icon: Library,
      targetSelector: '[data-tour="nav-lexicon"]',
      requiredTab: 'learn',
      placement: 'right',
    },
    {
      id: 'nav-analytics',
      sectionLabel: 'Mục 5 · Phân tích',
      title: 'Biểu Đồ Khoa Học & Dự Báo Tải Ôn',
      summary:
        'Theo dõi sức khỏe trí nhớ thật sự bằng số liệu rõ ràng: True Retention 7/30 ngày, 5 tầng Độ ổn định (S), Heatmap 4 chiều và Dự báo 14 ngày tới.',
      bullets: [
        'Phát hiện sớm nhóm kỹ năng còn yếu (nghe, chính tả, collocation, bẫy nghĩa).',
        'Giúp bạn tự tin điều chỉnh tốc độ nạp từ mới trước kỳ thi.',
      ],
      beginnerTip:
        'Duy trì True Retention quanh 85%–92% là vùng nhớ tối ưu nhất — vừa sâu vừa tiết kiệm thời gian.',
      icon: BarChart3,
      targetSelector: '[data-tour="nav-analytics"]',
      requiredTab: 'learn',
      placement: 'right',
    },
    {
      id: 'nav-settings',
      sectionLabel: 'Mục 6 · Cài đặt',
      title: 'Cá Nhân Hóa, Ngày Thi & Sao Lưu Đám Mây',
      summary:
        'Đổi cấp độ Noob / Pro / Hacker an toàn bất kỳ lúc nào (không mất dữ liệu), chỉnh giọng Anh–Anh / Anh–Mỹ, đặt Ngày thi THPT và chọn Easy Days.',
      bullets: [
        'Đặt ngày thi để app tự kích Exam Countdown Cap, không giãn lịch ôn vượt quá ngày thi.',
        'Xuất/Nhập JSON sao lưu offline hoặc đăng nhập Lưu mây đồng bộ giữa điện thoại và máy tính.',
      ],
      beginnerTip:
        'Nếu muốn thử ngay 9 game & biểu đồ trước khi học nhiều, dùng nút "Nạp Demo" trong Cài đặt (xóa sạch được bất kỳ lúc nào).',
      icon: Settings,
      targetSelector: '[data-tour="nav-settings"]',
      requiredTab: 'learn',
      placement: 'right',
    },
    {
      id: 'btn-guide',
      sectionLabel: 'Sẵn sàng bắt đầu',
      title: 'Nút Hướng dẫn (?) luôn đồng hành',
      summary:
        'Mọi ký hiệu như S, D, R*, Boss Leech, phím tắt hay cách mở lại bài hướng dẫn này đều nằm gọn ngay trong nút dấu hỏi.',
      bullets: [
        'Có sẵn thanh tìm kiếm nhanh thuật ngữ trong 3 giây.',
        'Bấm "Vào học ngay" để bắt đầu 5 từ đầu tiên của bạn!',
      ],
      beginnerTip:
        'Gợi ý: học ngắn 15–20 phút đều mỗi ngày hiệu quả gấp nhiều lần so với học dồn 2 tiếng rồi nghỉ.',
      icon: HelpCircle,
      targetSelector: '[data-tour="btn-guide"]',
      requiredTab: 'learn',
      placement: 'bottom',
    },
  ];
}

function getLevelSummary(mode: StudyLevelMode, count: number) {
  const formatted = count.toLocaleString('vi-VN');
  if (mode === 'GOAT') {
    return { badge: 'Hacker · C1+', detail: `${formatted} từ hiếm & học thuật C1–C2` };
  }
  if (mode === 'UNIVERSITY') {
    return { badge: 'Pro · B2+', detail: `${formatted} từ trọng tâm B2–C2` };
  }
  return { badge: 'Noob · B1+', detail: `${formatted} từ trọn kho B1–C2` };
}

function ForgettingCurveChart() {
  return (
    <div className="rounded-xl border-2 border-[#C8AE85] bg-[#FDF7EB] p-3 shadow-[inset_0_2px_0_rgba(255,255,255,0.85)]">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
        <span className="text-[#4A321F]">Mô phỏng xác suất nhớ R(t, S)</span>
        <div className="flex items-center gap-3 text-[10.5px]">
          <span className="inline-flex items-center gap-1 text-[#A43820]">
            <span className="h-[2.5px] w-3.5 rounded-full border-b-2 border-dashed border-[#C4492E]" />
            Học nhồi
          </span>
          <span className="inline-flex items-center gap-1 text-[#2E6B32]">
            <span className="h-[3px] w-3.5 rounded-full bg-[#3A8F3D]" />
            FSRS-6
          </span>
        </div>
      </div>

      <svg
        viewBox="0 0 360 128"
        className="block h-auto w-full"
        role="img"
        aria-label="Biểu đồ đường cong quên so sánh học nhồi giảm nhanh và FSRS-6 nhắc ôn đúng điểm rơi giúp trí nhớ bền vững"
      >
        {/* Subtle horizontal guides */}
        <line x1="28" y1="18" x2="348" y2="18" stroke="#E4D4B5" strokeWidth="1" />
        <line x1="28" y1="54" x2="348" y2="54" stroke="#E4B574" strokeWidth="1.2" strokeDasharray="4 4" />
        <line x1="28" y1="100" x2="348" y2="100" stroke="#CBB38D" strokeWidth="1.4" />
        <line x1="28" y1="12" x2="28" y2="100" stroke="#CBB38D" strokeWidth="1.4" />

        {/* Retention target label */}
        <text x="23" y="21" textAnchor="end" fill="#6E5038" fontSize="8.5" fontWeight="700">100%</text>
        <text x="23" y="57" textAnchor="end" fill="#9E5718" fontSize="8.5" fontWeight="700">85%</text>
        <text x="23" y="102" textAnchor="end" fill="#6E5038" fontSize="8.5" fontWeight="700">0%</text>

        {/* Soft danger drop area under cramming */}
        <path
          d="M 28 18 C 52 54, 92 84, 152 93 C 218 98, 290 99, 346 99"
          fill="none"
          stroke="#C4492E"
          strokeWidth="2.2"
          strokeDasharray="5 4"
          strokeLinecap="round"
        />

        {/* FSRS-6 sawtooth retention curve climbing to flatter long-term stability */}
        <path
          d="M 28 18 Q 52 46, 78 54 L 78 18 Q 120 44, 162 53 L 162 18 Q 228 38, 286 48 L 286 18 Q 318 28, 346 33"
          fill="none"
          stroke="#2F8536"
          strokeWidth="2.8"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Recall checkpoint dots */}
        {[
          { cx: 78, cy: 54, label: 'S₁' },
          { cx: 162, cy: 53, label: 'S₂' },
          { cx: 286, cy: 48, label: 'S₃' },
        ].map((pt) => (
          <g key={pt.label}>
            <circle cx={pt.cx} cy={pt.cy} r="4.5" fill="#F5BE42" stroke="#2A1810" strokeWidth="1.6" />
            <text
              x={pt.cx}
              y={pt.cy + 14}
              textAnchor="middle"
              fill="#5C3A1B"
              fontSize="9"
              fontWeight="800"
            >
              {pt.label}
            </text>
          </g>
        ))}

        {/* X axis ticks */}
        <text x="28" y="116" textAnchor="start" fill="#6E5038" fontSize="8.5" fontWeight="700">Ngày 1</text>
        <text x="118" y="116" textAnchor="middle" fill="#6E5038" fontSize="8.5" fontWeight="700">~3 ngày</text>
        <text x="215" y="116" textAnchor="middle" fill="#6E5038" fontSize="8.5" fontWeight="700">~10 ngày</text>
        <text x="346" y="116" textAnchor="end" fill="#2E6B32" fontSize="8.5" fontWeight="800">30 ngày+</text>
      </svg>

      <p className="mt-1.5 text-[11px] leading-snug text-[#5B402A]">
        Mỗi lần ôn đúng ngưỡng <strong className="text-[#8A4614]">85%–93%</strong>, khoảng nhớ giãn dài tự động (S₁ → S₂ → S₃) giúp bạn thuộc lâu hơn mà tốn ít thời gian ôn hơn nhiều.
      </p>
    </div>
  );
}

export function OnboardingTour({
  isOpen,
  activeTab,
  studyLevelMode,
  activeLexiconCount,
  onSelectTab,
  onComplete,
  onOpenFullGuide,
}: OnboardingTourProps) {
  const [phase, setPhase] = useState<TourPhase>('intro');
  const [introSlide, setIntroSlide] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState<ViewportBox>(() => getViewportBox());
  const [cardSize, setCardSize] = useState({ width: 400, height: 320 });

  const cardRef = useRef<HTMLDivElement | null>(null);
  const introTouchStartRef = useRef<{ x: number; y: number } | null>(null);

  const walkthroughSteps = useMemo(() => buildWalkthroughSteps(), []);
  const currentStep = walkthroughSteps[Math.min(stepIndex, walkthroughSteps.length - 1)];
  const levelSummary = getLevelSummary(studyLevelMode, activeLexiconCount);
  const totalIntroSlides = 3;

  // Reset cleanly whenever tour opens
  useEffect(() => {
    if (isOpen) {
      setPhase('intro');
      setIntroSlide(0);
      setStepIndex(0);
      setViewport(getViewportBox());
    }
  }, [isOpen]);

  // Prevent background body scroll while full-screen Intro modal is open
  useEffect(() => {
    if (!isOpen || phase !== 'intro') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, phase]);

  // Ensure the required tab is active during spotlight walkthrough
  useEffect(() => {
    if (!isOpen || phase !== 'walkthrough') return;
    if (currentStep.requiredTab && activeTab !== currentStep.requiredTab) {
      onSelectTab(currentStep.requiredTab);
    }
  }, [isOpen, phase, currentStep.requiredTab, activeTab, onSelectTab]);

  const measureTarget = useCallback(() => {
    if (!isOpen) return;
    setViewport(getViewportBox());

    if (phase !== 'walkthrough') {
      setTargetRect(null);
      return;
    }

    const el = findVisibleTarget(currentStep.targetSelector);
    if (!el) {
      setTargetRect(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    setTargetRect({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    });
  }, [isOpen, phase, currentStep.targetSelector]);

  // Scroll anchored target smoothly into view when needed and track viewport resizes
  useEffect(() => {
    if (!isOpen) return;

    if (phase === 'walkthrough') {
      const el = findVisibleTarget(currentStep.targetSelector);
      if (el) {
        const rect = el.getBoundingClientRect();
        const isStickyOrFixed = (() => {
          let cur: HTMLElement | null = el;
          while (cur && cur !== document.body) {
            const pos = window.getComputedStyle(cur).position;
            if (pos === 'fixed' || pos === 'sticky') return true;
            cur = cur.parentElement;
          }
          return false;
        })();

        if (!isStickyOrFixed) {
          const margin = 88;
          if (rect.top < margin || rect.bottom > window.innerHeight - margin) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
      }
    }

    measureTarget();
    const rafId = window.requestAnimationFrame(measureTarget);
    const t1 = window.setTimeout(measureTarget, 180);
    const t2 = window.setTimeout(measureTarget, 420);

    const onViewportChange = () => measureTarget();
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    window.visualViewport?.addEventListener('resize', onViewportChange);
    window.visualViewport?.addEventListener('scroll', onViewportChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('orientationchange', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
      window.visualViewport?.removeEventListener('resize', onViewportChange);
      window.visualViewport?.removeEventListener('scroll', onViewportChange);
    };
  }, [isOpen, phase, stepIndex, activeTab, currentStep.targetSelector, measureTarget]);

  // Continuously track tooltip card size for collision-free clamping
  useLayoutEffect(() => {
    if (!isOpen || phase !== 'walkthrough' || !cardRef.current) return;
    const node = cardRef.current;
    const syncSize = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCardSize((prev) =>
          Math.abs(prev.width - rect.width) > 1 || Math.abs(prev.height - rect.height) > 1
            ? { width: rect.width, height: rect.height }
            : prev,
        );
      }
    };
    syncSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(syncSize);
      ro.observe(node);
      return () => ro.disconnect();
    }
    return undefined;
  }, [isOpen, phase, stepIndex, viewport.width, viewport.height]);

  // Keyboard navigation across both Intro and Walkthrough phases
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onComplete();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (phase === 'intro') {
          if (introSlide < totalIntroSlides - 1) {
            setIntroSlide((s) => s + 1);
          } else {
            setPhase('walkthrough');
            setStepIndex(0);
          }
        } else if (stepIndex < walkthroughSteps.length - 1) {
          setStepIndex((i) => i + 1);
        } else {
          onComplete('learn');
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (phase === 'intro') {
          if (introSlide > 0) setIntroSlide((s) => s - 1);
        } else if (stepIndex > 0) {
          setStepIndex((i) => i - 1);
        } else {
          setPhase('intro');
          setIntroSlide(totalIntroSlides - 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, phase, introSlide, stepIndex, walkthroughSteps.length, onComplete]);

  if (!isOpen || typeof document === 'undefined') return null;

  const startWalkthrough = () => {
    setPhase('walkthrough');
    setStepIndex(0);
    onSelectTab('learn');
  };

  const handleIntroTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    introTouchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleIntroTouchEnd = (e: ReactTouchEvent<HTMLDivElement>) => {
    const start = introTouchStartRef.current;
    introTouchStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (dx < 0 && introSlide < totalIntroSlides - 1) {
      setIntroSlide((s) => s + 1);
    } else if (dx > 0 && introSlide > 0) {
      setIntroSlide((s) => s - 1);
    }
  };

  // ---------------- PHASE 1: SCIENTIFIC INTRODUCTION MODAL ----------------
  if (phase === 'intro') {
    const introProgressPct = Math.round(((introSlide + 1) / totalIntroSlides) * 100);
    const isLastIntro = introSlide === totalIntroSlides - 1;

    return createPortal(
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-intro-title"
        className="onboarding-backdrop fixed inset-0 z-[95] flex items-center justify-center p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-5"
      >
        <div
          onTouchStart={handleIntroTouchStart}
          onTouchEnd={handleIntroTouchEnd}
          className="onboarding-modal-shell vintage-parchment-card relative flex max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-full max-w-[600px] flex-col overflow-hidden rounded-[20px] sm:max-h-[calc(100dvh-2.5rem)]"
        >
          {/* Top Progress Strip */}
          <div className="h-1.5 w-full shrink-0 bg-[#D7BE98]">
            <div
              className="h-full bg-gradient-to-r from-[#C86E22] via-[#EFA849] to-[#FBD17B] transition-all duration-300 ease-out"
              style={{ width: `${introProgressPct}%` }}
            />
          </div>

          {/* Sticky Compact Header with Phase Indicator */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#D9C29C] bg-[#F4E7CF]/90 px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <span className="inline-flex shrink-0 items-center gap-1 rounded-[5px] border border-[#2A1810] bg-gradient-to-b from-[#FFE38A] to-[#DF9B2C] px-2 py-0.5 text-[10.5px] font-black text-[#2A1810] shadow-[0_1px_0_#5C2E12]">
                <Brain className="h-3 w-3" />
                <span>1. Khoa học</span>
              </span>
              <span aria-hidden="true" className="text-[11px] font-bold text-[#9A7A58]">→</span>
              <button
                type="button"
                onClick={startWalkthrough}
                className="inline-flex shrink-0 items-center gap-1 rounded-[5px] border border-[#C9AA7F] bg-[#FBF4E6] px-2 py-0.5 text-[10.5px] font-bold text-[#6E5038] transition-colors hover:border-[#9E4F19] hover:text-[#2C1A0E]"
              >
                <Compass className="h-3 w-3" />
                <span>2. Chỉ dẫn</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onComplete()}
              aria-label="Đóng giới thiệu"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#C9AA7F] bg-[#FBF4E6] text-[#5B402A] transition-colors hover:border-[#9E4F19] hover:text-[#2C1A0E] focus-visible:outline-2 focus-visible:outline-[#9E4F19]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Scrollable Body (Never clips on small phones or short laptops) */}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            <div key={introSlide} className="onboarding-slide-in">
              {introSlide === 0 && (
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border-2 border-[#2A1810] bg-gradient-to-b from-[#FFE38A] via-[#F2B84B] to-[#C77B23] font-mono text-[15px] font-black text-[#2A1810] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_3px_0_#5C2E12]">
                      √3
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-extrabold tracking-wide text-[#9E4F19] uppercase">
                        Giới thiệu khoa học · Trang 1/3
                      </p>
                      <h2
                        id="onboarding-intro-title"
                        className="mt-0.5 text-[18px] leading-tight font-black text-[#2C1A0E] sm:text-[21px]"
                      >
                        Học từ vựng theo khoa học trí nhớ, không học vẹt
                      </h2>
                    </div>
                  </div>

                  <p className="text-[13px] leading-relaxed text-[#4A321F] sm:text-[13.5px]">
                    <strong>Căn 3 Study Group</strong> được thiết kế quanh thuật toán lặp lại ngắt quãng <strong>FSRS-6</strong> thế hệ mới. Thay vì bắt bạn ôn đi ôn lại hàng trăm từ mỗi ngày một cách máy móc, app đo riêng độ bền trí nhớ từng từ và chỉ nhắc đúng lúc bạn <em>sắp quên</em>.
                  </p>

                  <ForgettingCurveChart />

                  <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    <div className="rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] px-2.5 py-2 text-center">
                      <p className="font-mono text-[15px] leading-tight font-black text-[#8A4614] tabular-nums sm:text-[17px]">
                        {activeLexiconCount.toLocaleString('vi-VN')}
                      </p>
                      <p className="mt-0.5 text-[10.5px] font-semibold text-[#6E5038]">
                        Từ theo lộ trình
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] px-2.5 py-2 text-center">
                      <p className="font-mono text-[15px] leading-tight font-black text-[#8A4614] tabular-nums sm:text-[17px]">
                        G1–G9
                      </p>
                      <p className="mt-0.5 text-[10.5px] font-semibold text-[#6E5038]">
                        Dạng truy hồi sâu
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] px-2.5 py-2 text-center">
                      <p className="font-mono text-[15px] leading-tight font-black text-[#2E6B32] sm:text-[17px]">
                        Offline
                      </p>
                      <p className="mt-0.5 text-[10.5px] font-semibold text-[#6E5038]">
                        + Đồng bộ mây
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {introSlide === 1 && (
                <div className="space-y-4">
                  <div>
                    <p className="text-[11px] font-extrabold tracking-wide text-[#9E4F19] uppercase">
                      4 Cơ chế học thuộc sâu · Trang 2/3
                    </p>
                    <h2
                      id="onboarding-intro-title"
                      className="mt-0.5 text-[18px] leading-tight font-black text-[#2C1A0E] sm:text-[21px]"
                    >
                      Vì sao bạn nhớ lâu hơn chỉ với 15–20 phút/ngày?
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                    <div className="rounded-xl border-2 border-[#D2B68E] bg-[#FDF7EB] p-3 shadow-[0_2px_0_rgba(140,107,74,0.28)]">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#C9AA7F] bg-[#F3E2C1] text-[#9E4F19]">
                          <Layers className="h-4 w-4" />
                        </span>
                        <h3 className="text-[13px] font-black text-[#2C1A0E]">
                          Chia lô 5 từ (Chunking)
                        </h3>
                      </div>
                      <p className="mt-1.5 text-[12px] leading-relaxed text-[#5B402A]">
                        Tránh quá tải bộ nhớ làm việc. Từ mới phải vượt <strong>3/3 dạng G khác nhau</strong> ở chặng Luyện sâu mới tốt nghiệp vào lịch ôn dài hạn.
                      </p>
                    </div>

                    <div className="rounded-xl border-2 border-[#D2B68E] bg-[#FDF7EB] p-3 shadow-[0_2px_0_rgba(140,107,74,0.28)]">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#C9AA7F] bg-[#F3E2C1] text-[#9E4F19]">
                          <Zap className="h-4 w-4" />
                        </span>
                        <h3 className="text-[13px] font-black text-[#2C1A0E]">
                          Truy hồi đa kênh G1–G9
                        </h3>
                      </div>
                      <p className="mt-1.5 text-[12px] leading-relaxed text-[#5B402A]">
                        Không chỉ nhìn mặt chữ: nghe đoán, gõ chính tả, ghép nghĩa, điền ngữ cảnh, phân biệt từ dễ nhầm, phá bẫy giới từ &amp; paraphrase.
                      </p>
                    </div>

                    <div className="rounded-xl border-2 border-[#D2B68E] bg-[#FDF7EB] p-3 shadow-[0_2px_0_rgba(140,107,74,0.28)]">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#C48272] bg-[#F9DFD8] text-[#A23622]">
                          <ShieldAlert className="h-4 w-4" />
                        </span>
                        <h3 className="text-[13px] font-black text-[#2C1A0E]">
                          Săn Boss Leech (từ hay quên)
                        </h3>
                      </div>
                      <p className="mt-1.5 text-[12px] leading-relaxed text-[#5B402A]">
                        Từ sai lặp lại tự biến thành <strong>Boss 3 máu</strong>. Phải nhớ đúng 3 lượt cách ngày mới hạ gục — không để sót điểm mù trước ngày thi.
                      </p>
                    </div>

                    <div className="rounded-xl border-2 border-[#D2B68E] bg-[#FDF7EB] p-3 shadow-[0_2px_0_rgba(140,107,74,0.28)]">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#8BB59E] bg-[#E3F3E7] text-[#2A5F39]">
                          <Target className="h-4 w-4" />
                        </span>
                        <h3 className="text-[13px] font-black text-[#2C1A0E]">
                          Canh ngày thi &amp; XP thật
                        </h3>
                      </div>
                      <p className="mt-1.5 text-[12px] leading-relaxed text-[#5B402A]">
                        Tự giới hạn lịch ôn trước ngày thi THPT, hỗ trợ <strong>Easy Days</strong> và chống cày XP ảo (chỉ thưởng thật khi truy hồi từ trí nhớ dài hạn).
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {introSlide === 2 && (
                <div className="space-y-4">
                  <div>
                    <p className="text-[11px] font-extrabold tracking-wide text-[#9E4F19] uppercase">
                      Trải nghiệm &amp; công cụ · Trang 3/3
                    </p>
                    <h2
                      id="onboarding-intro-title"
                      className="mt-0.5 text-[18px] leading-tight font-black text-[#2C1A0E] sm:text-[21px]"
                    >
                      Sẵn sàng chinh phục theo lộ trình của bạn
                    </h2>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-start gap-3 rounded-xl border border-[#C9AA7F] bg-[#FDF7EB] p-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#C9AA7F] bg-[#F5E4C3] text-[#9E4F19]">
                        <Compass className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-[13px] font-black text-[#2C1A0E]">
                          3 Vòng xoay xúc giác &amp; Đấu Trường 2D
                        </h3>
                        <p className="mt-0.5 text-[12px] leading-relaxed text-[#5B402A]">
                          Xoay chọn 11 chủ đề, 9 dạng G1–G9 và <strong>11 cấp Boss</strong> mở sẵn cùng chế độ Luyện Đề THPT — không làm xáo trộn lịch ôn FSRS-6.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 rounded-xl border border-[#C9AA7F] bg-[#FDF7EB] p-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#C9AA7F] bg-[#F5E4C3] text-[#9E4F19]">
                        <Sparkles className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-[13px] font-black text-[#2C1A0E]">
                          Gia sư AI bôi đen tra nghĩa tức thì
                        </h3>
                        <p className="mt-0.5 text-[12px] leading-relaxed text-[#5B402A]">
                          Bôi đen bất kỳ từ hoặc câu nào trên màn hình (kể cả trong Kho từ mở rộng) để giải thích ngữ cảnh, tạo mẹo nhớ và lưu vào <strong>Tự lưu AI</strong>.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 rounded-xl border border-[#C9AA7F] bg-[#FDF7EB] p-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#C9AA7F] bg-[#F5E4C3] text-[#2E6B32]">
                        <WifiOff className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-[13px] font-black text-[#2C1A0E]">
                          Học mọi lúc — Kéo lướt mượt trên điện thoại &amp; PC
                        </h3>
                        <p className="mt-0.5 text-[12px] leading-relaxed text-[#5B402A]">
                          Dữ liệu lưu cục bộ offline (IndexedDB) + đồng bộ đám mây giữa các máy. Kéo lướt thanh điều hướng hoặc vuốt ngang để chuyển tab mượt mà.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Active Mode Confirmation Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#B88435] bg-[#FBEEC8] px-3.5 py-2.5 text-xs">
                    <span className="font-bold text-[#4A2B11]">
                      Lộ trình đang chọn:{' '}
                      <span className="font-black text-[#8A4614]">{levelSummary.badge}</span>
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#6E5038]">
                      {levelSummary.detail}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sticky Compact Footer — Zero wrapping glitches on 360px phones */}
          <div className="shrink-0 border-t border-[#D9C29C] bg-[#EFE2C6] px-4 py-3 sm:px-5">
            {/* Slide Dots */}
            <div className="mb-2.5 flex items-center justify-center gap-1.5" aria-label="Tiến độ giới thiệu">
              {[0, 1, 2].map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setIntroSlide(idx)}
                  aria-label={`Trang giới thiệu ${idx + 1}/3`}
                  aria-current={introSlide === idx ? 'step' : undefined}
                  className={`h-2 rounded-full transition-all duration-200 ${
                    introSlide === idx
                      ? 'w-7 bg-[#B86524]'
                      : idx < introSlide
                        ? 'w-2 bg-[#C98A55]'
                        : 'w-2 bg-[#C4AC86]'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onComplete()}
                className="shrink-0 rounded-lg px-2 py-2 text-xs font-bold text-[#6E5038] whitespace-nowrap transition-colors hover:bg-[#E1CEAC] hover:text-[#2C1A0E]"
              >
                Bỏ qua
              </button>

              <div className="flex shrink-0 items-center gap-2">
                {introSlide > 0 && (
                  <button
                    type="button"
                    onClick={() => setIntroSlide((s) => Math.max(0, s - 1))}
                    aria-label="Trang trước"
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] px-2.5 text-xs font-bold text-[#4A321F] whitespace-nowrap transition-colors hover:border-[#9E4F19] sm:px-3"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Trước</span>
                  </button>
                )}

                {!isLastIntro ? (
                  <button
                    type="button"
                    onClick={() => setIntroSlide((s) => Math.min(totalIntroSlides - 1, s + 1))}
                    className="vintage-amber-btn tactile-press inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold text-[#FFF8EB] whitespace-nowrap"
                  >
                    <span>Tiếp theo</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startWalkthrough}
                    className="vintage-amber-btn tactile-press inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold text-[#FFF8EB] whitespace-nowrap sm:px-4"
                  >
                    <span>Chỉ dẫn chi tiết</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>,
      document.body,
    );
  }

  // ---------------- PHASE 2: INTERACTIVE SPOTLIGHT WALKTHROUGH ----------------
  const Icon = currentStep.icon;
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === walkthroughSteps.length - 1;
  const progressPct = Math.round(((stepIndex + 1) / walkthroughSteps.length) * 100);
  const isCompact = viewport.width < 768;

  // Compute spotlight cutout clamped strictly inside visual viewport
  const cutout = targetRect
    ? {
        x: Math.max(4, Math.min(viewport.width - 12, targetRect.left - SPOTLIGHT_PAD)),
        y: Math.max(4, Math.min(viewport.height - 12, targetRect.top - SPOTLIGHT_PAD)),
        w: Math.max(
          24,
          Math.min(viewport.width - 8, targetRect.width + SPOTLIGHT_PAD * 2),
        ),
        h: Math.max(
          24,
          Math.min(viewport.height - 8, targetRect.height + SPOTLIGHT_PAD * 2),
        ),
      }
    : null;

  // Compute collision-free numeric card coordinates (never flips transform/top-left!)
  const cardWidth = Math.min(isCompact ? viewport.width - VIEWPORT_MARGIN * 2 : 396, viewport.width - VIEWPORT_MARGIN * 2);
  const estH = Math.min(cardSize.height || 310, viewport.height - VIEWPORT_MARGIN * 2);
  const gap = isCompact ? 12 : 16;

  let cardTop = Math.round((viewport.height - estH) / 2);
  let cardLeft = Math.round((viewport.width - cardWidth) / 2);
  let cardMaxHeight = viewport.height - VIEWPORT_MARGIN * 2;

  if (cutout) {
    const spaceAbove = cutout.y - VIEWPORT_MARGIN - gap;
    const spaceBelow = viewport.height - (cutout.y + cutout.h) - VIEWPORT_MARGIN - gap;
    const spaceRight = viewport.width - (cutout.x + cutout.w) - VIEWPORT_MARGIN - gap;
    const spaceLeft = cutout.x - VIEWPORT_MARGIN - gap;

    if (isCompact) {
      // On mobile, strictly pick the side with more room & constrain maxHeight so it NEVER overlaps target
      const targetInBottomDock = cutout.y > viewport.height * 0.62;
      const placeAbove = targetInBottomDock || (spaceAbove > spaceBelow && spaceAbove >= 180);
      if (placeAbove) {
        cardMaxHeight = Math.max(190, Math.min(viewport.height - 40, spaceAbove));
        const usedH = Math.min(estH, cardMaxHeight);
        cardTop = Math.max(VIEWPORT_MARGIN, cutout.y - gap - usedH);
      } else {
        cardMaxHeight = Math.max(190, Math.min(viewport.height - 40, spaceBelow));
        cardTop = Math.min(
          viewport.height - VIEWPORT_MARGIN - Math.min(estH, cardMaxHeight),
          cutout.y + cutout.h + gap,
        );
        cardTop = Math.max(VIEWPORT_MARGIN, cardTop);
      }
      cardLeft = Math.round((viewport.width - cardWidth) / 2);
    } else {
      let chosen: PreferredPlacement = currentStep.placement;
      if (chosen === 'right' && spaceRight < cardWidth) {
        chosen = spaceBelow >= 230 ? 'bottom' : spaceAbove >= 230 ? 'top' : 'left';
      } else if (chosen === 'left' && spaceLeft < cardWidth) {
        chosen = spaceRight >= cardWidth ? 'right' : spaceBelow >= 230 ? 'bottom' : 'top';
      } else if (chosen === 'bottom' && spaceBelow < Math.min(estH, 260)) {
        chosen = spaceAbove >= Math.min(estH, 260) ? 'top' : spaceRight >= cardWidth ? 'right' : 'bottom';
      } else if (chosen === 'top' && spaceAbove < Math.min(estH, 260)) {
        chosen = spaceBelow >= Math.min(estH, 260) ? 'bottom' : spaceRight >= cardWidth ? 'right' : 'top';
      }

      if (chosen === 'right') {
        cardLeft = cutout.x + cutout.w + gap;
        cardTop = cutout.y + cutout.h / 2 - estH / 2;
      } else if (chosen === 'left') {
        cardLeft = cutout.x - cardWidth - gap;
        cardTop = cutout.y + cutout.h / 2 - estH / 2;
      } else if (chosen === 'top') {
        cardLeft = cutout.x + cutout.w / 2 - cardWidth / 2;
        cardMaxHeight = Math.max(200, Math.min(viewport.height - 32, spaceAbove));
        cardTop = cutout.y - gap - Math.min(estH, cardMaxHeight);
      } else {
        cardLeft = cutout.x + cutout.w / 2 - cardWidth / 2;
        cardMaxHeight = Math.max(200, Math.min(viewport.height - 32, spaceBelow));
        cardTop = cutout.y + cutout.h + gap;
      }

      cardLeft = Math.max(
        VIEWPORT_MARGIN,
        Math.min(viewport.width - cardWidth - VIEWPORT_MARGIN, cardLeft),
      );
      cardTop = Math.max(
        VIEWPORT_MARGIN,
        Math.min(viewport.height - Math.min(estH, cardMaxHeight) - VIEWPORT_MARGIN, cardTop),
      );
    }
  } else {
    cardMaxHeight = Math.max(220, viewport.height - VIEWPORT_MARGIN * 2);
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
      className="fixed inset-0 z-[95]"
      style={{
        width: `${viewport.width}px`,
        height: `${viewport.height}px`,
        top: `${viewport.offsetTop}px`,
        left: `${viewport.offsetLeft}px`,
      }}
    >
      {/* Click-blocking transparent shield (avoids accidental dismissal on mobile taps) */}
      <div
        aria-hidden="true"
        className={`fixed inset-0 ${cutout ? 'bg-transparent' : 'bg-[#120A05]/76 backdrop-blur-[2px]'}`}
      />

      {/* Single Synchronized Spotlight Cutout + Antique Brass Glow Ring (frame-locked!) */}
      {cutout && (
        <div
          aria-hidden="true"
          className="onboarding-spotlight-ring pointer-events-none fixed rounded-[14px]"
          style={{
            top: `${Math.round(cutout.y)}px`,
            left: `${Math.round(cutout.x)}px`,
            width: `${Math.round(cutout.w)}px`,
            height: `${Math.round(cutout.h)}px`,
          }}
        />
      )}

      {/* Floating Vintage Parchment Guidance Card */}
      <div
        ref={cardRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          top: `${Math.round(cardTop)}px`,
          left: `${Math.round(cardLeft)}px`,
          width: `${Math.round(cardWidth)}px`,
          maxHeight: `${Math.round(cardMaxHeight)}px`,
        }}
        className="onboarding-tour-card vintage-parchment-card fixed z-[97] flex flex-col overflow-hidden rounded-[20px]"
      >
        {/* Top Progress Strip */}
        <div className="h-1.5 w-full shrink-0 bg-[#D7BE98]">
          <div
            className="h-full bg-gradient-to-r from-[#C86E22] via-[#EFA849] to-[#FBD17B] transition-all duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Scrollable Content Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 items-start gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] text-[#9E4F19]">
                <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <p className="font-mono text-[10.5px] font-bold text-[#9E4F19] tabular-nums sm:text-[11px]">
                  Chỉ dẫn {stepIndex + 1}/{walkthroughSteps.length} · {currentStep.sectionLabel}
                </p>
                <h2
                  id="onboarding-tour-title"
                  className="mt-0.5 text-[15px] leading-snug font-black text-[#2C1A0E] sm:text-[16.5px]"
                >
                  {currentStep.title}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onComplete()}
              aria-label="Đóng hướng dẫn"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#C9AA7F] bg-[#EFE3CB] text-[#5B402A] transition-colors hover:border-[#9E4F19] hover:text-[#2C1A0E]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="mt-2.5 text-[12.5px] leading-relaxed text-[#4A321F] sm:text-[13px]">
            {currentStep.summary}
          </p>

          <ul className="mt-2.5 space-y-1.5 text-[12px] leading-relaxed text-[#5B402A]">
            {currentStep.bullets.map((bullet, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B86524]"
                />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>

          <div className="mt-3 rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] px-3 py-2 text-[11.5px] leading-relaxed text-[#4A321F]">
            <span className="font-extrabold text-[#9E4F19]">Mẹo: </span>
            {currentStep.beginnerTip}
          </div>
        </div>

        {/* Compact Single-Row Footer (Never breaks layout on 360px phones) */}
        <div className="shrink-0 border-t border-[#D9C29C] bg-[#EFE2C6] px-3.5 py-2.5 sm:px-5 sm:py-3">
          <div className="mb-2 flex items-center justify-center gap-1" aria-label="Tiến độ chỉ dẫn">
            {walkthroughSteps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Chuyển tới bước ${idx + 1}: ${s.title}`}
                aria-current={idx === stepIndex ? 'step' : undefined}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  idx === stepIndex
                    ? 'w-5 bg-[#B86524]'
                    : idx < stepIndex
                      ? 'w-1.5 bg-[#C98A55]'
                      : 'w-1.5 bg-[#C4AC86]'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-1.5">
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => onComplete()}
                className="rounded-lg px-2 py-1.5 text-[11.5px] font-bold text-[#6E5038] whitespace-nowrap transition-colors hover:bg-[#E1CEAC] hover:text-[#2C1A0E]"
              >
                Bỏ qua
              </button>
              {isLastStep && (
                <button
                  type="button"
                  onClick={() => {
                    onComplete();
                    onOpenFullGuide();
                  }}
                  className="hidden rounded-lg px-2 py-1.5 text-[11.5px] font-bold text-[#9E4F19] whitespace-nowrap transition-colors hover:bg-[#E1CEAC] sm:inline-flex"
                >
                  Sổ tay
                </button>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (isFirstStep) {
                    setPhase('intro');
                    setIntroSlide(totalIntroSlides - 1);
                  } else {
                    setStepIndex((i) => Math.max(0, i - 1));
                  }
                }}
                aria-label={isFirstStep ? 'Xem lại phần khoa học' : 'Bước trước'}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#C9AA7F] bg-[#FBF4E6] px-2 text-[11.5px] font-bold text-[#4A321F] whitespace-nowrap transition-colors hover:border-[#9E4F19] sm:px-2.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {isFirstStep ? 'Khoa học' : 'Trước'}
                </span>
              </button>

              {!isLastStep ? (
                <button
                  type="button"
                  onClick={() => setStepIndex((i) => Math.min(walkthroughSteps.length - 1, i + 1))}
                  className="vintage-amber-btn tactile-press inline-flex h-8 items-center gap-1 rounded-lg px-3 text-[11.5px] font-extrabold text-[#FFF8EB] whitespace-nowrap sm:px-3.5"
                >
                  <span>Tiếp</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onComplete('learn')}
                  className="vintage-amber-btn tactile-press inline-flex h-8 items-center gap-1 rounded-lg px-3 text-[11.5px] font-extrabold text-[#FFF8EB] whitespace-nowrap sm:px-3.5"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Vào học ngay</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
