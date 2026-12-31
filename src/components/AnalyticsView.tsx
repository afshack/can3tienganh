import { useState } from 'react';
import {
  Activity,
  BarChart3,
  CalendarClock,
  Grid2x2,
  HelpCircle,
  Swords,
} from 'lucide-react';
import type {
  HeatmapCell,
  RetentionAnalyticsResult,
  StabilityTierBar,
  TrueRetentionWindow,
} from '../engine/gamification';
import { getLevelModeMeta } from '../engine/queue';
import type { TabId } from '../types';
import {
  VintageFilmCameraSketch,
  VintageLensScaleRule,
} from './VintageOrnaments';

export interface AnalyticsViewProps {
  analytics: RetentionAnalyticsResult;
  onNavigate: (tab: TabId) => void;
}

type HeatmapDimension = 'topics' | 'cefr' | 'groups' | 'physics' | 'all';

const STABILITY_COLORS: Record<
  StabilityTierBar['id'],
  { fill: string; swatch: string; desc: string }
> = {
  new: {
    fill: '#8E6B4B',
    swatch: 'bg-[#8E6B4B]',
    desc: 'Chưa học hoặc chưa có độ ổn định S.',
  },
  forming: {
    fill: '#D49B4B',
    swatch: 'bg-[#D49B4B]',
    desc: 'Đang hình thành trí nhớ ngắn hạn (S < 3 ngày).',
  },
  familiar: {
    fill: '#B86B2B',
    swatch: 'bg-[#B86B2B]',
    desc: 'Đã quen thuộc ở chu kỳ ôn 3–13 ngày.',
  },
  solid: {
    fill: '#B84A39',
    swatch: 'bg-[#B84A39]',
    desc: 'Củng cố vững chắc (14–44 ngày) — tính vào điều kiện lên cấp.',
  },
  longterm: {
    fill: '#4F775A',
    swatch: 'bg-[#4F775A]',
    desc: 'Trí nhớ dài hạn bền vững (S ≥ 45 ngày).',
  },
};

function RetentionGaugeCard({
  title,
  windowData,
  targetPct,
}: {
  title: string;
  windowData: TrueRetentionWindow;
  targetPct: number;
}) {
  const actual = windowData.retentionPct;
  const barWidth = actual !== null ? Math.max(0, Math.min(100, actual)) : 0;
  const targetX = Math.max(10, Math.min(98, targetPct));

  const statusText =
    actual === null
      ? 'Chưa có lượt ôn cách ngày (t ≥ 1d)'
      : windowData.meetsTarget
        ? `Đạt mục tiêu R* (${targetPct}%)`
        : `Thấp hơn mục tiêu R* (${targetPct}%)`;

  const statusClass =
    actual === null
      ? 'text-[#6B4E36]'
      : windowData.meetsTarget
        ? 'text-[#42611F]'
        : 'text-[#B86B2B]';

  const barFill =
    actual === null
      ? '#9E9486'
      : windowData.meetsTarget
        ? 'var(--sem-emerald)'
        : actual >= targetPct - 8
          ? 'var(--sem-amber)'
          : 'var(--sem-rose)';

  return (
    <div className="pixel-subcard p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[#6B4E36]">
          {title}
        </p>
        <span className="pixel-badge font-mono tabular-nums">
          {windowData.totalCount > 0
            ? `${windowData.passedCount}/${windowData.totalCount} lượt`
            : '0 mẫu'}
        </span>
      </div>

      <p className="mt-2.5 font-mono text-3xl font-extrabold tracking-tight text-[#2B1B12] tabular-nums">
        {actual !== null ? `${actual.toFixed(1)}%` : '—'}
      </p>

      {/* Pure SVG Horizontal Gauge vs Target R* Marker */}
      <div className="mt-3">
        <svg
          viewBox="0 0 240 28"
          className="h-7 w-full overflow-visible"
          role="img"
          aria-label={`${title}: ${actual !== null ? `${actual}%` : 'chưa có dữ liệu'} so với mục tiêu ${targetPct}%`}
        >
          {/* Track */}
          <rect
            x={0}
            y={8}
            width={240}
            height={10}
            rx={2}
            fill="#D8C3A1"
          />
          {/* Value bar */}
          {actual !== null && (
            <rect
              x={0}
              y={8}
              width={(barWidth / 100) * 240}
              height={10}
              rx={2}
              fill={barFill}
            />
          )}
          {/* Target R* dashed vertical line */}
          <line
            x1={(targetX / 100) * 240}
            y1={2}
            x2={(targetX / 100) * 240}
            y2={24}
            stroke="#A04212"
            strokeWidth={2}
            strokeDasharray="3 2"
          />
          <text
            x={Math.min(224, Math.max(18, (targetX / 100) * 240))}
            y={1}
            textAnchor="middle"
            fill="#84330D"
            className="font-mono text-[9px] font-bold"
          >
            R* {targetPct}%
          </text>
        </svg>
      </div>

      <p className={`mt-1.5 text-xs font-medium ${statusClass}`}>
        {statusText}
      </p>
    </div>
  );
}

