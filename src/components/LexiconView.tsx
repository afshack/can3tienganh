import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Atom,
  Award,
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Flame,
  Layers,
  Link2,
  Magnet,
  Package,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Upload,
  Wind,
} from 'lucide-react';
import { dispatchAiLookup } from '../engine/aiTutor';
import { getLevelModeMeta, isItemInLevelMode } from '../engine/queue';
import type {
  CefrLevel,
  LexicalGroup,
  LexicalItem,
  PhysicsTag,
  StudyLevelMode,
  UserItemState,
} from '../types';
import { triggerJsonDownload } from '../utils/bundle';
import { CANONICAL_TOPICS } from '../utils/importer';
import { CozyFilterSheet, type CozyFilterOption } from './CozyFilterSheet';
import { ImportModal } from './ImportModal';
import { PixelCatMascot } from './PixelStudyArt';
import { ItemDetailModal } from './ItemDetailModal';
import { TopicIllustration, isAiSavedTopic } from './TopicIcons';
import {
  VintageBookSpinesCluster,
  VintageBookplateDivider,
} from './VintageOrnaments';

interface LexiconViewProps {
  lexicon: LexicalItem[];
  statesMap: Record<string, UserItemState>;
  studyLevelMode: StudyLevelMode;
  skippedCount: number;
  onImportReplace: (items: LexicalItem[]) => Promise<void>;
  onImportMerge: (items: LexicalItem[]) => Promise<void>;
  onSaveItemMeta: (
    itemId: string,
    patch: { mnemonic?: string; customMnemonic?: string; suspended?: boolean },
  ) => Promise<void>;
  onExportLexiconBundle: () => Promise<{ json: string; count: number }>;
}

const PAGE_SIZE = 30;

type MemoryFilter =
  | 'ALL'
  | 'NEW'
  | 'LEARNING'
  | 'REVIEW'
  | 'LEECH'
  | 'SUSPENDED';

type FilterSheetKey =
  | 'topic'
  | 'confusion'
  | 'cefr'
  | 'group'
  | 'physics'
  | 'memory';

interface ConfusionClusterOption {
  id: string;
  label: string;
  memberIds: Set<string>;
  kind: 'root_verb' | 'semantic';
}

const CEFR_OPTIONS: Array<{ value: 'ALL' | CefrLevel; label: string }> = [
  { value: 'ALL', label: 'Tất cả CEFR' },
  { value: 'B1', label: 'B1' },
  { value: 'B2', label: 'B2' },
  { value: 'C1', label: 'C1' },
  { value: 'C2', label: 'C2' },
];

const GROUP_OPTIONS: Array<{ value: 'ALL' | LexicalGroup; label: string }> = [
  { value: 'ALL', label: 'Tất cả nhóm từ' },
  { value: 'SINGLE_WORD', label: 'Single Word' },
  { value: 'COLLOCATION', label: 'Collocation' },
  { value: 'PHRASAL_VERB', label: 'Phrasal Verb' },
  { value: 'IDIOM', label: 'Idiom' },
];

const PHYSICS_OPTIONS: Array<{ value: 'ALL' | PhysicsTag; label: string }> = [
  { value: 'ALL', label: 'Tất cả Vật lý 12' },
  { value: 'Nhiệt', label: 'Nhiệt học' },
  { value: 'Khí', label: 'Khí lý tưởng' },
  { value: 'Từ', label: 'Từ trường' },
  { value: 'Hạt nhân', label: 'Vật lý hạt nhân' },
];

const MEMORY_OPTIONS: Array<{ value: MemoryFilter; label: string }> = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'NEW', label: 'Mới (NEW)' },
  { value: 'LEARNING', label: 'Đang học / Học lại' },
  { value: 'REVIEW', label: 'Ôn tập (REVIEW)' },
  { value: 'LEECH', label: 'Thẻ Leech' },
  { value: 'SUSPENDED', label: 'Bỏ qua ôn tập' },
];

function extractCdOrder(cd: string): number {
  const m = cd.match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 999;
}

/**
 * Builds concise semantic & root-verb confusion clusters from lexicon.confusion_set_ids.
 */
function buildConfusionClusters(
  lexicon: readonly LexicalItem[],
  lexiconById: Readonly<Record<string, LexicalItem>>,
): ConfusionClusterOption[] {
  const clusters: ConfusionClusterOption[] = [];

  // 1. Root-verb clusters for PHRASAL_VERB / IDIOM with >= 2 items
  const rootGroups = new Map<string, LexicalItem[]>();
  for (const item of lexicon) {
    if (item.group === 'PHRASAL_VERB' || item.group === 'IDIOM') {
      const firstWord = item.term.trim().toLowerCase().split(/\s+/)[0];
      if (firstWord && firstWord.length >= 2) {
        const list = rootGroups.get(firstWord) ?? [];
        list.push(item);
        rootGroups.set(firstWord, list);
      }
    }
  }

  const rootAssignedIds = new Set<string>();
  for (const [verb, members] of rootGroups.entries()) {
    if (members.length < 2) continue;
    members.sort((a, b) => a.stt - b.stt);
    const preview = members
      .slice(0, 2)
      .map((m) => m.term)
      .join(', ');
    const suffix = members.length > 2 ? '…' : '';
    const memberIds = new Set(members.map((m) => m.item_id));
    for (const id of memberIds) rootAssignedIds.add(id);

    clusters.push({
      id: `root:${verb}`,
      label: `Gốc "${verb}": ${preview}${suffix} (${members.length})`,
      memberIds,
      kind: 'root_verb',
    });
  }

  // 2. Tight semantic / near-synonym clusters from confusion_set_ids (capped at 12 members per cluster)
  const visited = new Set<string>();
  for (const item of lexicon) {
    if (visited.has(item.item_id) || rootAssignedIds.has(item.item_id)) {
      continue;
    }
    const validPeers = item.confusion_set_ids.filter(
      (id) =>
        id !== item.item_id &&
        Boolean(lexiconById[id]) &&
        !rootAssignedIds.has(id),
    );
    if (validPeers.length === 0) continue;

    // Collect tightly connected local neighborhood (prefer mutual links, max 12 members)
    const members: LexicalItem[] = [item];
    const memberIds = new Set<string>([item.item_id]);
    visited.add(item.item_id);

    const queue = [...validPeers];
    while (queue.length > 0 && members.length < 12) {
      const peerId = queue.shift()!;
      if (memberIds.has(peerId) || visited.has(peerId)) continue;
      const peer = lexiconById[peerId];
      if (!peer) continue;

      const isMutual =
        peer.confusion_set_ids.includes(item.item_id) ||
        peer.confusion_set_ids.some((id) => memberIds.has(id));
      if (!isMutual) continue;

      memberIds.add(peerId);
      visited.add(peerId);
      members.push(peer);

      for (const nextId of peer.confusion_set_ids) {
        if (
          !memberIds.has(nextId) &&
          !visited.has(nextId) &&
          !rootAssignedIds.has(nextId) &&
          lexiconById[nextId]
        ) {
          queue.push(nextId);
        }
      }
    }

    if (members.length >= 2) {
      members.sort((a, b) => a.stt - b.stt);
      const shown = members
        .slice(0, 3)
        .map((m) => m.term)
        .join(' / ');
      const extra = members.length > 3 ? ` +${members.length - 3}` : '';
      clusters.push({
        id: `sem:${members[0].item_id}`,
        label: `${shown}${extra} (${members.length})`,
        memberIds,
        kind: 'semantic',
      });
    }
  }

  // Sort: larger/more prominent clusters first, root verbs & semantic cleanly ordered
  clusters.sort(
    (a, b) =>
      b.memberIds.size - a.memberIds.size || a.label.localeCompare(b.label),
  );
  return clusters;
}

