import type { ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { dispatchAiLookup } from '../../engine/aiTutor';
import type {
  ClozeDomain,
  ErrorTag,
  ExerciseMode,
  FsrsGrade,
  GateKey,
  LexicalItem,
  MatchType,
  UserItemState,
  VoiceAccent,
} from '../../types';
import { AiCompareBox } from '../AiCompareBox';
import { AiMnemonicWidget } from '../AiMnemonicWidget';
import { AudioControls } from './AudioControls';
import { TermHighlight } from './TermHighlight';

export interface GameOutcome {
  grade: FsrsGrade;
  isCorrect: boolean;
  mode: ExerciseMode;
  gate: GateKey;
  userAnswer: string;
  matchType: MatchType;
  hintLevel: number;
  latencyMs: number;
  usedSlowAudio: boolean;
  errorTag?: ErrorTag;
  confusedWithId?: string;
  clozeDomain?: ClozeDomain;
}

interface ImmediateExplanationBoxProps {
  item: LexicalItem;
  userState?: UserItemState | null;
  selectedWrongTerm?: string;
  accent: VoiceAccent;
  headline?: string;
  continueLabel?: string;
  lockContinue?: boolean;
  showRetryNotice?: boolean;
  onSaveMnemonic?: (itemId: string, mnemonic: string) => void | Promise<void>;
  onContinue: () => void;
  children?: ReactNode;
}

/**
 * Mandatory Wrong-Answer Flow panel:
 * Displays immediate explanation (trap + ex1), X vs Y AI comparison when applicable,
 * Emergency Leech Rescue AI mnemonic creator/pinned note, retry queue info, and optional Retype Lock-in.
 */
export function ImmediateExplanationBox({
  item,
  userState,
  selectedWrongTerm,
  accent,
  headline = 'Chưa chính xác — xem nhanh bẫy & ngữ cảnh để chốt nhớ',
  continueLabel = 'Tiếp tục',
  lockContinue = false,
  showRetryNotice = true,
  onSaveMnemonic,
  onContinue,
  children,
}: ImmediateExplanationBoxProps) {
  return (
    <div
      role="region"
      aria-label="Hộp Giải Thích Tức Thì"
      className="mt-4 rounded-2xl border-[1.5px] border-[#A94438]/55 bg-gradient-to-b from-[#FCF4E4] to-[#F3E2C5] p-4 shadow-[0_8px_20px_rgba(12,5,2,0.34),inset_0_1px_0_rgba(255,252,244,0.9)] sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[#A94438]" />
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-wide text-[#A94438]">
              Hộp Giải Thích Tức Thì
            </p>
            <p className="mt-0.5 text-sm font-semibold text-[#2B1B12]">
              {headline}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              dispatchAiLookup({
                text: item.term,
                contextSentence: item.ex1 || item.ex2 || headline,
                mode: 'exam',
              })
            }
            className="cozy-ai-pill inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Hỏi AI</span>
          </button>

          <AudioControls
            text={item.term}
            accent={accent}
            compact
            variant="cassette"
            disableShortcuts
          />
        </div>
      </div>

      {/* Exact target expression & core meaning */}
      <div className="mt-3.5 rounded-xl border border-[#C9B18C] bg-[#FFFDF7] px-4 py-3 shadow-[inset_0_1px_2px_rgba(84,52,22,0.06)]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-vintage text-lg font-bold tracking-tight text-[#2B1B12]">
            <TermHighlight term={item.term} group={item.group} />
          </p>
          <span className="vintage-cefr-stamp !min-w-0 !px-2 !py-0.5 !text-[10px]">
            {item.pos} · {item.cefr}
          </span>
        </div>
        <p className="mt-1 text-sm font-medium text-[#593E29]">
          {item.meaning_vi_core}
        </p>
      </div>

      {/* Trap + Example 1 */}
      <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
        <div className="rounded-xl border border-[#C98F54]/70 bg-[#F6E6C9] p-3.5">
          <p className="text-xs font-bold text-[#823E13]">
            Bẫy & Phân biệt ({item.trap_type || 'Lưu ý dùng từ'})
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#3E2716]">
            {item.trap || 'Chú ý giới từ đi kèm và sắc thái ngữ cảnh của cụm từ.'}
          </p>
        </div>

        <div className="rounded-xl border border-[#C9B18C] bg-[#FFFDF7] p-3.5">
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#8A5416]">
            <BookOpenCheck className="h-3.5 w-3.5" />
            <span>Ngữ cảnh chuẩn (Ex1)</span>
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#3E2716]">
            {item.ex1 || item.ex2 || '—'}
          </p>
        </div>
      </div>

      {/* Quick X vs Y Pair Comparison when wrong English option was selected */}
      {selectedWrongTerm && (
        <div className="mt-3">
          <AiCompareBox
            wrongTerm={selectedWrongTerm}
            correctTerm={item.term}
            contextSentence={item.ex1 || item.ex2 || ''}
          />
        </div>
      )}

      {/* Pinned Mnemonic + Emergency Leech Rescue AI Mnemonic */}
      <div className="mt-3">
        <AiMnemonicWidget
          item={item}
          userState={userState}
          onSaveMnemonic={onSaveMnemonic}
          compact
        />
      </div>

      {/* Optional slot (e.g., G4 Retype Lock-in) */}
      {children && <div className="mt-3.5">{children}</div>}

      {/* Retry queue reassurance & Continue button */}
      <div className="mt-4 flex flex-col gap-3 border-t border-dashed border-[#BFA07A] pt-3.5 sm:flex-row sm:items-center sm:justify-between">
        {showRetryNotice ? (
          <p className="flex items-center gap-2 text-xs text-[#5B402A]">
            <RefreshCw className="h-3.5 w-3.5 shrink-0 text-[#9E4F19]" />
            <span>
              Sẽ lặp lại sau ≥ 4 câu (hoặc cuối phiên) · Đúng khi ôn lại nhận{' '}
              <strong className="font-mono text-[#335B3A]">
                +3 XP Kiên trì
              </strong>
              , không phạt FSRS lần 2.
            </span>
          </p>
        ) : (
          <span />
        )}

        <button
          type="button"
          onClick={onContinue}
          disabled={lockContinue}
          className={`inline-flex shrink-0 items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold whitespace-nowrap transition-all ${
            lockContinue
              ? 'cursor-not-allowed rounded-[11px] border border-[#C9B18C] bg-[#E5D3B3] text-[#846347]'
              : 'vintage-btn-sienna'
          }`}
        >
          <span>{continueLabel}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
