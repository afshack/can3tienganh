import { Moon, RotateCcw, Sun, Volume2, VolumeX } from 'lucide-react';
import { computeExamIntervalCap } from '../engine/fsrs6';
import type { AppSettings, StorageSummary, TabId, VoiceAccent } from '../types';
import { speakEnglish } from '../utils/sound';

interface PlaceholderMeta {
  title: string;
  subtitle: string;
  roadmapStep: string;
  highlights: string[];
}

const PLACEHOLDER_CONTENT: Record<
  Extract<TabId, 'analytics'>,
  PlaceholderMeta
> = {
  analytics: {
    title: 'Phân tích',
    subtitle:
      'Theo dõi đường cong quên R(t, S), phân bố độ bền trí nhớ S và tải ôn tập hàng ngày.',
    roadmapStep: 'Đang chuẩn bị cho bước tiếp theo',
    highlights: [
      'Dự báo tải ôn tập theo ngày với Load Balancing ±5%',
      'Theo dõi tiến độ qua 4 cổng F1–F4 trên toàn bộ kho từ',
      'Thống kê tốc độ phản xạ trung bình so với RT_base',
    ],
  },
};

interface PlaceholderViewProps {
  tab: Extract<TabId, 'analytics'>;
  onBackToToday: () => void;
}

export function PlaceholderView({ tab, onBackToToday }: PlaceholderViewProps) {
  const info = PLACEHOLDER_CONTENT[tab];

  return (
    <section className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
        {info.roadmapStep}
      </p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
        {info.title}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        {info.subtitle}
      </p>

      <ul className="mt-6 space-y-2.5 border-t border-slate-200 pt-5 text-sm text-slate-700 dark:border-slate-800 dark:text-slate-300">
        {info.highlights.map((line) => (
          <li key={line} className="flex items-start gap-2.5">
            <span
              className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500"
              aria-hidden="true"
            />
            <span>{line}</span>
          </li>
        ))}
      </ul>

      <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
        <button
          type="button"
          onClick={onBackToToday}
          className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Quay về tab Học mới
        </button>
      </div>
    </section>
  );
}

interface SettingsViewProps {
  settings: AppSettings;
  summary: StorageSummary;
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onUpdateVoiceAccent: (accent: VoiceAccent) => void;
  onUpdateDailyNewLimit: (limit: number | null) => void;
  onUpdateExamDays: (days: number | null) => void;
  onResetDb: () => Promise<void>;
}

export function SettingsView({
  settings,
  summary,
  onToggleTheme,
  onToggleSound,
  onUpdateVoiceAccent,
  onUpdateDailyNewLimit,
  onUpdateExamDays,
  onResetDb,
}: SettingsViewProps) {
  const examCap = computeExamIntervalCap(settings.exam_days_remaining);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Cài đặt
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Tùy chỉnh giọng đọc UK/US, âm thanh hiệu ứng, chỉ tiêu từ mới mỗi ngày
          và tham số FSRS-6.
        </p>
      </div>

      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        {/* Theme */}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Giao diện Sáng / Tối
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Lưu cục bộ trên trình duyệt, tự khôi phục khi mở lại.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {settings.theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-indigo-600" />
            )}
            <span>
              {settings.theme === 'dark'
                ? 'Đang bật: Dark Mode'
                : 'Đang bật: Light Mode'}
            </span>
          </button>
        </div>

        {/* Sound Effects (Web Audio API) */}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Âm thanh hiệu ứng game (Web Audio API)
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Chime tăng dần theo Combo Flow, tiếng pop ghép thẻ, âm trầm dịu khi sai.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleSound}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {settings.sound_enabled ? (
              <Volume2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-400" />
            )}
            <span>
              {settings.sound_enabled ? 'Âm thanh: Đang bật' : 'Âm thanh: Đã tắt'}
            </span>
          </button>
        </div>

        {/* Voice Accent (UK / US) */}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Giọng phát âm tiếng Anh (Web Speech API)
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Tự động fallback sang giọng <span className="font-mono">en</span> khả dụng nếu thiết bị thiếu giọng UK/US.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Chọn giọng phát âm tiếng Anh"
              value={settings.voice_accent}
              onChange={(e) =>
                onUpdateVoiceAccent(e.target.value as VoiceAccent)
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="en-GB">Anh–Anh (UK · en-GB)</option>
              <option value="en-US">Anh–Mỹ (US · en-US)</option>
            </select>
            <button
              type="button"
              onClick={() =>
                speakEnglish('mitigate carbon neutrality', {
                  accent: settings.voice_accent,
                  rate: 1.0,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Nghe thử</span>
            </button>
          </div>
        </div>

        {/* Daily New Word Limit */}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Hạn mức từ mới mỗi ngày (mốc 04:00 sáng)
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Mặc định Không giới hạn, học liên tục từng lô 5 từ mà không bị khóa cứng khi tồn thẻ ôn.
            </p>
          </div>
          <select
            aria-label="Chỉ tiêu từ mới mỗi ngày"
            value={settings.daily_new_limit ?? 'unlimited'}
            onChange={(e) => {
              const val = e.target.value;
              onUpdateDailyNewLimit(val === 'unlimited' ? null : Number(val));
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="unlimited">Không giới hạn (mặc định)</option>
            <option value="15">15 từ / ngày (3 lô)</option>
            <option value="20">20 từ / ngày (4 lô)</option>
            <option value="30">30 từ / ngày (6 lô)</option>
          </select>
        </div>

        {/* Exam Countdown Cap */}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Exam Countdown Cap (≤ 45 ngày)
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {examCap !== null
                ? `Đang khóa trần khoảng ôn tối đa: ${examCap} ngày trước kỳ thi.`
                : 'Tắt giới hạn kỳ thi (dùng khoảng ôn chuẩn FSRS-6).'}
            </p>
          </div>
          <select
            aria-label="Số ngày đếm ngược tới kỳ thi"
            value={settings.exam_days_remaining ?? ''}
            onChange={(e) => {
              const val = e.target.value;
              onUpdateExamDays(val === '' ? null : Number(val));
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="">Tắt Exam Cap</option>
            <option value="14">Còn 14 ngày</option>
            <option value="30">Còn 30 ngày</option>
            <option value="45">Còn 45 ngày</option>
          </select>
        </div>

        {/* Reset DB */}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Khôi phục 8 từ mẫu gốc
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Hiện có {summary.lexiconCount} từ và {summary.reviewLogCount} bản
              ghi log trong {summary.backend}.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetDb}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 whitespace-nowrap dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Đặt lại dữ liệu mẫu</span>
          </button>
        </div>
      </div>

      <p className="text-center text-xs text-slate-500 dark:text-slate-400">
        Căn 3 Study Group • Hội ae Căn 3 • Created by Trường Nhật
      </p>
    </div>
  );
}
