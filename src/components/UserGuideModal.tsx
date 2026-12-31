import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Database,
  Gamepad2,
  HelpCircle,
  Keyboard,
  Search,
  Sparkles,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { TabId } from '../types';

export interface UserGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab: (tab: TabId) => void;
  onStartTour?: () => void;
}

type GuideSectionId =
  | 'quickstart'
  | 'glossary'
  | 'tabs'
  | 'games'
  | 'shortcuts'
  | 'data';

interface GuideSectionMeta {
  id: GuideSectionId;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
}

const GUIDE_SECTIONS: readonly GuideSectionMeta[] = [
  {
    id: 'quickstart',
    label: '1. Bắt đầu nhanh',
    shortLabel: 'Bắt đầu',
    icon: Compass,
  },
  {
    id: 'glossary',
    label: '2. Giải mã ký hiệu',
    shortLabel: 'Ký hiệu',
    icon: Sparkles,
  },
  {
    id: 'tabs',
    label: '3. Công dụng 6 Tab',
    shortLabel: '6 Tab',
    icon: BookOpen,
  },
  {
    id: 'games',
    label: '4. 9 Game & Điểm',
    shortLabel: '9 Game',
    icon: Gamepad2,
  },
  {
    id: 'shortcuts',
    label: '5. Phím tắt & Mẹo',
    shortLabel: 'Phím tắt',
    icon: Keyboard,
  },
  {
    id: 'data',
    label: '6. Offline & Sao lưu',
    shortLabel: 'Dữ liệu',
    icon: Database,
  },
];

interface GlossaryEntry {
  term: string;
  shortMeaning: string;
  detail: string;
  keywords: string;
}

const GLOSSARY_ENTRIES: readonly GlossaryEntry[] = [
  {
    term: 'FSRS-6',
    shortMeaning: 'Thuật toán lặp lại ngắt quãng thông minh',
    detail:
      'Tự tính ngày ôn tối ưu cho từng từ dựa trên lịch sử trả lời của bạn. Từ dễ sẽ giãn khoảng cách nhanh (vài tuần đến vài tháng), từ khó được nhắc lại sớm hơn đúng lúc bạn sắp quên.',
    keywords: 'fsrs thuat toan lich on spacing srs',
  },
  {
    term: 'S (Stability — Độ ổn định)',
    shortMeaning: 'Số ngày bạn giữ được từ ở mức nhớ 90%',
    detail:
      'Ví dụ S = 14d nghĩa là sau 14 ngày bạn vẫn còn ~90% khả năng nhớ từ đó. Mốc quan trọng: S < 3d (Hình thành) · 3–13d (Quen thuộc) · S ≥ 14d (Vững — tính điều kiện lên cấp) · S ≥ 45d (Trí nhớ dài hạn).',
    keywords: 's stability do on dinh ngay vung dai han',
  },
  {
    term: 'R(t, S) & K̂ (Vốn từ nhớ thực)',
    shortMeaning: 'Xác suất còn nhớ ngay lúc này & tổng từ thực trong đầu',
    detail:
      'Thay vì chỉ đếm số từ đã lướt qua, app cộng dồn xác suất nhớ thực Rᵢ của mọi từ đang học để ra K̂ = Σ Rᵢ. Chỉ số này tăng lên bền vững khi bạn ôn đều đặn.',
    keywords: 'r k hat k_hat von tu nho thuc retrievability',
  },
  {
    term: 'R* (Mục tiêu duy trì — mặc định 90%)',
    shortMeaning: 'Ngưỡng trí nhớ bạn muốn hệ thống giữ',
    detail:
      'Điều chỉnh từ 85%–93% ở Tab Cài đặt. Đặt 90% là cân bằng nhất; giai đoạn gần kỳ thi THPT có thể nâng lên 92%–93% để ôn chắc hơn (số thẻ ôn mỗi ngày sẽ tăng nhẹ).',
    keywords: 'r* desired retention muc tieu duy tri 90%',
  },
  {
    term: 'D (Difficulty) & Lapses',
    shortMeaning: 'Độ khó cá nhân (1–10) & số lần quên từ',
    detail:
      'Mỗi khi bạn trả lời sai ở giai đoạn REVIEW, Lapses tăng lên 1. Lưu ý: khi học từ mới ở bước LEARNING [10p, 30p], trả lời sai KHÔNG bị phạt độ khó D để bạn thoải mái làm quen.',
    keywords: 'd difficulty do kho lapses quen loi',
  },
  {
    term: 'Boss Leech (Thẻ hay quên)',
    shortMeaning: 'Từ bị quên từ 4 lần trở lên (lapses ≥ 4)',
    detail:
      'App tự đưa từ khó nhằn vào Bảng Truy Nã Boss Leech (Tab 4) với thanh máu 3 nấc. Khi bạn vượt qua 3 lượt ôn cách ngày (Good/Easy) và S ≥ 14d, Boss bị hạ và thưởng +50 XP Bứt phá.',
    keywords: 'boss leech truy na thanh mau 4 lan quen',
  },
  {
    term: '4 Cổng kỹ năng F1–F4',
    shortMeaning: '4 chiều làm chủ toàn diện 1 từ vựng',
    detail:
      'F1: Nhận diện nghĩa cốt lõi · F2: Dùng đúng trong ngữ cảnh câu (Cloze) · F3: Nghe hiểu & gõ chính tả · F4: Phân biệt cận đồng nghĩa & phá bẫy đề thi. Đủ 4 cổng + S ≥ 21d = Làm chủ kiểm chứng.',
    keywords: 'f1 f2 f3 f4 cong ky nang lam chu kiem chung',
  },
  {
    term: 'True Retention (7d / 30d)',
    shortMeaning: 'Tỷ lệ nhớ thật khi ôn cách ngày (t ≥ 1 ngày)',
    detail:
      'Chỉ tính các lượt ôn cách lần trước ít nhất 1 ngày (loại bỏ lượt ôn lại trong cùng ngày) để đo chính xác hiệu quả ghi nhớ dài hạn và đối chiếu với vạch mục tiêu R*.',
    keywords: 'true retention ty le nho thuc phan tich',
  },
  {
    term: 'DUE & RELEARNING',
    shortMeaning: 'Thẻ đến hạn hôm nay & thẻ cần học lại ngay',
    detail:
      'RELEARNING là các từ vừa trả lời sai hoặc đang ở bước ngắn 10p/30p; DUE là các từ đã tới lịch ôn hôm nay. Đấu trường ôn luôn ưu tiên xử lý RELEARNING trước rồi tới DUE.',
    keywords: 'due relearning den han hoc lai hang doi',
  },
  {
    term: 'Exam Countdown & Easy Days',
    shortMeaning: 'Chế độ đếm ngược ngày thi THPT & ngày giảm tải',
    detail:
      'Chọn ngày thi ở Tab Cài đặt: khi còn ≤ 45 ngày, app tự nén khoảng ôn tối đa để kịp quét lại toàn bộ kho từ trước giờ G. Easy Days giúp đánh dấu những ngày bận học trên lớp trong tuần (T2–CN).',
    keywords: 'exam countdown ngay thi thpt easy days giam tai',
  },
];

