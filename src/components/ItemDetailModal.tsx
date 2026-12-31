import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BookmarkCheck,
  Eye,
  EyeOff,
  Save,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { dispatchAiLookup } from '../engine/aiTutor';
import type { LexicalGroup, LexicalItem, UserItemState } from '../types';
import { speakEnglish } from '../utils/sound';
import { AiMnemonicWidget } from './AiMnemonicWidget';
import {
  ArchivalCornerFlourish,
  PhysicsBranchInkIcon,
} from './CozyIllustrations';
import { PixelCatMascot } from './PixelStudyArt';

interface ItemDetailModalProps {
  item: LexicalItem | null;
  state: UserItemState | undefined;
  lexiconById: Record<string, LexicalItem>;
  onClose: () => void;
  onSelectPeer: (itemId: string) => void;
  onSaveMeta: (
    itemId: string,
    patch: { mnemonic?: string; customMnemonic?: string; suspended?: boolean },
  ) => Promise<void>;
}

const STATE_LABELS: Record<UserItemState['state'], string> = {
  NEW: 'Mới (NEW)',
  LEARNING: 'Đang học',
  REVIEW: 'Đã thuộc / Ôn tập',
  RELEARNING: 'Học lại',
};

const GROUP_DISPLAY_LABELS: Record<LexicalGroup, string> = {
  COLLOCATION: 'collocation',
  PHRASAL_VERB: 'phrasal verb',
  IDIOM: 'idiom',
  SINGLE_WORD: 'từ đơn',
};

interface PhysicsSlipTheme {
  bg: string;
  border: string;
  rule: string;
  accentText: string;
  badgeText: string;
}

const PHYSICS_SLIP_THEMES: Record<string, PhysicsSlipTheme> = {
  Nhiệt: {
    bg: 'linear-gradient(180deg, #F8EEE4 0%, #F2E2D4 100%)',
    border: '#D6B89E',
    rule: '#BC7C4D',
    accentText: '#7B4A2D',
    badgeText: '#6F4024',
  },
  Khí: {
    bg: 'linear-gradient(180deg, #EAF3F1 0%, #DFEBE8 100%)',
    border: '#A8C4BF',
    rule: '#5A8A82',
    accentText: '#335952',
    badgeText: '#2E524B',
  },
  Từ: {
    bg: 'linear-gradient(180deg, #EBF1F4 0%, #DFE8ED 100%)',
    border: '#A8BCC8',
    rule: '#5B7C91',
    accentText: '#375162',
    badgeText: '#31495A',
  },
  'Hạt nhân': {
    bg: 'linear-gradient(180deg, #F0EDF5 0%, #E7E2EE 100%)',
    border: '#BEB5CC',
    rule: '#78698F',
    accentText: '#4E4161',
    badgeText: '#453857',
  },
  DEFAULT: {
    bg: 'linear-gradient(180deg, #EEF1EA 0%, #E4E9DF 100%)',
    border: '#B8C2AE',
    rule: '#6D7A62',
    accentText: '#4A5542',
    badgeText: '#414B3A',
  },
};

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Automatically highlights exact term, accepted UK/US/inflected forms,
 * or simple stem inflections (-s / -es / -ed / -ing / -d) inside example sentences.
 */
function renderHighlightedSentence(
  sentence: string,
  item: LexicalItem,
): ReactNode {
  const clean = sentence.trim();
  if (!clean) return '—';

  const candidates = Array.from(
    new Set(
      [item.term, ...(item.accepted_forms ?? [])]
        .map((f) => f.trim())
        .filter((f) => f.length >= 2),
    ),
  ).sort((a, b) => b.length - a.length);

  const patterns = candidates.map((f) => escapeRegExp(f));

  // Add gentle inflected fallback for the head word
  const words = item.term.trim().split(/\s+/).filter(Boolean);
  if (words.length > 0 && words[0].length >= 4) {
    const head = words[0];
    const stem = head.endsWith('e') ? head.slice(0, -1) : head;
    const rest =
      words.length > 1
        ? `\\s+${words
            .slice(1)
            .map((w) => escapeRegExp(w))
            .join('\\s+')}`
        : '';
    patterns.push(`${escapeRegExp(stem)}[a-z]{0,4}${rest}`);
  }

  if (patterns.length === 0) return clean;

  const rx = new RegExp(`\\b(${patterns.join('|')})\\b`, 'gi');
  const parts: ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = rx.exec(clean)) !== null) {
    if (match.index > lastIdx) {
      parts.push(clean.slice(lastIdx, match.index));
    }
    parts.push(
      <mark key={`hl-${keyIdx++}`} className="archival-highlight">
        {match[0]}
      </mark>,
    );
    lastIdx = match.index + match[0].length;
    if (match[0].length === 0) rx.lastIndex += 1;
  }

  if (lastIdx < clean.length) {
    parts.push(clean.slice(lastIdx));
  }

  return parts.length > 0 ? parts : clean;
}

