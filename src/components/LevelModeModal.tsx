import React from 'react';
import { ArrowRight, CheckCircle2, Sprout, Terminal, Zap } from 'lucide-react';
import type { StudyLevelMode } from '../types';

interface LevelModeModalProps {
  isOpen: boolean;
  totalCount: number;
  universityCount: number;
  hackerCount: number;
  onSelectMode: (mode: StudyLevelMode) => void;
}

export const LevelModeModal: React.FC<LevelModeModalProps> = ({
  isOpen,
  totalCount,
  universityCount,
  hackerCount,
  onSelectMode,
}) => {
  if (!isOpen) return null;

  const skippedForPro = Math.max(0, totalCount - universityCount);
  const skippedForHacker = Math.max(0, totalCount - hackerCount);

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-[#120A05]/72 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-mode-modal-title"
    >
      <div className="vintage-parchment-card animate-sheet-up max-h-[88vh] w-full max-w-4xl overflow-y-auto rounded-3xl p-6 shadow-2xl sm:p-8">
        {/* Header */}
        <div className="mb-6 text-center">
          <p className="text-xs font-semibold text-[#9E4F19]">
            Căn 3 Study Group · Phân cấp 3 chế độ
          </p>
          <h2
            id="level-mode-modal-title"
            className="font-vintage mt-1.5 text-xl font-bold tracking-tight text-[#2C1A0E] sm:text-2xl"
          >
            Chọn cấp độ chinh phục từ vựng của bạn
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-xs leading-relaxed text-[#5B402A] sm:text-sm">
            Tự do chuyển đổi giữa <strong className="text-[#2C1A0E]">Noob — Pro — Hacker</strong> bất cứ lúc nào ngay trên màn hình học mà không mất tiến độ đã lưu.
          </p>
        </div>

        {/* 3 Crisp Tactile Level Cards */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Option 1: FOUNDATION -> Noob (B1+) */}
          <button
            type="button"
            onClick={() => onSelectMode('FOUNDATION')}
            className="tactile-press group flex flex-col justify-between rounded-3xl border border-[#C9AA7F] bg-[#FBF4E6] p-5 text-left transition-colors hover:border-[#4F775A] hover:bg-[#F5E8CE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F775A]"
          >
            <div>
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#4F775A]/45 bg-[#DFEBDC] text-[#233E2A]">
                  <Sprout className="h-5 w-5" />
                </div>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#5B402A] tabular-nums">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#4F775A]" />
                  B1+ · {totalCount.toLocaleString('vi-VN')} từ
                </span>
              </div>

              <h3 className="font-vintage text-lg font-bold text-[#2C1A0E]">
                Noob <span className="font-mono text-sm font-semibold text-[#6E5038]">(B1+)</span>
              </h3>
              <p className="mt-1 text-xs font-semibold text-[#4B311D]">
                Toàn bộ kho từ B1–C2
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[#5B402A]">
                Xây nền tảng vững chắc từ B1 đến C2, không bỏ sót bất kỳ từ học thuật hay collocation quan trọng nào.
              </p>

              <ul className="mt-4 space-y-2 text-xs text-[#5B402A]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B6347]" />
                  <span>Giữ trọn 100% kho từ B1, B2, C1, C2</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B6347]" />
                  <span>Phù hợp ôn toàn diện từ gốc lên cao</span>
                </li>
              </ul>
            </div>

            <div className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-[#C9AA7F] bg-[#EFE3CB] px-4 py-2.5 text-xs font-bold text-[#2C1A0E] transition-colors group-hover:border-[#4F775A] group-hover:bg-[#DFEBDC] group-hover:text-[#233E2A]">
              <span>Chọn mức Noob</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </div>
          </button>

          {/* Option 2: UNIVERSITY -> Pro (B2+) */}
          <button
            type="button"
            onClick={() => onSelectMode('UNIVERSITY')}
            className="tactile-press group flex flex-col justify-between rounded-3xl border border-[#9E4F19]/75 bg-[#FBF4E6] p-5 text-left ring-1 ring-[#9E4F19]/20 transition-colors hover:border-[#9E4F19] hover:bg-[#F5E8CE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E4F19]"
          >
            <div>
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#B86524]/50 bg-[#F4E3C5] text-[#9E4F19]">
                  <Zap className="h-5 w-5" />
                </div>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#5B402A] tabular-nums">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#9E4F19]" />
                  B2+ · {universityCount.toLocaleString('vi-VN')} từ
                </span>
              </div>

              <h3 className="font-vintage text-lg font-bold text-[#2C1A0E]">
                Pro <span className="font-mono text-sm font-semibold text-[#6E5038]">(B2+)</span>
              </h3>
              <p className="mt-1 text-xs font-semibold text-[#4B311D]">
                Lọc bỏ B1, tập trung B2–C2
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[#5B402A]">
                Dành cho người đã vững B1 muốn tăng tốc thẳng vào vốn từ B2, C1, C2 chuyên sâu cho thi phân hóa &amp; đại học.
              </p>

              <ul className="mt-4 space-y-2 text-xs text-[#5B402A]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9E4F19]" />
                  <span>
                    Tự động bỏ qua {skippedForPro.toLocaleString('vi-VN')} từ B1 đã quen
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9E4F19]" />
                  <span>Tối ưu thời gian ôn tập với kho B2–C2</span>
                </li>
              </ul>
            </div>

            <div className="vintage-amber-btn mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold text-[#FFF6E5]">
              <span>Chọn mức Pro</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </div>
          </button>

          {/* Option 3: GOAT -> Hacker (C1+) */}
          <button
            type="button"
            onClick={() => onSelectMode('GOAT')}
            className="tactile-press group flex flex-col justify-between rounded-3xl border border-[#C9AA7F] bg-[#FBF4E6] p-5 text-left transition-colors hover:border-[#9E4F19] hover:bg-[#F5E8CE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E4F19]"
          >
            <div>
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#B3884D] bg-[#EFE3CB] text-[#7A4A12]">
                  <Terminal className="h-5 w-5" />
                </div>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#5B402A] tabular-nums">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#B86524]" />
                  C1+ · {hackerCount.toLocaleString('vi-VN')} từ
                </span>
              </div>

              <h3 className="font-vintage text-lg font-bold text-[#2C1A0E]">
                Hacker{' '}
                <span className="font-mono text-sm font-semibold text-[#6E5038]">
                  (C1+)
                </span>
              </h3>
              <p className="mt-1 text-xs font-semibold text-[#4B311D]">
                Full từ hiếm &amp; học thuật C1–C2
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[#5B402A]">
                Phá đảo tinh hoa C1–C2, thành ngữ sắc bén và collocation cấp cao dành cho mục tiêu IELTS 7.5+ / HSG / 9.5+.
              </p>

              <ul className="mt-4 space-y-2 text-xs text-[#5B402A]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A5316]" />
                  <span>
                    Lọc bỏ {skippedForHacker.toLocaleString('vi-VN')} từ B1–B2, giữ 100% tinh hoa C1–C2
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A5316]" />
                  <span>Đủ 9 minigame + đáp án nhiễu thông minh mọi chủ đề</span>
                </li>
              </ul>
            </div>

            <div className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-[#C9AA7F] bg-[#EFE3CB] px-4 py-2.5 text-xs font-bold text-[#2C1A0E] transition-colors group-hover:border-[#9E4F19] group-hover:bg-[#F4E3C5]">
              <span>Chọn mức Hacker</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </div>
          </button>
        </div>

        <p className="mt-5 text-center text-[11px] text-[#6E5038]">
          Lịch sử ôn tập FSRS-6 của toàn bộ kho từ luôn được giữ nguyên và tự động đồng bộ đám mây khi bạn đổi cấp độ.
        </p>
      </div>
    </div>
  );
};
