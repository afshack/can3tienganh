import { Cloud } from 'lucide-react';
import type { CloudSession, CloudSyncStatus } from '../engine/cloudSync';
import type { TabId } from '../types';
import { VintageBrandPlaque, VintageHeadphonesIcon } from './BrandMark';
import { NAV_ITEMS } from './Sidebar';

interface MobileHeaderProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenGuide: () => void;
  cloudSession: CloudSession | null;
  cloudSyncStatus: CloudSyncStatus;
  onOpenCloudAccount: () => void;
}

export function MobileHeader({
  soundEnabled,
  onToggleSound,
  onOpenGuide,
  cloudSession,
  cloudSyncStatus,
  onOpenCloudAccount,
}: MobileHeaderProps) {
  return (
    <header className="vintage-wood-rail sticky top-0 z-30 border-b border-[#8B623D] px-3 shadow-[0_3px_12px_rgba(8,4,1,0.52)] lg:hidden">
      <div
        aria-hidden="true"
        className="vintage-spine-band pointer-events-none absolute inset-x-4 -bottom-[1.5px]"
      />
      <div className="flex h-14 items-center justify-between gap-2">
        {/* Zone 1: Carved double-bronze nameplate √3 Căn 3 Study */}
        <VintageBrandPlaque compact />

        {/* Zone 2: Recessed walnut account status chip */}
        <button
          type="button"
          onClick={onOpenCloudAccount}
          aria-label={
            cloudSession
              ? `Tài khoản đám mây ${cloudSession.username}`
              : 'Lưu mây / Đăng nhập'
          }
          className="tactile-press inline-flex h-9 max-w-[132px] min-w-0 items-center gap-1.5 rounded-lg border border-[#745134] bg-[#23140C] px-2.5 text-[11px] font-semibold whitespace-nowrap text-[#ECD9BE] shadow-[inset_0_2px_4px_rgba(0,0,0,0.55)] hover:border-[#A87A48] focus-visible:outline-2 focus-visible:outline-[#E4B476]"
        >
          {cloudSession ? (
            <>
              <span
                aria-hidden="true"
                className={`h-2 w-2 shrink-0 rounded-full ${
                  cloudSyncStatus === 'synced'
                    ? 'bg-[#64B852] shadow-[0_0_6px_rgba(100,184,82,0.75)]'
                    : cloudSyncStatus === 'syncing'
                      ? 'bg-[#E4B476]'
                      : cloudSyncStatus === 'offline'
                        ? 'bg-[#D98236]'
                        : 'bg-[#D9534F]'
                }`}
              />
              <span className="truncate font-mono text-[11.5px]">
                @{cloudSession.username}
              </span>
            </>
          ) : (
            <>
              <Cloud className="h-3.5 w-3.5 shrink-0 text-[#D8A86E]" />
              <span className="truncate">Lưu mây</span>
            </>
          )}
        </button>

        {/* Zone 3: Vintage brass headphones + embossed antique ? button */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={
              soundEnabled
                ? 'Tắt âm thanh hiệu ứng'
                : 'Bật âm thanh hiệu ứng'
            }
            className={`tactile-press flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-[#3F281A] focus-visible:outline-2 focus-visible:outline-[#E4B476] ${
              soundEnabled ? 'text-[#D8A86E]' : 'text-[#876B52]'
            }`}
          >
            <VintageHeadphonesIcon enabled={soundEnabled} className="h-6 w-6" />
          </button>

          <button
            type="button"
            data-tour="btn-guide"
            onClick={onOpenGuide}
            aria-label="Mở hướng dẫn sử dụng"
            className="tactile-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#8E653E] bg-gradient-to-b from-[#4C3120] to-[#2C1A10] font-vintage text-sm font-bold text-[#E8C088] shadow-[inset_0_1px_0_rgba(255,222,172,0.32),0_2px_4px_rgba(0,0,0,0.48)] hover:border-[#C29056] hover:text-[#FFF0D4] focus-visible:outline-2 focus-visible:outline-[#E4B476]"
          >
            ?
          </button>
        </div>
      </div>
    </header>
  );
}

interface MobileBottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
}

const MOBILE_LABELS: Record<TabId, string> = {
  learn: 'Học mới',
  arena: 'Ôn tập',
  practice: 'Games',
  lexicon: 'Kho từ',
  analytics: 'Phân tích',
  settings: 'Cài đặt',
};

export function MobileBottomNav({
  activeTab,
  onSelectTab,
}: MobileBottomNavProps) {
  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === activeTab),
  );

  return (
    <div className="vintage-wood-rail pointer-events-none fixed inset-x-0 bottom-0 z-30 border-t border-[#8B623D]/80 px-1 pt-1 pb-[max(0.45rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(6,3,1,0.54)] lg:hidden">
      <nav
        aria-label="Điều hướng di động"
        className="pointer-events-auto mx-auto max-w-xl"
      >
        <div className="relative grid grid-cols-6">
          {/* Smooth sliding active indicator */}
          <div
            aria-hidden="true"
            className="liquid-tab-indicator pointer-events-none absolute inset-y-0.5 left-0 rounded-xl"
            style={{
              width: `${100 / NAV_ITEMS.length}%`,
              transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
            }}
          />

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-tour={`nav-${item.id}`}
                onClick={() => onSelectTab(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`tactile-press relative z-10 flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1.5 text-[10.5px] leading-tight font-semibold focus-visible:outline-2 focus-visible:outline-[#E4B476] ${
                  isActive
                    ? 'text-[#F5D092]'
                    : 'text-[#B99E82] hover:text-[#EED9BD]'
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className="max-w-full truncate whitespace-nowrap">
                  {MOBILE_LABELS[item.id]}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