interface TabOverviewItem {
  tabId: TabId;
  title: string;
  whenToUse: string;
  highlights: string;
}

const TAB_OVERVIEWS: readonly TabOverviewItem[] = [
  {
    tabId: 'learn',
    title: 'Tab 1 · Học mới (Lô 5 từ nối tiếp)',
    whenToUse: 'Khi muốn nạp từ vựng mới vào trí nhớ.',
    highlights:
      'Mỗi lô gồm 5 từ: Bước 1 chỉ hiện 4 thông tin gọn (từ, âm thanh, từ loại/CEFR, nghĩa lõi) chống quá tải -> Bước 2 test nhanh G1 & G2/G3. Có nút "Đã biết từ này" để đẩy thẳng +14 ngày. Mặc định Không giới hạn số từ/ngày.',
  },
  {
    tabId: 'arena',
    title: 'Tab 2 · Đấu trường ôn (Smart Review Arena)',
    whenToUse: 'Ưu tiên số 1 mỗi ngày để không bị dồn nợ thẻ.',
    highlights:
      'Tự chọn trò chơi phù hợp nhất (G1–G9) theo điểm yếu của từng từ. Có nút Hoàn tác (Undo) nếu lỡ bấm nhầm và bảng giải thích ngay lập tức sau mỗi câu.',
  },
  {
    tabId: 'practice',
    title: 'Tab 3 · Games (Đấu Trường Tu Tiên 2D)',
    whenToUse: 'Khi muốn luyện phản xạ từ vựng cực nhanh và thử sức với 6 Boss Tu Tiên.',
    highlights:
      'Gồm 6 cấp Boss mở sẵn hoàn toàn (thuần kỹ năng, không cày cuốc) với 2 nguồn từ: Ôn tuần tự từ đã học và Thử thách nhảy thẳng C2 / C1–C2 / Idiom B2+. Hỗ trợ Toàn màn hình, Xoay ngang, giữ nguyên lịch ôn FSRS-6.',
  },
  {
    tabId: 'lexicon',
    title: 'Tab 4 · Kho từ & Sổ tay (2.000 từ)',
    whenToUse: 'Tra từ, lọc theo chủ đề, ghi chú mẹo nhớ (Mnemonic) hoặc nhập thêm file Word.',
    highlights:
      'Lọc đa chiều theo chủ đề tiếng Việt, Cụm dễ nhầm, CEFR, Nhóm từ, Vật lý 12 và Trạng thái trí nhớ. Khi ở chế độ Pro (B2+) hoặc Hacker (C1+) có thêm ô tick "Hiện cả từ cấp thấp hơn (để tra cứu)" mà không đưa vào lịch ôn.',
  },
  {
    tabId: 'analytics',
    title: 'Tab 5 · Phân tích trí nhớ (Retention Analytics)',
    whenToUse: 'Cuối tuần hoặc sau vài ngày ôn để soi điểm yếu.',
    highlights:
      'Gồm 4 khối: K̂ & True Retention 7d/30d so với R*, Biểu đồ 5 tầng độ ổn định S, Heatmap điểm yếu 4 chiều (Chủ đề / CEFR / Nhóm từ / Vật lý 12) và Dự báo tải ôn 14 ngày tới.',
  },
  {
    tabId: 'settings',
    title: 'Tab 6 · Cài đặt & Hồ sơ',
    whenToUse: 'Chỉnh trình độ, hạn mức, giọng UK/US, ngày thi THPT và sao lưu JSON.',
    highlights:
      'Có nút Xuất/Nhập JSON để chuyển máy, Nạp Demo để trải nghiệm ngay 9 game & biểu đồ, và bấm vào logo √3 để mở bảng Kiểm định toán học FSRS-6.',
  },
];

