import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FolderPlus,
  Layers,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CefrLevel,
  LexicalGroup,
  LexicalItem,
  PhysicsTag,
} from '../types';
import {
  parseImportFiles,
  type ImportPreviewReport,
} from '../utils/importer';

interface ImportModalProps {
  isOpen: boolean;
  existingCount: number;
  onClose: () => void;
  onImportReplace: (items: LexicalItem[]) => Promise<void>;
  onImportMerge: (items: LexicalItem[]) => Promise<void>;
}

const CEFR_ORDER: readonly CefrLevel[] = ['B1', 'B2', 'C1', 'C2'];
const GROUP_ORDER: ReadonlyArray<{ key: LexicalGroup; label: string }> = [
  { key: 'SINGLE_WORD', label: 'Single Word' },
  { key: 'COLLOCATION', label: 'Collocation' },
  { key: 'PHRASAL_VERB', label: 'Phrasal Verb' },
  { key: 'IDIOM', label: 'Idiom' },
];
const PHYSICS_ORDER: readonly PhysicsTag[] = ['Nhiệt', 'Khí', 'Từ', 'Hạt nhân'];

export function ImportModal({
  isOpen,
  existingCount,
  onClose,
  onImportReplace,
  onImportMerge,
}: ImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [report, setReport] = useState<ImportPreviewReport | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const processFiles = async (incoming: File[], append: boolean) => {
    if (incoming.length === 0) return;
    setErrorMsg(null);
    setIsParsing(true);
    try {
      const mergedFileList = append
        ? [
            ...selectedFiles,
            ...incoming.filter(
              (nf) =>
                !selectedFiles.some(
                  (sf) => sf.name === nf.name && sf.size === nf.size,
                ),
            ),
          ]
        : incoming;

      setSelectedFiles(mergedFileList);
      const parsedReport = await parseImportFiles(mergedFileList);
      setReport(parsedReport);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể đọc các tệp đã chọn.',
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    void processFiles(files, selectedFiles.length > 0);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    void processFiles(files, selectedFiles.length > 0);
  };

  const handleClearFiles = () => {
    setSelectedFiles([]);
    setReport(null);
    setErrorMsg(null);
  };

  const handleCommit = async (mode: 'replace' | 'merge') => {
    if (!report || report.uniqueCount === 0) return;
    setIsSaving(true);
    setErrorMsg(null);
    try {
      if (mode === 'replace') {
        await onImportReplace(report.items);
      } else {
        await onImportMerge(report.items);
      }
      handleClearFiles();
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Lưu dữ liệu nhập thất bại.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const totalForBar = Math.max(1, report?.uniqueCount ?? 1);

  const modalContent = (
    <div
      className="animate-modal-backdrop fixed inset-0 z-[90] flex items-center justify-center bg-[#120A05]/72 p-3 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="vintage-parchment-card animate-sheet-up flex max-h-[88dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#D4BA94] px-6 py-4">
          <div>
            <h2
              id="import-modal-title"
              className="font-vintage text-lg font-bold tracking-tight text-[#2C1A0E]"
            >
              Nhập file từ vựng (.docx / .html / .json)
            </h2>
            <p className="mt-0.5 text-xs text-[#6E5038]">
              Hỗ trợ chọn cùng lúc nhiều tệp (ví dụ 001–520 & 521–1000), chống
              trùng theo term, tự tăng mã V nếu trùng STT và chạy autoEnrich.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Đóng hộp thoại nhập file"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#6E5038] transition-colors hover:bg-[#E7D8BA] hover:text-[#2C1A0E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Drag-and-drop dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
              isDragging
                ? 'border-[#9E4F19] bg-[#F4E3C5]'
                : 'border-[#BFA07A] bg-[#FBF4E6] hover:border-[#9E4F19]'
            }`}
          >
            <Upload className="h-7 w-7 text-[#9E4F19]" />
            <p className="mt-3 text-sm font-semibold text-[#2C1A0E]">
              Kéo thả nhiều tệp .docx, .html hoặc .json vào đây
            </p>
            <p className="mt-1 text-xs text-[#6E5038]">
              Đọc trực tiếp cục bộ bằng JSZip + DOMParser, không tải dữ liệu lên
              máy chủ.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isParsing || isSaving}
                className="vintage-amber-btn tactile-press inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-[#FFF6E5] whitespace-nowrap"
              >
                <FolderPlus className="h-4 w-4" />
                <span>
                  {selectedFiles.length > 0
                    ? 'Thêm tệp để gộp chung'
                    : 'Chọn tệp từ máy'}
                </span>
              </button>
              {selectedFiles.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearFiles}
                  disabled={isParsing || isSaving}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9AA7F] bg-[#EFE3CB] px-3 py-2 text-xs font-semibold text-[#2C1A0E] transition-colors hover:border-[#9E4F19] hover:bg-[#F5E8CE] whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Xóa danh sách</span>
                </button>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".docx,.html,.htm,.json"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Chọn tệp từ vựng .docx, .html hoặc .json"
            />
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#B84A39] bg-[#F5DFD8] px-4 py-3 text-xs text-[#6B2318]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {isParsing && (
            <div className="flex items-center gap-2.5 rounded-lg border border-[#C9AA7F] bg-[#EFE3CB] px-4 py-3 text-xs font-medium text-[#2C1A0E]">
              <RefreshCw className="h-4 w-4 animate-spin text-[#9E4F19]" />
              <span>
                Đang giải nén, chuẩn hóa 6 cột và chạy autoEnrich Confusion Set...
              </span>
            </div>
          )}

          {/* File breakdown */}
          {report && (
            <div className="space-y-5">
              {/* Per-file status */}
              <div className="rounded-lg border border-[#C9AA7F] bg-[#EFE3CB] p-4">
                <p className="text-xs font-semibold text-[#2C1A0E]">
                  Tệp đã phân tích ({report.filesProcessed.length})
                </p>
                <ul className="mt-2 divide-y divide-[#D4BA94] text-xs">
                  {report.filesProcessed.map((f) => (
                    <li
                      key={f.fileName}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-1 last:pb-0"
                    >
                      <span className="flex items-center gap-2 font-medium text-[#2C1A0E]">
                        {f.error ? (
                          <AlertCircle className="h-3.5 w-3.5 text-[#B84A39]" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#3B6347]" />
                        )}
                        <span className="truncate">{f.fileName}</span>
                        <span className="font-mono text-[11px] text-[#6E5038]">
                          .{f.format}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-[#5B402A]">
                        {f.error ? f.error : `${f.parsedCount} dòng`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Top Summary Numbers */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-[#C9AA7F] bg-[#FBF4E6] p-4">
                  <p className="text-xs text-[#6E5038]">
                    Tổng số từ sau gộp
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#2C1A0E] tabular-nums">
                    {report.uniqueCount}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6E5038]">
                    Từ {report.totalRawRows} dòng đọc được
                  </p>
                </div>

                <div className="rounded-lg border border-[#C9AA7F] bg-[#FBF4E6] p-4">
                  <p className="text-xs text-[#6E5038]">
                    Trùng lặp tự gộp
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#B86524] tabular-nums">
                    {report.duplicateCount}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6E5038]">
                    Chống trùng theo term (tự tăng mã nếu trùng STT)
                  </p>
                </div>

                <div className="rounded-lg border border-[#C9AA7F] bg-[#FBF4E6] p-4">
                  <p className="text-xs text-[#6E5038]">
                    Kho hiện tại trên máy
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#9E4F19] tabular-nums">
                    {existingCount} từ
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6E5038]">
                    Chọn Thay thế hoặc Gộp nối tiếp
                  </p>
                </div>
              </div>

              {/* 3 Distribution Breakdown Cards: CEFR, 4 Groups, 4 Physics 12 */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {/* CEFR B1-C2 */}
                <div className="rounded-lg border border-[#C9AA7F] bg-[#FBF4E6] p-4">
                  <p className="text-xs font-semibold text-[#2C1A0E]">
                    Phân bố trình độ B1 – C2
                  </p>
                  <div className="mt-3 space-y-2.5">
                    {CEFR_ORDER.map((lvl) => {
                      const count = report.cefrDistribution[lvl] ?? 0;
                      const pct = Math.round((count / totalForBar) * 100);
                      return (
                        <div key={lvl} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono font-semibold text-[#2C1A0E]">
                              {lvl}
                            </span>
                            <span className="font-mono text-[#6E5038] tabular-nums">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2D1B2]">
                            <div
                              className="h-full rounded-full bg-[#9E4F19]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 4 Lexical Groups */}
                <div className="rounded-lg border border-[#C9AA7F] bg-[#FBF4E6] p-4">
                  <p className="text-xs font-semibold text-[#2C1A0E]">
                    Phân bố 4 nhóm từ
                  </p>
                  <div className="mt-3 space-y-2.5">
                    {GROUP_ORDER.map(({ key, label }) => {
                      const count = report.groupDistribution[key] ?? 0;
                      const pct = Math.round((count / totalForBar) * 100);
                      return (
                        <div key={key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[#2C1A0E]">
                              {label}
                            </span>
                            <span className="font-mono text-[#6E5038] tabular-nums">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2D1B2]">
                            <div
                              className="h-full rounded-full bg-[#4F775A]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 4 Physics 12 Chapters */}
                <div className="rounded-lg border border-[#C9AA7F] bg-[#FBF4E6] p-4">
                  <p className="text-xs font-semibold text-[#2C1A0E]">
                    Phân bố 4 chương Vật lý 12
                  </p>
                  <div className="mt-3 space-y-2.5">
                    {PHYSICS_ORDER.map((tag) => {
                      const count = report.physicsDistribution[tag] ?? 0;
                      const pct = Math.round((count / totalForBar) * 100);
                      return (
                        <div key={tag} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[#2C1A0E]">
                              {tag}
                            </span>
                            <span className="font-mono text-[#6E5038] tabular-nums">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2D1B2]">
                            <div
                              className="h-full rounded-full bg-[#B86524]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Sample Preview Table (first 5 parsed records) */}
              {report.items.length > 0 && (
                <div className="overflow-hidden rounded-lg border border-[#C9AA7F]">
                  <div className="flex items-center justify-between border-b border-[#D4BA94] bg-[#EFE3CB] px-4 py-2.5">
                    <span className="flex items-center gap-2 text-xs font-semibold text-[#2C1A0E]">
                      <FileSpreadsheet className="h-3.5 w-3.5 text-[#9E4F19]" />
                      <span>
                        Xem trước {Math.min(5, report.items.length)} mục đầu
                        tiên
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-[#6E5038]">
                      autoEnrich đã liên kết Confusion Set
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#D4BA94] bg-[#F5E8CE] text-[#5B402A]">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Mã</th>
                          <th className="px-3 py-2 font-semibold">Chuyên đề</th>
                          <th className="px-3 py-2 font-semibold">Từ vựng</th>
                          <th className="px-3 py-2 font-semibold">Nghĩa cốt lõi</th>
                          <th className="px-3 py-2 font-semibold">Vật lý</th>
                          <th className="px-3 py-2 font-semibold text-right">
                            Liên kết
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D4BA94] bg-[#FBF4E6]">
                        {report.items.slice(0, 5).map((item) => (
                          <tr key={item.item_id}>
                            <td className="px-3 py-2 font-mono text-[#6E5038] tabular-nums">
                              {item.item_id}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap text-[#5B402A]">
                              {item.cd}
                            </td>
                            <td className="px-3 py-2 font-semibold text-[#2C1A0E]">
                              {item.term}{' '}
                              <span className="font-normal text-[#6E5038]">
                                ({item.cefr})
                              </span>
                            </td>
                            <td className="max-w-[220px] truncate px-3 py-2 text-[#5B402A]">
                              {item.meaning_vi_core}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap text-[#5B402A]">
                              {item.physics_tag}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[#6E5038]">
                              {item.confusion_set_ids.length}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Commit Actions */}
        <div className="flex flex-col gap-3 border-t border-[#D4BA94] bg-[#EFE3CB] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-lg border border-[#C9AA7F] bg-[#FBF4E6] px-4 py-2 text-xs font-semibold text-[#2C1A0E] transition-colors hover:border-[#9E4F19] hover:bg-[#F5E8CE] whitespace-nowrap"
          >
            Hủy
          </button>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <button
              type="button"
              disabled={!report || report.uniqueCount === 0 || isSaving}
              onClick={() => void handleCommit('replace')}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#B84A39] bg-[#F5DFD8] px-4 py-2 text-xs font-semibold text-[#6B2318] transition-colors hover:bg-[#EED0C6] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Thay thế bộ mẫu</span>
            </button>

            <button
              type="button"
              disabled={!report || report.uniqueCount === 0 || isSaving}
              onClick={() => void handleCommit('merge')}
              className="vintage-amber-btn tactile-press inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-[#FFF6E5] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Gộp nối tiếp (giữ tiến độ cũ)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
