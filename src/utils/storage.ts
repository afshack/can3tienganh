import { SEED_LEXICON } from '../data/seedLexicon';
import {
  mergeReviewLogsUnique,
  mergeUserItemStatePair,
} from '../engine/cloudSync';
import { autoEnrich, getCanonicalTopicByStt } from './importer';
import type {
  AppSettings,
  FourGatesState,
  LexicalItem,
  ReviewLog,
  StorageBackendKind,
  StorageSummary,
  UserItemState,
} from '../types';

export const DB_NAME = 'can3_study_group_vocab_db';
export const DB_VERSION = 1;

export const STORE_NAMES = {
  LEXICON: 'LexiconStore',
  USER_STATE: 'UserItemStateStore',
  REVIEW_LOG: 'ReviewLogStore',
} as const;

const LS_PREFIX = 'can3_vocab_v1_';
const LS_KEYS = {
  LEXICON: `${LS_PREFIX}lexicon`,
  USER_STATE: `${LS_PREFIX}user_state`,
  REVIEW_LOG: `${LS_PREFIX}review_log`,
  SETTINGS: `${LS_PREFIX}settings`,
  DEMO_BACKUP: `${LS_PREFIX}demo_backup`,
} as const;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'light',
  studyLevelMode: 'FOUNDATION',
  hackerMode: 'c1_to_c2',
  hackerKeepC1Phrases: true,
  hasChosenLevelMode: false,
  hasCompletedOnboardingTour: false,
  desired_retention: 0.9,
  exam_date: null,
  exam_days_remaining: null,
  max_interval_days: 36500,
  easy_days: [],
  sound_enabled: true,
  voice_accent: 'en-GB',
  daily_new_limit: null,
  overload_override_day: null,
  total_xp: 0,
  demo_seeded: false,
  ai_selection_lookup_enabled: true,
  settings_version: 2,
};

export interface KeyValueStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createInitialFourGates(): FourGatesState {
  return {
    F1: { passed: false, passes: 0, attempts: 0, last_passed_at: null, spaced_zero_hint_passes: 0 },
    F2: { passed: false, passes: 0, attempts: 0, last_passed_at: null, spaced_zero_hint_passes: 0 },
    F3: { passed: false, passes: 0, attempts: 0, last_passed_at: null, spaced_zero_hint_passes: 0 },
    F4: { passed: false, passes: 0, attempts: 0, last_passed_at: null, spaced_zero_hint_passes: 0 },
  };
}

export function computeDefaultRtBase(term: string): number {
  const words = term.trim().split(/\s+/).filter(Boolean).length;
  const charFactor = Math.max(0, term.trim().length - 6) * 140;
  return Math.round(3000 + (words - 1) * 900 + charFactor);
}

export function createInitialUserItemState(
  item: Pick<LexicalItem, 'item_id' | 'term'>,
  nowMs: number = Date.now(),
): UserItemState {
  return {
    item_id: item.item_id,
    state: 'NEW',
    stability: 0,
    difficulty: 0,
    reps: 0,
    lapses: 0,
    scheduled_days: 0,
    elapsed_days: 0,
    last_review: null,
    due: nowMs,
    learning_step: 0,
    gates: createInitialFourGates(),
    is_leech: false,
    leech_count: 0,
    leech_threshold: 4,
    rt_base_ms: computeDefaultRtBase(item.term),
    mnemonic: '',
    suspended: false,
    last_game_mode: null,
    last_stimulus_variant: null,
    last_cloze_domain: null,
    introduced_study_day: null,
    is_mastered: false,
    boss_active: false,
    boss_hp: 0,
    boss_last_hit_day: null,
    boss_defeated_count: 0,
    buried_until_day: null,
    inNewDrillQueue: false,
    drillModesCompleted: [],
    graduatedTodayDay: undefined,
    updated_at: nowMs,
  };
}

function normalizeUserItemState(state: UserItemState): UserItemState {
  const leechThreshold = 4;
  const isBossByLapses = state.lapses >= leechThreshold;
  const bossActive =
    typeof state.boss_active === 'boolean' ? state.boss_active : isBossByLapses;
  const bossHp =
    typeof state.boss_hp === 'number'
      ? state.boss_hp
      : bossActive
        ? 3
        : 0;

  const trimmedCustomMnemonic =
    typeof state.customMnemonic === 'string' &&
    state.customMnemonic.trim().length > 0
      ? state.customMnemonic.trim()
      : undefined;

  return {
    ...state,
    leech_threshold: leechThreshold,
    is_leech: Boolean(state.is_leech || bossActive),
    mnemonic: typeof state.mnemonic === 'string' ? state.mnemonic : '',
    customMnemonic: trimmedCustomMnemonic,
    suspended: Boolean(state.suspended),
    last_game_mode: state.last_game_mode ?? null,
    last_stimulus_variant: state.last_stimulus_variant ?? null,
    last_cloze_domain: state.last_cloze_domain ?? null,
    introduced_study_day: state.introduced_study_day ?? null,
    is_mastered: Boolean(state.is_mastered),
    boss_active: bossActive,
    boss_hp: bossHp,
    boss_last_hit_day: state.boss_last_hit_day ?? null,
    boss_defeated_count:
      typeof state.boss_defeated_count === 'number' ? state.boss_defeated_count : 0,
    buried_until_day: state.buried_until_day ?? null,
    inNewDrillQueue: Boolean(state.inNewDrillQueue),
    drillModesCompleted: Array.isArray(state.drillModesCompleted)
      ? Array.from(new Set(state.drillModesCompleted))
      : [],
    graduatedTodayDay:
      typeof state.graduatedTodayDay === 'string' && state.graduatedTodayDay
        ? state.graduatedTodayDay
        : undefined,
    gates: {
      F1: {
        ...state.gates.F1,
        spaced_zero_hint_passes: state.gates.F1.spaced_zero_hint_passes ?? 0,
      },
      F2: {
        ...state.gates.F2,
        spaced_zero_hint_passes: state.gates.F2.spaced_zero_hint_passes ?? 0,
      },
      F3: {
        ...state.gates.F3,
        spaced_zero_hint_passes: state.gates.F3.spaced_zero_hint_passes ?? 0,
      },
      F4: {
        ...state.gates.F4,
        spaced_zero_hint_passes: state.gates.F4.spaced_zero_hint_passes ?? 0,
      },
    },
  };
}

