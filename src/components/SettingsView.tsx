import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  Cloud,
  CloudOff,
  Compass,
  Database,
  Download,
  FlaskConical,
  GraduationCap,
  HelpCircle,
  Loader2,
  Package,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LOCAL_LEXICON_BUNDLE_PATH } from '../config';
import {
  inspectAiServerStatus,
  testGeminiConnection,
  type AiConnectionStatusKind,
} from '../engine/aiTutor';
import {
  formatSyncTimestamp,
  type CloudSession,
  type CloudSyncStatus,
} from '../engine/cloudSync';
import { computeExamIntervalCap } from '../engine/fsrs6';
import type {
  AppSettings,
  HackerMode,
  StorageSummary,
  StudyLevelMode,
  VoiceAccent,
} from '../types';
import { triggerJsonDownload } from '../utils/bundle';
import { speakEnglish } from '../utils/sound';
import { BrandMark } from './BrandMark';
import { FsrsVerificationPanel } from './FsrsVerificationPanel';
import { LevelModeSwitcher } from './LevelModeSwitcher';
import {
  VintageBookplateDivider,
  VintageFilmCameraSketch,
  VintageLeatherSealEmblem,
} from './VintageOrnaments';

export interface SettingsViewProps {
  settings: AppSettings;
  summary: StorageSummary;
  levelCounts: Record<StudyLevelMode, number>;
  onToggleSound: () => void;
  onUpdateVoiceAccent: (accent: VoiceAccent) => void;
  onUpdateDailyNewLimit: (limit: number | null) => void;
  onUpdateStudyLevelMode: (mode: StudyLevelMode) => void;
  onUpdateHackerMode: (mode: HackerMode) => void;
  onToggleHackerKeepC1Phrases: () => void;
  onUpdateDesiredRetention: (retention: number) => void;
  onUpdateExamDate: (examDate: string | null) => void;
  onToggleEasyDay: (dayOfWeek: number) => void;
  onExportJson: () => Promise<string>;
  onImportJson: (rawJson: string) => Promise<{
    lexiconCount: number;
    stateCount: number;
    logCount: number;
  }>;
  onExportLexiconBundle: () => Promise<{ json: string; count: number }>;
  onResyncDefaultBundle: () => Promise<{
    synced: boolean;
    total: number;
    added: number;
    updated: number;
    preservedProgress: boolean;
    source?: 'local' | 'remote';
  }>;
  onSeedDemo: () => Promise<{
    dueCount: number;
    solidCount: number;
    bossCount: number;
    logsCreated: number;
  }>;
  onClearDemo: () => Promise<{ restoredFromBackup: boolean }>;
  onResetDb: () => Promise<void>;
  onOpenGuide: () => void;
  onStartTour: () => void;
  isCloudConfigured: boolean;
  cloudSession: CloudSession | null;
  cloudSyncStatus: CloudSyncStatus;
  cloudLastSyncedAt: number | null;
  onOpenCloudAccount: () => void;
  onSyncCloudNow: () => Promise<void>;
  onToggleAiSelectionLookup: () => void;
}

const DAILY_LIMIT_OPTIONS: ReadonlyArray<{ value: number | null; label: string }> = [
  { value: null, label: 'Không giới hạn' },
  { value: 15, label: '15 từ/ngày' },
  { value: 20, label: '20 từ/ngày' },
  { value: 30, label: '30 từ/ngày' },
];

const WEEKDAY_ITEMS: ReadonlyArray<{ day: number; label: string }> = [
  { day: 1, label: 'T2' },
  { day: 2, label: 'T3' },
  { day: 3, label: 'T4' },
  { day: 4, label: 'T5' },
  { day: 5, label: 'T6' },
  { day: 6, label: 'T7' },
  { day: 0, label: 'CN' },
];