interface GameOverviewItem {
  code: string;
  name: string;
  tier: 'Lõi (G1–G4)' | 'Nâng cao (G5–G9)';
  gate: string;
  desc: string;
}

const GAME_OVERVIEWS: readonly GameOverviewItem[] = [
  {
    code: 'G1',
    name: 'Phản xạ Chữ–Nghĩa',
    tier: 'Lõi (G1–G4)',
    gate: 'F1',
    desc: 'Chọn nhanh nghĩa chuẩn trong 4 phương án (dùng phím 1–4). Dùng cho từ mới và kiểm tra tốc độ phản xạ.',
  },
  {
    code: 'G2',
    name: 'Điệp viên Âm thanh',
    tier: 'Lõi (G1–G4)',
    gate: 'F3',
    desc: 'Nghe phát âm UK/US (1.0x hoặc chậm 0.75x) rồi chọn hoặc gõ lại cụm từ để luyện tai & chính tả.',
  },
  {
    code: 'G3',
    name: 'Ghép cụm tốc độ',
    tier: 'Lõi (G1–G4)',
    gate: 'F2',
    desc: 'Ghép các cặp từ/cụm tiếng Anh với nghĩa tiếng Việt theo lô 4–5 từ ở vòng 2 của Học mới.',
  },
  {
    code: 'G4',
    name: 'Truy hồi chủ động (Wordle)',
    tier: 'Lõi (G1–G4)',
    gate: 'F1 · F3',
    desc: 'Tự gõ lại từ tiếng Anh từ gợi ý nghĩa/ví dụ; có chấm khớp thông minh & gợi ý từng chữ khi bí.',
  },
  {
    code: 'G5',
    name: 'Điền khuyết ngữ cảnh kép',
    tier: 'Nâng cao (G5–G9)',
    gate: 'F2',
    desc: 'Đục lỗ từ ngay trong câu Thực tế (Ex1) hoặc luân phiên sang câu Vật lý 12 (Ex2) để gắn từ vào ngữ cảnh thật.',
  },
  {
    code: 'G6',
    name: 'Thám tử Phá bẫy đề thi',
    tier: 'Nâng cao (G5–G9)',
    gate: 'F4',
    desc: 'Phát hiện và sửa các bẫy hay gặp trong đề THPT/IELTS: giới từ, collocation, chính tả, danh từ đếm được, đa nghĩa.',
  },
  {
    code: 'G7',
    name: 'Đấu trường Cận đồng nghĩa',
    tier: 'Nâng cao (G5–G9)',
    gate: 'F4',
    desc: 'So sánh trực diện các từ trong cùng cụm dễ nhầm kèm "Khiên So Sánh 2 Dòng" chỉ rõ khác biệt sắc thái.',
  },
  {
    code: 'G8',
    name: 'Kiến trúc sư Câu',
    tier: 'Nâng cao (G5–G9)',
    gate: 'F2 · F4',
    desc: 'Lắp ghép cụm từ đúng trật tự cú pháp và collocation hoàn chỉnh.',
  },
  {
    code: 'G9',
    name: 'Lò rèn Paraphrase',
    tier: 'Nâng cao (G5–G9)',
    gate: 'F4',
    desc: 'Viết lại/thay thế cụm diễn đạt tương đương bằng từ vựng học thuật C1–C2 mục tiêu.',
  },
];

