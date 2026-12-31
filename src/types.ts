export type LexicalGroup =
  | 'COLLOCATION'
  | 'SINGLE_WORD'
  | 'PHRASAL_VERB'
  | 'IDIOM';

export type CefrLevel = 'B1' | 'B2' | 'C1' | 'C2';

export type PhysicsTag = 'Nhiệt' | 'Khí' | 'Từ' | 'Hạt nhân';

export interface LexicalItem {
  item_id: string; // V0001..V1000+
  stt: number;
  cd: string;
  topic: string;
  group: LexicalGroup;
  term: string;
  accepted_forms: string[];
  pos: string;
  cefr: CefrLevel;
  meaning_vi_core: string;
  meaning_vi_nuance: string;
  synonyms: string[];
  antonyms: string[];
  ex1: string;
  physics_tag: PhysicsTag | 'NONE';
  ex2: string;
  trap: string;
  trap_type: string;
  confusion_set_ids: string[];
  ipa?: string;
  example_vi?: string;
  physics_example_vi?: string;
  isCustom?: boolean;
}

export type VocabItem = LexicalItem;

export type CardState = 'NEW' | 'LEARNING' | 'REVIEW' | 'RELEARNING';

export type FsrsGrade = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

export type GateKey = 'F1' | 'F2' | 'F3' | 'F4';

export type GameMode =
  | 'G1'
  | 'G2'
  | 'G3'
  | 'G4'
  | 'G5'
  | 'G6'
  | 'G7'
  | 'G8'
  | 'G9';

export type ErrorTag =
  | 'SPELLING_AUDIO'
  | 'PREPOSITION_COLLOCATION'
  | 'SEMANTIC_CONFUSION'
  | 'OTHER';

export type ClozeDomain = 'ex1' | 'ex2';

export type StimulusVariant = 'ex1' | 'ex2' | 'meaning';

export type VoiceAccent = 'en-GB' | 'en-US';

export interface GateStatus {
  passed: boolean;
  passes: number;
  attempts: number;
  last_passed_at: number | null;
  spaced_zero_hint_passes?: number;
}

export interface FourGatesState {
  F1: GateStatus; // Nhận diện nghĩa & từ loại
  F2: GateStatus; // Gợi nhớ ngữ cảnh / Cloze
  F3: GateStatus; // Chính tả & Nghe chủ động
  F4: GateStatus; // Phân biệt bẫy & Sản sinh câu
}

export interface UserItemState {
  item_id: string;
  state: CardState;
  stability: number; // S (days)
  difficulty: number; // D (1..10)
  reps: number;
  lapses: number;
  scheduled_days: number; // I (days)
  elapsed_days: number;
  last_review: number | null; // epoch ms
  due: number; // epoch ms
  learning_step: number;
  gates: FourGatesState;
  is_leech: boolean;
  leech_count: number;
  leech_threshold: number;
  rt_base_ms: number; // Reaction time baseline for Grader
  mnemonic: string; // Ghi chú ghi nhớ cá nhân
  customMnemonic?: string; // Mẹo nhớ AI / cá nhân đã ghim vĩnh viễn lên thẻ
  suspended: boolean; // Bỏ qua ôn tập
  last_game_mode: GameMode | null;
  last_stimulus_variant: StimulusVariant | null;
  last_cloze_domain?: ClozeDomain | null;
  introduced_study_day: string | null; // YYYY-MM-DD (04:00 AM rollover)
  is_mastered?: boolean;
  boss_active?: boolean;
  boss_hp?: number; // 0..3 hits remaining
  boss_last_hit_day?: string | null;
  boss_defeated_count?: number;
  buried_until_day?: string | null;
  inNewDrillQueue?: boolean; // đánh dấu từ vừa học ở Tab 2 đang chờ luyện sâu đủ 3 dạng game
  drillModesCompleted?: GameMode[]; // danh sách các mã game G1..G9 khác nhau đã vượt qua trong pha Luyện Sâu
  graduatedTodayDay?: string; // local_study_day khi từ hoàn thành 3/3 dạng G để hiện nhãn "Vừa chuyển sang Ôn hằng ngày hôm nay"
  updated_at: number;
}

export type ExerciseMode =
  | 'MCQ_BASIC'
  | 'CLOZE'
  | 'TYPING'
  | 'AUDIO_DICTATION'
  | 'TRAP_DUEL';

export type MatchType = 'EXACT' | 'MINOR_TYPO' | 'WRONG';

export interface ReviewLog {
  log_id: string;
  item_id: string;
  timestamp: number;
  entry_type: 'REVIEW' | 'UNDO';
  target_log_id?: string;
  voided?: boolean;
  game_mode?: GameMode;
  xp_delta?: number;
  is_retry?: boolean;
  error_tag?: ErrorTag;
  confused_with_id?: string;
  boss_defeated?: boolean;
  grade: FsrsGrade;
  mode: ExerciseMode;
  gate?: GateKey;
  user_answer?: string;
  match_type?: MatchType;
  hint_level: number;
  latency_ms: number;
  used_slow_audio: boolean;
  retrievability_at_review: number;
  scheduled_days: number;
  prev_state: UserItemState;
  next_state: UserItemState;
}

export type TabId =
  | 'learn'
  | 'arena'
  | 'practice'
  | 'lexicon'
  | 'analytics'
  | 'settings';

export type ThemeMode = 'light' | 'dark';

export type StudyLevelMode = 'FOUNDATION' | 'UNIVERSITY' | 'GOAT';

export type HackerMode = 'c1_to_c2' | 'c2_direct';

export interface AppSettings {
  theme: ThemeMode;
  studyLevelMode: StudyLevelMode; // 'FOUNDATION' (Noob B1+) | 'UNIVERSITY' (Pro B2+) | 'GOAT' (Hacker C1+)
  hackerMode?: HackerMode; // 'c1_to_c2' (default) | 'c2_direct'
  hackerKeepC1Phrases?: boolean; // default true (only applies when hackerMode === 'c2_direct')
  hasChosenLevelMode: boolean; // prompts first-run level selector when false
  hasCompletedOnboardingTour: boolean; // auto-starts guided feature tour for new users
  desired_retention: number; // default 0.90 (range 0.85..0.93)
  exam_date?: string | null; // YYYY-MM-DD target THPT exam date
  exam_days_remaining: number | null; // <= 45 triggers Exam Countdown Cap
  max_interval_days: number;
  easy_days?: number[]; // 0=CN, 1=T2 .. 6=T7
  sound_enabled: boolean;
  voice_accent: VoiceAccent;
  daily_new_limit: number | null; // null = Không giới hạn (default)
  overload_override_day: string | null;
  total_xp: number;
  demo_seeded?: boolean;
  ai_selection_lookup_enabled?: boolean;
  settings_version?: number;
}

export type UserSettings = AppSettings;

export type StorageBackendKind = 'indexeddb' | 'localstorage' | 'memory';

export interface StorageSummary {
  backend: StorageBackendKind;
  lexiconCount: number;
  userStateCount: number;
  reviewLogCount: number;
  activeReviewCount: number;
  dueCount: number;
  newCount: number;
  learningCount: number;
  reviewCount: number;
  leechCount: number;
}