export function LexiconView({
  lexicon,
  statesMap,
  studyLevelMode,
  skippedCount,
  onImportReplace,
  onImportMerge,
  onSaveItemMeta,
  onExportLexiconBundle,
}: LexiconViewProps) {
  const [query, setQuery] = useState<string>('');
  const [topicFilter, setTopicFilter] = useState<string>('ALL');
  const [confusionFilter, setConfusionFilter] = useState<string>('ALL');
  const [cefrFilter, setCefrFilter] = useState<'ALL' | CefrLevel>('ALL');
  const [groupFilter, setGroupFilter] = useState<'ALL' | LexicalGroup>('ALL');
  const [physicsFilter, setPhysicsFilter] = useState<'ALL' | PhysicsTag>('ALL');
  const [memoryFilter, setMemoryFilter] = useState<MemoryFilter>('ALL');
  const [showLowerLevelsForLookup, setShowLowerLevelsForLookup] =
    useState<boolean>(false);
  const [showFilters, setShowFilters] = useState<boolean>(true);
  const [activeFilterSheet, setActiveFilterSheet] =
    useState<FilterSheetKey | null>(null);
  const [page, setPage] = useState<number>(1);
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [activeDetailId, setActiveDetailId] = useState<string | null>(null);
  const [importBanner, setImportBanner] = useState<string | null>(null);
  const [isExportingBundle, setIsExportingBundle] = useState<boolean>(false);

  const isFilteredLevelMode = studyLevelMode !== 'FOUNDATION';
  const levelMeta = getLevelModeMeta(studyLevelMode);

  useEffect(() => {
    if (isFilteredLevelMode && !showLowerLevelsForLookup && cefrFilter !== 'ALL') {
      if (!isItemInLevelMode({ cefr: cefrFilter }, studyLevelMode)) {
        setCefrFilter('ALL');
      }
    }
  }, [isFilteredLevelMode, showLowerLevelsForLookup, cefrFilter, studyLevelMode]);

  const lexiconById = useMemo(() => {
    const map: Record<string, LexicalItem> = {};
    for (const item of lexicon) {
      map[item.item_id] = item;
    }
    return map;
  }, [lexicon]);

  const visibleBaseLexicon = useMemo(() => {
    if (isFilteredLevelMode && !showLowerLevelsForLookup) {
      return lexicon.filter((item) => isItemInLevelMode(item, studyLevelMode));
    }
    return lexicon;
  }, [lexicon, isFilteredLevelMode, showLowerLevelsForLookup, studyLevelMode]);

  const availableCefrOptions = useMemo(() => {
    if (isFilteredLevelMode && !showLowerLevelsForLookup) {
      return CEFR_OPTIONS.filter(
        (opt) =>
          opt.value === 'ALL' ||
          isItemInLevelMode({ cefr: opt.value }, studyLevelMode),
      );
    }
    return CEFR_OPTIONS;
  }, [isFilteredLevelMode, showLowerLevelsForLookup, studyLevelMode]);

  // All 10 canonical topics (with real word counts) + any extra topics from future STT > 1000 packs
  const topicOptions = useMemo(() => {
    const countByKey = new Map<string, { cd: string; topic: string; count: number }>();

    // Seed the 10 canonical topics so all 10 thematic fields are always clearly listed
    for (const def of CANONICAL_TOPICS) {
      const key = `${def.cd}::${def.topic}`;
      countByKey.set(key, { cd: def.cd, topic: def.topic, count: 0 });
    }

    for (const item of visibleBaseLexicon) {
      const key = `${item.cd}::${item.topic}`;
      const existing = countByKey.get(key);
      if (existing) {
        existing.count++;
      } else {
        countByKey.set(key, { cd: item.cd, topic: item.topic, count: 1 });
      }
    }

    return Array.from(countByKey.entries())
      .map(([value, meta]) => ({
        value,
        cd: meta.cd,
        topic: meta.topic,
        count: meta.count,
        label: `${meta.cd}: ${meta.topic} (${meta.count})`,
      }))
      .sort(
        (a, b) =>
          extractCdOrder(a.cd) - extractCdOrder(b.cd) ||
          a.topic.localeCompare(b.topic),
      );
  }, [visibleBaseLexicon]);

  const activeTopicCount = useMemo(
    () => topicOptions.filter((opt) => opt.count > 0).length,
    [topicOptions],
  );

  // Confusion Set / Semantic Cluster options derived from confusion_set_ids
  const confusionClusters = useMemo(
    () => buildConfusionClusters(visibleBaseLexicon, lexiconById),
    [visibleBaseLexicon, lexiconById],
  );

  const confusionClusterMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const c of confusionClusters) {
      map.set(c.id, c.memberIds);
    }
    return map;
  }, [confusionClusters]);

  const totalItemsWithConfusion = useMemo(
    () =>
      visibleBaseLexicon.filter((item) => item.confusion_set_ids.length > 0)
        .length,
    [visibleBaseLexicon],
  );

  // Multi-Dimensional Filter + Fast Search (deferred to keep typing smooth across 2,000+ items)
  const deferredQuery = useDeferredValue(query);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const selectedClusterMembers =
      confusionFilter !== 'ALL' && confusionFilter !== 'ANY_CONFUSION'
        ? confusionClusterMap.get(confusionFilter)
        : undefined;

    return visibleBaseLexicon.filter((item) => {
      if (topicFilter !== 'ALL' && `${item.cd}::${item.topic}` !== topicFilter) {
        return false;
      }
      if (confusionFilter === 'ANY_CONFUSION') {
        if (item.confusion_set_ids.length === 0) return false;
      } else if (selectedClusterMembers) {
        if (!selectedClusterMembers.has(item.item_id)) return false;
      }
      if (cefrFilter !== 'ALL' && item.cefr !== cefrFilter) {
        return false;
      }
      if (groupFilter !== 'ALL' && item.group !== groupFilter) {
        return false;
      }
      if (physicsFilter !== 'ALL' && item.physics_tag !== physicsFilter) {
        return false;
      }

      const st = statesMap[item.item_id];
      if (memoryFilter !== 'ALL') {
        if (memoryFilter === 'NEW' && st?.state !== 'NEW') return false;
        if (
          memoryFilter === 'LEARNING' &&
          st?.state !== 'LEARNING' &&
          st?.state !== 'RELEARNING'
        ) {
          return false;
        }
        if (memoryFilter === 'REVIEW' && st?.state !== 'REVIEW') return false;
        if (memoryFilter === 'LEECH' && !st?.is_leech) return false;
        if (memoryFilter === 'SUSPENDED' && !st?.suspended) return false;
      }

      if (!q) return true;
      return (
        item.term.toLowerCase().includes(q) ||
        item.item_id.toLowerCase().includes(q) ||
        String(item.stt).includes(q) ||
        item.meaning_vi_core.toLowerCase().includes(q) ||
        item.meaning_vi_nuance.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.trap.toLowerCase().includes(q) ||
        item.synonyms.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [
    visibleBaseLexicon,
    statesMap,
    deferredQuery,
    topicFilter,
    confusionFilter,
    confusionClusterMap,
    cefrFilter,
    groupFilter,
    physicsFilter,
    memoryFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  useEffect(() => {
    setPage(1);
  }, [
    deferredQuery,
    topicFilter,
    confusionFilter,
    cefrFilter,
    groupFilter,
    physicsFilter,
    memoryFilter,
    studyLevelMode,
    showLowerLevelsForLookup,
  ]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const hasActiveFilters =
    query.trim().length > 0 ||
    topicFilter !== 'ALL' ||
    confusionFilter !== 'ALL' ||
    cefrFilter !== 'ALL' ||
    groupFilter !== 'ALL' ||
    physicsFilter !== 'ALL' ||
    memoryFilter !== 'ALL';

  const handleResetFilters = () => {
    setQuery('');
    setTopicFilter('ALL');
    setConfusionFilter('ALL');
    setCefrFilter('ALL');
    setGroupFilter('ALL');
    setPhysicsFilter('ALL');
    setMemoryFilter('ALL');
    setPage(1);
  };

  const handleCommitReplace = async (items: LexicalItem[]) => {
    await onImportReplace(items);
    handleResetFilters();
    setImportBanner(`Đã thay thế bộ mẫu bằng ${items.length} mục từ mới.`);
  };

  const handleCommitMerge = async (items: LexicalItem[]) => {
    await onImportMerge(items);
    setImportBanner(
      `Đã gộp nối tiếp ${items.length} mục từ và bảo toàn tiến độ học cũ.`,
    );
  };

  const handleExportBundleClick = async () => {
    setIsExportingBundle(true);
    try {
      const { json, count } = await onExportLexiconBundle();
      triggerJsonDownload(json, 'lexicon_bundle.json');
      setImportBanner(
        `Đã xuất gói đóng gói lexicon_bundle.json (${count} mục từ sạch 6 cột + confusion_set_ids, không kèm tiến độ cá nhân).`,
      );
    } finally {
      setIsExportingBundle(false);
    }
  };

  const activeDetailItem = activeDetailId
    ? lexiconById[activeDetailId] ?? null
    : null;

  const startIndex = filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(page * PAGE_SIZE, filtered.length);

  const activeFilterCount =
    (topicFilter !== 'ALL' ? 1 : 0) +
    (confusionFilter !== 'ALL' ? 1 : 0) +
    (cefrFilter !== 'ALL' ? 1 : 0) +
    (groupFilter !== 'ALL' ? 1 : 0) +
    (physicsFilter !== 'ALL' ? 1 : 0) +
    (memoryFilter !== 'ALL' ? 1 : 0);

  // Real dynamic counts for CEFR, Group, Physics, and Memory bottom sheets
  const filterCounts = useMemo(() => {
    const cefr: Record<string, number> = { ALL: visibleBaseLexicon.length };
    const group: Record<string, number> = { ALL: visibleBaseLexicon.length };
    const physics: Record<string, number> = { ALL: visibleBaseLexicon.length };
    const memory: Record<MemoryFilter, number> = {
      ALL: visibleBaseLexicon.length,
      NEW: 0,
      LEARNING: 0,
      REVIEW: 0,
      LEECH: 0,
      SUSPENDED: 0,
    };

    for (const item of visibleBaseLexicon) {
      cefr[item.cefr] = (cefr[item.cefr] ?? 0) + 1;
      group[item.group] = (group[item.group] ?? 0) + 1;
      if (item.physics_tag) {
        physics[item.physics_tag] = (physics[item.physics_tag] ?? 0) + 1;
      }
      const st = statesMap[item.item_id];
      if (!st || st.state === 'NEW') memory.NEW++;
      if (st?.state === 'LEARNING' || st?.state === 'RELEARNING') {
        memory.LEARNING++;
      }
      if (st?.state === 'REVIEW') memory.REVIEW++;
      if (st?.is_leech) memory.LEECH++;
      if (st?.suspended) memory.SUSPENDED++;
    }

    return { cefr, group, physics, memory };
  }, [visibleBaseLexicon, statesMap]);

  // Trigger button labels (concise so they always read cleanly on 390px mobile)
  const selectedTopicObj = topicOptions.find((o) => o.value === topicFilter);
  const topicTriggerLabel =
    topicFilter === 'ALL'
      ? `Chủ đề (${topicOptions.length})`
      : selectedTopicObj
        ? selectedTopicObj.cd
        : 'Chủ đề';

  const selectedCluster = confusionClusters.find(
    (c) => c.id === confusionFilter,
  );
  const confusionTriggerLabel =
    confusionFilter === 'ALL'
      ? `Dễ nhầm (${confusionClusters.length})`
      : confusionFilter === 'ANY_CONFUSION'
        ? `Liên kết (${totalItemsWithConfusion})`
        : selectedCluster
          ? selectedCluster.label.replace(/\s*\(\d+\)\s*$/, '')
          : 'Dễ nhầm';

  const cefrTriggerLabel =
    cefrFilter === 'ALL' ? 'Tất cả CEFR' : `CEFR ${cefrFilter}`;

  const groupTriggerLabel =
    GROUP_OPTIONS.find((o) => o.value === groupFilter)?.label ??
    'Tất cả nhóm từ';

  const physicsTriggerLabel =
    PHYSICS_OPTIONS.find((o) => o.value === physicsFilter)?.label ??
    'Tất cả Vật lý 12';

  const memoryTriggerLabel =
    MEMORY_OPTIONS.find((o) => o.value === memoryFilter)?.label ??
    'Tất cả trạng thái';

  // Active Bottom Sheet config
  const activeSheetConfig = useMemo<{
    title: string;
    selectedValue: string;
    searchPlaceholder: string;
    options: CozyFilterOption[];
    onSelect: (value: string) => void;
  } | null>(() => {
    if (!activeFilterSheet) return null;

    switch (activeFilterSheet) {
      case 'topic': {
        const opts: CozyFilterOption[] = [
          {
            value: 'ALL',
            label: 'Tất cả Chủ đề',
            count: topicOptions.length,
            icon: <Layers className="h-4.5 w-4.5 text-[#7A4A20]" strokeWidth={2} />,
          },
          ...topicOptions.map((opt) => ({
            value: opt.value,
            label: `${opt.cd}: ${opt.topic}`,
            count: opt.count,
            highlight: isAiSavedTopic({ cd: opt.cd, topic: opt.topic })
              ? ('ai' as const)
              : undefined,
            icon: (
              <TopicIllustration
                cd={opt.cd}
                topic={opt.topic}
                className="h-8 w-8"
              />
            ),
          })),
        ];
        return {
          title: 'Chọn Chủ đề',
          selectedValue: topicFilter,
          searchPlaceholder: 'Tìm chủ đề...',
          options: opts,
          onSelect: (v) => setTopicFilter(v),
        };
      }

      case 'confusion': {
        const opts: CozyFilterOption[] = [
          {
            value: 'ALL',
            label: 'Tất cả cụm dễ nhầm',
            count: confusionClusters.length,
            icon: <Puzzle className="h-4.5 w-4.5 text-[#7A4A20]" strokeWidth={2} />,
          },
          {
            value: 'ANY_CONFUSION',
            label: 'Tất cả từ có liên kết dễ nhầm',
            count: totalItemsWithConfusion,
            icon: <Link2 className="h-4.5 w-4.5 text-[#9E4F19]" strokeWidth={2} />,
          },
          ...confusionClusters.map((cluster) => ({
            value: cluster.id,
            label: cluster.label.replace(/\s*\(\d+\)\s*$/, ''),
            count: cluster.memberIds.size,
            icon: (
              <Puzzle
                className={`h-4 w-4 ${
                  cluster.kind === 'root_verb'
                    ? 'text-[#B4641E]'
                    : 'text-[#7A4A20]'
                }`}
                strokeWidth={1.9}
              />
            ),
          })),
        ];
        return {
          title: 'Chọn Cụm dễ nhầm',
          selectedValue: confusionFilter,
          searchPlaceholder: 'Tìm gốc từ hoặc cụm dễ nhầm...',
          options: opts,
          onSelect: (v) => setConfusionFilter(v),
        };
      }

      case 'cefr': {
        const opts: CozyFilterOption[] = availableCefrOptions.map((opt) => ({
          value: opt.value,
          label: opt.value === 'ALL' ? 'Tất cả CEFR' : `Trình độ ${opt.label}`,
          count: filterCounts.cefr[opt.value] ?? 0,
          icon:
            opt.value === 'ALL' ? (
              <Award className="h-4.5 w-4.5 text-[#7A4A20]" strokeWidth={2} />
            ) : (
              <span className="font-mono text-[12px] font-extrabold text-[#5A3212]">
                {opt.value}
              </span>
            ),
        }));
        return {
          title: 'Chọn CEFR',
          selectedValue: cefrFilter,
          searchPlaceholder: 'Tìm trình độ...',
          options: opts,
          onSelect: (v) => setCefrFilter(v as 'ALL' | CefrLevel),
        };
      }

      case 'group': {
        const opts: CozyFilterOption[] = GROUP_OPTIONS.map((opt) => ({
          value: opt.value,
          label: opt.label,
          count: filterCounts.group[opt.value] ?? 0,
          icon:
            opt.value === 'ALL' ? (
              <Tag className="h-4.5 w-4.5 text-[#7A4A20]" strokeWidth={2} />
            ) : (
              <BookMarked className="h-4 w-4 text-[#8C5624]" strokeWidth={1.9} />
            ),
        }));
        return {
          title: 'Chọn Nhóm từ',
          selectedValue: groupFilter,
          searchPlaceholder: 'Tìm nhóm từ...',
          options: opts,
          onSelect: (v) => setGroupFilter(v as 'ALL' | LexicalGroup),
        };
      }

      case 'physics': {
        const physicsIconMap: Record<string, React.ReactNode> = {
          ALL: <BookOpen className="h-4.5 w-4.5 text-[#7A4A20]" strokeWidth={2} />,
          Nhiệt: <Flame className="h-4 w-4 text-[#C2591C]" strokeWidth={2} />,
          Khí: <Wind className="h-4 w-4 text-[#4A7E96]" strokeWidth={2} />,
          Từ: <Magnet className="h-4 w-4 text-[#8E4B26]" strokeWidth={2} />,
          'Hạt nhân': <Atom className="h-4 w-4 text-[#6A578F]" strokeWidth={2} />,
        };
        const opts: CozyFilterOption[] = PHYSICS_OPTIONS.map((opt) => ({
          value: opt.value,
          label: opt.label,
          count: filterCounts.physics[opt.value] ?? 0,
          icon: physicsIconMap[opt.value] ?? (
            <BookOpen className="h-4 w-4 text-[#7A4A20]" strokeWidth={1.9} />
          ),
        }));
        return {
          title: 'Chọn Vật lý 12',
          selectedValue: physicsFilter,
          searchPlaceholder: 'Tìm chương Vật lý 12...',
          options: opts,
          onSelect: (v) => setPhysicsFilter(v as 'ALL' | PhysicsTag),
        };
      }

      case 'memory': {
        const memoryIconMap: Record<MemoryFilter, React.ReactNode> = {
          ALL: (
            <CheckCircle2 className="h-4.5 w-4.5 text-[#7A4A20]" strokeWidth={2} />
          ),
          NEW: <Sparkles className="h-4 w-4 text-[#B87B1F]" strokeWidth={2} />,
          LEARNING: <RefreshCw className="h-4 w-4 text-[#C26C24]" strokeWidth={2} />,
          REVIEW: (
            <CheckCircle2 className="h-4 w-4 text-[#4B7534]" strokeWidth={2} />
          ),
          LEECH: (
            <AlertTriangle className="h-4 w-4 text-[#B03D2B]" strokeWidth={2} />
          ),
          SUSPENDED: <EyeOff className="h-4 w-4 text-[#8A6238]" strokeWidth={2} />,
        };
        const opts: CozyFilterOption[] = MEMORY_OPTIONS.map((opt) => ({
          value: opt.value,
          label: opt.label,
          count: filterCounts.memory[opt.value] ?? 0,
          icon: memoryIconMap[opt.value],
        }));
        return {
          title: 'Chọn Trạng thái',
          selectedValue: memoryFilter,
          searchPlaceholder: 'Tìm trạng thái...',
          options: opts,
          onSelect: (v) => setMemoryFilter(v as MemoryFilter),
        };
      }
    }
  }, [
    activeFilterSheet,
    topicOptions,
    topicFilter,
    confusionClusters,
    totalItemsWithConfusion,
    confusionFilter,
    availableCefrOptions,
    cefrFilter,
    groupFilter,
    physicsFilter,
    memoryFilter,
    filterCounts,
  ]);

  return (
    <div className="space-y-3.5 pb-6 sm:space-y-4">
      {/* Header + Antique Library Spines Cluster + Compact Import & Bundle Export Actions */}
      <div className="flex flex-wrap items-end justify-between gap-2.5 sm:gap-3">
        <div className="flex items-end gap-3.5">
          <div>
            <h1 className="pixel-hero-title text-2xl tracking-wide sm:text-3xl">
              Kho từ
            </h1>
            <p className="mt-0.5 text-xs text-[#C9B093] sm:text-sm">
              <span className="font-mono font-semibold text-[#F6E8D5] tabular-nums">
                {filtered.length}
              </span>
              /{visibleBaseLexicon.length} từ · {activeTopicCount} chủ đề
              {isFilteredLevelMode && (
                <span className="ml-1.5 font-mono text-[11px] text-[#E4B476] sm:text-xs">
                  · {levelMeta.displayName}
                </span>
              )}
            </p>
          </div>
          <VintageBookSpinesCluster className="hidden h-14 w-24 shrink-0 text-[#DFB278]/58 sm:block" />
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            disabled={isExportingBundle || lexicon.length === 0}
            onClick={() => void handleExportBundleClick()}
            className="pixel-btn-wood shrink-0 px-2.5 py-1.5 text-xs whitespace-nowrap disabled:opacity-50 sm:px-3.5 sm:py-2"
          >
            <Package className="h-3.5 w-3.5 text-[#F8C958]" />
            <span>Xuất gói</span>
          </button>

          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            className="pixel-btn-gold shrink-0 px-3 py-1.5 text-xs whitespace-nowrap sm:px-4 sm:py-2"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Nhập từ</span>
          </button>
        </div>
      </div>

      {/* Gold-Foil Library Spine Divider */}
      <VintageBookplateDivider className="mx-auto hidden max-w-lg text-[#D8A86C]/48 sm:block" />

      {/* Feedback Banner after Import */}
      {importBanner && (
        <div className="ds-card animate-glass-enter flex items-center justify-between gap-3 px-4 py-3 text-xs font-medium text-[#2B1B12]">
          <span className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-[#2A1810] bg-[#39D353]" />
            <span>{importBanner}</span>
          </span>
          <button
            type="button"
            onClick={() => setImportBanner(null)}
            className="pixel-btn-cream shrink-0 px-2.5 py-1 text-xs"
          >
            Ẩn
          </button>
        </div>
      )}

      {/* Search & Filter Parchment Card with Perched Cat Mascot */}
      <div className="relative overflow-visible pt-[34px] sm:pt-[52px]">
        <PixelCatMascot
          variant="search"
          size={92}
          className="pointer-events-none absolute top-[-32px] right-2 z-20 drop-shadow-[0_4px_0_rgba(26,14,8,0.55)] sm:top-[-28px] sm:right-5 sm:scale-110"
        />

        <section
          aria-label="Tìm kiếm và lọc kho từ"
          className="cozy-filter-panel p-3 sm:p-4"
        >
          <div className="relative z-[2]">
            {/* Row 1: Search Input + Amber Stitched "Bộ lọc" Button */}
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-[#8C6440] sm:left-3"
                  strokeWidth={2}
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm từ, nghĩa, mã..."
                  aria-label="Tìm kiếm nhanh trong kho từ"
                  className="pixel-control h-[40px] w-full py-2 pr-2.5 pl-8.5 text-[12.5px] font-medium placeholder:text-[#8E6F4E] sm:h-[42px] sm:pr-3 sm:pl-9 sm:text-[13.5px]"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
                aria-label={`Bộ lọc${activeFilterCount > 0 ? ` (${activeFilterCount} đang bật)` : ''}`}
                className="pixel-btn-gold h-[40px] shrink-0 gap-1.5 px-3 text-[12.5px] whitespace-nowrap sm:h-[42px] sm:px-3.5 sm:text-[13px]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#2C1A0E]" strokeWidth={2.3} />
                <span>Bộ lọc</span>
                {activeFilterCount > 0 && (
                  <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[2px] border border-[#2A1810] bg-[#5C2E12] px-1 font-mono text-[10px] font-bold text-[#FFF5E2] tabular-nums">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>

            {/* Smoothly Collapsible 2×3 Filter Grid + Vintage B1 Checkbox */}
            <div
              className="cozy-collapse-grid"
              data-open={showFilters ? 'true' : 'false'}
              aria-hidden={!showFilters}
            >
              <div
                className={`cozy-collapse-inner transition-[visibility] duration-200 ${
                  showFilters ? 'visible' : 'invisible pointer-events-none'
                }`}
              >
                <div className="space-y-2.5 pt-2.5 sm:space-y-3 sm:pt-3">
                  <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                    {/* 1. Chủ đề */}
                    <button
                      type="button"
                      aria-label="Lọc theo Chủ đề"
                      aria-haspopup="dialog"
                      aria-expanded={activeFilterSheet === 'topic'}
                      tabIndex={showFilters ? undefined : -1}
                      onClick={() => setActiveFilterSheet('topic')}
                      className={`pixel-control flex h-[38px] w-full min-w-0 items-center gap-1.5 px-2 text-left text-[11px] font-semibold tracking-[-0.015em] active:translate-y-[1px] sm:h-[40px] sm:gap-2 sm:px-2.5 sm:text-[12.5px] sm:tracking-normal ${
                        topicFilter !== 'ALL'
                          ? '!border-[#8A531E] !bg-[#FBE9B7]'
                          : 'hover:!border-[#8A531E] hover:!bg-[#FFFDF7]'
                      }`}
                    >
                      <Layers
                        className="h-3.5 w-3.5 shrink-0 text-[#8E653F]"
                        strokeWidth={1.9}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {topicTriggerLabel}
                      </span>
                      <ChevronDown className="h-3 w-3 shrink-0 text-[#8E653F] sm:h-3.5 sm:w-3.5" />
                    </button>

                    {/* 2. Cụm dễ nhầm */}
                    <button
                      type="button"
                      aria-label="Lọc theo Cụm dễ nhầm"
                      aria-haspopup="dialog"
                      aria-expanded={activeFilterSheet === 'confusion'}
                      tabIndex={showFilters ? undefined : -1}
                      onClick={() => setActiveFilterSheet('confusion')}
                      className={`pixel-control flex h-[38px] w-full min-w-0 items-center gap-1.5 px-2 text-left text-[11px] font-semibold tracking-[-0.015em] active:translate-y-[1px] sm:h-[40px] sm:gap-2 sm:px-2.5 sm:text-[12.5px] sm:tracking-normal ${
                        confusionFilter !== 'ALL'
                          ? '!border-[#8A531E] !bg-[#FBE9B7]'
                          : 'hover:!border-[#8A531E] hover:!bg-[#FFFDF7]'
                      }`}
                    >
                      <Puzzle
                        className="h-3.5 w-3.5 shrink-0 text-[#8E653F]"
                        strokeWidth={1.9}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {confusionTriggerLabel}
                      </span>
                      <ChevronDown className="h-3 w-3 shrink-0 text-[#8E653F] sm:h-3.5 sm:w-3.5" />
                    </button>

                    {/* 3. CEFR */}
                    <button
                      type="button"
                      aria-label="Lọc theo trình độ CEFR"
                      aria-haspopup="dialog"
                      aria-expanded={activeFilterSheet === 'cefr'}
                      tabIndex={showFilters ? undefined : -1}
                      onClick={() => setActiveFilterSheet('cefr')}
                      className={`pixel-control flex h-[38px] w-full min-w-0 items-center gap-1.5 px-2 text-left text-[11px] font-semibold tracking-[-0.015em] active:translate-y-[1px] sm:h-[40px] sm:gap-2 sm:px-2.5 sm:text-[12.5px] sm:tracking-normal ${
                        cefrFilter !== 'ALL'
                          ? '!border-[#8A531E] !bg-[#FBE9B7]'
                          : 'hover:!border-[#8A531E] hover:!bg-[#FFFDF7]'
                      }`}
                    >
                      <Award
                        className="h-3.5 w-3.5 shrink-0 text-[#8E653F]"
                        strokeWidth={1.9}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {cefrTriggerLabel}
                      </span>
                      <ChevronDown className="h-3 w-3 shrink-0 text-[#8E653F] sm:h-3.5 sm:w-3.5" />
                    </button>

                    {/* 4. Nhóm từ */}
                    <button
                      type="button"
                      aria-label="Lọc theo Nhóm từ"
                      aria-haspopup="dialog"
                      aria-expanded={activeFilterSheet === 'group'}
                      tabIndex={showFilters ? undefined : -1}
                      onClick={() => setActiveFilterSheet('group')}
                      className={`pixel-control flex h-[38px] w-full min-w-0 items-center gap-1.5 px-2 text-left text-[11px] font-semibold tracking-[-0.015em] active:translate-y-[1px] sm:h-[40px] sm:gap-2 sm:px-2.5 sm:text-[12.5px] sm:tracking-normal ${
                        groupFilter !== 'ALL'
                          ? '!border-[#8A531E] !bg-[#FBE9B7]'
                          : 'hover:!border-[#8A531E] hover:!bg-[#FFFDF7]'
                      }`}
                    >
                      <Tag
                        className="h-3.5 w-3.5 shrink-0 text-[#8E653F]"
                        strokeWidth={1.9}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {groupTriggerLabel}
                      </span>
                      <ChevronDown className="h-3 w-3 shrink-0 text-[#8E653F] sm:h-3.5 sm:w-3.5" />
                    </button>

                    {/* 5. Vật lý 12 */}
                    <button
                      type="button"
                      aria-label="Lọc theo chương Vật lý 12"
                      aria-haspopup="dialog"
                      aria-expanded={activeFilterSheet === 'physics'}
                      tabIndex={showFilters ? undefined : -1}
                      onClick={() => setActiveFilterSheet('physics')}
                      className={`pixel-control flex h-[38px] w-full min-w-0 items-center gap-1.5 px-2 text-left text-[11px] font-semibold tracking-[-0.015em] active:translate-y-[1px] sm:h-[40px] sm:gap-2 sm:px-2.5 sm:text-[12.5px] sm:tracking-normal ${
                        physicsFilter !== 'ALL'
                          ? '!border-[#8A531E] !bg-[#FBE9B7]'
                          : 'hover:!border-[#8A531E] hover:!bg-[#FFFDF7]'
                      }`}
                    >
                      <BookOpen
                        className="h-3.5 w-3.5 shrink-0 text-[#8E653F]"
                        strokeWidth={1.9}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {physicsTriggerLabel}
                      </span>
                      <ChevronDown className="h-3 w-3 shrink-0 text-[#8E653F] sm:h-3.5 sm:w-3.5" />
                    </button>

                    {/* 6. Trạng thái */}
                    <button
                      type="button"
                      aria-label="Lọc theo Trạng thái trí nhớ và Leech"
                      aria-haspopup="dialog"
                      aria-expanded={activeFilterSheet === 'memory'}
                      tabIndex={showFilters ? undefined : -1}
                      onClick={() => setActiveFilterSheet('memory')}
                      className={`pixel-control flex h-[38px] w-full min-w-0 items-center gap-1.5 px-2 text-left text-[11px] font-semibold tracking-[-0.015em] active:translate-y-[1px] sm:h-[40px] sm:gap-2 sm:px-2.5 sm:text-[12.5px] sm:tracking-normal ${
                        memoryFilter !== 'ALL'
                          ? '!border-[#8A531E] !bg-[#FBE9B7]'
                          : 'hover:!border-[#8A531E] hover:!bg-[#FFFDF7]'
                      }`}
                    >
                      <CheckCircle2
                        className="h-3.5 w-3.5 shrink-0 text-[#8E653F]"
                        strokeWidth={1.9}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {memoryTriggerLabel}
                      </span>
                      <ChevronDown className="h-3 w-3 shrink-0 text-[#8E653F] sm:h-3.5 sm:w-3.5" />
                    </button>
                  </div>

                  {/* Bottom Row: Pixel Square B1 Lookup Checkbox + Optional Reset */}
                  {((isFilteredLevelMode && skippedCount > 0) || hasActiveFilters) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      {isFilteredLevelMode && skippedCount > 0 ? (
                        <label className="group inline-flex cursor-pointer items-center gap-2.5 text-[13px] font-semibold text-[#3B2414] select-none">
                          <input
                            type="checkbox"
                            checked={showLowerLevelsForLookup}
                            tabIndex={showFilters ? undefined : -1}
                            onChange={(e) =>
                              setShowLowerLevelsForLookup(e.target.checked)
                            }
                            className="peer sr-only"
                          />
                          <span
                            className={`flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-[3px] border-2 transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#C97A22] ${
                              showLowerLevelsForLookup
                                ? 'border-[#2A1810] bg-gradient-to-b from-[#F8C958] to-[#D98A28] text-[#2C1A0E] shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_2px_0_#6B3912]'
                                : 'border-[#8C6D49] bg-[#FDF9F0] text-transparent shadow-[inset_0_2px_0_rgba(110,80,50,0.14)] group-hover:border-[#2A1810]'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" strokeWidth={3.2} />
                          </span>
                          <span>
                            Hiện cả {levelMeta.skippedLabel} để tra cứu (
                            {skippedCount.toLocaleString('vi-VN')} từ)
                          </span>
                        </label>
                      ) : (
                        <span />
                      )}

                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={handleResetFilters}
                          tabIndex={showFilters ? undefined : -1}
                          className="pixel-btn-cream shrink-0 gap-1 px-2.5 py-1 text-[11.5px]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Đặt lại</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Standalone Library Index Card List */}
      {paginated.length === 0 ? (
        <div className="cozy-dash-card p-10 text-center">
          <div className="relative z-[2]">
            <p className="text-sm font-semibold text-[#3A2313]">
              Không có mục từ nào khớp với bộ lọc hiện tại.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="pixel-btn-gold mt-3.5 px-4 py-2 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Đặt lại toàn bộ bộ lọc</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-col gap-3">
            {paginated.map((item) => {
              const state = statesMap[item.item_id];
              const isSuspended = Boolean(state?.suspended);
              const hasMnemonic = Boolean(
                state?.customMnemonic?.trim() || state?.mnemonic?.trim(),
              );
              const isLookupOnly =
                isFilteredLevelMode && !isItemInLevelMode(item, studyLevelMode);
              return (
                <article
                  key={item.item_id}
                  className={`cozy-index-card flex items-center justify-between gap-2.5 py-3 pr-3.5 pl-4.5 sm:gap-3 sm:py-3.5 sm:pr-4 sm:pl-5 ${
                    isSuspended ? 'opacity-70' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveDetailId(item.item_id)}
                    className="relative z-[2] min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9822B]/50 focus-visible:rounded-[3px]"
                  >
                    {/* Row 1: Pixel ID badge + CEFR badge + optional AI badge */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="pixel-badge !bg-[#EFE3CC] font-mono text-[11px] font-bold !text-[#4A2E18] tabular-nums">
                        {item.item_id}
                      </span>
                      <span className="pixel-badge !bg-[#FBE9B7] text-[11px] font-extrabold !text-[#2C1A0E]">
                        {item.cefr}
                      </span>
                      {item.isCustom && (
                        <span className="pixel-badge !bg-[#F8D07A] text-[10px] font-extrabold !text-[#2C1A0E]">
                          Từ AI
                        </span>
                      )}
                      {item.ipa && (
                        <span className="hidden font-mono text-[11.5px] text-[#7A593C] sm:inline">
                          {item.ipa}
                        </span>
                      )}
                    </div>

                    {/* Row 2: Bold English term */}
                    <p className="mt-1.5 truncate text-[17px] font-bold leading-snug tracking-[-0.01em] text-[#2B1B12] sm:text-[18px]">
                      {item.term}
                    </p>

                    {/* Row 3: Compact metadata line */}
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] font-medium text-[#7C5B3E]">
                      <span>
                        {item.pos} • {item.cd}
                      </span>
                      {isLookupOnly && (
                        <span className="text-[#8E653F]">• Chỉ tra cứu</span>
                      )}
                      {hasMnemonic && (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-[#9E4F19]">
                          <BookMarked className="h-3 w-3" />
                          <span>Mẹo</span>
                        </span>
                      )}
                      {state?.is_leech && (
                        <span className="font-semibold text-[#A63A2B]">
                          • Hay quên ({state.lapses})
                        </span>
                      )}
                      {isSuspended && (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-[#8A5A20]">
                          <EyeOff className="h-3 w-3" />
                          <span>Bỏ qua</span>
                        </span>
                      )}
                    </div>

                    {/* Row 4: Vietnamese meaning */}
                    <p className="mt-0.5 truncate text-[14px] font-medium text-[#3A2618] sm:text-[14.5px]">
                      {item.meaning_vi_core}
                    </p>
                  </button>

                  {/* Right Column: Honey-Gold Stitched AI Pill + Desktop FSRS readout */}
                  <div className="relative z-[2] flex shrink-0 items-center gap-2.5 sm:gap-3.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        dispatchAiLookup({
                          text: item.term,
                          contextSentence:
                            item.ex1 || item.ex2 || item.meaning_vi_core,
                          mode: 'quick',
                        });
                      }}
                      aria-label={`Hỏi AI về ${item.term}`}
                      className="pixel-btn-gold gap-1 px-3 py-1.5 text-[13px] whitespace-nowrap"
                    >
                      <Sparkles
                        className="h-3.5 w-3.5 text-[#2C1A0E]"
                        strokeWidth={2.3}
                      />
                      <span>AI</span>
                    </button>

                    <div className="hidden min-w-[66px] text-right font-mono text-xs tabular-nums sm:block">
                      <p className="font-bold text-[#3A2313]">
                        {state?.state ?? 'NEW'}
                      </p>
                      <p className="text-[11px] text-[#7A593C]">
                        S={state ? state.stability.toFixed(1) : '0.0'}d
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Matching Parchment Pagination Bar */}
          <div className="ds-card flex flex-col gap-2.5 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <span className="text-center font-mono font-semibold text-[#5A3D25] tabular-nums sm:text-left">
              Hiển thị {startIndex}–{endIndex} / {filtered.length} mục · Trang{' '}
              {page}/{totalPages}
            </span>

            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Trang trước"
                className="pixel-btn-cream px-3.5 py-1.5 text-xs whitespace-nowrap disabled:opacity-45"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Trước</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Trang sau"
                className="pixel-btn-cream px-3.5 py-1.5 text-xs whitespace-nowrap disabled:opacity-45"
              >
                <span>Sau</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Cozy Lo-fi Filter Bottom Sheet Picker */}
      <CozyFilterSheet
        isOpen={Boolean(activeSheetConfig)}
        title={activeSheetConfig?.title ?? ''}
        options={activeSheetConfig?.options ?? []}
        selectedValue={activeSheetConfig?.selectedValue ?? 'ALL'}
        searchPlaceholder={activeSheetConfig?.searchPlaceholder}
        onSelect={(val) => activeSheetConfig?.onSelect(val)}
        onClose={() => setActiveFilterSheet(null)}
      />

      {/* Multi-file Import Modal */}
      <ImportModal
        isOpen={isImportOpen}
        existingCount={lexicon.length}
        onClose={() => setIsImportOpen(false)}
        onImportReplace={handleCommitReplace}
        onImportMerge={handleCommitMerge}
      />

      {/* 6-Column Item Detail + Personal Mnemonic + Suspend Modal */}
      <ItemDetailModal
        item={activeDetailItem}
        state={
          activeDetailItem ? statesMap[activeDetailItem.item_id] : undefined
        }
        lexiconById={lexiconById}
        onClose={() => setActiveDetailId(null)}
        onSelectPeer={(peerId) => setActiveDetailId(peerId)}
        onSaveMeta={onSaveItemMeta}
      />
    </div>
  );
}
