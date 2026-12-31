import {
  BarChart3,
  BookOpen,
  Gamepad2,
  Library,
  Settings,
  Swords,
  type LucideIcon,
} from 'lucide-react';
import type { TabId } from '../types';
import { VintageBrandPlaque } from './BrandMark';
import { VintageLeatherSealEmblem } from './VintageOrnaments';

export interface NavItemConfig {
  id: TabId;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  stepHint: string;
}

export const NAV_ITEMS: readonly NavItemConfig[] = [
  {
    id: 'learn',
    label: 'Học mới',
    shortLabel: 'Học mới',
    icon: BookOpen,
    stepHint: 'Nạp từ theo chủ đề',
  },
  {
    id: 'arena',
    label: 'Ôn tập',
    shortLabel: 'Ôn tập',
    icon: Swords,
    stepHint: 'Lịch ôn thông minh',
  },
  {
    id: 'practice',
    label: 'Games',
    shortLabel: 'Games',
    icon: Gamepad2,
    stepHint: 'Đấu Trường Tu Tiên 2D',
  },
  {
    id: 'lexicon',
    label: 'Kho từ',
    shortLabel: 'Kho từ',
    icon: Library,
    stepHint: 'Tra cứu & Sổ tay',
  },
  {
    id: 'analytics',
    label: 'Phân tích',
    shortLabel: 'Phân tích',
    icon: BarChart3,
    stepHint: 'Tiến độ ghi nhớ',
  },
  {
    id: 'settings',
    label: 'Cài đặt',
    shortLabel: 'Cài đặt',
    icon: Settings,
    stepHint: 'Tùy chỉnh & Đồng bộ',
  },
] as const;

interface SidebarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  lexiconCount: number;
  dueCount: number;
  remainingNewToday: number;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  lexiconCount,
  dueCount,
  remainingNewToday,
}: SidebarProps) {
  return (
    <aside className="vintage-wood-sidebar hidden lg:sticky lg:top-0 lg:z-20 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#87603B] lg:shadow-[4px_0_20px_rgba(8,4,1,0.52)]">
      {/* Carved Antique Bronze Nameplate + Book-Spine Gold-Foil Band */}
      <div className="relative flex h-16 items-center border-b border-[#755336]/80 px-4">
        <VintageBrandPlaque />
        <div
          aria-hidden="true"
          className="vintage-spine-band pointer-events-none absolute inset-x-3 -bottom-[2px]"
        />
      </div>

      {/* Primary navigation — Carved Wood, Saddle-Stitch & Antique Gold active highlight */}
      <nav
        aria-label="Điều hướng chính"
        className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4"
      >
        {NAV_ITEMS.map((item, idx) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <div key={item.id}>
              {idx === 3 && (
                <div
                  aria-hidden="true"
                  className="vintage-spine-band my-2.5 opacity-80"
                />
              )}
              <button
                type="button"
                data-tour={`nav-${item.id}`}
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`tactile-press group relative flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E4B476] ${
                  isActive
                    ? 'border border-[#C89354] bg-gradient-to-b from-[#4B2E1C] to-[#311B10] text-[#F5D69E] shadow-[inset_0_1px_0_rgba(248,212,158,0.28),0_2px_6px_rgba(0,0,0,0.38)]'
                    : 'border border-transparent text-[#C7AD91] hover:bg-[#382316]/80 hover:text-[#F6E8D5]'
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                      isActive
                        ? 'text-[#EBB873]'
                        : 'text-[#A28467] group-hover:text-[#E4B476]'
                    }`}
                  />
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </span>
                {item.id === 'learn' && remainingNewToday > 0 && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                      isActive
                        ? 'bg-[#6A4024]/70 text-[#FBE0AF]'
                        : 'bg-[#362115] text-[#C8AD8E]'
                    }`}
                  >
                    {remainingNewToday}
                  </span>
                )}
                {item.id === 'arena' && dueCount > 0 && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                      isActive
                        ? 'bg-[#B05F22] text-[#FFF6E5]'
                        : 'bg-[#4C2A14] text-[#F2BA74]'
                    }`}
                  >
                    {dueCount}
                  </span>
                )}
                {item.id === 'lexicon' && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                      isActive
                        ? 'bg-[#6A4024]/70 text-[#FBE0AF]'
                        : 'bg-[#362115] text-[#B89D80]'
                    }`}
                  >
                    {lexiconCount}
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </nav>

      {/* Quiet Vintage Walnut Attribution with Embossed Leather/Bookplate Oval Crest */}
      <div className="relative border-t border-[#845E3A]/80 bg-[#1B100A]/60 px-4 pt-2.5 pb-3.5 shadow-[inset_0_1px_0_rgba(228,180,118,0.16)]">
        <div
          aria-hidden="true"
          className="vintage-spine-band pointer-events-none absolute inset-x-3 -top-[2px]"
        />
        <div className="mb-1.5 flex justify-center">
          <VintageLeatherSealEmblem
            label="CĂN 3"
            className="h-8 w-28 text-[#D8A86C]/70"
          />
        </div>
        <p className="text-center font-vintage text-xs font-semibold text-[#EAD5B8]">
          Sổ tay từ vựng Căn 3
        </p>
        <p className="mt-0.5 text-center text-[11px] text-[#AD9072]">
          Hội ae Căn 3 · Trường Nhật
        </p>
      </div>
    </aside>
  );
}
