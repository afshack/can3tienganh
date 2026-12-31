import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Atom,
  Award,
  BookOpen,
  ClipboardCheck,
  Gamepad2,
  PenTool,
  Play,
  ShieldAlert,
  Skull,
  Swords,
  Zap,
} from 'lucide-react';
import type {
  MicroReadingWrongWordsTarget,
  SentenceUpgradeTarget,
} from '../engine/aiTutor';
import {
  buildGameDistractorPool,
  getLevelModeMeta,
  pickGameTier,
  selectGameMode,
} from '../engine/queue';
import type {
  AppSettings,
  GameMode,
  GateKey,
  LexicalItem,
  PhysicsTag,
  ReviewLog,
  UserItemState,
} from '../types';
import { playSessionFanfare } from '../utils/sound';
import type { CommitReviewPayload } from './LearnNewView';
import { MicroReadingLab } from './MicroReadingLab';
import { SentenceUpgradeLab } from './SentenceUpgradeLab';
import { BossLeechPanel } from './games/BossLeechPanel';
import { Game1Reflex } from './games/Game1Reflex';
import { Game2AudioSpy } from './games/Game2AudioSpy';
import { Game4WordleRecall } from './games/Game4WordleRecall';
import { Game5DualCloze } from './games/Game5DualCloze';
import { Game6TrapBuster } from './games/Game6TrapBuster';
import { Game7SynonymShowdown } from './games/Game7SynonymShowdown';
import { Game8SentenceArchitect } from './games/Game8SentenceArchitect';
import { Game9ParaphraseForge } from './games/Game9ParaphraseForge';
import type { GameOutcome } from './games/ImmediateExplanationBox';

export type PracticeSubTab = 'games' | 'micro_reading' | 'sentence_upgrade';

interface PracticeLabViewProps {
  lexicon: readonly LexicalItem[];
  allLexicon?: readonly LexicalItem[];
  statesMap: Readonly<Record<string, UserItemState>>;
  reviewLogs: readonly ReviewLog[];
  studyDay: string;
  settings: AppSettings;
  skippedCount: number;
  initialFocusMode?: 'boss_leech' | 'milestone_exam' | null;
  onConsumeInitialFocus?: () => void;
  initialSubTab?: PracticeSubTab | null;
  onConsumeInitialSubTab?: () => void;
  initialSentenceTarget?: SentenceUpgradeTarget | null;
  onConsumeInitialSentenceTarget?: () => void;
  initialMicroReadingTarget?: MicroReadingWrongWordsTarget | null;
  onConsumeInitialMicroReadingTarget?: () => void;
  onAwardXp: (xpDelta: number) => void;
  onCommitReview: (payload: CommitReviewPayload) => Promise<void>;
  onSaveMnemonic: (itemId: string, mnemonic: string) => Promise<void>;
}

type LabModeId =
  | 'boss_leech'
  | 'g7_synonyms'
  | 'g6_traps'
  | 'g5_physics'
  | 'milestone_exam';

type TrapCategory =
  | 'ALL'
  | 'Giới từ'
  | 'Collocation'
  | 'Chính tả'
  | 'Đếm được'
  | 'Đa nghĩa';

const TRAP_CATEGORIES: readonly TrapCategory[] = [
  'ALL',
  'Giới từ',
  'Collocation',
  'Chính tả',
  'Đếm được',
  'Đa nghĩa',
];

const PHYSICS_CHAPTERS: readonly PhysicsTag[] = [
  'Nhiệt',
  'Khí',
  'Từ',
  'Hạt nhân',
];

const PHYSICS_BTN_TONE: Record<PhysicsTag, string> = {
  Nhiệt: 'border-[#B86524] bg-[#F4E3C5] text-[#6E340F]',
  Khí: 'border-[#4F775A] bg-[#DFEBDC] text-[#233E2A]',
  Từ: 'border-[#B3884D] bg-[#EFE3CB] text-[#4B311D]',
  'Hạt nhân': 'border-[#B84A39] bg-[#F5DFD8] text-[#6B2318]',
};

interface LabQuestion {
  uid: string;
  item: LexicalItem;
  gameMode: GameMode;
  tier: 1 | 2 | 3;
  targetGate: GateKey;
  forcedDomain?: 'ex1' | 'ex2';
  zeroHint?: boolean;
}

interface BenchmarkAnswerRecord {
  item: LexicalItem;
  gate: GateKey;
  gameMode: GameMode;
  isCorrect: boolean;
  latencyMs: number;
}

function matchesTrapCategory(item: LexicalItem, cat: TrapCategory): boolean {
  if (cat === 'ALL') return true;
  const hay = `${item.trap_type} ${item.trap} ${item.group}`.toLowerCase();
  if (cat === 'Giới từ') {
    return /giới từ|preposition|phrasal|particle|in\/out|on\/off|to\/for/.test(hay);
  }
  if (cat === 'Collocation') {
    return /collocation|kết hợp|động từ|make\/do|take/.test(hay);
  }
  if (cat === 'Chính tả') {
    return /chính tả|spelling|viết sai|âm câm|double/.test(hay);
  }
  if (cat === 'Đếm được') {
    return /đếm được|countable|uncountable|số nhiều|danh từ/.test(hay);
  }
  if (cat === 'Đa nghĩa') {
    return /đa nghĩa|sắc thái|cận nghĩa|polysem|meaning|nhầm nghĩa|phân biệt/.test(
      hay,
    );
  }
  return true;
}