/**
 * Safe inline formatter for exam trap notes (bolds quoted/slash English cues without raw HTML).
 */
function renderTrapText(text: string): ReactNode {
  const clean = text.trim();
  if (!clean) return null;

  // Match boldable chunks: **bold**, quoted phrases, or slash-separated English collocation cues
  const tokenRx = /(\*\*[^*]+\*\*|"[^"]+"|'[^']+'|\b[a-zA-Z]+(?:\s*\/\s*[a-zA-Z]+)+\b)/g;
  const nodes: ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = tokenRx.exec(clean)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(clean.slice(lastIdx, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      nodes.push(
        <strong key={`tr-${k++}`} className="font-bold text-[#2B1B12]">
          {raw.slice(2, -2)}
        </strong>,
      );
    } else {
      nodes.push(
        <strong key={`tr-${k++}`} className="font-bold text-[#3D1F16]">
          {raw}
        </strong>,
      );
    }
    lastIdx = match.index + raw.length;
  }

  if (lastIdx < clean.length) {
    nodes.push(clean.slice(lastIdx));
  }

  return nodes;
}

function getStateStampStyle(state: UserItemState | undefined): {
  label: string;
  className: string;
} {
  if (!state) {
    return {
      label: 'Mới (NEW)',
      className: 'border-[#9B7F5C] bg-[#F6EFE2] text-[#4E3722]',
    };
  }
  if (state.is_leech) {
    return {
      label: 'Leech · Cần cứu',
      className: 'border-[#9E4A3B] bg-[#F4DDD7] text-[#7D2E20]',
    };
  }
  if (state.state === 'REVIEW') {
    return {
      label: STATE_LABELS.REVIEW,
      className: 'border-[#4E6E58] bg-[#E2ECE3] text-[#284732]',
    };
  }
  if (state.state === 'LEARNING' || state.state === 'RELEARNING') {
    return {
      label: STATE_LABELS[state.state],
      className: 'border-[#B8843F] bg-[#F7E9CF] text-[#6E4412]',
    };
  }
  return {
    label: STATE_LABELS.NEW,
    className: 'border-[#9B7F5C] bg-[#F6EFE2] text-[#4E3722]',
  };
}

function CornerFlourishes({ colorClass }: { colorClass?: string }) {
  const base = colorClass ?? 'h-4 w-4 text-[#8B6B4A]/60';
  return (
    <>
      <ArchivalCornerFlourish
        className={`pointer-events-none absolute top-1.5 left-1.5 z-[1] -scale-y-100 ${base}`}
      />
      <ArchivalCornerFlourish
        className={`pointer-events-none absolute top-1.5 right-1.5 z-[1] -scale-x-100 -scale-y-100 ${base}`}
      />
      <ArchivalCornerFlourish
        className={`pointer-events-none absolute bottom-1.5 left-1.5 z-[1] ${base}`}
      />
      <ArchivalCornerFlourish
        className={`pointer-events-none absolute right-1.5 bottom-1.5 z-[1] -scale-x-100 ${base}`}
      />
    </>
  );
}

/**
 * Vintage Archival Book & Stationery Vocabulary Detail Modal
 * Used universally across ~2,000 words from Kho từ & Flashcard "Chi tiết".
 */
