import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  GitBranch,
  Loader2,
  PenLine,
  PenTool,
  PlusCircle,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  AI_LOOKUP_EVENT_NAME,
  AiTutorError,
  dispatchSentenceUpgrade,
  generateCustomVocabCard,
  lookupWithAiTutor,
  normalizeAiKey,
  streamAiChat,
  type AiChatMessage,
  type AiLookupEventDetail,
  type AiLookupMode,
  type AiLookupResult,
  type AiVocabContext,
} from '../engine/aiTutor';
import type { LexicalItem, VoiceAccent } from '../types';
import { speakEnglish } from '../utils/sound';

interface SelectionAiLookupProps {
  enabled: boolean;
  voiceAccent: VoiceAccent;
  lexicon: readonly LexicalItem[];
  onAddCustomLexicalItem: (
    item: LexicalItem,
  ) => Promise<{ added: boolean; item: LexicalItem }>;
}

interface CapturedSelection {
  text: string;
  contextSentence: string;
}

const MODE_META: ReadonlyArray<{
  id: AiLookupMode;
  label: string;
  shortLabel: string;
  icon: typeof Zap;
}> = [
  { id: 'quick', label: 'Tra nhanh', shortLabel: 'Tra nhanh', icon: Zap },
  { id: 'detail', label: 'Nghĩa chi tiết', shortLabel: 'Chi tiết', icon: BookOpen },
  {
    id: 'family',
    label: 'Loại từ & Họ từ',
    shortLabel: 'Họ từ',
    icon: GitBranch,
  },
  {
    id: 'exam',
    label: 'Mức độ & Bẫy thi',
    shortLabel: 'Bẫy thi',
    icon: ShieldAlert,
  },
];

const BLOCK_TAGS = new Set([
  'P',
  'LI',
  'DIV',
  'ARTICLE',
  'SECTION',
  'BLOCKQUOTE',
  'DD',
  'TD',
  'TH',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
]);

function isIgnoredElement(node: Node | null): boolean {
  if (!node) return true;
  const el =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as HTMLElement)
      : node.parentElement;
  if (!el) return true;
  if (el.closest('[data-ai-lookup-ui="true"]')) return true;
  if (el.closest('input, textarea, select, [contenteditable="true"]')) {
    return true;
  }
  return false;
}

function extractContextSentence(
  anchorNode: Node,
  selectedText: string,
): string {
  const immediateEl =
    anchorNode.nodeType === Node.ELEMENT_NODE
      ? (anchorNode as HTMLElement)
      : anchorNode.parentElement;

  const immediateText = (immediateEl?.textContent ?? anchorNode.textContent ?? '')
    .replace(/\s+/g, ' ')
    .trim();

  // Prefer nearest parent element text; climb to block container only if the immediate
  // wrapper holds almost nothing beyond the highlighted phrase (e.g. inline <span>/<strong>).
  let blockText = immediateText;
  if (!blockText || blockText.length <= selectedText.length + 2) {
    let el = immediateEl?.parentElement ?? null;
    while (el && !BLOCK_TAGS.has(el.tagName)) {
      el = el.parentElement;
    }
    blockText = (el?.textContent ?? immediateText).replace(/\s+/g, ' ').trim();
  }

  if (!blockText || blockText.length <= selectedText.length + 2) {
    return '';
  }

  // Split into sentence chunks by .?! or newline and pick the one containing selectedText
  const lowerTarget = selectedText.toLowerCase();
  const segments = blockText
    .split(/(?<=[.?!])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const matched = segments.find((seg) =>
    seg.toLowerCase().includes(lowerTarget),
  );
  const chosen = matched ?? blockText;

  if (chosen.length <= 220) {
    return chosen;
  }

  const idx = chosen.toLowerCase().indexOf(lowerTarget);
  if (idx === -1) return `${chosen.slice(0, 219).trimEnd()}…`;
  const maxContent = 218;
  const remaining = Math.max(0, maxContent - selectedText.length);
  const before = Math.floor(remaining * 0.45);
  const after = remaining - before;
  const start = Math.max(0, idx - before);
  const end = Math.min(chosen.length, idx + selectedText.length + after);
  return `${start > 0 ? '…' : ''}${chosen.slice(start, end).trim()}${end < chosen.length ? '…' : ''}`;
}

function renderInlineFormatting(line: string) {
  // Safely render **bold** and `code` tokens using React nodes (zero innerHTML)
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong
          key={idx}
          className="font-semibold text-[#2C1A0E]"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded-md border border-[#D4BA94] bg-[#EFE3CB] px-1.5 py-0.5 font-mono text-[12px] text-[#2C1A0E]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedAiContent({ content }: { content: string }) {
  const lines = content
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l, idx, arr) => !(l.trim() === '' && arr[idx - 1]?.trim() === ''));

  return (
    <div className="space-y-2 text-[13.5px] leading-relaxed text-[#4A321F]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        // Markdown heading or standalone bold section title
        if (
          line.startsWith('### ') ||
          line.startsWith('## ') ||
          (/^\*\*[^*]+\*\*$/.test(line) && line.length < 90)
        ) {
          const cleanTitle = line
            .replace(/^#{2,3}\s+/, '')
            .replace(/^\*\*|\*\*$/g, '');
          return (
            <h4
              key={idx}
              className="pt-1.5 text-xs font-bold tracking-wide text-[#9E4F19] uppercase"
            >
              {cleanTitle}
            </h4>
          );
        }

        // Bullet items (- or * or •)
        if (/^[-*•]\s+/.test(line)) {
          const body = line.replace(/^[-*•]\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span
                aria-hidden="true"
                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B86524]"
              />
              <p className="min-w-0 flex-1">{renderInlineFormatting(body)}</p>
            </div>
          );
        }

        return <p key={idx}>{renderInlineFormatting(line)}</p>;
      })}
    </div>
  );
}