export function SettingsView({
  settings,
  summary,
  levelCounts,
  onToggleSound,
  onUpdateVoiceAccent,
  onUpdateDailyNewLimit,
  onUpdateStudyLevelMode,
  onUpdateHackerMode,
  onToggleHackerKeepC1Phrases,
  onUpdateDesiredRetention,
  onUpdateExamDate,
  onToggleEasyDay,
  onExportJson,
  onImportJson,
  onExportLexiconBundle,
  onResyncDefaultBundle,
  onSeedDemo,
  onClearDemo,
  onResetDb,
  onOpenGuide,
  onStartTour,
  isCloudConfigured,
  cloudSession,
  cloudSyncStatus,
  cloudLastSyncedAt,
  onOpenCloudAccount,
  onSyncCloudNow,
  onToggleAiSelectionLookup,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showFsrsVerifier, setShowFsrsVerifier] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // AI Tutor server status state
  const [aiStatus, setAiStatus] = useState<{
    kind: AiConnectionStatusKind;
    detail: string;
    loading: boolean;
  }>({
    kind: 'ready',
    detail: 'Đang kiểm tra kết nối máy chủ Gia sư AI...',
    loading: true,
  });
  const [aiTestFeedback, setAiTestFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [isTestingAi, setIsTestingAi] = useState<boolean>(false);
  const [showAdvancedData, setShowAdvancedData] = useState<boolean>(false);

  const aiLookupEnabled = settings.ai_selection_lookup_enabled !== false;

  useEffect(() => {
    let active = true;
    void inspectAiServerStatus().then((res) => {
      if (!active) return;
      setAiStatus({
        kind: res.status,
        detail: res.detail,
        loading: false,
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const handleTestAiConnection = async () => {
    setIsTestingAi(true);
    setAiTestFeedback(null);
    try {
      const res = await testGeminiConnection();
      setAiTestFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        setAiStatus({
          kind: 'ready',
          detail: 'Máy chủ Gia sư AI đã sẵn sàng phục vụ trực tiếp cho mọi thành viên.',
          loading: false,
        });
      }
    } finally {
      setIsTestingAi(false);
    }
  };

  const retentionPct = Math.round(settings.desired_retention * 100);
  const examCap = computeExamIntervalCap(settings.exam_days_remaining);
  const easyDays = settings.easy_days ?? [];

  const handleExportClick = async () => {
    setBusyAction('export');
    setStatusMsg(null);
    try {
      const json = await onExportJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().slice(0, 10);
      const a = document.createElement('a');
      a.href = url;
      a.download = `can3-study-group-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMsg({
        tone: 'success',
        text: `Đã xuất file sao lưu JSON (${summary.lexiconCount} từ · ${summary.reviewLogCount} log).`,
      });
    } catch (err) {
      setStatusMsg({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể xuất file sao lưu JSON.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusyAction('import');
    setStatusMsg(null);
    try {
      const text = await file.text();
      const res = await onImportJson(text);
      setStatusMsg({
        tone: 'success',
        text: `Khôi phục thành công từ JSON: ${res.lexiconCount} từ · ${res.stateCount} trạng thái · ${res.logCount} nhật ký ôn.`,
      });
    } catch (err) {
      setStatusMsg({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể nhập file sao lưu JSON.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportBundleClick = async () => {
    setBusyAction('export_bundle');
    setStatusMsg(null);
    try {
      const { json, count } = await onExportLexiconBundle();
      triggerJsonDownload(json, 'lexicon_bundle.json');
      setStatusMsg({
        tone: 'success',
        text: `Đã xuất gói đóng gói lexicon_bundle.json (${count} mục từ sạch 6 cột + confusion_set_ids, KHÔNG kèm tiến độ cá nhân).`,
      });
    } catch (err) {
      setStatusMsg({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể xuất gói lexicon_bundle.json.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleResyncBundleClick = async () => {
    setBusyAction('resync_bundle');
    setStatusMsg(null);
    try {
      const res = await onResyncDefaultBundle();
      if (!res.synced) {
        setStatusMsg({
          tone: 'error',
          text: `Chưa tìm thấy gói từ mặc định tại ${LOCAL_LEXICON_BUNDLE_PATH} (và chưa cấu hình link từ xa). Tác giả hãy đặt file lexicon_bundle.json vào public/data/ hoặc nhập file Word ở Tab 4.`,
        });
      } else {
        const srcLabel =
          res.source === 'remote' ? 'nguồn trực tuyến' : LOCAL_LEXICON_BUNDLE_PATH;
        setStatusMsg({
          tone: 'success',
          text: res.preservedProgress
            ? `Đã đồng bộ lại kho mặc định từ ${srcLabel}: tổng ${res.total} từ (+${res.added} mới, cập nhật ${res.updated}) và giữ nguyên toàn bộ tiến độ học cũ.`
            : `Đã nạp kho từ mặc định từ ${srcLabel}: tổng ${res.total} mục từ sẵn sàng học 100% offline.`,
        });
      }
    } catch (err) {
      setStatusMsg({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể đồng bộ lại kho mặc định.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSeedDemoClick = async () => {
    setBusyAction('seed');
    setStatusMsg(null);
    try {
      const res = await onSeedDemo();
      setStatusMsg({
        tone: 'success',
        text: `Đã tạo dữ liệu trải nghiệm: ${res.dueCount} thẻ đến hạn, ${res.solidCount} thẻ vững S≥14d (mở G7/G9), ${res.bossCount} Boss Leech và ${res.logsCreated} log 14 ngày.`,
      });
    } catch (err) {
      setStatusMsg({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể khởi tạo dữ liệu Demo.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearDemoClick = async () => {
    setBusyAction('clear_demo');
    setStatusMsg(null);
    try {
      const res = await onClearDemo();
      setStatusMsg({
        tone: 'success',
        text: res.restoredFromBackup
          ? 'Đã xóa dữ liệu Demo và khôi phục nguyên vẹn tiến độ học trước đó của bạn.'
          : 'Đã xóa dữ liệu Demo và đưa toàn bộ tiến độ về trạng thái sạch (giữ nguyên Kho từ).',
      });
    } catch (err) {
      setStatusMsg({
        tone: 'error',
        text:
          err instanceof Error ? err.message : 'Không thể xóa dữ liệu Demo.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetAllClick = async () => {
    setBusyAction('reset');
    setStatusMsg(null);
    try {
      await onResetDb();
      setConfirmReset(false);
      setStatusMsg({
        tone: 'success',
        text: 'Đã đặt lại toàn bộ dữ liệu về 8 từ mẫu gốc.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Page Header + Vintage Film Camera Engraving */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-end gap-3.5">
          <div>
            <h1 className="font-vintage text-2xl font-bold tracking-tight text-[#F6E8D5] sm:text-3xl">
              Cài đặt
            </h1>
            <p className="mt-0.5 font-mono text-xs text-[#C9B093] tabular-nums">
              {summary.lexiconCount} từ · {summary.reviewLogCount} lượt ôn
            </p>
          </div>
          <VintageFilmCameraSketch className="hidden h-12 w-20 shrink-0 text-[#DFB278]/52 sm:block" />
        </div>
      </div>

      <VintageBookplateDivider className="mx-auto max-w-md text-[#D8A86C]/45" />

      {/* Live Status Toast */}
      {statusMsg && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-[4px] border-2 px-4 py-3 text-xs font-medium shadow-[0_3px_0_rgba(26,14,8,0.45)] ${
            statusMsg.tone === 'success'
              ? 'border-[#355A2B] bg-[#DCEBD8] text-[#1F3A18]'
              : 'border-[#8C281A] bg-[#F5DFD8] text-[#6B2318]'
          }`}
        >
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{statusMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="shrink-0 font-semibold underline"
          >
            Ẩn
          </button>
        </div>
      )}

      {/* ================= 1. CLOUD ACCOUNT & AI TUTOR ================= */}
      <section className="pixel-subcard divide-y-2 divide-[#C9AA7F]/45">
        {/* Cloud Sync */}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-lg">
            <div className="flex items-center gap-2">
              {cloudSyncStatus === 'offline' ? (
                <CloudOff className="h-4 w-4 text-[#B86B2B]" />
              ) : (
                <Cloud className="h-4 w-4 text-[#9E4F19]" />
              )}
              <p className="text-sm font-bold text-[#2B1B12]">
                Đồng bộ đám mây
              </p>
              {cloudSession && (
                <span className="font-mono text-xs font-semibold text-[#42611F]">
                  @{cloudSession.username}
                </span>
              )}
            </div>

            <p className="mt-1 text-xs text-[#6B4E36]">
              {!isCloudConfigured
                ? 'Đang lưu dữ liệu cục bộ trên thiết bị.'
                : cloudSession
                  ? `Đồng bộ gần nhất: ${formatSyncTimestamp(cloudLastSyncedAt)}`
                  : 'Đăng nhập để đồng bộ tiến độ và XP giữa các thiết bị.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {cloudSession && isCloudConfigured && (
              <button
                type="button"
                disabled={cloudSyncStatus === 'syncing'}
                onClick={() => void onSyncCloudNow()}
                className="pixel-btn-cream px-3.5 py-2 text-xs whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    cloudSyncStatus === 'syncing' ? 'animate-spin' : ''
                  }`}
                />
                <span>Đồng bộ</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenCloudAccount}
              className="pixel-btn-gold px-4 py-2 text-xs whitespace-nowrap"
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>
                {cloudSession
                  ? 'Tài khoản'
                  : isCloudConfigured
                    ? 'Đăng nhập'
                    : 'Trạng thái'}
              </span>
            </button>
          </div>
        </div>

        {/* AI Tutor Selection Lookup */}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-lg">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#9E4F19]" />
              <p className="text-sm font-bold text-[#2B1B12]">
                Tra cứu nhanh AI khi bôi đen từ
              </p>
              <span
                className={`font-mono text-[11px] font-semibold ${
                  aiStatus.kind === 'ready'
                    ? 'text-[#42611F]'
                    : 'text-[#B86B2B]'
                }`}
              >
                {aiStatus.loading
                  ? 'Đang kiểm tra…'
                  : aiStatus.kind === 'ready'
                    ? 'Sẵn sàng'
                    : 'Chưa cấu hình'}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#6B4E36]">
              Bôi đen từ tiếng Anh bất kỳ để tra IPA, nghĩa ngữ cảnh và bẫy thi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isTestingAi}
              onClick={() => void handleTestAiConnection()}
              className="pixel-btn-cream px-3 py-2 text-xs whitespace-nowrap"
            >
              {isTestingAi ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9E4F19]" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-[#9E4F19]" />
              )}
              <span>Kiểm tra</span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={aiLookupEnabled}
              onClick={onToggleAiSelectionLookup}
              className={`shrink-0 px-3 py-1.5 text-xs whitespace-nowrap ${
                aiLookupEnabled ? 'pixel-btn-gold' : 'pixel-btn-cream'
              }`}
            >
              <span
                aria-hidden="true"
                className={`relative inline-flex h-4 w-7 items-center rounded-[2px] border border-[#2A1810]/60 transition-colors ${
                  aiLookupEnabled ? 'bg-[#2A1810]/35' : 'bg-[#C3A47B]'
                }`}
              >
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-[1px] bg-[#FFFDF8] transition-transform ${
                    aiLookupEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
              <span>{aiLookupEnabled ? 'Bật' : 'Tắt'}</span>
            </button>
          </div>
        </div>

        {aiTestFeedback && (
          <div className="px-5 py-3">
            <p
              role="status"
              className={`text-xs font-medium ${
                aiTestFeedback.ok ? 'text-[#42611F]' : 'text-[#8C2D1F]'
              }`}
            >
              {aiTestFeedback.text}
            </p>
          </div>
        )}
      </section>

      {/* ================= 2. FSRS-6 & SCHEDULE SETTINGS ================= */}
      <section className="pixel-subcard divide-y-2 divide-[#C9AA7F]/45">
        {/* 3-Level Study Mode (Noob B1+ / Pro B2+ / Hacker C1+) */}
        <div className="space-y-4 p-5">
          <div className="flex flex-col gap-3">
            <div>
              <div className="flex items-center gap-1.5">
                <GraduationCap className="h-4 w-4 text-[#915B10]" />
                <p className="text-sm font-semibold text-[#2B1B12]">
                  Trình độ học (Noob · Pro · Hacker)
                </p>
              </div>
              <p className="mt-1 text-xs text-[#6B4E36]">
                Đổi cấp độ linh hoạt, giữ nguyên toàn bộ lịch sử ôn tập.
              </p>
            </div>
            <div className="self-start">
              <LevelModeSwitcher
                mode={settings.studyLevelMode}
                counts={levelCounts}
                showCounts
                onChange={onUpdateStudyLevelMode}
              />
            </div>
          </div>

          {settings.studyLevelMode === 'GOAT' && (
            <div className="pixel-subcard animate-glass-enter space-y-3 !bg-[#EFE3CB] p-3.5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-bold text-[#2B1B12]">
                    Lộ trình Hacker (C1+)
                  </p>
                  <p className="mt-0.5 text-xs text-[#6B4E36]">
                    Đồng bộ trực tiếp với Tab Học mới.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Chọn lộ trình chế độ Hacker"
                  className="pixel-segmented !flex flex-wrap"
                >
                  <button
                    type="button"
                    onClick={() => onUpdateHackerMode('c1_to_c2')}
                    className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                      (settings.hackerMode ?? 'c1_to_c2') === 'c1_to_c2'
                        ? 'pixel-btn-gold'
                        : 'pixel-segmented-item'
                    }`}
                  >
                    C1 → C2
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateHackerMode('c2_direct')}
                    className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                      settings.hackerMode === 'c2_direct'
                        ? 'pixel-btn-gold'
                        : 'pixel-segmented-item'
                    }`}
                  >
                    Nhảy thẳng C2
                  </button>
                </div>
              </div>

              {settings.hackerMode === 'c2_direct' && (
                <div className="flex flex-col gap-3 border-t-2 border-[#C9AA7F]/45 pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="max-w-lg">
                    <p className="text-xs font-semibold text-[#2B1B12]">
                      Giữ lại Idiom &amp; Cụm từ mức C1
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6B4E36]">
                      Gộp thành ngữ, collocation &amp; phrasal verb bậc C1 vào lộ trình C2.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.hackerKeepC1Phrases !== false}
                    onClick={onToggleHackerKeepC1Phrases}
                    className={`shrink-0 px-3 py-1.5 text-xs whitespace-nowrap ${
                      settings.hackerKeepC1Phrases !== false
                        ? 'pixel-btn-gold'
                        : 'pixel-btn-cream'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`relative inline-flex h-4 w-7 items-center rounded-[2px] border border-[#2A1810]/60 transition-colors ${
                        settings.hackerKeepC1Phrases !== false
                          ? 'bg-[#2A1810]/35'
                          : 'bg-[#C3A47B]'
                      }`}
                    >
                      <span
                        className={`inline-block h-2.5 w-2.5 rounded-[1px] bg-[#FFFDF8] transition-transform ${
                          settings.hackerKeepC1Phrases !== false
                            ? 'translate-x-3.5'
                            : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                    <span>
                      {settings.hackerKeepC1Phrases !== false ? 'Bật' : 'Tắt'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Daily New Word Limit */}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-[#2B1B12]">
              Hạn mức từ mới / ngày
            </p>
            <p className="mt-0.5 text-xs text-[#6B4E36]">
              Mặc định Không giới hạn, học theo từng lô 5 từ.
            </p>
          </div>
          <div
            role="group"
            aria-label="Hạn mức từ mới mỗi ngày"
            className="pixel-segmented !flex flex-wrap"
          >
            {DAILY_LIMIT_OPTIONS.map((opt) => {
              const active = settings.daily_new_limit === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onUpdateDailyNewLimit(opt.value)}
                  className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                    active ? 'pixel-btn-gold' : 'pixel-segmented-item'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Target Desired Retention R* */}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-md">
            <p className="text-sm font-semibold text-[#2B1B12]">
              Mục tiêu ghi nhớ (R*)
            </p>
            <p className="mt-0.5 text-xs text-[#6B4E36]">
              Khuyến nghị 90%. Tăng cao hơn giúp nhớ sâu nhưng ôn nhiều thẻ hơn.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="range"
              aria-label="Mục tiêu duy trì trí nhớ R*"
              min={85}
              max={93}
              step={1}
              value={retentionPct}
              onChange={(e) =>
                onUpdateDesiredRetention(Number(e.target.value) / 100)
              }
              className="w-36 accent-[#9E4F19]"
            />
            <span className="w-12 text-right font-mono text-sm font-extrabold text-[#9E4F19] tabular-nums">
              {retentionPct}%
            </span>
          </div>
        </div>

        {/* Target THPT Exam Date */}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-md">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-[#9E4F19]" />
              <p className="text-sm font-semibold text-[#2B1B12]">
                Ngày thi mục tiêu
              </p>
            </div>
            <p className="mt-0.5 text-xs text-[#6B4E36]">
              {settings.exam_date && settings.exam_days_remaining !== null
                ? examCap !== null
                  ? `Còn ${settings.exam_days_remaining} ngày · Khóa trần ôn tối đa ${examCap} ngày.`
                  : settings.exam_days_remaining > 45
                    ? `Còn ${settings.exam_days_remaining} ngày (tự nén lịch ôn khi còn ≤ 45 ngày).`
                    : 'Ngày thi đã qua — chọn ngày mới để đếm ngược.'
                : 'Khi còn ≤ 45 ngày, hệ thống tự nén khoảng ôn trước ngày thi.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Ngày thi THPT mục tiêu"
              value={settings.exam_date ?? ''}
              onChange={(e) => onUpdateExamDate(e.target.value || null)}
              className="pixel-control px-3 py-2 font-mono text-xs text-[#2B1B12]"
            />
            {settings.exam_date && (
              <button
                type="button"
                onClick={() => onUpdateExamDate(null)}
                className="pixel-btn-cream px-3 py-2 text-xs whitespace-nowrap"
              >
                Xóa
              </button>
            )}
          </div>
        </div>

        {/* Easy Days (T2 - CN) */}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-[#2B1B12]">
              Ngày giảm tải (Easy Days)
            </p>
            <p className="mt-0.5 text-xs text-[#6B4E36]">
              Đánh dấu các ngày bận trong tuần trên biểu đồ dự báo.
            </p>
          </div>

          <div
            role="group"
            aria-label="Chọn Easy Days trong tuần"
            className="flex flex-wrap items-center gap-1.5"
          >
            {WEEKDAY_ITEMS.map(({ day, label }) => {
              const active = easyDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleEasyDay(day)}
                  className={`h-9 w-9 p-0 font-mono text-xs font-bold ${
                    active ? 'pixel-btn-gold' : 'pixel-btn-cream'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================= 3. VOICE & AUDIO ================= */}
      <section className="pixel-subcard divide-y-2 divide-[#C9AA7F]/45">
        {/* Sound Effects */}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-[#2B1B12]">
              Âm thanh hiệu ứng (SFX)
            </p>
            <p className="mt-0.5 text-xs text-[#6B4E36]">
              Âm thanh phản hồi khi trả lời đúng, combo và đấu Boss.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleSound}
            className="pixel-btn-cream px-4 py-2 text-xs whitespace-nowrap"
          >
            {settings.sound_enabled ? (
              <Volume2 className="h-4 w-4 text-[#9E4F19]" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#876649]" />
            )}
            <span>{settings.sound_enabled ? 'Đang bật' : 'Đã tắt'}</span>
          </button>
        </div>

        {/* Voice Accent UK / US */}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-[#2B1B12]">
              Giọng đọc tiếng Anh
            </p>
            <p className="mt-0.5 text-xs text-[#6B4E36]">
              Chọn giọng Anh–Anh (UK) hoặc Anh–Mỹ (US) cho phát âm.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Chọn giọng phát âm tiếng Anh"
              value={settings.voice_accent}
              onChange={(e) =>
                onUpdateVoiceAccent(e.target.value as VoiceAccent)
              }
              className="pixel-control px-3 py-2 font-mono text-xs text-[#2B1B12]"
            >
              <option value="en-GB">Anh–Anh (UK)</option>
              <option value="en-US">Anh–Mỹ (US)</option>
            </select>
            <button
              type="button"
              onClick={() =>
                speakEnglish('mitigate carbon neutrality', {
                  accent: settings.voice_accent,
                  rate: 1.0,
                })
              }
              className="pixel-btn-cream px-3 py-2 text-xs whitespace-nowrap"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Nghe thử</span>
            </button>
          </div>
        </div>
      </section>

      {/* ================= 4. JSON BACKUP & COLLAPSIBLE ADVANCED DATA ================= */}
      <section className="pixel-subcard divide-y-2 divide-[#C9AA7F]/45">
        {/* Export / Import JSON */}
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <Database className="h-4 w-4 text-[#9E4F19]" />
              <p className="text-sm font-semibold text-[#2B1B12]">
                Sao lưu &amp; Khôi phục JSON
              </p>
            </div>
            <p className="mt-0.5 text-xs text-[#6B4E36]">
              Xuất hoặc nhập toàn bộ kho từ, tiến độ và cài đặt ngoại tuyến.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleExportClick()}
              className="pixel-btn-gold px-3.5 py-2 text-xs whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Xuất JSON</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => fileInputRef.current?.click()}
              className="pixel-btn-cream px-3.5 py-2 text-xs whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Nhập JSON</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleImportFileChange(e)}
              className="hidden"
            />
          </div>
        </div>

        {/* Collapsible Advanced & Maintenance Drawer */}
        <div>
          <button
            type="button"
            onClick={() => setShowAdvancedData((v) => !v)}
            aria-expanded={showAdvancedData}
            className="flex w-full items-center justify-between px-5 py-3.5 text-left transition-colors hover:bg-[#E6D4B4]/45"
          >
            <span className="text-xs font-bold uppercase tracking-wide text-[#6B4E36]">
              Tùy chọn nâng cao &amp; Dữ liệu
            </span>
            <ChevronDown
              className={`h-4 w-4 text-[#876649] transition-transform duration-200 ${
                showAdvancedData ? 'rotate-180' : ''
              }`}
            />
          </button>

          {showAdvancedData && (
            <div className="animate-glass-enter divide-y-2 divide-[#C9AA7F]/45 border-t-2 border-[#C9AA7F]/45">
              {/* Default Lexicon Bundle */}
              <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="max-w-md">
                  <div className="flex items-center gap-1.5">
                    <Package className="h-4 w-4 text-[#9E4F19]" />
                    <p className="text-sm font-semibold text-[#2B1B12]">
                      Kho từ mặc định (lexicon_bundle.json)
                    </p>
                  </div>
                  <p className="mt-0.5 text-xs text-[#6B4E36]">
                    Xuất gói kho từ chia sẻ hoặc đồng bộ lại từ bản gốc mà giữ nguyên tiến độ.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null || summary.lexiconCount === 0}
                    onClick={() => void handleExportBundleClick()}
                    className="pixel-btn-cream px-3 py-2 text-xs !text-[#9E4F19] whitespace-nowrap"
                  >
                    <Package className="h-3.5 w-3.5" />
                    <span>Xuất gói</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleResyncBundleClick()}
                    className="pixel-btn-cream px-3 py-2 text-xs whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        busyAction === 'resync_bundle' ? 'animate-spin' : ''
                      }`}
                    />
                    <span>Đồng bộ kho gốc</span>
                  </button>
                </div>
              </div>

              {/* Seed Demo Progress & Clear Demo */}
              <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="max-w-md">
                  <div className="flex items-center gap-1.5">
                    <FlaskConical className="h-4 w-4 text-[#42611F]" />
                    <p className="text-sm font-semibold text-[#2B1B12]">
                      Dữ liệu Demo
                    </p>
                  </div>
                  <p className="mt-0.5 text-xs text-[#6B4E36]">
                    Nạp nhanh thẻ mẫu để thử các chế độ ôn tập và biểu đồ phân tích.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null || summary.lexiconCount === 0}
                    onClick={() => void handleSeedDemoClick()}
                    className="inline-flex items-center gap-1.5 rounded-[3px] border-2 border-[#2A1810] bg-[#4F775A] px-3 py-2 text-xs font-bold text-[#FFF6E5] whitespace-nowrap shadow-[0_3px_0_#243B29] transition-colors hover:bg-[#3F6249] disabled:opacity-50"
                  >
                    <FlaskConical className="h-3.5 w-3.5" />
                    <span>Nạp Demo</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleClearDemoClick()}
                    className="pixel-btn-crimson px-3 py-2 text-xs whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Xóa Demo</span>
                  </button>
                </div>
              </div>

              {/* Reset starter data */}
              <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-[#2B1B12]">
                    Đặt lại dữ liệu gốc
                  </p>
                  <p className="mt-0.5 text-xs text-[#6B4E36]">
                    Xóa toàn bộ tiến độ cục bộ và đưa ứng dụng về trạng thái khởi đầu.
                  </p>
                </div>

                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="pixel-btn-crimson px-3.5 py-2 text-xs whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Đặt lại</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleResetAllClick()}
                      className="pixel-btn-crimson px-3.5 py-2 text-xs whitespace-nowrap disabled:opacity-50"
                    >
                      Xác nhận xóa
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="pixel-btn-cream px-3 py-2 text-xs whitespace-nowrap"
                    >
                      Hủy
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ================= 5. ABOUT & GUIDE ================= */}
      <section className="pixel-subcard vintage-book-folio p-5">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => setShowFsrsVerifier((prev) => !prev)}
              aria-expanded={showFsrsVerifier}
              aria-label="Mở Kiểm Định Thuật Toán FSRS-6"
              title="Bấm logo √3 để kiểm định FSRS-6"
              className="group rounded-[3px] p-1 transition-transform duration-150 hover:scale-105 active:scale-95"
            >
              <BrandMark size="lg" />
            </button>

            <div>
              <h2 className="text-sm font-bold tracking-tight text-[#2B1B12]">
                Căn 3 Study Group · Created by Trường Nhật
              </h2>
              <p className="mt-0.5 text-xs text-[#6B4E36]">
                Học từ vựng học thuật FSRS-6 tích hợp ngữ cảnh Vật lý 12.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onStartTour}
              className="pixel-btn-gold shrink-0 px-3.5 py-2 text-xs whitespace-nowrap"
            >
              <Compass className="h-3.5 w-3.5" />
              <span>Xem Tour</span>
            </button>

            <button
              type="button"
              onClick={onOpenGuide}
              className="pixel-btn-cream shrink-0 px-3.5 py-2 text-xs whitespace-nowrap"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Hướng dẫn</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col items-center gap-1 border-t border-[#C4A173]/45 pt-3">
          <VintageLeatherSealEmblem
            label="CĂN 3"
            className="h-7 w-24 text-[#8C5E32]/55"
          />
        </div>
      </section>

      {/* Live FSRS-6 Mathematical Verification UI (triggered by clicking √3 logo) */}
      {showFsrsVerifier && (
        <FsrsVerificationPanel onClose={() => setShowFsrsVerifier(false)} />
      )}
    </div>
  );
}