export function ItemDetailModal({
  item,
  state,
  lexiconById,
  onClose,
  onSelectPeer,
  onSaveMeta,
}: ItemDetailModalProps) {
  const [mnemonicDraft, setMnemonicDraft] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);
  const [speaking, setSpeaking] = useState<boolean>(false);
  const [renderedItem, setRenderedItem] = useState<LexicalItem | null>(item);
  const [isClosing, setIsClosing] = useState<boolean>(false);

  useEffect(() => {
    if (item) {
      setRenderedItem(item);
      setIsClosing(false);
    } else if (renderedItem) {
      setIsClosing(true);
      const timer = window.setTimeout(() => {
        setRenderedItem(null);
        setIsClosing(false);
      }, 190);
      return () => window.clearTimeout(timer);
    }
  }, [item, renderedItem]);

  const activeItem = item ?? renderedItem;
  const currentMnemonic = state?.customMnemonic || state?.mnemonic || '';

  useEffect(() => {
    setMnemonicDraft(currentMnemonic);
    setSavedNotice(false);
    setSpeaking(false);
  }, [activeItem?.item_id, currentMnemonic]);

  useEffect(() => {
    if (!activeItem) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeItem, onClose]);

  const acceptedForms = useMemo(() => {
    if (!activeItem) return [];
    const list =
      activeItem.accepted_forms && activeItem.accepted_forms.length > 0
        ? activeItem.accepted_forms
        : [activeItem.term];
    return Array.from(new Set(list.map((v) => v.trim()).filter(Boolean)));
  }, [activeItem]);

  if (!activeItem) return null;

  const isSuspended = Boolean(state?.suspended);
  const hasPhysicsExample = Boolean(
    activeItem.ex2 && activeItem.ex2.trim().length > 0,
  );
  const physTagKey =
    activeItem.physics_tag && activeItem.physics_tag !== 'NONE'
      ? activeItem.physics_tag
      : 'DEFAULT';
  const physTheme =
    PHYSICS_SLIP_THEMES[physTagKey] ?? PHYSICS_SLIP_THEMES.DEFAULT;

  const posLabel =
    activeItem.pos?.trim() ||
    GROUP_DISPLAY_LABELS[activeItem.group] ||
    activeItem.group.toLowerCase();

  const synonyms = (activeItem.synonyms ?? [])
    .map((s) => s.trim())
    .filter(Boolean);
  const antonyms = (activeItem.antonyms ?? [])
    .map((a) => a.trim())
    .filter(Boolean);
  const hasTrap = Boolean(activeItem.trap && activeItem.trap.trim().length > 0);
  const trapHeading = activeItem.trap_type?.trim()
    ? `Bẫy thường gặp · ${activeItem.trap_type.trim()}`
    : 'Bẫy thường gặp · Chính tả';

  const stateStamp = getStateStampStyle(state);

  const handlePlayTerm = () => {
    setSpeaking(true);
    speakEnglish(activeItem.term, {
      accent: 'en-GB',
      rate: 1,
      onEnd: () => setSpeaking(false),
    });
  };

  const handleSaveMnemonic = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const cleaned = mnemonicDraft.trim();
      await onSaveMeta(activeItem.item_id, {
        mnemonic: cleaned,
        customMnemonic: cleaned,
      });
      setSavedNotice(true);
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleSuspend = async () => {
    setIsSaving(true);
    try {
      await onSaveMeta(activeItem.item_id, { suspended: !isSuspended });
    } finally {
      setIsSaving(false);
    }
  };

  const modalContent = (
    <div
      data-state={isClosing ? 'closing' : 'open'}
      className="archival-backdrop ds-modal-backdrop fixed inset-0 z-[90] flex items-center justify-center px-3 pt-10 pb-[max(14px,env(safe-area-inset-bottom))] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-state={isClosing ? 'closing' : 'open'}
        className="archival-folder-shell flex max-h-[86dvh] w-full max-w-[490px] flex-col sm:max-w-[540px]"
      >
        {/* Stacked offset archival kraft backing papers */}
        <div aria-hidden="true" className="archival-folder-back-2" />
        <div aria-hidden="true" className="archival-folder-back-1" />

        {/* Original Cream-Caramel Cat Mascot peeking over top-left edge (glasses + headphones + pencil, NO headband) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-[46px] left-3 z-30 sm:-top-[52px] sm:left-4"
        >
          <PixelCatMascot
            variant="study"
            size={74}
            className="-scale-x-100 drop-shadow-[0_4px_0_rgba(26,14,8,0.55)] sm:scale-x-[-1.05] sm:scale-y-[1.05]"
          />
        </div>

        {/* Main Aged Kraft Folder Panel */}
        <div className="archival-kraft-panel flex max-h-[86dvh] flex-col overflow-hidden">
          {/* 1. STICKY ANTIQUE BOOKPLATE HEADER */}
          <header className="archival-bookplate sticky top-0 z-10 shrink-0 rounded-t-[17px] px-4 pt-3.5 pb-3 sm:px-5 sm:pt-4">
            <CornerFlourishes colorClass="h-4 w-4 text-[#8B6B4A]/65" />

            <div className="relative z-[2] space-y-2">
              {/* Top Row: Monospace Metadata + Hỏi AI Pill + Close Button */}
              <div className="flex items-center justify-between gap-2 pl-12 sm:pl-14">
                <p className="min-w-0 flex-1 truncate font-mono text-[11px] font-medium tracking-tight text-[#5E442C] tabular-nums sm:text-[11.5px]">
                  {activeItem.item_id} • {activeItem.cd} • {activeItem.topic}
                </p>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      dispatchAiLookup({
                        text: activeItem.term,
                        contextSentence:
                          activeItem.ex1 ||
                          activeItem.ex2 ||
                          activeItem.meaning_vi_core,
                        mode: 'quick',
                      })
                    }
                    className="cozy-ai-pill px-2.5 py-1 text-[11.5px] font-bold whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Hỏi AI</span>
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Đóng chi tiết từ vựng"
                    className="archival-close-btn h-[30px] w-[30px] shrink-0"
                  >
                    <X className="h-4 w-4" strokeWidth={2.2} />
                  </button>
                </div>
              </div>

              {/* Bottom Row: Letterpress Serif Term + Tilted Brick-Red CEFR Stamp + Part of Speech */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pt-0.5">
                <h2
                  id="item-detail-title"
                  className="font-vintage text-[23px] leading-tight font-bold tracking-tight text-[#2B1B12] sm:text-[26px]"
                >
                  {activeItem.term}
                </h2>

                <span
                  aria-label={`Trình độ ${activeItem.cefr}`}
                  className="vintage-cefr-stamp min-w-[40px] px-2 py-0.5 text-[14px] leading-tight sm:text-[15px]"
                >
                  {activeItem.cefr}
                </span>

                <span className="inline-flex items-center rounded-md border border-[#C6B08E] bg-[#F7F0E2] px-2 py-0.5 text-[11.5px] font-medium text-[#5B4028]">
                  {posLabel}
                </span>
              </div>

              {activeItem.ipa && (
                <p className="font-mono text-[11.5px] text-[#6A4D33]">
                  {activeItem.ipa}
                </p>
              )}
            </div>
          </header>

          {/* 2. SCROLLABLE BODY: INDEPENDENT IVORY ARCHIVAL PAPER CARDS */}
          <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-3.5 pt-3.5 pb-[max(20px,env(safe-area-inset-bottom))] sm:px-4">
            {/* Mục 01 — Từ vựng & Dạng chấp nhận (UK–US) */}
            <section className="archival-ivory-card px-3.5 py-3 sm:px-4">
              <div className="relative z-[2] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="archival-num-badge">01</span>
                    <h3 className="font-vintage truncate text-[13.5px] font-bold text-[#3D2818] sm:text-[14px]">
                      Từ vựng &amp; Dạng chấp nhận (UK–US)
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={handlePlayTerm}
                    aria-label={`Nghe phát âm ${activeItem.term}`}
                    title="Nghe phát âm từ vựng"
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      speaking
                        ? 'border-[#B24C2B] bg-[#F5DDA8]/70 text-[#2B1B12]'
                        : 'border-[#C9B596] bg-[#F4E9D4] text-[#5B3E23] hover:border-[#9E7546] hover:bg-[#ECE0C7]'
                    }`}
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Nghe</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {acceptedForms.map((form) => (
                    <span
                      key={form}
                      className="archival-typewriter-pill px-2.5 py-1 font-vintage text-[13.5px] font-semibold tracking-tight sm:text-[14px]"
                    >
                      {form}
                    </span>
                  ))}
                </div>
              </div>
            </section>

            {/* Mục 02 — Nghĩa cốt lõi & Sắc thái */}
            <section className="archival-ivory-card px-3.5 py-3 sm:px-4">
              <div className="relative z-[2] space-y-2.5">
                <div className="flex items-center gap-2">
                  <span className="archival-num-badge">02</span>
                  <h3 className="font-vintage text-[13.5px] font-bold text-[#3D2818] sm:text-[14px]">
                    Nghĩa cốt lõi &amp; Sắc thái
                  </h3>
                </div>

                <div className="border-l-[2.5px] border-[#B88B4A] pl-3">
                  <p className="text-[15px] leading-snug font-bold text-[#2B1B12] sm:text-[16px]">
                    {activeItem.meaning_vi_core || '—'}
                  </p>
                  {activeItem.meaning_vi_nuance &&
                    activeItem.meaning_vi_nuance.trim() !==
                      activeItem.meaning_vi_core.trim() && (
                      <p className="mt-1 text-[13px] leading-relaxed text-[#5A4230]">
                        {activeItem.meaning_vi_nuance}
                      </p>
                    )}

                  {(synonyms.length > 0 || antonyms.length > 0) && (
                    <div className="mt-2.5 space-y-1.5">
                      {synonyms.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="archival-stamp-dn mr-0.5 shrink-0">
                            ĐN
                          </span>
                          {synonyms.map((syn) => (
                            <span
                              key={syn}
                              className="inline-flex items-center rounded-md border border-[#B8CABA] bg-[#DCE6DC] px-2 py-0.5 text-[12px] font-medium text-[#2E4A36]"
                            >
                              {syn}
                            </span>
                          ))}
                        </div>
                      )}

                      {antonyms.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="archival-stamp-tn mr-0.5 shrink-0">
                            TN
                          </span>
                          {antonyms.map((ant) => (
                            <span
                              key={ant}
                              className="inline-flex items-center rounded-md border border-[#DBBDB5] bg-[#EED9D3] px-2 py-0.5 text-[12px] font-medium text-[#6B2B22]"
                            >
                              {ant}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Mục 03 — Ví dụ 1 (Ngữ cảnh chuẩn) */}
            <section className="archival-ivory-card px-3.5 py-3 sm:px-4">
              <div className="relative z-[2] space-y-2">
                <div className="flex items-center gap-2">
                  <span className="archival-num-badge">03</span>
                  <h3 className="font-vintage text-[13.5px] font-bold text-[#3D2818] sm:text-[14px]">
                    Ví dụ 1 (Ngữ cảnh chuẩn)
                  </h3>
                </div>

                {activeItem.ex1 && activeItem.ex1.trim() ? (
                  <div className="border-l-[2.5px] border-[#C49654] pl-3">
                    <p className="text-[14px] leading-relaxed text-[#2B1B12] sm:text-[14.5px]">
                      <span
                        aria-hidden="true"
                        className="mr-1 font-vintage text-[20px] leading-none font-bold text-[#A57A3F]"
                      >
                        “
                      </span>
                      {renderHighlightedSentence(activeItem.ex1, activeItem)}
                      <span
                        aria-hidden="true"
                        className="ml-1 font-vintage text-[18px] leading-none font-bold text-[#A57A3F]"
                      >
                        ”
                      </span>
                    </p>
                    {activeItem.example_vi && (
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6B5038] italic">
                        {activeItem.example_vi}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[#7D6145] italic">
                    Chưa có ví dụ ngữ cảnh chuẩn.
                  </p>
                )}
              </div>
            </section>

            {/* Mục 04 — Ví dụ 2 (Vật lý 12 — ĐỘNG THEO CHUYÊN ĐỀ) */}
            {hasPhysicsExample && (
              <section
                className="archival-phys-card px-3.5 py-3 sm:px-4"
                style={{
                  background: physTheme.bg,
                  border: `1px solid ${physTheme.border}`,
                  color: physTheme.accentText,
                }}
              >
                <div className="relative z-[2] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="archival-num-badge"
                        style={{
                          borderColor: physTheme.border,
                          color: physTheme.badgeText,
                          background: 'rgba(255,255,255,0.58)',
                        }}
                      >
                        04
                      </span>
                      <h3
                        className="font-vintage truncate text-[13.5px] font-bold sm:text-[14px]"
                        style={{ color: physTheme.accentText }}
                      >
                        {activeItem.physics_tag &&
                        activeItem.physics_tag !== 'NONE'
                          ? `Ví dụ 2 (Vật lý 12 · [${activeItem.physics_tag}])`
                          : 'Ví dụ 2 (Vật lý 12)'}
                      </h3>
                    </div>

                    <PhysicsBranchInkIcon
                      tag={activeItem.physics_tag}
                      className="h-6 w-6 shrink-0 opacity-85"
                    />
                  </div>

                  <div
                    className="pl-3"
                    style={{ borderLeft: `2.5px solid ${physTheme.rule}` }}
                  >
                    <p className="text-[14px] leading-relaxed text-[#2B1B12] sm:text-[14.5px]">
                      <span
                        aria-hidden="true"
                        className="mr-1 font-vintage text-[20px] leading-none font-bold opacity-75"
                        style={{ color: physTheme.rule }}
                      >
                        “
                      </span>
                      {renderHighlightedSentence(activeItem.ex2, activeItem)}
                      <span
                        aria-hidden="true"
                        className="ml-1 font-vintage text-[18px] leading-none font-bold opacity-75"
                        style={{ color: physTheme.rule }}
                      >
                        ”
                      </span>
                    </p>
                    {activeItem.physics_example_vi && (
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#4F4337] italic">
                        {activeItem.physics_example_vi}
                      </p>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* Mục 05 — Bẫy thường gặp · Chính tả */}
            {hasTrap && (
              <section className="archival-trap-card px-3.5 py-3 sm:px-4">
                <div className="relative z-[2] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="archival-num-badge border-[#CFA191] bg-[#FAF0EB] text-[#8E3C2B]">
                        05
                      </span>
                      <h3 className="font-vintage truncate text-[13.5px] font-bold text-[#6E2D20] sm:text-[14px]">
                        {trapHeading}
                      </h3>
                    </div>

                    <AlertTriangle
                      className="h-4.5 w-4.5 shrink-0 text-[#A84E3B]"
                      strokeWidth={1.8}
                    />
                  </div>

                  <div className="border-l-[2.5px] border-[#B25742] pl-3">
                    <p className="text-[13.5px] leading-relaxed text-[#38211A]">
                      {renderTrapText(activeItem.trap)}
                    </p>
                  </div>
                </div>
              </section>
            )}

            {/* Mục phụ — Cụm dễ nhầm (Confusion Set · {count}) */}
            <section className="archival-ivory-card px-3.5 py-3 sm:px-4">
              <div className="relative z-[2]">
                <h3 className="font-vintage text-[13.5px] font-bold text-[#3D2818]">
                  Cụm dễ nhầm (Confusion Set ·{' '}
                  {activeItem.confusion_set_ids.length})
                </h3>

                {activeItem.confusion_set_ids.length === 0 ? (
                  <p className="mt-1 text-[12.5px] text-[#7A6148]">
                    Không có từ dễ nhầm trực tiếp trong kho hiện tại.
                  </p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {activeItem.confusion_set_ids.map((peerId) => {
                      const peer = lexiconById[peerId];
                      if (!peer) {
                        return (
                          <span
                            key={peerId}
                            className="rounded-md border border-[#D4C0A1] bg-[#F4EAD8] px-2 py-1 font-mono text-[11.5px] text-[#6E543B]"
                          >
                            {peerId}
                          </span>
                        );
                      }
                      return (
                        <button
                          key={peerId}
                          type="button"
                          onClick={() => onSelectPeer(peerId)}
                          className="archival-typewriter-pill cursor-pointer px-2.5 py-1 text-[12px] font-semibold transition-colors hover:border-[#A86B3B] hover:bg-[#F5E4C3] active:scale-[0.98]"
                        >
                          <span className="mr-1.5 font-mono text-[10.5px] text-[#7D6042]">
                            {peer.item_id}
                          </span>
                          <span className="text-[#2B1B12]">{peer.term}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* Personal Mnemonic & AI Rescue (kept intact in cohesive archival ivory stationery) */}
            <section className="archival-ivory-card px-3.5 py-3 sm:px-4">
              <form
                onSubmit={handleSaveMnemonic}
                className="relative z-[2] space-y-2.5"
              >
                <AiMnemonicWidget
                  item={activeItem}
                  userState={state}
                  onSaveMnemonic={async (itemId, text) => {
                    setMnemonicDraft(text);
                    await onSaveMeta(itemId, {
                      mnemonic: text,
                      customMnemonic: text,
                    });
                    setSavedNotice(true);
                  }}
                  compact
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <label
                    htmlFor="mnemonic-textarea"
                    className="font-vintage text-[12.5px] font-bold text-[#3D2818]"
                  >
                    Sổ tay mẹo nhớ cá nhân
                  </label>
                  {savedNotice && (
                    <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#2E5739]">
                      <BookmarkCheck className="h-3.5 w-3.5" />
                      <span>Đã ghim</span>
                    </span>
                  )}
                </div>

                <textarea
                  id="mnemonic-textarea"
                  rows={2}
                  value={mnemonicDraft}
                  onChange={(e) => {
                    setMnemonicDraft(e.target.value);
                    setSavedNotice(false);
                  }}
                  placeholder="Ghi mẹo nhớ ngắn gọn của riêng bạn..."
                  className="w-full rounded-lg border border-[#C9B596] bg-[#FFFDF8] px-3 py-2 text-[13px] text-[#2B1B12] placeholder:text-[#8E7358] focus:border-[#9E6B38] focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleToggleSuspend()}
                    className={`ds-btn-secondary px-3 py-1.5 text-[11.5px] whitespace-nowrap ${
                      isSuspended
                        ? '!border-[#B8843F] !bg-[#F7E9CF] !text-[#6E4412]'
                        : ''
                    }`}
                  >
                    {isSuspended ? (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>Bật lại ôn tập</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>Bỏ qua ôn tập</span>
                      </>
                    )}
                  </button>

                  <button
                    type="submit"
                    disabled={isSaving}
                    className="ds-btn-primary px-3.5 py-1.5 text-[11.5px] whitespace-nowrap"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Lưu mẹo nhớ</span>
                  </button>
                </div>
              </form>
            </section>

            {/* 3. CHÂN HỒ SƠ: PHIẾU LƯU TRỮ FSRS-6 (ARCHIVAL LEDGER SLIP) */}
            {state && (
              <footer className="archival-bookplate rounded-[13px] px-4 py-3 sm:px-5 sm:py-3.5">
                <CornerFlourishes colorClass="h-3.5 w-3.5 text-[#8B6B4A]/60" />

                <div className="relative z-[2] space-y-2.5">
                  <p className="font-vintage text-[13px] font-bold text-[#3D2818] sm:text-[13.5px]">
                    Trạng thái trí nhớ FSRS-6 · 4 cổng F1–F4 &amp; Leech
                  </p>

                  <div className="grid grid-cols-2 items-center gap-3">
                    {/* Left Column: State Stamp Badge */}
                    <div className="min-w-0 pr-2">
                      <p className="text-[11px] font-medium text-[#6B5038]">
                        Trạng thái
                      </p>
                      <span
                        className={`mt-1 inline-flex items-center rounded-md border px-2.5 py-0.5 text-[12px] font-bold whitespace-nowrap ${stateStamp.className}`}
                      >
                        {stateStamp.label}
                      </span>
                    </div>

                    {/* Right Column: Stability / Difficulty */}
                    <div className="min-w-0 border-l border-[#A88B68]/45 pl-3">
                      <p className="text-[11px] font-medium text-[#6B5038]">
                        Stability / Difficulty
                      </p>
                      <p className="mt-1 font-mono text-[12.5px] font-bold text-[#2B1B12] tabular-nums sm:text-[13px]">
                        S={state.stability.toFixed(2)}d · D=
                        {state.difficulty.toFixed(2)}
                      </p>
                    </div>
                  </div>

                  {/* Subtle Ledger Sub-row: 4 Gates F1–F4 + Lapses */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#A88B68]/45 pt-2 font-mono text-[11px] text-[#5B4028] tabular-nums">
                    <span>
                      {(['F1', 'F2', 'F3', 'F4'] as const)
                        .map((g) => `${g}:${state.gates[g].passed ? '✓' : '·'}`)
                        .join('  ')}
                    </span>
                    <span>
                      Lapses: {state.lapses}/{state.leech_threshold}
                      {state.is_leech ? ' · Leech' : ''}
                    </span>
                  </div>
                </div>
              </footer>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
