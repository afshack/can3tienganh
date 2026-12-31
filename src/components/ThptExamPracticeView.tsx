import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  CloudUpload,
  Copy,
  Download,
  FileJson,
  Filter,
  ListChecks,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_SAMPLE_EXAM_ID,
  deleteUserExamSet,
  exportExamSetsToFile,
  getExamJsonTemplate,
  getLastCloudExamError,
  loadAllExamSets,
  loadExamRecords,
  loadUserExamSets,
  publishExamSetsToCloud,
  saveExamAttemptRecord,
  saveImportedExamSets,
  validateAndParseExamJson,
} from '../engine/thptExamStorage';
import type {
  ThptExamAnswerOption,
  ThptExamPassage,
  ThptExamPassageType,
  ThptExamQuestion,
  ThptExamRecord,
  ThptExamSet,
  ThptExamVocabRef,
} from '../types/thptExam';

export interface VocabFsrsLookupResult {
  cardId: string;
  status: 'NEW' | 'IN_FSRS';
}

export interface ThptExamPracticeViewProps {
  lookupVocabFsrsStatus?: (
    term: string,
    stt?: number,
  ) => VocabFsrsLookupResult | null;
  onAddWordsToFsrs?: (cardIds: string[]) => Promise<number> | number;
}

type ScreenMode = 'lobby' | 'runner' | 'review';
type ExamPlayMode = 'real_exam' | 'by_passage';
type ReviewFilter = 'all' | 'wrong';

const OPTION_KEYS: readonly ThptExamAnswerOption[] = ['A', 'B', 'C', 'D'];

const PASSAGE_TYPE_META: Record<
  ThptExamPassageType,
  { short: string; label: string; tabPrefix: string }
> = {
  advertisement: {
    short: 'QC/TB',
    label: 'Quảng cáo/Thông báo',
    tabPrefix: 'Quảng cáo/Thông báo',
  },
  leaflet: {
    short: 'Tờ rơi',
    label: 'Tờ rơi',
    tabPrefix: 'Tờ rơi',
  },
  gap_clause: {
    short: 'Mệnh đề',
    label: 'Điền mệnh đề',
    tabPrefix: 'Điền mệnh đề',
  },
};

const PASSAGE_TYPE_ORDER: readonly ThptExamPassageType[] = [
  'advertisement',
  'leaflet',
  'gap_clause',
];

interface FlattenedQuestion {
  passage: ThptExamPassage;
  passageIndex: number;
  question: ThptExamQuestion;
}