/**
 * Tab 4 — Phòng Luyện Kỹ Năng (Targeted Practice Lab):
 * 5 instant-play modes synced to ReviewLogStore + FSRS-6.
 */
export function PracticeLabView({
  lexicon,
  allLexicon,
  statesMap,
  reviewLogs,
  studyDay,
  settings,
  skippedCount,
  initialFocusMode,
  onConsumeInitialFocus,
  initialSubTab,
  onConsumeInitialSubTab,
  initialSentenceTarget,
  onConsumeInitialSentenceTarget,
  initialMicroReadingTarget,
  onConsumeInitialMicroReadingTarget,
  onAwardXp,
  onCommitReview,
  onSaveMnemonic,
}: PracticeLabViewProps) {
  const levelMeta = getLevelModeMeta(settings.studyLevelMode);
  const [subTab, setSubTab] = useState<PracticeSubTab>(initialSubTab ?? 'games');
  const [activeMode, setActiveMode] = useState<LabModeId | null>(null);
  const [selectedTrapCat, setSelectedTrapCat] = useState<TrapCategory>('ALL');
  const [selectedPhysics, setSelectedPhysics] = useState<'ALL' | PhysicsTag>('ALL');

  const [questions, setQuestions] = useState<LabQuestion[]>([]);
  const [cursor, setCursor] = useState(0);
  const [combo, setCombo] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [records, setRecords] = useState<BenchmarkAnswerRecord[]>([]);
  const [finished, setFinished] = useState(false);
  const [sessionTitle, setSessionTitle] = useState('');

  useEffect(() => {
    if (!initialSubTab) return;
    setSubTab(initialSubTab);
    if (initialSubTab !== 'games') {
      setActiveMode(null);
      setFinished(false);
    }
    onConsumeInitialSubTab?.();
  }, [initialSubTab, onConsumeInitialSubTab]);

  // 1. Boss Leech list (up to 15 cards with lapses >= 4)
  const bossLeechItems = useMemo(() => {
    return lexicon
      .filter((it) => {
        const st = statesMap[it.item_id];
        return st && !st.suspended && (st.boss_active || st.lapses >= 4);
      })
      .sort(
        (a, b) =>
          (statesMap[b.item_id]?.lapses ?? 0) -
          (statesMap[a.item_id]?.lapses ?? 0),
      )
      .slice(0, 15);
  }, [lexicon, statesMap]);

  // 2. Confusion-set items & clusters for G7
  const confusionItems = useMemo(() => {
    return lexicon.filter(
      (it) =>
        !statesMap[it.item_id]?.suspended &&
        it.confusion_set_ids &&
        it.confusion_set_ids.length > 0,
    );
  }, [lexicon, statesMap]);

  const confusionClusters = useMemo(() => {
    const byId = new Map(lexicon.map((x) => [x.item_id, x]));
    const visited = new Set<string>();
    const clusters: LexicalItem[][] = [];

    for (const item of confusionItems) {
      if (visited.has(item.item_id)) continue;
      const group: LexicalItem[] = [item];
      visited.add(item.item_id);
      for (const peerId of item.confusion_set_ids) {
        const peer = byId.get(peerId);
        if (peer && !visited.has(peer.item_id)) {
          visited.add(peer.item_id);
          group.push(peer);
        }
      }
      if (group.length >= 2) {
        clusters.push(group);
      }
    }
    return clusters;
  }, [confusionItems, lexicon]);

  // 3. Trap-filtered items for G6
  const trapItems = useMemo(() => {
    return lexicon.filter(
      (it) =>
        !statesMap[it.item_id]?.suspended &&
        matchesTrapCategory(it, selectedTrapCat),
    );
  }, [lexicon, statesMap, selectedTrapCat]);

  // 4. Physics 12 items for G5 (strictly excludes NONE or empty ex2)
  const physicsItemsAll = useMemo(() => {
    return lexicon.filter(
      (it) =>
        !statesMap[it.item_id]?.suspended &&
        it.physics_tag !== 'NONE' &&
        PHYSICS_CHAPTERS.includes(it.physics_tag) &&
        it.ex2.trim().length > 0,
    );
  }, [lexicon, statesMap]);

  const physicsItemsFiltered = useMemo(() => {
    if (selectedPhysics === 'ALL') return physicsItemsAll;
    return physicsItemsAll.filter((it) => it.physics_tag === selectedPhysics);
  }, [physicsItemsAll, selectedPhysics]);

  const startLabSession = (
    modeId: LabModeId,
    title: string,
    built: LabQuestion[],
  ) => {
    if (built.length === 0) return;
    setActiveMode(modeId);
    setSessionTitle(title);
    setQuestions(built);
    setCursor(0);
    setCombo(0);
    setSessionXp(0);
    setRecords([]);
    setFinished(false);
  };

  const launchBossMode = (fallbackToHardest: boolean = false) => {
    const pool =
      bossLeechItems.length > 0
        ? bossLeechItems
        : fallbackToHardest
          ? [...lexicon]
              .filter((it) => !statesMap[it.item_id]?.suspended)
              .sort(
                (a, b) =>
                  (statesMap[b.item_id]?.difficulty ?? 0) -
                    (statesMap[a.item_id]?.difficulty ?? 0) ||
                  (statesMap[b.item_id]?.lapses ?? 0) -
                    (statesMap[a.item_id]?.lapses ?? 0),
              )
              .slice(0, 8)
          : [];

    const qs: LabQuestion[] = pool.map((item, idx) => {
      const st = statesMap[item.item_id];
      const gm: GameMode = st
        ? selectGameMode({
            item,
            state: st,
            statesMap,
            reviewLogs,
          })
        : 'G6';
      return {
        uid: `boss-${item.item_id}-${idx}-${Date.now()}`,
        item,
        gameMode: gm === 'G3' ? 'G6' : gm,
        tier: st ? pickGameTier(st, gm) : 2,
        targetGate: 'F4',
      };
    });

    startLabSession(
      'boss_leech',
      bossLeechItems.length > 0
        ? `Bảng Truy Nã Boss Leech (${qs.length} Boss)`
        : `Đột kích nhóm từ khó nhất (${qs.length} từ)`,
      qs,
    );
  };

  const launchG7Mode = (clusterItems?: readonly LexicalItem[]) => {
    const pool = (
      clusterItems && clusterItems.length > 0
        ? clusterItems
        : confusionItems.length > 0
          ? confusionItems
          : lexicon
    ).slice(0, 12);

    const qs: LabQuestion[] = pool.map((item, idx) => ({
      uid: `g7-${item.item_id}-${idx}-${Date.now()}`,
      item,
      gameMode: 'G7',
      tier: 2,
      targetGate: 'F4',
    }));

    startLabSession(
      'g7_synonyms',
      `Đấu Trường Cận Đồng Nghĩa G7 (${qs.length} lượt)`,
      qs,
    );
  };

  const launchG6Mode = () => {
    const pool = (trapItems.length > 0 ? trapItems : lexicon).slice(0, 12);
    const qs: LabQuestion[] = pool.map((item, idx) => {
      const tierCycle: 1 | 2 | 3 = idx % 3 === 0 ? 2 : idx % 3 === 1 ? 1 : 3;
      return {
        uid: `g6-${item.item_id}-${idx}-${Date.now()}`,
        item,
        gameMode: 'G6',
        tier: tierCycle,
        targetGate: tierCycle === 1 ? 'F2' : 'F4',
      };
    });

    startLabSession(
      'g6_traps',
      `Phá Bẫy Đề Thi G6 · ${selectedTrapCat === 'ALL' ? 'Tất cả loại bẫy' : selectedTrapCat}`,
      qs,
    );
  };

  const launchPhysicsLab = () => {
    const pool = physicsItemsFiltered.slice(0, 15);
    const qs: LabQuestion[] = pool.map((item, idx) => {
      const st = statesMap[item.item_id];
      return {
        uid: `phys-${item.item_id}-${idx}-${Date.now()}`,
        item,
        gameMode: 'G5',
        tier: st ? pickGameTier(st, 'G5') : 1,
        targetGate: 'F2',
        forcedDomain: 'ex2',
      };
    });

    startLabSession(
      'g5_physics',
      `Phòng Lab Vật Lý 12 · ${selectedPhysics === 'ALL' ? '4 Chương' : `[${selectedPhysics}]`}`,
      qs,
    );
  };

  const launchMilestoneExam = () => {
    const activePool = lexicon.filter((it) => !statesMap[it.item_id]?.suspended);
    if (activePool.length === 0) return;

    // Build 20 zero-hint benchmark questions spanning all 4 gates F1-F4 (5 per gate when >= 20 items)
    const totalCount = Math.min(20, Math.max(activePool.length, 4));
    const shuffled = [...activePool].sort(() => Math.random() - 0.5);
    const gateSequence: ReadonlyArray<{
      gate: GateKey;
      gameMode: GameMode;
      tier: 1 | 2 | 3;
    }> = [
      { gate: 'F1', gameMode: 'G1', tier: 2 },
      { gate: 'F2', gameMode: 'G5', tier: 3 },
      { gate: 'F3', gameMode: 'G2', tier: 3 },
      { gate: 'F4', gameMode: 'G6', tier: 2 },
      { gate: 'F4', gameMode: 'G9', tier: 3 },
    ];

    const qs: LabQuestion[] = Array.from({ length: totalCount }, (_, i) => {
      const item = shuffled[i % shuffled.length];
      const spec = gateSequence[i % gateSequence.length];
      return {
        uid: `exam-${item.item_id}-${i}-${Date.now()}`,
        item,
        gameMode: spec.gameMode,
        tier: spec.tier,
        targetGate: spec.gate,
        zeroHint: true,
      };
    });

    startLabSession(
      'milestone_exam',
      `Đề Kiểm Định Mốc (${qs.length} câu · 0 gợi ý · 4 Cổng F1–F4)`,
      qs,
    );
  };

  useEffect(() => {
    if (!initialFocusMode) return;
    setSubTab('games');
    if (initialFocusMode === 'milestone_exam' && lexicon.length > 0) {
      launchMilestoneExam();
    }
    onConsumeInitialFocus?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFocusMode]);

  const isSubmittingRef = useRef<boolean>(false);

  const handleQuestionComplete = async (outcome: GameOutcome) => {
    const q = questions[cursor];
    if (!q || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    try {
      const xpDelta = outcome.isCorrect
        ? outcome.grade === 4
          ? 12
          : outcome.grade === 3
            ? 10
            : 7
        : 0;

      await onCommitReview({
        item: q.item,
        outcome: {
          ...outcome,
          gate: q.targetGate,
          hintLevel: q.zeroHint ? 0 : outcome.hintLevel,
        },
        gameMode: q.gameMode,
        stimulusVariant: q.forcedDomain === 'ex2' ? 'ex2' : 'ex1',
        xpDelta,
        isRetry: false,
      });

      setCombo((c) => (outcome.isCorrect ? c + 1 : 0));
      setSessionXp((x) => x + xpDelta);
      setRecords((prev) => [
        ...prev,
        {
          item: q.item,
          gate: q.targetGate,
          gameMode: q.gameMode,
          isCorrect: outcome.isCorrect,
          latencyMs: outcome.latencyMs,
        },
      ]);

      const nextIdx = cursor + 1;
      if (nextIdx >= questions.length) {
        playSessionFanfare();
        setFinished(true);
      } else {
        setCursor(nextIdx);
      }
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const activeQuestion =
    activeMode && !finished ? (questions[cursor] ?? null) : null;
  const activeQuestionDistractorPool = useMemo(
    () =>
      activeQuestion
        ? buildGameDistractorPool(lexicon, allLexicon, activeQuestion.item)
        : lexicon,
    [lexicon, allLexicon, activeQuestion],
  );

  // ---------------- ACTIVE LAB GAMEPLAY ----------------
  if (activeMode && !finished && activeQuestion) {
    const q = activeQuestion;
    const st = statesMap[q.item.item_id];
    const progressPct = Math.round((cursor / questions.length) * 100);
    const isBossCard = Boolean(st && (st.boss_active || st.lapses >= 4));

    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setActiveMode(null);
              setFinished(false);
            }}
            className="tactile-press inline-flex items-center gap-1.5 rounded-2xl border border-[#6D4C32] bg-[#362115] px-3.5 py-2 text-xs font-semibold text-[#F6E8D5] shadow-sm hover:bg-[#462B1B]"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#E4B476]" />
            <span>Về Phòng Luyện</span>
          </button>

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
            <span className="font-semibold text-[#F6E8D5]">
              {sessionTitle}
            </span>
            <span className="text-[#C9B093]">
              Câu {cursor + 1}/{questions.length}
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-[#E4B476]">
              <Zap className="h-3.5 w-3.5 text-[#E4B476]" />+{sessionXp} XP
            </span>
          </div>
        </div>

        <div className="vintage-fader-bar">
          <div
            className="vintage-fader-fill"
            style={{ width: `${Math.max(4, progressPct)}%` }}
          />
          <div
            className="vintage-fader-knob"
            style={{ left: `${Math.min(97, Math.max(4, progressPct))}%` }}
          />
        </div>

        {/* Boss Truy Nã Leech Panel automatically opens when encountering a Boss */}
        {isBossCard && st && (
          <BossLeechPanel
            item={q.item}
            userState={st}
            onSaveMnemonic={onSaveMnemonic}
          />
        )}

        <div key={q.uid} className="animate-glass-enter">
        {st && q.gameMode === 'G1' && (
          <Game1Reflex
            key={q.uid}
            item={q.item}
            userState={st}
            lexicon={activeQuestionDistractorPool}
            tier={q.tier}
            accent={settings.voice_accent}
            combo={combo}
            showRetryNotice={false}
            onComplete={(o) => void handleQuestionComplete(o)}
          />
        )}
        {st && q.gameMode === 'G2' && (
          <Game2AudioSpy
            key={q.uid}
            item={q.item}
            userState={st}
            lexicon={activeQuestionDistractorPool}
            tier={q.tier}
            accent={settings.voice_accent}
            combo={combo}
            showRetryNotice={false}
            onComplete={(o) => void handleQuestionComplete(o)}
          />
        )}
        {st && q.gameMode === 'G4' && (
          <Game4WordleRecall
            key={q.uid}
            item={q.item}
            userState={st}
            tier={q.tier}
            stimulusVariant="ex1"
            accent={settings.voice_accent}
            combo={combo}
            showRetryNotice={false}
            onComplete={(o) => void handleQuestionComplete(o)}
          />
        )}
        {st && q.gameMode === 'G5' && (
          <Game5DualCloze
            key={q.uid}
            item={q.item}
            userState={st}
            tier={q.tier}
            accent={settings.voice_accent}
            combo={combo}
            forcedDomain={q.forcedDomain}
            zeroHintMode={q.zeroHint}
            showRetryNotice={false}
            onComplete={(o) => void handleQuestionComplete(o)}
          />
        )}
        {st && q.gameMode === 'G6' && (
          <Game6TrapBuster
            key={q.uid}
            item={q.item}
            userState={st}
            lexicon={activeQuestionDistractorPool}
            tier={q.tier}
            accent={settings.voice_accent}
            combo={combo}
            showRetryNotice={false}
            onComplete={(o) => void handleQuestionComplete(o)}
          />
        )}
        {st && q.gameMode === 'G7' && (
          <Game7SynonymShowdown
            key={q.uid}
            item={q.item}
            userState={st}
            lexicon={activeQuestionDistractorPool}
            accent={settings.voice_accent}
            combo={combo}
            onComplete={(o) => void handleQuestionComplete(o)}
          />
        )}
        {st && q.gameMode === 'G8' && (
          <Game8SentenceArchitect
            key={q.uid}
            item={q.item}
            userState={st}
            lexicon={activeQuestionDistractorPool}
            tier={q.tier}
            accent={settings.voice_accent}
            combo={combo}
            showRetryNotice={false}
            onComplete={(o) => void handleQuestionComplete(o)}
          />
        )}
        {st && q.gameMode === 'G9' && (
          <Game9ParaphraseForge
            key={q.uid}
            item={q.item}
            userState={st}
            accent={settings.voice_accent}
            combo={combo}
            zeroHintMode={q.zeroHint}
            showRetryNotice={false}
            onComplete={(o) => void handleQuestionComplete(o)}
          />
        )}
        </div>
      </div>
    );
  }

  // ---------------- LAB COMPLETION / BENCHMARK SCORECARD ----------------
  if (activeMode && finished) {
    const total = records.length;
    const correctCount = records.filter((r) => r.isCorrect).length;
    const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const avgSec =
      total > 0
        ? (
            records.reduce((acc, r) => acc + r.latencyMs, 0) /
            total /
            1000
          ).toFixed(1)
        : '0.0';

    const gateStats = (['F1', 'F2', 'F3', 'F4'] as const).map((g) => {
      const subset = records.filter((r) => r.gate === g);
      const passed = subset.filter((r) => r.isCorrect).length;
      return {
        gate: g,
        total: subset.length,
        passed,
        pct: subset.length > 0 ? Math.round((passed / subset.length) * 100) : null,
      };
    });

    return (
      <section className="vintage-parchment-card animate-glass-enter mx-auto max-w-3xl space-y-6 rounded-3xl p-8">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#4F775A]/45 bg-[#DFEBDC] text-[#233E2A]">
            <Award className="h-7 w-7" />
          </div>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[#6E5038]">
            {sessionTitle}
          </p>
          <h2 className="font-vintage mt-1 text-2xl font-bold tracking-tight text-[#2C1A0E]">
            Bảng Điểm Kiểm Định &amp; Đồng Bộ FSRS-6
          </h2>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-[#C9AA7F] bg-[#EFE3CB] p-4 text-center">
            <p className="text-xs text-[#6E5038]">Độ chính xác</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-[#2E5739] tabular-nums">
              {accuracy}% ({correctCount}/{total})
            </p>
          </div>
          <div className="rounded-2xl border border-[#C9AA7F] bg-[#EFE3CB] p-4 text-center">
            <p className="text-xs text-[#6E5038]">Phản xạ TB</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-[#2C1A0E] tabular-nums">
              {avgSec}s
            </p>
          </div>
          <div className="rounded-2xl border border-[#C9AA7F] bg-[#EFE3CB] p-4 text-center">
            <p className="text-xs text-[#6E5038]">XP nhận được</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-[#9E4F19] tabular-nums">
              +{sessionXp}
            </p>
          </div>
        </div>

        {/* Detailed 4-Gate Scorecard */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#6E5038]">
            Chi tiết theo 4 Cổng Kỹ Năng (F1–F4)
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {gateStats.map((gs) => (
              <div
                key={gs.gate}
                className="rounded-2xl border border-[#C9AA7F] bg-[#FBF4E6] p-3.5"
              >
                <p className="font-mono text-xs font-bold text-[#9E4F19]">
                  Cổng {gs.gate}
                </p>
                <p className="mt-1 font-mono text-lg font-extrabold text-[#2C1A0E] tabular-nums">
                  {gs.pct !== null ? `${gs.pct}%` : '—'}
                </p>
                <p className="text-[11px] text-[#6E5038]">
                  {gs.total > 0 ? `${gs.passed}/${gs.total} câu đúng` : 'Không có câu'}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Item-by-item breakdown */}
        {records.length > 0 && (
          <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-2xl border border-[#C9AA7F] bg-[#FBF4E6] p-3">
            {records.map((rec, i) => (
              <div
                key={`${rec.item.item_id}-${i}`}
                className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs odd:bg-[#EFE3CB]/65"
              >
                <span className="font-mono font-bold text-[#2C1A0E]">
                  {i + 1}. {rec.item.term}
                </span>
                <span className="flex items-center gap-3 font-mono tabular-nums">
                  <span className="text-[#6E5038]">{rec.gate} · {rec.gameMode}</span>
                  <span
                    className={
                      rec.isCorrect
                        ? 'font-bold text-[#2E5739]'
                        : 'font-bold text-[#9E3526]'
                    }
                  >
                    {rec.isCorrect ? 'Đúng' : 'Sai'}
                  </span>
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => {
              setActiveMode(null);
              setFinished(false);
            }}
            className="glass-pill liquid-sheen tactile-press inline-flex items-center gap-2 rounded-2xl px-6 py-2.5 text-sm font-semibold text-white whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại Phòng Luyện Kỹ Năng</span>
          </button>
        </div>
      </section>
    );
  }

  // ---------------- LAB DASHBOARD & AI COMBAT ROOM ----------------
  return (
    <div className="space-y-6">
      {/* Header + Dark Walnut Wood Sub-Tab Tray */}
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#E4B476]">
              Tab 4 · Phòng Luyện Tập &amp; Thực Chiến AI
            </p>
            <h1 className="font-vintage mt-1 text-2xl font-bold tracking-tight text-[#F6E8D5] sm:text-3xl">
              {subTab === 'games'
                ? '5 Phòng Chuyên Sâu · Đồng Bộ FSRS-6 & ReviewLog'
                : subTab === 'micro_reading'
                  ? 'Phòng Thực Chiến AI · Đọc Hiểu Ngắn Micro-Reading'
                  : 'Phòng Thực Chiến AI · Đặt Câu & Nâng Cấp Hacker (C1+)'}
            </h1>
            <p className="mt-1 text-sm text-[#C9B093]">
              {subTab === 'games'
                ? 'Chủ động đánh đúng điểm yếu: Truy nã Boss Leech, Đấu cận đồng nghĩa G7, Phá bẫy đề thi G6, Phòng Lab Vật lý 12 (G5) và Đề Kiểm Định Mốc 20 câu.'
                : subTab === 'micro_reading'
                  ? 'Rèn đọc hiểu chuẩn đề THPT lồng ghép từ vựng đang học, tô xanh tra từ trực tiếp và lưu offline 5 bài gần nhất.'
                  : 'Đặt câu thực chiến với từ mục tiêu để AI chấm độ tự nhiên, sửa lỗi collocation và nâng cấp lên chuẩn Pro (B2) & Hacker (C1–C2).'}
            </p>
          </div>

          {skippedCount > 0 && (
            <p className="shrink-0 font-mono text-xs font-medium text-[#E4B476] tabular-nums">
              Chế độ {levelMeta.displayName} · Đã bỏ qua{' '}
              {skippedCount.toLocaleString('vi-VN')} {levelMeta.skippedLabel}
            </p>
          )}
        </div>

        {/* Carved Walnut Segmented Switcher */}
        <div
          role="tablist"
          aria-label="Chọn khu vực luyện tập Tab 4"
          className="vintage-wood-tray inline-flex w-full flex-wrap items-center gap-1.5 rounded-2xl p-1.5 sm:w-auto"
        >
          {(
            [
              { id: 'games', label: 'Phòng Luyện Game', icon: Gamepad2 },
              { id: 'micro_reading', label: 'Đọc Hiểu AI', icon: BookOpen },
              { id: 'sentence_upgrade', label: 'Đặt Câu Hacker', icon: PenTool },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSubTab(tab.id)}
                className={`tactile-press inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap transition-all sm:flex-initial ${
                  isActive
                    ? 'vintage-amber-btn text-[#FFF6E5]'
                    : 'text-[#C9B093] hover:bg-[#3A2417] hover:text-[#F6E8D5]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {subTab === 'micro_reading' ? (
        <MicroReadingLab
          lexicon={lexicon}
          allLexicon={allLexicon}
          statesMap={statesMap}
          reviewLogs={reviewLogs}
          studyDay={studyDay}
          settings={settings}
          initialTarget={initialMicroReadingTarget}
          onConsumeInitialTarget={onConsumeInitialMicroReadingTarget}
          onAwardXp={onAwardXp}
        />
      ) : subTab === 'sentence_upgrade' ? (
        <SentenceUpgradeLab
          lexicon={lexicon}
          allLexicon={allLexicon}
          statesMap={statesMap}
          settings={settings}
          initialTarget={initialSentenceTarget}
          onConsumeInitialTarget={onConsumeInitialSentenceTarget}
          onAwardXp={onAwardXp}
        />
      ) : (
        <div className="space-y-6">
      {/* Mode 1: Bảng Truy Nã Boss Leech */}
      <section className="glass-panel rounded-3xl p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600 dark:bg-rose-400/15 dark:text-rose-400">
              <Skull className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-50">
                1. Bảng Truy Nã Boss Leech ({bossLeechItems.length}/15 Boss)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Tập hợp tối đa 15 từ có <span className="font-mono font-semibold">lapses ≥ 4</span> với thanh máu 3 nấc. Vượt 3 lượt ôn cách ngày (G ≥ 3) &amp; S ≥ 14d nhận <strong className="text-amber-600 dark:text-amber-400">+50 XP Bứt phá</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {bossLeechItems.length > 0 ? (
              <button
                type="button"
                onClick={() => launchBossMode(false)}
                className="glass-pill liquid-sheen tactile-press inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold text-white whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Săn {bossLeechItems.length} Boss ngay</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => launchBossMode(true)}
                disabled={lexicon.length === 0}
                className="glass-control tactile-press inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold text-slate-700 whitespace-nowrap disabled:opacity-40 dark:text-slate-200"
              >
                <Play className="h-3.5 w-3.5 text-rose-500 dark:text-rose-400" />
                <span>Luyện nhóm từ khó nhất</span>
              </button>
            )}
          </div>
        </div>

        {bossLeechItems.length > 0 ? (
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {bossLeechItems.map((it) => {
              const st = statesMap[it.item_id];
              const hp = Math.max(1, Math.min(3, st?.boss_hp ?? 3));
              return (
                <div
                  key={it.item_id}
                  className="glass-control flex items-center justify-between gap-2 rounded-2xl border-rose-500/25 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                      {it.term}
                    </p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {st?.lapses ?? 0} lapses · S={(st?.stability ?? 0).toFixed(1)}d
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1" title={`HP ${hp}/3`}>
                    {[1, 2, 3].map((seg) => (
                      <span
                        key={seg}
                        className={`h-2.5 w-4 rounded-xs ${
                          seg <= hp
                            ? 'bg-[#B84A39]'
                            : 'bg-[#D8C3A1]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="mt-3 rounded-2xl border border-[#C9AA7F] bg-[#EFE3CB] px-3.5 py-2.5 text-xs text-[#5B402A]">
            Hiện chưa có thẻ nào đạt ngưỡng Boss Truy Nã (lapses ≥ 4). Khi một thẻ bị quên từ 4 lần trở lên, thẻ sẽ tự động xuất hiện tại đây với thanh máu 3 nấc!
          </p>
        )}
      </section>

      {/* Modes 2 & 3 Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Mode 2: Đấu Trường Cận Đồng Nghĩa (G7) */}
        <section className="vintage-parchment-card flex flex-col justify-between rounded-3xl p-6">
          <div>
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#B86524]/50 bg-[#F4E3C5] text-[#9E4F19]">
                <Swords className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-vintage text-base font-bold text-[#2C1A0E]">
                  2. Đấu Trường Cận Đồng Nghĩa (G7)
                </h2>
                <p className="mt-0.5 text-xs text-[#5B402A]">
                  Chơi chủ động ngay không cần đợi S ≥ 7d. Tự lọc{' '}
                  <strong className="font-mono text-[#2C1A0E]">{confusionClusters.length}</strong>{' '}
                  cụm dễ nhầm ({confusionItems.length} từ) với Khiên So Sánh 2 Dòng.
                </p>
              </div>
            </div>

            {confusionClusters.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {confusionClusters.slice(0, 6).map((cluster, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => launchG7Mode(cluster)}
                    className="tactile-press rounded-xl border border-[#C9AA7F] bg-[#EFE3CB] px-2.5 py-1.5 text-left font-mono text-[11px] font-semibold text-[#2C1A0E] transition-colors hover:border-[#9E4F19] hover:bg-[#F5E8CE]"
                  >
                    {cluster.map((c) => c.term).join(' vs ')}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 border-t border-[#D4BA94] pt-4">
            <button
              type="button"
              disabled={lexicon.length < 2}
              onClick={() => launchG7Mode()}
              className="vintage-amber-btn tactile-press inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold text-[#FFF6E5] whitespace-nowrap disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Đấu G7 tất cả cụm dễ nhầm</span>
            </button>
          </div>
        </section>

        {/* Mode 3: Phá Bẫy Đề Thi (G6) */}
        <section className="vintage-parchment-card flex flex-col justify-between rounded-3xl p-6">
          <div>
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#B86524]/50 bg-[#F4E3C5] text-[#8A4514]">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-vintage text-base font-bold text-[#2C1A0E]">
                  3. Phá Bẫy Đề Thi (G6 Detective)
                </h2>
                <p className="mt-0.5 text-xs text-[#5B402A]">
                  Lọc chuyên sâu theo loại bẫy: Giới từ, Collocation, Chính tả, Đếm được, Đa nghĩa.
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {TRAP_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedTrapCat(cat)}
                  className={`tactile-press rounded-xl border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    selectedTrapCat === cat
                      ? 'vintage-amber-btn border-[#9E4F19] text-[#FFF6E5]'
                      : 'border-[#C9AA7F] bg-[#EFE3CB] text-[#2C1A0E] hover:border-[#9E4F19]'
                  }`}
                >
                  {cat === 'ALL' ? 'Tất cả' : cat}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#D4BA94] pt-4">
            <span className="font-mono text-xs text-[#6E5038]">
              Khớp: <strong className="text-[#2C1A0E]">{trapItems.length}</strong> từ
            </span>
            <button
              type="button"
              disabled={lexicon.length === 0}
              onClick={launchG6Mode}
              className="vintage-amber-btn tactile-press inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold text-[#FFF6E5] whitespace-nowrap disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Bắt đầu Phá Bẫy G6</span>
            </button>
          </div>
        </section>
      </div>

      {/* Modes 4 & 5 Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Mode 4: Phòng Lab Vật Lý 12 (G5) */}
        <section className="vintage-parchment-card flex flex-col justify-between rounded-3xl p-6">
          <div>
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#4F775A]/45 bg-[#DFEBDC] text-[#233E2A]">
                <Atom className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-vintage text-base font-bold text-[#2C1A0E]">
                  4. Phòng Lab Vật Lý 12 (G5 Dual-Domain)
                </h2>
                <p className="mt-0.5 text-xs text-[#5B402A]">
                  Chỉ chọn từ có ngữ cảnh Vật lý 12 thuộc 4 chương chuẩn (tự loại bỏ thẻ tag NONE).
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedPhysics('ALL')}
                className={`tactile-press rounded-xl border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  selectedPhysics === 'ALL'
                    ? 'vintage-amber-btn border-[#9E4F19] text-[#FFF6E5]'
                    : 'border-[#C9AA7F] bg-[#EFE3CB] text-[#2C1A0E] hover:border-[#9E4F19]'
                }`}
              >
                4 Chương ({physicsItemsAll.length})
              </button>
              {PHYSICS_CHAPTERS.map((ch) => {
                const count = physicsItemsAll.filter(
                  (it) => it.physics_tag === ch,
                ).length;
                const active = selectedPhysics === ch;
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setSelectedPhysics(ch)}
                    className={`tactile-press rounded-xl border px-2.5 py-1 font-mono text-xs font-bold transition-colors ${
                      active
                        ? 'vintage-amber-btn border-[#9E4F19] text-[#FFF6E5]'
                        : 'border-[#C9AA7F] bg-[#EFE3CB] text-[#2C1A0E] hover:border-[#9E4F19]'
                    }`}
                  >
                    [{ch}] ({count})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#D4BA94] pt-4">
            <span className="font-mono text-xs text-[#6E5038]">
              Sẵn sàng: <strong className="text-[#2C1A0E]">{physicsItemsFiltered.length}</strong> câu Ex2
            </span>
            <button
              type="button"
              disabled={physicsItemsFiltered.length === 0}
              onClick={launchPhysicsLab}
              className="vintage-amber-btn tactile-press inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold text-[#FFF6E5] whitespace-nowrap disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Vào Lab Vật Lý G5</span>
            </button>
          </div>
        </section>

        {/* Mode 5: Đề Kiểm Định Mốc (20 câu 0 gợi ý) */}
        <section className="vintage-parchment-card flex flex-col justify-between rounded-3xl p-6">
          <div>
            <div className="flex items-start gap-3">
              <div className="vintage-amber-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[#FFF6E5]">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-vintage text-base font-bold text-[#2C1A0E]">
                  5. Đề Kiểm Định Mốc (20 câu · 0 gợi ý)
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[#5B402A]">
                  Kiểm tra tổng hợp không gợi ý xuyên suốt 4 cổng kỹ năng{' '}
                  <span className="font-mono font-bold text-[#2C1A0E]">F1 · F2 · F3 · F4</span>{' '}
                  (G1, G5 Cloze Bậc 3, G2 Nghe chép, G6 Bẫy &amp; G9 Paraphrase) kèm bảng điểm chi tiết cuối bài.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#D4BA94] pt-4">
            <span className="font-mono text-xs text-[#6E5038]">
              {Math.min(20, lexicon.length)} câu tổng hợp · 0 gợi ý
            </span>
            <button
              type="button"
              disabled={lexicon.length === 0}
              onClick={launchMilestoneExam}
              className="vintage-amber-btn tactile-press inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-bold text-[#FFF6E5] whitespace-nowrap disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Bắt đầu Đề Kiểm Định</span>
            </button>
          </div>
        </section>
      </div>
        </div>
      )}
    </div>
  );
}
