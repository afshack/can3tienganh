import React from 'react';
import { Sprout, Terminal, Zap } from 'lucide-react';
import type { StudyLevelMode } from '../types';
import { LEVEL_MODE_META, STUDY_LEVEL_MODES } from '../engine/queue';

interface LevelModeSwitcherProps {
  mode: StudyLevelMode;
  onChange: (mode: StudyLevelMode) => void;
  counts?: Partial<Record<StudyLevelMode, number>>;
  showCounts?: boolean;
  compact?: boolean;
  variant?: 'default' | 'cozy';
  className?: string;
}

const MODE_ICONS: Record<
  StudyLevelMode,
  React.ComponentType<{ className?: string }>
> = {
  FOUNDATION: Sprout,
  UNIVERSITY: Zap,
  GOAT: Terminal,
};

export const LevelModeSwitcher: React.FC<LevelModeSwitcherProps> = ({
  mode,
  onChange,
  counts,
  showCounts = false,
  compact = false,
  variant = 'default',
  className = '',
}) => {
  const isCozy = variant === 'cozy';
  return (
    <div
      role="group"
      aria-label="Chọn cấp độ học tập Noob, Pro hoặc Hacker"
      className={`vintage-wood-tray inline-grid max-w-full grid-cols-3 items-center gap-1.5 ${
        isCozy ? 'rounded-2xl p-1.5 shadow-[inset_0_2px_6px_rgba(0,0,0,0.62),0_1px_0_rgba(240,196,136,0.18)]' : 'rounded-xl p-1.5'
      } ${className}`}
    >
      {STUDY_LEVEL_MODES.map((id) => {
        const meta = LEVEL_MODE_META[id];
        const Icon = MODE_ICONS[id];
        const isActive = mode === id;
        const count = counts?.[id];
        const tooltip =
          typeof count === 'number'
            ? `${meta.displayName} · ${count.toLocaleString('vi-VN')} từ — ${meta.shortDesc}`
            : `${meta.displayName} — ${meta.shortDesc}`;

        return (
          <button
            key={id}
            type="button"
            aria-pressed={isActive}
            title={tooltip}
            onClick={() => onChange(id)}
            className={`tactile-press inline-flex min-w-0 items-center justify-center gap-1.5 rounded-[10px] font-bold whitespace-nowrap transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E4B476] ${
              compact
                ? 'px-2.5 py-1.5 text-xs'
                : isCozy
                  ? 'px-3 py-2.5 text-[13px] sm:px-4 sm:text-sm'
                  : 'px-3 py-2 text-xs sm:px-3.5 sm:text-[13px]'
            } ${
              isActive
                ? isCozy
                  ? 'cozy-mode-active'
                  : 'vintage-amber-btn text-[#FFF6E5]'
                : 'border border-[#6B4A30] bg-gradient-to-b from-[#493020] to-[#342015] text-[#DFC8AB] shadow-[inset_0_1px_0_rgba(255,222,178,0.14),0_1px_3px_rgba(0,0,0,0.42)] hover:border-[#8D6540] hover:from-[#573926] hover:to-[#3E271A] hover:text-[#FFF3DF]'
            }`}
          >
            <Icon
              className={`${compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} shrink-0 ${
                isActive ? 'text-[#FFECC8]' : 'text-[#CFA472]'
              }`}
            />
            <span className="shrink-0">{meta.name}</span>
            {!isCozy && (
              <span
                className={`hidden font-mono text-[10px] font-semibold tracking-tight sm:inline ${
                  isActive ? 'text-[#FFE8C2]/90' : 'text-[#B59573]'
                }`}
              >
                {meta.badge}
              </span>
            )}
            {showCounts && !isCozy && typeof count === 'number' && (
              <span
                className={`hidden font-mono text-[10px] font-medium tabular-nums md:inline ${
                  isActive ? 'text-[#FFE8C2]/85' : 'text-[#A68564]'
                }`}
              >
                {count.toLocaleString('vi-VN')}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