function createMemoryStorage(): KeyValueStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => (map.has(key) ? map.get(key)! : null),
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function safeBrowserLocalStorage(): KeyValueStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const probe = '__can3_probe__';
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function openIndexedDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAMES.LEXICON)) {
        const lexStore = db.createObjectStore(STORE_NAMES.LEXICON, {
          keyPath: 'item_id',
        });
        lexStore.createIndex('stt', 'stt', { unique: false });
        lexStore.createIndex('group', 'group', { unique: false });
        lexStore.createIndex('physics_tag', 'physics_tag', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_NAMES.USER_STATE)) {
        const stateStore = db.createObjectStore(STORE_NAMES.USER_STATE, {
          keyPath: 'item_id',
        });
        stateStore.createIndex('state', 'state', { unique: false });
        stateStore.createIndex('due', 'due', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_NAMES.REVIEW_LOG)) {
        const logStore = db.createObjectStore(STORE_NAMES.REVIEW_LOG, {
          keyPath: 'log_id',
        });
        logStore.createIndex('item_id', 'item_id', { unique: false });
        logStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

function idbRequestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function idbTransactionComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export interface StorageOptions {
  forceFallback?: boolean;
  kvStorage?: KeyValueStorageLike;
}

export class VocabStorage {
  private db: IDBDatabase | null = null;
  private kv: KeyValueStorageLike;
  private backend: StorageBackendKind = 'memory';
  private initialized = false;
  private forceFallback: boolean;

  constructor(options: StorageOptions = {}) {
    this.forceFallback = Boolean(options.forceFallback);
    if (options.kvStorage) {
      this.kv = options.kvStorage;
      this.backend = 'localstorage';
    } else {
      const browserLs = safeBrowserLocalStorage();
      if (browserLs) {
        this.kv = browserLs;
        this.backend = 'localstorage';
      } else {
        this.kv = createMemoryStorage();
        this.backend = 'memory';
      }
    }
  }

  getBackendKind(): StorageBackendKind {
    return this.backend;
  }

  async init(nowMs: number = Date.now()): Promise<StorageBackendKind> {
    if (this.initialized) {
      return this.backend;
    }

    if (!this.forceFallback) {
      try {
        this.db = await openIndexedDB();
        this.backend = 'indexeddb';
      } catch {
        this.db = null;
      }
    }

    this.initialized = true;
    await this.seedIfEmpty(nowMs);
    await this.migrateCanonicalTopics();
    return this.backend;
  }

  /**
   * Lightweight startup migration: normalizes cd & topic for items in STT 1..2000
   * against the 10 canonical Vietnamese thematic fields while keeping UserItemStateStore untouched.
   */
  async migrateCanonicalTopics(): Promise<number> {
    const items = await this.getAllLexicon();
    if (items.length === 0) return 0;

    const changed: LexicalItem[] = [];
    for (const item of items) {
      if (item.stt >= 1 && item.stt <= 2000) {
        const canonical = getCanonicalTopicByStt(item.stt);
        if (
          canonical &&
          (item.cd !== canonical.cd || item.topic !== canonical.topic)
        ) {
          changed.push({
            ...item,
            cd: canonical.cd,
            topic: canonical.topic,
          });
        }
      }
    }

    if (changed.length > 0) {
      await this.putLexicalItems(changed);
    }
    return changed.length;
  }

  private readKvArray<T>(key: string): T[] {
    const raw = this.kv.getItem(key);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }

  private writeKvArray<T>(key: string, items: T[]): void {
    this.kv.setItem(key, JSON.stringify(items));
  }

  // ---------------- LexiconStore ----------------

  async getAllLexicon(): Promise<LexicalItem[]> {
    if (this.db) {
      const tx = this.db.transaction(STORE_NAMES.LEXICON, 'readonly');
      const items = await idbRequestToPromise(
        tx.objectStore(STORE_NAMES.LEXICON).getAll(),
      );
      return (items as LexicalItem[]).sort((a, b) => a.stt - b.stt);
    }
    return this.readKvArray<LexicalItem>(LS_KEYS.LEXICON).sort(
      (a, b) => a.stt - b.stt,
    );
  }

  async getLexicalItem(itemId: string): Promise<LexicalItem | undefined> {
    if (this.db) {
      const tx = this.db.transaction(STORE_NAMES.LEXICON, 'readonly');
      const result = await idbRequestToPromise(
        tx.objectStore(STORE_NAMES.LEXICON).get(itemId),
      );
      return result as LexicalItem | undefined;
    }
    return this.readKvArray<LexicalItem>(LS_KEYS.LEXICON).find(
      (x) => x.item_id === itemId,
    );
  }

  async putLexicalItems(items: readonly LexicalItem[]): Promise<void> {
    if (this.db) {
      const tx = this.db.transaction(STORE_NAMES.LEXICON, 'readwrite');
      const store = tx.objectStore(STORE_NAMES.LEXICON);
      for (const item of items) {
        store.put(item);
      }
      await idbTransactionComplete(tx);
      return;
    }
    const existing = this.readKvArray<LexicalItem>(LS_KEYS.LEXICON);
    const map = new Map<string, LexicalItem>(
      existing.map((item) => [item.item_id, item]),
    );
    for (const item of items) {
      map.set(item.item_id, item);
    }
    this.writeKvArray(LS_KEYS.LEXICON, Array.from(map.values()));
  }

  // ---------------- UserItemStateStore ----------------

  async getAllUserStates(): Promise<UserItemState[]> {
    if (this.db) {
      const tx = this.db.transaction(STORE_NAMES.USER_STATE, 'readonly');
      const items = await idbRequestToPromise(
        tx.objectStore(STORE_NAMES.USER_STATE).getAll(),
      );
      return (items as UserItemState[]).map(normalizeUserItemState);
    }
    return this.readKvArray<UserItemState>(LS_KEYS.USER_STATE).map(
      normalizeUserItemState,
    );
  }

  async getUserState(itemId: string): Promise<UserItemState | undefined> {
    if (this.db) {
      const tx = this.db.transaction(STORE_NAMES.USER_STATE, 'readonly');
      const result = await idbRequestToPromise(
        tx.objectStore(STORE_NAMES.USER_STATE).get(itemId),
      );
      return result
        ? normalizeUserItemState(result as UserItemState)
        : undefined;
    }
    const found = this.readKvArray<UserItemState>(LS_KEYS.USER_STATE).find(
      (s) => s.item_id === itemId,
    );
    return found ? normalizeUserItemState(found) : undefined;
  }

  async putUserState(state: UserItemState): Promise<void> {
    if (this.db) {
      const tx = this.db.transaction(STORE_NAMES.USER_STATE, 'readwrite');
      tx.objectStore(STORE_NAMES.USER_STATE).put(state);
      await idbTransactionComplete(tx);
      return;
    }
    const existing = this.readKvArray<UserItemState>(LS_KEYS.USER_STATE);
    const map = new Map<string, UserItemState>(
      existing.map((s) => [s.item_id, s]),
    );
    map.set(state.item_id, state);
    this.writeKvArray(LS_KEYS.USER_STATE, Array.from(map.values()));
  }

  async putUserStates(states: readonly UserItemState[]): Promise<void> {
    if (this.db) {
      const tx = this.db.transaction(STORE_NAMES.USER_STATE, 'readwrite');
      const store = tx.objectStore(STORE_NAMES.USER_STATE);
      for (const state of states) {
        store.put(state);
      }
      await idbTransactionComplete(tx);
      return;
    }
    const existing = this.readKvArray<UserItemState>(LS_KEYS.USER_STATE);
    const map = new Map<string, UserItemState>(
      existing.map((s) => [s.item_id, s]),
    );
    for (const state of states) {
      map.set(state.item_id, state);
    }
    this.writeKvArray(LS_KEYS.USER_STATE, Array.from(map.values()));
  }

  // ---------------- ReviewLogStore (Append-only with Undo) ----------------

  async getAllReviewLogs(): Promise<ReviewLog[]> {
    if (this.db) {
      const tx = this.db.transaction(STORE_NAMES.REVIEW_LOG, 'readonly');
      const logs = await idbRequestToPromise(
        tx.objectStore(STORE_NAMES.REVIEW_LOG).getAll(),
      );
      return (logs as ReviewLog[]).sort((a, b) => a.timestamp - b.timestamp);
    }
    return this.readKvArray<ReviewLog>(LS_KEYS.REVIEW_LOG).sort(
      (a, b) => a.timestamp - b.timestamp,
    );
  }

  async appendReviewLog(log: ReviewLog): Promise<void> {
    if (this.db) {
      const tx = this.db.transaction(STORE_NAMES.REVIEW_LOG, 'readwrite');
      tx.objectStore(STORE_NAMES.REVIEW_LOG).add(log);
      await idbTransactionComplete(tx);
      return;
    }
    const existing = this.readKvArray<ReviewLog>(LS_KEYS.REVIEW_LOG);
    existing.push(log);
    this.writeKvArray(LS_KEYS.REVIEW_LOG, existing);
  }

  /**
   * Atomically updates UserItemStateStore and appends an immutable entry to ReviewLogStore.
   */
  async commitReview(log: ReviewLog): Promise<void> {
    if (this.db) {
      const tx = this.db.transaction(
        [STORE_NAMES.USER_STATE, STORE_NAMES.REVIEW_LOG],
        'readwrite',
      );
      tx.objectStore(STORE_NAMES.USER_STATE).put(log.next_state);
      tx.objectStore(STORE_NAMES.REVIEW_LOG).add(log);
      await idbTransactionComplete(tx);
      return;
    }
    await this.putUserState(log.next_state);
    await this.appendReviewLog(log);
  }

  /**
   * Finds the most recent non-voided, non-reverted REVIEW log entry.
   */
  async getLastUndoableReview(): Promise<ReviewLog | null> {
    const logs = await this.getAllReviewLogs();
    const revertedIds = new Set<string>();
    for (const entry of logs) {
      if (entry.entry_type === 'UNDO' && entry.target_log_id) {
        revertedIds.add(entry.target_log_id);
      }
    }
    for (let i = logs.length - 1; i >= 0; i--) {
      const entry = logs[i];
      if (
        entry.entry_type === 'REVIEW' &&
        !entry.voided &&
        !revertedIds.has(entry.log_id)
      ) {
        return entry;
      }
    }
    return null;
  }

  /**
   * Marks the latest active REVIEW log as voided = true, appends an audit UNDO entry,
   * restores exact prev_state (prev_S, prev_D, state, gates) into UserItemStateStore,
   * and returns the undone entry (including xp_delta for exact XP rollback).
   */
  async undoLastReview(nowMs: number = Date.now()): Promise<ReviewLog | null> {
    const target = await this.getLastUndoableReview();
    if (!target) {
      return null;
    }

    const voidedTarget: ReviewLog = {
      ...target,
      voided: true,
    };

    const restoredState: UserItemState = normalizeUserItemState({
      ...target.prev_state,
      updated_at: nowMs,
    });

    const undoEntry: ReviewLog = {
      log_id: `undo_${nowMs}_${Math.random().toString(36).slice(2, 8)}`,
      item_id: target.item_id,
      timestamp: nowMs,
      entry_type: 'UNDO',
      target_log_id: target.log_id,
      voided: false,
      game_mode: target.game_mode,
      xp_delta: -(target.xp_delta ?? 0),
      grade: target.grade,
      mode: target.mode,
      gate: target.gate,
      hint_level: 0,
      latency_ms: 0,
      used_slow_audio: false,
      retrievability_at_review: target.retrievability_at_review,
      scheduled_days: restoredState.scheduled_days,
      prev_state: target.next_state,
      next_state: restoredState,
    };

    if (this.db) {
      const tx = this.db.transaction(
        [STORE_NAMES.USER_STATE, STORE_NAMES.REVIEW_LOG],
        'readwrite',
      );
      tx.objectStore(STORE_NAMES.USER_STATE).put(restoredState);
      tx.objectStore(STORE_NAMES.REVIEW_LOG).put(voidedTarget);
      tx.objectStore(STORE_NAMES.REVIEW_LOG).add(undoEntry);
      await idbTransactionComplete(tx);
    } else {
      await this.putUserState(restoredState);
      const existingLogs = this.readKvArray<ReviewLog>(LS_KEYS.REVIEW_LOG).map(
        (entry) => (entry.log_id === target.log_id ? voidedTarget : entry),
      );
      existingLogs.push(undoEntry);
      this.writeKvArray(LS_KEYS.REVIEW_LOG, existingLogs);
    }

    return undoEntry;
  }

  /**
   * Fast-track "Đã biết từ này":
   * Directly initializes state = REVIEW, S = 14, D = 3, due = +14 days, unlocks F1 gate.
   */
  async markKnownFastTrack(
    itemId: string,
    studyDay: string,
    nowMs: number = Date.now(),
  ): Promise<ReviewLog | null> {
    const prevState = await this.getUserState(itemId);
    if (!prevState) return null;

    const ms14Days = 14 * 24 * 60 * 60 * 1000;
    const nextState: UserItemState = {
      ...prevState,
      state: 'REVIEW',
      stability: 14,
      difficulty: 3,
      reps: prevState.reps + 1,
      scheduled_days: 14,
      elapsed_days: 0,
      last_review: nowMs,
      due: nowMs + ms14Days,
      learning_step: 0,
      introduced_study_day: prevState.introduced_study_day ?? studyDay,
      inNewDrillQueue: false,
      drillModesCompleted: [],
      graduatedTodayDay: studyDay,
      gates: {
        ...prevState.gates,
        F1: {
          passed: true,
          passes: prevState.gates.F1.passes + 1,
          attempts: prevState.gates.F1.attempts + 1,
          last_passed_at: nowMs,
        },
      },
      updated_at: nowMs,
    };

    const log: ReviewLog = {
      log_id: `known_${nowMs}_${Math.random().toString(36).slice(2, 8)}`,
      item_id: itemId,
      timestamp: nowMs,
      entry_type: 'REVIEW',
      voided: false,
      game_mode: 'G4',
      xp_delta: 8,
      grade: 4,
      mode: 'TYPING',
      gate: 'F1',
      match_type: 'EXACT',
      hint_level: 0,
      latency_ms: 1500,
      used_slow_audio: false,
      retrievability_at_review: 1,
      scheduled_days: 14,
      prev_state: prevState,
      next_state: nextState,
    };

    await this.commitReview(log);
    return log;
  }

  // ---------------- Seeding & Reset ----------------

  async seedIfEmpty(nowMs: number = Date.now()): Promise<boolean> {
    const existingLexicon = await this.getAllLexicon();
    if (existingLexicon.length > 0) {
      const existingStates = await this.getAllUserStates();
      const stateIds = new Set(existingStates.map((s) => s.item_id));
      const missingStates = existingLexicon
        .filter((item) => !stateIds.has(item.item_id))
        .map((item) => createInitialUserItemState(item, nowMs));
      if (missingStates.length > 0) {
        await this.putUserStates(missingStates);
      }
      return false;
    }

    await this.putLexicalItems(SEED_LEXICON);
    const initialStates = SEED_LEXICON.map((item) =>
      createInitialUserItemState(item, nowMs),
    );
    await this.putUserStates(initialStates);
    return true;
  }

  async resetAllData(nowMs: number = Date.now()): Promise<void> {
    if (this.db) {
      const tx = this.db.transaction(
        [STORE_NAMES.LEXICON, STORE_NAMES.USER_STATE, STORE_NAMES.REVIEW_LOG],
        'readwrite',
      );
      tx.objectStore(STORE_NAMES.LEXICON).clear();
      tx.objectStore(STORE_NAMES.USER_STATE).clear();
      tx.objectStore(STORE_NAMES.REVIEW_LOG).clear();
      await idbTransactionComplete(tx);
    } else {
      this.kv.removeItem(LS_KEYS.LEXICON);
      this.kv.removeItem(LS_KEYS.USER_STATE);
      this.kv.removeItem(LS_KEYS.REVIEW_LOG);
    }
    await this.seedIfEmpty(nowMs);
  }

  // ---------------- Lexicon Import & Personal Meta ----------------

  async updateUserItemMeta(
    itemId: string,
    patch: { mnemonic?: string; customMnemonic?: string; suspended?: boolean },
    nowMs: number = Date.now(),
  ): Promise<UserItemState | null> {
    const existing = await this.getUserState(itemId);
    if (!existing) return null;

    let nextMnemonic = existing.mnemonic;
    let nextCustomMnemonic = existing.customMnemonic;

    if (patch.customMnemonic !== undefined) {
      const cleaned = patch.customMnemonic.trim();
      nextCustomMnemonic = cleaned.length > 0 ? cleaned : undefined;
      nextMnemonic = patch.mnemonic !== undefined ? patch.mnemonic : cleaned;
    } else if (patch.mnemonic !== undefined) {
      nextMnemonic = patch.mnemonic;
      if (existing.customMnemonic !== undefined) {
        const cleaned = patch.mnemonic.trim();
        nextCustomMnemonic = cleaned.length > 0 ? cleaned : undefined;
      }
    }

    const updated: UserItemState = {
      ...existing,
      mnemonic: nextMnemonic,
      customMnemonic: nextCustomMnemonic,
      suspended:
        patch.suspended !== undefined ? patch.suspended : existing.suspended,
      updated_at: nowMs,
    };
    await this.putUserState(updated);
    return updated;
  }

  /**
   * Saves a custom AI-generated LexicalItem into IndexedDB / fallback storage,
   * immediately queueing it into the LEARNING / Luyện Sâu drill flow.
   */
  async addCustomLexicalItem(
    rawItem: LexicalItem,
    studyDay: string | null = null,
    nowMs: number = Date.now(),
  ): Promise<{
    added: boolean;
    item: LexicalItem;
    state: UserItemState;
  }> {
    const existingLexicon = await this.getAllLexicon();
    const normTerm = rawItem.term.trim().toLowerCase().replace(/\s+/g, ' ');
    const duplicate = existingLexicon.find(
      (it) => it.term.trim().toLowerCase().replace(/\s+/g, ' ') === normTerm,
    );
    if (duplicate) {
      const existingState =
        (await this.getUserState(duplicate.item_id)) ??
        createInitialUserItemState(duplicate, nowMs);
      return { added: false, item: duplicate, state: existingState };
    }

    let maxStt = 2000;
    for (const it of existingLexicon) {
      if (typeof it.stt === 'number' && it.stt > maxStt) {
        maxStt = it.stt;
      }
    }

    const itemId =
      rawItem.item_id && rawItem.item_id.startsWith('CUSTOM_')
        ? rawItem.item_id
        : `CUSTOM_${nowMs}`;

    const customItem: LexicalItem = {
      ...rawItem,
      item_id: itemId,
      stt: maxStt + 1,
      term: rawItem.term.trim(),
      isCustom: true,
      accepted_forms:
        Array.isArray(rawItem.accepted_forms) && rawItem.accepted_forms.length > 0
          ? rawItem.accepted_forms
          : [rawItem.term.trim()],
      synonyms: Array.isArray(rawItem.synonyms) ? rawItem.synonyms : [],
      antonyms: Array.isArray(rawItem.antonyms) ? rawItem.antonyms : [],
      confusion_set_ids: Array.isArray(rawItem.confusion_set_ids)
        ? rawItem.confusion_set_ids
        : [],
    };

    const initialState: UserItemState = {
      ...createInitialUserItemState(customItem, nowMs),
      state: 'LEARNING',
      due: nowMs,
      learning_step: 0,
      introduced_study_day: studyDay,
      inNewDrillQueue: true,
      drillModesCompleted: [],
      updated_at: nowMs,
    };

    if (this.db) {
      const tx = this.db.transaction(
        [STORE_NAMES.LEXICON, STORE_NAMES.USER_STATE],
        'readwrite',
      );
      tx.objectStore(STORE_NAMES.LEXICON).put(customItem);
      tx.objectStore(STORE_NAMES.USER_STATE).put(initialState);
      await idbTransactionComplete(tx);
    } else {
      const nextLexicon = [...existingLexicon, customItem];
      this.writeKvArray(LS_KEYS.LEXICON, nextLexicon);
      await this.putUserState(initialState);
    }

    return { added: true, item: customItem, state: initialState };
  }

  /**
   * Buries twin confusion_set_id review cards for 3 days when a SEMANTIC_CONFUSION Boss triggers.
   * Never affects NEW cards or blocks learning new words.
   */
  async buryConfusionTwins(
    twinItemIds: readonly string[],
    untilStudyDay: string,
    nowMs: number = Date.now(),
  ): Promise<void> {
    if (twinItemIds.length === 0) return;
    const statesToUpdate: UserItemState[] = [];
    for (const id of twinItemIds) {
      const existing = await this.getUserState(id);
      if (!existing || existing.state === 'NEW') continue;
      statesToUpdate.push({
        ...existing,
        buried_until_day: untilStudyDay,
        updated_at: nowMs,
      });
    }
    if (statesToUpdate.length > 0) {
      await this.putUserStates(statesToUpdate);
    }
  }

  /**
   * Replaces the entire lexicon (e.g. replacing the 8-item starter deck)
   * and initializes clean FSRS states for all imported items.
   */
  async importLexiconReplace(
    items: readonly LexicalItem[],
    nowMs: number = Date.now(),
  ): Promise<{ total: number }> {
    const initialStates = items.map((item) =>
      createInitialUserItemState(item, nowMs),
    );

    if (this.db) {
      const tx = this.db.transaction(
        [STORE_NAMES.LEXICON, STORE_NAMES.USER_STATE, STORE_NAMES.REVIEW_LOG],
        'readwrite',
      );
      const lexStore = tx.objectStore(STORE_NAMES.LEXICON);
      const stateStore = tx.objectStore(STORE_NAMES.USER_STATE);
      const logStore = tx.objectStore(STORE_NAMES.REVIEW_LOG);

      lexStore.clear();
      stateStore.clear();
      logStore.clear();

      for (const item of items) {
        lexStore.put(item);
      }
      for (const state of initialStates) {
        stateStore.put(state);
      }
      await idbTransactionComplete(tx);
    } else {
      this.writeKvArray(LS_KEYS.LEXICON, [...items]);
      this.writeKvArray(LS_KEYS.USER_STATE, initialStates);
      this.writeKvArray(LS_KEYS.REVIEW_LOG, []);
    }

    return { total: items.length };
  }

  /**
   * Merges incoming items into existing LexiconStore:
   * - Deduplicates ONLY by lowercase term so future 1,000-word packs with overlapping STTs never overwrite distinct terms.
   * - Auto-increments stt & item_id on collision.
   * - Preserves existing UserItemState progress, mnemonics, and suspended flags, and re-runs autoEnrich across the full deck.
   */
  async importLexiconMerge(
    incomingItems: readonly LexicalItem[],
    nowMs: number = Date.now(),
  ): Promise<{ total: number; added: number; updated: number }> {
    const [existingLexicon, existingStates] = await Promise.all([
      this.getAllLexicon(),
      this.getAllUserStates(),
    ]);

    const existingStateById = new Map<string, UserItemState>(
      existingStates.map((s) => [s.item_id, s]),
    );
    const byTerm = new Map<string, LexicalItem>();
    const usedStts = new Set<number>();
    let maxStt = 0;

    for (const item of existingLexicon) {
      byTerm.set(item.term.trim().toLowerCase(), item);
      usedStts.add(item.stt);
      if (item.stt > maxStt) maxStt = item.stt;
    }
    for (const raw of incomingItems) {
      if (raw.stt > maxStt) maxStt = raw.stt;
    }

    let added = 0;
    let updated = 0;
    const mergedMap = new Map<string, LexicalItem>(
      existingLexicon.map((item) => [item.item_id, item]),
    );
    const statesToSave: UserItemState[] = [];

    for (const raw of incomingItems) {
      const normTerm = raw.term.trim().toLowerCase();
      const matched = byTerm.get(normTerm);

      if (matched) {
        // Same term -> keep matched item_id & stt so UserItemStateStore progress stays intact
        const resolvedIpa = raw.ipa?.trim() || matched.ipa?.trim() || undefined;
        const resolvedExampleVi =
          raw.example_vi?.trim() || matched.example_vi?.trim() || undefined;
        const resolvedPhysicsExampleVi =
          raw.physics_example_vi?.trim() ||
          matched.physics_example_vi?.trim() ||
          undefined;
        const resolvedIsCustom =
          Boolean(matched.isCustom) || Boolean(raw.isCustom) || undefined;

        const mergedItem: LexicalItem = {
          ...raw,
          item_id: matched.item_id,
          stt: matched.stt,
          ...(resolvedIpa ? { ipa: resolvedIpa } : {}),
          ...(resolvedExampleVi ? { example_vi: resolvedExampleVi } : {}),
          ...(resolvedPhysicsExampleVi
            ? { physics_example_vi: resolvedPhysicsExampleVi }
            : {}),
          ...(resolvedIsCustom ? { isCustom: true } : {}),
          accepted_forms: Array.from(
            new Set([...matched.accepted_forms, ...raw.accepted_forms]),
          ),
          confusion_set_ids: Array.from(
            new Set([...matched.confusion_set_ids, ...raw.confusion_set_ids]),
          ),
        };
        mergedMap.set(matched.item_id, mergedItem);
        byTerm.set(normTerm, mergedItem);
        updated++;
      } else {
        // Distinct term -> auto-increment stt & item_id if colliding with an existing entry
        let finalStt = raw.stt;
        let finalId = raw.item_id;
        if (usedStts.has(finalStt) || mergedMap.has(finalId)) {
          let nextNum = Math.max(maxStt + 1, finalStt + 1);
          while (
            usedStts.has(nextNum) ||
            mergedMap.has(`V${String(nextNum).padStart(4, '0')}`)
          ) {
            nextNum++;
          }
          finalStt = nextNum;
          finalId = `V${String(nextNum).padStart(4, '0')}`;
        }

        const finalItem: LexicalItem = {
          ...raw,
          stt: finalStt,
          item_id: finalId,
        };
        mergedMap.set(finalItem.item_id, finalItem);
        byTerm.set(normTerm, finalItem);
        usedStts.add(finalStt);
        if (finalStt > maxStt) maxStt = finalStt;

        if (!existingStateById.has(finalItem.item_id)) {
          statesToSave.push(createInitialUserItemState(finalItem, nowMs));
        }
        added++;
      }
    }

    const sortedLexicon = Array.from(mergedMap.values()).sort(
      (a, b) => a.stt - b.stt,
    );
    const finalLexicon = autoEnrich(sortedLexicon);

    if (this.db) {
      const tx = this.db.transaction(
        [STORE_NAMES.LEXICON, STORE_NAMES.USER_STATE],
        'readwrite',
      );
      const lexStore = tx.objectStore(STORE_NAMES.LEXICON);
      const stateStore = tx.objectStore(STORE_NAMES.USER_STATE);
      for (const item of finalLexicon) {
        lexStore.put(item);
      }
      for (const st of statesToSave) {
        stateStore.put(st);
      }
      await idbTransactionComplete(tx);
    } else {
      this.writeKvArray(LS_KEYS.LEXICON, finalLexicon);
      if (statesToSave.length > 0) {
        await this.putUserStates(statesToSave);
      }
    }

    return { total: finalLexicon.length, added, updated };
  }

  /**
   * Exports a clean, shareable `lexicon_bundle.json` containing ONLY the LexiconStore
   * (6 split columns + enriched `confusion_set_ids`), with ZERO personal progress or logs.
   */
  async exportLexiconBundleJson(): Promise<{ json: string; count: number }> {
    const rawLexicon = await this.getAllLexicon();
    const enriched = autoEnrich(
      [...rawLexicon].sort((a, b) => a.stt - b.stt),
    );

    const cleanBundle: LexicalItem[] = enriched.map((item) => ({
      item_id: item.item_id,
      stt: item.stt,
      cd: item.cd,
      topic: item.topic,
      group: item.group,
      term: item.term,
      ...(item.ipa && item.ipa.trim() ? { ipa: item.ipa.trim() } : {}),
      accepted_forms: [...item.accepted_forms],
      pos: item.pos,
      cefr: item.cefr,
      meaning_vi_core: item.meaning_vi_core,
      meaning_vi_nuance: item.meaning_vi_nuance,
      synonyms: [...item.synonyms],
      antonyms: [...item.antonyms],
      ex1: item.ex1,
      ...(item.example_vi && item.example_vi.trim()
        ? { example_vi: item.example_vi.trim() }
        : {}),
      physics_tag: item.physics_tag,
      ex2: item.ex2,
      ...(item.physics_example_vi && item.physics_example_vi.trim()
        ? { physics_example_vi: item.physics_example_vi.trim() }
        : {}),
      trap: item.trap,
      trap_type: item.trap_type,
      confusion_set_ids: [...item.confusion_set_ids],
      ...(item.isCustom || item.item_id.startsWith('CUSTOM_')
        ? { isCustom: true }
        : {}),
    }));

    return {
      json: JSON.stringify(cleanBundle, null, 2),
      count: cleanBundle.length,
    };
  }

  /**
   * Synchronizes LexiconStore from the default lexicon bundle:
   * - If the user has NO learning progress yet (brand-new or untouched starter deck),
   *   cleanly installs the enriched bundle into IndexedDB for 100% offline use.
   * - If the user already has learning progress, merges by lowercase term so all existing
   *   UserItemState, mnemonics, suspended flags, and ReviewLog history remain intact.
   */
  async syncDefaultBundleLexicon(
    bundleItems: readonly LexicalItem[],
    nowMs: number = Date.now(),
  ): Promise<{
    total: number;
    added: number;
    updated: number;
    preservedProgress: boolean;
  }> {
    const [existingLexicon, existingStates, existingLogs] = await Promise.all([
      this.getAllLexicon(),
      this.getAllUserStates(),
      this.getAllReviewLogs(),
    ]);

    const hasExistingProgress =
      existingLogs.length > 0 ||
      existingLexicon.some((it) => Boolean(it.isCustom) || it.item_id.startsWith('CUSTOM_')) ||
      existingStates.some(
        (st) =>
          st.state !== 'NEW' ||
          st.reps > 0 ||
          st.lapses > 0 ||
          st.mnemonic.trim().length > 0 ||
          Boolean(st.customMnemonic && st.customMnemonic.trim().length > 0) ||
          st.suspended,
      );

    if (!hasExistingProgress) {
      const enriched = autoEnrich(
        [...bundleItems].sort((a, b) => a.stt - b.stt),
      );
      await this.importLexiconReplace(enriched, nowMs);
      return {
        total: enriched.length,
        added: enriched.length,
        updated: 0,
        preservedProgress: false,
      };
    }

    const mergeResult = await this.importLexiconMerge(bundleItems, nowMs);
    return {
      ...mergeResult,
      preservedProgress: true,
    };
  }

  // ---------------- Full Progress JSON Export / Import ----------------

  async exportFullProgressJson(settings: AppSettings): Promise<string> {
    const [lexicon, userStates, reviewLogs] = await Promise.all([
      this.getAllLexicon(),
      this.getAllUserStates(),
      this.getAllReviewLogs(),
    ]);
    return JSON.stringify(
      {
        app: 'Can3StudyGroup',
        schema_version: 2,
        exported_at: new Date().toISOString(),
        settings,
        lexicon,
        user_states: userStates,
        review_logs: reviewLogs,
      },
      null,
      2,
    );
  }

  async importFullProgressJson(rawJson: string): Promise<{
    lexiconCount: number;
    stateCount: number;
    logCount: number;
    restoredSettings: Partial<AppSettings> | null;
  }> {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawJson) as Record<string, unknown>;
    } catch {
      throw new Error('File JSON không hợp lệ hoặc bị hỏng cú pháp.');
    }

    const lexiconRaw = Array.isArray(parsed.lexicon)
      ? (parsed.lexicon as LexicalItem[])
      : [];
    const statesRaw = Array.isArray(parsed.user_states)
      ? (parsed.user_states as UserItemState[])
      : [];
    const logsRaw = Array.isArray(parsed.review_logs)
      ? (parsed.review_logs as ReviewLog[])
      : [];

    if (lexiconRaw.length === 0 && statesRaw.length === 0) {
      throw new Error(
        'File JSON không chứa dữ liệu sao lưu tiến độ Căn 3 hợp lệ.',
      );
    }

    const nowMs = Date.now();
    const finalLexicon =
      lexiconRaw.length > 0 ? lexiconRaw : await this.getAllLexicon();

    const stateById = new Map<string, UserItemState>(
      statesRaw.map((s) => [s.item_id, normalizeUserItemState(s)]),
    );
    const finalStates = finalLexicon.map(
      (item) =>
        stateById.get(item.item_id) ?? createInitialUserItemState(item, nowMs),
    );

    if (this.db) {
      const tx = this.db.transaction(
        [STORE_NAMES.LEXICON, STORE_NAMES.USER_STATE, STORE_NAMES.REVIEW_LOG],
        'readwrite',
      );
      const lexStore = tx.objectStore(STORE_NAMES.LEXICON);
      const stateStore = tx.objectStore(STORE_NAMES.USER_STATE);
      const logStore = tx.objectStore(STORE_NAMES.REVIEW_LOG);

      lexStore.clear();
      stateStore.clear();
      logStore.clear();

      for (const item of finalLexicon) lexStore.put(item);
      for (const st of finalStates) stateStore.put(st);
      for (const lg of logsRaw) logStore.put(lg);
      await idbTransactionComplete(tx);
    } else {
      this.writeKvArray(LS_KEYS.LEXICON, finalLexicon);
      this.writeKvArray(LS_KEYS.USER_STATE, finalStates);
      this.writeKvArray(LS_KEYS.REVIEW_LOG, logsRaw);
    }

    this.kv.removeItem(LS_KEYS.DEMO_BACKUP);

    const restoredSettings =
      parsed.settings && typeof parsed.settings === 'object'
        ? (parsed.settings as Partial<AppSettings>)
        : null;

    return {
      lexiconCount: finalLexicon.length,
      stateCount: finalStates.length,
      logCount: logsRaw.length,
      restoredSettings,
    };
  }

  // ---------------- Seed / Clear Demo Progress ----------------

  /**
   * Creates safe simulated progress (DUE cards, S >= 14d unlocking G7/G9, Boss LEECH cards,
   * and 14 days of realistic ReviewLogs) to immediately test all 9 games, Tab 1, and Tab 6.
   * Automatically snapshots existing user progress before seeding so Clear Demo restores it cleanly.
   */
  async seedDemoProgress(
    studyDay: string,
    currentTotalXp: number,
    nowMs: number = Date.now(),
  ): Promise<{
    dueCount: number;
    solidCount: number;
    bossCount: number;
    logsCreated: number;
    demoXp: number;
  }> {
    const [lexicon, existingStates, existingLogs] = await Promise.all([
      this.getAllLexicon(),
      this.getAllUserStates(),
      this.getAllReviewLogs(),
    ]);

    // Save real user backup once before overwriting with demo state
    if (!this.kv.getItem(LS_KEYS.DEMO_BACKUP)) {
      this.kv.setItem(
        LS_KEYS.DEMO_BACKUP,
        JSON.stringify({
          user_states: existingStates,
          review_logs: existingLogs,
          total_xp: currentTotalXp,
        }),
      );
    }

    const MS_DAY = 24 * 60 * 60 * 1000;
    const sampleCap = Math.min(lexicon.length, 48);
    const demoStates: UserItemState[] = [];
    const demoLogs: ReviewLog[] = [];

    let dueCount = 0;
    let solidCount = 0;
    let bossCount = 0;

    // Identify one confusion-set cluster to unlock G7 automatically (all peers S >= 14d)
    const g7ClusterIds = new Set<string>();
    const clusterHost = lexicon.find((it) => it.confusion_set_ids.length > 0);
    if (clusterHost) {
      g7ClusterIds.add(clusterHost.item_id);
      for (const peerId of clusterHost.confusion_set_ids) {
        g7ClusterIds.add(peerId);
      }
    }

    const makePassGate = (passes: number, spaced: number) => ({
      passed: passes > 0,
      passes,
      attempts: passes + (spaced > 0 ? 0 : 1),
      last_passed_at: passes > 0 ? nowMs - 2 * MS_DAY : null,
      spaced_zero_hint_passes: spaced,
    });

    lexicon.forEach((item, idx) => {
      const base = createInitialUserItemState(item, nowMs);

      // Keep untouched cards as NEW beyond sampleCap (unless in g7ClusterIds)
      if (idx >= sampleCap && !g7ClusterIds.has(item.item_id)) {
        demoStates.push(base);
        return;
      }

      // Role assignment covering all 5 stability tiers, DUE, Boss LEECH, and G7/G9/MASTERED
      const isClusterPeer = g7ClusterIds.has(item.item_id);
      const mod = idx % 10;

      if (isClusterPeer || mod === 0 || mod === 1) {
        // Solid / Long-term (S >= 14d..60d) unlocking G7, G9, and MASTERED
        const isLongTerm = idx % 2 === 0;
        const stability = isLongTerm ? 52 : 24;
        const dueOffsetDays = idx === 0 ? -0.2 : (idx % 12) + 1;
        const isDueNow = dueOffsetDays <= 0;
        if (isDueNow) dueCount += 1;
        solidCount += 1;

        demoStates.push({
          ...base,
          state: 'REVIEW',
          stability,
          difficulty: 3.4,
          reps: isLongTerm ? 7 : 5,
          lapses: 0,
          scheduled_days: Math.round(stability * 0.9),
          elapsed_days: isLongTerm ? 18 : 9,
          last_review: nowMs - (isDueNow ? stability * MS_DAY : 3 * MS_DAY),
          due: nowMs + dueOffsetDays * MS_DAY,
          introduced_study_day: studyDay,
          is_mastered: true,
          gates: {
            F1: makePassGate(3, 2),
            F2: makePassGate(3, 2),
            F3: makePassGate(2, 1),
            F4: makePassGate(2, 1),
          },
          updated_at: nowMs,
        });
      } else if (mod === 2 || (lexicon.length <= 12 && idx === 3)) {
        // Boss Truy Nã Leech (lapses >= 4, boss_active = true, DUE now!)
        bossCount += 1;
        dueCount += 1;
        demoStates.push({
          ...base,
          state: 'RELEARNING',
          stability: 2.1,
          difficulty: 8.2,
          reps: 8,
          lapses: 5,
          scheduled_days: 1,
          elapsed_days: 3,
          last_review: nowMs - 2 * MS_DAY,
          due: nowMs - 30 * 60 * 1000,
          is_leech: true,
          leech_count: 1,
          boss_active: true,
          boss_hp: 2,
          mnemonic: `Mẹo mẫu Căn 3: phân biệt kỹ bẫy của "${item.term}"`,
          gates: {
            F1: makePassGate(2, 1),
            F2: makePassGate(1, 0),
            F3: makePassGate(1, 0),
            F4: makePassGate(0, 0),
          },
          updated_at: nowMs,
        });
      } else if (mod === 3 || mod === 4 || mod === 5) {
        // Familiar (S = 5..12d), half due now, half spread across next 14 days
        const stability = 5 + (idx % 8);
        const isDueNow = mod === 3;
        const dueOffsetDays = isDueNow ? -0.5 : (idx % 11) + 1;
        if (isDueNow) dueCount += 1;

        demoStates.push({
          ...base,
          state: 'REVIEW',
          stability,
          difficulty: 5.1,
          reps: 4,
          lapses: idx % 3 === 0 ? 1 : 0,
          scheduled_days: stability,
          elapsed_days: 4,
          last_review: nowMs - 4 * MS_DAY,
          due: nowMs + dueOffsetDays * MS_DAY,
          gates: {
            F1: makePassGate(2, 1),
            F2: makePassGate(2, 1),
            F3: makePassGate(1, 0),
            F4: makePassGate(0, 0),
          },
          updated_at: nowMs,
        });
      } else if (mod === 6 || mod === 7) {
        // Forming (S = 1.2..2.6d), due soon or now
        const isDueNow = mod === 6;
        if (isDueNow) dueCount += 1;
        demoStates.push({
          ...base,
          state: isDueNow ? 'REVIEW' : 'LEARNING',
          stability: 1.8,
          difficulty: 5.6,
          reps: 2,
          lapses: 0,
          scheduled_days: 2,
          elapsed_days: 1.5,
          last_review: nowMs - 1.5 * MS_DAY,
          due: nowMs + (isDueNow ? -2 * 60 * 60 * 1000 : 2 * MS_DAY),
          gates: {
            F1: makePassGate(1, 0),
            F2: makePassGate(1, 0),
            F3: makePassGate(0, 0),
            F4: makePassGate(0, 0),
          },
          updated_at: nowMs,
        });
      } else {
        // Leave remaining items as fresh NEW so Tab 2 Learn New still has new cards
        demoStates.push(base);
      }
    });

    // Generate 14 days of realistic spaced review logs (covering True Retention 7d/30d, 6-day streak + 1 shield, & 4D Heatmap)
    const stateMap = new Map(demoStates.map((s) => [s.item_id, s]));
    const activeItems = lexicon.slice(0, Math.min(lexicon.length, 32));
    const gameCycle = ['G1', 'G2', 'G4', 'G5', 'G6', 'G7', 'G8', 'G9'] as const;
    const gateCycle = ['F1', 'F3', 'F2', 'F2', 'F4', 'F4', 'F4', 'F4'] as const;

    if (activeItems.length > 0) {
      for (let dayAgo = 13; dayAgo >= 0; dayAgo--) {
        const reviewsInDay = dayAgo === 0 ? 6 : 11;
        for (let r = 0; r < reviewsInDay; r++) {
          const item = activeItems[(dayAgo * 5 + r) % activeItems.length];
          const st = stateMap.get(item.item_id) ?? createInitialUserItemState(item, nowMs);
          const gameMode = gameCycle[(dayAgo + r) % gameCycle.length];
          const gate = gateCycle[(dayAgo + r) % gateCycle.length];

          // Realistic ~86-91% pass rate overall, with slightly lower accuracy on certain indices to color Heatmap naturally
          const isError =
            (item.cefr === 'C2' && r % 3 === 0) ||
            (r === 0 && dayAgo % 2 === 0) ||
            (st.boss_active && r % 2 === 0);
          const grade = isError ? 1 : r % 5 === 0 ? 4 : r % 4 === 0 ? 2 : 3;
          const ts =
            nowMs - dayAgo * MS_DAY - (reviewsInDay - r) * 18 * 60 * 1000;
          const elapsedDays = dayAgo === 0 && r < 2 ? 0.4 : 2 + ((dayAgo + r) % 14);

          demoLogs.push({
            log_id: `demo_${dayAgo}_${r}_${item.item_id}`,
            item_id: item.item_id,
            timestamp: ts,
            entry_type: 'REVIEW',
            voided: false,
            game_mode: gameMode,
            xp_delta: grade === 1 ? 0 : 12,
            grade,
            mode: gameMode === 'G1' ? 'MCQ_BASIC' : gameMode === 'G5' ? 'CLOZE' : 'TYPING',
            gate,
            user_answer: isError ? 'wrong' : item.term,
            match_type: isError ? 'WRONG' : 'EXACT',
            hint_level: 0,
            latency_ms: 1900 + ((r * 230) % 1400),
            used_slow_audio: false,
            error_tag: isError
              ? gameMode === 'G6' || gameMode === 'G8'
                ? 'PREPOSITION_COLLOCATION'
                : gameMode === 'G7'
                  ? 'SEMANTIC_CONFUSION'
                  : 'SPELLING_AUDIO'
              : undefined,
            retrievability_at_review: 0.88,
            scheduled_days: Math.max(1, Math.round(st.stability || 3)),
            prev_state: { ...st, elapsed_days: elapsedDays },
            next_state: { ...st, elapsed_days: elapsedDays },
          });
        }
      }
    }

    if (this.db) {
      const tx = this.db.transaction(
        [STORE_NAMES.USER_STATE, STORE_NAMES.REVIEW_LOG],
        'readwrite',
      );
      const stateStore = tx.objectStore(STORE_NAMES.USER_STATE);
      const logStore = tx.objectStore(STORE_NAMES.REVIEW_LOG);
      stateStore.clear();
      logStore.clear();
      for (const st of demoStates) stateStore.put(st);
      for (const lg of demoLogs) logStore.put(lg);
      await idbTransactionComplete(tx);
    } else {
      this.writeKvArray(LS_KEYS.USER_STATE, demoStates);
      this.writeKvArray(LS_KEYS.REVIEW_LOG, demoLogs);
    }

    return {
      dueCount,
      solidCount,
      bossCount,
      logsCreated: demoLogs.length,
      demoXp: 1250,
    };
  }

  /**
   * Clears Demo Progress: restores the pre-demo snapshot if available,
   * otherwise resets UserItemStateStore to clean NEW & clears ReviewLogStore while keeping LexiconStore intact.
   */
  async clearDemoProgress(
    nowMs: number = Date.now(),
  ): Promise<{ restoredFromBackup: boolean; restoredXp: number }> {
    const backupRaw = this.kv.getItem(LS_KEYS.DEMO_BACKUP);
    const lexicon = await this.getAllLexicon();

    let nextStates: UserItemState[];
    let nextLogs: ReviewLog[];
    let restoredXp = 0;
    let restoredFromBackup = false;

    if (backupRaw) {
      try {
        const parsed = JSON.parse(backupRaw) as {
          user_states?: UserItemState[];
          review_logs?: ReviewLog[];
          total_xp?: number;
        };
        const stateById = new Map(
          (parsed.user_states ?? []).map((s) => [
            s.item_id,
            normalizeUserItemState(s),
          ]),
        );
        nextStates = lexicon.map(
          (item) =>
            stateById.get(item.item_id) ??
            createInitialUserItemState(item, nowMs),
        );
        nextLogs = Array.isArray(parsed.review_logs) ? parsed.review_logs : [];
        restoredXp =
          typeof parsed.total_xp === 'number' ? Math.max(0, parsed.total_xp) : 0;
        restoredFromBackup = true;
      } catch {
        nextStates = lexicon.map((item) =>
          createInitialUserItemState(item, nowMs),
        );
        nextLogs = [];
      }
      this.kv.removeItem(LS_KEYS.DEMO_BACKUP);
    } else {
      nextStates = lexicon.map((item) =>
        createInitialUserItemState(item, nowMs),
      );
      nextLogs = [];
    }

    if (this.db) {
      const tx = this.db.transaction(
        [STORE_NAMES.USER_STATE, STORE_NAMES.REVIEW_LOG],
        'readwrite',
      );
      const stateStore = tx.objectStore(STORE_NAMES.USER_STATE);
      const logStore = tx.objectStore(STORE_NAMES.REVIEW_LOG);
      stateStore.clear();
      logStore.clear();
      for (const st of nextStates) stateStore.put(st);
      for (const lg of nextLogs) logStore.put(lg);
      await idbTransactionComplete(tx);
    } else {
      this.writeKvArray(LS_KEYS.USER_STATE, nextStates);
      this.writeKvArray(LS_KEYS.REVIEW_LOG, nextLogs);
    }

    return { restoredFromBackup, restoredXp };
  }

  /**
   * Non-destructively merges cloud-synced personal progress (and any custom AI-saved items)
   * into LexiconStore, UserItemStateStore, and ReviewLogStore using Per-Item Merge:
   * - Never wipes UserItemStateStore or ReviewLogStore with `.clear()`.
   * - Unions custom items (`isCustom: true`) from both local and cloud.
   * - Per `item_id`, keeps the copy with newer `last_review` (tie-breaking on reps/drills/updated_at)
   *   while ALWAYS preserving non-empty `customMnemonic` / `mnemonic` from either side.
   * - Deduplicates and merges `ReviewLog` entries by `log_id`.
   */
  async applyCloudProgress(params: {
    userItemStates: readonly UserItemState[];
    reviewLogs: readonly ReviewLog[];
    customItems?: readonly LexicalItem[];
    nowMs?: number;
  }): Promise<{
    stateCount: number;
    logCount: number;
    customItemsCount: number;
    mergedStates: UserItemState[];
    mergedLogs: ReviewLog[];
    mergedLexicon: LexicalItem[];
  }> {
    const nowMs = params.nowMs ?? Date.now();
    const [existingLexicon, existingStates, existingLogs] = await Promise.all([
      this.getAllLexicon(),
      this.getAllUserStates(),
      this.getAllReviewLogs(),
    ]);

    // 1. Merge cloud custom items without touching the 2,000+ offline base lexicon or local custom items
    const customItemsToUpsert: LexicalItem[] = [];
    const byId = new Map<string, LexicalItem>(
      existingLexicon.map((it) => [it.item_id, it]),
    );
    const byTerm = new Map<string, LexicalItem>(
      existingLexicon.map((it) => [
        it.term.trim().toLowerCase().replace(/\s+/g, ' '),
        it,
      ]),
    );
    let maxStt = 2000;
    for (const it of existingLexicon) {
      if (typeof it.stt === 'number' && it.stt > maxStt) {
        maxStt = it.stt;
      }
    }

    if (Array.isArray(params.customItems)) {
      for (const raw of params.customItems) {
        if (
          !raw ||
          typeof raw !== 'object' ||
          typeof raw.item_id !== 'string' ||
          typeof raw.term !== 'string' ||
          !raw.term.trim()
        ) {
          continue;
        }
        const normTerm = raw.term.trim().toLowerCase().replace(/\s+/g, ' ');
        const existingById = byId.get(raw.item_id);
        const existingByTerm = byTerm.get(normTerm);
        const resolvedStt =
          typeof raw.stt === 'number' && raw.stt > 2000
            ? raw.stt
            : existingById?.stt && existingById.stt > 2000
              ? existingById.stt
              : ++maxStt;

        if (!existingById && existingByTerm && !existingByTerm.isCustom) {
          // Do not overwrite an existing base-lexicon word with a duplicate term
          continue;
        }

        const sanitized: LexicalItem = {
          ...raw,
          item_id: raw.item_id,
          stt: resolvedStt,
          term: raw.term.trim(),
          isCustom: true,
          accepted_forms:
            Array.isArray(raw.accepted_forms) && raw.accepted_forms.length > 0
              ? raw.accepted_forms
              : [raw.term.trim()],
          synonyms: Array.isArray(raw.synonyms) ? raw.synonyms : [],
          antonyms: Array.isArray(raw.antonyms) ? raw.antonyms : [],
          confusion_set_ids: Array.isArray(raw.confusion_set_ids)
            ? raw.confusion_set_ids
            : [],
        };
        byId.set(sanitized.item_id, sanitized);
        byTerm.set(normTerm, sanitized);
        customItemsToUpsert.push(sanitized);
      }
    }

    const mergedLexicon = Array.from(byId.values()).sort((a, b) => a.stt - b.stt);

    // 2. Per-item merge of UserItemStateStore (local vs cloud)
    const localStateMap = new Map<string, UserItemState>();
    for (const st of existingStates) {
      if (st && typeof st.item_id === 'string' && st.item_id.length > 0) {
        localStateMap.set(st.item_id, normalizeUserItemState(st));
      }
    }

    const cloudStateMap = new Map<string, UserItemState>();
    for (const raw of params.userItemStates) {
      if (raw && typeof raw.item_id === 'string' && raw.item_id.length > 0) {
        cloudStateMap.set(raw.item_id, normalizeUserItemState(raw));
      }
    }

    const mergedStateMap = new Map<string, UserItemState>();
    for (const item of mergedLexicon) {
      const localSt = localStateMap.get(item.item_id);
      const cloudSt = cloudStateMap.get(item.item_id);
      const merged =
        mergeUserItemStatePair(localSt, cloudSt) ??
        createInitialUserItemState(item, nowMs);
      mergedStateMap.set(item.item_id, normalizeUserItemState(merged));
    }

    // Preserve any extra state IDs present in local or cloud that aren't in mergedLexicon
    for (const [id, localSt] of localStateMap.entries()) {
      if (!mergedStateMap.has(id)) {
        const merged = mergeUserItemStatePair(localSt, cloudStateMap.get(id));
        if (merged) mergedStateMap.set(id, normalizeUserItemState(merged));
      }
    }
    for (const [id, cloudSt] of cloudStateMap.entries()) {
      if (!mergedStateMap.has(id)) {
        mergedStateMap.set(id, normalizeUserItemState(cloudSt));
      }
    }

    const mergedStates = Array.from(mergedStateMap.values());

    // 3. Deduplicated merge of ReviewLogs (local + cloud)
    const mergedLogs = mergeReviewLogsUnique(existingLogs, params.reviewLogs);

    if (this.db) {
      const tx = this.db.transaction(
        [STORE_NAMES.LEXICON, STORE_NAMES.USER_STATE, STORE_NAMES.REVIEW_LOG],
        'readwrite',
      );
      const lexStore = tx.objectStore(STORE_NAMES.LEXICON);
      const stateStore = tx.objectStore(STORE_NAMES.USER_STATE);
      const logStore = tx.objectStore(STORE_NAMES.REVIEW_LOG);
      for (const custom of customItemsToUpsert) lexStore.put(custom);
      for (const st of mergedStates) stateStore.put(st);
      for (const lg of mergedLogs) logStore.put(lg);
      await idbTransactionComplete(tx);
    } else {
      if (customItemsToUpsert.length > 0) {
        this.writeKvArray(LS_KEYS.LEXICON, mergedLexicon);
      }
      this.writeKvArray(LS_KEYS.USER_STATE, mergedStates);
      this.writeKvArray(LS_KEYS.REVIEW_LOG, mergedLogs);
    }

    return {
      stateCount: mergedStates.length,
      logCount: mergedLogs.length,
      customItemsCount: customItemsToUpsert.length,
      mergedStates,
      mergedLogs,
      mergedLexicon,
    };
  }

  /**
   * Clears personal progress on this device (UserItemStateStore -> clean NEW, clears ReviewLogStore)
   * while keeping the offline LexiconStore intact. Used on Logout when user chooses to clear local data.
   */
  async clearLocalProgressKeepLexicon(
    nowMs: number = Date.now(),
  ): Promise<void> {
    const lexicon = await this.getAllLexicon();
    const freshStates = lexicon.map((item) =>
      createInitialUserItemState(item, nowMs),
    );
    this.kv.removeItem(LS_KEYS.DEMO_BACKUP);

    if (this.db) {
      const tx = this.db.transaction(
        [STORE_NAMES.USER_STATE, STORE_NAMES.REVIEW_LOG],
        'readwrite',
      );
      const stateStore = tx.objectStore(STORE_NAMES.USER_STATE);
      const logStore = tx.objectStore(STORE_NAMES.REVIEW_LOG);
      stateStore.clear();
      logStore.clear();
      for (const st of freshStates) stateStore.put(st);
      await idbTransactionComplete(tx);
    } else {
      this.writeKvArray(LS_KEYS.USER_STATE, freshStates);
      this.writeKvArray(LS_KEYS.REVIEW_LOG, []);
    }
  }

  // ---------------- Settings ----------------

  loadSettings(): AppSettings {
    const raw = this.kv.getItem(LS_KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_APP_SETTINGS };
    try {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      const isLegacyV1 = (parsed.settings_version ?? 1) < 2;
      const resolvedDailyLimit: number | null = isLegacyV1
        ? null
        : parsed.daily_new_limit === null
          ? null
          : typeof parsed.daily_new_limit === 'number' &&
              parsed.daily_new_limit >= 5
            ? parsed.daily_new_limit
            : null;

      const desiredRetention =
        typeof parsed.desired_retention === 'number' &&
        parsed.desired_retention >= 0.85 &&
        parsed.desired_retention <= 0.93
          ? Math.round(parsed.desired_retention * 100) / 100
          : DEFAULT_APP_SETTINGS.desired_retention;

      const easyDays = Array.isArray(parsed.easy_days)
        ? parsed.easy_days
            .filter((d) => typeof d === 'number' && d >= 0 && d <= 6)
            .sort((a, b) => a - b)
        : [];

      return {
        theme: 'light',
        studyLevelMode:
          parsed.studyLevelMode === 'UNIVERSITY' || parsed.studyLevelMode === 'GOAT'
            ? parsed.studyLevelMode
            : 'FOUNDATION',
        hackerMode:
          parsed.hackerMode === 'c2_direct' ? 'c2_direct' : 'c1_to_c2',
        hackerKeepC1Phrases:
          typeof parsed.hackerKeepC1Phrases === 'boolean'
            ? parsed.hackerKeepC1Phrases
            : true,
        hasChosenLevelMode: Boolean(parsed.hasChosenLevelMode),
        hasCompletedOnboardingTour: Boolean(parsed.hasCompletedOnboardingTour),
        desired_retention: desiredRetention,
        exam_date:
          typeof parsed.exam_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.exam_date)
            ? parsed.exam_date
            : null,
        exam_days_remaining:
          typeof parsed.exam_days_remaining === 'number' ||
          parsed.exam_days_remaining === null
            ? parsed.exam_days_remaining
            : DEFAULT_APP_SETTINGS.exam_days_remaining,
        max_interval_days:
          typeof parsed.max_interval_days === 'number'
            ? parsed.max_interval_days
            : DEFAULT_APP_SETTINGS.max_interval_days,
        easy_days: easyDays,
        sound_enabled:
          typeof parsed.sound_enabled === 'boolean'
            ? parsed.sound_enabled
            : DEFAULT_APP_SETTINGS.sound_enabled,
        voice_accent:
          parsed.voice_accent === 'en-US' ? 'en-US' : 'en-GB',
        daily_new_limit: resolvedDailyLimit,
        overload_override_day:
          typeof parsed.overload_override_day === 'string'
            ? parsed.overload_override_day
            : null,
        total_xp:
          typeof parsed.total_xp === 'number' && Number.isFinite(parsed.total_xp)
            ? Math.max(0, Math.round(parsed.total_xp))
            : 0,
        demo_seeded: Boolean(parsed.demo_seeded),
        ai_selection_lookup_enabled:
          typeof parsed.ai_selection_lookup_enabled === 'boolean'
            ? parsed.ai_selection_lookup_enabled
            : true,
        settings_version: 2,
      };
    } catch {
      return { ...DEFAULT_APP_SETTINGS };
    }
  }

  saveSettings(settings: AppSettings): void {
    this.kv.setItem(LS_KEYS.SETTINGS, JSON.stringify(settings));
  }

  // ---------------- Summary ----------------

  async getSummary(nowMs: number = Date.now()): Promise<StorageSummary> {
    const [lexicon, states, logs] = await Promise.all([
      this.getAllLexicon(),
      this.getAllUserStates(),
      this.getAllReviewLogs(),
    ]);

    const revertedIds = new Set<string>();
    for (const log of logs) {
      if (log.entry_type === 'UNDO' && log.target_log_id) {
        revertedIds.add(log.target_log_id);
      }
    }

    const activeReviewCount = logs.filter(
      (log) =>
        log.entry_type === 'REVIEW' &&
        !log.voided &&
        !revertedIds.has(log.log_id),
    ).length;

    let dueCount = 0;
    let newCount = 0;
    let learningCount = 0;
    let reviewCount = 0;
    let leechCount = 0;

    for (const s of states) {
      if (s.suspended) continue;
      if (s.state === 'NEW') newCount++;
      if (s.state === 'LEARNING' || s.state === 'RELEARNING') learningCount++;
      if (s.state === 'REVIEW') reviewCount++;
      if (s.state !== 'NEW' && s.due <= nowMs) dueCount++;
      if (s.is_leech) leechCount++;
    }

    return {
      backend: this.backend,
      lexiconCount: lexicon.length,
      userStateCount: states.length,
      reviewLogCount: logs.length,
      activeReviewCount,
      dueCount,
      newCount,
      learningCount,
      reviewCount,
      leechCount,
    };
  }
}

export const vocabStorage = new VocabStorage();