function getCefrBadgeClasses(cefr: string): string {
  const level = cefr.toUpperCase();
  if (level.startsWith('C2') || level.startsWith('C1')) {
    return 'border-[#B86524]/60 bg-[#F4DFB8] text-[#7D3B10]';
  }
  if (level.startsWith('B2')) {
    return 'border-[#4F775A]/60 bg-[#DFEBDC] text-[#233E2A]';
  }
  return 'border-[#C9AA7F] bg-[#EFE3CB] text-[#4A321F]';
}

export function SelectionAiLookup({
  enabled,
  voiceAccent,
  lexicon,
  onAddCustomLexicalItem,
}: SelectionAiLookupProps) {
  const [selection, setSelection] = useState<CapturedSelection | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTarget, setActiveTarget] = useState<CapturedSelection | null>(
    null,
  );
  const [activeMode, setActiveMode] = useState<AiLookupMode>('quick');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AiLookupResult | null>(null);
  const [errorInfo, setErrorInfo] = useState<{
    code: string;
    message: string;
    httpStatus?: number;
  } | null>(null);

  // Follow-up mini chat state
  const [chatMessages, setChatMessages] = useState<AiChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Save-to-FSRS custom card state
  const [savingToFsrs, setSavingToFsrs] = useState(false);
  const [saveFsrsError, setSaveFsrsError] = useState<string | null>(null);
  const [saveFsrsSuccess, setSaveFsrsSuccess] = useState<string | null>(null);

  const debounceRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const modalOpenRef = useRef(modalOpen);

  const lexiconMaps = useMemo(() => {
    const exactTerms = new Set<string>();
    const byId = new Map<string, LexicalItem>();
    const byTerm = new Map<string, LexicalItem>();

    for (const item of lexicon) {
      byId.set(item.item_id, item);
      const exactNorm = item.term.trim().toLowerCase().replace(/\s+/g, ' ');
      if (exactNorm) exactTerms.add(exactNorm);

      const normTerm = normalizeAiKey(item.term);
      if (normTerm && !byTerm.has(normTerm)) {
        byTerm.set(normTerm, item);
      }
      if (Array.isArray(item.accepted_forms)) {
        for (const form of item.accepted_forms) {
          const normForm = normalizeAiKey(form);
          if (normForm && !byTerm.has(normForm)) {
            byTerm.set(normForm, item);
          }
        }
      }
    }

    return { exactTerms, byId, byTerm };
  }, [lexicon]);

  const existingTermsSet = lexiconMaps.exactTerms;

  const buildTargetVocabContext = useCallback(
    (target: CapturedSelection): AiVocabContext | undefined => {
      const contextSentence = target.contextSentence
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 220);
      const matched = lexiconMaps.byTerm.get(normalizeAiKey(target.text));

      const ctx: AiVocabContext = {};
      if (contextSentence) ctx.contextSentence = contextSentence;

      if (matched) {
        if (matched.cefr) ctx.cefr = matched.cefr;
        if (matched.group) ctx.wordGroup = matched.group;
        if (matched.physics_tag && matched.physics_tag !== 'NONE') {
          ctx.physicsTag = matched.physics_tag;
        }
        if (
          Array.isArray(matched.confusion_set_ids) &&
          matched.confusion_set_ids.length > 0
        ) {
          const confusionWords = matched.confusion_set_ids
            .map((id) => lexiconMaps.byId.get(id)?.term)
            .filter((term): term is string => Boolean(term && term.trim()))
            .slice(0, 4);
          if (confusionWords.length > 0) {
            ctx.confusionWords = confusionWords;
          }
        }
      }

      return Object.keys(ctx).length > 0 ? ctx : undefined;
    },
    [lexiconMaps],
  );

  const normalizedActiveTerm = useMemo(
    () =>
      activeTarget
        ? activeTarget.text.trim().toLowerCase().replace(/\s+/g, ' ')
        : '',
    [activeTarget],
  );

  const isAlreadyInLexicon =
    Boolean(normalizedActiveTerm) &&
    (existingTermsSet.has(normalizedActiveTerm) ||
      saveFsrsSuccess === normalizedActiveTerm);

  useEffect(() => {
    setSavingToFsrs(false);
    setSaveFsrsError(null);
    if (saveFsrsSuccess && saveFsrsSuccess !== normalizedActiveTerm) {
      setSaveFsrsSuccess(null);
    }
  }, [normalizedActiveTerm, saveFsrsSuccess]);

  const handleSaveToFsrs = useCallback(async () => {
    if (!activeTarget || savingToFsrs || isAlreadyInLexicon) return;
    setSavingToFsrs(true);
    setSaveFsrsError(null);
    try {
      const { item } = await generateCustomVocabCard({
        text: activeTarget.text,
        contextSentence: activeTarget.contextSentence,
      });
      await onAddCustomLexicalItem(item);
      setSaveFsrsSuccess(normalizedActiveTerm);
    } catch (err) {
      if (err instanceof AiTutorError) {
        setSaveFsrsError(err.message);
      } else {
        setSaveFsrsError(
          err instanceof Error
            ? err.message
            : 'Không thể lưu thẻ từ vào Kho FSRS lúc này.',
        );
      }
    } finally {
      setSavingToFsrs(false);
    }
  }, [
    activeTarget,
    savingToFsrs,
    isAlreadyInLexicon,
    onAddCustomLexicalItem,
    normalizedActiveTerm,
  ]);

  useEffect(() => {
    modalOpenRef.current = modalOpen;
  }, [modalOpen]);

  // Clear floating bar if feature gets turned off
  useEffect(() => {
    if (!enabled) {
      setSelection(null);
    }
  }, [enabled]);

  const runLookup = useCallback(
    async (
      target: CapturedSelection,
      mode: AiLookupMode,
      opts?: { bypassCache?: boolean; resetChat?: boolean },
    ) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (opts?.resetChat && chatAbortRef.current) {
        chatAbortRef.current.abort();
        chatAbortRef.current = null;
        setChatLoading(false);
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setActiveTarget(target);
      setActiveMode(mode);
      setModalOpen(true);
      setSelection(null);
      setLoading(true);
      setErrorInfo(null);
      if (opts?.resetChat) {
        setChatMessages([]);
        setChatInput('');
        setChatError(null);
      }

      const vocabContext = buildTargetVocabContext(target);

      try {
        const res = await lookupWithAiTutor({
          text: target.text,
          mode,
          contextSentence: target.contextSentence,
          vocabContext,
          bypassCache: opts?.bypassCache,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setResult(res);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (controller.signal.aborted) return;
        setResult(null);
        if (err instanceof AiTutorError) {
          setErrorInfo({
            code: err.code,
            message: err.message,
            httpStatus: err.httpStatus,
          });
        } else {
          setErrorInfo({
            code: 'UNKNOWN',
            message:
              err instanceof Error && err.message.trim()
                ? err.message.trim()
                : 'Không thể tra cứu bằng Gia sư AI lúc này.',
          });
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [buildTargetVocabContext],
  );

  // Global selection capture (selectionchange debounced 250ms + mouseup/touchend)
  useEffect(() => {
    if (!enabled) return;

    const inspectCurrentSelection = () => {
      if (modalOpenRef.current) return;
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          (activeEl as HTMLElement).isContentEditable)
      ) {
        return;
      }

      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        setSelection(null);
        return;
      }

      if (isIgnoredElement(sel.anchorNode) || isIgnoredElement(sel.focusNode)) {
        return;
      }

      const rawText = sel.toString().replace(/\s+/g, ' ').trim();
      if (
        !rawText ||
        rawText.length > 160 ||
        !/[A-Za-z]/.test(rawText)
      ) {
        setSelection(null);
        return;
      }

      const range = sel.getRangeAt(0);
      const contextSentence = extractContextSentence(
        sel.anchorNode ?? range.commonAncestorContainer,
        rawText,
      );

      setSelection({
        text: rawText,
        contextSentence,
      });
    };

    const scheduleInspect = () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
      debounceRef.current = window.setTimeout(() => {
        debounceRef.current = null;
        inspectCurrentSelection();
      }, 250);
    };

    const handlePointerEnd = (e: Event) => {
      const target = e.target as Node | null;
      if (target && isIgnoredElement(target)) return;
      scheduleInspect();
    };

    document.addEventListener('selectionchange', scheduleInspect);
    document.addEventListener('mouseup', handlePointerEnd);
    document.addEventListener('touchend', handlePointerEnd, { passive: true });

    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
      document.removeEventListener('selectionchange', scheduleInspect);
      document.removeEventListener('mouseup', handlePointerEnd);
      document.removeEventListener('touchend', handlePointerEnd);
    };
  }, [enabled]);

  // Programmatic "Hỏi AI" trigger from Tab 2, Tab 5, ItemDetailModal, and G1–G9 games
  useEffect(() => {
    const handleCustomOpen = (evt: Event) => {
      const custom = evt as CustomEvent<AiLookupEventDetail>;
      const detail = custom.detail;
      if (!detail?.text?.trim()) return;

      const captured: CapturedSelection = {
        text: detail.text.trim().replace(/\s+/g, ' '),
        contextSentence: detail.contextSentence?.trim() ?? '',
      };

      if (detail.autoOpen === false) {
        setSelection(captured);
        return;
      }

      void runLookup(captured, detail.mode ?? 'quick', { resetChat: true });
    };

    window.addEventListener(AI_LOOKUP_EVENT_NAME, handleCustomOpen);
    return () => {
      window.removeEventListener(AI_LOOKUP_EVENT_NAME, handleCustomOpen);
    };
  }, [runLookup]);

  // ESC closes modal or floating bar (capture phase so underlying ItemDetailModal stays open)
  useEffect(() => {
    if (!modalOpen && !selection) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (modalOpen) {
          setModalOpen(false);
        } else {
          setSelection(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [modalOpen, selection]);

  useEffect(() => {
    if (chatMessages.length > 0) {
      chatEndRef.current?.scrollIntoView({
        behavior: chatLoading ? 'auto' : 'smooth',
        block: 'nearest',
      });
    }
  }, [chatMessages, chatLoading]);

  const handleCloseModal = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
      chatAbortRef.current = null;
    }
    setChatLoading(false);
    setModalOpen(false);
  };

  const handleSendFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTarget || !chatInput.trim() || chatLoading) return;

    const question = chatInput.trim();
    const prevHistory = [...chatMessages];
    const controller = new AbortController();
    if (chatAbortRef.current) {
      chatAbortRef.current.abort();
    }
    chatAbortRef.current = controller;

    const vocabContext = buildTargetVocabContext(activeTarget);
    const assistantIdx = prevHistory.length + 1;

    setChatMessages((prev) => [
      ...prev,
      { role: 'user', text: question },
      { role: 'assistant', text: '' },
    ]);
    setChatInput('');
    setChatError(null);
    setChatLoading(true);

    let receivedText = false;
    try {
      const reply = await streamAiChat(
        {
          text: activeTarget.text,
          contextSentence: activeTarget.contextSentence,
          vocabContext,
          lookupSummary: result?.content,
          history: prevHistory,
          question,
          signal: controller.signal,
        },
        (fullTextSoFar) => {
          if (controller.signal.aborted) return;
          receivedText = fullTextSoFar.trim().length > 0;
          setChatMessages((prev) => {
            if (assistantIdx >= prev.length) return prev;
            const next = prev.slice();
            next[assistantIdx] = { role: 'assistant', text: fullTextSoFar };
            return next;
          });
        },
      );

      if (controller.signal.aborted) return;
      setChatMessages((prev) => {
        if (assistantIdx >= prev.length) return prev;
        const next = prev.slice();
        next[assistantIdx] = { role: 'assistant', text: reply.answer };
        return next;
      });
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        return;
      }
      if (!receivedText) {
        setChatMessages((prev) =>
          prev.filter(
            (msg, idx) =>
              !(idx === assistantIdx && msg.role === 'assistant' && !msg.text.trim()),
          ),
        );
      }
      setChatError(
        err instanceof Error
          ? err.message
          : 'Không thể gửi câu hỏi tiếp theo cho Gia sư AI.',
      );
    } finally {
      if (chatAbortRef.current === controller) {
        chatAbortRef.current = null;
      }
      if (!controller.signal.aborted) {
        setChatLoading(false);
      }
    }
  };

  const portalContent = (
    <>
      {/* 1. Floating Carved Dark Walnut Action Bar */}
      {enabled && selection && !modalOpen && (
        <div
          data-ai-lookup-ui="true"
          role="region"
          aria-label="Thanh tra từ AI khi tô xanh"
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-none fixed inset-x-0 top-[calc(64px+env(safe-area-inset-top))] z-[120] px-3 lg:top-5 lg:pl-[92px]"
        >
          <div className="animate-glass-enter pointer-events-auto mx-auto max-w-2xl rounded-[4px] border-2 border-[#2A1810] bg-[#2B1A10] p-2.5 shadow-[inset_0_2px_0_#5C3B28,0_5px_0_rgba(20,10,6,0.65)] sm:p-3">
            <div className="flex items-center justify-between gap-2 px-1 pb-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="pixel-btn-gold flex h-6 w-6 shrink-0 items-center justify-center p-0">
                  <Sparkles className="h-3.5 w-3.5" />
                </span>
                <p className="truncate text-xs font-bold text-[#F6E8D5] sm:text-sm">
                  “{selection.text}”
                </p>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() =>
                    speakEnglish(selection.text, { accent: voiceAccent, rate: 1 })
                  }
                  aria-label="Đọc phát âm cụm đang chọn"
                  className="pixel-btn-wood h-6 w-6 shrink-0 p-0 text-[#F8C958]"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setSelection(null)}
                aria-label="Ẩn thanh tra cứu AI"
                className="pixel-btn-wood h-7 w-7 shrink-0 p-0 text-[#E7CCA6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {MODE_META.map((item, idx) => {
                const Icon = item.icon;
                const isPrimary = idx === 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() =>
                      void runLookup(selection, item.id, { resetChat: true })
                    }
                    className={`px-2.5 py-2 text-xs whitespace-nowrap ${
                      isPrimary ? 'pixel-btn-gold' : 'pixel-btn-wood'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 2. Aged Parchment Bottom Sheet / Modal for AI Tutor Result + Mini Chat */}
      {modalOpen && activeTarget && (
        <div
          data-ai-lookup-ui="true"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-tutor-modal-title"
          onClick={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) handleCloseModal();
          }}
          className="animate-modal-backdrop pixel-modal-backdrop fixed inset-0 z-[130] flex items-end justify-center p-0 sm:items-center sm:p-4 lg:items-stretch lg:justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="pixel-modal animate-sheet-up flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden lg:max-h-full lg:max-w-md"
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b-2 border-[#D4BA94] px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9E4F19]">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Gia sư AI Căn 3</span>
                  </span>
                  {result?.fromCache && (
                    <span className="pixel-badge !border-[#355A2B] !bg-[#DCEBD8] font-mono !text-[10px] !text-[#1F3A18]">
                      Bộ nhớ đệm · 0ms
                    </span>
                  )}
                  {result && !result.fromCache && (
                    <span className="font-mono text-[10px] text-[#6E5038]">
                      {result.model}
                    </span>
                  )}
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <h2
                    id="ai-tutor-modal-title"
                    className="font-vintage text-lg font-extrabold tracking-tight text-[#2C1A0E] sm:text-xl"
                  >
                    {activeTarget.text}
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      speakEnglish(activeTarget.text, {
                        accent: voiceAccent,
                        rate: 1,
                      })
                    }
                    aria-label="Nghe phát âm"
                    className="pixel-btn-cream px-2.5 py-1 text-xs"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Nghe</span>
                  </button>

                  {isAlreadyInLexicon ? (
                    <span className="pixel-badge !border-[#355A2B] !bg-[#DCEBD8] !px-2.5 !py-1 !text-xs !text-[#1F3A18]">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {saveFsrsSuccess === normalizedActiveTerm
                          ? 'Đã lưu vào Kho FSRS'
                          : 'Đã có trong kho'}
                      </span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleSaveToFsrs()}
                      disabled={savingToFsrs}
                      className="pixel-btn-gold px-3 py-1 text-xs disabled:opacity-55"
                    >
                      {savingToFsrs ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                      ) : (
                        <PlusCircle className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>
                        {savingToFsrs ? 'Đang tạo thẻ FSRS...' : '+ Lưu vào Kho FSRS'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const targetText = activeTarget.text;
                      const quickInfo = result?.quick;
                      handleCloseModal();
                      dispatchSentenceUpgrade({
                        term: targetText,
                        ipa: quickInfo?.ipa && quickInfo.ipa !== '—' ? quickInfo.ipa : undefined,
                        pos: quickInfo?.pos,
                        cefr: quickInfo?.cefr,
                        meaning: quickInfo?.contextMeaning || quickInfo?.commonMeanings?.[0],
                      });
                    }}
                    className="pixel-btn-cream px-2.5 py-1 text-xs whitespace-nowrap"
                  >
                    <PenTool className="h-3.5 w-3.5 text-[#9E4F19]" />
                    <span>Luyện đặt câu</span>
                  </button>
                </div>

                {saveFsrsSuccess === normalizedActiveTerm && (
                  <p className="mt-1.5 text-xs font-semibold text-[#2D5538]">
                    ✓ Đã tạo thẻ chuẩn FSRS, đẩy vào hàng đợi Luyện Sâu &amp; đồng bộ Cloud!
                  </p>
                )}

                {saveFsrsError && (
                  <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#8C2D20]">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{saveFsrsError}</span>
                  </p>
                )}

                {activeTarget.contextSentence && (
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#6E5038] italic">
                    Ngữ cảnh: “{activeTarget.contextSentence}”
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {result && !loading && (
                  <button
                    type="button"
                    onClick={() =>
                      void runLookup(activeTarget, activeMode, {
                        bypassCache: true,
                      })
                    }
                    title="Gọi AI phân tích lại"
                    aria-label="Phân tích lại"
                    className="pixel-btn-cream h-9 w-9 p-0 text-[#5B402A] hover:text-[#2C1A0E]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCloseModal}
                  aria-label="Đóng khung Gia sư AI"
                  className="pixel-btn-cream h-9 w-9 p-0 text-[#5B402A] hover:text-[#2C1A0E]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* 4-Mode Quick Switcher */}
            <div className="border-b-2 border-[#D4BA94] bg-[#EFE3CB] px-4 py-2.5">
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {MODE_META.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        if (activeMode !== tab.id || errorInfo) {
                          void runLookup(activeTarget, tab.id);
                        }
                      }}
                      className={`px-2.5 py-2 text-xs whitespace-nowrap ${
                        isActive ? 'pixel-btn-gold' : 'pixel-btn-cream'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Result + Follow-up Thread */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {loading ? (
                <div className="space-y-3 py-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#9E4F19]">
                    <PenLine className="ui-writing h-4 w-4" />
                    <span>Gia sư AI đang phân tích ngắn gọn...</span>
                  </div>
                  <div className="h-4 w-3/5 animate-pulse rounded-[2px] bg-[#D4BA94]/60" />
                  <div className="h-14 w-full animate-pulse rounded-[3px] bg-[#D4BA94]/45" />
                  <div className="h-4 w-4/5 animate-pulse rounded-[2px] bg-[#D4BA94]/60" />
                </div>
              ) : errorInfo ? (
                <div className="pixel-subcard !border-[#8A531E] !bg-[#FBE9B7] p-4">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9E4F19]" />
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="pixel-badge !border-[#8A531E] !bg-[#F4D99E] font-mono !text-[10px] !font-bold !text-[#5B2E0D]">
                          {errorInfo.httpStatus
                            ? `HTTP ${errorInfo.httpStatus} · ${errorInfo.code}`
                            : errorInfo.code}
                        </span>
                      </div>
                      <p className="break-words text-xs leading-relaxed font-medium text-[#2C1A0E]">
                        {errorInfo.message}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void runLookup(activeTarget, activeMode, {
                              bypassCache: true,
                            })
                          }
                          className="pixel-btn-cream px-3.5 py-2 text-xs text-[#8F4817]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Thử lại</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : result ? (
                <div className="space-y-4">
                  {/* Quick Mode Structured Card */}
                  {result.mode === 'quick' && result.quick ? (
                    <div className="space-y-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="pixel-badge !px-2.5 !py-1 font-mono !text-xs">
                          {result.quick.ipa}
                        </span>
                        <span className="pixel-badge !px-2.5 !py-1 !text-xs !font-semibold !text-[#4A321F]">
                          {result.quick.pos}
                        </span>
                        <span
                          className={`rounded-[3px] border-2 px-2.5 py-1 font-mono text-xs font-bold shadow-[0_2px_0_rgba(42,24,16,0.22)] ${getCefrBadgeClasses(result.quick.cefr)}`}
                        >
                          CEFR {result.quick.cefr}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            speakEnglish(activeTarget.text, {
                              accent: voiceAccent,
                              rate: 0.75,
                            })
                          }
                          className="pixel-btn-cream px-2.5 py-1 text-xs text-[#8F4817]"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>Đọc chậm</span>
                        </button>
                      </div>

                      <div className="pixel-subcard p-4">
                        <p className="text-[11px] font-bold tracking-wide text-[#9E4F19] uppercase">
                          Nghĩa sát câu đang đọc
                        </p>
                        <p className="mt-1 text-base font-bold text-[#2C1A0E]">
                          {result.quick.contextMeaning}
                        </p>
                      </div>

                      {result.quick.commonMeanings.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-bold tracking-wide text-[#6E5038] uppercase">
                            Nghĩa phổ biến khác
                          </p>
                          <ul className="space-y-1.5 text-sm text-[#4A321F]">
                            {result.quick.commonMeanings.map((meaning, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <span
                                  aria-hidden="true"
                                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-[1px] bg-[#B86524]"
                                />
                                <span>{meaning}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ) : (
                    <FormattedAiContent content={result.content} />
                  )}

                  {/* Follow-up Q&A Thread */}
                  {chatMessages.length > 0 && (
                    <div className="space-y-2.5 border-t border-[#D4BA94] pt-3.5">
                      <p className="text-[11px] font-bold tracking-wide text-[#6E5038] uppercase">
                        Hỏi thêm với Gia sư AI
                      </p>
                      {chatMessages.map((msg, idx) => (
                        <div
                          key={idx}
                          className={
                            msg.role === 'user'
                              ? 'pixel-subcard-active ml-auto max-w-[85%] px-3.5 py-2 text-xs font-medium text-[#2C1A0E]'
                              : 'pixel-subcard px-3.5 py-2.5'
                          }
                        >
                          {msg.role === 'user' ? (
                            msg.text
                          ) : msg.text ? (
                            <FormattedAiContent content={msg.text} />
                          ) : (
                            <div className="flex items-center gap-2 text-xs text-[#6E5038]">
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9E4F19]" />
                              <span>Đang trả lời...</span>
                            </div>
                          )}
                        </div>
                      ))}
                      <div ref={chatEndRef} />
                    </div>
                  )}

                  {chatError && (
                    <p className="text-xs font-medium text-[#8C2D20]">
                      {chatError}
                    </p>
                  )}
                </div>
              ) : null}
            </div>

            {/* Mini Follow-up Chat Input */}
            <form
              onSubmit={(e) => void handleSendFollowUp(e)}
              className="flex items-center gap-2 border-t-2 border-[#D4BA94] bg-[#EFE3CB] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Hỏi thêm về từ này..."
                disabled={chatLoading || loading}
                className="pixel-control min-w-0 flex-1 px-3.5 py-2 text-xs placeholder:text-[#8A694A] sm:text-sm"
              />
              <button
                type="submit"
                disabled={!chatInput.trim() || chatLoading || loading}
                aria-label="Gửi câu hỏi cho Gia sư AI"
                className="pixel-btn-gold h-9 shrink-0 px-3.5 text-xs disabled:opacity-45"
              >
                {chatLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">Gửi</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );

  return typeof document !== 'undefined'
    ? createPortal(portalContent, document.body)
    : portalContent;
}