export function UserGuideModal({
  isOpen,
  onClose,
  onNavigateTab,
  onStartTour,
}: UserGuideModalProps) {
  const [activeSection, setActiveSection] =
    useState<GuideSectionId>('quickstart');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!normalizedSearch) return null;
    const glossaryMatches = GLOSSARY_ENTRIES.filter((entry) =>
      `${entry.term} ${entry.shortMeaning} ${entry.detail} ${entry.keywords}`
        .toLowerCase()
        .includes(normalizedSearch),
    );
    const tabMatches = TAB_OVERVIEWS.filter((t) =>
      `${t.title} ${t.whenToUse} ${t.highlights}`
        .toLowerCase()
        .includes(normalizedSearch),
    );
    const gameMatches = GAME_OVERVIEWS.filter((g) =>
      `${g.code} ${g.name} ${g.tier} ${g.gate} ${g.desc}`
        .toLowerCase()
        .includes(normalizedSearch),
    );
    return {
      glossaryMatches,
      tabMatches,
      gameMatches,
      total: glossaryMatches.length + tabMatches.length + gameMatches.length,
    };
  }, [normalizedSearch]);

  if (!isOpen) return null;

  const handleJump = (tab: TabId) => {
    onClose();
    onNavigateTab(tab);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-guide-title"
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#120A05]/72 p-3 backdrop-blur-sm sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="vintage-parchment-card flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl"
      >
        {/* Top Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#D4BA94] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#9E4F19]">
              Căn 3 Study Group · Hướng dẫn sử dụng nhanh
            </p>
            <h2
              id="user-guide-title"
              className="font-vintage mt-0.5 text-lg font-bold tracking-tight text-[#2C1A0E] sm:text-xl"
            >
              Hiểu rõ toàn bộ tính năng &amp; ký hiệu trong 3 phút
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {onStartTour && (
              <button
                type="button"
                onClick={onStartTour}
                className="vintage-amber-btn tactile-press inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#FFF6E5] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E4F19]"
              >
                <Compass className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Chạy Tour chỉ dẫn</span>
                <span className="sm:hidden">Tour</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng hướng dẫn sử dụng"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#C9AA7F] bg-[#EFE3CB] text-[#5B402A] transition-colors hover:border-[#9E4F19] hover:text-[#2C1A0E] focus-visible:outline-2 focus-visible:outline-[#9E4F19]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Instant Search Bar across Guide */}
        <div className="border-b border-[#D4BA94] bg-[#EFE3CB]/75 px-5 py-3 sm:px-6">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A694A]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Gõ thứ bạn chưa hiểu (vd: FSRS, K̂, R*, Boss Leech, F1, G7, B1, sao lưu)..."
              aria-label="Tìm kiếm trong hướng dẫn sử dụng"
              className="w-full rounded-lg border border-[#BFA07A] bg-[#FBF4E6] py-2 pr-3 pl-9 text-sm text-[#2C1A0E] placeholder:text-[#8A694A] focus:border-[#9E4F19] focus:outline-none"
            />
          </div>
        </div>

        {/* Body: Left Chapter Rail (Desktop) + Mobile Tab Strip + Scrollable Content */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Chapter Navigation */}
          {!searchResults && (
            <nav
              aria-label="Mục lục hướng dẫn"
              className="flex shrink-0 gap-1 overflow-x-auto border-b border-[#D4BA94] bg-[#EFE3CB]/60 p-2 md:w-56 md:flex-col md:overflow-x-visible md:overflow-y-auto md:border-r md:border-b-0 md:p-3"
            >
              {GUIDE_SECTIONS.map((sec) => {
                const Icon = sec.icon;
                const active = activeSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveSection(sec.id)}
                    aria-current={active ? 'step' : undefined}
                    className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'vintage-amber-btn text-[#FFF6E5]'
                        : 'text-[#5B402A] hover:bg-[#E6D4B6] hover:text-[#2C1A0E]'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        active ? 'text-[#FFF6E5]' : 'text-[#8A694A]'
                      }`}
                    />
                    <span className="md:hidden">{sec.shortLabel}</span>
                    <span className="hidden md:inline">{sec.label}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* Reading Pane */}
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            {/* Search Results View */}
            {searchResults ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#5B402A]">
                    Tìm thấy{' '}
                    <span className="font-mono font-bold text-[#9E4F19] tabular-nums">
                      {searchResults.total}
                    </span>{' '}
                    kết quả cho “{searchQuery.trim()}”
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs font-semibold text-[#9E4F19] hover:underline"
                  >
                    Xóa tìm kiếm
                  </button>
                </div>

                {searchResults.total === 0 ? (
                  <p className="rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] p-5 text-sm text-[#5B402A]">
                    Chưa có mục khớp từ khóa này. Thử gõ: FSRS, S, R*, Boss
                    Leech, F1–F4, G5, G7, B1 hoặc JSON.
                  </p>
                ) : (
                  <>
                    {searchResults.glossaryMatches.length > 0 && (
                      <div className="space-y-3">
                        <h3 className="text-xs font-bold text-[#6E5038]">
                          Thuật ngữ &amp; ký hiệu
                        </h3>
                        <div className="divide-y divide-[#D4BA94] rounded-xl border border-[#C9AA7F] bg-[#FBF4E6]">
                          {searchResults.glossaryMatches.map((item) => (
                            <div key={item.term} className="p-4">
                              <p className="text-sm font-bold text-[#2C1A0E]">
                                {item.term}{' '}
                                <span className="font-normal text-[#6E5038]">
                                  — {item.shortMeaning}
                                </span>
                              </p>
                              <p className="mt-1 text-xs leading-relaxed text-[#5B402A]">
                                {item.detail}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {searchResults.tabMatches.length > 0 && (
                      <div className="space-y-3">
                        <h3 className="text-xs font-bold text-[#6E5038]">
                          Các Tab trong ứng dụng
                        </h3>
                        <div className="divide-y divide-[#D4BA94] rounded-xl border border-[#C9AA7F] bg-[#FBF4E6]">
                          {searchResults.tabMatches.map((t) => (
                            <div
                              key={t.tabId}
                              className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-[#2C1A0E]">
                                  {t.title}
                                </p>
                                <p className="mt-1 text-xs leading-relaxed text-[#5B402A]">
                                  {t.highlights}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleJump(t.tabId)}
                                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#C9AA7F] bg-[#EFE3CB] px-3 py-1.5 text-xs font-semibold text-[#8F4817] whitespace-nowrap hover:border-[#9E4F19]"
                              >
                                <span>Mở tab</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {searchResults.gameMatches.length > 0 && (
                      <div className="space-y-3">
                        <h3 className="text-xs font-bold text-[#6E5038]">
                          Hệ thống 9 trò chơi
                        </h3>
                        <div className="divide-y divide-[#D4BA94] rounded-xl border border-[#C9AA7F] bg-[#FBF4E6]">
                          {searchResults.gameMatches.map((g) => (
                            <div key={g.code} className="p-4">
                              <p className="text-sm font-bold text-[#2C1A0E]">
                                <span className="font-mono text-[#9E4F19]">
                                  {g.code}
                                </span>{' '}
                                · {g.name}{' '}
                                <span className="font-mono text-xs font-normal text-[#6E5038]">
                                  ({g.tier} · Cổng {g.gate})
                                </span>
                              </p>
                              <p className="mt-1 text-xs leading-relaxed text-[#5B402A]">
                                {g.desc}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : activeSection === 'quickstart' ? (
              /* ================= SECTION 1: QUICK START ================= */
              <div className="space-y-6">
                <div>
                  <h3 className="font-vintage text-base font-bold text-[#2C1A0E]">
                    Quy trình học chuẩn mỗi ngày (15–20 phút)
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#6E5038]">
                    Bạn không cần tự ghi chép lịch ôn — chỉ cần đi theo đúng 3
                    bước bên dưới mỗi ngày, thuật toán FSRS-6 sẽ tự lo phần còn
                    lại.
                  </p>
                </div>

                <ol className="space-y-3">
                  <li className="rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-sm font-bold text-[#2C1A0E]">
                          Bước 1. Dọn thẻ đến hạn ở Đấu trường ôn
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#5B402A]">
                          Luôn ưu tiên xử lý các thẻ <strong>DUE</strong> trước
                          để trí nhớ không bị rơi rụng. App tự chọn trò chơi hợp
                          nhất (G1–G9) và giãn lịch ôn dài dần sau mỗi lần bạn
                          nhớ đúng.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleJump('arena')}
                        className="vintage-amber-btn inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#FFF6E5] whitespace-nowrap"
                      >
                        <span>Mở Đấu trường</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>

                  <li className="rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-sm font-bold text-[#2C1A0E]">
                          Bước 2. Nạp từ mới theo từng lô 5 từ
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#5B402A]">
                          Mỗi lượt chỉ học gọn <strong>5 từ</strong> (xem 4
                          thông tin cốt lõi → test nhanh 2 vòng). Chế độ mặc
                          định là <strong>Không giới hạn</strong>: học xong 1
                          lô, còn sức bạn bấm{' '}
                          <em>“Học tiếp 5 từ mới →”</em> liên tục bao nhiêu lô
                          tùy thích.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleJump('learn')}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#C9AA7F] bg-[#EFE3CB] px-3 py-1.5 text-xs font-semibold text-[#2C1A0E] whitespace-nowrap hover:border-[#9E4F19]"
                      >
                        <span>Vào Học mới</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>

                  <li className="rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-sm font-bold text-[#2C1A0E]">
                          Bước 3. Thử thách phản xạ tại Tab 3 · Games (khi rảnh)
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#5B402A]">
                          Vào <strong>Đấu Trường Tu Tiên 2D</strong> đấu với 6
                          Boss mở sẵn bằng kho từ đã học hoặc nhảy thẳng{' '}
                          <strong>C1–C2 / Idiom B2+</strong> — cộng XP thưởng mà
                          không ảnh hưởng lịch ôn FSRS-6.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleJump('practice')}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#C9AA7F] bg-[#EFE3CB] px-3 py-1.5 text-xs font-semibold text-[#2C1A0E] whitespace-nowrap hover:border-[#9E4F19]"
                      >
                        <span>Vào Games</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                </ol>

                {/* 3-Level Mode Explanation */}
                <div className="rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] p-4">
                  <p className="text-sm font-bold text-[#2C1A0E]">
                    Chọn đúng 1 trong 3 cấp độ: Noob — Pro — Hacker
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-[#4F775A]/45 bg-[#DFEBDC] p-3">
                      <p className="text-xs font-bold text-[#233E2A]">
                        Noob (B1+) · Trọn kho B1–C2
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#39553F]">
                        Toàn bộ kho từ B1–C2. Phù hợp khi muốn xây nền tảng và
                        rà soát trọn vẹn 2.000 từ học thuật.
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#B86524]/45 bg-[#F4E3C5] p-3">
                      <p className="text-xs font-bold text-[#7D3B10]">
                        Pro (B2+) · Chuyên sâu B2–C2
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#5B402A]">
                        Lọc bỏ B1 khỏi lịch học &amp; ôn để tập trung thẳng vào
                        vốn từ B2–C2 phân hóa cao.
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#C9AA7F] bg-[#EFE3CB] p-3">
                      <p className="text-xs font-bold text-[#2C1A0E]">
                        Hacker (C1+) · Tinh hoa C1–C2
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#5B402A]">
                        Full từ hiếm &amp; học thuật C1–C2. Chuyển qua lại giữa
                        3 mức <strong>không bao giờ xóa</strong> tiến độ cũ.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : activeSection === 'glossary' ? (
              /* ================= SECTION 2: GLOSSARY ================= */
              <div className="space-y-4">
                <div>
                  <h3 className="font-vintage text-base font-bold text-[#2C1A0E]">
                    Giải mã nhanh các ký hiệu &amp; thuật ngữ trong app
                  </h3>
                  <p className="mt-1 text-xs text-[#6E5038]">
                    Mọi chỉ số bạn thấy trên bảng điều khiển, thẻ học và tab
                    Phân tích đều được giải thích bằng tiếng Việt dễ hiểu dưới
                    đây.
                  </p>
                </div>

                <div className="divide-y divide-[#D4BA94] rounded-xl border border-[#C9AA7F] bg-[#FBF4E6]">
                  {GLOSSARY_ENTRIES.map((entry) => (
                    <div key={entry.term} className="p-4">
                      <p className="text-sm font-bold text-[#2C1A0E]">
                        <span className="font-mono text-[#9E4F19]">
                          {entry.term}
                        </span>
                        <span className="mx-2 text-[#BFA07A]">·</span>
                        <span className="font-semibold text-[#4A321F]">
                          {entry.shortMeaning}
                        </span>
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#5B402A]">
                        {entry.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : activeSection === 'tabs' ? (
              /* ================= SECTION 3: 6 TABS ================= */
              <div className="space-y-4">
                <div>
                  <h3 className="font-vintage text-base font-bold text-[#2C1A0E]">
                    Bản đồ 6 Tab trong Căn 3 Study Group
                  </h3>
                  <p className="mt-1 text-xs text-[#6E5038]">
                    Bấm nút <strong>Mở tab</strong> ở bất kỳ dòng nào để đi
                    thẳng tới màn hình đó.
                  </p>
                </div>

                <div className="divide-y divide-[#D4BA94] rounded-xl border border-[#C9AA7F] bg-[#FBF4E6]">
                  {TAB_OVERVIEWS.map((item) => (
                    <div
                      key={item.tabId}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-bold text-[#2C1A0E]">
                          {item.title}
                        </p>
                        <p className="text-xs font-medium text-[#9E4F19]">
                          Khi nào dùng: {item.whenToUse}
                        </p>
                        <p className="text-xs leading-relaxed text-[#5B402A]">
                          {item.highlights}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleJump(item.tabId)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#C9AA7F] bg-[#EFE3CB] px-3 py-1.5 text-xs font-semibold text-[#2C1A0E] whitespace-nowrap transition-colors hover:border-[#9E4F19] hover:text-[#9E4F19]"
                      >
                        <span>Mở tab</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : activeSection === 'games' ? (
              /* ================= SECTION 4: 9 GAMES & GAMIFICATION ================= */
              <div className="space-y-5">
                <div>
                  <h3 className="font-vintage text-base font-bold text-[#2C1A0E]">
                    9 Trò chơi (G1–G9) &amp; Cơ chế XP / Streak chống cày ảo
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#6E5038]">
                    Trong Đấu trường ôn, bạn không cần tự chọn game — hệ thống
                    tự điều phối game khó dần theo độ ổn định S và đánh đúng
                    cổng F1–F4 bạn còn thiếu.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {GAME_OVERVIEWS.map((g) => (
                    <div
                      key={g.code}
                      className="rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] p-3.5"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-xs font-bold text-[#2C1A0E]">
                          <span className="font-mono text-[#9E4F19]">
                            {g.code}
                          </span>{' '}
                          · {g.name}
                        </p>
                        <span className="shrink-0 font-mono text-[11px] text-[#6E5038]">
                          {g.gate}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#5B402A]">
                        {g.desc}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="space-y-2.5 rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] p-4">
                  <p className="text-sm font-bold text-[#2C1A0E]">
                    Cách tính XP, Lên cấp &amp; Chuỗi ngày (Streak)
                  </p>
                  <ul className="space-y-2 text-xs leading-relaxed text-[#5B402A]">
                    <li>
                      <strong>• XP thưởng cho trí nhớ thật:</strong> Ôn đúng sau
                      nhiều ngày (7–30+ ngày) nhận hệ số XP cao gấp 1.5x–2.0x so
                      với bấm lại trong ngày. Không có X2 XP theo giờ hay trừ
                      tim gây áp lực.
                    </li>
                    <li>
                      <strong>• Lên cấp điều kiện kép (10 cấp):</strong> Phải
                      đạt đồng thời cả mốc <strong>XP</strong> và số từ nhớ vững{' '}
                      <strong className="font-mono">S ≥ 14 ngày</strong> mới lên
                      cấp.
                    </li>
                    <li>
                      <strong>• Chuỗi thông minh &amp; Khiên Đóng Băng:</strong>{' '}
                      Chỉ cần hoàn thành 10 lượt ôn/ngày (hoặc dọn sạch thẻ đến
                      hạn) là giữ chuỗi. Cứ 5 ngày đúng hạn nhận 1 Khiên Đóng
                      Băng (tối đa 2 khiên). Nếu lỡ đứt chuỗi khi hết khiên, bạn
                      vẫn có <strong>24h Chuộc chuỗi</strong>.
                    </li>
                  </ul>
                </div>
              </div>
            ) : activeSection === 'shortcuts' ? (
              /* ================= SECTION 5: SHORTCUTS & TIPS ================= */
              <div className="space-y-5">
                <div>
                  <h3 className="font-vintage text-base font-bold text-[#2C1A0E]">
                    Phím tắt thao tác nhanh &amp; Mẹo học hiệu quả
                  </h3>
                  <p className="mt-1 text-xs text-[#6E5038]">
                    Khi dùng máy tính, các phím tắt giúp bạn ôn nhanh gấp đôi mà
                    ít phải di chuột.
                  </p>
                </div>

                <div className="overflow-hidden rounded-xl border border-[#C9AA7F] bg-[#FBF4E6]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#EFE3CB] text-[#6E5038]">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Phím</th>
                        <th className="px-4 py-2.5 font-semibold">Tác dụng</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D4BA94] text-[#4A321F]">
                      <tr>
                        <td className="px-4 py-2.5 font-mono font-bold text-[#9E4F19]">
                          R
                        </td>
                        <td className="px-4 py-2.5">
                          Đọc lại phát âm tiếng Anh tốc độ chuẩn (1.0x)
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-mono font-bold text-[#9E4F19]">
                          S
                        </td>
                        <td className="px-4 py-2.5">
                          Đọc chậm rõ âm (0.75x) để nghe kỹ nối âm / trọng âm
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-mono font-bold text-[#9E4F19]">
                          1 · 2 · 3 · 4
                        </td>
                        <td className="px-4 py-2.5">
                          Chọn nhanh đáp án trắc nghiệm A / B / C / D
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-mono font-bold text-[#9E4F19]">
                          Enter
                        </td>
                        <td className="px-4 py-2.5">
                          Nộp câu trả lời gõ phím hoặc chuyển sang câu tiếp theo
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-mono font-bold text-[#9E4F19]">
                          Esc
                        </td>
                        <td className="px-4 py-2.5">
                          Đóng cửa sổ chi tiết từ hoặc bảng hướng dẫn
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="space-y-2.5 rounded-xl border border-[#C9AA7F] bg-[#FBF4E6] p-4 text-xs leading-relaxed text-[#5B402A]">
                  <p className="text-sm font-bold text-[#2C1A0E]">
                    4 mẹo nhỏ rất đáng dùng
                  </p>
                  <p>
                    <strong>1. Nút “Đã biết từ này” ở Tab Học mới:</strong> Nếu
                    gặp từ quá quen, bấm nút này và gõ đúng 100% không gợi ý —
                    từ sẽ nhảy thẳng lên REVIEW (+14 ngày), tiết kiệm thời gian.
                  </p>
                  <p>
                    <strong>2. Tự ghi Mnemonic (mẹo nhớ) &amp; Bỏ qua từ:</strong>{' '}
                    Bấm vào bất kỳ từ nào ở Tab Kho từ để xem đủ 6 cột (nghĩa,
                    đồng/trái nghĩa, ví dụ thực tế &amp; Vật lý 12, bẫy), viết
                    mẹo nhớ riêng hoặc tạm ẩn từ không muốn ôn.
                  </p>
                  <p>
                    <strong>3. Chấm điểm thông minh &amp; Hoàn tác:</strong> Ở
                    câu gõ chữ, nếu chỉ gõ nhầm 1 ký tự nhẹ app sẽ nhắc chỉnh
                    chứ không đánh trượt oan; nếu lỡ tay chọn nhầm trong Đấu
                    trường, bấm <strong>Hoàn tác</strong> ở góc trên để chấm
                    lại.
                  </p>
                  <p>
                    <strong>4. Kiểm định toán học FSRS-6:</strong> Trong Tab
                    Cài đặt, bấm vào biểu tượng <strong>√3</strong> ở khung Giới
                    thiệu để tự chạy thử 3 vector kiểm chứng công thức FSRS-6.
                  </p>
                </div>
              </div>
            ) : (
              /* ================= SECTION 6: OFFLINE & BACKUP ================= */
              <div className="space-y-5">
                <div>
                  <h3 className="font-vintage text-base font-bold text-[#2C1A0E]">
                    Lưu trữ Offline, Chuyển máy &amp; Chế độ trải nghiệm Demo
                  </h3>
                  <p className="mt-1 text-xs text-[#6E5038]">
                    Toàn bộ 2.000 từ và tiến độ của bạn được lưu an toàn ngay
                    trên thiết bị (IndexedDB), không cần đăng nhập hay internet
                    khi ôn bài.
                  </p>
                </div>

                <div className="divide-y divide-[#D4BA94] rounded-xl border border-[#C9AA7F] bg-[#FBF4E6]">
                  <div className="p-4">
                    <p className="text-sm font-bold text-[#2C1A0E]">
                      1. Chuyển tiến độ học sang máy tính hoặc điện thoại khác
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#5B402A]">
                      Vì dữ liệu nằm cục bộ trên từng trình duyệt, khi đổi thiết
                      bị (hoặc trước khi xóa lịch sử trình duyệt), bạn vào{' '}
                      <strong>Tab 6 Cài đặt → Xuất JSON</strong> để tải file
                      sao lưu. Sang máy mới chỉ cần bấm{' '}
                      <strong>Nhập JSON</strong> là khôi phục nguyên vẹn từ
                      vựng, lịch ôn và XP.
                    </p>
                  </div>

                  <div className="p-4">
                    <p className="text-sm font-bold text-[#2C1A0E]">
                      2. Nạp thêm bộ từ mới (.docx / .html / .json)
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#5B402A]">
                      App đã nạp sẵn 2.000 từ ngay khi mở. Nếu sau này nhóm Căn
                      3 phát hành thêm bộ từ mới, bạn vào{' '}
                      <strong>Tab 4 Kho từ → Nhập file</strong> rồi chọn chế độ{' '}
                      <strong>Gộp nối tiếp</strong> để thêm từ mới mà vẫn giữ
                      nguyên tiến độ học cũ.
                    </p>
                  </div>

                  <div className="p-4">
                    <p className="text-sm font-bold text-[#2C1A0E]">
                      3. Muốn xem trước cả 9 game &amp; biểu đồ ngay lập tức?
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#5B402A]">
                      Vào <strong>Tab 6 Cài đặt → Nạp Demo</strong>.
                      App sẽ tự sao lưu tiến độ thật của bạn trước rồi tạo dữ
                      liệu mẫu 14 ngày để bạn trải nghiệm toàn bộ biểu đồ Phân
                      tích, Boss Leech và G7/G9. Xem xong bấm{' '}
                      <strong>Xóa dữ liệu Demo</strong> để quay lại dữ liệu thật
                      100%.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => handleJump('settings')}
                    className="vintage-amber-btn inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-[#FFF6E5] whitespace-nowrap"
                  >
                    <span>Đi tới Tab Cài đặt &amp; Sao lưu</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D4BA94] bg-[#EFE3CB]/85 px-5 py-3 sm:px-6">
          <p className="flex items-center gap-1.5 text-xs text-[#6E5038]">
            <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[#9E4F19]" />
            <span>
              Có thể mở lại bảng Hướng dẫn bất cứ lúc nào ở góc trên màn hình.
            </span>
          </p>
          <button
            type="button"
            onClick={onClose}
            className="vintage-amber-btn tactile-press rounded-xl px-4 py-1.5 text-xs font-bold text-[#FFF6E5] whitespace-nowrap"
          >
            Đã hiểu, đóng hướng dẫn
          </button>
        </div>
      </div>
    </div>
  );
}
