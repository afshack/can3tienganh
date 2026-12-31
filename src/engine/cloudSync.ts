import {
  FIREBASE_API_KEY,
  getNormalizedFirebaseDbUrl,
  isCloudSyncConfigured,
} from '../config';
import type { AppSettings, LexicalItem, ReviewLog, UserItemState } from '../types';

export const MAX_CLOUD_REVIEW_LOGS = 3000;
const SESSION_STORAGE_KEY = 'can3_vocab_v1_cloud_session';
const LAST_SYNCED_STORAGE_KEY = 'can3_vocab_v1_cloud_last_synced_at';
const LOCAL_UPDATED_AT_KEY = 'can3_vocab_v1_local_updated_at';
const LOCAL_SETTINGS_UPDATED_AT_KEY = 'can3_vocab_v1_local_settings_updated_at';
const TOKEN_REFRESH_BUFFER_MS = 2 * 60 * 1000;
const SAFE_UID_RE = /^[A-Za-z0-9_-]{4,128}$/;

export interface CloudSession {
  uid: string;
  username: string;
  idToken: string;
  refreshToken: string;
  expiresAt: number;
}

export type CloudSyncStatus =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error';

export interface CloudGamificationPayload {
  total_xp: number;
  demo_seeded?: boolean;
}

export interface CloudProgressPayload {
  version: 1;
  updatedAt: number;
  progressUpdatedAt?: number;
  settingsUpdatedAt?: number;
  userItemStates: Record<string, UserItemState>;
  reviewLogs: ReviewLog[];
  customItems?: LexicalItem[];
  gamification: CloudGamificationPayload;
  settings: Partial<AppSettings>;
}

export interface CloudProgressSummary {
  updatedAt: number;
  studiedWordsCount: number;
  reviewLogsCount: number;
  totalXp: number;
  hasProgress: boolean;
}

export interface CloudConflictState {
  session: CloudSession;
  localSummary: CloudProgressSummary;
  cloudSummary: CloudProgressSummary;
  cloudPayload: CloudProgressPayload;
  recommended: 'cloud' | 'local';
}

export class CloudSyncError extends Error {
  readonly code: string;
  readonly isNetworkError: boolean;
  readonly isAuthError: boolean;

  constructor(
    message: string,
    opts?: { code?: string; isNetworkError?: boolean; isAuthError?: boolean },
  ) {
    super(message);
    this.name = 'CloudSyncError';
    this.code = opts?.code ?? 'UNKNOWN';
    this.isNetworkError = Boolean(opts?.isNetworkError);
    this.isAuthError = Boolean(opts?.isAuthError);
  }
}

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_]/g, '');
}

export function validateCredentials(
  rawUsername: string,
  password: string,
):
  | { ok: true; username: string; email: string }
  | { ok: false; message: string } {
  const username = normalizeUsername(rawUsername);
  if (username.length < 3 || username.length > 24) {
    return {
      ok: false,
      message:
        'Tên đăng nhập chỉ gồm chữ thường (a-z), số (0-9) và gạch dưới (_), dài từ 3 đến 24 ký tự.',
    };
  }
  if (password.length < 6) {
    return {
      ok: false,
      message: 'Mật khẩu phải có ít nhất 6 ký tự.',
    };
  }
  if (password.length > 128) {
    return {
      ok: false,
      message: 'Mật khẩu quá dài (tối đa 128 ký tự).',
    };
  }
  return {
    ok: true,
    username,
    email: `${username}@can3.app`,
  };
}

function mapFirebaseAuthError(codeRaw: string): string {
  const code = codeRaw.split(':')[0].trim().toUpperCase();
  switch (code) {
    case 'EMAIL_EXISTS':
      return 'Tên đăng nhập này đã được sử dụng. Hãy chọn tên khác hoặc chuyển sang Đăng nhập.';
    case 'EMAIL_NOT_FOUND':
    case 'INVALID_PASSWORD':
    case 'INVALID_LOGIN_CREDENTIALS':
      return 'Sai tên đăng nhập hoặc mật khẩu. Vui lòng kiểm tra lại.';
    case 'WEAK_PASSWORD':
      return 'Mật khẩu quá yếu. Vui lòng nhập ít nhất 6 ký tự.';
    case 'TOO_MANY_ATTEMPTS_TRY_LATER':
      return 'Bạn thao tác quá nhiều lần. Vui lòng chờ vài phút rồi thử lại.';
    case 'USER_DISABLED':
      return 'Tài khoản này đã bị vô hiệu hóa.';
    case 'OPERATION_NOT_ALLOWED':
      return 'Máy chủ Firebase chưa bật đăng nhập Email/Password trong Authentication.';
    case 'API_KEY_INVALID':
      return 'FIREBASE_API_KEY trong config.ts không hợp lệ.';
    case 'TOKEN_EXPIRED':
    case 'INVALID_REFRESH_TOKEN':
    case 'USER_NOT_FOUND':
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    default:
      return `Không thể xác thực tài khoản (${code || 'UNKNOWN'}).`;
  }
}

