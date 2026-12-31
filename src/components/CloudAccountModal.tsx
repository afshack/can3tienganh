import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import {
  formatSyncTimestamp,
  normalizeUsername,
  type CloudConflictState,
  type CloudSession,
  type CloudSyncStatus,
} from '../engine/cloudSync';

export interface CloudAccountModalProps {
  isOpen: boolean;
  isConfigured: boolean;
  session: CloudSession | null;
  syncStatus: CloudSyncStatus;
  lastSyncedAt: number | null;
  syncError: string | null;
  conflict: CloudConflictState | null;
  onClose: () => void;
  onSignIn: (username: string, password: string) => Promise<void>;
  onSignUp: (username: string, password: string) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onResolveConflict: (choice: 'cloud' | 'local') => Promise<void>;
  onSignOut: (clearLocalProgress: boolean) => Promise<void>;
}

export function CloudAccountModal({
  isOpen,
  isConfigured,
  session,
  syncStatus,
  lastSyncedAt,
  syncError,
  conflict,
  onClose,
  onSignIn,
  onSignUp,
  onSyncNow,
  onResolveConflict,
  onSignOut,
}: CloudAccountModalProps) {
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setFormError(null);
      setPassword('');
      setConfirmLogoutOpen(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting && !logoutBusy && !conflict) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, logoutBusy, conflict, onClose]);

  if (!isOpen) return null;

  const normalizedPreview = normalizeUsername(username);
  const showNormalizedHint =
    username.trim().length > 0 && normalizedPreview !== username.trim();

  const handleSubmitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    setSubmitting(true);
    try {
      if (authTab === 'login') {
        await onSignIn(username, password);
      } else {
        await onSignUp(username, password);
      }
      setPassword('');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Không thể hoàn tất thao tác tài khoản.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleChooseConflict = async (choice: 'cloud' | 'local') => {
    if (submitting) return;
    setFormError(null);
    setSubmitting(true);
    try {
      await onResolveConflict(choice);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Không thể đồng bộ bản dữ liệu đã chọn.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmLogout = async (clearLocal: boolean) => {
    if (logoutBusy) return;
    setLogoutBusy(true);
    setFormError(null);
    try {
      await onSignOut(clearLocal);
      setConfirmLogoutOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Không thể đăng xuất.',
      );
    } finally {
      setLogoutBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-account-modal-title"
      className="ds-modal-backdrop fixed inset-0 z-[60] flex items-center justify-center p-4"
      onClick={() => {
        if (!submitting && !logoutBusy && !conflict) {
          onClose();
        }
      }}
    >
      <div
        className="ds-modal-panel relative max-h-[88vh] w-full max-w-md overflow-y-auto rounded-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#C9AA7F] bg-[#EFE3CB] text-[#9E4F19]">
              {syncStatus === 'offline' ? (
                <CloudOff className="h-5 w-5 text-[#8A5316]" />
              ) : (
                <Cloud className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2
                id="cloud-account-modal-title"
                className="font-vintage text-base font-bold tracking-tight text-[#2C1A0E]"
              >
                Tài khoản &amp; Đồng bộ đám mây
              </h2>
              <p className="mt-0.5 text-xs text-[#6E5038]">
                Giữ nguyên tiến độ học khi đổi thiết bị hoặc đổi trình duyệt
              </p>
            </div>
          </div>

          {!conflict && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng hộp thoại tài khoản"
              className="ds-btn-ghost flex h-9 w-9 shrink-0 p-0 text-[#6E5038] hover:text-[#2C1A0E]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* ================= STATE 1: NOT CONFIGURED IN config.ts ================= */}
        {!isConfigured ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-[#B86524] bg-[#F4E3C5] p-4 text-xs leading-relaxed text-[#6E340F]">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#9E4F19]" />
                <div>
                  <p className="font-bold text-[#2C1A0E]">
                    Chưa cấu hình máy chủ đồng bộ trong config.ts
                  </p>
                  <p className="mt-1">
                    Ứng dụng vẫn hoạt động hoàn toàn bình thường ở chế độ
                    Offline (IndexedDB). Tác giả chỉ cần dán{' '}
                    <span className="font-mono font-semibold text-[#2C1A0E]">
                      FIREBASE_API_KEY
                    </span>{' '}
                    và{' '}
                    <span className="font-mono font-semibold text-[#2C1A0E]">
                      FIREBASE_DB_URL
                    </span>{' '}
                    trong <span className="font-mono font-semibold">src/config.ts</span> để
                    mở khóa đồng bộ đám mây.
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="ds-btn-primary flex w-full px-4 py-3 text-xs"
            >
              Tiếp tục học không cần tài khoản
            </button>
          </div>
        ) : conflict ? (
          /* ================= STATE 2: CONFLICT CHOOSER ================= */
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-[#C9AA7F] bg-[#EFE3CB] p-3.5 text-xs leading-relaxed text-[#2C1A0E]">
              <p className="font-bold">
                Phát hiện tiến độ ở cả máy này và tài khoản @{conflict.session.username}
              </p>
              <p className="mt-1 text-[#5B402A]">
                Chọn bản tiến độ bạn muốn giữ lại để tránh ghi đè nhầm dữ liệu
                học:
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Cloud Snapshot Card */}
              <div
                className={`rounded-2xl border p-3.5 text-xs ${
                  conflict.recommended === 'cloud'
                    ? 'border-[#4F775A] bg-[#DFEBDC]'
                    : 'border-[#C9AA7F] bg-[#FBF4E6]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-[#2C1A0E]">
                    Bản trên mây
                  </span>
                  {conflict.recommended === 'cloud' && (
                    <span className="font-mono text-[10px] font-bold text-[#233E2A]">
                      Khuyên dùng
                    </span>
                  )}
                </div>
                <dl className="mt-2 space-y-1 font-mono text-[11px] text-[#5B402A] tabular-nums">
                  <div className="flex justify-between">
                    <dt>Từ đã học:</dt>
                    <dd className="font-bold text-[#2C1A0E]">
                      {conflict.cloudSummary.studiedWordsCount}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Lượt ôn:</dt>
                    <dd className="font-bold text-[#2C1A0E]">
                      {conflict.cloudSummary.reviewLogsCount}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>XP:</dt>
                    <dd className="font-bold text-[#2C1A0E]">
                      {conflict.cloudSummary.totalXp}
                    </dd>
                  </div>
                  <p className="pt-1 text-[10px] text-[#6E5038]">
                    {formatSyncTimestamp(conflict.cloudSummary.updatedAt)}
                  </p>
                </dl>
              </div>

              {/* Local Snapshot Card */}
              <div
                className={`rounded-2xl border p-3.5 text-xs ${
                  conflict.recommended === 'local'
                    ? 'border-[#4F775A] bg-[#DFEBDC]'
                    : 'border-[#C9AA7F] bg-[#FBF4E6]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-[#2C1A0E]">
                    Bản trên máy này
                  </span>
                  {conflict.recommended === 'local' && (
                    <span className="font-mono text-[10px] font-bold text-[#233E2A]">
                      Khuyên dùng
                    </span>
                  )}
                </div>
                <dl className="mt-2 space-y-1 font-mono text-[11px] text-[#5B402A] tabular-nums">
                  <div className="flex justify-between">
                    <dt>Từ đã học:</dt>
                    <dd className="font-bold text-[#2C1A0E]">
                      {conflict.localSummary.studiedWordsCount}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Lượt ôn:</dt>
                    <dd className="font-bold text-[#2C1A0E]">
                      {conflict.localSummary.reviewLogsCount}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>XP:</dt>
                    <dd className="font-bold text-[#2C1A0E]">
                      {conflict.localSummary.totalXp}
                    </dd>
                  </div>
                  <p className="pt-1 text-[10px] text-[#6E5038]">
                    {formatSyncTimestamp(conflict.localSummary.updatedAt)}
                  </p>
                </dl>
              </div>
            </div>

            {formError && (
              <p className="rounded-xl border border-[#B84A39] bg-[#F5DFD8] px-3 py-2 text-xs font-medium text-[#6B2318]">
                {formError}
              </p>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleChooseConflict('cloud')}
                className="ds-btn-primary flex w-full px-4 py-3 text-xs"
              >
                <CloudDownload className="h-4 w-4" />
                <span>Giữ bản trên mây (tải về máy này)</span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleChooseConflict('local')}
                className="ds-btn-secondary flex w-full px-4 py-3 text-xs"
              >
                <CloudUpload className="h-4 w-4 text-[#9E4F19]" />
                <span>Đẩy bản trên máy lên mây</span>
              </button>
            </div>
          </div>
        ) : session ? (
          /* ================= STATE 3: SIGNED IN ================= */
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-[#C9AA7F] bg-[#FBF4E6] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#9E4F19] text-sm font-bold text-[#FFF6E5] shadow-sm">
                    {session.username.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-mono text-sm font-bold text-[#2C1A0E]">
                      @{session.username}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs">
                      <span
                        className={`inline-block h-2 w-2 rounded-full ${
                          syncStatus === 'synced'
                            ? 'bg-[#4F775A]'
                            : syncStatus === 'syncing'
                              ? 'animate-pulse bg-[#B86524]'
                              : syncStatus === 'offline'
                                ? 'bg-[#B86524]'
                                : syncStatus === 'error'
                                  ? 'bg-[#B84A39]'
                                  : 'bg-[#8A694A]'
                        }`}
                      />
                      <span
                        className={`font-semibold ${
                          syncStatus === 'synced'
                            ? 'text-[#233E2A]'
                            : syncStatus === 'syncing'
                              ? 'text-[#9E4F19]'
                              : syncStatus === 'offline'
                                ? 'text-[#6E340F]'
                                : syncStatus === 'error'
                                  ? 'text-[#6B2318]'
                                  : 'text-[#5B402A]'
                        }`}
                      >
                        {syncStatus === 'synced'
                          ? 'Đã lưu mây ✓'
                          : syncStatus === 'syncing'
                            ? 'Đang đồng bộ...'
                            : syncStatus === 'offline'
                              ? 'Ngoại tuyến (sẽ tự lưu khi có mạng)'
                              : syncStatus === 'error'
                                ? 'Lỗi đồng bộ'
                                : 'Sẵn sàng đồng bộ'}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-3.5 flex items-center justify-between border-t border-[#D4BA94] pt-3 text-xs">
                <span className="text-[#6E5038]">
                  Đồng bộ gần nhất
                </span>
                <span className="font-mono font-semibold text-[#2C1A0E] tabular-nums">
                  {formatSyncTimestamp(lastSyncedAt)}
                </span>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-[#6E5038]">
                Chỉ đồng bộ tiến độ FSRS-6, nhật ký ôn (tối đa 1.500 lượt gần
                nhất), XP và cài đặt — tự động lưu ngầm sau mỗi lượt học.
              </p>
            </div>

            {(syncError || formError) && (
              <div className="rounded-xl border border-[#B84A39] bg-[#F5DFD8] px-3.5 py-2.5 text-xs font-medium text-[#6B2318]">
                {formError ?? syncError}
              </div>
            )}

            {!confirmLogoutOpen ? (
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  disabled={syncStatus === 'syncing'}
                  onClick={() => void onSyncNow()}
                  className="ds-btn-primary flex flex-1 px-4 py-2.5 text-xs"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {syncStatus === 'syncing'
                      ? 'Đang đồng bộ...'
                      : 'Đồng bộ ngay'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmLogoutOpen(true)}
                  className="ds-btn-danger px-4 py-2.5 text-xs"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 rounded-2xl border border-[#B84A39] bg-[#F5DFD8] p-4">
                <p className="text-xs font-bold text-[#6B2318]">
                  Bạn muốn xử lý dữ liệu học cục bộ trên máy này thế nào khi đăng
                  xuất?
                </p>
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={logoutBusy}
                    onClick={() => void handleConfirmLogout(false)}
                    className="ds-btn-secondary flex w-full px-3.5 py-2.5 text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#3B6347]" />
                    <span>Đăng xuất &amp; Giữ tiến độ trên máy này</span>
                  </button>
                  <button
                    type="button"
                    disabled={logoutBusy}
                    onClick={() => void handleConfirmLogout(true)}
                    className="ds-btn-danger flex w-full px-3.5 py-2.5 text-xs font-bold"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Đăng xuất &amp; Xóa tiến độ máy này (giữ kho từ)</span>
                  </button>
                  <button
                    type="button"
                    disabled={logoutBusy}
                    onClick={() => setConfirmLogoutOpen(false)}
                    className="ds-btn-ghost w-full py-2 text-xs"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ================= STATE 4: SIGN IN / REGISTER FORM ================= */
          <div className="mt-5 space-y-4">
            {/* 2-Tab Switcher */}
            <div
              role="tablist"
              aria-label="Chọn đăng nhập hoặc tạo tài khoản"
              className="ds-seg-tray grid w-full grid-cols-2"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'login'}
                onClick={() => {
                  setAuthTab('login');
                  setFormError(null);
                }}
                className={`ds-seg-item text-xs ${
                  authTab === 'login' ? 'ds-seg-active' : ''
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'register'}
                onClick={() => {
                  setAuthTab('register');
                  setFormError(null);
                }}
                className={`ds-seg-item text-xs ${
                  authTab === 'register' ? 'ds-seg-active' : ''
                }`}
              >
                Tạo tài khoản mới
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitAuth(e)} className="space-y-3.5">
              <div>
                <label
                  htmlFor="cloud-username"
                  className="mb-1.5 block text-xs font-semibold text-[#2C1A0E]"
                >
                  Tên đăng nhập
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8A694A]" />
                  <input
                    id="cloud-username"
                    type="text"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="vd: truong_nhat"
                    className="w-full rounded-xl border border-[#C8B08A] bg-[#FFFBF2] py-2.5 pr-3.5 pl-10 font-mono text-sm text-[#2B1B12] placeholder:text-[#8A694A] focus:border-[#9E4F19] focus:outline-none"
                  />
                </div>
                {showNormalizedHint && (
                  <p className="mt-1 font-mono text-[11px] font-medium text-[#9E4F19]">
                    Chuẩn hóa: @{normalizedPreview || '...'}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="cloud-password"
                  className="mb-1.5 block text-xs font-semibold text-[#2C1A0E]"
                >
                  Mật khẩu (từ 6 ký tự trở lên)
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8A694A]" />
                  <input
                    id="cloud-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={
                      authTab === 'login' ? 'current-password' : 'new-password'
                    }
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu..."
                    className="w-full rounded-xl border border-[#C8B08A] bg-[#FFFBF2] py-2.5 pr-10 pl-10 text-sm text-[#2B1B12] placeholder:text-[#8A694A] focus:border-[#9E4F19] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-[#6E5038] hover:text-[#2C1A0E]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] px-3 py-2 text-[11px] text-[#5B402A]">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9E4F19]" />
                <span>
                  Ghi nhớ mật khẩu vì không cần email xác minh. Chỉ dùng tên
                  đăng nhập (chữ thường, số, gạch dưới).
                </span>
              </div>

              {formError && (
                <div className="rounded-xl border border-[#B84A39] bg-[#F5DFD8] px-3.5 py-2.5 text-xs font-medium text-[#6B2318]">
                  {formError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="ds-btn-primary flex w-full px-4 py-3 text-xs"
              >
                {submitting && <RefreshCw className="h-4 w-4 animate-spin" />}
                <span>
                  {authTab === 'login'
                    ? submitting
                      ? 'Đang đăng nhập...'
                      : 'Đăng nhập & Đồng bộ'
                    : submitting
                      ? 'Đang tạo tài khoản...'
                      : 'Tạo tài khoản & Lưu mây'}
                </span>
              </button>
            </form>

            <button
              type="button"
              onClick={onClose}
              className="ds-btn-ghost w-full py-2 text-xs"
            >
              Tiếp tục học không cần tài khoản
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