function HeatmapCellCard({ cell }: { cell: HeatmapCell }) {
  const tone =
    cell.severity === 'strong'
      ? {
          ring: '!border-[#355A2B]',
          dot: 'bg-[#4F775A]',
          score: 'text-[#3B5F45]',
          bar: 'bg-[#4F775A]',
          label: 'Vững',
        }
      : cell.severity === 'watch'
        ? {
            ring: '!border-[#8A531E]',
            dot: 'bg-[#D49B4B]',
            score: 'text-[#9E4F19]',
            bar: 'bg-[#D49B4B]',
            label: 'Cần chú ý',
          }
        : cell.severity === 'weak'
          ? {
              ring: '!border-[#8C281A]',
              dot: 'bg-[#B84A39]',
              score: 'text-[#9E3525]',
              bar: 'bg-[#B84A39]',
              label: 'Điểm yếu',
            }
          : {
              ring: '',
              dot: 'bg-[#9E8264]',
              score: 'text-[#6E5038]',
              bar: 'bg-[#CBB592]',
              label: 'Chưa ôn',
            };

  return (
    <div
      className={`pixel-subcard p-3.5 ${tone.ring}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {cell.sublabel && (
            <p className="font-mono text-[11px] font-semibold text-[#6B4E36]">
              {cell.sublabel} · {cell.itemCount} từ
            </p>
          )}
          <p className="truncate text-sm font-semibold text-[#2B1B12]">
            {cell.label}
          </p>
          {!cell.sublabel && (
            <p className="font-mono text-[11px] text-[#6B4E36]">
              {cell.itemCount} từ trong kho
            </p>
          )}
        </div>

        <div className="shrink-0 text-right">
          <p
            className={`font-mono text-base font-extrabold tabular-nums ${tone.score}`}
          >
            {cell.accuracyPct !== null ? `${cell.accuracyPct}%` : '—'}
          </p>
          <p
            className={`inline-flex items-center gap-1 text-[11px] font-semibold ${tone.score}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-[1px] ${tone.dot}`}
              aria-hidden="true"
            />
            <span>{tone.label}</span>
          </p>
        </div>
      </div>

      {/* Mini accuracy meter */}
      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-[2px] border border-[#2A1810]/60 bg-[#E2D1B2]">
        <div
          className={`h-full transition-all duration-300 ${tone.bar}`}
          style={{ width: `${cell.accuracyPct ?? 0}%` }}
        />
      </div>

      <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-[#6E5038] tabular-nums">
        <span>{cell.reviewCount} lượt ôn</span>
        <span
          className={
            cell.errorCount > 0
              ? 'font-semibold text-[#9E3526]'
              : ''
          }
        >
          {cell.errorCount} lỗi
        </span>
      </div>
    </div>
  );
}

export function AnalyticsView({ analytics, onNavigate }: AnalyticsViewProps) {
  const [activeDim, setActiveDim] = useState<HeatmapDimension>('topics');
  const [hoveredTier, setHoveredTier] = useState<StabilityTierBar['id'] | null>(
    null,
  );
  const [showFormulaInfo, setShowFormulaInfo] = useState(false);

  const maxStabilityCount = Math.max(
    1,
    ...analytics.stabilityTiers.map((t) => t.count),
  );
  const totalForecast14d = analytics.forecast14d.reduce(
    (sum, d) => sum + d.dueCount,
    0,
  );
  const peakForecastDay = analytics.forecast14d.reduce(
    (best, d) => (d.dueCount > best.dueCount ? d : best),
    analytics.forecast14d[0],
  );

  const hasAnyReviewData =
    analytics.trueRetention30d.totalCount > 0 ||
    analytics.heatmapCefr.some((c) => c.reviewCount > 0);

  const focusedTier = hoveredTier
    ? analytics.stabilityTiers.find((t) => t.id === hoveredTier)
    : null;

  const levelMeta = getLevelModeMeta(analytics.studyLevelMode);
  const isFilteredLevelMode = analytics.studyLevelMode !== 'FOUNDATION';
  const cefrTierCount =
    analytics.studyLevelMode === 'GOAT'
      ? 2
      : analytics.studyLevelMode === 'UNIVERSITY'
        ? 3
        : 4;

  return (
    <div className="animate-glass-enter space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-vintage text-2xl font-bold tracking-tight text-[#F6E8D5] sm:text-3xl">
            Phân tích ghi nhớ
          </h1>
          <p className="mt-0.5 font-mono text-xs text-[#C9B093] tabular-nums">
            {analytics.lexiconTotal.toLocaleString('vi-VN')} từ hoạt động · Mục tiêu {analytics.targetRetentionPct}%
            {isFilteredLevelMode && analytics.skippedCount > 0
              ? ` · ${levelMeta.displayName}`
              : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowFormulaInfo((v) => !v)}
          aria-expanded={showFormulaInfo}
          className={`self-start px-3 py-1.5 text-xs font-semibold sm:self-auto ${
            showFormulaInfo ? 'pixel-btn-gold' : 'pixel-btn-wood'
          }`}
        >
          <HelpCircle className="h-3.5 w-3.5" />
          <span>Công thức FSRS-6</span>
        </button>
      </div>

      {/* Brass Optical Focus-Scale Hairline Rule */}
      <div className="flex justify-center">
        <VintageLensScaleRule className="h-3.5 w-60 text-[#D8A86C]/50" />
      </div>

      {/* Collapsible Formula Info */}
      {showFormulaInfo && (
        <div className="pixel-subcard animate-glass-enter flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-[#5B402A]">
          <p className="leading-relaxed">
            <strong className="font-mono text-[#2B1B12]">Vốn từ ghi nhớ (K̂ = Σ Rᵢ)</strong> là tổng xác suất nhớ tức thời trên toàn kho.{' '}
            <strong className="font-mono text-[#2B1B12]">Độ bền (S)</strong> là số ngày để xác suất nhớ giảm về 90%.{' '}
            <strong className="font-mono text-[#2B1B12]">Tỷ lệ nhớ</strong> tính từ các lượt ôn thực tế có khoảng cách ≥ 1 ngày so với mục tiêu{' '}
            <span className="font-mono font-semibold text-[#9E4F19] tabular-nums">R* = {analytics.targetRetentionPct}%</span>.
          </p>
          <button
            type="button"
            onClick={() => setShowFormulaInfo(false)}
            className="pixel-btn-cream px-2.5 py-1 text-xs !text-[#9E4F19]"
          >
            Ẩn
          </button>
        </div>
      )}

      {/* Empty-state helper when user hasn't done any reviews yet */}
      {!hasAnyReviewData && (
        <section className="pixel-subcard flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-vintage text-sm font-bold text-[#2B1B12]">
              Chưa có dữ liệu ôn tập
            </p>
            <p className="mt-0.5 text-xs text-[#6B4E36]">
              Hoàn thành 1 phiên ôn tập để biểu đồ và dự báo 14 ngày tự cập nhật.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('arena')}
            className="pixel-btn-gold shrink-0 px-4 py-2 text-xs whitespace-nowrap"
          >
            <Swords className="h-4 w-4" />
            <span>Ôn tập ngay</span>
          </button>
        </section>
      )}

      {/* ================= 1. CORE METRICS ================= */}
      <section
        aria-label="Chỉ số trí nhớ cốt lõi"
        className="grid grid-cols-1 gap-4 lg:grid-cols-3"
      >
        {/* K_hat Card — Framed with Hand-Drawn Vintage Rangefinder Film Camera Engraving */}
        <div className="pixel-subcard vintage-book-folio relative overflow-hidden p-5">
          <VintageFilmCameraSketch className="absolute right-1.5 bottom-1 h-16 w-24 text-[#6A4220] opacity-[0.22]" />
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#6B4E36]">
              Vốn từ ghi nhớ
            </p>
            <span className="font-mono text-xs font-bold text-[#9E4F19] tabular-nums">
              {analytics.kHatPct}%
            </span>
          </div>

          <p className="mt-2 font-mono text-3xl font-extrabold tracking-tight text-[#2B1B12] tabular-nums">
            {analytics.kHat.toFixed(1)}{' '}
            <span className="text-sm font-semibold text-[#876649]">
              / {analytics.lexiconTotal}
            </span>
          </p>

          <div className="vintage-fader-bar mt-4">
            <div
              className="vintage-fader-fill"
              style={{ width: `${Math.max(3, analytics.kHatPct)}%` }}
            />
            <div
              className="vintage-fader-knob"
              style={{ left: `${Math.min(97, Math.max(4, analytics.kHatPct))}%` }}
            />
          </div>
        </div>

        {/* True Retention 7d */}
        <RetentionGaugeCard
          title="Tỷ lệ nhớ · 7 ngày"
          windowData={analytics.trueRetention7d}
          targetPct={analytics.targetRetentionPct}
        />

        {/* True Retention 30d */}
        <RetentionGaugeCard
          title="Tỷ lệ nhớ · 30 ngày"
          windowData={analytics.trueRetention30d}
          targetPct={analytics.targetRetentionPct}
        />
      </section>

      {/* ================= 2. 5-TIER STABILITY BAR CHART (PURE SVG) ================= */}
      <section
        aria-label="Biểu đồ cột 5 tầng Độ bền từ vựng"
        className="pixel-subcard p-5 sm:p-6"
      >
        <div className="flex flex-col gap-2 border-b-2 border-[#C9AD82]/55 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border-2 border-[#967754] bg-[#EFE3CB] text-[#9E4F19]">
              <BarChart3 className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold text-[#2B1B12]">
              Độ bền từ vựng (5 tầng)
            </h2>
          </div>

          <p className="font-mono text-xs text-[#6B4E36] tabular-nums">
            {focusedTier
              ? `${focusedTier.label} (${focusedTier.rangeLabel}): ${focusedTier.count} từ (${focusedTier.pct}%)`
              : 'Di chuột vào cột để xem chi tiết'}
          </p>
        </div>

        {/* Pure SVG Vertical Bar Chart */}
        <div className="mt-5 w-full overflow-x-auto">
          <svg
            viewBox="0 0 680 250"
            className="h-64 w-full min-w-[520px]"
            role="img"
            aria-label="Biểu đồ cột 5 tầng độ ổn định từ vựng"
          >
            {/* Horizontal gridlines */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = 185 - ratio * 145;
              const val = Math.round(maxStabilityCount * ratio);
              return (
                <g key={ratio}>
                  <line
                    x1={46}
                    y1={y}
                    x2={662}
                    y2={y}
                    stroke="rgba(139, 101, 68, 0.16)"
                    strokeDasharray={ratio === 0 ? undefined : '4 4'}
                    strokeWidth={1}
                  />
                  <text
                    x={38}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[#876649] font-mono text-[10px]"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* 5 Stability Tier Bars */}
            {analytics.stabilityTiers.map((tier, idx) => {
              const slotW = (662 - 58) / 5;
              const barW = 64;
              const cx = 58 + idx * slotW + slotW / 2;
              const barX = cx - barW / 2;
              const barH =
                tier.count > 0
                  ? Math.max(6, (tier.count / maxStabilityCount) * 145)
                  : 2;
              const barY = 185 - barH;
              const isHovered = hoveredTier === tier.id;
              const fill = STABILITY_COLORS[tier.id].fill;

              return (
                <g
                  key={tier.id}
                  onMouseEnter={() => setHoveredTier(tier.id)}
                  onMouseLeave={() => setHoveredTier(null)}
                  className="cursor-pointer"
                >
                  {/* Hover column highlight */}
                  {isHovered && (
                    <rect
                      x={barX - 10}
                      y={28}
                      width={barW + 20}
                      height={157}
                      rx={3}
                      fill="rgba(176, 95, 34, 0.08)"
                    />
                  )}

                  {/* Bar */}
                  <rect
                    x={barX}
                    y={barY}
                    width={barW}
                    height={barH}
                    rx={2}
                    fill={fill}
                    opacity={hoveredTier && !isHovered ? 0.5 : 1}
                  />

                  {/* Count + Pct label above bar */}
                  <text
                    x={cx}
                    y={barY - 8}
                    textAnchor="middle"
                    className="fill-[#2B1B12] font-mono text-[11px] font-bold"
                  >
                    {tier.count} ({tier.pct}%)
                  </text>

                  {/* Tier label below X axis */}
                  <text
                    x={cx}
                    y={208}
                    textAnchor="middle"
                    className="fill-[#2B1B12] text-[12px] font-semibold"
                  >
                    {tier.label}
                  </text>
                  <text
                    x={cx}
                    y={226}
                    textAnchor="middle"
                    className="fill-[#6B4E36] font-mono text-[10px]"
                  >
                    {tier.rangeLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Clean 5-column tabular legend strip */}
        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#C9AD82]/45 pt-4 sm:grid-cols-5">
          {analytics.stabilityTiers.map((tier) => (
            <div key={tier.id} className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-xs ${STABILITY_COLORS[tier.id].swatch}`}
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-[#2B1B12]">
                  {tier.label}
                </span>
              </div>
              <p className="pl-4 font-mono text-xs text-[#6B4E36] tabular-nums">
                {tier.count} từ · {tier.rangeLabel}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ================= 3. 4-DIMENSIONAL WEAKNESS HEATMAP ================= */}
      <section
        aria-label="Bản đồ điểm yếu"
        className="pixel-subcard p-5 sm:p-6"
      >
        <div className="flex flex-col gap-3 border-b-2 border-[#C9AD82]/55 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border-2 border-[#967754] bg-[#EFE3CB] text-[#9E4F19]">
              <Grid2x2 className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold text-[#2B1B12]">
              Bản đồ điểm yếu
            </h2>
          </div>

          {/* Dimension Segmented Switcher */}
          <div
            role="tablist"
            aria-label="Chọn chiều phân tích"
            className="pixel-segmented !flex flex-wrap"
          >
            {(
              [
                {
                  id: 'topics',
                  label: `Chủ đề (${analytics.heatmapTopics.length})`,
                },
                {
                  id: 'cefr',
                  label: `CEFR`,
                },
                { id: 'groups', label: 'Nhóm từ' },
                { id: 'physics', label: 'Vật lý 12' },
                { id: 'all', label: 'Tất cả' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeDim === tab.id}
                onClick={() => setActiveDim(tab.id)}
                className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                  activeDim === tab.id ? 'pixel-btn-gold' : 'pixel-segmented-item'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Heat Legend (text + color, never hue-only) */}
        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-[#6E5038]">
          <span className="font-semibold text-[#2C1A0E]">
            Ngưỡng màu:
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#4F775A]" />
            <span>≥ 85% · Vững</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#D49B4B]" />
            <span>70–84% · Cần chú ý</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#B84A39]" />
            <span>&lt; 70% · Điểm yếu</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#CBB592]" />
            <span>Chưa có log</span>
          </span>
        </div>

        <div className="mt-5 space-y-6">
          {/* Dimension 1: Topics */}
          {(activeDim === 'topics' || activeDim === 'all') && (
            <div>
              {activeDim === 'all' && (
                <h3 className="mb-3 text-xs font-bold text-[#462E1D]">
                  1. Theo Chủ đề thực tế trong kho ({analytics.heatmapTopics.length} chủ đề)
                </h3>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {analytics.heatmapTopics.map((cell) => (
                  <HeatmapCellCard key={cell.key} cell={cell} />
                ))}
              </div>
            </div>
          )}

          {/* Dimension 2: CEFR */}
          {(activeDim === 'cefr' || activeDim === 'all') && (
            <div>
              {activeDim === 'all' && (
                <h3 className="mb-3 text-xs font-bold text-[#462E1D]">
                  2. Theo {cefrTierCount} bậc CEFR ({levelMeta.cefrRange})
                </h3>
              )}
              <div
                className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
                  cefrTierCount === 2
                    ? 'lg:grid-cols-2'
                    : cefrTierCount === 3
                      ? 'lg:grid-cols-3'
                      : 'lg:grid-cols-4'
                }`}
              >
                {analytics.heatmapCefr.map((cell) => (
                  <HeatmapCellCard key={cell.key} cell={cell} />
                ))}
              </div>
            </div>
          )}

          {/* Dimension 3: Lexical Groups */}
          {(activeDim === 'groups' || activeDim === 'all') && (
            <div>
              {activeDim === 'all' && (
                <h3 className="mb-3 text-xs font-bold text-[#462E1D]">
                  3. Theo 4 Nhóm từ
                </h3>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {analytics.heatmapGroups.map((cell) => (
                  <HeatmapCellCard key={cell.key} cell={cell} />
                ))}
              </div>
            </div>
          )}

          {/* Dimension 4: 4 Physics 12 Chapters (excluding NONE) */}
          {(activeDim === 'physics' || activeDim === 'all') && (
            <div>
              {activeDim === 'all' && (
                <h3 className="mb-3 text-xs font-bold text-[#462E1D]">
                  4. Theo 4 chương Vật lý 12 (Nhiệt · Khí · Từ · Hạt nhân)
                </h3>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {analytics.heatmapPhysics.map((cell) => (
                  <HeatmapCellCard key={cell.key} cell={cell} />
                ))}
              </div>
              {analytics.physicsNoneCount > 0 && (
                <p className="mt-2.5 text-xs text-[#6B4E36]">
                  Đã tách riêng{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {analytics.physicsNoneCount}
                  </span>{' '}
                  từ không gắn chương Vật lý (tag <span className="font-mono">NONE</span>) để không làm nhiễu thống kê 4 chương chuẩn.
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ================= 4. 14-DAY WORKLOAD FORECAST CHART (PURE SVG) ================= */}
      <section
        aria-label="Dự báo 14 ngày tới"
        className="pixel-subcard p-5 sm:p-6"
      >
        <div className="flex flex-col gap-2 border-b-2 border-[#C9AD82]/55 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border-2 border-[#967754] bg-[#EFE3CB] text-[#9E4F19]">
              <CalendarClock className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold text-[#2B1B12]">
              Dự báo 14 ngày tới
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[#593E29] tabular-nums">
            <span className="pixel-badge inline-flex items-center gap-1.5 px-2.5 py-1">
              <Activity className="h-3.5 w-3.5 text-[#9E4F19]" />
              <span>Tổng 14 ngày: {totalForecast14d} thẻ</span>
            </span>
            {peakForecastDay && peakForecastDay.dueCount > 0 && (
              <span className="pixel-badge inline-flex items-center px-2.5 py-1">
                Đỉnh tải: {peakForecastDay.shortLabel} ({peakForecastDay.dueCount}{' '}
                thẻ)
              </span>
            )}
          </div>
        </div>

        <div className="mt-5 w-full overflow-x-auto">
          <svg
            viewBox="0 0 740 245"
            className="h-60 w-full min-w-[600px]"
            role="img"
            aria-label="Biểu đồ cột dự báo số thẻ đến hạn trong 14 ngày tới"
          >
            <defs>
              <linearGradient
                id="analytics-vintage-bar"
                x1="0%"
                y1="0%"
                x2="0%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#B86B2B" />
                <stop offset="100%" stopColor="#D49B4B" />
              </linearGradient>
            </defs>

            {/* Horizontal gridlines */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = 182 - ratio * 142;
              const val = Math.round(analytics.maxForecastDue * ratio);
              return (
                <g key={ratio}>
                  <line
                    x1={42}
                    y1={y}
                    x2={724}
                    y2={y}
                    stroke="rgba(139, 101, 68, 0.18)"
                    strokeDasharray={ratio === 0 ? undefined : '4 4'}
                    strokeWidth={1}
                  />
                  <text
                    x={34}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[#876649] font-mono text-[10px]"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* 14 Day Bars */}
            {analytics.forecast14d.map((pt, idx) => {
              const slotW = (724 - 50) / 14;
              const barW = Math.min(28, slotW - 12);
              const cx = 50 + idx * slotW + slotW / 2;
              const barX = cx - barW / 2;
              const barH =
                pt.dueCount > 0
                  ? Math.max(6, (pt.dueCount / analytics.maxForecastDue) * 142)
                  : 2;
              const barY = 182 - barH;

              const barFill =
                pt.dayOffset === 0
                  ? 'url(#analytics-vintage-bar)'
                  : pt.isEasyDay
                    ? '#D49B4B'
                    : pt.dueCount > 0
                      ? '#B86B2B'
                      : '#CBB592';

              return (
                <g key={pt.studyDay}>
                  <rect
                    x={barX}
                    y={barY}
                    width={barW}
                    height={barH}
                    rx={2}
                    fill={barFill}
                    opacity={pt.dayOffset === 0 ? 1 : pt.dueCount > 0 ? 0.8 : 0.35}
                  />

                  {/* Value label above bar */}
                  {pt.dueCount > 0 && (
                    <text
                      x={cx}
                      y={barY - 6}
                      textAnchor="middle"
                      className="fill-[#2B1B12] font-mono text-[10px] font-bold"
                    >
                      {pt.dueCount}
                    </text>
                  )}

                  {/* Date label */}
                  <text
                    x={cx}
                    y={202}
                    textAnchor="middle"
                    className={
                      pt.dayOffset === 0
                        ? 'fill-[#9E4F19] font-mono text-[10px] font-bold'
                        : 'fill-[#593E29] font-mono text-[9.5px]'
                    }
                  >
                    {pt.dayOffset === 0 ? 'Nay' : pt.shortLabel}
                  </text>

                  {/* Weekday + Easy Day marker */}
                  <text
                    x={cx}
                    y={218}
                    textAnchor="middle"
                    className={
                      pt.isEasyDay
                        ? 'fill-[#B86524] font-mono text-[9.5px] font-bold'
                        : 'fill-[#876649] font-mono text-[9.5px]'
                    }
                  >
                    {pt.weekdayLabel}
                  </text>
                  {pt.isEasyDay && (
                    <text
                      x={cx}
                      y={232}
                      textAnchor="middle"
                      className="fill-[#B86524] font-mono text-[8.5px] font-semibold"
                    >
                      Easy
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#C9AD82]/45 pt-3.5 text-xs text-[#6B4E36]">
          <span>
            Cột <strong className="text-[#2B1B12]">Nay</strong> gộp cả thẻ học lại và thẻ đã quá hạn tính
            đến hôm nay.
          </span>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="glass-progress-fill h-2.5 w-2.5 rounded-xs" />
              <span>Hôm nay / Chuẩn</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#E5A024]" />
              <span>Easy Day (tải nhẹ)</span>
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
