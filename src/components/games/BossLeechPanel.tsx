import { useEffect, useState } from 'react';
import { AlertOctagon, BookmarkCheck, Check, NotebookPen } from 'lucide-react';
import type { LexicalItem, UserItemState } from '../../types';
import { AiMnemonicWidget } from '../AiMnemonicWidget';

interface BossLeechPanelProps {
  item: LexicalItem;
  userState: UserItemState;
  onSaveMnemonic: (itemId: string, mnemonic: string) => Promise<void>;
}

/**
 * Vintage archival dossier slip for stubborn words (activated when lapses >= 4):
 * - 3-segment mastery bar (clear 3 consecutive spaced-day reviews G >= 3 & S >= 14d -> +50 XP Bứt phá)
 * - Always opens brick-red Trap note immediately
 * - Inline editable personal Mnemonic note saved persistently
 */
export function BossLeechPanel({
  item,
  userState,
  onSaveMnemonic,
}: BossLeechPanelProps) {
  const currentPinned = userState.customMnemonic || userState.mnemonic || '';
  const [note, setNote] = useState(currentPinned);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setNote(currentPinned);
    setSavedToast(false);
  }, [item.item_id, currentPinned]);

  const hp = Math.max(0, Math.min(3, userState.boss_hp ?? 3));
  const needsStability = userState.stability < 14;

  const handleSave = async () => {
    await onSaveMnemonic(item.item_id, note.trim());
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  return (
    <section
      aria-label="Hồ sơ từ hay nhầm"
      className="relative rounded-2xl border-[1.5px] border-[#A94438]/65 bg-gradient-to-b from-[#FCF2E2] to-[#F2DFC2] p-4 shadow-[0_8px_18px_rgba(12,5,2,0.34),inset_0_1px_0_rgba(255,252,244,0.88)]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[5px] rounded-[11px] border border-dashed border-[#A94438]/30"
      />

      {/* Top Archival Header + 3-Segment Counter */}
      <div className="relative z-[1] flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#7A2A1E] bg-[#A94438] text-[#FFF4E2] shadow-[inset_0_1px_0_rgba(255,214,200,0.35)]">
            <BookmarkCheck className="h-4.5 w-4.5" />
          </div>
          <div>
            <p className="font-mono text-[11px] font-extrabold uppercase tracking-wide text-[#9A2D1E]">
              Hồ sơ từ khó ({userState.lapses} lần quên)
            </p>
            <p className="text-[11px] text-[#593E29]">
              Vượt 3 lượt ôn cách ngày liên tiếp (G ≥ 3) &amp; S ≥ 14d để gỡ nhãn &amp; nhận{' '}
              <strong className="font-mono text-[#823E13]">+50 XP Bứt phá</strong>
              {needsStability && ` (S hiện tại: ${userState.stability.toFixed(1)}d)`}
            </p>
          </div>
        </div>

        {/* 3-Bar Stamp Progress */}
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold text-[#9A2D1E] tabular-nums">
            {hp}/3
          </span>
          <div
            aria-label={`Còn ${hp} trên 3 nấc`}
            className="flex items-center gap-1"
          >
            {[1, 2, 3].map((seg) => (
              <span
                key={seg}
                className={`h-2.5 w-6 rounded-[3px] border transition-all ${
                  seg <= hp
                    ? 'border-[#7E2518] bg-[#B24C2B]'
                    : 'border-[#C9B18C] bg-[#E8D7B9]'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Pre-opened Brick-Red Trap Note + Personal Mnemonic Input */}
      <div className="relative z-[1] mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
        <div className="rounded-xl border border-[#A94438]/45 bg-[#F8E5E2] p-3">
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#8E2A1E]">
            <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
            <span>Bẫy đề thi ({item.trap_type || 'Lưu ý trọng tâm'})</span>
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#4A2018]">
            {item.trap ||
              'Đọc kỹ giới từ khóa, sắc thái nghĩa và phân biệt với các từ cùng nhóm dễ nhầm.'}
          </p>
        </div>

        <div className="rounded-xl border border-[#C9B18C] bg-[#FFFDF7] p-3">
          <label
            htmlFor={`boss-mnemonic-${item.item_id}`}
            className="flex items-center justify-between gap-2 text-xs font-bold text-[#2B1B12]"
          >
            <span className="flex items-center gap-1.5">
              <NotebookPen className="h-3.5 w-3.5 text-[#9E4F19]" />
              <span>Ghi chú Mnemonic cá nhân</span>
            </span>
            {savedToast && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3B5F45]">
                <Check className="h-3 w-3" />
                <span>Đã lưu</span>
              </span>
            )}
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              id={`boss-mnemonic-${item.item_id}`}
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => {
                if (note.trim() !== currentPinned.trim()) {
                  void handleSave();
                }
              }}
              placeholder="Ví dụ: hình ảnh liên tưởng, mẹo nhớ giới từ..."
              className="vintage-input flex-1 px-2.5 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => void handleSave()}
              className="vintage-btn-sienna px-3 py-1.5 text-[11px] font-bold whitespace-nowrap"
            >
              Lưu
            </button>
          </div>
          <div className="mt-2">
            <AiMnemonicWidget
              item={item}
              userState={userState}
              onSaveMnemonic={onSaveMnemonic}
              showPinnedPreview={false}
              compact
            />
          </div>
        </div>
      </div>
    </section>
  );
}