export function isNetworkOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (err instanceof CloudSyncError && err.isNetworkError) {
    return true;
  }
  if (err instanceof TypeError) {
    return true;
  }
  return false;
}

// ---------------- Session & Timestamp Storage ----------------

export function loadCloudSession(): CloudSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CloudSession>;
    if (
      typeof parsed.uid === 'string' &&
      SAFE_UID_RE.test(parsed.uid) &&
      typeof parsed.username === 'string' &&
      parsed.username.length > 0 &&
      typeof parsed.idToken === 'string' &&
      parsed.idToken.length > 0 &&
      typeof parsed.refreshToken === 'string' &&
      parsed.refreshToken.length > 0 &&
      typeof parsed.expiresAt === 'number' &&
      Number.isFinite(parsed.expiresAt)
    ) {
      return {
        uid: parsed.uid,
        username: parsed.username,
        idToken: parsed.idToken,
        refreshToken: parsed.refreshToken,
        expiresAt: parsed.expiresAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCloudSession(session: CloudSession): void {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function clearCloudSession(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    localStorage.removeItem(LAST_SYNCED_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function loadLastSyncedAt(): number | null {
  try {
    const raw = localStorage.getItem(LAST_SYNCED_STORAGE_KEY);
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

export function saveLastSyncedAt(ts: number): void {
  try {
    localStorage.setItem(LAST_SYNCED_STORAGE_KEY, String(ts));
  } catch {
    // Ignore
  }
}

export function loadLocalUpdatedAt(): number {
  try {
    const raw = localStorage.getItem(LOCAL_UPDATED_AT_KEY);
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

export function touchLocalUpdatedAt(ts: number = Date.now()): number {
  try {
    localStorage.setItem(LOCAL_UPDATED_AT_KEY, String(ts));
  } catch {
    // Ignore
  }
  return ts;
}

export function loadLocalProgressUpdatedAt(): number {
  return loadLocalUpdatedAt();
}

export function touchLocalProgressUpdatedAt(ts: number = Date.now()): number {
  return touchLocalUpdatedAt(ts);
}

export function loadLocalSettingsUpdatedAt(): number {
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_UPDATED_AT_KEY);
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

export function touchLocalSettingsUpdatedAt(ts: number = Date.now()): number {
  try {
    localStorage.setItem(LOCAL_SETTINGS_UPDATED_AT_KEY, String(ts));
  } catch {
    // Ignore
  }
  return ts;
}

// ---------------- Firebase Auth REST API ----------------

function assertConfigured(): { apiKey: string; dbUrl: string } {
  if (!isCloudSyncConfigured()) {
    throw new CloudSyncError(
      'Chưa cấu hình máy chủ đồng bộ trong config.ts',
      { code: 'NOT_CONFIGURED' },
    );
  }
  return {
    apiKey: FIREBASE_API_KEY.trim(),
    dbUrl: getNormalizedFirebaseDbUrl(),
  };
}

interface AuthRestResponse {
  localId?: string;
  idToken?: string;
  refreshToken?: string;
  expiresIn?: string;
  error?: { message?: string };
}

async function performAuthRequest(
  endpoint: 'accounts:signUp' | 'accounts:signInWithPassword',
  rawUsername: string,
  password: string,
): Promise<CloudSession> {
  const { apiKey } = assertConfigured();
  const checked = validateCredentials(rawUsername, password);
  if (!checked.ok) {
    throw new CloudSyncError(checked.message, { code: 'VALIDATION' });
  }

  let res: Response;
  try {
    res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/${endpoint}?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: checked.email,
          password,
          returnSecureToken: true,
        }),
      },
    );
  } catch {
    throw new CloudSyncError(
      'Không có kết nối mạng. Vui lòng kiểm tra Internet rồi thử lại.',
      { code: 'NETWORK_ERROR', isNetworkError: true },
    );
  }

  let data: AuthRestResponse = {};
  try {
    data = (await res.json()) as AuthRestResponse;
  } catch {
    // Non-JSON response
  }

  if (!res.ok) {
    const code = data.error?.message ?? `HTTP_${res.status}`;
    throw new CloudSyncError(mapFirebaseAuthError(code), {
      code,
      isAuthError: true,
    });
  }

  if (
    !data.localId ||
    !SAFE_UID_RE.test(data.localId) ||
    !data.idToken ||
    !data.refreshToken
  ) {
    throw new CloudSyncError(
      'Phản hồi xác thực từ máy chủ không đầy đủ. Vui lòng thử lại.',
      { code: 'INVALID_RESPONSE' },
    );
  }

  const expiresInSec = Math.max(60, Number(data.expiresIn) || 3600);
  const session: CloudSession = {
    uid: data.localId,
    username: checked.username,
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    expiresAt: Date.now() + expiresInSec * 1000,
  };
  saveCloudSession(session);
  return session;
}

export async function signUpWithUsername(
  rawUsername: string,
  password: string,
): Promise<CloudSession> {
  return performAuthRequest('accounts:signUp', rawUsername, password);
}

export async function signInWithUsername(
  rawUsername: string,
  password: string,
): Promise<CloudSession> {
  return performAuthRequest(
    'accounts:signInWithPassword',
    rawUsername,
    password,
  );
}

interface RefreshTokenResponse {
  id_token?: string;
  refresh_token?: string;
  user_id?: string;
  expires_in?: string;
  error?: { message?: string };
}

export async function refreshCloudSession(
  session: CloudSession,
): Promise<CloudSession> {
  const { apiKey } = assertConfigured();
  let res: Response;
  try {
    res = await fetch(
      `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(session.refreshToken)}`,
      },
    );
  } catch {
    throw new CloudSyncError(
      'Ngoại tuyến — chưa thể gia hạn phiên đồng bộ.',
      { code: 'NETWORK_ERROR', isNetworkError: true },
    );
  }

  let data: RefreshTokenResponse = {};
  try {
    data = (await res.json()) as RefreshTokenResponse;
  } catch {
    // Non-JSON
  }

  if (!res.ok || !data.id_token || !data.refresh_token) {
    const code = data.error?.message ?? `HTTP_${res.status}`;
    throw new CloudSyncError(mapFirebaseAuthError(code), {
      code,
      isAuthError: true,
    });
  }

  const expiresInSec = Math.max(60, Number(data.expires_in) || 3600);
  const nextSession: CloudSession = {
    uid:
      data.user_id && SAFE_UID_RE.test(data.user_id)
        ? data.user_id
        : session.uid,
    username: session.username,
    idToken: data.id_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + expiresInSec * 1000,
  };
  saveCloudSession(nextSession);
  return nextSession;
}

export async function ensureFreshSession(
  session: CloudSession,
  nowMs: number = Date.now(),
): Promise<CloudSession> {
  if (session.expiresAt - nowMs > TOKEN_REFRESH_BUFFER_MS) {
    return session;
  }
  return refreshCloudSession(session);
}

// ---------------- Payload Serialization & Comparison ----------------

function isTouchedUserState(st: UserItemState): boolean {
  return (
    st.state !== 'NEW' ||
    st.reps > 0 ||
    st.lapses > 0 ||
    st.suspended ||
    Boolean(st.mnemonic && st.mnemonic.trim().length > 0) ||
    Boolean(st.customMnemonic && st.customMnemonic.trim().length > 0) ||
    st.item_id.startsWith('CUSTOM_') ||
    Boolean(st.inNewDrillQueue) ||
    Boolean(st.graduatedTodayDay) ||
    Boolean(st.drillModesCompleted && st.drillModesCompleted.length > 0) ||
    Boolean(st.boss_active) ||
    st.is_leech ||
    Boolean(st.is_mastered)
  );
}

/**
 * Per-item merge between a local and remote UserItemState:
 * - Picks the copy with newer `last_review` (tie-breaking on higher `reps`, more drill modes, then `updated_at`).
 * - Always preserves non-empty `customMnemonic` and `mnemonic` from either side.
 * - Unions `drillModesCompleted` if both copies are still in the `new_drill` queue.
 */
export function mergeUserItemStatePair(
  local: UserItemState | undefined,
  remote: UserItemState | undefined,
): UserItemState | undefined {
  if (!local) return remote;
  if (!remote) return local;

  const localLastRev = local.last_review ?? 0;
  const remoteLastRev = remote.last_review ?? 0;

  let winner: UserItemState;
  let loser: UserItemState;

  if (remoteLastRev !== localLastRev) {
    winner = remoteLastRev > localLastRev ? remote : local;
    loser = remoteLastRev > localLastRev ? local : remote;
  } else if ((remote.reps ?? 0) !== (local.reps ?? 0)) {
    winner = (remote.reps ?? 0) > (local.reps ?? 0) ? remote : local;
    loser = (remote.reps ?? 0) > (local.reps ?? 0) ? local : remote;
  } else if (
    (remote.drillModesCompleted?.length ?? 0) !==
    (local.drillModesCompleted?.length ?? 0)
  ) {
    const remoteDrills = remote.drillModesCompleted?.length ?? 0;
    const localDrills = local.drillModesCompleted?.length ?? 0;
    winner = remoteDrills > localDrills ? remote : local;
    loser = remoteDrills > localDrills ? local : remote;
  } else {
    const remoteUpd = remote.updated_at ?? 0;
    const localUpd = local.updated_at ?? 0;
    winner = remoteUpd >= localUpd ? remote : local;
    loser = remoteUpd >= localUpd ? local : remote;
  }

  const winnerCustom = winner.customMnemonic?.trim() ?? '';
  const loserCustom = loser.customMnemonic?.trim() ?? '';
  const mergedCustomMnemonic = winnerCustom || loserCustom || undefined;

  const winnerMnemonic = winner.mnemonic?.trim() ?? '';
  const loserMnemonic = loser.mnemonic?.trim() ?? '';
  const mergedMnemonic =
    winnerMnemonic || loserMnemonic || mergedCustomMnemonic || '';

  const mergedDrillModes =
    winner.inNewDrillQueue && loser.inNewDrillQueue
      ? Array.from(
          new Set([
            ...(winner.drillModesCompleted ?? []),
            ...(loser.drillModesCompleted ?? []),
          ]),
        )
      : winner.drillModesCompleted;

  return {
    ...winner,
    mnemonic: mergedMnemonic,
    ...(mergedCustomMnemonic ? { customMnemonic: mergedCustomMnemonic } : {}),
    ...(mergedDrillModes ? { drillModesCompleted: mergedDrillModes } : {}),
  };
}

export function mergeReviewLogsUnique(
  localLogs: readonly ReviewLog[],
  remoteLogs: readonly ReviewLog[],
  maxLogs?: number,
): ReviewLog[] {
  const byId = new Map<string, ReviewLog>();
  const ingest = (list: readonly ReviewLog[]) => {
    for (const lg of list) {
      if (!lg || typeof lg.log_id !== 'string' || typeof lg.item_id !== 'string') {
        continue;
      }
      const existing = byId.get(lg.log_id);
      if (!existing) {
        byId.set(lg.log_id, lg);
      } else if (lg.voided && !existing.voided) {
        byId.set(lg.log_id, { ...existing, voided: true });
      }
    }
  };
  ingest(localLogs);
  ingest(remoteLogs);

  const sorted = Array.from(byId.values()).sort(
    (a, b) => (a.timestamp || 0) - (b.timestamp || 0),
  );
  if (typeof maxLogs === 'number' && maxLogs > 0 && sorted.length > maxLogs) {
    return sorted.slice(sorted.length - maxLogs);
  }
  return sorted;
}

export function buildCloudProgressPayload(params: {
  states: readonly UserItemState[];
  reviewLogs: readonly ReviewLog[];
  settings: AppSettings;
  lexicon?: readonly LexicalItem[];
  updatedAt?: number;
  progressUpdatedAt?: number;
  settingsUpdatedAt?: number;
}): CloudProgressPayload {
  const userItemStates: Record<string, UserItemState> = {};
  for (const st of params.states) {
    if (st && typeof st.item_id === 'string' && isTouchedUserState(st)) {
      userItemStates[st.item_id] = st;
    }
  }

  // Keep at most the 3,000 most recent logs (sorted chronologically)
  const trimmedLogs = mergeReviewLogsUnique(
    params.reviewLogs,
    [],
    MAX_CLOUD_REVIEW_LOGS,
  );

  const customItems = (params.lexicon ?? []).filter(
    (it) => Boolean(it.isCustom) || it.item_id.startsWith('CUSTOM_'),
  );

  const progressUpdatedAt =
    (params.progressUpdatedAt ??
      params.updatedAt ??
      loadLocalProgressUpdatedAt()) ||
    Date.now();
  const settingsUpdatedAt =
    (params.settingsUpdatedAt ?? loadLocalSettingsUpdatedAt()) ||
    progressUpdatedAt;

  return {
    version: 1,
    updatedAt: progressUpdatedAt,
    progressUpdatedAt,
    settingsUpdatedAt,
    userItemStates,
    reviewLogs: trimmedLogs,
    ...(customItems.length > 0 ? { customItems } : {}),
    gamification: {
      total_xp: params.settings.total_xp,
      demo_seeded: params.settings.demo_seeded,
    },
    settings: {
      theme: params.settings.theme,
      studyLevelMode: params.settings.studyLevelMode,
      hackerMode: params.settings.hackerMode ?? 'c1_to_c2',
      hackerKeepC1Phrases: params.settings.hackerKeepC1Phrases !== false,
      hasChosenLevelMode: params.settings.hasChosenLevelMode,
      hasCompletedOnboardingTour: params.settings.hasCompletedOnboardingTour,
      desired_retention: params.settings.desired_retention,
      exam_date: params.settings.exam_date,
      exam_days_remaining: params.settings.exam_days_remaining,
      max_interval_days: params.settings.max_interval_days,
      easy_days: params.settings.easy_days,
      sound_enabled: params.settings.sound_enabled,
      voice_accent: params.settings.voice_accent,
      daily_new_limit: params.settings.daily_new_limit,
      overload_override_day: params.settings.overload_override_day,
      total_xp: params.settings.total_xp,
      demo_seeded: params.settings.demo_seeded,
      ai_selection_lookup_enabled: params.settings.ai_selection_lookup_enabled,
      settings_version: 2,
    },
  };
}

export function extractCloudStatesList(
  payload: CloudProgressPayload,
): UserItemState[] {
  const raw = payload.userItemStates as unknown;
  if (Array.isArray(raw)) {
    return raw.filter(
      (item): item is UserItemState =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as UserItemState).item_id === 'string',
    );
  }
  if (raw && typeof raw === 'object') {
    return Object.values(raw as Record<string, UserItemState>).filter(
      (item): item is UserItemState =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.item_id === 'string',
    );
  }
  return [];
}

export function extractCloudLogsList(payload: CloudProgressPayload): ReviewLog[] {
  const raw = payload.reviewLogs as unknown;
  if (Array.isArray(raw)) {
    return raw.filter(
      (lg): lg is ReviewLog =>
        Boolean(lg) &&
        typeof lg === 'object' &&
        typeof (lg as ReviewLog).log_id === 'string',
    );
  }
  if (raw && typeof raw === 'object') {
    return Object.values(raw as Record<string, ReviewLog>).filter(
      (lg): lg is ReviewLog =>
        Boolean(lg) &&
        typeof lg === 'object' &&
        typeof lg.log_id === 'string',
    );
  }
  return [];
}

export function extractCloudCustomItemsList(
  payload: CloudProgressPayload,
): LexicalItem[] {
  const raw = payload.customItems as unknown;
  const isValidCustom = (item: unknown): item is LexicalItem =>
    Boolean(item) &&
    typeof item === 'object' &&
    typeof (item as LexicalItem).item_id === 'string' &&
    typeof (item as LexicalItem).term === 'string' &&
    (item as LexicalItem).term.trim().length > 0;

  if (Array.isArray(raw)) {
    return raw.filter(isValidCustom).map((it) => ({ ...it, isCustom: true }));
  }
  if (raw && typeof raw === 'object') {
    return Object.values(raw as Record<string, LexicalItem>)
      .filter(isValidCustom)
      .map((it) => ({ ...it, isCustom: true }));
  }
  return [];
}

export function summarizeLocalProgress(params: {
  states: readonly UserItemState[];
  reviewLogs: readonly ReviewLog[];
  settings: AppSettings;
  updatedAt?: number;
}): CloudProgressSummary {
  let studiedWordsCount = 0;
  let latestReviewTs = 0;
  for (const st of params.states) {
    if (isTouchedUserState(st)) {
      studiedWordsCount++;
      if (st.last_review && st.last_review > latestReviewTs) {
        latestReviewTs = st.last_review;
      }
    }
  }
  for (const lg of params.reviewLogs) {
    if (lg.timestamp && lg.timestamp > latestReviewTs) {
      latestReviewTs = lg.timestamp;
    }
  }
  const storedUpdatedAt = params.updatedAt ?? loadLocalUpdatedAt();
  const updatedAt = Math.max(storedUpdatedAt, latestReviewTs);
  const reviewLogsCount = params.reviewLogs.length;
  const totalXp = params.settings.total_xp ?? 0;

  return {
    updatedAt,
    studiedWordsCount,
    reviewLogsCount,
    totalXp,
    hasProgress: studiedWordsCount > 0 || reviewLogsCount > 0 || totalXp > 0,
  };
}

export function summarizeCloudProgress(
  payload: CloudProgressPayload | null,
): CloudProgressSummary {
  if (!payload) {
    return {
      updatedAt: 0,
      studiedWordsCount: 0,
      reviewLogsCount: 0,
      totalXp: 0,
      hasProgress: false,
    };
  }
  const states = extractCloudStatesList(payload);
  const logs = extractCloudLogsList(payload);
  const customItems = extractCloudCustomItemsList(payload);
  const studiedWordsCount = states.filter(isTouchedUserState).length;
  const reviewLogsCount = logs.length;
  const totalXp =
    typeof payload.gamification?.total_xp === 'number'
      ? payload.gamification.total_xp
      : typeof payload.settings?.total_xp === 'number'
        ? payload.settings.total_xp
        : 0;
  const updatedAt =
    typeof payload.progressUpdatedAt === 'number' &&
    Number.isFinite(payload.progressUpdatedAt) &&
    payload.progressUpdatedAt > 0
      ? payload.progressUpdatedAt
      : typeof payload.updatedAt === 'number' && Number.isFinite(payload.updatedAt)
        ? payload.updatedAt
        : 0;

  return {
    updatedAt,
    studiedWordsCount,
    reviewLogsCount,
    totalXp,
    hasProgress:
      studiedWordsCount > 0 ||
      reviewLogsCount > 0 ||
      totalXp > 0 ||
      customItems.length > 0,
  };
}

export function recommendConflictWinner(
  localSummary: CloudProgressSummary,
  cloudSummary: CloudProgressSummary,
): 'cloud' | 'local' {
  if (cloudSummary.updatedAt > localSummary.updatedAt + 5000) return 'cloud';
  if (localSummary.updatedAt > cloudSummary.updatedAt + 5000) return 'local';
  if (cloudSummary.reviewLogsCount !== localSummary.reviewLogsCount) {
    return cloudSummary.reviewLogsCount >= localSummary.reviewLogsCount
      ? 'cloud'
      : 'local';
  }
  return cloudSummary.studiedWordsCount >= localSummary.studiedWordsCount
    ? 'cloud'
    : 'local';
}

// ---------------- Realtime Database REST API ----------------

function buildProgressDbUrl(dbUrl: string, uid: string, idToken: string): string {
  if (!SAFE_UID_RE.test(uid)) {
    throw new CloudSyncError('Mã định danh tài khoản không hợp lệ.', {
      code: 'INVALID_UID',
      isAuthError: true,
    });
  }
  return `${dbUrl}/users/${encodeURIComponent(uid)}/progress.json?auth=${encodeURIComponent(idToken)}`;
}

async function dbFetchWithAutoRefresh(
  session: CloudSession,
  init: RequestInit,
): Promise<{ session: CloudSession; response: Response }> {
  const { dbUrl } = assertConfigured();
  let activeSession = await ensureFreshSession(session);

  const exec = async (s: CloudSession): Promise<Response> => {
    try {
      return await fetch(buildProgressDbUrl(dbUrl, s.uid, s.idToken), init);
    } catch {
      throw new CloudSyncError(
        'Mất kết nối mạng — dữ liệu vẫn được lưu an toàn trên máy.',
        { code: 'NETWORK_ERROR', isNetworkError: true },
      );
    }
  };

  let res = await exec(activeSession);
  if (res.status === 401) {
    activeSession = await refreshCloudSession(activeSession);
    res = await exec(activeSession);
  }
  return { session: activeSession, response: res };
}

export async function fetchCloudProgress(
  session: CloudSession,
): Promise<{ session: CloudSession; payload: CloudProgressPayload | null }> {
  const { session: activeSession, response } = await dbFetchWithAutoRefresh(
    session,
    {
      method: 'GET',
      cache: 'no-store',
    },
  );

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new CloudSyncError(
        'Không có quyền truy cập dữ liệu đám mây (kiểm tra Rules Realtime Database hoặc đăng nhập lại).',
        { code: `HTTP_${response.status}`, isAuthError: response.status === 401 },
      );
    }
    throw new CloudSyncError(
      `Không thể tải tiến độ từ đám mây (HTTP ${response.status}).`,
      { code: `HTTP_${response.status}` },
    );
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    return { session: activeSession, payload: null };
  }

  if (!data || typeof data !== 'object') {
    return { session: activeSession, payload: null };
  }

  const raw = data as Partial<CloudProgressPayload>;
  const resolvedProgressTs =
    typeof raw.progressUpdatedAt === 'number' &&
    Number.isFinite(raw.progressUpdatedAt)
      ? raw.progressUpdatedAt
      : typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
        ? raw.updatedAt
        : 0;
  const resolvedSettingsTs =
    typeof raw.settingsUpdatedAt === 'number' &&
    Number.isFinite(raw.settingsUpdatedAt)
      ? raw.settingsUpdatedAt
      : resolvedProgressTs;
  const normalized: CloudProgressPayload = {
    version: 1,
    updatedAt: resolvedProgressTs,
    progressUpdatedAt: resolvedProgressTs,
    settingsUpdatedAt: resolvedSettingsTs,
    userItemStates:
      raw.userItemStates && typeof raw.userItemStates === 'object'
        ? (raw.userItemStates as Record<string, UserItemState>)
        : {},
    reviewLogs: Array.isArray(raw.reviewLogs)
      ? raw.reviewLogs
      : raw.reviewLogs && typeof raw.reviewLogs === 'object'
        ? Object.values(raw.reviewLogs as Record<string, ReviewLog>)
        : [],
    customItems: Array.isArray(raw.customItems)
      ? raw.customItems
      : raw.customItems && typeof raw.customItems === 'object'
        ? Object.values(raw.customItems as Record<string, LexicalItem>)
        : [],
    gamification:
      raw.gamification && typeof raw.gamification === 'object'
        ? {
            total_xp:
              typeof raw.gamification.total_xp === 'number'
                ? raw.gamification.total_xp
                : 0,
            demo_seeded: Boolean(raw.gamification.demo_seeded),
          }
        : { total_xp: 0 },
    settings:
      raw.settings && typeof raw.settings === 'object' ? raw.settings : {},
  };

  return { session: activeSession, payload: normalized };
}

export async function pushCloudProgress(
  session: CloudSession,
  payload: CloudProgressPayload,
): Promise<{ session: CloudSession; updatedAt: number }> {
  const { session: activeSession, response } = await dbFetchWithAutoRefresh(
    session,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new CloudSyncError(
        'Không có quyền ghi dữ liệu lên đám mây (kiểm tra Rules Realtime Database hoặc đăng nhập lại).',
        { code: `HTTP_${response.status}`, isAuthError: response.status === 401 },
      );
    }
    throw new CloudSyncError(
      `Không thể đẩy tiến độ lên đám mây (HTTP ${response.status}).`,
      { code: `HTTP_${response.status}` },
    );
  }

  saveLastSyncedAt(payload.updatedAt);
  return { session: activeSession, updatedAt: payload.updatedAt };
}

export function formatSyncTimestamp(ts: number | null): string {
  if (!ts || !Number.isFinite(ts) || ts <= 0) return 'Chưa có';
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} · ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}