function formatDuration(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

function formatScore10(score: number): string {
  const rounded = Math.round(score * 100) / 100;
  return Number.isInteger(rounded)
    ? `${rounded}`
    : rounded.toFixed(2).replace(/0$/, '');
}

function flattenExamQuestions(exam: ThptExamSet): FlattenedQuestion[] {
  const list: FlattenedQuestion[] = [];
  exam.passages.forEach((passage, passageIndex) => {
    passage.questions.forEach((question) => {
      list.push({ passage, passageIndex, question });
    });
  });
  return list;
}

function countByPassageType(
  exam: ThptExamSet,
): Record<ThptExamPassageType, number> {
  const counts: Record<ThptExamPassageType, number> = {
    advertisement: 0,
    leaflet: 0,
    gap_clause: 0,
  };
  for (const passage of exam.passages) {
    counts[passage.type] += passage.questions.length;
  }
  return counts;
}

function truncatePreview(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function fallbackCopyText(text: string): boolean {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    area.style.pointerEvents = 'none';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function ThptExamPracticeView({
  lookupVocabFsrsStatus,
  onAddWordsToFsrs,
}: ThptExamPracticeViewProps = {}) {
  const [screen, setScreen] = useState<ScreenMode>('lobby');
  const [examSets, setExamSets] = useState<ThptExamSet[]>([]);
  const [userSetIds, setUserSetIds] = useState<Set<string>>(() => new Set());
  const [records, setRecords] = useState<Record<string, ThptExamRecord>>({});
  const [isLoadingSets, setIsLoadingSets] = useState<boolean>(true);

  // Lobby toast / delete confirmation
  const [banner, setBanner] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [isRefreshingCloud, setIsRefreshingCloud] = useState<boolean>(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const libraryReqSeqRef = useRef<number>(0);

  // Import JSON Modal
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [rawJsonInput, setRawJsonInput] = useState<string>('');
  const [importError, setImportError] = useState<string | null>(null);
  const [parsedPreviewSets, setParsedPreviewSets] = useState<ThptExamSet[] | null>(
    null,
  );
  const [copiedTemplate, setCopiedTemplate] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Runner state
  const [activeExam, setActiveExam] = useState<ThptExamSet | null>(null);
  const [playMode, setPlayMode] = useState<ExamPlayMode>('real_exam');
  const [activePassageIdx, setActivePassageIdx] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<number, ThptExamAnswerOption>>({});
  const [gradedPassageIds, setGradedPassageIds] = useState<Record<string, boolean>>(
    {},
  );
  const [isExamSubmitted, setIsExamSubmitted] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [highlightedQNum, setHighlightedQNum] = useState<number | null>(null);
  const [pendingSubmitConfirm, setPendingSubmitConfirm] = useState<boolean>(false);

  // Review state
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [lastSavedRecord, setLastSavedRecord] = useState<ThptExamRecord | null>(
    null,
  );
  const [justAddedCardIds, setJustAddedCardIds] = useState<Record<string, boolean>>(
    {},
  );
  const [addingCardIds, setAddingCardIds] = useState<Record<string, boolean>>({});
  const [isBulkAdding, setIsBulkAdding] = useState<boolean>(false);
  const [bulkAddMessage, setBulkAddMessage] = useState<string | null>(null);
  const attemptRecordedRef = useRef<boolean>(false);
  const highlightTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const showBanner = useCallback(
    (type: 'success' | 'info' | 'error', text: string) => {
      setBanner({ type, text });
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      bannerTimerRef.current = window.setTimeout(() => {
        setBanner(null);
      }, 4200);
    },
    [],
  );

  const refreshLibrary = useCallback(async (opts?: { manual?: boolean }) => {
    const reqId = libraryReqSeqRef.current + 1;
    libraryReqSeqRef.current = reqId;
    if (opts?.manual) {
      setIsRefreshingCloud(true);
    }
    setIsLoadingSets(true);
    setCloudError(null);
    try {
      const all = await loadAllExamSets();
      if (libraryReqSeqRef.current !== reqId) return null;
      const errMsg = getLastCloudExamError();
      const userSets = loadUserExamSets();
      const savedRecords = loadExamRecords();
      setExamSets(all);
      setUserSetIds(new Set(userSets.map((s) => s.id)));
      setRecords(savedRecords);
      setCloudError(errMsg);
      return { sets: all, error: errMsg };
    } catch (err) {
      if (libraryReqSeqRef.current !== reqId) return null;
      const errMsg =
        err instanceof Error
          ? err.message
          : 'Không thể tải danh sách đề từ kho chung.';
      setCloudError(errMsg);
      return { sets: [], error: errMsg };
    } finally {
      if (libraryReqSeqRef.current === reqId) {
        setIsLoadingSets(false);
        setIsRefreshingCloud(false);
      }
    }
  }, []);

  const handleManualRefreshCloud = async () => {
    if (isRefreshingCloud) return;
    const outcome = await refreshLibrary({ manual: true });
    if (!outcome) return;
    if (outcome.error) {
      showBanner('error', outcome.error);
    } else {
      const realCount = outcome.sets.filter(
        (s) => s.id !== DEFAULT_SAMPLE_EXAM_ID,
      ).length;
      showBanner(
        'info',
        realCount > 0
          ? `Đã làm mới kho chung (${realCount} đề thi).`
          : 'Kho chung hiện chưa có đề thi nào.',
      );
    }
  };

  useEffect(() => {
    void refreshLibrary();
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
    };
  }, [refreshLibrary]);

  // Timer while actively taking an exam
  useEffect(() => {
    if (screen !== 'runner' || !activeExam || isExamSubmitted) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen, activeExam, isExamSubmitted]);

  // Escape closes import modal cleanly without affecting other listeners
  useEffect(() => {
    if (!isImportOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsImportOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isImportOpen]);

  const activeQuestions = useMemo(
    () => (activeExam ? flattenExamQuestions(activeExam) : []),
    [activeExam],
  );

  const answeredCount = useMemo(() => {
    let count = 0;
    for (const item of activeQuestions) {
      if (answers[item.question.number]) count += 1;
    }
    return count;
  }, [activeQuestions, answers]);

  const activePassage = activeExam?.passages[activePassageIdx] ?? null;

  const isCurrentPassageGraded = useMemo(() => {
    if (!activePassage) return false;
    return isExamSubmitted || Boolean(gradedPassageIds[activePassage.id]);
  }, [activePassage, gradedPassageIds, isExamSubmitted]);

  const allPassagesGraded = useMemo(() => {
    if (!activeExam) return false;
    return activeExam.passages.every((p) => Boolean(gradedPassageIds[p.id]));
  }, [activeExam, gradedPassageIds]);

  const handleStartExam = (exam: ThptExamSet, mode: ExamPlayMode) => {
    setActiveExam(exam);
    setPlayMode(mode);
    setActivePassageIdx(0);
    setAnswers({});
    setGradedPassageIds({});
    setIsExamSubmitted(false);
    setElapsedSec(0);
    setHighlightedQNum(null);
    setPendingSubmitConfirm(false);
    setReviewFilter('all');
    setLastSavedRecord(null);
    setJustAddedCardIds({});
    setAddingCardIds({});
    setIsBulkAdding(false);
    setBulkAddMessage(null);
    attemptRecordedRef.current = false;
    setScreen('runner');
  };

  const handleBackToLobby = () => {
    setScreen('lobby');
    setPendingSubmitConfirm(false);
    setHighlightedQNum(null);
    setBulkAddMessage(null);
    void refreshLibrary();
  };

  const handleAddSingleWordToFsrs = async (cardId: string) => {
    if (!onAddWordsToFsrs || justAddedCardIds[cardId] || addingCardIds[cardId]) {
      return;
    }
    setAddingCardIds((prev) => ({ ...prev, [cardId]: true }));
    try {
      await onAddWordsToFsrs([cardId]);
      setJustAddedCardIds((prev) => ({ ...prev, [cardId]: true }));
    } finally {
      setAddingCardIds((prev) => {
        const next = { ...prev };
        delete next[cardId];
        return next;
      });
    }
  };

  const renderVocabRefTags = (vocabRefs?: ThptExamVocabRef[]): ReactNode => {
    if (!vocabRefs || vocabRefs.length === 0) return null;
    return (
      <div className="flex flex-wrap gap-1.5">
        {vocabRefs.map((ref, idx) => {
          const lookup = lookupVocabFsrsStatus
            ? lookupVocabFsrsStatus(ref.term, ref.stt)
            : null;
          const isJustAdded = lookup
            ? Boolean(justAddedCardIds[lookup.cardId])
            : false;
          const isBusy = lookup
            ? Boolean(addingCardIds[lookup.cardId])
            : false;

          return (
            <span
              key={`${ref.term}-${idx}`}
              className="pixel-subcard inline-flex flex-wrap items-center gap-1.5 px-2 py-1 text-[11px] text-[#3B2414]"
            >
              {ref.stt !== undefined && (
                <span className="font-mono font-bold text-[#8F4817]">
                  #{ref.stt}
                </span>
              )}
              <span className="font-bold">{ref.term}</span>
              {ref.level && (
                <span className="rounded-[2px] border border-[#8A531E]/60 bg-[#EED9B3] px-1 py-0.2 font-mono text-[10px] font-bold text-[#5E350F]">
                  {ref.level}
                </span>
              )}
              {ref.note && (
                <span className="text-[#6E5038]">— {ref.note}</span>
              )}

              {lookup && onAddWordsToFsrs && lookup.status === 'NEW' && !isJustAdded && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleAddSingleWordToFsrs(lookup.cardId)}
                  className="pixel-btn-gold ml-0.5 !gap-0 !px-1.5 !py-0.5 font-mono text-[10px] !shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_2px_0_#6B3912] disabled:opacity-55"
                >
                  {isBusy ? 'Đang thêm...' : '+ FSRS'}
                </button>
              )}

              {lookup && isJustAdded && (
                <span className="pixel-badge ml-0.5 !border-[#355A2B] !bg-[#DCEBD8] !px-1.5 !py-0.5 font-mono !text-[10px] !text-[#1F3A18]">
                  ✓ Đã đưa FSRS
                </span>
              )}

              {lookup && lookup.status === 'IN_FSRS' && !isJustAdded && (
                <span className="pixel-badge ml-0.5 !border-[#4F6E2A] !bg-[#EAEEDF] !px-1.5 !py-0.5 font-mono !text-[10px] !text-[#334C17]">
                  ✓ Đang ôn FSRS
                </span>
              )}
            </span>
          );
        })}
      </div>
    );
  };

  const handleSelectOption = (
    questionNumber: number,
    option: ThptExamAnswerOption,
    locked: boolean,
  ) => {
    if (locked) return;
    setAnswers((prev) => ({
      ...prev,
      [questionNumber]: option,
    }));
    setPendingSubmitConfirm(false);
  };

  const handleJumpToQuestion = (questionNumber: number) => {
    const el = document.getElementById(`thpt-q-${questionNumber}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setHighlightedQNum(questionNumber);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedQNum((curr) => (curr === questionNumber ? null : curr));
    }, 1600);
  };

  const finalizeAndOpenReview = (exam: ThptExamSet) => {
    const allItems = flattenExamQuestions(exam);
    let correctCount = 0;
    const wrongNumbers: number[] = [];

    for (const item of allItems) {
      const picked = answers[item.question.number];
      if (picked === item.question.answer) {
        correctCount += 1;
      } else {
        wrongNumbers.push(item.question.number);
      }
    }

    const gradedMap: Record<string, boolean> = {};
    for (const p of exam.passages) {
      gradedMap[p.id] = true;
    }
    setGradedPassageIds(gradedMap);
    setIsExamSubmitted(true);
    setPendingSubmitConfirm(false);

    if (!attemptRecordedRef.current) {
      attemptRecordedRef.current = true;
      const saved = saveExamAttemptRecord({
        examId: exam.id,
        correctCount,
        totalQuestions: allItems.length,
        durationSec: elapsedSec,
        wrongQuestionNumbers: wrongNumbers,
      });
      setLastSavedRecord(saved);
      setRecords((prev) => ({ ...prev, [exam.id]: saved }));
    }

    setReviewFilter('all');
    setScreen('review');
  };

  const handleClickSubmitRealExam = () => {
    if (!activeExam) return;
    const remaining = activeQuestions.length - answeredCount;
    if (remaining > 0 && !pendingSubmitConfirm) {
      setPendingSubmitConfirm(true);
      return;
    }
    finalizeAndOpenReview(activeExam);
  };

  const handleGradeCurrentPassage = () => {
    if (!activePassage) return;
    setGradedPassageIds((prev) => ({
      ...prev,
      [activePassage.id]: true,
    }));
  };

  // ---------------- Import / Delete JSON Helpers ----------------

  const openImportModal = (initialText = '') => {
    setRawJsonInput(initialText);
    setImportError(null);
    setParsedPreviewSets(null);
    setCopiedTemplate(false);
    setIsImportOpen(true);

    if (initialText.trim()) {
      const result = validateAndParseExamJson(initialText);
      if (result.ok) {
        setParsedPreviewSets(result.sets);
      } else {
        setImportError(result.error);
      }
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      openImportModal(text);
    } catch {
      showBanner('error', 'Không thể đọc file .json đã chọn.');
    }
  };

  const handleValidateInput = async () => {
    let textToCheck = rawJsonInput;
    if (!textToCheck.trim()) {
      try {
        if (navigator.clipboard?.readText) {
          const clipText = await navigator.clipboard.readText();
          if (clipText.trim()) {
            textToCheck = clipText;
            setRawJsonInput(clipText);
          }
        }
      } catch {
        // Clipboard read blocked — keep clear guidance below
      }
    }

    if (!textToCheck.trim()) {
      setParsedPreviewSets(null);
      setImportError(
        'Vui lòng dán nội dung JSON vào ô bên trên (Ctrl+V / Cmd+V) trước khi kiểm tra.',
      );
      return;
    }

    const result = validateAndParseExamJson(textToCheck);
    if (result.ok) {
      setImportError(null);
      setParsedPreviewSets(result.sets);
    } else {
      setParsedPreviewSets(null);
      setImportError(result.error);
    }
  };

  const handleSaveImported = async () => {
    if (!parsedPreviewSets || parsedPreviewSets.length === 0) return;
    saveImportedExamSets(parsedPreviewSets);
    const savedCount = parsedPreviewSets.length;
    setIsImportOpen(false);
    setRawJsonInput('');
    setParsedPreviewSets(null);
    setImportError(null);
    await refreshLibrary();
    showBanner('success', `Đã lưu ${savedCount} đề thi vào bộ sưu tập cá nhân.`);
  };

  const handleCopyTemplate = async () => {
    const tpl = getExamJsonTemplate();
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(tpl);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      ok = fallbackCopyText(tpl);
    }
    if (ok) {
      setCopiedTemplate(true);
      showBanner('info', 'Đã copy khung JSON mẫu vào bộ nhớ tạm.');
      window.setTimeout(() => setCopiedTemplate(false), 2200);
    } else {
      setRawJsonInput(tpl);
      setImportError(null);
      setParsedPreviewSets(null);
      showBanner(
        'info',
        'Trình duyệt chặn copy tự động — đã điền sẵn khung JSON mẫu vào ô nhập.',
      );
    }
  };

  const realExamCount = useMemo(
    () => examSets.filter((s) => s.id !== DEFAULT_SAMPLE_EXAM_ID).length,
    [examSets],
  );

  const handleExportExamSets = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const count = await exportExamSetsToFile();
      if (count > 0) {
        showBanner('success', `Đã xuất ${count} đề thi ra file thpt_exam_sets.json.`);
      } else {
        showBanner('info', 'Chưa có đề thật nào để xuất file JSON.');
      }
    } catch {
      showBanner('error', 'Không thể xuất file thpt_exam_sets.json lúc này.');
    } finally {
      setIsExporting(false);
    }
  };

  const handlePublishToCloud = async () => {
    if (isPublishing || realExamCount === 0) return;
    setIsPublishing(true);
    try {
      const result = await publishExamSetsToCloud(examSets);
      showBanner(
        'success',
        `Đã đẩy ${result.count} đề thi lên kho chung Firebase.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Không thể đẩy đề thi lên kho chung lúc này.';
      showBanner('error', msg);
    } finally {
      setIsPublishing(false);
    }
  };

  const handleConfirmDeleteSet = async (examId: string) => {
    const deleted = deleteUserExamSet(examId);
    setConfirmDeleteId(null);
    if (deleted) {
      await refreshLibrary();
      showBanner('info', 'Đã xóa đề thi tự nạp khỏi trình duyệt.');
    }
  };

  // ---------------- Passage Rendering With Interactive Blanks ----------------

  const renderPassageContent = (
    passage: ThptExamPassage,
    isGraded: boolean,
  ): ReactNode => {
    const questionByNum = new Map<number, ThptExamQuestion>();
    for (const q of passage.questions) {
      questionByNum.set(q.number, q);
    }

    const pattern = /\((\d+)\)\s*_{2,}/g;
    const nodes: ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null = pattern.exec(passage.content);

    while (match !== null) {
      if (match.index > lastIndex) {
        nodes.push(
          <span key={`txt-${lastIndex}`}>
            {passage.content.slice(lastIndex, match.index)}
          </span>,
        );
      }

      const qNum = Number.parseInt(match[1], 10);
      const question = questionByNum.get(qNum);
      const picked = answers[qNum];
      const isCorrect = question && picked === question.answer;
      const isGapClause = passage.type === 'gap_clause';
      const maxLen = isGapClause ? 44 : 26;

      let pillClass =
        'border-dashed border-[#A87F4F] bg-[#EFE0C3] text-[#6B421D] hover:bg-[#E7D0A8]';
      let displayText = '______';
      let fullTooltip = `Chỗ trống (${qNum}) — bấm để tới câu ${qNum}`;

      if (question) {
        if (isGraded) {
          if (isCorrect && picked) {
            pillClass =
              'border-[#4B6E24] bg-[#DDE9C5] text-[#1F2F0F] font-semibold';
            displayText = `✓ ${picked}. ${truncatePreview(question.options[picked], maxLen)}`;
            fullTooltip = `Câu ${qNum} đúng: ${picked}. ${question.options[picked]}`;
          } else {
            const wrongLabel = picked
              ? `${picked}: ${truncatePreview(question.options[picked], 20)}`
              : 'bỏ trống';
            pillClass =
              'border-[#A63322] bg-[#F7D7CE] text-[#5E160C] font-semibold';
            displayText = `✗ ${wrongLabel} → ${question.answer}. ${truncatePreview(question.options[question.answer], maxLen)}`;
            fullTooltip = `Câu ${qNum} sai (${wrongLabel}). Đáp án đúng: ${question.answer}. ${question.options[question.answer]}`;
          }
        } else if (picked) {
          pillClass =
            'border-[#9E5219] bg-[#F4D8A3] text-[#3B1E08] font-semibold shadow-[0_1px_3px_rgba(88,42,10,0.2)]';
          displayText = `${picked}. ${truncatePreview(question.options[picked], maxLen)}`;
          fullTooltip = `Câu ${qNum} đã chọn: ${picked}. ${question.options[picked]} — bấm để sửa`;
        }
      }

      nodes.push(
        <button
          key={`blank-${match.index}-${qNum}`}
          type="button"
          onClick={() => handleJumpToQuestion(qNum)}
          title={fullTooltip}
          className={`mx-1 my-0.5 inline-flex max-w-full cursor-pointer items-center gap-1 rounded-[3px] border-2 px-2 py-0.5 text-left align-baseline text-[13px] leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-[#C97A22] ${pillClass}`}
        >
          <span className="shrink-0 font-mono text-[11px] font-bold opacity-85">
            ({qNum})
          </span>
          <span className="break-words">{displayText}</span>
        </button>,
      );

      lastIndex = match.index + match[0].length;
      match = pattern.exec(passage.content);
    }

    if (lastIndex < passage.content.length) {
      nodes.push(
        <span key={`txt-end-${lastIndex}`}>
          {passage.content.slice(lastIndex)}
        </span>,
      );
    }

    return nodes;
  };

  // ---------------- Review Derived Stats ----------------

  const reviewStats = useMemo(() => {
    if (!activeExam) {
      return {
        total: 0,
        correct: 0,
        wrongCount: 0,
        score10: 0,
        byType: [] as {
          type: ThptExamPassageType;
          label: string;
          correct: number;
          total: number;
          pct: number;
        }[],
      };
    }

    const total = activeQuestions.length;
    let correct = 0;
    const typeTotals: Record<
      ThptExamPassageType,
      { correct: number; total: number }
    > = {
      advertisement: { correct: 0, total: 0 },
      leaflet: { correct: 0, total: 0 },
      gap_clause: { correct: 0, total: 0 },
    };

    for (const item of activeQuestions) {
      const picked = answers[item.question.number];
      const hit = picked === item.question.answer;
      typeTotals[item.passage.type].total += 1;
      if (hit) {
        correct += 1;
        typeTotals[item.passage.type].correct += 1;
      }
    }

    const byType = PASSAGE_TYPE_ORDER.filter(
      (type) => typeTotals[type].total > 0,
    ).map((type) => {
      const stats = typeTotals[type];
      return {
        type,
        label: PASSAGE_TYPE_META[type].label,
        correct: stats.correct,
        total: stats.total,
        pct: Math.round((stats.correct / stats.total) * 100),
      };
    });

    return {
      total,
      correct,
      wrongCount: total - correct,
      score10: total > 0 ? Math.round((correct / total) * 1000) / 100 : 0,
      byType,
    };
  }, [activeExam, activeQuestions, answers]);

  const filteredReviewItems = useMemo(() => {
    if (reviewFilter === 'all') return activeQuestions;
    return activeQuestions.filter(
      (item) => answers[item.question.number] !== item.question.answer,
    );
  }, [activeQuestions, answers, reviewFilter]);

  const wrongNewFsrsCardIds = useMemo(() => {
    if (!lookupVocabFsrsStatus || !onAddWordsToFsrs || !activeExam) {
      return [] as string[];
    }
    const ids = new Set<string>();
    for (const item of activeQuestions) {
      if (answers[item.question.number] === item.question.answer) continue;
      for (const ref of item.question.vocabRefs ?? []) {
        const lookup = lookupVocabFsrsStatus(ref.term, ref.stt);
        if (
          lookup &&
          lookup.status === 'NEW' &&
          !justAddedCardIds[lookup.cardId]
        ) {
          ids.add(lookup.cardId);
        }
      }
    }
    return Array.from(ids);
  }, [
    activeExam,
    activeQuestions,
    answers,
    justAddedCardIds,
    lookupVocabFsrsStatus,
    onAddWordsToFsrs,
  ]);

  const handleBulkAddWrongNewWords = async () => {
    if (!onAddWordsToFsrs || wrongNewFsrsCardIds.length === 0 || isBulkAdding) {
      return;
    }
    setIsBulkAdding(true);
    setBulkAddMessage(null);
    const targetIds = [...wrongNewFsrsCardIds];
    try {
      const added = await onAddWordsToFsrs(targetIds);
      setJustAddedCardIds((prev) => {
        const next = { ...prev };
        for (const id of targetIds) {
          next[id] = true;
        }
        return next;
      });
      setBulkAddMessage(
        added > 0
          ? `✓ Đã đưa ${added} từ NEW vào hàng đợi FSRS.`
          : '✓ Các từ này đã nằm trong hàng đợi FSRS.',
      );
    } finally {
      setIsBulkAdding(false);
    }
  };

  // ---------------- Shared Sub-UI: Banner & Import Modal ----------------

  const bannerNode = banner ? (
    <div
      role="status"
      className={`mb-4 flex items-center justify-between gap-3 rounded-[4px] border-2 px-4 py-2.5 text-sm font-medium shadow-[0_3px_0_rgba(42,24,16,0.28)] ${
        banner.type === 'success'
          ? 'border-[#355A2B] bg-[#DCEBD8] text-[#1F3A18]'
          : banner.type === 'error'
            ? 'border-[#8C281A] bg-[#F7DDD5] text-[#6B1D12]'
            : 'border-[#8A531E] bg-[#FBE9B7] text-[#2C1A0E]'
      }`}
    >
      <div className="flex items-center gap-2">
        {banner.type === 'success' ? (
          <CheckCircle2 className="h-4 w-4 shrink-0" />
        ) : banner.type === 'error' ? (
          <AlertCircle className="h-4 w-4 shrink-0" />
        ) : (
          <Sparkles className="h-4 w-4 shrink-0 text-[#9E4F19]" />
        )}
        <span>{banner.text}</span>
      </div>
      <button
        type="button"
        onClick={() => setBanner(null)}
        aria-label="Đóng thông báo"
        className="rounded-md p-1 opacity-70 hover:opacity-100"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  ) : null;

  const importModalNode = isImportOpen ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="thpt-import-modal-title"
      className="animate-modal-backdrop pixel-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          setIsImportOpen(false);
        }
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="pixel-modal animate-sheet-up max-h-[90vh] w-full max-w-2xl overflow-y-auto p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3
              id="thpt-import-modal-title"
              className="font-vintage text-xl font-bold text-[#2C1A0E]"
            >
              Nạp đề THPT từ JSON
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#6E5038]">
              Dán 1 đề hoặc mảng nhiều đề (hỗ trợ tự bóc khối{' '}
              <code className="rounded-[2px] border border-[#C4A173] bg-[#E5D3B3] px-1 py-0.5 font-mono text-[11px] text-[#462E1D]">
                ```json ... ```
              </code>
              ). Dữ liệu được lưu riêng trong trình duyệt.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsImportOpen(false)}
            aria-label="Đóng cửa sổ nạp đề"
            className="pixel-btn-cream h-8.5 w-8.5 shrink-0 p-0 text-[#462E1D]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyTemplate}
            className="pixel-btn-cream px-3 py-1.5 text-xs"
          >
            {copiedTemplate ? (
              <Check className="h-3.5 w-3.5 text-[#42611F]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>
              {copiedTemplate ? 'Đã copy mẫu' : 'Copy khung JSON mẫu'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="pixel-btn-cream px-3 py-1.5 text-xs"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Chọn file .json</span>
          </button>

          {rawJsonInput && (
            <button
              type="button"
              onClick={() => {
                setRawJsonInput('');
                setImportError(null);
                setParsedPreviewSets(null);
              }}
              className="ml-auto text-xs font-semibold text-[#846347] underline-offset-2 hover:text-[#593E29] hover:underline"
            >
              Xóa nội dung
            </button>
          )}
        </div>

        <div className="mt-3">
          <label
            htmlFor="thpt-json-textarea"
            className="sr-only"
          >
            Nội dung JSON đề thi THPT
          </label>
          <textarea
            id="thpt-json-textarea"
            rows={10}
            spellCheck={false}
            value={rawJsonInput}
            onChange={(e) => {
              setRawJsonInput(e.target.value);
              setImportError(null);
              setParsedPreviewSets(null);
            }}
            onKeyDown={(e) => e.stopPropagation()}
            placeholder='Dán JSON đề thi vào đây (hoặc bấm "Copy khung JSON mẫu" để xem cấu trúc chuẩn)...'
            className="pixel-control w-full resize-y p-3 font-mono text-xs leading-relaxed placeholder:text-[#8E6E52]"
          />
        </div>

        {importError && (
          <div className="mt-3 flex items-start gap-2 rounded-[4px] border-2 border-[#8C281A] bg-[#F7DDD5] p-3 text-xs leading-relaxed text-[#6B1D12]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{importError}</span>
          </div>
        )}

        {parsedPreviewSets && (
          <div className="mt-3 rounded-[4px] border-2 border-[#355A2B] bg-[#DCEBD8] p-3 text-xs text-[#1F3A18]">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#355A2B]" />
              <span>
                Hợp lệ: tìm thấy {parsedPreviewSets.length} đề thi sẵn sàng lưu
              </span>
            </div>
            <ul className="mt-2 space-y-1 pl-6 text-[#283C13]">
              {parsedPreviewSets.map((s) => {
                const totalQ = flattenExamQuestions(s).length;
                return (
                  <li key={s.id} className="list-disc">
                    <span className="font-semibold">{s.title}</span> · cấp{' '}
                    {s.level} · {totalQ} câu ({s.passages.length} đoạn)
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5 border-t-2 border-[#C9AA80]/70 pt-4">
          <button
            type="button"
            onClick={() => setIsImportOpen(false)}
            className="pixel-btn-cream px-4 py-2 text-xs"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => void handleValidateInput()}
            className="pixel-btn-gold px-4 py-2 text-xs"
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
            <span>Dán &amp; Kiểm tra</span>
          </button>
          <button
            type="button"
            disabled={!parsedPreviewSets || parsedPreviewSets.length === 0}
            onClick={() => void handleSaveImported()}
            className="pixel-btn-gold px-4 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>
              Lưu đề{' '}
              {parsedPreviewSets ? `(${parsedPreviewSets.length})` : ''}
            </span>
          </button>
        </div>
      </div>
    </div>
  ) : null;

  // ---------------- Shared Hidden File Input ----------------
  const fileInputNode = (
    <input
      ref={fileInputRef}
      type="file"
      accept=".json,application/json,text/plain"
      onChange={(e) => void handleFileChange(e)}
      className="hidden"
    />
  );

  // ---------------- SCREEN 1: LOBBY ----------------
  if (screen === 'lobby') {
    return (
      <div className="space-y-5">
        {fileInputNode}
        {bannerNode}

        <div className="ds-card w-full p-5 sm:p-6">
          <div className="flex w-full flex-col gap-4">
            <div className="w-full min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="vintage-stamp-badge whitespace-nowrap">
                  THPT 2025+
                </span>
                <span className="font-mono text-[11px] font-bold tracking-wide text-[#846347] uppercase whitespace-nowrap">
                  Gap-Fill &amp; Gap-Clause
                </span>
              </div>
              <h2 className="font-vintage mt-2.5 text-2xl font-bold leading-tight text-[#2C1A0E]">
                Luyện Đề THPT Chuyên Sâu
              </h2>
              <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[#593E29]">
                Làm bài đọc hiểu điền từ (Quảng cáo/Thông báo, Tờ rơi) và điền
                mệnh đề ngay trên thẻ giấy cổ. Hỗ trợ giải thích bẫy chi tiết và
                tự nạp đề mới bằng JSON.
              </p>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 border-t-2 border-[#8B6B4A]/25 pt-3.5">
              <button
                type="button"
                onClick={() => openImportModal('')}
                className="pixel-btn-gold px-3.5 py-2 text-xs whitespace-nowrap sm:px-4 sm:py-2.5 sm:text-sm"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span>Nạp đề (JSON)</span>
              </button>
              <button
                type="button"
                disabled={isPublishing || realExamCount === 0}
                onClick={() => void handlePublishToCloud()}
                title={
                  realExamCount === 0
                    ? 'Chưa có đề thật nào để đẩy lên kho chung'
                    : 'Đẩy toàn bộ đề thật lên kho chung Firebase'
                }
                className="pixel-btn-cream px-3.5 py-2 text-xs whitespace-nowrap disabled:opacity-50 sm:px-4 sm:py-2.5 sm:text-sm"
              >
                <CloudUpload className="h-4 w-4 shrink-0 text-[#9E4F19]" />
                <span>{isPublishing ? 'Đang đẩy...' : 'Đẩy lên kho chung'}</span>
              </button>
              {realExamCount > 0 && (
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleExportExamSets()}
                  className="pixel-btn-cream px-3.5 py-2 text-xs whitespace-nowrap disabled:opacity-50 sm:px-4 sm:py-2.5 sm:text-sm"
                >
                  <Download className="h-4 w-4 shrink-0 text-[#9E4F19]" />
                  <span>Xuất file .json ({realExamCount})</span>
                </button>
              )}
              <button
                type="button"
                disabled={isRefreshingCloud || isLoadingSets}
                onClick={() => void handleManualRefreshCloud()}
                title="Tải lại danh sách đề mới nhất từ Firebase kho chung"
                className="pixel-btn-cream px-3 py-2 text-xs whitespace-nowrap disabled:opacity-50 sm:px-3.5 sm:py-2.5 sm:text-sm"
              >
                <RefreshCw
                  className={`h-4 w-4 shrink-0 text-[#9E4F19] ${isRefreshingCloud ? 'animate-spin' : ''}`}
                />
                <span>{isRefreshingCloud ? 'Đang tải...' : 'Tải lại kho chung'}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="pixel-btn-cream px-3 py-2 text-xs whitespace-nowrap sm:px-3.5 sm:py-2.5 sm:text-sm"
              >
                <FileJson className="h-4 w-4 shrink-0 text-[#9E4F19]" />
                <span>Tải file .json</span>
              </button>
            </div>
          </div>

          {cloudError && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-[4px] border-2 border-[#8C281A] bg-[#F8E2DC] px-3 py-2 text-xs leading-relaxed text-[#7A2316]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#A63322]" />
              <span>
                <strong>Cảnh báo kho chung:</strong> {cloudError}
              </span>
            </div>
          )}
        </div>

        {isLoadingSets ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="vintage-parchment-card h-52 animate-pulse rounded-2xl opacity-75"
              />
            ))}
          </div>
        ) : examSets.length === 0 ? (
          <div className="vintage-parchment-card rounded-2xl p-8 text-center">
            <BookOpen className="mx-auto h-10 w-10 text-[#9E4F19]/80" />
            <h3 className="font-vintage mt-3 text-lg font-bold text-[#2C1A0E]">
              Chưa có bộ đề nào
            </h3>
            <p className="mt-1 text-sm text-[#6E5038]">
              Bấm &ldquo;+ Nạp đề (JSON)&rdquo; để thêm đề thi đầu tiên của bạn.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {examSets.map((exam) => {
              const totalQ = flattenExamQuestions(exam).length;
              const counts = countByPassageType(exam);
              const record = records[exam.id];
              const isUserSet = userSetIds.has(exam.id);
              const isConfirmingDelete = confirmDeleteId === exam.id;

              const distributionParts = PASSAGE_TYPE_ORDER.filter(
                (t) => counts[t] > 0,
              ).map((t) => `${PASSAGE_TYPE_META[t].short}: ${counts[t]}`);

              return (
                <article
                  key={exam.id}
                  className="vintage-parchment-card flex min-w-0 flex-col justify-between gap-4 p-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                        <span className="vintage-stamp-badge whitespace-nowrap">
                          {exam.level}
                        </span>
                        {isUserSet && (
                          <span className="pixel-badge !border-[#8A531E] !bg-[#FBE9B7] font-mono whitespace-nowrap !text-[#6B3E16]">
                            Tự nạp
                          </span>
                        )}
                      </div>

                      {isUserSet && !isConfirmingDelete && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(exam.id)}
                          aria-label={`Xóa đề "${exam.title}"`}
                          title="Xóa đề tự nạp"
                          className="pixel-btn-cream h-8 w-8 shrink-0 p-0 text-[#8E3224] hover:!border-[#8C281A] hover:!bg-[#F7DDD5]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {isConfirmingDelete && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-[4px] border-2 border-[#8C281A] bg-[#F7DDD5] px-3 py-2 text-xs text-[#6B1D12]">
                        <span className="font-semibold">
                          Xóa đề này khỏi trình duyệt?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="pixel-btn-cream px-2.5 py-1 text-xs"
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleConfirmDeleteSet(exam.id)}
                            className="pixel-btn-crimson px-2.5 py-1 text-xs"
                          >
                            Xóa
                          </button>
                        </div>
                      </div>
                    )}

                    <h3 className="font-vintage mt-3 min-w-0 text-lg font-bold leading-snug break-words text-[#2C1A0E]">
                      {exam.title}
                    </h3>

                    {exam.description && (
                      <p className="mt-1.5 min-w-0 text-xs leading-relaxed break-words text-[#593E29]">
                        {exam.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-[#462E1D]">
                      <span className="pixel-badge font-mono whitespace-nowrap">
                        <ListChecks className="h-3.5 w-3.5 shrink-0 text-[#8F4817]" />
                        {totalQ} câu
                      </span>
                      <span className="pixel-badge !border-[#B99D77] !bg-[#F5EAD3] !font-semibold !text-[#593E29]">
                        {distributionParts.join(' · ')}
                      </span>
                    </div>
                  </div>

                  <div className="min-w-0 space-y-3 border-t-2 border-[#C8AA80]/70 pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      {record ? (
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#462E1D] tabular-nums">
                          <span className="inline-flex items-center gap-1 font-bold text-[#823E13]">
                            <Trophy className="h-3.5 w-3.5 shrink-0 text-[#B86524]" />
                            Kỷ lục: {formatScore10(record.bestScore10)}/10
                          </span>
                          <span className="text-[#846347]">
                            ({record.attempts} lần làm)
                          </span>
                          <span className="text-[#846347]">
                            · {formatDuration(record.bestDurationSec)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[11px] font-medium text-[#846347]">
                          Chưa có kỷ lục làm bài
                        </span>
                      )}

                      {record && record.wrongQuestionNumbers.length > 0 && (
                        <span className="font-mono text-[11px] font-semibold text-[#8E3224]">
                          Sai gần nhất: {record.wrongQuestionNumbers.length} câu
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 sm:gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleStartExam(exam, 'real_exam')}
                        className="pixel-btn-gold px-3 py-2 text-xs whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5 shrink-0" />
                        <span>Thi thật</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartExam(exam, 'by_passage')}
                        className="pixel-btn-cream px-3 py-2 text-xs whitespace-nowrap"
                      >
                        <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#9E4F19]" />
                        <span>Luyện từng đoạn</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {importModalNode}
      </div>
    );
  }

  // ---------------- SCREEN 2: RUNNER ----------------
  if (screen === 'runner' && activeExam && activePassage) {
    const progressPct =
      activeQuestions.length > 0
        ? Math.round((answeredCount / activeQuestions.length) * 100)
        : 0;
    const unansweredCount = activeQuestions.length - answeredCount;
    const isFirstPassage = activePassageIdx === 0;
    const isLastPassage = activePassageIdx === activeExam.passages.length - 1;

    return (
      <div className="space-y-4">
        {bannerNode}

        {/* Sticky-friendly Top Runner Bar */}
        <div className="vintage-parchment-card p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={handleBackToLobby}
                className="pixel-btn-cream shrink-0 px-3 py-1.5 text-xs"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Sảnh đề</span>
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-vintage truncate text-base font-bold text-[#2C1A0E] sm:text-lg">
                    {activeExam.title}
                  </h2>
                  <span className="pixel-badge shrink-0 !border-[#8A531E] !bg-[#FBE9B7] font-mono !text-[10px] !text-[#6E3A10]">
                    {playMode === 'real_exam' ? 'Thi thật' : 'Luyện từng đoạn'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 font-mono text-xs font-bold tabular-nums">
              <span className="pixel-badge !px-2.5 !py-1 !text-xs">
                <Clock className="h-3.5 w-3.5 text-[#9E4F19]" />
                {formatDuration(elapsedSec)}
              </span>
              <span className="pixel-badge !bg-[#F5E8CE] !px-2.5 !py-1 !text-xs !text-[#6E3A10]">
                <ListChecks className="h-3.5 w-3.5 text-[#9E4F19]" />
                {answeredCount}/{activeQuestions.length}
              </span>
            </div>
          </div>

          <div className="mt-3 h-3 w-full overflow-hidden rounded-[2px] border-2 border-[#2A1810] bg-[#3B2418] p-[2px]">
            <div
              className="h-full rounded-[1px] bg-gradient-to-b from-[#F8C958] to-[#D98A28] transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Quick Passage Switcher Tabs */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            <div className="pixel-segmented !flex w-full flex-wrap !gap-1.5 !p-1.5">
              {activeExam.passages.map((passage, idx) => {
                const isActive = idx === activePassageIdx;
                const pAnswered = passage.questions.filter(
                  (q) => Boolean(answers[q.number]),
                ).length;
                const pGraded =
                  isExamSubmitted || Boolean(gradedPassageIds[passage.id]);

                return (
                  <button
                    key={passage.id}
                    type="button"
                    onClick={() => {
                      setActivePassageIdx(idx);
                      setHighlightedQNum(null);
                    }}
                    className={`px-3 py-1.5 text-xs ${
                      isActive ? 'pixel-btn-gold' : 'pixel-segmented-item'
                    }`}
                  >
                    <span>
                      Đoạn {idx + 1}: {PASSAGE_TYPE_META[passage.type].tabPrefix}
                    </span>
                    <span
                      className={`rounded-[2px] border border-[#2A1810]/60 px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                        isActive
                          ? 'bg-[#2B170A]/25 text-[#2C1A0E]'
                          : pGraded
                            ? 'bg-[#355A2B] text-[#F2F7E8]'
                            : 'bg-[#1D1109]/60 text-[#E7CCA6]'
                      }`}
                    >
                      {pGraded
                        ? '✓'
                        : `${pAnswered}/${passage.questions.length}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 2-Column Split on Desktop (lg:) / Stacked on Small Screens */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Column: Passage Text with Interactive Blanks */}
          <section className="lg:col-span-6">
            <div className="vintage-parchment-card rounded-2xl p-5 sm:p-6 lg:sticky lg:top-20 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="vintage-stamp-badge">
                  {PASSAGE_TYPE_META[activePassage.type].label}
                </span>
                <span className="font-mono text-[11px] font-bold text-[#846347]">
                  Đoạn {activePassageIdx + 1}/{activeExam.passages.length}
                </span>
              </div>

              <h3 className="font-vintage mt-3 text-xl font-bold leading-snug text-[#2C1A0E]">
                {activePassage.title}
              </h3>

              {activePassage.subtitle && (
                <p className="mt-1 text-xs font-semibold tracking-wide text-[#846347] italic">
                  {activePassage.subtitle}
                </p>
              )}

              <div className="my-3 h-px w-full bg-[#C4A173]/60" />

              <div className="whitespace-pre-line text-[15px] leading-[1.9] text-[#2C1A0E]">
                {renderPassageContent(activePassage, isCurrentPassageGraded)}
              </div>

              <p className="mt-4 rounded-[3px] border-2 border-dashed border-[#B89468] bg-[#EFE0C3]/75 px-3 py-2 text-[11px] leading-relaxed text-[#6E5038]">
                Mẹo đọc mạch văn: bấm trực tiếp vào ô trống{' '}
                <span className="font-mono font-bold">(1)</span> để cuộn tới
                câu hỏi tương ứng bên phải.
              </p>
            </div>
          </section>

          {/* Right Column: Questions for Current Passage */}
          <section className="space-y-4 lg:col-span-6">
            {activePassage.questions.map((question) => {
              const picked = answers[question.number];
              const isCorrect = picked === question.answer;
              const isHighlighted = highlightedQNum === question.number;

              return (
                <article
                  key={question.number}
                  id={`thpt-q-${question.number}`}
                  className={`vintage-parchment-card p-4 sm:p-5 transition-shadow duration-300 ${
                    isHighlighted
                      ? 'ring-3 ring-[#C97A22] shadow-[0_0_20px_rgba(201,122,34,0.45)]'
                      : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="pixel-badge !bg-[#EED9B3] font-mono !text-xs">
                        Câu {question.number}
                      </span>
                      {isCurrentPassageGraded && (
                        <>
                          <span
                            className={`pixel-badge ${
                              isCorrect
                                ? '!border-[#355A2B] !bg-[#DCEBD8] !text-[#1F3A18]'
                                : '!border-[#8C281A] !bg-[#F7D7CE] !text-[#6B1D12]'
                            }`}
                          >
                            {isCorrect ? (
                              <>
                                <CheckCircle2 className="h-3 w-3" />
                                Chính xác
                              </>
                            ) : (
                              <>
                                <XCircle className="h-3 w-3" />
                                {picked ? 'Chưa đúng' : 'Bỏ trống'}
                              </>
                            )}
                          </span>
                          <span className="pixel-badge !border-[#8A531E] !bg-[#FBE9B7] !text-[#7A3F12]">
                            Bẫy: {question.trapType}
                          </span>
                        </>
                      )}
                    </div>

                    {!isCurrentPassageGraded && picked && (
                      <span className="font-mono text-[11px] font-bold text-[#8F4817]">
                        Đã chọn {picked}
                      </span>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2">
                    {OPTION_KEYS.map((key) => {
                      const isPicked = picked === key;
                      const isAnswerKey = key === question.answer;

                      let btnStyle =
                        'border-[#B99D77] bg-[#FCF7EC] text-[#2C1A0E] shadow-[inset_0_2px_0_#FFFFFF,0_3px_0_#CDB593] hover:border-[#8A531E] hover:bg-[#FFFDF7]';
                      let keyBadgeStyle =
                        'border-[#967754] bg-[#EAD6B3] text-[#462E1D]';

                      if (isCurrentPassageGraded) {
                        if (isAnswerKey) {
                          btnStyle =
                            'border-[#355A2B] bg-[#DCEBD8] text-[#1F3A18] font-semibold shadow-[0_3px_0_#284621]';
                          keyBadgeStyle =
                            'border-[#284621] bg-[#355A2B] text-[#F5F9EC]';
                        } else if (isPicked && !isAnswerKey) {
                          btnStyle =
                            'border-[#8C281A] bg-[#F6D6CC] text-[#5E160C] shadow-[0_3px_0_#5C1D0D]';
                          keyBadgeStyle =
                            'border-[#5C1D0D] bg-[#B53D1F] text-[#FFF6E5]';
                        } else {
                          btnStyle =
                            'border-[#D4BC96] bg-[#F3E9D6] text-[#6E5038] opacity-75 shadow-[0_2px_0_#D8C3A0]';
                          keyBadgeStyle =
                            'border-[#C9B08A] bg-[#E7D8BD] text-[#6E5038]';
                        }
                      } else if (isPicked) {
                        btnStyle =
                          'border-[#8A531E] bg-gradient-to-b from-[#FBE9B7] to-[#F0D182] text-[#2C1A0E] font-semibold shadow-[inset_0_2px_0_rgba(255,255,255,0.65),0_3px_0_#8A531E]';
                        keyBadgeStyle =
                          'border-[#2A1810] bg-[#9E5219] text-[#FFF6E5]';
                      }

                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={isCurrentPassageGraded}
                          onClick={() =>
                            handleSelectOption(
                              question.number,
                              key,
                              isCurrentPassageGraded,
                            )
                          }
                          className={`tactile-press flex w-full items-start gap-2.5 rounded-[3px] border-2 px-3 py-2.5 text-left text-sm leading-snug disabled:cursor-default ${btnStyle}`}
                        >
                          <span
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] border-2 font-mono text-xs font-bold ${keyBadgeStyle}`}
                          >
                            {key}
                          </span>
                          <span className="min-w-0 flex-1 break-words">
                            {question.options[key]}
                          </span>
                          {isCurrentPassageGraded && isAnswerKey && (
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#355A2B]" />
                          )}
                          {isCurrentPassageGraded && isPicked && !isAnswerKey && (
                            <X className="mt-0.5 h-4 w-4 shrink-0 text-[#8C281A]" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Explanation + Vocab Refs after grading */}
                  {isCurrentPassageGraded && (
                    <div className="pixel-subcard mt-3.5 space-y-2.5 !bg-[#EFE1C3] p-3.5 text-xs leading-relaxed text-[#3B2414]">
                      <div className="flex flex-wrap items-center gap-2 font-bold text-[#6E3A10]">
                        <span>
                          Đáp án đúng: {question.answer}
                        </span>
                        <span className="text-[#A87F4F]">·</span>
                        <span>{question.trapType}</span>
                      </div>
                      {question.explanation ? (
                        <p className="text-[#2C1A0E]">{question.explanation}</p>
                      ) : (
                        <p className="italic text-[#6E5038]">
                          Đề này chưa kèm giải thích chi tiết cho câu{' '}
                          {question.number}.
                        </p>
                      )}

                      {question.vocabRefs && question.vocabRefs.length > 0 && (
                        <div className="border-t-2 border-[#C8AA80]/70 pt-2.5">
                          {renderVocabRefTags(question.vocabRefs)}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}

            {/* Unanswered warning for real exam submit */}
            {playMode === 'real_exam' && pendingSubmitConfirm && (
              <div className="pixel-subcard !border-[#8A531E] !bg-[#FBE9B7] p-4 text-sm text-[#4A250B]">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#9E4F19]" />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">
                      Bạn còn {unansweredCount} câu chưa chọn đáp án.
                    </p>
                    <p className="mt-0.5 text-xs text-[#6E4420]">
                      Các câu bỏ trống sẽ tính là chưa đúng khi chấm điểm. Bạn
                      vẫn muốn nộp bài chứ?
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setPendingSubmitConfirm(false)}
                        className="pixel-btn-cream px-3.5 py-1.5 text-xs"
                      >
                        Quay lại làm tiếp
                      </button>
                      <button
                        type="button"
                        onClick={() => finalizeAndOpenReview(activeExam)}
                        className="pixel-btn-gold px-3.5 py-1.5 text-xs"
                      >
                        Vẫn nộp bài &amp; chấm điểm
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Passage Footer Action Controls */}
            <div className="vintage-parchment-card flex flex-wrap items-center justify-between gap-2.5 p-3.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isFirstPassage}
                  onClick={() => {
                    setActivePassageIdx((i) => Math.max(0, i - 1));
                    setHighlightedQNum(null);
                  }}
                  className="pixel-btn-cream px-3 py-2 text-xs disabled:opacity-40"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Đoạn trước</span>
                </button>
                <button
                  type="button"
                  disabled={isLastPassage}
                  onClick={() => {
                    setActivePassageIdx((i) =>
                      Math.min(activeExam.passages.length - 1, i + 1),
                    );
                    setHighlightedQNum(null);
                  }}
                  className="pixel-btn-cream px-3 py-2 text-xs disabled:opacity-40"
                >
                  <span>Đoạn tiếp</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {playMode === 'by_passage' && !isCurrentPassageGraded && (
                  <button
                    type="button"
                    onClick={handleGradeCurrentPassage}
                    className="pixel-btn-gold px-4 py-2 text-xs"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Chấm đoạn này</span>
                  </button>
                )}

                {playMode === 'by_passage' &&
                  (allPassagesGraded ||
                    (isLastPassage && isCurrentPassageGraded)) && (
                    <button
                      type="button"
                      onClick={() => finalizeAndOpenReview(activeExam)}
                      className="pixel-btn-gold px-4 py-2 text-xs"
                    >
                      <Trophy className="h-4 w-4" />
                      <span>Xem tổng kết &amp; lưu điểm</span>
                    </button>
                  )}

                {playMode === 'real_exam' && (
                  <button
                    type="button"
                    onClick={handleClickSubmitRealExam}
                    className="pixel-btn-gold px-4 py-2 text-xs"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Nộp bài &amp; Chấm điểm</span>
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ---------------- SCREEN 3: REVIEW & SUMMARY ----------------
  if (screen === 'review' && activeExam) {
    return (
      <div className="space-y-5">
        {bannerNode}

        <div className="vintage-parchment-card vintage-book-folio rounded-2xl p-5 sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="vintage-stamp-badge">TỔNG KẾT</span>
                <span className="font-mono text-[11px] font-bold text-[#846347]">
                  {playMode === 'real_exam' ? 'Thi thật' : 'Luyện từng đoạn'}
                  {lastSavedRecord ? ` · Lần làm #${lastSavedRecord.attempts}` : ''}
                </span>
              </div>
              <h2 className="font-vintage mt-2 text-2xl font-bold text-[#2C1A0E]">
                {activeExam.title}
              </h2>

              <div className="mt-3 flex flex-wrap items-center gap-2.5 text-sm">
                <span className="pixel-badge !border-[#8A531E] !bg-[#FBE9B7] !px-3 !py-1.5 font-mono !text-sm !text-[#4D260A] tabular-nums">
                  <CheckCircle2 className="h-4 w-4 text-[#42611F]" />
                  {reviewStats.correct}/{reviewStats.total} câu đúng
                </span>
                <span className="pixel-badge !bg-[#EFE0C3] !px-3 !py-1.5 font-mono !text-sm !text-[#462E1D] tabular-nums">
                  <Clock className="h-4 w-4 text-[#9E4F19]" />
                  {formatDuration(elapsedSec)}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-start sm:items-end">
              <div className="vintage-stamp-badge px-5 py-3 text-center">
                <div>
                  <div className="font-mono text-[10px] font-bold tracking-wider text-[#846347] uppercase">
                    Điểm thang 10
                  </div>
                  <div className="font-vintage text-3xl font-bold leading-tight text-[#823E13] tabular-nums">
                    {formatScore10(reviewStats.score10)}
                    <span className="text-lg text-[#846347]">/10</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Accuracy by Passage Type */}
          <div className="mt-5 grid grid-cols-1 gap-3 border-t-2 border-[#C4A173]/60 pt-4 sm:grid-cols-3">
            {reviewStats.byType.map((row) => (
              <div
                key={row.type}
                className="pixel-subcard p-3"
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#3B2414]">
                  <span>{row.label}</span>
                  <span className="font-mono text-[#823E13] tabular-nums">
                    {row.correct}/{row.total} ({row.pct}%)
                  </span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-[2px] border-2 border-[#2A1810] bg-[#3B2418] p-[1px]">
                  <div
                    className={
                      row.pct >= 80
                        ? 'h-full rounded-[1px] bg-gradient-to-b from-[#69C75B] to-[#3A8F32] transition-all'
                        : 'h-full rounded-[1px] bg-gradient-to-b from-[#F8C958] to-[#D98A28] transition-all'
                    }
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleStartExam(activeExam, playMode)}
              className="pixel-btn-gold px-4 py-2 text-sm"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Làm lại đề này</span>
            </button>
            <button
              type="button"
              onClick={handleBackToLobby}
              className="pixel-btn-cream px-4 py-2 text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Về danh sách đề</span>
            </button>
          </div>
        </div>

        {/* Review Filter Bar & Bulk FSRS Action */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#F3E2C7]">
              <Filter className="h-4 w-4 text-[#E4B476]" />
              <span>Chữa bài chi tiết</span>
            </div>

            {onAddWordsToFsrs && wrongNewFsrsCardIds.length > 0 && (
              <button
                type="button"
                disabled={isBulkAdding}
                onClick={() => void handleBulkAddWrongNewWords()}
                className="pixel-btn-gold px-3 py-1.5 text-xs whitespace-nowrap disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>
                  {isBulkAdding
                    ? 'Đang đưa vào FSRS...'
                    : `Đưa ${wrongNewFsrsCardIds.length} từ NEW (câu sai) vào FSRS`}
                </span>
              </button>
            )}

            {bulkAddMessage && (
              <span className="pixel-badge !border-[#355A2B] !bg-[#DCEBD8] !px-2.5 !py-1 !text-xs !text-[#1F3A18]">
                {bulkAddMessage}
              </span>
            )}
          </div>

          <div className="pixel-segmented">
            <button
              type="button"
              onClick={() => setReviewFilter('all')}
              className={`px-3.5 py-1.5 text-xs ${
                reviewFilter === 'all' ? 'pixel-btn-gold' : 'pixel-segmented-item'
              }`}
            >
              Tất cả câu ({reviewStats.total})
            </button>
            <button
              type="button"
              onClick={() => setReviewFilter('wrong')}
              className={`px-3.5 py-1.5 text-xs ${
                reviewFilter === 'wrong' ? 'pixel-btn-gold' : 'pixel-segmented-item'
              }`}
            >
              Chỉ xem câu sai ({reviewStats.wrongCount})
            </button>
          </div>
        </div>

        {/* Detailed Question Explanations */}
        {filteredReviewItems.length === 0 ? (
          <div className="vintage-parchment-card p-8 text-center">
            <Trophy className="mx-auto h-10 w-10 text-[#9E4F19]" />
            <h3 className="font-vintage mt-3 text-lg font-bold text-[#2C1A0E]">
              Tuyệt vời! Bạn không sai câu nào.
            </h3>
            <p className="mt-1 text-sm text-[#6E5038]">
              Bấm &ldquo;Tất cả câu&rdquo; để ôn lại phân tích bẫy và từ vựng
              trọng tâm của từng câu.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {filteredReviewItems.map(({ passage, question }) => {
              const picked = answers[question.number];
              const isCorrect = picked === question.answer;

              return (
                <article
                  key={`${passage.id}-${question.number}`}
                  className="vintage-parchment-card p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="pixel-badge !bg-[#EED9B3] font-mono !text-xs">
                        Câu {question.number}
                      </span>
                      <span className="pixel-badge !border-[#B99D77] !bg-[#F5EAD3] !font-semibold !text-[#593E29]">
                        {PASSAGE_TYPE_META[passage.type].label}
                      </span>
                      <span
                        className={`pixel-badge ${
                          isCorrect
                            ? '!border-[#355A2B] !bg-[#DCEBD8] !text-[#1F3A18]'
                            : '!border-[#8C281A] !bg-[#F7D7CE] !text-[#6B1D12]'
                        }`}
                      >
                        {isCorrect ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            Đúng
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3 w-3" />
                            {picked ? 'Sai' : 'Bỏ trống'}
                          </>
                        )}
                      </span>
                    </div>

                    <span className="pixel-badge !border-[#8A531E] !bg-[#FBE9B7] !text-[#7A3F12]">
                      Bẫy: {question.trapType}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div
                      className={`rounded-[3px] border-2 p-2.5 text-xs ${
                        isCorrect
                          ? 'border-[#355A2B] bg-[#DCEBD8] text-[#1F3A18]'
                          : 'border-[#8C281A] bg-[#F6D6CC] text-[#5E160C]'
                      }`}
                    >
                      <div className="font-mono text-[10px] font-bold uppercase opacity-80">
                        Bạn đã chọn
                      </div>
                      <div className="mt-0.5 font-semibold break-words">
                        {picked
                          ? `${picked}. ${question.options[picked]}`
                          : 'Chưa chọn đáp án'}
                      </div>
                    </div>

                    <div className="rounded-[3px] border-2 border-[#355A2B] bg-[#DCEBD8] p-2.5 text-xs text-[#1F3A18]">
                      <div className="font-mono text-[10px] font-bold uppercase opacity-80">
                        Đáp án đúng
                      </div>
                      <div className="mt-0.5 font-semibold break-words">
                        {question.answer}. {question.options[question.answer]}
                      </div>
                    </div>
                  </div>

                  <div className="pixel-subcard mt-3 !bg-[#EFE1C3] p-3.5 text-xs leading-relaxed text-[#2C1A0E]">
                    {question.explanation || (
                      <span className="italic text-[#6E5038]">
                        Chưa có lời giải chi tiết cho câu này.
                      </span>
                    )}
                  </div>

                  {question.vocabRefs && question.vocabRefs.length > 0 && (
                    <div className="mt-3">
                      {renderVocabRefTags(question.vocabRefs)}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return null;
}
